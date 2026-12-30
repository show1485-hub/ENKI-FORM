// 그룹 채팅: 한 대화방에 캐릭터 여럿. 누가 말할지는 흐름을 보고 자동으로 고른다 (추가 비용 없음).
import { db } from './db.js';

db.exec(`CREATE TABLE IF NOT EXISTS chat_members (
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  pos INTEGER NOT NULL DEFAULT 0,
  muted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (chat_id, character_id)
)`);
if (!db.prepare('PRAGMA table_info(messages)').all().some((c) => c.name === 'speaker_id')) db.exec('ALTER TABLE messages ADD COLUMN speaker_id TEXT'); // 그룹에서 이 답을 쓴 캐릭터

export function listMembers(chatId) {
  return db.prepare('SELECT m.character_id, m.pos, m.muted, c.name, c.avatar_type FROM chat_members m JOIN characters c ON c.id = m.character_id WHERE m.chat_id = ? ORDER BY m.pos').all(chatId)
    .map((r) => ({ id: r.character_id, name: r.name, muted: !!r.muted, pos: r.pos, has_avatar: !!r.avatar_type }));
}
export const isGroup = (chatId) => listMembers(chatId).length >= 2;

// 멤버 바꾸기. 대표 캐릭터(chats.character_id)는 첫 번째 멤버로 맞춘다.
export function setMembers(chatId, list) {
  const ids = [...new Set((list || []).map((x) => (typeof x === 'string' ? x : x?.id)).filter(Boolean))]
    .filter((id) => db.prepare('SELECT 1 FROM characters WHERE id = ?').get(id));
  if (!ids.length) throw new Error('캐릭터를 한 명 이상 골라 주세요.');
  const muted = new Set((list || []).filter((x) => x && x.muted).map((x) => x.id));
  db.transaction(() => {
    db.prepare('DELETE FROM chat_members WHERE chat_id = ?').run(chatId);
    const ins = db.prepare('INSERT INTO chat_members(chat_id, character_id, pos, muted) VALUES(?,?,?,?)');
    ids.forEach((id, i) => ins.run(chatId, id, i, muted.has(id) ? 1 : 0));
    db.prepare('UPDATE chats SET character_id = ? WHERE id = ?').run(ids[0], chatId);
  })();
  return listMembers(chatId);
}
export function setMuted(chatId, charId, on) {
  db.prepare('UPDATE chat_members SET muted = ? WHERE chat_id = ? AND character_id = ?').run(on ? 1 : 0, chatId, charId);
  return listMembers(chatId);
}

// 이름(또는 띄어쓰기 앞 첫 부분, 2자 이상)이 글에 나오는 위치. 없으면 -1
function nameAt(text, name) {
  const t = String(text || '');
  const keys = [name, String(name).split(/[\s(·]/)[0]].filter((k) => k && k.length >= 2);
  let best = -1;
  for (const k of keys) { const i = t.indexOf(k); if (i >= 0 && (best < 0 || i < best)) best = i; }
  return best;
}
const mentionedIn = (text, members) => members.map((m) => ({ m, at: nameAt(text, m.name) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map((x) => x.m);

// 첫 번째로 말할 캐릭터: 내가 부른 사람 → 직전 답에서 불린 사람 → 가장 오래 말 안 한 사람
export function pickFirst({ members, history, userText }) {
  const active = members.filter((m) => !m.muted);
  if (!active.length) return null;
  const called = mentionedIn(userText, active);
  if (called.length) return called[0].id;
  const lastA = [...history].reverse().find((h) => h.role === 'assistant');
  if (lastA) {
    const inReply = mentionedIn(lastA.content, active.filter((m) => m.id !== lastA.speaker_id));
    if (inReply.length) return inReply[0].id;
  }
  return leastRecent(active, history, lastA?.speaker_id);
}
function leastRecent(active, history, avoid) {
  const lastAt = new Map(active.map((m) => [m.id, -1]));
  history.forEach((h, i) => { if (h.role === 'assistant' && lastAt.has(h.speaker_id)) lastAt.set(h.speaker_id, i); });
  const pool = active.length > 1 ? active.filter((m) => m.id !== avoid) : active;
  return pool.slice().sort((a, b) => lastAt.get(a.id) - lastAt.get(b.id) || a.pos - b.pos)[0].id;
}

// 이어서 말할 캐릭터: 내가 함께 부른 사람이 남았거나, 방금 답에서 다른 멤버를 불렀으면. 이번 차례에 이미 말한 사람은 빼고.
export function pickNext({ members, spoken, userText, lastReply, max }) {
  if (spoken.length >= Math.max(1, Number(max) || 1)) return null;
  const active = members.filter((m) => !m.muted && !spoken.includes(m.id));
  if (!active.length) return null;
  const called = mentionedIn(userText, active);
  if (called.length) return called[0].id;
  const inReply = mentionedIn(lastReply, active);
  return inReply.length ? inReply[0].id : null;
}

// 모델이 답 앞에 이름표를 붙여 오면 떼어 낸다
export function stripName(text, name) {
  return String(text || '').replace(new RegExp(`^\\s*(?:【\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*】|${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[:：])\\s*`), '');
}
