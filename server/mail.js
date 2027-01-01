// 💌 우편함 — 편지와 택배.
// 캐릭터가 편지를 보내거나 선물을 부치고, 유저가 답장·선물을 보낼 수 있다.
// 주고받은 날짜와 요지는 본 이야기 프롬프트 끝에 짧게 붙어 서사에 남는다.
import { db, now, newId } from './db.js';
import { complete } from './openrouter.js';
import { pickJson } from './places.js';

db.exec(`
CREATE TABLE IF NOT EXISTS mail (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  dir TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'letter',
  paper TEXT NOT NULL DEFAULT 'cream',
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  item TEXT NOT NULL DEFAULT '',
  item_desc TEXT NOT NULL DEFAULT '',
  gist TEXT NOT NULL DEFAULT '',
  story_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',
  reply_to TEXT,
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE INDEX IF NOT EXISTS mail_chat ON mail(chat_id, created_at);
`);
if (!db.prepare('PRAGMA table_info(chats)').all().some((x) => x.name === 'mail_auto')) db.exec('ALTER TABLE chats ADD COLUMN mail_auto INTEGER NOT NULL DEFAULT 1');
if (!db.prepare('PRAGMA table_info(chats)').all().some((x) => x.name === 'mail_story')) db.exec('ALTER TABLE chats ADD COLUMN mail_story INTEGER NOT NULL DEFAULT 1');

export const PAPERS = { cream: '줄 편지지', flower: '꽃무늬', night: '밤하늘', kraft: '크라프트', pink: '분홍 봉투', mono: '흑백 타자' };
const str = (v, n) => String(v ?? '').slice(0, n);
const mailRow = (r) => (r ? { ...r } : null);
export const getMail = (id) => mailRow(db.prepare('SELECT * FROM mail WHERE id = ?').get(id));
export const listMail = (chatId) => db.prepare('SELECT * FROM mail WHERE chat_id = ? ORDER BY created_at DESC LIMIT 300').all(chatId);

export function saveMail(chatId, m) {
  const id = newId();
  db.prepare('INSERT INTO mail(id, chat_id, dir, kind, paper, title, body, item, item_desc, gist, story_date, status, reply_to, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(
    id, chatId, m.dir === 'out' ? 'out' : 'in', m.kind === 'parcel' ? 'parcel' : 'letter', PAPERS[m.paper] ? m.paper : 'cream',
    str(m.title, 80).trim(), str(m.body, 6000).trim(), str(m.item, 80).trim(), str(m.item_desc, 600).trim(), str(m.gist, 200).trim(), str(m.story_date, 60), m.dir === 'out' ? 'read' : 'new', m.reply_to || null, now());
  return getMail(id);
}

