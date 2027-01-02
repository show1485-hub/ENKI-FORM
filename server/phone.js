// 숨숨폰: 대화방(이야기)마다 하나씩 있는 세계관 속 휴대폰.
// 메시지 · 연락처 · 메모 · SNS(X / 인스타그램) · 일정 · 갤러리 · 날씨. 내 폰과 캐릭터 폰(훔쳐보기).
// 원작 Pocket(라이선스 없음)의 코드는 쓰지 않고, 기능 아이디어만 참고해 새로 만들었다.
import { db, now, newId } from './db.js';
import { pickJson as looseJson } from './places.js';
import { complete } from './openrouter.js';

db.exec(`
CREATE TABLE IF NOT EXISTS phone (chat_id TEXT PRIMARY KEY REFERENCES chats(id) ON DELETE CASCADE, config TEXT NOT NULL DEFAULT '{}', weather TEXT, weather_at INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS phone_contacts (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'npc', character_id TEXT, relation TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS phone_threads (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE, owner TEXT NOT NULL, members TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', read_at INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS phone_msgs (id TEXT PRIMARY KEY, thread_id TEXT NOT NULL REFERENCES phone_threads(id) ON DELETE CASCADE, sender TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'text', text TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_phone_msgs ON phone_msgs(thread_id, created_at);
CREATE TABLE IF NOT EXISTS phone_notes (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE, owner TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', pinned INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS phone_posts (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE, app TEXT NOT NULL, author TEXT NOT NULL, handle TEXT NOT NULL DEFAULT '', text TEXT NOT NULL, likes INTEGER NOT NULL DEFAULT 0, liked INTEGER NOT NULL DEFAULT 0, mine INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS phone_comments (id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES phone_posts(id) ON DELETE CASCADE, author TEXT NOT NULL, text TEXT NOT NULL, mine INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS phone_events (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE, title TEXT NOT NULL, when_text TEXT NOT NULL DEFAULT '', participants TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', done INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
`);

const P = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const COLORS = ['#E0825A', '#5B8BD6', '#C9A227', '#7FA86B', '#B57AC7', '#D86A8C', '#4FA3A5', '#8E7A66'];
export const PHONE_DEFAULT = { reflect: false, wallpaper: 'cream', sns_lang: 'world', sns_photo: true };

