// 화면이 열릴 때 "DB가 연결됐나요?"에 대답하는 서버 함수입니다.
// 주소: /api/status
import { hasDbEnv, db, json } from './_db.js';

export async function GET() {
  if (!hasDbEnv()) {
    return json({ db: false, reason: 'no-env' });
  }
  try {
    await db().ping();
    return json({ db: true });
  } catch (e) {
    return json({ db: false, reason: 'unreachable' });
  }
}
