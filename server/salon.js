// 🍿 숨숨살롱 — 동반 감상.
// 캐릭터가 영상을 직접 보진 못하니, 유저의 감상 흐름(작품 정보·위치·장면 공유·자막·책의 지금 쪽·대화)에 맞춰 옆에서 반응한다.
// 영상·음악·책 모두 같은 구조: 세션 하나 + 곁 대화.
import { db, now, newId } from './db.js';
import { complete } from './openrouter.js';
import { pickJson } from './places.js';

db.exec(`
CREATE TABLE IF NOT EXISTS salon_sessions (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'video',
  title TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  info TEXT NOT NULL DEFAULT '',
  pages TEXT NOT NULL DEFAULT '[]',
  cues TEXT NOT NULL DEFAULT '[]',
  pos REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'live',
  remember INTEGER NOT NULL DEFAULT 1,
  review TEXT NOT NULL DEFAULT '',
  record TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  ended_at INTEGER
);
CREATE INDEX IF NOT EXISTS salon_chat ON salon_sessions(chat_id, created_at);
CREATE TABLE IF NOT EXISTS salon_msgs (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  pos REAL,
  image TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS salon_msgs_s ON salon_msgs(session_id, created_at);
`);

export const KINDS = { video: '영상', music: '음악', book: '책', other: '기타' };
const str = (v, n) => String(v ?? '').slice(0, n);
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

// 책: 글을 쪽으로 나눈다 (문단을 지키며 약 1200자)
export function paginate(text, size = 1200) {
  const paras = String(text || '').replace(/\r\n?/g, '\n').split(/\n{2,}|\n(?=\s{2,}|　)/).map((p) => p.trim()).filter(Boolean);
  const out = [];
  let cur = '';
  for (const p of paras) {
    if (cur && cur.length + p.length > size) { out.push(cur); cur = ''; }
    if (p.length > size * 1.6) { for (let i = 0; i < p.length; i += size) out.push(p.slice(i, i + size)); continue; }
    cur += (cur ? '\n\n' : '') + p;
  }
  if (cur) out.push(cur);
  return out.slice(0, 3000);
}

// 자막(.srt / .vtt) → [{s, e, t}] 초 단위
export function parseSubs(text) {
  const ts = (h) => { const m = h.trim().replace(',', '.').split(':').map(Number); return m.length === 3 ? m[0] * 3600 + m[1] * 60 + m[2] : m[0] * 60 + m[1]; };
  const out = [];
  for (const block of String(text || '').replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.split('\n').filter((l) => l.trim() && !/^WEBVTT/.test(l));
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const [a, b] = lines[i].split('-->');
    const t = lines.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').trim();
    if (t) out.push({ s: ts(a), e: ts(b.split(' ')[1] ? b.trim().split(' ')[0] : b), t: t.slice(0, 300) });
  }
  return out.slice(0, 20000);
}