// SNS 게시물: 위치·번역·인증·사진(NAI) 칸 추가
{
  const add = (t, c, def) => { if (!db.prepare(`PRAGMA table_info(${t})`).all().some((x) => x.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
  add('phone_posts', 'location', "TEXT NOT NULL DEFAULT ''");
  add('phone_posts', 'text_ko', "TEXT NOT NULL DEFAULT ''");
  add('phone_posts', 'verified', 'INTEGER NOT NULL DEFAULT 0');
  add('phone_posts', 'author_cid', 'TEXT');
  add('phone_posts', 'comments_total', 'INTEGER NOT NULL DEFAULT 0');
  add('phone_posts', 'shares', 'INTEGER NOT NULL DEFAULT 0');
  add('phone_posts', 'views', 'INTEGER NOT NULL DEFAULT 0');
  add('phone_posts', 'saved', 'INTEGER NOT NULL DEFAULT 0');
  add('phone_posts', 'image_desc', "TEXT NOT NULL DEFAULT ''");
  add('phone_posts', 'image_prompt', "TEXT NOT NULL DEFAULT ''");
  add('phone_posts', 'image_status', "TEXT NOT NULL DEFAULT ''"); // '' 없음 · pending · done · error
  add('phone_posts', 'image_err', "TEXT NOT NULL DEFAULT ''");
  add('phone_posts', 'image', 'BLOB');
  add('phone_comments', 'text_ko', "TEXT NOT NULL DEFAULT ''");
  add('phone_comments', 'likes', 'INTEGER NOT NULL DEFAULT 0');
  add('phone_comments', 'handle', "TEXT NOT NULL DEFAULT ''");
  add('phone_comments', 'author_cid', 'TEXT');
}

// ---------- 설정 ----------
export function phoneConfig(chatId) {
  const r = db.prepare('SELECT config FROM phone WHERE chat_id = ?').get(chatId);
  return { ...PHONE_DEFAULT, ...P(r?.config, {}) };
}
export function savePhoneConfig(chatId, c) {
  const v = { ...phoneConfig(chatId), reflect: !!c.reflect, wallpaper: String(c.wallpaper || 'cream').slice(0, 20), sns_lang: c.sns_lang === 'ko' ? 'ko' : 'world', sns_photo: c.sns_photo !== false };
  db.prepare('INSERT INTO phone(chat_id, config) VALUES(?,?) ON CONFLICT(chat_id) DO UPDATE SET config = excluded.config').run(chatId, JSON.stringify(v));
  return v;
}

// ---------- 연락처 ----------
const contactRow = (r) => r && ({ id: r.id, name: r.name, kind: r.kind, character_id: r.character_id, relation: r.relation, bio: r.bio, color: r.color, has_avatar: r.character_id ? !!db.prepare('SELECT avatar_type FROM characters WHERE id = ?').get(r.character_id)?.avatar_type : false });
export function listContacts(chatId) { return db.prepare('SELECT * FROM phone_contacts WHERE chat_id = ? ORDER BY kind, name').all(chatId).map(contactRow); }
export const getContact = (id) => contactRow(db.prepare('SELECT * FROM phone_contacts WHERE id = ?').get(id));
// 대화방의 캐릭터(그룹이면 멤버 전원)는 늘 연락처에 있다
export function ensureCast(chatId, cast) {
  const have = listContacts(chatId);
  for (const c of cast) {
    if (have.some((x) => x.character_id === c.id)) continue;
    addContact(chatId, { name: c.name, kind: 'char', character_id: c.id, relation: '', bio: '' });
  }
  return listContacts(chatId);
}
export function addContact(chatId, { name, kind = 'npc', character_id = null, relation = '', bio = '' }) {
  name = String(name || '').trim().slice(0, 40);
  if (!name) throw new Error('이름을 적어 주세요.');
  const dupe = db.prepare('SELECT id FROM phone_contacts WHERE chat_id = ? AND name = ?').get(chatId, name);
  if (dupe) return getContact(dupe.id);
  const id = newId();
  const n = db.prepare('SELECT COUNT(*) AS n FROM phone_contacts WHERE chat_id = ?').get(chatId).n;
  db.prepare('INSERT INTO phone_contacts(id, chat_id, name, kind, character_id, relation, bio, color, created_at) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(id, chatId, name, kind === 'char' ? 'char' : 'npc', character_id, String(relation).slice(0, 60), String(bio).slice(0, 600), COLORS[n % COLORS.length], now());
  return getContact(id);
}
export function updateContact(id, b) {
  const c = getContact(id); if (!c) throw new Error('연락처가 없어요.');
  db.prepare('UPDATE phone_contacts SET name = ?, relation = ?, bio = ? WHERE id = ?').run(String(b.name ?? c.name).slice(0, 40) || c.name, String(b.relation ?? c.relation).slice(0, 60), String(b.bio ?? c.bio).slice(0, 600), id);
  return getContact(id);
}
export const deleteContact = (id) => db.prepare("DELETE FROM phone_contacts WHERE id = ? AND kind = 'npc'").run(id);

// ---------- 메시지 ----------
const threadRow = (r) => {
  const last = db.prepare('SELECT sender, kind, text, created_at FROM phone_msgs WHERE thread_id = ? ORDER BY created_at DESC LIMIT 1').get(r.id);
  const unread = db.prepare("SELECT COUNT(*) AS n FROM phone_msgs WHERE thread_id = ? AND created_at > ? AND sender != ?").get(r.id, r.read_at, r.owner).n;
  return { id: r.id, owner: r.owner, members: P(r.members, []), title: r.title, updated_at: r.updated_at, last, unread };
};
// owner: 'me' 또는 캐릭터 연락처 id. 캐릭터 폰에는 그 캐릭터가 가진 대화 + 내가 그 캐릭터와 한 대화가 보인다.
export function listThreads(chatId, owner = 'me') {
  const rows = db.prepare('SELECT * FROM phone_threads WHERE chat_id = ? ORDER BY updated_at DESC').all(chatId);
  return rows.filter((r) => r.owner === owner || (owner !== 'me' && r.owner === 'me' && P(r.members, []).includes(owner))).map(threadRow);
}
export function getThread(id) { const r = db.prepare('SELECT * FROM phone_threads WHERE id = ?').get(id); return r ? { ...threadRow(r), chat_id: r.chat_id } : null; }
export function threadMsgs(id) { return db.prepare('SELECT id, sender, kind, text, created_at FROM phone_msgs WHERE thread_id = ? ORDER BY created_at').all(id); }
export function openThread(chatId, owner, members, title = '') {
  members = [...new Set(members)].filter(Boolean).sort();
  if (!members.length) throw new Error('대화할 사람을 골라 주세요.');
  const found = db.prepare('SELECT * FROM phone_threads WHERE chat_id = ? AND owner = ?').all(chatId, owner).find((r) => JSON.stringify(P(r.members, []).slice().sort()) === JSON.stringify(members));
  if (found) return getThread(found.id);
  const id = newId();
  db.prepare('INSERT INTO phone_threads(id, chat_id, owner, members, title, read_at, updated_at, created_at) VALUES(?,?,?,?,?,?,?,?)').run(id, chatId, owner, JSON.stringify(members), String(title).slice(0, 60), now(), now(), now());
  return getThread(id);
}
export function addMsg(threadId, sender, text, kind = 'text', at = now()) {
  const id = newId();
  db.prepare('INSERT INTO phone_msgs(id, thread_id, sender, kind, text, created_at) VALUES(?,?,?,?,?,?)').run(id, threadId, sender, ['text', 'photo', 'sticker'].includes(kind) ? kind : 'text', String(text).slice(0, 2000), at);
  db.prepare('UPDATE phone_threads SET updated_at = MAX(updated_at, ?) WHERE id = ?').run(at, threadId);
  return { id, sender, kind, text, created_at: at };
}
export const readThread = (id) => db.prepare('UPDATE phone_threads SET read_at = ? WHERE id = ?').run(now(), id);
export const deleteThread = (id) => db.prepare('DELETE FROM phone_threads WHERE id = ?').run(id);
export const deleteMsg = (id) => db.prepare('DELETE FROM phone_msgs WHERE id = ?').run(id);

// ---------- 메모 ----------
export const listNotes = (chatId, owner) => db.prepare('SELECT * FROM phone_notes WHERE chat_id = ? AND owner = ? ORDER BY pinned DESC, updated_at DESC').all(chatId, owner).map((r) => ({ ...r, pinned: !!r.pinned }));
export function saveNote(chatId, id, b) {
  if (id) { db.prepare('UPDATE phone_notes SET title = ?, body = ?, pinned = ?, updated_at = ? WHERE id = ?').run(String(b.title || '').slice(0, 80), String(b.body || '').slice(0, 8000), b.pinned ? 1 : 0, now(), id); return db.prepare('SELECT * FROM phone_notes WHERE id = ?').get(id); }
  const nid = newId();
  db.prepare('INSERT INTO phone_notes(id, chat_id, owner, title, body, pinned, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?)').run(nid, chatId, b.owner || 'me', String(b.title || '').slice(0, 80), String(b.body || '').slice(0, 8000), b.pinned ? 1 : 0, now(), now());
  return db.prepare('SELECT * FROM phone_notes WHERE id = ?').get(nid);
}
export const deleteNote = (id) => db.prepare('DELETE FROM phone_notes WHERE id = ?').run(id);

// ---------- SNS ----------
export function listPosts(chatId, app) {
  const cols = 'id, chat_id, app, author, handle, text, text_ko, location, verified, author_cid, likes, liked, mine, saved, shares, views, comments_total, image_desc, image_status, image_err, created_at';
  return db.prepare(`SELECT ${cols} FROM phone_posts WHERE chat_id = ? AND app = ? ORDER BY created_at DESC LIMIT 100`).all(chatId, app)
    .map((p) => ({ ...p, liked: !!p.liked, mine: !!p.mine, saved: !!p.saved, verified: !!p.verified, comments: db.prepare('SELECT * FROM phone_comments WHERE post_id = ? ORDER BY created_at').all(p.id).map((c) => ({ ...c, mine: !!c.mine })) }));
}
const num = (v, max = 1e9) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
export function addPost(chatId, app, { author, handle = '', text, text_ko = '', location = '', verified = false, author_cid = null, likes = 0, shares = 0, views = 0, comments_total = 0, image_desc = '', image_prompt = null, photo = false, mine = false, at = now() }) {
  const id = newId();
  db.prepare(`INSERT INTO phone_posts(id, chat_id, app, author, handle, text, text_ko, location, verified, author_cid, likes, shares, views, comments_total, image_desc, image_prompt, image_status, liked, mine, created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, chatId, app, String(author).slice(0, 40), String(handle).slice(0, 40), String(text).slice(0, 1500), String(text_ko || '').slice(0, 1500), String(location || '').slice(0, 60),
    verified ? 1 : 0, author_cid, num(likes), num(shares), num(views), num(comments_total), String(image_desc || '').slice(0, 300), image_prompt ? JSON.stringify(image_prompt) : '', photo && image_prompt ? 'pending' : '', 0, mine ? 1 : 0, at);
  return id;
}
export function addComment(postId, { author, handle = '', text, text_ko = '', likes = 0, author_cid = null, mine = false, at = now() }) {
  const id = newId();
  db.prepare('INSERT INTO phone_comments(id, post_id, author, handle, text, text_ko, likes, author_cid, mine, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id, postId, String(author).slice(0, 40), String(handle).slice(0, 40), String(text).slice(0, 800), String(text_ko || '').slice(0, 800), num(likes, 1e7), author_cid, mine ? 1 : 0, at);
  db.prepare('UPDATE phone_posts SET comments_total = MAX(comments_total, (SELECT COUNT(*) FROM phone_comments WHERE post_id = ?)) WHERE id = ?').run(postId, postId);
  return id;
}
export const savePost = (id) => db.prepare('UPDATE phone_posts SET saved = 1 - saved WHERE id = ?').run(id);
export const postImage = (id) => db.prepare('SELECT image FROM phone_posts WHERE id = ?').get(id)?.image;
export const nextPendingImage = () => db.prepare("SELECT id, chat_id, app, author_cid, image_prompt FROM phone_posts WHERE image_status = 'pending' ORDER BY created_at DESC LIMIT 1").get();
export const setPostImage = (id, png) => db.prepare("UPDATE phone_posts SET image = ?, image_status = 'done', image_err = '' WHERE id = ?").run(png, id);
export const failPostImage = (id, err) => db.prepare("UPDATE phone_posts SET image_status = 'error', image_err = ? WHERE id = ?").run(String(err).slice(0, 200), id);
export const retryPostImage = (id) => db.prepare("UPDATE phone_posts SET image_status = 'pending', image_err = '' WHERE id = ? AND image_prompt != ''").run(id);
export function likePost(id) { const p = db.prepare('SELECT liked, likes FROM phone_posts WHERE id = ?').get(id); if (!p) return; db.prepare('UPDATE phone_posts SET liked = ?, likes = ? WHERE id = ?').run(p.liked ? 0 : 1, Math.max(0, p.likes + (p.liked ? -1 : 1)), id); }
export const deletePost = (id) => db.prepare('DELETE FROM phone_posts WHERE id = ?').run(id);

// ---------- 일정 ----------
export const listEvents = (chatId) => db.prepare('SELECT * FROM phone_events WHERE chat_id = ? ORDER BY done, created_at').all(chatId).map((e) => ({ ...e, participants: P(e.participants, []), done: !!e.done }));
export function saveEvent(chatId, id, b) {
  const v = [String(b.title || '').slice(0, 80), String(b.when_text || '').slice(0, 60), JSON.stringify((b.participants || []).slice(0, 10)), String(b.note || '').slice(0, 400), b.done ? 1 : 0];
  if (!v[0]) throw new Error('일정 이름을 적어 주세요.');
  if (id) { db.prepare('UPDATE phone_events SET title = ?, when_text = ?, participants = ?, note = ?, done = ? WHERE id = ?').run(...v, id); return id; }
  const nid = newId();
  db.prepare('INSERT INTO phone_events(id, chat_id, title, when_text, participants, note, done, created_at) VALUES(?,?,?,?,?,?,?,?)').run(nid, chatId, ...v, now());
  return nid;
}
export const deleteEvent = (id) => db.prepare('DELETE FROM phone_events WHERE id = ?').run(id);

// ---------- 날씨 (세계관 속) ----------
export function getWeather(chatId) { const r = db.prepare('SELECT weather, weather_at FROM phone WHERE chat_id = ?').get(chatId); return r?.weather ? { ...P(r.weather, null), at: r.weather_at } : null; }
function setWeather(chatId, w) { db.prepare('INSERT INTO phone(chat_id, config, weather, weather_at) VALUES(?,?,?,?) ON CONFLICT(chat_id) DO UPDATE SET weather = excluded.weather, weather_at = excluded.weather_at').run(chatId, '{}', JSON.stringify(w), now()); }

// =====================================================================
// AI 생성
// =====================================================================
function pickJson(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = t.indexOf('{'); const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('AI가 JSON을 돌려주지 않았어요. 다시 해 주세요.');
  return JSON.parse(t.slice(a, b + 1));
}
// 생각하는 모델도 답이 비거나 잘리지 않게: 생각은 가볍게, 길이는 넉넉히, 잘린 JSON도 최대한 살려 읽는다
const ask = async (conn, chatId, sys, user, max = 2500) => {
  const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId, kind: 'phone' },
    body: { model: conn.model, temperature: 0.85, max_tokens: Math.max(max * 3, 6000), ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }), messages: [{ role: 'system', content: sys }, { role: 'user', content: user }] } });
  const j = looseJson(r.text);
  if (!j) throw new Error(r.finish === 'length' ? '답이 너무 길어 잘렸어요. 다시 해 주세요.' : 'AI가 JSON을 돌려주지 않았어요. 다시 해 주세요.');
  return j;
};

// ctx: { userName, persona, cast:[{name, brief}], lore, memories, recent }
function worldText(ctx, contacts) {
  return `[세계관·인물]
${ctx.cast.map((c) => `## ${c.name}\n${c.brief}`).join('\n\n')}
${ctx.persona ? `## ${ctx.userName} (나)\n${ctx.persona}\n` : ''}${ctx.lore ? `\n[세계관 설정]\n${ctx.lore}\n` : ''}
[연락처]
${contacts.map((c) => `- ${c.name}${c.relation ? ` (${c.relation})` : ''}${c.bio ? `: ${c.bio}` : ''}`).join('\n') || '(없음)'}
${ctx.memories ? `\n[지금까지의 줄거리]\n${ctx.memories}\n` : ''}
[최근 이야기]
${ctx.recent}`;
}
const PHONE_RULE = (ctx) => `너는 롤플레이 이야기 속 휴대폰을 움직이는 작가다. 세계관·인물 성격·지금까지의 이야기와 어긋나지 않게, 실제 메신저·SNS처럼 짧고 자연스러운 한국어로 쓴다. 이야기 속 지금 시각 감각을 지킨다. ${ctx.userName}(나)의 말은 내가 보낸 것만 쓰고 지어내지 않는다.`;
const nameOf = (contacts, userName, id) => (id === 'me' ? userName : contacts.find((c) => c.id === id)?.name || '?');

// 내가 보낸 메시지에 답장 (그룹이면 여러 명이 섞여서)
export async function replyThread({ conn, chatId, ctx, threadId }) {
  const t = getThread(threadId); const contacts = listContacts(chatId);
  const owner = t.owner;
  const others = t.members.filter((m) => m !== 'me' && m !== owner);
  const ownerName = owner === 'me' ? ctx.userName : nameOf(contacts, ctx.userName, owner);
  const talkers = others.map((id) => nameOf(contacts, ctx.userName, id));
  const hist = threadMsgs(threadId).slice(-40).map((m) => `${nameOf(contacts, ctx.userName, m.sender)}: ${m.kind === 'photo' ? `[사진] ${m.text}` : m.kind === 'sticker' ? `[스티커 ${m.text}]` : m.text}`).join('\n');
  const sys = `${PHONE_RULE(ctx)}\n지금은 ${ownerName}의 폰 메신저 대화방이다. 참여자: ${[ownerName, ...talkers].join(', ')}. ${ownerName}이 마지막으로 보낸 것에 대해 ${talkers.join(', ')} 쪽 답장을 쓴다. 한 사람이 여러 번 끊어 보내도 좋다(1~4개). 단톡이면 성격에 맞게 몇 명만 답해도 된다. 사진을 보낼 땐 kind "photo"에 사진 설명을 text로.\nJSON만: {"messages":[{"from":"이름","text":"...","kind":"text|photo|sticker"}]}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, contacts)}\n\n[이 대화방 기록]\n${hist || '(처음)'}`);
  const made = [];
  let at = now();
  for (const m of (out.messages || []).slice(0, 8)) {
    const c = contacts.find((x) => x.name === m.from) || contacts.find((x) => talkers.includes(x.name) && String(m.from || '').includes(x.name));
    if (!c || !t.members.includes(c.id) || !String(m.text || '').trim()) continue;
    at += 1200;
    made.push(addMsg(threadId, c.id, m.text, m.kind, at));
  }
  if (!made.length) throw new Error('답장이 오지 않았어요. 다시 해 주세요.');
  return made;
}

// 캐릭터 폰 훔쳐보기: 그 캐릭터가 NPC들과 나눈 대화를 만든다
export async function peekPhone({ conn, chatId, ctx, ownerId }) {
  const contacts = listContacts(chatId); const owner = getContact(ownerId);
  if (!owner) throw new Error('연락처가 없어요.');
  const have = listThreads(chatId, ownerId).filter((t) => t.owner === ownerId).map((t) => `- ${t.members.map((m) => nameOf(contacts, ctx.userName, m)).join(', ')}: ${t.last?.text?.slice(0, 40) || ''}`).join('\n');
  const sys = `${PHONE_RULE(ctx)}\n${owner.name}의 휴대폰 메신저를 몰래 들여다본다. ${owner.name}이 ${ctx.userName}이 아닌 다른 사람들(가족·친구·동료·단톡 등 세계관에 맞는 인물)과 나눈 대화방 2~3개를 만든다. 이야기 속 사건·${ctx.userName}에 대한 속마음이 은근히 드러나면 좋다. 새 인물이 필요하면 만들어도 되고 relation 에 관계를 적는다. 각 대화방 메시지 4~10개, ago_min 은 몇 분 전에 보냈는지(오래된 것부터 큰 수).\nJSON만: {"threads":[{"with":[{"name":"이름","relation":"관계"}],"title":"단톡방 이름(1:1이면 빈칸)","messages":[{"from":"이름","text":"...","ago_min":120}]}]}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, contacts)}${have ? `\n\n[이미 있는 대화방 — 겹치지 않게]\n${have}` : ''}`, 3500);
  const made = [];
  for (const th of (out.threads || []).slice(0, 4)) {
    const ids = [ownerId];
    for (const w of th.with || []) { const name = typeof w === 'string' ? w : w.name; if (!name || name === owner.name || name === ctx.userName) continue; ids.push((contacts.find((c) => c.name === name) || addContact(chatId, { name, relation: w.relation || '' })).id); }
    if (ids.length < 2) continue;
    const t = openThread(chatId, ownerId, ids, th.title || '');
    const fresh = listContacts(chatId);
    for (const m of th.messages || []) {
      const c = m.from === owner.name ? owner : fresh.find((x) => x.name === m.from);
      if (!c || !String(m.text || '').trim()) continue;
      addMsg(t.id, c.id, m.text, m.kind, now() - Math.max(0, Number(m.ago_min) || 0) * 60_000);
    }
    db.prepare('UPDATE phone_threads SET read_at = 0 WHERE id = ?').run(t.id);
    made.push(t.id);
  }
  if (!made.length) throw new Error('대화방을 만들지 못했어요. 다시 해 주세요.');
  return made;
}

// 이야기에서 NPC 찾아 연락처에 넣기
export async function discoverContacts({ conn, chatId, ctx }) {
  const contacts = listContacts(chatId);
  const sys = `${PHONE_RULE(ctx)}\n이야기와 세계관에 나온(또는 있을 법한) 인물 중 ${ctx.userName}이나 캐릭터의 휴대폰 연락처에 있을 사람을 3~6명 고른다. 이미 있는 연락처는 빼고, relation(관계)과 bio(한두 문장)를 쓴다.\nJSON만: {"contacts":[{"name":"","relation":"","bio":""}]}`;
  const out = await ask(conn, chatId, sys, worldText(ctx, contacts), 1500);
  return (out.contacts || []).slice(0, 8).filter((c) => c.name && !contacts.some((x) => x.name === c.name)).map((c) => addContact(chatId, c));
}

// 캐릭터의 비밀 일기
export async function writeDiary({ conn, chatId, ctx, ownerId }) {
  const contacts = listContacts(chatId); const owner = getContact(ownerId);
  const prev = listNotes(chatId, ownerId).slice(0, 3).map((n) => `- ${n.title}: ${n.body.slice(0, 80)}`).join('\n');
  const sys = `${PHONE_RULE(ctx)}\n${owner.name}의 휴대폰 메모 앱에 있는 비밀 일기 한 편을 쓴다. ${owner.name}의 말투·성격 그대로, 최근 이야기에 대한 솔직한 속마음. 5~12문장.\nJSON만: {"title":"","body":""}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, contacts)}${prev ? `\n\n[이전 일기 — 이어지게, 반복하지 않게]\n${prev}` : ''}`, 1500);
  return saveNote(chatId, null, { owner: ownerId, title: out.title || '오늘', body: out.body || '' });
}

// SNS 새로 고침: 등장인물과 바깥 사람들의 게시물 (사진은 NAI 태그까지 같이)
export const SNS_APPS = {
  chirp: { name: 'X', style: 'X(옛 트위터)처럼 짧은 글(140자 안팎), 해시태그·밈·혼잣말. 사진은 일부 게시물에만', photo: 'some' },
  nyang: { name: '인스타그램', style: '인스타그램처럼 모든 게시물에 사진 한 장 + 짧은 감성 글 + 해시태그 여러 개 + 위치 태그', photo: 'all' }
};
const langRule = (cfg) => (cfg.sns_lang === 'ko'
  ? '모든 글·댓글은 한국어로 쓰고 text_ko 는 비운다.'
  : '글·댓글은 그 계정 주인이 세계관에서 쓸 언어로 쓴다(일본 배경이면 일본어, 판타지면 그 세계의 공용어를 한국어로 등). 한국어가 아니면 text_ko 에 자연스러운 한국어 번역을, 한국어면 text_ko 는 비운다.');
const imgRule = (A) => `사진이 있는 게시물에는 photo 를 넣는다: desc(한국어 한 줄 사진 설명)와 tags(NovelAI용 영어 Danbooru 태그 — 인원수 태그 맨 앞, 장소·시간대·조명·구도·찍은 각도, 셀카/거울샷/남이 찍어 준 사진 같은 촬영 방식). 등장인물이 찍혔으면 chars 에 이름과 그 사진 속 동작·표정·옷 태그(외모는 내가 따로 붙인다). 바깥 사람이 찍혔으면 외모까지 tags 에. 음식·풍경 사진이면 chars 는 빈 배열. ${A.photo === 'all' ? '모든 게시물에 사진.' : '게시물 절반쯤만 사진.'}`;
const POST_SHAPE = '{"posts":[{"author":"표시 이름","handle":"아이디(@없이)","verified":false,"location":"","text":"","text_ko":"","likes":1234,"shares":12,"views":45000,"comments_total":87,"ago_min":30,"photo":{"desc":"","tags":"","chars":[{"name":"","tags":""}]},"comments":[{"author":"","handle":"","text":"","text_ko":"","likes":12,"ago_min":20}]}]}';

function castOf(contacts, name) { return contacts.find((c) => c.name === name || (name && c.kind === 'char' && name.includes(c.name))); }
function storePosts(chatId, app, posts, contacts, cfg, { mineFirst = null } = {}) {
  let n = 0;
  for (const p of posts) {
    if (!String(p.text || '').trim()) continue;
    const at = now() - num(p.ago_min, 60 * 24 * 30) * 60_000;
    const who = castOf(contacts, p.author);
    const ph = p.photo && (p.photo.tags || p.photo.desc) ? p.photo : null;
    const pid = addPost(chatId, app, { author: p.author || '익명', handle: String(p.handle || '').replace(/^@/, ''), verified: !!p.verified, location: p.location, text: p.text, text_ko: p.text_ko,
      likes: p.likes, shares: p.shares, views: p.views, comments_total: p.comments_total, author_cid: who?.id || null,
      image_desc: ph?.desc || '', image_prompt: ph ? { scene: String(ph.tags || ''), chars: (ph.chars || []).slice(0, 4) } : null, photo: !!ph && cfg.sns_photo, at });
    for (const c of (p.comments || []).slice(0, 8)) if (c.text) addComment(pid, { author: c.author || '익명', handle: String(c.handle || '').replace(/^@/, ''), text: c.text, text_ko: c.text_ko, likes: c.likes, author_cid: castOf(contacts, c.author)?.id || null, at: Math.min(now(), at + Math.max(1, num(p.ago_min) - num(c.ago_min)) * 60_000) });
    n++;
  }
  return n;
}
export async function refreshSns({ conn, chatId, ctx, app }) {
  const A = SNS_APPS[app]; if (!A) throw new Error('모르는 앱이에요.');
  const contacts = listContacts(chatId); const cfg = phoneConfig(chatId);
  const recent = listPosts(chatId, app).slice(0, 6).map((p) => `- ${p.author}: ${p.text.slice(0, 60)}`).join('\n');
  const sys = `${PHONE_RULE(ctx)}
