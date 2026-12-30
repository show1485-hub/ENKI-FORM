// 숨숨집 업데이트: 새 버전 확인 + 업데이트 도우미(sumsum-updater)에게 업데이트 부탁
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');

const UPDATER = process.env.UPDATER_URL || 'http://sumsum-updater:9000';
const REPO = process.env.UPDATE_REPO || 'show1485-hub/SUMSUMHOUSE';
export const APP_SHA = (process.env.GIT_SHA || '').trim();

// 도우미와 나눠 쓰는 비밀 토큰 (data 폴더에 한 번 만들어 둔다)
const TOKEN_FILE = path.join(DATA_DIR, 'update.token');
function token() {
  try { return fs.readFileSync(TOKEN_FILE, 'utf8').trim(); } catch { /* 없으면 만든다 */ }
  const t = crypto.randomBytes(24).toString('hex');
  try { fs.writeFileSync(TOKEN_FILE, t, { mode: 0o600 }); } catch { /* 읽기 전용이면 도우미 없이 */ }
  return t;
}
token();

async function ask(p, method = 'GET') {
  const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), method === 'GET' ? 20000 : 8000);
  try {
    const r = await fetch(UPDATER + p, { method, headers: { 'x-update-token': token() }, signal: ctrl.signal });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || `도우미 오류 ${r.status}`);
    return d;
  } finally { clearTimeout(tm); }
}

// 도우미가 없을 때: GitHub에서 최근 바뀐 점만 가져온다
let ghCache = null;
async function fromGithub() {
  if (ghCache && Date.now() - ghCache.at < 30 * 60_000) return ghCache.data;
  const r = await fetch(`https://api.github.com/repos/${REPO}/commits?per_page=30`, { headers: { 'User-Agent': 'sumsum-house', Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`GitHub 확인 실패 (${r.status})`);
  const list = (await r.json()).map((c) => ({ sha: c.sha, time: Date.parse(c.commit?.committer?.date || c.commit?.author?.date || 0), subject: String(c.commit?.message || '').split('\n')[0] }));
  const data = { remote: list[0]?.sha || '', list };
  ghCache = { at: Date.now(), data };
  return data;
}

export async function updateStatus() {
  const base = { app_sha: APP_SHA, repo: REPO };
  try {
    const u = await ask('/status');
    // 저장소는 최신인데 앱이 옛 빌드면(직접 pull만 한 경우) 다시 빌드가 필요
    const needsRebuild = !!(APP_SHA && u.head && APP_SHA !== u.head && !u.state?.running);
    return { ...base, updater: true, ...u, needs_rebuild: needsRebuild, available: u.behind > 0 || needsRebuild };
  } catch (e) {
    try {
      const g = await fromGithub();
      const i = APP_SHA ? g.list.findIndex((c) => c.sha === APP_SHA) : -1;
      const commits = i > 0 ? g.list.slice(0, i) : i === 0 ? [] : g.list.slice(0, 10);
      return { ...base, updater: false, updater_error: e.message, remote: g.remote, behind: i >= 0 ? i : null, commits, available: i > 0 };
    } catch (e2) {
      return { ...base, updater: false, updater_error: e.message, error: e2.message, commits: [], available: false };
    }
  }
}

export async function updateApply() { return ask('/apply', 'POST'); }
