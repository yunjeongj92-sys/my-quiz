// 학생용 서버 함수: 답안지 열기, 답 제출하기
// 주소: /api/student?e=평가코드
// 정답은 학생에게 보내지 않습니다.
import {
  hasDbEnv, db, json, noDb, readBody, toInt, cleanText,
  evalKey, subsKey, validId, KEEP_SECONDS
} from './_db.js';

async function loadEval(request) {
  const id = new URL(request.url).searchParams.get('e');
  if (!validId(id)) return { error: json({ error: '평가 코드가 올바르지 않습니다. 6자리 코드를 확인하세요.' }, 400) };
  const record = await db().get(evalKey(id));
  if (!record) return { error: json({ error: '평가를 찾을 수 없습니다. 코드를 다시 확인하세요.' }, 404) };
  return { id, record };
}

// 답안지 열기
export async function GET(request) {
  if (!hasDbEnv()) return noDb();
  const found = await loadEval(request);
  if (found.error) return found.error;
  const { title, className, itemCount, choices, open } = found.record;
  return json({ id: found.id, title, className, itemCount, choices, open });
}

// 답 제출하기 (같은 번호로 다시 내면 앞의 답을 고칩니다)
export async function POST(request) {
  if (!hasDbEnv()) return noDb();
  const found = await loadEval(request);
  if (found.error) return found.error;
  const { record } = found;
  if (!record.open) return json({ error: '제출이 마감되었습니다. 선생님께 말씀드리세요.' }, 403);

  const body = await readBody(request);
  if (!body) return json({ error: '보낸 내용을 읽을 수 없습니다.' }, 400);

  const num = toInt(body.num, 1, 99);
  const nick = cleanText(body.nick, 10);
  if (!num) return json({ error: '번호는 1~99 사이로 입력하세요.' }, 400);
  if (!nick) return json({ error: '별명을 입력하세요.' }, 400);
  if (!Array.isArray(body.answers) || body.answers.length !== record.itemCount) {
    return json({ error: '답안 개수가 문항 수와 맞지 않습니다. 페이지를 새로고침하세요.' }, 400);
  }
  // 0은 답하지 않은 문항
  const answers = body.answers.map(a => toInt(a, 0, record.choices) ?? 0);

  await db().hset(subsKey(found.id), {
    [String(num)]: { num, nick, answers, at: new Date().toISOString() }
  });
  await db().expire(subsKey(found.id), KEEP_SECONDS);
  return json({ ok: true });
}