세계관 속 SNS 「${A.name}」의 피드를 새로 채운다. ${A.style}.
- 등장인물 계정(성격·말투 그대로, 이야기 속 지금 일상)과 이야기를 아는 바깥 사람(팬·동네 사람·친구 등) 계정을 섞어 게시물 3~5개.
- 최근 이야기 사건이 은근히 드러나거나, 댓글에서 누군가 눈치채면 좋다 (예: "찍은 각도가 남친 시점 같은데").
- 인기 계정은 좋아요·조회수를 크게(수천~수만), 평범한 계정은 작게. comments_total 은 실제 보여 줄 댓글보다 많아도 된다.
- 각 게시물에 댓글 3~6개. 칭찬·질문·놀림·의심 등 다양하게, 게시물 주인이 답글을 다는 것도 좋다. 댓글마다 좋아요 수.
- ${langRule(cfg)}
- ${imgRule(A)}
- verified 는 유명한 계정만.
JSON만: ${POST_SHAPE}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, contacts)}${recent ? `\n\n[이미 있는 게시물 — 겹치지 않게]\n${recent}` : ''}`, 6000);
  const n = storePosts(chatId, app, (out.posts || []).slice(0, 6), contacts, cfg);
  if (!n) throw new Error('게시물이 오지 않았어요. 다시 해 주세요.');
  return n;
}
// 캐릭터가 지금 한 장 올리기
export async function charPost({ conn, chatId, ctx, app, ownerId }) {
  const A = SNS_APPS[app]; const contacts = listContacts(chatId); const cfg = phoneConfig(chatId); const who = getContact(ownerId);
  const sys = `${PHONE_RULE(ctx)}
