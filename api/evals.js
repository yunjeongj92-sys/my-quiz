// 교사용 서버 함수: 평가 만들기, 결과 보기, 마감하기, 삭제하기
// 주소: /api/evals
// 결과 보기·마감·삭제는 평가를 만들 때 받은 교사용 열쇠(x-teacher-token)가 있어야 합니다.
import {
  hasDbEnv, db, json, noDb, readBody, toInt, cleanText,
  evalKey, subsKey, newId, validId, newToken, hashToken, KEEP_SECONDS
} from './_db.js';

// 평가 만들기
export async function POST(request) {
  if (!hasDbEnv()) return noDb();
  const body = await readBody(request);
  if (!body) return json({ error: '보낸 내용을 읽을 수 없습니다.' }, 400);

  const title = cleanText(body.title, 40);
  const className = cleanText(body.className, 20);
  const itemCount = toInt(body.itemCount, 1, 50);
  const choices = toInt(body.choices, 2, 5);
  const students = body.students === '' || body.students == null ? null : toInt(body.students, 1, 60);

  if (!title) return json({ error: '평가 이름을 입력하세요.' }, 400);
  if (!itemCount) return json({ error: '문항 수는 1~50 사이로 입력하세요.' }, 400);
  if (!choices) return json({ error: '선택지 수는 2~5 사이여야 합니다.' }, 400);
  if (!Array.isArray(body.answerKey) || body.answerKey.length !== itemCount) {
    return json({ error: '모든 문항의 정답을 골라 주세요.' }, 400);
  }
  const answerKey = body.answerKey.map(a => toInt(a, 1, choices));
  const missing = answerKey.map((a, i) => (a ? null : i + 1)).filter(Boolean);
  if (missing.length) return json({ error: `정답을 고르지 않은 문항: ${missing.join(', ')}번` }, 400);

  const token = newToken();
  const record = {
    title, className, itemCount, choices, answerKey, students,
    open: true,
    createdAt: new Date().toISOString(),
    tokenHash: hashToken(token)
  };

  // 같은 코드가 이미 있으면 다른 코드로 다시 시도합니다.
  for (let tries = 0; tries < 5; tries++) {
    const id = newId();
    const ok = await db().set(evalKey(id), { ...record, id }, { nx: true, ex: KEEP_SECONDS });
    if (ok) return json({ id, token }, 201);
  }
  return json({ error: '평가 코드를 만들지 못했습니다. 잠시 뒤 다시 시도하세요.' }, 500);
}

// 교사용 열쇠 확인
async function loadForTeacher(request) {
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (!validId(id)) return { error: json({ error: '평가 코드가 올바르지 않습니다.' }, 400) };
  const record = await db().get(evalKey(id));
  if (!record) return { error: json({ error: '평가를 찾을 수 없습니다. 이미 삭제되었을 수 있습니다.' }, 404) };
  const token = request.headers.get('x-teacher-token');
  if (!token || hashToken(token) !== record.tokenHash) {
    return { error: json({ error: '이 평가의 교사용 열쇠가 아닙니다.' }, 403) };
  }
  return { id, record };
}

function teacherView(record) {
  const { tokenHash, ...rest } = record;
  return rest;
}

// 결과 보기
export async function GET(request) {
  if (!hasDbEnv()) return noDb();
  const found = await loadForTeacher(request);
  if (found.error) return found.error;
  const raw = (await db().hgetall(subsKey(found.id))) || {};
  const submissions = Object.values(raw)
    .filter(s => s && typeof s === 'object')
    .sort((a, b) => a.num - b.num);
  return json({ eval: teacherView(found.record), submissions });
}

// 마감하기 / 다시 열기  (보내는 내용: { "open": false })
export async function PATCH(request) {
  if (!hasDbEnv()) return noDb();
  const found = await loadForTeacher(request);
  if (found.error) return found.error;
  const body = await readBody(request);
  if (!body || typeof body.open !== 'boolean') return json({ error: 'open 값(true/false)이 필요합니다.' }, 400);
  const record = { ...found.record, open: body.open };
  await db().set(evalKey(found.id), record, { keepTtl: true });
  return json({ eval: teacherView(record) });
}

// 삭제하기 (평가와 학생 제출을 모두 지웁니다)
export async function DELETE(request) {
  if (!hasDbEnv()) return noDb();
  const found = await loadForTeacher(request);
  if (found.error) return found.error;
  await db().del(evalKey(found.id), subsKey(found.id));
  return json({ ok: true });
}
