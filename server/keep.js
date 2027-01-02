// 📦 숨숨 베어포켓: 지우기 아까운 글·OOC 답변·서사에 안 맞는 장면·완결 로그를 모아 두고,
// 가끔 쪽지로 하나씩 꺼내 본다. AI에게는 절대 보내지 않는다 (프롬프트·기억·로어북에 안 들어감).
// 대화방을 지워도 남도록 chats와 묶지 않는다 (from_chat은 그냥 기록).
import { db, now, newId, settingsFor } from './db.js';

db.exec(`
CREATE TABLE IF NOT EXISTS keeps (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'text',     -- text: 글 한 편 / log: 주고받은 기록
  title TEXT NOT NULL DEFAULT '',
  char_name TEXT NOT NULL DEFAULT '',
  char_id TEXT,
  from_chat TEXT,
  text TEXT NOT NULL DEFAULT '',         -- kind=text 본문
  paper TEXT NOT NULL DEFAULT 'cream',
  pinned INTEGER NOT NULL DEFAULT 0,
  picks TEXT NOT NULL DEFAULT '[]',      -- 쪽지 구간: 문단(text) / 메시지 번호(log). 비면 전부
  marks TEXT NOT NULL DEFAULT '[]',      -- 책갈피 [{at, label, t}]
  pos INTEGER NOT NULL DEFAULT 0,        -- 읽던 자리
  msg_count INTEGER NOT NULL DEFAULT 0,
  drawn INTEGER NOT NULL DEFAULT 0,      -- 쪽지로 나온 횟수
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS keep_msgs (
  keep_id TEXT NOT NULL REFERENCES keeps(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  role TEXT NOT NULL DEFAULT 'assistant',
  name TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (keep_id, idx)
);
`);

export const KEEP_PAPERS = ['cream', 'flower', 'night', 'kraft', 'pink', 'mono', 'sky', 'grid'];
const str = (v, n = 1e7) => String(v ?? '').slice(0, n);
const J = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const clean = (t) => str(t).replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/\r\n?/g, '\n').trim();
const plain = (t) => clean(t).replace(/\*+/g, '').replace(/\s+/g, ' ');
const paras = (t) => str(t).split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);

function row(r, full = false) {
  if (!r) return null;
  const o = { id: r.id, kind: r.kind, title: r.title, char_name: r.char_name, char_id: r.char_id, from_chat: r.from_chat, paper: r.paper, pinned: !!r.pinned,
    picks: J(r.picks, []), marks: J(r.marks, []), pos: r.pos, msg_count: r.msg_count, drawn: r.drawn, created_at: r.created_at, updated_at: r.updated_at };
  if (r.kind === 'text') { o.preview = plain(r.text).slice(0, 140); o.length = r.text.length; if (full) o.text = r.text; }
  else { const m = db.prepare('SELECT content FROM keep_msgs WHERE keep_id = ? ORDER BY idx LIMIT 2').all(r.id); o.preview = plain(m.map((x) => x.content).join(' ')).slice(0, 140); }
  return o;
}

export function listKeeps({ q = '', char = '' } = {}) {
  let rows = db.prepare('SELECT * FROM keeps ORDER BY pinned DESC, updated_at DESC').all();
  if (char) rows = rows.filter((r) => (char === '__none' ? !r.char_name : r.char_name === char));
  if (q) {
    const k = q.toLowerCase();
    const hitLog = new Set(db.prepare("SELECT DISTINCT keep_id FROM keep_msgs WHERE lower(content) LIKE ? ESCAPE '\\'").all(`%${k.replace(/[%_\\]/g, '\\$&')}%`).map((x) => x.keep_id));
    rows = rows.filter((r) => r.title.toLowerCase().includes(k) || r.char_name.toLowerCase().includes(k) || r.text.toLowerCase().includes(k) || hitLog.has(r.id));
  }
  const chars = db.prepare("SELECT char_name AS name, COUNT(*) AS n FROM keeps GROUP BY char_name ORDER BY n DESC").all();
  return { items: rows.map((r) => row(r)), chars, total: db.prepare('SELECT COUNT(*) AS n FROM keeps').get().n };
}