${who.name}이 지금 「${A.name}」에 게시물 하나를 올린다. ${A.style}. 최근 이야기 속 일상·기분이 드러나게, ${who.name}의 성격 그대로.
- ${langRule(cfg)}
- ${imgRule({ photo: app === 'nyang' ? 'all' : 'some' })}
- 댓글 3~6개(팔로워·지인·등장인물), 게시물 주인 답글도 좋다.
JSON만: ${POST_SHAPE}`;
  const out = await ask(conn, chatId, sys, worldText(ctx, contacts), 3500);
  const posts = (out.posts || []).slice(0, 1).map((p) => ({ ...p, author: who.name, ago_min: 0 }));
  if (!storePosts(chatId, app, posts, contacts, cfg)) throw new Error('게시물이 오지 않았어요. 다시 해 주세요.');
}
// 내가 올릴 사진 설명 → NAI 태그
export async function photoTags({ conn, chatId, ctx, desc }) {
  const sys = `${PHONE_RULE(ctx)}\n${ctx.userName}이 SNS에 올릴 사진의 설명을 NovelAI용 영어 Danbooru 태그로 바꾼다. 인원수 태그 맨 앞, 장소·시간대·조명·구도·촬영 방식(셀카 등). 등장인물이 찍혔으면 chars 에 이름과 동작·표정 태그(외모는 내가 붙인다). ${ctx.userName} 자신이 찍혔으면 이름을 "${ctx.userName}"으로.\nJSON만: {"tags":"","chars":[{"name":"","tags":""}]}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, listContacts(chatId))}\n\n[사진 설명]\n${desc}`, 800);
  return { scene: String(out.tags || ''), chars: (out.chars || []).slice(0, 4) };
}

// 내 게시물·댓글에 반응
export async function snsReact({ conn, chatId, ctx, postId }) {
  const p = db.prepare('SELECT * FROM phone_posts WHERE id = ?').get(postId); const A = SNS_APPS[p.app];
  const contacts = listContacts(chatId); const cfg = phoneConfig(chatId);
  const cm = db.prepare('SELECT author, text FROM phone_comments WHERE post_id = ? ORDER BY created_at').all(postId).map((c) => `${c.author}: ${c.text}`).join('\n');
  const sys = `${PHONE_RULE(ctx)}\n「${A.name}」 게시물에 달릴 새 댓글 1~4개를 쓴다. 등장인물 계정이나 바깥 사람. ${ctx.userName}의 댓글이 마지막이면 그에 대한 답글 위주. ${langRule(cfg)} 좋아요 증가분 likes_add 도.\nJSON만: {"comments":[{"author":"","handle":"","text":"","text_ko":"","likes":3}],"likes_add":3}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, contacts)}\n\n[게시물 — ${p.author}${p.mine ? ' (나)' : ''}]\n${p.text}${p.image_desc ? `\n[사진] ${p.image_desc}` : ''}\n\n[댓글]\n${cm || '(없음)'}`, 1500);
  let at = now();
  for (const c of (out.comments || []).slice(0, 5)) if (c.text) addComment(postId, { author: c.author || '익명', handle: String(c.handle || '').replace(/^@/, ''), text: c.text, text_ko: c.text_ko, likes: c.likes, author_cid: castOf(contacts, c.author)?.id || null, at: (at += 60_000) });
  db.prepare('UPDATE phone_posts SET likes = likes + ? WHERE id = ?').run(num(out.likes_add, 99999), postId);
}

// 일정 찾기: 이야기·메시지 속 약속
export async function discoverEvents({ conn, chatId, ctx }) {
  const contacts = listContacts(chatId);
  const have = listEvents(chatId).map((e) => `- ${e.title} (${e.when_text})`).join('\n');
  const msgs = db.prepare(`SELECT t.id, m.sender, m.text FROM phone_msgs m JOIN phone_threads t ON t.id = m.thread_id WHERE t.chat_id = ? AND t.owner = 'me' ORDER BY m.created_at DESC LIMIT 30`).all(chatId).reverse().map((m) => `${nameOf(contacts, ctx.userName, m.sender)}: ${m.text}`).join('\n');
  const sys = `${PHONE_RULE(ctx)}\n이야기와 메시지에서 실제로 정해진 약속·계획·기념일만 찾아 일정으로 만든다. 막연한 말은 빼고, 없으면 빈 배열. when 은 "토요일 오후 3시", "다음 주", "보름날 밤"처럼 이야기 속 표현.\nJSON만: {"events":[{"title":"","when":"","participants":["이름"],"note":""}]}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, contacts)}\n\n[메시지]\n${msgs || '(없음)'}${have ? `\n\n[이미 있는 일정 — 빼기]\n${have}` : ''}`, 1200);
  return (out.events || []).slice(0, 6).filter((e) => e.title).map((e) => saveEvent(chatId, null, { title: e.title, when_text: e.when || '', participants: e.participants || [], note: e.note || '' }));
}

// 날씨: 이야기 속 장소·계절에 맞는 가짜 날씨
export async function makeWeather({ conn, chatId, ctx }) {
  const sys = `${PHONE_RULE(ctx)}\n이야기 속 지금 장소의 날씨 앱 화면을 만든다. 세계관(판타지면 그 세계의 지명·현상도 좋다)과 최근 장면의 계절·시간대·날씨 묘사에 맞춘다. temp 는 섭씨 숫자.\nJSON만: {"place":"","emoji":"❄️","sky":"눈","temp":-3,"feels":"","hourly":[{"t":"지금","emoji":"","temp":0}],"days":[{"d":"내일","emoji":"","hi":0,"lo":0}],"note":"한 줄 코멘트"}`;
  const w = await ask(conn, chatId, sys, worldText(ctx, listContacts(chatId)), 1200);
  setWeather(chatId, w);
  return getWeather(chatId);
}

// ---------- 브라우저 (세계관 속 인터넷) ----------
db.exec(`CREATE TABLE IF NOT EXISTS phone_browse (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE, owner TEXT NOT NULL, kind TEXT NOT NULL, query TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}', secret INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)`);
const browseRow = (r) => r && ({ ...r, data: P(r.data, {}), secret: !!r.secret });
export const listBrowse = (chatId, owner) => db.prepare('SELECT * FROM phone_browse WHERE chat_id = ? AND owner = ? ORDER BY created_at DESC LIMIT 60').all(chatId, owner).map(browseRow);
export const getBrowse = (id) => browseRow(db.prepare('SELECT * FROM phone_browse WHERE id = ?').get(id));
export const deleteBrowse = (id) => db.prepare('DELETE FROM phone_browse WHERE id = ?').run(id);
export const clearBrowse = (chatId, owner) => db.prepare('DELETE FROM phone_browse WHERE chat_id = ? AND owner = ?').run(chatId, owner);
function addBrowse(chatId, owner, kind, { query = '', url = '', title = '', data = {}, secret = false, at = now() }) {
  const id = newId();
  db.prepare('INSERT INTO phone_browse(id, chat_id, owner, kind, query, url, title, data, secret, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id, chatId, owner, kind, String(query).slice(0, 200), String(url).slice(0, 300), String(title).slice(0, 200), JSON.stringify(data), secret ? 1 : 0, at);
  return getBrowse(id);
}
const WEB_RULE = '세계관 속 인터넷이다. 현실 사이트를 흉내 내지 말고 세계관에 맞는 가상의 사이트·커뮤니티·뉴스·위키·쇼핑몰·블로그를 만든다. 이야기 속 사건·인물·장소가 검색 결과나 기사·게시글에 은근히 드러나면 좋다. 실존 인물·브랜드는 쓰지 않는다. 한국어로 쓰되 세계관의 지명·고유명사는 살린다.';
export async function webSearch({ conn, chatId, ctx, owner, q }) {
  const who = owner === 'me' ? ctx.userName : getContact(owner)?.name;
  const sys = `${PHONE_RULE(ctx)}\n${WEB_RULE}\n${who}이 「${q}」를 검색했다. 검색 결과 5~7개 (뉴스·위키·커뮤니티 글·블로그·쇼핑 등 섞어서). url 은 가상의 주소.\nJSON만: {"results":[{"title":"","site":"사이트 이름","url":"","kind":"news|wiki|forum|blog|shop|video|etc","snippet":"두 줄 요약","date":"3일 전"}]}`;
  const out = await ask(conn, chatId, sys, worldText(ctx, listContacts(chatId)), 2000);
  const results = (out.results || []).slice(0, 8).filter((r) => r.title);
  if (!results.length) throw new Error('검색 결과가 없어요. 다시 해 주세요.');
  return addBrowse(chatId, owner, 'search', { query: q, title: q, data: { results } });
}
export async function webOpen({ conn, chatId, ctx, owner, link }) {
  const who = owner === 'me' ? ctx.userName : getContact(owner)?.name;
  const sys = `${PHONE_RULE(ctx)}\n${WEB_RULE}\n${who}이 아래 링크를 눌러 열었다. 그 웹페이지 내용을 만든다. 종류에 맞게: 뉴스면 기사 본문, 위키면 항목 설명과 목차, 커뮤니티면 글과 댓글들, 쇼핑이면 상품·가격·리뷰, 블로그면 글. 길이는 휴대폰 화면 3~6번 스크롤 정도.\nblocks 의 type: h(소제목) p(문단) li(목록 한 줄) quote(인용) img(사진 자리 — text 에 사진 설명) price(가격) comment(댓글 — author 와 text) info(작은 안내).\nJSON만: {"title":"","site":"","byline":"글쓴이·날짜 한 줄","blocks":[{"type":"p","text":"","author":""}],"links":[{"title":"관련 글 제목","site":"","snippet":""}]}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, listContacts(chatId))}\n\n[연 링크]\n제목: ${link.title}\n사이트: ${link.site || ''}\n주소: ${link.url || ''}\n요약: ${link.snippet || ''}`, 4000);
  if (!Array.isArray(out.blocks) || !out.blocks.length) throw new Error('페이지를 불러오지 못했어요. 다시 해 주세요.');
  return addBrowse(chatId, owner, 'page', { url: link.url || '', title: out.title || link.title, data: { site: out.site || link.site || '', byline: out.byline || '', blocks: out.blocks.slice(0, 60), links: (out.links || []).slice(0, 5) } });
}
// 캐릭터 검색 기록 훔쳐보기
export async function peekBrowser({ conn, chatId, ctx, owner }) {
  const who = getContact(owner);
  const prev = listBrowse(chatId, owner).filter((b) => b.kind === 'search').slice(0, 10).map((b) => `- ${b.query}`).join('\n');
  const sys = `${PHONE_RULE(ctx)}\n${WEB_RULE}\n${who.name}의 휴대폰 브라우저 검색 기록을 몰래 본다. 최근 검색어 5~8개. ${who.name}의 성격·고민·최근 이야기(특히 ${ctx.userName}에 대한 속마음)가 드러나게, 귀엽거나 들키면 곤란한 것도 섞는다. 시크릿 모드였던 건 secret true. ago_min 은 몇 분 전인지.\nJSON만: {"searches":[{"q":"","ago_min":30,"secret":false}]}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, listContacts(chatId))}${prev ? `\n\n[이미 본 검색어 — 겹치지 않게]\n${prev}` : ''}`, 1200);
  const made = (out.searches || []).slice(0, 10).filter((x) => x.q).map((x) => addBrowse(chatId, owner, 'search', { query: x.q, title: x.q, data: { results: null }, secret: !!x.secret, at: now() - num(x.ago_min, 60 * 24 * 14) * 60_000 }));
  if (!made.length) throw new Error('검색 기록을 못 봤어요. 다시 해 주세요.');
  return made;
}
// 검색 결과가 아직 없는 기록(훔쳐본 검색어)을 열 때 결과 채우기
export async function fillSearch({ conn, chatId, ctx, id }) {
  const b = getBrowse(id); if (b.data?.results) return b;
  const who = b.owner === 'me' ? ctx.userName : getContact(b.owner)?.name;
  const sys = `${PHONE_RULE(ctx)}\n${WEB_RULE}\n${who}이 「${b.query}」를 검색했다. 검색 결과 5~7개.\nJSON만: {"results":[{"title":"","site":"","url":"","kind":"news|wiki|forum|blog|shop|video|etc","snippet":"","date":""}]}`;
  const out = await ask(conn, chatId, sys, worldText(ctx, listContacts(chatId)), 2000);
  db.prepare('UPDATE phone_browse SET data = ? WHERE id = ?').run(JSON.stringify({ results: (out.results || []).slice(0, 8) }), id);
  return getBrowse(id);
}

