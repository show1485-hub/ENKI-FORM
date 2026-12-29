// 햄도쿠 (캣타워) — 대화방별 기록, 캐릭터 대사 생성, 최근 판을 대화에 살짝 넣기.
// 원본: show1485-hub/Lumi-Hamdoku 의 backend 를 숨숨집 서버용으로 옮김.
import { db, now } from './db.js';
import { complete } from './openrouter.js';

db.exec(`CREATE TABLE IF NOT EXISTS hamdoku_stats (chat_id TEXT PRIMARY KEY REFERENCES chats(id) ON DELETE CASCADE, data TEXT NOT NULL, updated_at INTEGER NOT NULL);`);

const fresh = () => ({ version: 1, level: 1, score: 0, played: 0, clears: 0, fails: 0, coop: { clears: 0 }, vs: { win: 0, lose: 0 }, watch: { clears: 0 }, best: {}, last: null, inject: true });
function normalize(v) {
  const d = fresh();
  if (!v || typeof v !== 'object') return d;
  return { ...d, ...v, coop: { ...d.coop, ...(v.coop || {}) }, vs: { ...d.vs, ...(v.vs || {}) }, watch: { ...d.watch, ...(v.watch || {}) }, best: { ...(v.best || {}) } };
}
const clip = (s, n) => { s = String(s || '').trim(); return s.length > n ? `${s.slice(0, n)}…` : s; };
const MODE_KO = { coop: '협동', vs: '대결', watch: '구경' };
const DIFF_KO = { easy: '쉬움', normal: '보통', hard: '어려움' };
const fmtTime = (sec) => { sec = Math.max(0, Math.round(sec || 0)); return `${Math.floor(sec / 60)}분 ${sec % 60}초`; };

export function loadStats(chatId) {
  const r = db.prepare('SELECT data FROM hamdoku_stats WHERE chat_id = ?').get(chatId);
  try { return r ? normalize(JSON.parse(r.data)) : fresh(); } catch { return fresh(); }
}
export function saveStats(chatId, s) {
  db.prepare('INSERT INTO hamdoku_stats(chat_id, data, updated_at) VALUES(?,?,?) ON CONFLICT(chat_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at').run(chatId, JSON.stringify(s), now());
  return s;
}
export const resetStats = (chatId) => saveStats(chatId, fresh());
export function setInject(chatId, v) { const s = loadStats(chatId); s.inject = !!v; return saveStats(chatId, s); }

export function record(chatId, r = {}) {
  const s = loadStats(chatId);
  const size = Math.max(4, Math.min(9, Number(r.size) || 6));
  const mode = MODE_KO[r.mode] ? r.mode : 'watch';
  const outcome = String(r.outcome || '');
  s.played++;
  const won = outcome === 'clear' || outcome === 'win';
  if (won) {
    s.clears++; s.level = (s.level || 1) + 1;
    s.score += Math.max(0, Math.round(Number(r.gain) || 0));
    const key = `${size}-${r.difficulty || 'normal'}`;
    if (mode !== 'coop' && (!s.best[key] || r.sec < s.best[key])) s.best[key] = Math.round(r.sec);
  } else s.fails++;
  if (mode === 'vs') { if (outcome === 'win') s.vs.win++; else if (outcome === 'lose') s.vs.lose++; } else if (mode === 'coop' && won) s.coop.clears++; else if (mode === 'watch' && won) s.watch.clears++;
  s.last = { size, mode, difficulty: r.difficulty || 'normal', outcome, sec: Math.round(Number(r.sec) || 0), mistakes: Number(r.mistakes) || 0, charName: clip(r.charName || '', 40), at: now() };
  return saveStats(chatId, s);
}

function resultLine(last, who) {
  const b = `${last.size}×${last.size} ${DIFF_KO[last.difficulty] || ''}, ${MODE_KO[last.mode] || ''} 모드`;
  let res;
  if (last.mode === 'vs') res = last.outcome === 'win' ? `유저가 ${who}을(를) 이겼다` : last.outcome === 'lose' ? `${who}이(가) 유저를 이겼다` : '도중에 끝났다';
  else if (last.mode === 'coop') res = last.outcome === 'clear' ? `${who}와(과) 유저가 함께 다 풀었다` : '함께 풀다가 실패했다';
  else res = last.outcome === 'clear' ? `유저가 다 풀었고 ${who}은(는) 옆에서 구경했다` : `유저가 풀다가 실패했고 ${who}은(는) 옆에서 구경했다`;
  return `${b}: ${res} (${fmtTime(last.sec)}, 실수 ${last.mistakes || 0}번)`;
}
function summary(s, who) {
  const L = [];
  if (s.last) L.push(`최근 판: ${resultLine(s.last, who)}`);
  L.push(`통산: ${s.played}판, 대결 ${s.vs.win}승 ${s.vs.lose}패, 협동 완료 ${s.coop.clears}번, 레벨 ${s.level}`);
  return L.join('\n');
}

