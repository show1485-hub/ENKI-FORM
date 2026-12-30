// 숨숨폰: 대화방(이야기)마다 하나씩 있는 세계관 속 휴대폰.
// 메시지 · 연락처 · 메모 · SNS(X / 인스타그램) · 일정 · 갤러리 · 날씨. 내 폰과 캐릭터 폰(훔쳐보기).
// 원작 Pocket(라이선스 없음)의 코드는 쓰지 않고, 기능 아이디어만 참고해 새로 만들었다.
import { db, now, newId } from './db.js';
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
export const PHONE_DEFAULT = { reflect: false, wallpaper: 'cream' };

// ---------- 설정 ----------
export function phoneConfig(chatId) {
  const r = db.prepare('SELECT config FROM phone WHERE chat_id = ?').get(chatId);
  return { ...PHONE_DEFAULT, ...P(r?.config, {}) };
}
export function savePhoneConfig(chatId, c) {
  const v = { ...phoneConfig(chatId), reflect: !!c.reflect, wallpaper: String(c.wallpaper || 'cream').slice(0, 20) };
  db.prepare('INSERT INTO phone(chat_id, config) VALUES(?,?) ON CONFLICT(chat_id) DO UPDATE SET config = excluded.config').run(chatId, JSON.stringify(v));
  return v;
}

// ---------- 연락처 ----------
const contactRow = (r) => r && ({ id: r.id, name: r.name, kind: r.kind, character_id: r.character_id, relation: r.relation, bio: r.bio, color: r.color });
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
  return db.prepare('SELECT * FROM phone_posts WHERE chat_id = ? AND app = ? ORDER BY created_at DESC LIMIT 100').all(chatId, app)
    .map((p) => ({ ...p, liked: !!p.liked, mine: !!p.mine, comments: db.prepare('SELECT * FROM phone_comments WHERE post_id = ? ORDER BY created_at').all(p.id).map((c) => ({ ...c, mine: !!c.mine })) }));
}
export function addPost(chatId, app, { author, handle = '', text, likes = 0, mine = false, at = now() }) {
  const id = newId();
  db.prepare('INSERT INTO phone_posts(id, chat_id, app, author, handle, text, likes, liked, mine, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id, chatId, app, String(author).slice(0, 40), String(handle).slice(0, 40), String(text).slice(0, 1500), Math.max(0, Number(likes) || 0), 0, mine ? 1 : 0, at);
  return id;
}
export function addComment(postId, { author, text, mine = false, at = now() }) {
  const id = newId();
  db.prepare('INSERT INTO phone_comments(id, post_id, author, text, mine, created_at) VALUES(?,?,?,?,?,?)').run(id, postId, String(author).slice(0, 40), String(text).slice(0, 800), mine ? 1 : 0, at);
  return id;
}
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
const ask = async (conn, chatId, sys, user, max = 2500) => pickJson((await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId, kind: 'phone' },
  body: { model: conn.model, temperature: 0.85, max_tokens: max, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }] } })).text);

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

// SNS 새로 고침: 등장인물과 바깥 사람들의 게시물
export const SNS_APPS = { chirp: { name: 'X', style: 'X(옛 트위터)처럼 짧은 글(140자 안팎), 해시태그·밈·혼잣말, 답글은 짧게' }, nyang: { name: '인스타그램', style: '인스타그램처럼 사진 한 장(사진 설명을 글 앞에 [사진: ...]로) + 감성 글 + 해시태그' } };
export async function refreshSns({ conn, chatId, ctx, app }) {
  const A = SNS_APPS[app]; if (!A) throw new Error('모르는 앱이에요.');
  const contacts = listContacts(chatId);
  const recent = listPosts(chatId, app).slice(0, 6).map((p) => `- ${p.author}: ${p.text.slice(0, 60)}`).join('\n');
  const sys = `${PHONE_RULE(ctx)}\n세계관 속 SNS 「${A.name}」의 피드를 새로 채운다. ${A.style}. 등장인물 계정과 이야기를 아는 바깥 사람(동네 주민·팬·지나가던 사람 등) 계정을 섞어 게시물 4~6개. 최근 이야기 사건이 은근히 퍼지거나 반응이 오면 좋다. 각 게시물에 댓글 0~4개, likes 는 그럴듯한 숫자, handle 은 @아이디.\nJSON만: {"posts":[{"author":"표시 이름","handle":"@id","text":"...","likes":12,"ago_min":30,"comments":[{"author":"","text":""}]}]}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, contacts)}${recent ? `\n\n[이미 있는 게시물 — 겹치지 않게]\n${recent}` : ''}`, 3500);
  let n = 0;
  for (const p of (out.posts || []).slice(0, 8)) {
    if (!String(p.text || '').trim()) continue;
    const at = now() - Math.max(0, Number(p.ago_min) || 0) * 60_000;
    const pid = addPost(chatId, app, { author: p.author || '익명', handle: p.handle || '', text: p.text, likes: p.likes, at });
    for (const [i, c] of (p.comments || []).slice(0, 6).entries()) if (c.text) addComment(pid, { author: c.author || '익명', text: c.text, at: at + (i + 1) * 90_000 });
    n++;
  }
  if (!n) throw new Error('게시물이 오지 않았어요. 다시 해 주세요.');
  return n;
}
// 내 게시물·댓글에 반응
export async function snsReact({ conn, chatId, ctx, postId }) {
  const p = db.prepare('SELECT * FROM phone_posts WHERE id = ?').get(postId); const A = SNS_APPS[p.app];
  const contacts = listContacts(chatId);
  const cm = db.prepare('SELECT author, text FROM phone_comments WHERE post_id = ? ORDER BY created_at').all(postId).map((c) => `${c.author}: ${c.text}`).join('\n');
  const sys = `${PHONE_RULE(ctx)}\n「${A.name}」 게시물에 달릴 새 댓글 1~4개를 쓴다. 등장인물 계정이나 바깥 사람. ${ctx.userName}의 댓글이 마지막이면 그에 대한 답글 위주. 좋아요 증가분 likes_add 도.\nJSON만: {"comments":[{"author":"","text":""}],"likes_add":3}`;
  const out = await ask(conn, chatId, sys, `${worldText(ctx, contacts)}\n\n[게시물 — ${p.author}${p.mine ? ' (나)' : ''}]\n${p.text}\n\n[댓글]\n${cm || '(없음)'}`, 1200);
  let at = now();
  for (const c of (out.comments || []).slice(0, 5)) if (c.text) addComment(postId, { author: c.author || '익명', text: c.text, at: (at += 60_000) });
  db.prepare('UPDATE phone_posts SET likes = likes + ? WHERE id = ?').run(Math.max(0, Math.min(999, Number(out.likes_add) || 0)), postId);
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