// ---------- 이야기에 반영 (켰을 때만, 마지막 메시지 쪽에) ----------
export function phoneTail(chatId, userName = '나') {
  if (!phoneConfig(chatId).reflect) return [];
  const contacts = listContacts(chatId);
  const since = now() - 2 * 86400_000;
  const msgs = db.prepare(`SELECT t.members, t.title, m.sender, m.kind, m.text, m.created_at FROM phone_msgs m JOIN phone_threads t ON t.id = m.thread_id WHERE t.chat_id = ? AND t.owner = 'me' AND m.created_at > ? ORDER BY m.created_at DESC LIMIT 14`).all(chatId, since).reverse();
  const posts = db.prepare('SELECT app, text FROM phone_posts WHERE chat_id = ? AND mine = 1 AND created_at > ? ORDER BY created_at DESC LIMIT 3').all(chatId, since);
  const evs = listEvents(chatId).filter((e) => !e.done).slice(0, 5);
  if (!msgs.length && !posts.length && !evs.length) return [];
  const L = ['[폰에서 있었던 일 — 이야기에 자연스럽게 이어지게 참고]'];
  for (const m of msgs) L.push(`${nameOf(contacts, userName, m.sender)}${P(m.members, []).length > 2 ? ` (단톡 ${m.title || ''})` : ''}: ${m.kind === 'photo' ? `[사진] ${m.text}` : m.text}`.slice(0, 200));
  for (const p of posts) L.push(`${userName} (${SNS_APPS[p.app]?.name || 'SNS'}에 올린 글): ${p.text.slice(0, 120)}`);
  if (evs.length) L.push(`잡힌 일정: ${evs.map((e) => `${e.title}${e.when_text ? `(${e.when_text})` : ''}`).join(', ')}`);
  return [L.join('\n')];
}

