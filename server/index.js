import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, now, newId, getSettings, saveSettings } from './db.js';
import { parseCardFile, normalizeCard } from './cards.js';
import { buildMessages, fillMacros } from './prompt.js';
import { streamChat, cacheRatio } from './openrouter.js';
import { authEnabled, loginRoute, logoutRoute, requireAuth } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const API_KEY = process.env.OPENROUTER_API_KEY || '';

const app = express();
app.set('trust proxy', process.env.TRUST_PROXY === '1');
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// ---------- 로그인 ----------
app.post('/api/login', loginRoute);
app.post('/api/logout', logoutRoute);
app.get('/api/me', (req, res, next) => requireAuth(req, res, () => res.json({ ok: true, auth: authEnabled, hasKey: !!API_KEY })));
app.use('/api', requireAuth);

// ---------- 도우미 ----------
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const getChar = (id) => {
  const r = db.prepare('SELECT id, name, card, avatar_type, created_at, updated_at FROM characters WHERE id = ?').get(id);
  return r ? { ...r, card: parse(r.card, {}) } : null;
};
const msgRow = (r) => {
  const swipes = parse(r.swipes, ['']);
  return { id: r.id, seq: r.seq, role: r.role, content: swipes[r.swipe_idx] ?? '', swipe_idx: r.swipe_idx, swipe_count: swipes.length, usage: parse(r.usage, null), created_at: r.created_at };
};
const listMessages = (chatId) => db.prepare('SELECT * FROM messages WHERE chat_id = ? ORDER BY seq').all(chatId).map(msgRow);
const nextSeq = (chatId) => (db.prepare('SELECT MAX(seq) AS m FROM messages WHERE chat_id = ?').get(chatId).m ?? -1) + 1;
const touchChat = (id) => db.prepare('UPDATE chats SET updated_at = ? WHERE id = ?').run(now(), id);

// ---------- 설정 ----------
app.get('/api/settings', (req, res) => res.json(getSettings()));
app.put('/api/settings', (req, res) => res.json(saveSettings(req.body || {})));

// ---------- 캐릭터 ----------
app.get('/api/characters', (req, res) => {
  const rows = db.prepare(`
    SELECT c.id, c.name, c.card, c.avatar_type, c.updated_at,
      (SELECT id FROM chats WHERE character_id = c.id ORDER BY updated_at DESC LIMIT 1) AS last_chat_id,
      (SELECT updated_at FROM chats WHERE character_id = c.id ORDER BY updated_at DESC LIMIT 1) AS last_chat_at
    FROM characters c ORDER BY COALESCE(last_chat_at, c.updated_at) DESC`).all();
  res.json(rows.map((r) => {
    const card = parse(r.card, {});
    return { id: r.id, name: r.name, tags: card.tags || [], intro: (card.creator_notes || card.description || '').slice(0, 80), has_avatar: !!r.avatar_type, last_chat_id: r.last_chat_id, last_chat_at: r.last_chat_at };
  }));
});

