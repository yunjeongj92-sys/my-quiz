// 서버 함수들이 함께 쓰는 도구입니다.
// 이름이 _(밑줄)로 시작하는 파일은 Vercel이 주소로 공개하지 않습니다.
import { Redis } from '@upstash/redis';
import { randomBytes, createHash } from 'node:crypto';

// 평가와 제출 기록을 보관하는 기간 (180일). 지나면 자동으로 지워집니다.
export const KEEP_SECONDS = 60 * 60 * 24 * 180;

// Vercel에서 Upstash를 연결하면 아래 환경변수가 자동으로 들어옵니다.
export function hasDbEnv() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return Boolean(url && token);
}

let client = null;
export function db() {
  if (!client) client = Redis.fromEnv();
  return client;
}

// 사물함(키) 이름
export const evalKey = id => `eval:${id}`;        // 평가 정보 (정답 포함)
export const subsKey = id => `eval:${id}:subs`;   // 학생 제출 (번호별)

// 평가 코드: 헷갈리는 글자(I, L, O, 0, 1)를 뺀 6자리
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newId() {
  const bytes = randomBytes(6);
  let id = '';
  for (const b of bytes) id += CODE_CHARS[b % CODE_CHARS.length];
  return id;
}
export function validId(id) {
  return typeof id === 'string' && /^[A-HJKMNP-Z2-9]{6}$/.test(id);
}

// 교사용 열쇠: 교사 기기에만 원문을 두고, DB에는 알아볼 수 없게 바꾼 값만 저장합니다.
export function newToken() {
  return randomBytes(24).toString('base64url');
}
export function hashToken(token) {
  return createHash('sha256').update(String(token)).digest('hex');
}

export function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}

export function noDb() {
  return json({ error: 'DB가 아직 연결되지 않았습니다. Vercel에서 Upstash를 연결한 뒤 다시 배포하세요.' }, 503);
}

export async function readBody(request) {
  try {
    return await request.json();
  } catch (e) {
    return null;
  }
}

export function toInt(value, min, max) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

// 제어 문자를 지우고 앞뒤 공백을 정리한 짧은 글
export function cleanText(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLength);
}
