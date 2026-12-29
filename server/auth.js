// 비밀번호 하나로 지키는 간단한 로그인. 서버를 인터넷에 열어 두므로 SUMSUM_PASSWORD를 꼭 정해야 한다.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const SECRET_FILE = path.join(DATA_DIR, 'session.secret');
const COOKIE = 'enki_session';
const MAX_AGE_DAYS = 30;

function loadSecret() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(SECRET_FILE)) return fs.readFileSync(SECRET_FILE, 'utf8').trim();
  const s = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, s, { mode: 0o600 });
  return s;
}
const SECRET = loadSecret();
const PASSWORD = process.env.SUMSUM_PASSWORD || process.env.ENKI_PASSWORD || '';

export const authEnabled = PASSWORD.length > 0;

function sign(payload) {
  // 비밀번호가 바뀌면 기존 로그인이 모두 풀리도록 비밀번호도 섞는다.
  return crypto.createHmac('sha256', SECRET + PASSWORD).update(payload).digest('hex');
}

function makeToken() {
  const exp = Date.now() + MAX_AGE_DAYS * 864e5;
  const payload = String(exp);
  return `${payload}.${sign(payload)}`;
}

function validToken(tok) {
  if (!tok || typeof tok !== 'string') return false;
  const [payload, mac] = tok.split('.');
  if (!payload || !mac) return false;
  const expect = sign(payload);
  if (mac.length !== expect.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expect))) return false;
  return Number(payload) > Date.now();
}

function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function samePassword(given) {
  const a = crypto.createHash('sha256').update(String(given || '')).digest();
  const b = crypto.createHash('sha256').update(PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

// 너무 많이 틀리면 잠깐 막는다.
const fails = new Map();
function tooMany(ip) {
  const f = fails.get(ip);
  return f && f.count >= 8 && Date.now() - f.at < 10 * 60e3;
}
function noteFail(ip) {
  const f = fails.get(ip) || { count: 0, at: 0 };
  if (Date.now() - f.at > 10 * 60e3) f.count = 0;
  f.count += 1; f.at = Date.now();
  fails.set(ip, f);
}

export function loginRoute(req, res) {
  if (!authEnabled) return res.json({ ok: true });
  const ip = req.ip;
  if (tooMany(ip)) return res.status(429).json({ error: '너무 많이 틀렸어요. 10분 뒤에 다시 해 주세요.' });
  if (!samePassword(req.body?.password)) {
    noteFail(ip);
    return res.status(401).json({ error: '비밀번호가 맞지 않아요.' });
  }
  fails.delete(ip);
  const secure = process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(makeToken())}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${MAX_AGE_DAYS * 86400}${secure}`);
  res.json({ ok: true });
}

export function logoutRoute(req, res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
  res.json({ ok: true });
}

export function requireAuth(req, res, next) {
  if (!authEnabled) return next();
  if (validToken(readCookie(req, COOKIE))) return next();
  res.status(401).json({ error: '로그인이 필요해요.' });
}