// 캐릭터가 쓰는 편지 한 통. want: letter | parcel | any. replyTo: 유저가 보낸 편지(답장일 때)
export async function writeLetter({ conn, chatId, ctx, charName, storyDate, want = 'any', replyTo = null }) {
  const recentMail = listMail(chatId).slice(0, 6).reverse().map((m) => `- ${m.dir === 'in' ? `${charName} → ${ctx.userName}` : `${ctx.userName} → ${charName}`} ${m.kind === 'parcel' ? `[택배: ${m.item}] ` : ''}「${m.title}」 ${m.gist || m.body.slice(0, 100)}`).join('\n');
  const kindRule = replyTo ? `${ctx.userName}가 보낸 ${replyTo.kind === 'parcel' ? `선물(${replyTo.item})과 쪽지` : '편지'}에 대한 답장을 쓴다. 받은 내용에 하나하나 반응한다.`
    : want === 'parcel' ? '편지 대신 작은 선물을 택배로 부친다. 선물과 함께 넣을 짧은 쪽지를 쓴다.'
    : want === 'letter' ? '편지를 쓴다.'
    : '편지를 쓰거나, 어울리면 작은 선물을 택배로 부친다 (대부분은 편지).';
  const sys = `너는 ${charName}다. 이야기 밖, 둘만의 우편함으로 ${ctx.userName}에게 보낼 것을 쓴다. ${kindRule}
- ${charName}의 성격·말투·글씨체가 느껴지게. 말로는 못 하던 속마음이 조금 묻어나도 좋다. 편지 형식(부르는 말, 본문, 끝인사, 서명).
- 지금까지의 이야기와 관계에 맞춘다. 이야기에 없는 큰 사건을 지어내지 않는다. ${ctx.userName}의 행동·대답을 대신 정하지 않는다.
- 편지는 400~900자, 택배 쪽지는 100~300자. 선물은 이야기 세계에 있을 법한 물건 하나 (item: 이름, item_desc: 생김새와 고른 이유 한두 문장).
- paper: 어울리는 편지지 하나 (${Object.entries(PAPERS).map(([k, v]) => `${k}=${v}`).join(', ')}).
- gist: 이 편지가 무슨 내용인지 제삼자 시점 한 줄 (40자 안쪽).
JSON 하나만: {"kind":"letter|parcel","title":"봉투에 쓸 제목","body":"","item":"","item_desc":"","paper":"","gist":""}`;
  const user = [
    `# ${charName}\n${(ctx.cast.find((c) => c.name === charName) || ctx.cast[0])?.brief || ''}`,
    ctx.persona ? `# ${ctx.userName}\n${ctx.persona}` : '',
    ctx.memories ? `# 지난 이야기 (요약)\n${ctx.memories.slice(0, 2500)}` : '',
    `# 최근 장면\n${ctx.recent.slice(-5000)}`,
    storyDate ? `# 이야기 속 지금 날짜: ${storyDate}` : '',
    recentMail ? `# 지금까지 주고받은 편지\n${recentMail}` : '',
    replyTo ? `# 방금 받은 것\n${replyTo.kind === 'parcel' ? `선물: ${replyTo.item}${replyTo.item_desc ? ` (${replyTo.item_desc})` : ''}\n` : ''}제목: ${replyTo.title}\n${replyTo.body}` : ''
  ].filter(Boolean).join('\n\n');
  let j = null;
  for (let i = 0; i < 2 && !j; i++) {
    const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId, kind: 'mail' },
      body: { model: conn.model, temperature: 0.9, max_tokens: 4000, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
        messages: [{ role: 'system', content: sys }, { role: 'user', content: i ? `${user}\n\n(JSON 하나만.)` : user }] } });
    j = pickJson(r.text);
  }
  if (!j?.body) throw new Error('편지를 쓰지 못했어요. 다시 해 주세요.');
  const kind = replyTo ? 'letter' : want === 'letter' ? 'letter' : j.kind === 'parcel' && j.item ? 'parcel' : want === 'parcel' ? 'parcel' : 'letter';
  return saveMail(chatId, { dir: 'in', kind, paper: j.paper, title: j.title || (replyTo ? `Re: ${replyTo.title}` : `${ctx.userName}에게`), body: j.body, item: kind === 'parcel' ? j.item : '', item_desc: kind === 'parcel' ? j.item_desc : '', gist: j.gist, story_date: storyDate, reply_to: replyTo?.id || null });
}

// 자동 배달: 마지막으로 받은 편지 뒤로 하루 가까이 지났고 이야기가 어느 정도 흘렀으면 한 통 온다
export function shouldDeliver(chatId) {
  const c = db.prepare('SELECT mail_auto FROM chats WHERE id = ?').get(chatId);
  if (!c?.mail_auto) return false;
  const last = db.prepare("SELECT created_at FROM mail WHERE chat_id = ? AND dir = 'in' ORDER BY created_at DESC").get(chatId);
  const since = last?.created_at || 0;
  if (last && now() - since < 20 * 3600 * 1000) return false;
  const turns = db.prepare("SELECT COUNT(*) AS n FROM messages WHERE chat_id = ? AND role = 'assistant' AND created_at > ?").get(chatId, since).n;
  return turns >= (last ? 8 : 10);
}

// 본 이야기 꼬리: 최근 주고받은 것 4개
export function mailTail(chatId, charName, userName) {
  const c = db.prepare('SELECT mail_story FROM chats WHERE id = ?').get(chatId);
  if (!c?.mail_story) return '';
  const rows = db.prepare('SELECT * FROM mail WHERE chat_id = ? ORDER BY created_at DESC LIMIT 4').all(chatId).reverse();
  if (!rows.length) return '';
  const day = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
  return `[우편함 — 둘이 주고받은 편지와 선물. 자연스러울 때만 떠올린다]\n${rows.map((m) => `- ${day(m.created_at)}${m.story_date ? ` (이야기 속 ${m.story_date})` : ''} ${m.dir === 'in' ? `${charName} → ${userName}` : `${userName} → ${charName}`}: ${m.kind === 'parcel' ? `선물 「${m.item}」 ` : ''}「${m.title}」 ${m.gist || m.body.replace(/\s+/g, ' ').slice(0, 60)}${m.dir === 'in' && m.status === 'new' ? ' (아직 안 읽음)' : ''}`).join('\n')}`;
}
