// 상태창: 답변이 끝나면 보조 모델이 장면을 읽고 상태를 뽑아 답변 아래 카드로 붙인다.
// 답변 기록에는 남기지 않고, 다음 턴엔 최신 상태 한 줄만 프롬프트 끝에 붙인다 (캐시 안전).
import { db, now } from './db.js';
import { complete } from './openrouter.js';
import { pickJson } from './places.js';

db.exec(`
CREATE TABLE IF NOT EXISTS status (
  message_id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  data TEXT NOT NULL,
  edited INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS status_chat ON status(chat_id, created_at);
`);
for (const [c, t] of [['status_on', 'INTEGER NOT NULL DEFAULT 0']]) if (!db.prepare('PRAGMA table_info(chats)').all().some((x) => x.name === c)) db.exec(`ALTER TABLE chats ADD COLUMN ${c} ${t}`);

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const arr = (v) => (Array.isArray(v) ? v : []);

export function cleanStatus(j, castNames = []) {
  const who = (o) => ({ location: clip(o?.location, 80), outfit: clip(o?.outfit, 120), pose: clip(o?.pose, 100) });
  const chars = arr(j?.chars).slice(0, 6).map((c) => ({ name: clip(c?.name, 40), ...who(c), thought: clip(c?.thought, 200), relation: clip(c?.relation, 80), met: clip(c?.met, 20), extra: arr(c?.extra).slice(0, 3).map((e) => ({ label: clip(e?.label, 20), value: clip(e?.value, 30) })).filter((e) => e.label && e.value) })).filter((c) => c.name);
  if (!chars.length && castNames[0]) chars.push({ name: castNames[0], location: '', outfit: '', pose: '', thought: '', relation: '', met: '', extra: [] });
  return {
    time: clip(j?.time, 40),
    chars,
    user: { name: clip(j?.user?.name, 40), ...who(j?.user) },
    rumors: arr(j?.rumors).map((r) => clip(r, 140)).filter(Boolean).slice(0, 2)
  };
}

export const getStatus = (messageId) => { const r = db.prepare('SELECT * FROM status WHERE message_id = ?').get(messageId); return r ? { message_id: r.message_id, edited: !!r.edited, created_at: r.created_at, ...JSON.parse(r.data) } : null; };
export function listStatus(chatId) {
  return db.prepare('SELECT * FROM status WHERE chat_id = ? ORDER BY created_at').all(chatId).map((r) => ({ message_id: r.message_id, edited: !!r.edited, ...JSON.parse(r.data) }));
}
export function saveStatus(chatId, messageId, data, edited = false) {
  db.prepare('INSERT INTO status(message_id, chat_id, data, edited, created_at) VALUES(?,?,?,?,?) ON CONFLICT(message_id) DO UPDATE SET data = excluded.data, edited = excluded.edited, created_at = excluded.created_at')
    .run(messageId, chatId, JSON.stringify(data), edited ? 1 : 0, now());
  return getStatus(messageId);
}
export const deleteStatus = (messageId) => db.prepare('DELETE FROM status WHERE message_id = ?').run(messageId);

// 주어진 메시지들 중 가장 마지막에 붙은 상태
export function latestStatus(chatId, messageIds) {
  const ids = new Set(messageIds);
  const rows = db.prepare('SELECT * FROM status WHERE chat_id = ? ORDER BY created_at DESC').all(chatId);
  const r = rows.find((x) => ids.has(x.message_id));
  return r ? JSON.parse(r.data) : null;
}

