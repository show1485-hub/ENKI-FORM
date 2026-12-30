// 갈림길: 아무 턴에서나 이야기를 나눠 새 대화방으로. 원래 대화는 그대로 두고, 그 턴까지 복사한다.
import { db, now, newId } from './db.js';
import { turnsOf } from './memory.js';

const cols = (t) => db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
if (!cols('chats').includes('parent_id')) db.exec('ALTER TABLE chats ADD COLUMN parent_id TEXT'); // 어느 대화에서 갈라졌나
if (!cols('chats').includes('branch_msg')) db.exec('ALTER TABLE chats ADD COLUMN branch_msg TEXT'); // 원래 대화의 어느 메시지에서

// 같은 chat_id 줄을 새 대화로 복사 (id 칸이 있으면 새 id)
function copyRows(table, from, to, where = '', args = []) {
  const c = cols(table); if (!c.length) return new Map();
  const rows = db.prepare(`SELECT * FROM "${table}" WHERE chat_id = ? ${where}`).all(from, ...args);
  const map = new Map();
  for (const r of rows) {
    const row = { ...r, chat_id: to };
    if ('id' in row) { const nid = newId(); map.set(r.id, nid); row.id = nid; }
    const keys = Object.keys(row);
    db.prepare(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((k) => row[k]));
  }
  return map;
}

export function makeBranch(messageId, { title } = {}) {
  const m = db.prepare('SELECT * FROM messages WHERE id = ?').get(messageId);
  if (!m) throw new Error('메시지가 없어요.');
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(m.chat_id);
  const id = newId();
  const n = db.prepare('SELECT COUNT(*) AS n FROM chats WHERE parent_id = ?').get(chat.id).n;
  const t = String(title || '').trim().slice(0, 100) || `${chat.title} · 갈림길 ${n + 1}`.slice(0, 100);
  db.transaction(() => {
    // 대화방 설정(연결·모델·페르소나)도 그대로
    const row = { ...chat, id, title: t, created_at: now(), updated_at: now(), parent_id: chat.id, branch_msg: m.id };
    const keys = Object.keys(row).filter((k) => cols('chats').includes(k));
    db.prepare(`INSERT INTO chats (${keys.map((k) => `"${k}"`).join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((k) => row[k]));
    // 그 메시지까지 (넘겨 본 답 후보도 같이)
    const msgs = db.prepare('SELECT * FROM messages WHERE chat_id = ? AND seq <= ? ORDER BY seq').all(chat.id, m.seq);
    for (const r of msgs) {
      const nr = { ...r, id: newId(), chat_id: id, usage: null };
      const k2 = Object.keys(nr);
      db.prepare(`INSERT INTO messages (${k2.map((k) => `"${k}"`).join(',')}) VALUES (${k2.map(() => '?').join(',')})`).run(...k2.map((k) => nr[k]));
    }
    copyRows('chat_members', chat.id, id);
    // 그 턴까지 만들어진 기억만
    const T = turnsOf(id).length;
    const memMap = copyRows('memories', chat.id, id, 'AND end_turn <= ?', [T]);
    for (const [, nid] of memMap) {
      const r = db.prepare('SELECT merged_into FROM memories WHERE id = ?').get(nid);
      if (r?.merged_into) db.prepare('UPDATE memories SET merged_into = ? WHERE id = ?').run(memMap.get(r.merged_into) || null, nid);
    }
    // 펫·장소 도안은 그 순간 그대로 가져간다
    try { copyRows('pets', chat.id, id); } catch { /* 없으면 */ }
    try { copyRows('places', chat.id, id); } catch { /* 없으면 */ }
  })();
  return { id, title: t };
}

// 같은 뿌리에서 나온 대화방들 (나무 모양)
export function branchTree(chatId) {
  let root = db.prepare('SELECT id, parent_id FROM chats WHERE id = ?').get(chatId);
  if (!root) return null;
  const seen = new Set();
  while (root.parent_id && !seen.has(root.id)) {
    seen.add(root.id);
    const p = db.prepare('SELECT id, parent_id FROM chats WHERE id = ?').get(root.parent_id);
    if (!p) break; root = p;
  }
  const all = [];
  const walk = (id, depth) => {
    const c = db.prepare('SELECT id, title, parent_id, branch_msg, updated_at FROM chats WHERE id = ?').get(id);
    if (!c) return;
    let at = null;
    if (c.branch_msg) {
      const bm = db.prepare('SELECT seq, swipes, swipe_idx FROM messages WHERE id = ?').get(c.branch_msg);
      if (bm) { let sw = ['']; try { sw = JSON.parse(bm.swipes); } catch { /* */ } at = { seq: bm.seq, text: String(sw[bm.swipe_idx] ?? '').replace(/\s+/g, ' ').slice(0, 60) }; }
    }
    const turns = db.prepare('SELECT COUNT(*) AS n FROM messages WHERE chat_id = ?').get(id).n;
    all.push({ id: c.id, title: c.title, parent_id: c.parent_id, branch_msg: c.branch_msg, at, depth, messages: turns, updated_at: c.updated_at });
    for (const k of db.prepare('SELECT id FROM chats WHERE parent_id = ? ORDER BY created_at').all(id)) walk(k.id, depth + 1);
  };
  walk(root.id, 0);
  return all;
}

// 이 대화의 메시지 중 갈림길이 난 곳 (메시지 id → 갈라진 대화방들)
export function branchPoints(chatId) {
  const out = {};
  for (const r of db.prepare('SELECT id, title, branch_msg FROM chats WHERE parent_id = ? ORDER BY created_at').all(chatId)) (out[r.branch_msg] ||= []).push({ id: r.id, title: r.title });
  return out;
}