// =====================================================================
// 너튜브 · 너튜브 뮤직 · 클롸드 (세계관 속 앱)
// =====================================================================
db.exec(`CREATE TABLE IF NOT EXISTS phone_media (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE, owner TEXT NOT NULL, app TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL)`);
db.exec('CREATE INDEX IF NOT EXISTS phone_media_chat ON phone_media(chat_id, owner, app, created_at)');
const mediaRow = (r) => (r ? { id: r.id, owner: r.owner, app: r.app, kind: r.kind, title: r.title, data: P(r.data, {}), created_at: r.created_at } : null);
export const MEDIA_APPS = ['tube', 'music', 'claude', 'map', 'couple', 'delivery', 'bank', 'shop', 'hobby'];
export const listMedia = (chatId, owner, app) => db.prepare('SELECT * FROM phone_media WHERE chat_id = ? AND owner = ? AND app = ? ORDER BY created_at DESC LIMIT 80').all(chatId, owner, app).map(mediaRow);
export const getMedia = (id) => mediaRow(db.prepare('SELECT * FROM phone_media WHERE id = ?').get(id));
function addMedia(chatId, owner, app, kind, title, data, at = now()) {
  const id = newId();
  db.prepare('INSERT INTO phone_media(id, chat_id, owner, app, kind, title, data, created_at) VALUES(?,?,?,?,?,?,?,?)').run(id, chatId, owner, app, kind, String(title || '').slice(0, 200), JSON.stringify(data), at);
  return getMedia(id);
}
const saveMedia = (id, data, title) => { db.prepare('UPDATE phone_media SET data = ?, title = COALESCE(?, title) WHERE id = ?').run(JSON.stringify(data), title ?? null, id); return getMedia(id); };
export const clearMedia = (chatId, owner, app) => db.prepare('DELETE FROM phone_media WHERE chat_id = ? AND owner = ? AND app = ?').run(chatId, owner, app);
const whoOf = (ctx, owner) => (owner === 'me' ? ctx.userName : getContact(owner)?.name || '?');
const cleanVid = (v) => ({ title: String(v.title || '').slice(0, 120), channel: String(v.channel || '').slice(0, 40), views: String(v.views || ''), ago: String(v.ago || ''), dur: String(v.dur || ''), thumb: String(v.thumb || '').slice(0, 160) });
const cleanTrack = (t) => ({ title: String(t.title || '').slice(0, 80), artist: String(t.artist || '').slice(0, 40), mood: String(t.mood || '').slice(0, 40), dur: String(t.dur || '') });

const TUBE_RULE = '세계관 속 동영상 사이트 「너튜브」다. 실존 유튜버·연예인·브랜드·실제 영상은 쓰지 않는다. 세계관에 맞는 가상의 채널(뉴스, 브이로그, 먹방, 강의, 게임, 동물, ASMR, 음악, 쇼츠 등)과 영상을 만든다. 이야기 속 사건·장소·인물이 은근히 드러나면 좋다. 제목은 실제 동영상 제목처럼 (이모지·괄호·자극적인 말투 가능). views 는 "조회수 3.2만회", ago 는 "2일 전", dur 는 "12:04" 형식. thumb 는 썸네일 장면 한 줄 설명.';
const VID_JSON = '{"title":"","channel":"","views":"","ago":"","dur":"","thumb":""}';
export async function tubeFeed({ conn, chatId, ctx, owner, q = '' }) {
  const who = whoOf(ctx, owner);
  const sys = `${PHONE_RULE(ctx)}\n${TUBE_RULE}\n${q ? `${who}이 너튜브에서 「${q}」를 검색했다. 검색 결과 영상 6~8개.` : `${who}의 너튜브 홈 추천 영상 6~8개. ${who}의 취향과 요즘 관심사가 드러나게.`}\nJSON만: {"videos":[${VID_JSON}]}`;
  const out = await ask(conn, chatId, sys, worldText(ctx, listContacts(chatId)), 2200);
  const videos = (out.videos || []).filter((v) => v.title).slice(0, 10).map(cleanVid);
  if (!videos.length) throw new Error('영상을 못 불러왔어요. 다시 해 주세요.');
  return addMedia(chatId, owner, 'tube', q ? 'search' : 'feed', q || '홈', { videos });
}
export async function tubeOpen({ conn, chatId, ctx, owner, video }) {
  const v = cleanVid(video || {}); const who = whoOf(ctx, owner);
  const sys = `${PHONE_RULE(ctx)}\n${TUBE_RULE}\n${who}이 이 영상을 열었다. 영상 설명란(2~5줄), 영상에서 무슨 일이 나오는지(scenes: 장면 3~5개, 한 줄씩), 댓글 5~8개(세계관 속 시청자들, likes 는 숫자), 다음 볼 영상 4개를 만든다.\nJSON만: {"desc":"","subs":"구독자 12만명","likes":"좋아요 1.2천","scenes":[""],"comments":[{"author":"","text":"","likes":0}],"next":[${VID_JSON}]}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, listContacts(chatId))}\n\n[연 영상]\n${JSON.stringify(v)}`, 3000);
  return addMedia(chatId, owner, 'tube', 'video', v.title, { video: v, desc: String(out.desc || ''), subs: String(out.subs || ''), likes: String(out.likes || ''), scenes: (out.scenes || []).slice(0, 6).map(String), comments: (out.comments || []).slice(0, 10).map((c) => ({ author: String(c.author || '익명'), text: String(c.text || ''), likes: num(c.likes) })), next: (out.next || []).filter((x) => x.title).slice(0, 5).map(cleanVid) });
}
export async function tubePeek({ conn, chatId, ctx, owner }) {
  const who = getContact(owner);
  const prev = listMedia(chatId, owner, 'tube').filter((m) => m.kind === 'watched').slice(0, 12).map((m) => `- ${m.title}`).join('\n');
  const sys = `${PHONE_RULE(ctx)}\n${TUBE_RULE}\n${who.name}의 너튜브 시청 기록을 몰래 본다. 최근 본 영상 6~8개. ${who.name}의 성격·고민·최근 이야기(특히 ${ctx.userName}에 대한 속마음)가 드러나게, 귀엽거나 들키면 곤란한 것도 섞는다. ago_min 은 몇 분 전, times 는 몇 번 봤는지(같은 걸 여러 번 봤으면 크게).\nJSON만: {"videos":[{"title":"","channel":"","views":"","ago":"","dur":"","thumb":"","ago_min":30,"times":1}]}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, listContacts(chatId))}${prev ? `\n\n[이미 본 기록 — 겹치지 않게]\n${prev}` : ''}`, 2000);
  const made = (out.videos || []).filter((v) => v.title).slice(0, 10).map((v) => addMedia(chatId, owner, 'tube', 'watched', v.title, { video: cleanVid(v), times: Math.max(1, num(v.times, 999) || 1) }, now() - (num(v.ago_min, 60 * 24 * 30) || 600) * 60_000));
  if (!made.length) throw new Error('시청 기록을 못 봤어요. 다시 해 주세요.');
  return made;
}

const MUSIC_RULE = '세계관 속 음악 앱 「너튜브 뮤직」이다. 실존 가수·실제 노래·실제 가사는 절대 쓰지 않는다. 세계관에 맞는 가상의 가수·밴드·곡을 지어낸다. 곡 제목과 분위기로 듣는 사람의 마음이 드러나면 좋다. dur 는 "3:42" 형식.';
const TRK_JSON = '{"title":"","artist":"","mood":"","dur":""}';
export async function musicFeed({ conn, chatId, ctx, owner, q = '' }) {
  const who = whoOf(ctx, owner);
  const sys = `${PHONE_RULE(ctx)}\n${MUSIC_RULE}\n${q ? `${who}이 「${q}」를 검색했다. 어울리는 곡 8개.` : `${who}에게 지금 추천하는 플레이리스트 하나 (요즘 이야기 분위기에 맞게). 이름과 곡 8개.`}\nJSON만: {"name":"플레이리스트 이름","tracks":[${TRK_JSON}]}`;
  const out = await ask(conn, chatId, sys, worldText(ctx, listContacts(chatId)), 1800);
  const tracks = (out.tracks || []).filter((t) => t.title).slice(0, 12).map(cleanTrack);
  if (!tracks.length) throw new Error('곡을 못 불러왔어요. 다시 해 주세요.');
  return addMedia(chatId, owner, 'music', 'list', q || out.name || '추천', { tracks });
}
export async function musicOpen({ conn, chatId, ctx, owner, track }) {
  const t = cleanTrack(track || {});
  const sys = `${PHONE_RULE(ctx)}\n${MUSIC_RULE}\n이 가상의 곡을 재생한다. 곡 소개 한 줄(about)과, 이 곡을 위해 새로 지은 가사 10~16줄(lyrics, 실존 노래 가사를 절대 베끼지 말 것)을 만든다.\nJSON만: {"about":"","lyrics":[""]}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, listContacts(chatId))}\n\n[곡]\n${JSON.stringify(t)}`, 1800);
  return addMedia(chatId, owner, 'music', 'song', t.title, { track: t, about: String(out.about || ''), lyrics: (out.lyrics || []).slice(0, 24).map(String) });
}
export async function musicPeek({ conn, chatId, ctx, owner }) {
  const who = getContact(owner);
  const sys = `${PHONE_RULE(ctx)}\n${MUSIC_RULE}\n${who.name}의 너튜브 뮤직을 몰래 본다. 최근 재생한 곡 6~8개(plays 는 재생 횟수, 반복해서 들은 곡은 크게, ago_min 은 몇 분 전)와 직접 만든 플레이리스트 2~3개(이름에 속마음이 드러나게, 곡 4~6개씩). ${who.name}의 성격과 ${ctx.userName}에 대한 마음이 드러나게.\nJSON만: {"recent":[{"title":"","artist":"","mood":"","dur":"","plays":1,"ago_min":30}],"playlists":[{"name":"","tracks":[${TRK_JSON}]}]}`;
  const out = await ask(conn, chatId, sys, worldText(ctx, listContacts(chatId)), 2500);
  const made = [];
  for (const p of (out.playlists || []).slice(0, 3)) if (p.name) made.push(addMedia(chatId, owner, 'music', 'list', p.name, { tracks: (p.tracks || []).filter((t) => t.title).slice(0, 10).map(cleanTrack), own: true }));
  for (const t of (out.recent || []).filter((x) => x.title).slice(0, 10)) made.push(addMedia(chatId, owner, 'music', 'played', t.title, { track: cleanTrack(t), plays: Math.max(1, num(t.plays, 9999) || 1) }, now() - (num(t.ago_min, 60 * 24 * 30) || 300) * 60_000));
  if (!made.length) throw new Error('재생 기록을 못 봤어요. 다시 해 주세요.');
  return made;
}