export const fmtPos = (sec) => { const s = Math.max(0, Math.floor(sec)); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const posLabel = (ses, pos) => (ses.kind === 'book' ? `${Math.round(pos) + 1}쪽` : fmtPos(pos));

export function sessionRow(r, full = false) {
  if (!r) return null;
  const pages = parse(r.pages, []);
  const cues = parse(r.cues, []);
  return { id: r.id, chat_id: r.chat_id, kind: r.kind, title: r.title, url: r.url, info: r.info, pos: r.pos, status: r.status, remember: !!r.remember, review: r.review, record: r.record, created_at: r.created_at, ended_at: r.ended_at,
    page_count: pages.length, cue_count: cues.length, ...(full ? { pages } : {}) };
}
export const getSession = (id) => db.prepare('SELECT * FROM salon_sessions WHERE id = ?').get(id);
export const liveSession = (chatId) => db.prepare("SELECT * FROM salon_sessions WHERE chat_id = ? AND status = 'live' ORDER BY created_at DESC").get(chatId);
export const listSessions = (chatId) => db.prepare('SELECT * FROM salon_sessions WHERE chat_id = ? ORDER BY created_at DESC LIMIT 50').all(chatId).map((r) => sessionRow(r));
export const listMsgs = (sid) => db.prepare('SELECT id, role, content, pos, image IS NOT NULL AS has_image, created_at FROM salon_msgs WHERE session_id = ? ORDER BY created_at').all(sid).map((m) => ({ ...m, has_image: !!m.has_image }));

export function startSession(chatId, b) {
  const old = liveSession(chatId);
  if (old) db.prepare("UPDATE salon_sessions SET status = 'done', ended_at = ? WHERE id = ?").run(now(), old.id);
  const kind = KINDS[b.kind] ? b.kind : 'video';
  const pages = kind === 'book' ? paginate(b.text) : [];
  if (kind === 'book' && !pages.length) throw new Error('같이 읽을 글을 넣어 주세요.');
  const cues = b.subs ? parseSubs(b.subs) : [];
  const id = newId();
  db.prepare('INSERT INTO salon_sessions(id, chat_id, kind, title, url, info, pages, cues, remember, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .run(id, chatId, kind, str(b.title, 120).trim() || (kind === 'book' ? '이름 없는 책' : '제목 없는 작품'), str(b.url, 500).trim(), str(b.info, 4000), JSON.stringify(pages), JSON.stringify(cues), b.remember === false ? 0 : 1, now());
  return sessionRow(getSession(id));
}
export function setPos(sid, pos) { db.prepare('UPDATE salon_sessions SET pos = ? WHERE id = ?').run(Math.max(0, Number(pos) || 0), sid); }
export function addMsg(sid, role, content, pos = null, image = null) {
  const id = newId();
  db.prepare('INSERT INTO salon_msgs(id, session_id, role, content, pos, image, created_at) VALUES(?,?,?,?,?,?,?)').run(id, sid, role, str(content, 4000), pos, image, now());
  return { id, role, content: str(content, 4000), pos, has_image: !!image, created_at: now() };
}

// 지금 위치 근처 자막 (지난 90초)
function subsNear(cues, pos) { return cues.filter((c) => c.e >= pos - 90 && c.s <= pos + 2).slice(-25).map((c) => `[${fmtPos(c.s)}] ${c.t}`).join('\n'); }

// 캐릭터 반응 한 번. mode: talk(유저가 말함) · scene(장면 공유) · page(책 쪽 넘김) · start · pause
export async function react({ conn, ctx, charName, ses, mode, image = null }) {
  const pages = parse(ses.pages, []);
  const cues = parse(ses.cues, []);
  const msgs = db.prepare('SELECT role, content, pos FROM salon_msgs WHERE session_id = ? ORDER BY created_at DESC LIMIT 24').all(ses.id).reverse();
  const past = db.prepare("SELECT title, kind, review FROM salon_sessions WHERE chat_id = ? AND status = 'done' AND review != '' ORDER BY ended_at DESC LIMIT 3").all(ses.chat_id);
  const kindWord = KINDS[ses.kind];
  const sys = `너는 ${charName}다. 지금 ${ctx.userName}와 나란히 앉아 ${kindWord}「${ses.title}」을(를) ${ses.kind === 'book' ? '같이 읽고' : ses.kind === 'music' ? '같이 듣고' : '같이 보고'} 있다. 이건 이야기 밖의 편안한 감상 시간이다.
- ${charName}의 말투와 성격 그대로, 옆자리에서 건네는 짧은 한마디로 반응한다 (보통 1~3문장). 행동 묘사는 *별표* 안에 아주 짧게만.
- 너는 화면을 직접 보거나 소리를 듣지 못한다. 유저가 공유한 장면 설명·캡처·자막·책의 지금 쪽에 나온 것만 안다. 모르는 장면을 지어내 단정하지 말고, 궁금하면 묻는다.
- 아직 안 본 뒷부분 줄거리를 말하지 않는다 (스포일러 금지). 작품을 원래 알더라도 모르는 척 지금까지에만 반응한다.
- ${ctx.userName}의 대사·행동은 쓰지 않는다. 감상을 방해할 만큼 길게 말하지 않는다.
- 감상 중 ${ctx.userName}와의 관계와 지난 이야기를 자연스럽게 묻어나게 해도 좋다.`;
  const parts = [
    `# ${charName}\n${ctx.cast.find((c) => c.name === charName)?.brief || ctx.cast[0]?.brief || ''}`,
    ctx.persona ? `# ${ctx.userName}\n${ctx.persona}` : '',
    ctx.memories ? `# 두 사람의 지난 이야기 (요약)\n${ctx.memories.slice(0, 1500)}` : '',
    past.length ? `# 전에 같이 본 작품\n${past.map((p) => `- ${KINDS[p.kind]}「${p.title}」: ${p.review.slice(0, 200)}`).join('\n')}` : '',
    `# 지금 감상 중\n${kindWord}「${ses.title}」${ses.info ? `\n작품 정보: ${ses.info.slice(0, 2000)}` : ''}\n현재 위치: ${posLabel(ses, ses.pos)}${ses.kind === 'book' ? ` / 전체 ${pages.length}쪽` : ''}`,
    ses.kind === 'book' && pages[Math.round(ses.pos)] ? `# 지금 읽는 쪽 (${Math.round(ses.pos) + 1}쪽)\n${pages[Math.round(ses.pos)]}` : '',
    cues.length ? `# 방금 나온 자막\n${subsNear(cues, ses.pos) || '(이 근처엔 자막이 없어요)'}` : '',
    msgs.length ? `# 감상 중 나눈 말\n${msgs.map((m) => `${m.role === 'user' ? ctx.userName : m.role === 'scene' ? `[장면 공유${m.pos != null ? ` ${posLabel(ses, m.pos)}` : ''}]` : m.role === 'note' ? '[유저 메모]' : charName}: ${m.content}`).join('\n')}` : ''
  ].filter(Boolean).join('\n\n');
  const ask = { talk: `${ctx.userName}가 방금 한 말에 대답한다.`, scene: `${ctx.userName}가 방금 장면을 공유했다. 그 장면에 반응한다.`, page: '방금 이 쪽을 다 읽었다. 읽은 내용에 짧게 반응한다. 별다른 게 없는 쪽이면 아주 짧게.', start: '이제 막 감상을 시작했다. 시작하는 한마디.', pause: `${ctx.userName}가 잠깐 멈췄다. 지금까지 본 것에 대해 이야기를 건넨다.` }[mode] || '';
  const userContent = image ? [{ type: 'text', text: `${parts}\n\n# 할 일\n${ask}\n(함께 온 그림은 유저가 찍은 지금 장면 캡처다.)` }, { type: 'image_url', image_url: { url: image } }] : `${parts}\n\n# 할 일\n${ask}`;
  const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId: ses.chat_id, kind: 'salon' },
    body: { model: conn.model, temperature: 0.9, max_tokens: 1500, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
      messages: [{ role: 'system', content: sys }, { role: 'user', content: userContent }] } });
  const text = r.text.replace(/^["“]|["”]$/g, '').trim();
  if (!text) throw new Error('대답이 비어 있어요. 다시 해 주세요.');
  return text;
}