// 대화에 넣을 한 덩어리 (12시간 안에 한 판이 있을 때만). 마지막 메시지 쪽(<지침>)에 붙어서 캐시를 깨지 않는다.
export function hamdokuTail(chatId, charName) {
  const s = loadStats(chatId);
  if (s.inject === false || !s.last || now() - (s.last.at || 0) > 12 * 3600 * 1000) return [];
  const name = s.last.charName || charName || '캐릭터';
  return [`[햄도쿠 — 이 대화방에서 함께 한 미니게임]\n${name}와(과) 유저는 "햄도쿠"(햄스터를 색깔 구역·가로줄·세로줄마다 한 마리씩, 서로 붙지 않게 놓는 퍼즐)를 함께 했다.\n${summary(s, name)}\n대화 흐름에 맞을 때만 자연스럽게 떠올리거나 언급해도 된다. 억지로 꺼내지 말고, 기록에 없는 판을 지어내지 말며, 유저의 행동·대사·감정은 대신 정하지 않는다.`];
}

const SYSTEM = (name) => [
  `너는 롤플레이 캐릭터 "${name}"이다. 지금 ${name}은(는) 유저와 함께 "햄도쿠"라는 퍼즐 미니게임을 하고 있다.`,
  '햄도쿠 규칙: N×N 판에 색깔 구역이 N개 있고, 햄스터를 색깔 구역마다·가로줄마다·세로줄마다 딱 한 마리씩 놓는다. 햄스터끼리는 대각선 포함 붙으면 안 된다. 해바라기씨 3개가 목숨이고 틀리면 하나씩 잃는다.',
  `할 일: 방금 일어난 게임 상황에 대한 ${name}의 짧은 반응 한마디를 쓴다.`,
  '- 아래 [캐릭터 설정]의 말투·성격·호칭을 그대로 지킨다. 설정이 없으면 자연스럽게.',
  '- 한국어, 1~2문장, 80자 안팎. 필요하면 짧은 행동을 *별표*로 넣어도 된다.',
  '- 유저의 대사·행동·감정은 쓰지 않는다. 해설·메타 발언·따옴표·이름표 없이 대사만 쓴다.'
].join('\n');
function cleanLine(t, name) {
  t = String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  if (name) t = t.replace(new RegExp(`^\\s*\\**${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\**\\s*[:：]\\s*`), '');
  return clip(t.replace(/^["“”'']+|["“”'']+$/g, '').trim(), 220);
}

export async function makeLine({ conn, chatId, card, name, userName, frame }) {
  const parts = [];
  if (card.description) parts.push(`설명:\n${clip(card.description, 2200)}`);
  if (card.personality) parts.push(`성격:\n${clip(card.personality, 1000)}`);
  if (card.scenario) parts.push(`상황:\n${clip(card.scenario, 600)}`);
  const convo = (Array.isArray(frame.context) ? frame.context : []).slice(-6).map((m) => `${m.role === 'assistant' ? name : userName}: ${clip(m.text, 300)}`).join('\n');
  const sys = [SYSTEM(name)];
  if (parts.length) sys.push(`[캐릭터 설정]\n${parts.join('\n')}`);
  if (convo) sys.push(`[게임 직전 대화 — 분위기 참고용]\n${convo}`);
  sys.push(`[지금까지 기록]\n${summary(loadStats(chatId), name)}`);
  const user = `[게임 상황]\n${clip(frame.situation, 600)}\n\n[방금 일어난 일]\n${clip(frame.event, 400)}\n\n${name}의 반응 한마디:`;
  const { text } = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId, kind: 'hamdoku' }, body: { model: conn.model, temperature: 0.9, max_tokens: 1500, messages: [{ role: 'system', content: sys.join('\n\n') }, { role: 'user', content: user }] } });
  const line = cleanLine(text, name);
  if (!line) throw new Error('빈 응답');
  return line;
}