const CLAUDE_RULE = '세계관 속 AI 비서 앱 「클롸드」다. 친절하고 차분하며 정확하게, 세계관 안의 지식으로만 답한다(현실 세계 이야기는 하지 않는다). 답은 휴대폰 화면에 맞게 짧게(3~8줄), 필요하면 목록.';
export async function claudeSend({ conn, chatId, ctx, threadId, text }) {
  const th = threadId ? getMedia(threadId) : null;
  const msgs = th?.data?.msgs ? [...th.data.msgs] : [];
  msgs.push({ role: 'user', text: String(text).slice(0, 2000) });
  const sys = `${PHONE_RULE(ctx)}\n${CLAUDE_RULE}\n${ctx.userName}이 클롸드에게 묻는다. 지금까지의 대화를 이어서 답한다.\nJSON만: {"answer":""}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, listContacts(chatId))}\n\n[클롸드 대화]\n${msgs.slice(-12).map((m) => `${m.role === 'user' ? ctx.userName : '클롸드'}: ${m.text}`).join('\n')}`, 1500);
  msgs.push({ role: 'ai', text: String(out.answer || '…') });
  return th ? saveMedia(th.id, { msgs }) : addMedia(chatId, 'me', 'claude', 'thread', msgs[0].text.slice(0, 40), { msgs });
}
export async function claudePeek({ conn, chatId, ctx, owner }) {
  const who = getContact(owner);
  const prev = listMedia(chatId, owner, 'claude').slice(0, 10).map((m) => `- ${m.title}`).join('\n');
  const sys = `${PHONE_RULE(ctx)}\n${CLAUDE_RULE}\n${who.name}의 클롸드 대화 기록을 몰래 본다. 대화 3~4개. 각 대화는 ${who.name}이 클롸드에게 물은 질문 1~3개와 클롸드의 답. ${who.name}의 성격·고민·최근 이야기(특히 ${ctx.userName}에 대한 속마음)가 드러나게, 귀엽거나 들키면 곤란한 질문도 섞는다. ago_min 은 몇 분 전.\nJSON만: {"chats":[{"title":"대화 제목","ago_min":60,"msgs":[{"q":"","a":""}]}]}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, listContacts(chatId))}${prev ? `\n\n[이미 본 대화 — 겹치지 않게]\n${prev}` : ''}`, 3000);
  const made = (out.chats || []).filter((c) => c.title && Array.isArray(c.msgs)).slice(0, 5).map((c) => addMedia(chatId, owner, 'claude', 'thread', c.title, { msgs: c.msgs.slice(0, 6).flatMap((m) => [{ role: 'user', text: String(m.q || '') }, { role: 'ai', text: String(m.a || '') }]).filter((m) => m.text) }, now() - (num(c.ago_min, 60 * 24 * 30) || 600) * 60_000));
  if (!made.length) throw new Error('대화 기록을 못 봤어요. 다시 해 주세요.');
  return made;
}

// =====================================================================
// 지도 · 커플앱 · 배달숨족 · 숨숨뱅크 · 냥팡 · 취미 앱
// 결과는 phone_media 에 앱별로 쌓는다 (owner: 'me' | 연락처 id | 'shared')
// =====================================================================
export const LIFE_APPS = ['map', 'couple', 'delivery', 'bank', 'shop', 'hobby'];
// 냥팡 카테고리 (그림: public/art/shop/)
export const SHOP_CATS = ['패션', '뷰티', '식품·식사', '식재료', '생활·리빙', '디지털·가전', '인테리어', '반려동물', '취미·굿즈', '도서·문구', '유아·키즈', '건강·헬스', '여행·레저', '아웃도어·캠핑', '자동차·모빌리티', 'DIY·수리', '빠른배송', '할인·특가'];
const s = (v, n = 120) => String(v ?? '').slice(0, n);
const arr = (v, n = 12) => (Array.isArray(v) ? v.slice(0, n) : []);
const agoAt = (min) => now() - (num(min, 60 * 24 * 60) || 60) * 60_000;
const NO_REAL = '실존 브랜드·가게·상품·은행 이름은 쓰지 않고 세계관에 맞게 지어낸다. 계좌번호·카드번호 같은 실제 번호는 쓰지 않는다.';