export function getKeep(id, { from = 0, limit = 200 } = {}) {
  const r = db.prepare('SELECT * FROM keeps WHERE id = ?').get(id);
  if (!r) return null;
  const o = row(r, true);
  if (r.kind === 'log') o.messages = db.prepare('SELECT idx, role, name, content FROM keep_msgs WHERE keep_id = ? AND idx >= ? ORDER BY idx LIMIT ?').all(id, Math.max(0, from | 0), Math.min(2000, Math.max(1, limit | 0)));
  return o;
}

const insertMsgs = (id, msgs) => {
  const st = db.prepare('INSERT INTO keep_msgs (keep_id, idx, role, name, content) VALUES (?, ?, ?, ?, ?)');
  msgs.forEach((m, i) => st.run(id, i, m.role === 'user' ? 'user' : 'assistant', str(m.name, 60), clean(m.content)));
};

export function createKeep(b = {}) {
  const id = newId(); const t = now();
  const msgs = Array.isArray(b.messages) ? b.messages.filter((m) => clean(m?.content)).slice(0, 50000) : null;
  const kind = msgs && msgs.length ? 'log' : 'text';
  const text = kind === 'text' ? clean(b.text) : '';
  if (kind === 'text' && !text) throw new Error('간직할 글이 비어 있어요.');
  const title = str(b.title, 80).trim() || (kind === 'text' ? text.split('\n')[0].replace(/[*"“”]/g, '').slice(0, 30) : '이름 없는 기록');
  db.transaction(() => {
    db.prepare('INSERT INTO keeps (id, kind, title, char_name, char_id, from_chat, text, paper, msg_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, kind, title, str(b.char_name, 60).trim(), b.char_id || null, b.from_chat || null, text, KEEP_PAPERS.includes(b.paper) ? b.paper : 'cream', msgs?.length || 0, t, t);
    if (kind === 'log') insertMsgs(id, msgs);
  })();
  return getKeep(id, { limit: 1 });
}

// 대화방 메시지 하나 → 글 한 편
export function keepMessage(msgId) {
  const m = db.prepare('SELECT m.*, c.title AS chat_title, c.character_id FROM messages m JOIN chats c ON c.id = m.chat_id WHERE m.id = ?').get(msgId);
  if (!m) throw new Error('메시지를 찾지 못했어요.');
  const content = J(m.swipes, [''])[m.swipe_idx] ?? '';
  const ch = db.prepare('SELECT id, name FROM characters WHERE id = ?').get(m.speaker_id || m.character_id);
  const names = namesOf(m.chat_id);
  return createKeep({ text: fill(content, names), char_name: m.role === 'user' ? names.user : ch?.name || '', char_id: ch?.id || null, from_chat: m.chat_id, title: `${m.chat_title || '대화'} · ${m.seq + 1}번째` });
}

function namesOf(chatId) {
  const c = db.prepare('SELECT c.*, ch.name AS char_name FROM chats c LEFT JOIN characters ch ON ch.id = c.character_id WHERE c.id = ?').get(chatId);
  let user = '나';
  try { user = settingsFor(chatId).user_name || '나'; } catch {}
  return { user, char: c?.char_name || '', chat: c };
}
const fill = (t, n) => str(t).replace(/\{\{user\}\}/gi, n.user).replace(/\{\{char\}\}/gi, n.char);

// 대화방 통째로 → 기록
export function keepChat(chatId, { title } = {}) {
  const n = namesOf(chatId);
  if (!n.chat) throw new Error('대화방을 찾지 못했어요.');
  const chars = new Map(db.prepare('SELECT id, name FROM characters').all().map((x) => [x.id, x.name]));
  const msgs = db.prepare('SELECT * FROM messages WHERE chat_id = ? ORDER BY seq').all(chatId)
    .map((m) => ({ role: m.role, name: m.role === 'user' ? n.user : chars.get(m.speaker_id || n.chat.character_id) || n.char, content: fill(J(m.swipes, [''])[m.swipe_idx] ?? '', n) }));
  if (!msgs.length) throw new Error('이 대화방엔 아직 메시지가 없어요.');
  return createKeep({ messages: msgs, title: title || n.chat.title || '대화 기록', char_name: n.char, char_id: n.chat.character_id, from_chat: chatId });
}

// 로그 파일 읽기: [1] USER: / [2] AI: 형식, {"messages":[...]} JSON. 못 읽으면 null
export function parseKeepLog(text) {
  const t = str(text).replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '').trim();
  if (!t) return null;
  if (t.startsWith('{') || t.startsWith('[')) {
    const j = J(t, null);
    const arr = Array.isArray(j) ? j : Array.isArray(j?.messages) ? j.messages : null;
    if (arr) {
      const out = arr.map((m) => ({ role: /^(user|human|유저|나)$/i.test(str(m?.role || m?.sender)) || m?.is_user === true ? 'user' : 'assistant', name: str(m?.name, 60), content: str(m?.content ?? m?.text ?? m?.mes) })).filter((m) => m.content.trim());
      if (out.length) return out;
    }
  }
  const re = /^\s*\[\s*\d+\s*\]\s*(USER|AI|ASSISTANT|CHAR|BOT)\s*:\s*$/i;
  const lines = t.split('\n'); const out = []; let cur = null;
  for (const l of lines) {
    const m = l.match(re);
    if (m) { if (cur) out.push(cur); cur = { role: /^user$/i.test(m[1]) ? 'user' : 'assistant', content: '' }; }
    else if (cur) cur.content += (cur.content ? '\n' : '') + l;
  }
  if (cur) out.push(cur);
  const ok = out.map((m) => ({ ...m, content: m.content.trim() })).filter((m) => m.content);
  return ok.length >= 2 ? ok : null;
}

export function updateKeep(id, b = {}) {
  const r = db.prepare('SELECT * FROM keeps WHERE id = ?').get(id);
  if (!r) throw new Error('찾지 못했어요.');
  const set = {};
  if (b.title !== undefined) set.title = str(b.title, 80).trim() || r.title;
  if (b.char_name !== undefined) set.char_name = str(b.char_name, 60).trim();
  if (b.char_id !== undefined) set.char_id = b.char_id || null;
  if (b.paper !== undefined && KEEP_PAPERS.includes(b.paper)) set.paper = b.paper;
  if (b.pinned !== undefined) set.pinned = b.pinned ? 1 : 0;
  if (Array.isArray(b.picks)) set.picks = JSON.stringify([...new Set(b.picks.map((x) => x | 0).filter((x) => x >= 0))].sort((a, c) => a - c).slice(0, 5000));
  if (Array.isArray(b.marks)) set.marks = JSON.stringify(b.marks.slice(0, 200).map((m) => ({ at: Math.max(0, m?.at | 0), label: str(m?.label, 60), t: m?.t || now() })));
  if (b.pos !== undefined) set.pos = Math.max(0, b.pos | 0);
  if (b.text !== undefined && r.kind === 'text') { const t = clean(b.text); if (!t) throw new Error('빈 글은 저장할 수 없어요.'); set.text = t; }
  const keys = Object.keys(set);
  const touch = keys.some((k) => !['pos', 'marks'].includes(k)); // 읽은 자리·책갈피는 순서를 안 바꾼다
  if (keys.length) db.prepare(`UPDATE keeps SET ${keys.map((k) => `${k} = @${k}`).join(', ')}${touch ? ', updated_at = @t' : ''} WHERE id = @id`).run({ ...set, t: now(), id });
  return getKeep(id, { limit: 1 });
}

export function editKeepMsg(id, idx, content) {
  const c = clean(content);
  if (!c) throw new Error('빈 글은 저장할 수 없어요.');
  const r = db.prepare('UPDATE keep_msgs SET content = ? WHERE keep_id = ? AND idx = ?').run(c, id, idx | 0);
  if (!r.changes) throw new Error('찾지 못했어요.');
  db.prepare('UPDATE keeps SET updated_at = ? WHERE id = ?').run(now(), id);
  return { idx: idx | 0, content: c };
}

export const deleteKeep = (id) => db.prepare('DELETE FROM keeps WHERE id = ?').run(id).changes > 0;

export function searchKeep(id, q) {
  const k = str(q, 100).trim().toLowerCase(); if (!k) return [];
  const r = db.prepare('SELECT * FROM keeps WHERE id = ?').get(id); if (!r) return [];
  const units = r.kind === 'text' ? paras(r.text).map((c, i) => ({ at: i, c })) : db.prepare('SELECT idx, content FROM keep_msgs WHERE keep_id = ? ORDER BY idx').all(id).map((m) => ({ at: m.idx, c: m.content }));
  const out = [];
  for (const u of units) {
    const low = u.c.toLowerCase(); let i = low.indexOf(k);
    while (i >= 0 && out.length < 300) { out.push({ at: u.at, snippet: `${i > 30 ? '…' : ''}${u.c.slice(Math.max(0, i - 30), i + k.length + 40)}` }); i = low.indexOf(k, i + k.length); }
  }
  return out;
}

// 쪽지 한 장 뽑기: 쪽지 구간(없으면 전체)에서 문단 하나
const NOTE_MAX = 420;
function cutNote(t) {
  if (t.length <= NOTE_MAX) return t;
  const s = t.slice(0, NOTE_MAX); const end = Math.max(s.lastIndexOf('. '), s.lastIndexOf('다.'), s.lastIndexOf('." '), s.lastIndexOf('”'), s.lastIndexOf('\n'));
  return `${s.slice(0, end > 160 ? end + 1 : NOTE_MAX).trim()}…`;
}
export function drawNote({ char = '', not = '' } = {}) {
  let rows = db.prepare('SELECT * FROM keeps').all();
  if (char) rows = rows.filter((r) => r.char_name === char);
  if (!rows.length) return null;
  // 기록이 길수록 조금 더 자주 (긴 로그 하나가 독차지하지는 않게)
  const w = rows.map((r) => Math.sqrt(1 + (r.kind === 'log' ? r.msg_count : paras(r.text).length)));
  for (let tries = 0; tries < 8; tries++) {
    let x = Math.random() * w.reduce((a, b) => a + b, 0); let r = rows[0];
    for (let i = 0; i < rows.length; i++) { x -= w[i]; if (x <= 0) { r = rows[i]; break; } }
    const picks = J(r.picks, []);
    let at, body, who = '', role = '';
    if (r.kind === 'text') {
      const ps = paras(r.text); const pool = picks.length ? picks.filter((i) => i < ps.length) : ps.map((_, i) => i);
      if (!pool.length) continue;
      at = pool[Math.floor(Math.random() * pool.length)]; body = ps[at];
    } else {
      const pool = picks.length ? picks : null;
      const m = pool ? db.prepare('SELECT * FROM keep_msgs WHERE keep_id = ? AND idx = ?').get(r.id, pool[Math.floor(Math.random() * pool.length)])
        : db.prepare('SELECT * FROM keep_msgs WHERE keep_id = ? LIMIT 1 OFFSET ?').get(r.id, Math.floor(Math.random() * Math.max(1, r.msg_count)));
      if (!m) continue;
      at = m.idx; who = m.name; role = m.role;
      const ps = paras(m.content); body = pool ? m.content : ps[Math.floor(Math.random() * ps.length)] || m.content;
    }
    const key = `${r.id}:${at}`;
    if (key === not && rows.length + (r.msg_count || 0) > 2) continue;
    db.prepare('UPDATE keeps SET drawn = drawn + 1 WHERE id = ?').run(r.id);
    return { keep_id: r.id, at, title: r.title, char_name: r.char_name, kind: r.kind, paper: r.paper, who, role, text: cutNote(clean(body)), key };
  }
  return null;
}

export function exportKeeps() {
  const items = db.prepare('SELECT * FROM keeps ORDER BY created_at').all().map((r) => ({ ...r, picks: J(r.picks, []), marks: J(r.marks, []),
    messages: r.kind === 'log' ? db.prepare('SELECT role, name, content FROM keep_msgs WHERE keep_id = ? ORDER BY idx').all(r.id) : undefined }));
  return { app: 'sumsum-keep', version: 1, at: now(), items };
}
export function importKeeps(data) {
  if (data?.app !== 'sumsum-keep' || !Array.isArray(data.items)) throw new Error('베어포켓 파일이 아니에요.');
  let n = 0;
  db.transaction(() => {
    for (const it of data.items) {
      try {
        const k = createKeep({ ...it, messages: it.kind === 'log' ? it.messages : undefined });
        updateKeep(k.id, { pinned: it.pinned, picks: it.picks, marks: it.marks, pos: it.pos });
        n++;
      } catch {}
    }
  })();
  return n;
}