app.post('/api/characters/import', express.raw({ type: '*/*', limit: '25mb' }), (req, res) => {
  try {
    if (!req.body?.length) throw new Error('파일이 비어 있어요.');
    const { card, avatar, avatarType } = parseCardFile(req.body);
    const id = newId();
    db.prepare('INSERT INTO characters(id, name, card, avatar, avatar_type, created_at, updated_at) VALUES(?,?,?,?,?,?,?)')
      .run(id, card.name, JSON.stringify(card), avatar, avatarType, now(), now());
    res.json({ id, name: card.name });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/characters', (req, res) => {
  try {
    const card = normalizeCard(req.body || {});
    const id = newId();
    db.prepare('INSERT INTO characters(id, name, card, created_at, updated_at) VALUES(?,?,?,?,?)').run(id, card.name, JSON.stringify(card), now(), now());
    res.json({ id, name: card.name });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.get('/api/characters/:id', (req, res) => {
  const c = getChar(req.params.id);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  res.json({ id: c.id, name: c.name, card: c.card, has_avatar: !!c.avatar_type });
});

app.put('/api/characters/:id', (req, res) => {
  const c = getChar(req.params.id);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  try {
    const card = normalizeCard({ ...c.card, ...(req.body || {}) });
    db.prepare('UPDATE characters SET name = ?, card = ?, updated_at = ? WHERE id = ?').run(card.name, JSON.stringify(card), now(), c.id);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.get('/api/characters/:id/avatar', (req, res) => {
  const r = db.prepare('SELECT avatar, avatar_type FROM characters WHERE id = ?').get(req.params.id);
  if (!r?.avatar) return res.status(404).end();
  res.setHeader('Content-Type', r.avatar_type || 'image/png');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.end(r.avatar);
});

app.delete('/api/characters/:id', (req, res) => {
  db.prepare('DELETE FROM characters WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- 채팅 ----------
app.get('/api/chats', (req, res) => {
  const where = req.query.character_id ? 'WHERE ch.character_id = ?' : '';
  const args = req.query.character_id ? [req.query.character_id] : [];
  res.json(db.prepare(`SELECT ch.id, ch.title, ch.character_id, ch.updated_at, c.name AS character_name FROM chats ch JOIN characters c ON c.id = ch.character_id ${where} ORDER BY ch.updated_at DESC LIMIT 200`).all(...args));
});

app.post('/api/chats', (req, res) => {
  const c = getChar(req.body?.character_id);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  const s = getSettings();
  const id = newId();
  const count = db.prepare('SELECT COUNT(*) AS n FROM chats WHERE character_id = ?').get(c.id).n;
  db.prepare('INSERT INTO chats(id, character_id, title, created_at, updated_at) VALUES(?,?,?,?,?)').run(id, c.id, `제 ${count + 1} 장`, now(), now());
  const greetings = [c.card.first_mes, ...(c.card.alternate_greetings || [])].map((g) => fillMacros(g, { char: c.name, user: s.user_name })).filter((g) => g.trim());
  if (greetings.length) {
    db.prepare('INSERT INTO messages(id, chat_id, seq, role, swipes, swipe_idx, created_at) VALUES(?,?,?,?,?,?,?)').run(newId(), id, 0, 'assistant', JSON.stringify(greetings), 0, now());
  }
  res.json({ id });
});

app.get('/api/chats/:id', (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  const c = getChar(chat.character_id);
  res.json({ chat, character: { id: c.id, name: c.name, has_avatar: !!c.avatar_type, tags: c.card.tags || [] }, messages: listMessages(chat.id) });
});

app.patch('/api/chats/:id', (req, res) => {
  if (typeof req.body?.title === 'string') db.prepare('UPDATE chats SET title = ? WHERE id = ?').run(req.body.title.slice(0, 100), req.params.id);
  res.json({ ok: true });
});

app.delete('/api/chats/:id', (req, res) => {
  db.prepare('DELETE FROM chats WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// 메시지 수정 / 답변 넘기기
app.patch('/api/messages/:id', (req, res) => {
  const r = db.prepare('SELECT * FROM messages WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: '메시지가 없어요.' });
  const swipes = parse(r.swipes, ['']);
  let idx = r.swipe_idx;
  if (Number.isInteger(req.body?.swipe_idx)) idx = Math.max(0, Math.min(swipes.length - 1, req.body.swipe_idx));
  if (typeof req.body?.content === 'string') swipes[idx] = req.body.content;
  db.prepare('UPDATE messages SET swipes = ?, swipe_idx = ? WHERE id = ?').run(JSON.stringify(swipes), idx, r.id);
  res.json(msgRow({ ...r, swipes: JSON.stringify(swipes), swipe_idx: idx }));
});

// 이 메시지와 그 뒤를 모두 지운다 (되감기)
app.delete('/api/messages/:id', (req, res) => {
  const r = db.prepare('SELECT chat_id, seq FROM messages WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: '메시지가 없어요.' });
  db.prepare('DELETE FROM messages WHERE chat_id = ? AND seq >= ?').run(r.chat_id, r.seq);
  res.json({ ok: true });
});

// 캐시 통계
app.get('/api/chats/:id/stats', (req, res) => {
  const rows = db.prepare("SELECT usage FROM messages WHERE chat_id = ? AND role = 'assistant' AND usage IS NOT NULL ORDER BY seq DESC LIMIT 20").all(req.params.id);
  const us = rows.map((r) => parse(r.usage, null)).filter(Boolean);
  const prompt = us.reduce((a, u) => a + (u.prompt_tokens || 0), 0);
  const cached = us.reduce((a, u) => a + (u.prompt_tokens_details?.cached_tokens || 0), 0);
  res.json({ turns: us.length, prompt_tokens: prompt, cached_tokens: cached, ratio: prompt ? cached / prompt : 0, last: us[0] || null });
});

// ---------- 생성 (SSE) ----------
function sse(res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  return (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

async function generate(req, res, { chatId, targetId, history }) {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
  const c = getChar(chat.character_id);
  const s = getSettings();
  const { messages, dropped } = buildMessages({ settings: s, card: c.card, history });
  const send = sse(res);
  const ctrl = new AbortController();
  res.on('close', () => { if (!res.writableEnded) ctrl.abort(); });

  const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(targetId);
  const swipes = parse(row.swipes, []);
  const idx = swipes.length && swipes[swipes.length - 1] === '' ? swipes.length - 1 : swipes.push('') - 1;
  let text = '';
  const save = (usage) => {
    swipes[idx] = text;
    db.prepare('UPDATE messages SET swipes = ?, swipe_idx = ?, usage = COALESCE(?, usage) WHERE id = ?').run(JSON.stringify(swipes), idx, usage ? JSON.stringify(usage) : null, targetId);
    touchChat(chatId);
  };
  save(null);
  send('start', { id: targetId, swipe_idx: idx, swipe_count: swipes.length, dropped });

  try {
    const out = await streamChat({
      apiKey: API_KEY,
      signal: ctrl.signal,
      body: {
        model: s.model,
        messages,
        temperature: Number(s.temperature),
        max_tokens: Number(s.max_tokens),
        session_id: chatId // 같은 채팅은 같은 공급자로 보내 캐시를 살린다
      },
      onDelta: (d) => { text += d; send('delta', { t: d }); }
    });
    text = out.text || text;
    save(out.usage);
    send('done', { id: targetId, content: text, usage: out.usage, cache_ratio: cacheRatio(out.usage) });
  } catch (e) {
    save(null);
    if (!ctrl.signal.aborted) send('error', { error: e.message });
  }
  res.end();
}

app.post('/api/chats/:id/send', async (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  const userText = String(req.body?.text || '').trim();
  if (userText) {
    db.prepare('INSERT INTO messages(id, chat_id, seq, role, swipes, swipe_idx, created_at) VALUES(?,?,?,?,?,?,?)')
      .run(newId(), chat.id, nextSeq(chat.id), 'user', JSON.stringify([userText]), 0, now());
  }
  const history = listMessages(chat.id).map((m) => ({ role: m.role, content: m.content }));
  if (!history.length || history[history.length - 1].role !== 'user') return res.status(400).json({ error: '보낼 내용이 없어요.' });
  const targetId = newId();
  db.prepare('INSERT INTO messages(id, chat_id, seq, role, swipes, swipe_idx, created_at) VALUES(?,?,?,?,?,?,?)')
    .run(targetId, chat.id, nextSeq(chat.id), 'assistant', JSON.stringify(['']), 0, now());
  await generate(req, res, { chatId: chat.id, targetId, history });
});

app.post('/api/chats/:id/regenerate', async (req, res) => {
  const msgs = listMessages(req.params.id);
  const last = msgs[msgs.length - 1];
  if (!last || last.role !== 'assistant' || msgs.length < 2) return res.status(400).json({ error: '다시 쓸 답변이 없어요.' });
  const history = msgs.slice(0, -1).map((m) => ({ role: m.role, content: m.content }));
  await generate(req, res, { chatId: req.params.id, targetId: last.id, history });
});

// ---------- 화면 ----------
app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

app.listen(PORT, () => {
  console.log(`ENKI-FORM: http://localhost:${PORT}`);
  if (!authEnabled) console.warn('경고: ENKI_PASSWORD가 비어 있어서 로그인 없이 열려 있어요. 서버에 올릴 땐 꼭 정해 주세요.');
  if (!API_KEY) console.warn('경고: OPENROUTER_API_KEY가 비어 있어요.');
});