export async function lifeApp({ conn, chatId, ctx, owner, app, mode = 'feed', q = '', extra = null }) {
  const spy = owner !== 'me' && owner !== 'shared';
  const who = owner === 'shared' ? `${ctx.userName}과 ${ctx.cast.map((c) => c.name).join('·')}` : whoOf(ctx, owner);
  const base = `${PHONE_RULE(ctx)}\n${NO_REAL}\n`;
  const W = worldText(ctx, listContacts(chatId));
  let sys; let kind = mode; let title = ''; let def = null;
  if (app === 'map') {
    if (mode === 'route') {
      sys = `${base}세계관 속 지도 앱 「냥지도」다. ${who}이 「${q}」까지 가는 길을 찾는다. 지금 있는 곳(이야기 속)에서 출발. 이동수단 2~3개(도보·버스·지하철·택시 등, 세계관에 맞게)와 추천 경로의 단계 4~7개, 도착지 한 줄 소개.\nJSON만: {"from":"","to":"","about":"","modes":[{"mode":"도보","time":"12분","dist":"850m"}],"steps":[{"text":"","time":"3분"}]}`;
      title = q;
    } else {
      sys = `${base}세계관 속 지도 앱 「냥지도」다. ${spy ? `${who}의 휴대폰 위치 기록을 몰래 본다. 오늘 ${who}이 다닌 곳 타임라인 5~8곳 (들키면 곤란한 곳, ${ctx.userName} 근처를 맴돈 흔적 같은 것도 섞으면 좋다)` : `${who}의 오늘 동선 타임라인 4~7곳 (이야기 속 실제로 간 곳 위주)`}. time 은 "오전 9:12", stay 는 머문 시간, note 는 짧은 메모. 그리고 근처 추천 장소 3곳.\nJSON만: {"timeline":[{"time":"","place":"","stay":"","note":""}],"nearby":[{"name":"","kind":"","dist":""}]}`;
      kind = spy ? 'peek' : 'feed'; title = '오늘 동선';
    }
  } else if (app === 'couple') {
    if (mode === 'answer') {
      const cur = listMedia(chatId, 'shared', 'couple')[0];
      if (!cur) throw new Error('먼저 커플앱을 불러와 주세요.');
      const d = { ...cur.data, question: { ...(cur.data.question || {}), mine: s(q, 500) } };
      const sys2 = `${base}커플앱 「우리사이」의 오늘의 질문에 ${ctx.userName}이 답했다. 상대(${ctx.cast.map((c) => c.name).join('·')})가 그 답을 보고 남긴 짧은 반응 한두 줄(캐릭터 말투).\nJSON만: {"reply":""}`;
      const o = await ask(conn, chatId, sys2, `${W}\n\n[질문] ${d.question.q}\n[상대의 답] ${d.question.theirs}\n[${ctx.userName}의 답] ${q}`, 800);
      d.question.reply = s(o.reply, 300);
      return saveMedia(cur.id, d);
    }
    sys = `${base}두 사람이 같이 쓰는 커플앱 「우리사이」다 (${who}). 지금 둘의 관계에 맞게 (아직 연인이 아니면 '썸' 느낌이나 장난스러운 이름으로). 둘의 애칭, 만난 지 며칠(D+n, 이야기와 맞게), 기념일 2~4개(지난 것·다가오는 것), 오늘의 질문 하나와 상대의 답(캐릭터 말투), 같이 남긴 메모 3~5개(who 는 이름), 공유 앨범 사진 설명 3~4개.\nJSON만: {"names":"","dday":"D+30","anniv":[{"title":"","date":"","dday":""}],"question":{"q":"","theirs":""},"memos":[{"who":"","text":"","ago_min":60}],"album":[{"desc":"","date":""}]}`;
    title = '우리사이';
  } else if (app === 'delivery') {
    if (mode === 'order') {
      const store = extra || {};
      sys = `${base}배달 앱 「배달숨족」에서 ${who}이 「${s(store.name)}」에 주문했다. 메뉴 고른 것(2~3개, 가격 포함), 합계, 배달 진행 단계 4개(주문 접수→조리 중→배달 중→도착 예정, time 은 예상 시각), 사장님 한마디, 라이더 메모.\nJSON만: {"store":"","items":[{"name":"","price":"","qty":1}],"total":"","steps":[{"label":"","time":"","done":true}],"owner_note":"","rider":""}`;
      title = s(store.name);
    } else {
      sys = `${base}배달 앱 「배달숨족」이다. ${spy ? `${who}의 주문 내역을 몰래 본다. 최근 주문 5~7개 (시간대·메뉴로 성격과 요즘 상태가 드러나게, ${ctx.userName} 몫까지 시킨 흔적 같은 것도)` : `${q ? `「${q}」 검색 결과` : '지금 시간대에 어울리는 추천'} 가게 6~8개`}. 가게는 세계관 속 이름.\nJSON만: ${spy ? '{"orders":[{"store":"","items":"메뉴 요약","total":"","ago_min":120,"note":"요청사항"}]}' : '{"stores":[{"name":"","cat":"","rating":"4.8","time":"25~35분","fee":"배달팁 2,000원","best":"대표 메뉴"}]}'}`;
      kind = spy ? 'peek' : (q ? 'search' : 'feed'); title = q || (spy ? '주문 내역' : '추천');
    }
  } else if (app === 'bank') {
    sys = `${base}은행 앱 「숨숨뱅크」다. ${spy ? `${who}의 은행 앱을 몰래 본다.` : `${who}의 은행 앱.`} 통장 잔액(세계관 화폐, 인물 형편에 맞게)과 최근 거래 8~12개(입금은 +, 출금은 -, 가게·사람 이름은 세계관 속, ${spy ? `${ctx.userName}에게 쓴 돈·몰래 산 선물·이상한 지출 같은 게 드러나면 좋다` : '이야기 속 실제 생활과 맞게'}). 계좌번호는 쓰지 않는다.\nJSON만: {"bank":"숨숨뱅크","account":"입출금 통장 이름","balance":"","currency":"원","tx":[{"title":"","amount":"-12,000","ago_min":90,"memo":""}]}`;
    kind = spy ? 'peek' : 'feed'; title = '통장';
  } else if (app === 'shop') {
    const cat = SHOP_CATS.includes(extra?.cat) ? extra.cat : '';
    sys = `${base}쇼핑 앱 「냥팡」이다. ${spy ? `${who}의 쇼핑 앱을 몰래 본다. 장바구니 3~4개, 찜 2~3개, 최근 주문 2~3개 (kind 로 구분). 고민·취향·${ctx.userName}에게 줄 선물 같은 게 드러나면 좋다` : cat ? `「${cat}」 카테고리의 인기 상품 6~8개 (${who}의 취향·형편에 맞게, 모두 cat="${cat}")` : `${q ? `「${q}」 검색 결과 6~8개` : `${who}에게 추천하는 상품 6~8개`}`}. 상품은 세계관 속 가상의 물건.
cat: 상품마다 가장 가까운 카테고리 하나 (${SHOP_CATS.join(' | ')}).\nJSON만: {"items":[{"name":"","price":"","rating":"4.7","desc":"","cat":"","kind":"${spy ? '장바구니|찜|주문' : '추천'}","ago_min":600}]}`;
    kind = spy ? 'peek' : (q || cat ? 'search' : 'feed'); title = cat || q || (spy ? '장바구니' : '추천');
  } else if (app === 'hobby') {
    def = extra && extra.name ? extra : null;
    sys = `${base}${who}의 취미와 관련된 휴대폰 앱 하나를 만든다 (인물 설정·이야기에서 취미를 찾는다. 없으면 성격에 어울리는 취미). ${def ? `앱은 이미 정해져 있다: 「${def.name}」(${def.hobby}). 같은 앱의 새 내용을 만든다.` : '앱 이름(세계관 속 가상의 앱, 실존 앱 이름 X), 어울리는 이모지 아이콘 하나, 대표 색(hex), 한 줄 소개, 취미 이름을 정한다.'} 내용은 그 앱 화면처럼: 섹션 2~3개(예: 기록, 즐겨찾기, 커뮤니티 글, 진행 중인 것), 섹션마다 항목 3~5개(title, sub, note). ${spy ? `몰래 보는 것이니 ${who}의 속마음이 살짝 비치게.` : ''}\nJSON만: {"name":"","icon":"🎣","color":"#7FB3D5","tagline":"","hobby":"","sections":[{"title":"","items":[{"title":"","sub":"","note":""}]}]}`;
    kind = 'hobby'; title = def?.name || '';
  } else throw new Error('없는 앱이에요.');
  const o = await ask(conn, chatId, sys, W, 2200);
  let data;
  if (app === 'map') data = mode === 'route' ? { from: s(o.from), to: s(o.to || q), about: s(o.about, 200), modes: arr(o.modes, 4).map((m) => ({ mode: s(m.mode, 20), time: s(m.time, 20), dist: s(m.dist, 20) })), steps: arr(o.steps, 9).map((x) => ({ text: s(x.text, 160), time: s(x.time, 20) })) }
    : { timeline: arr(o.timeline, 10).map((x) => ({ time: s(x.time, 20), place: s(x.place, 60), stay: s(x.stay, 20), note: s(x.note, 120) })), nearby: arr(o.nearby, 4).map((x) => ({ name: s(x.name, 40), kind: s(x.kind, 20), dist: s(x.dist, 20) })) };
  else if (app === 'couple') data = { names: s(o.names, 60), dday: s(o.dday, 20), anniv: arr(o.anniv, 5).map((x) => ({ title: s(x.title, 40), date: s(x.date, 30), dday: s(x.dday, 20) })), question: { q: s(o.question?.q, 200), theirs: s(o.question?.theirs, 400) }, memos: arr(o.memos, 6).map((x) => ({ who: s(x.who, 30), text: s(x.text, 200), at: agoAt(x.ago_min) })), album: arr(o.album, 5).map((x) => ({ desc: s(x.desc, 160), date: s(x.date, 30) })) };
  else if (app === 'delivery') data = mode === 'order' ? { store: s(o.store || title, 40), items: arr(o.items, 5).map((x) => ({ name: s(x.name, 40), price: s(x.price, 20), qty: num(x.qty, 20) || 1 })), total: s(o.total, 20), steps: arr(o.steps, 5).map((x) => ({ label: s(x.label, 30), time: s(x.time, 20), done: !!x.done })), owner_note: s(o.owner_note, 160), rider: s(o.rider, 120) }
    : spy ? { orders: arr(o.orders, 8).map((x) => ({ store: s(x.store, 40), items: s(x.items, 120), total: s(x.total, 20), at: agoAt(x.ago_min), note: s(x.note, 120) })) }
      : { stores: arr(o.stores, 10).map((x) => ({ name: s(x.name, 40), cat: s(x.cat, 20), rating: s(x.rating, 6), time: s(x.time, 20), fee: s(x.fee, 30), best: s(x.best, 40) })) };
  else if (app === 'bank') data = { bank: s(o.bank || '숨숨뱅크', 20), account: s(o.account, 40), balance: s(o.balance, 30), currency: s(o.currency || '원', 10), tx: arr(o.tx, 14).map((x) => ({ title: s(x.title, 40), amount: s(x.amount, 20), at: agoAt(x.ago_min), memo: s(x.memo, 80) })) };
  else if (app === 'shop') data = { items: arr(o.items, 10).map((x) => ({ name: s(x.name, 60), price: s(x.price, 20), rating: s(x.rating, 6), desc: s(x.desc, 140), cat: SHOP_CATS.includes(x.cat) ? x.cat : '', kind: s(x.kind, 10), at: agoAt(x.ago_min) })) };
  else data = { name: s(def?.name || o.name, 30), icon: s(def?.icon || o.icon, 8) || '⭐', color: /^#[0-9a-f]{6}$/i.test(def?.color || o.color) ? (def?.color || o.color) : '#9DB7D8', tagline: s(o.tagline || def?.tagline, 80), hobby: s(def?.hobby || o.hobby, 30), sections: arr(o.sections, 4).map((x) => ({ title: s(x.title, 30), items: arr(x.items, 6).map((y) => ({ title: s(y.title, 60), sub: s(y.sub, 80), note: s(y.note, 160) })) })) };
  return addMedia(chatId, app === 'couple' ? 'shared' : owner, app, kind, title || data.name || app, data);
}