// 감상 끝: 캐릭터의 후기 + 공동 감상 기록
export async function finish({ conn, ctx, charName, ses }) {
  const msgs = db.prepare('SELECT role, content, pos FROM salon_msgs WHERE session_id = ? ORDER BY created_at').all(ses.id);
  const log = msgs.map((m) => `${m.role === 'user' ? ctx.userName : m.role === 'scene' ? '[장면]' : m.role === 'note' ? '[메모]' : charName}: ${m.content}`).join('\n').slice(-12000);
  const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId: ses.chat_id, kind: 'salon' },
    body: { model: conn.model, temperature: 0.7, max_tokens: 2500, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
      messages: [{ role: 'system', content: `너는 ${charName}다. ${ctx.userName}와 ${KINDS[ses.kind]}「${ses.title}」 감상을 막 끝냈다. 감상 중 나눈 말을 바탕으로 JSON 하나를 낸다.
{"review":"${charName}의 말투로 건네는 감상 후기 2~4문장 (무엇이 좋았는지, ${ctx.userName}와 본 게 어땠는지)","record":"공동 감상 기록 한두 문장, 제삼자 시점 (예: '둘은 비 오는 밤 「화양연화」를 같이 보았다. 시우는 마지막 장면에서 말이 없어졌다.')","moments":["기억에 남는 순간 0~3개 짧게"]}` },
      { role: 'user', content: `# ${charName}\n${(ctx.cast.find((c) => c.name === charName) || ctx.cast[0])?.brief?.slice(0, 1200) || ''}\n\n# 감상 중 나눈 말\n${log || '(말 없이 봤다)'}` }] } });
  const j = pickJson(r.text) || { review: r.text.slice(0, 600), record: '' };
  const moments = Array.isArray(j.moments) ? j.moments.map((x) => str(x, 120)).filter(Boolean).slice(0, 3) : [];
  const record = [str(j.record, 400).trim(), moments.length ? `기억에 남는 순간: ${moments.join(' / ')}` : ''].filter(Boolean).join(' ');
  db.prepare("UPDATE salon_sessions SET status = 'done', ended_at = ?, review = ?, record = ? WHERE id = ?").run(now(), str(j.review, 1200).trim(), record, ses.id);
  return sessionRow(getSession(ses.id));
}

// 이야기 프롬프트 꼬리: 같이 본 기억 (최근 3개)
export function salonTail(chatId) {
  const rows = db.prepare("SELECT kind, title, record FROM salon_sessions WHERE chat_id = ? AND status = 'done' AND remember = 1 AND record != '' ORDER BY ended_at DESC LIMIT 3").all(chatId);
  if (!rows.length) return '';
  return `[같이 본 기억 — 이야기 밖에서 둘이 함께 감상한 것. 자연스러울 때만 떠올린다]\n${rows.map((r) => `- ${KINDS[r.kind]}「${r.title}」: ${r.record}`).join('\n')}`;
}