// 다음 턴 프롬프트 끝에 붙일 한 덩어리
export function statusTail(st, userName) {
  if (!st) return '';
  const line = (o) => [o.location && `위치 ${o.location}`, o.outfit && `복장 ${o.outfit}`, o.pose && `자세 ${o.pose}`].filter(Boolean).join(', ');
  const out = ['[현재 상태 — 이어서 쓸 때 참고하고, 시간과 상태는 이야기에 맞게 자연스럽게 이어 간다. 상태창을 본문에 쓰지 않는다]'];
  if (st.time) out.push(`시간: ${st.time}`);
  for (const c of st.chars || []) {
    out.push(`${c.name}: ${line(c)}${c.thought ? ` / 속마음 ${c.thought}` : ''}`);
    const rel = [c.relation, c.met && `만난 지 ${c.met}`, ...(c.extra || []).map((e) => `${e.label} ${e.value}`)].filter(Boolean).join(', ');
    if (rel) out.push(`${c.name} ↔ ${userName}: ${rel}`);
  }
  if (st.user && line(st.user)) out.push(`${userName}: ${line(st.user)}`);
  if (st.rumors?.length) out.push(`주변 소식: ${st.rumors.join(' / ')}`);
  return out.join('\n');
}

export async function makeStatus({ conn, chatId, ctx, prev }) {
  const names = ctx.cast.map((c) => c.name);
  const sys = `너는 롤플레이 소설의 상태창 기록자다. 이야기의 맨 마지막 장면을 읽고, 그 순간의 상태를 JSON으로 정리한다.
규칙:
- time: "YYYY/MM/DD (요일) 오전|오후 HH:MM" 형식 그대로. 예: "2026/12/14 (월) 오후 09:30". 이야기에 날짜·시각이 나오면 그대로, 없으면 이전 상태에서 흐른 시간을 자연스럽게 더해 추정한다. 이전 상태도 없으면 세계관·장면에 맞게 정한다. 요일은 날짜와 맞춘다.
- chars: 캐릭터(${names.join(', ')}) 중 지금 장면에 나오는 사람마다 하나. location(위치), outfit(복장), pose(자세), thought(속마음, 캐릭터 말투로 한두 문장), relation(${ctx.userName}과의 관계, 짧게), met(처음 만난 날부터 센 날, "D+12" 형식. 처음 만난 날이 D+1), extra(썸·연애·결혼 등 특별한 관계일 때만: [{"label":"사귄 지","value":"D+3"}] 처럼, 아니면 빈 배열).
- user: ${ctx.userName}의 location, outfit, pose. 페르소나 정보와 이야기에 보이는 사실만 쓴다. 속마음·감정은 절대 쓰지 않는다. 모르면 빈칸.
- rumors: 세계관에 맞는 주변 소문이나 소식 1~2개. 이야기와 은근히 이어지면 좋다. 짧게.
- 이전 상태가 있으면 바뀐 것만 바꾸고 나머지는 이어 간다. 날짜 계산(D+n)은 시간이 흐른 만큼 늘린다.
- 한국어. JSON 하나만 출력.
{"time":"","chars":[{"name":"","location":"","outfit":"","pose":"","thought":"","relation":"","met":"D+1","extra":[]}],"user":{"name":"${ctx.userName}","location":"","outfit":"","pose":""},"rumors":[""]}`;
  const user = `# 캐릭터
${ctx.cast.map((c) => `## ${c.name}\n${c.brief}`).join('\n\n')}
# ${ctx.userName} (페르소나)
${ctx.persona || '(정보 없음)'}
${ctx.lore ? `# 세계관\n${ctx.lore}\n` : ''}${ctx.memories ? `# 지금까지 (요약)\n${ctx.memories}\n` : ''}${prev ? `# 이전 상태\n${JSON.stringify(prev)}\n` : ''}
# 최근 이야기 (맨 마지막 장면의 상태를 적는다)
${ctx.recent}`;
  let j = null;
  for (let i = 0; i < 2 && !j; i++) {
    const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId, kind: 'status' },
      body: { model: conn.model, temperature: 0.4, max_tokens: 6000, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
        messages: [{ role: 'system', content: sys }, { role: 'user', content: i ? `${user}\n\n(JSON 하나만, 설명 없이.)` : user }] } });
    j = pickJson(r.text);
  }
  if (!j) throw new Error('상태창을 못 만들었어요. 다시 해 주세요.');
  const st = cleanStatus(j, names);
  if (!st.user.name) st.user.name = ctx.userName;
  return st;
}
