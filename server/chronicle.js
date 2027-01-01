// 인물 관계도·연표: 대화를 읽고 등장인물·관계·사건 순서를 정리한다.
// 한 번 만든 뒤엔 새로 쌓인 메시지만 읽어서 고친다 (비용 아끼기).
import { db, now } from './db.js';
import { complete } from './openrouter.js';
import { pickJson } from './places.js';

db.exec(`CREATE TABLE IF NOT EXISTS chronicle (
  chat_id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  upto INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
)`);

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
export const EMPTY_CHRONICLE = { people: [], links: [], timeline: [] };

export function cleanChronicle(j) {
  const people = [];
  const seen = new Set();
  for (const p of arr(j?.people, 40)) {
    const name = clip(p?.name, 30);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    people.push({ name, role: clip(p?.role, 60), note: clip(p?.note, 300), me: !!p?.me, gone: !!p?.gone });
  }
  const links = [];
  const lk = new Set();
  for (const l of arr(j?.links, 80)) {
    const a = clip(l?.a, 30), b = clip(l?.b, 30);
    const key = [a, b].sort().join('|');
    if (!a || !b || a === b || lk.has(key)) continue;
    lk.add(key);
    for (const n of [a, b]) if (!seen.has(n)) { seen.add(n); people.push({ name: n, role: '', note: '', me: false, gone: false }); }
    links.push({ a, b, label: clip(l?.label, 40), mood: Math.max(-2, Math.min(2, Math.round(Number(l?.mood) || 0))) });
  }
  const timeline = arr(j?.timeline, 150).map((t) => ({ n: Math.max(0, Math.round(Number(t?.n) || 0)), when: clip(t?.when, 40), title: clip(t?.title, 60), desc: clip(t?.desc, 300), who: arr(t?.who, 8).map((x) => clip(x, 30)).filter(Boolean) })).filter((t) => t.title);
  timeline.sort((x, y) => x.n - y.n);
  return { people, links, timeline };
}

export function getChronicle(chatId) {
  const r = db.prepare('SELECT * FROM chronicle WHERE chat_id = ?').get(chatId);
  return r ? { ...cleanChronicle(JSON.parse(r.data)), upto: r.upto, updated_at: r.updated_at } : { ...EMPTY_CHRONICLE, upto: 0, updated_at: 0 };
}
function saveChronicle(chatId, data, upto) {
  db.prepare('INSERT INTO chronicle(chat_id, data, upto, updated_at) VALUES(?,?,?,?) ON CONFLICT(chat_id) DO UPDATE SET data = excluded.data, upto = excluded.upto, updated_at = excluded.updated_at')
    .run(chatId, JSON.stringify(data), upto, now());
}
export function resetChronicle(chatId) { db.prepare('DELETE FROM chronicle WHERE chat_id = ?').run(chatId); }

function chunkLines(lines, size) {
  const out = [];
  let cur = [], len = 0;
  for (const l of lines) {
    const t = `[#${l.n} ${l.who}] ${l.text}`;
    if (cur.length && len + t.length > size) { out.push(cur); cur = []; len = 0; }
    cur.push(t); len += t.length;
  }
  if (cur.length) out.push(cur);
  return out;
}

// lines: [{ n: 메시지 번호(1부터), who, text }]  전체 대화 순서대로
export async function buildChronicle({ conn, chatId, lines, userName, charName, onStep }) {
  let cur = getChronicle(chatId);
  const fresh = lines.filter((l) => l.n > cur.upto);
  if (!fresh.length) return cur;
  const parts = chunkLines(fresh.map((l) => ({ ...l, text: l.text.slice(0, 2500) })), 22000);
  const sys = `너는 롤플레이 이야기의 기록관이다. 지금까지 정리한 인물 관계도·연표와 새로 이어진 대화를 읽고, 둘을 합친 최신 관계도·연표를 JSON으로 낸다.
- people: 이야기에 나온 인물 {"name","role":"정체·직업 짧게","note":"지금 상태·중요한 사실 한두 문장","me":유저 본인이면 true,"gone":죽었거나 떠났으면 true}. 유저(${userName})도 넣고 me:true. 주인공 캐릭터는 ${charName}. 이름만 스친 단역은 빼도 된다. 최대 30명.
- links: 인물 사이 관계 {"a","b","label":"관계를 짧게 (예: 짝사랑, 원수, 의남매, 고용주)","mood":-2~2 (−2 적대, −1 껄끄러움, 0 보통, 1 호의, 2 깊은 애정)}. 관계가 바뀌었으면 최신 관계로 고친다.
- timeline: 큰 사건만 순서대로 {"n":그 사건이 일어난 메시지 번호(#숫자),"when":"이야기 속 날짜·시간이 있으면","title":"사건 제목 15자 안쪽","desc":"한두 문장","who":["관련 인물"]}. 자잘한 대화는 빼고, 관계가 바뀌거나 이야기가 꺾인 순간 위주. 기존 항목은 지우지 말고 새 사건을 더한다. 최대 80개 (넘으면 비슷한 것끼리 합친다).
- 한국어. 지어내지 말고 대화에 나온 것만. JSON 하나만:
{"people":[],"links":[],"timeline":[]}`;
  for (let i = 0; i < parts.length; i++) {
    onStep?.(i + 1, parts.length);
    const user = `# 지금까지의 관계도·연표\n${JSON.stringify({ people: cur.people, links: cur.links, timeline: cur.timeline })}\n\n# 새로 이어진 대화 (${i + 1}/${parts.length})\n${parts[i].join('\n\n')}`;
    let j = null;
    for (let k = 0; k < 2 && !j; k++) {
      const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId, kind: 'chronicle' },
        body: { model: conn.model, temperature: 0.2, max_tokens: 12000, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
          messages: [{ role: 'system', content: sys }, { role: 'user', content: k ? `${user}\n\n(JSON 하나만.)` : user }] } });
      j = pickJson(r.text);
    }
    if (!j) throw new Error('관계도·연표를 정리하지 못했어요. 다시 해 주세요.');
    const next = cleanChronicle(j);
    // 모델이 옛 사건을 빠뜨리면 지키기
    const titles = new Set(next.timeline.map((t) => t.title));
    next.timeline = [...next.timeline, ...cur.timeline.filter((t) => !titles.has(t.title) && !next.timeline.some((x) => x.n === t.n))].sort((a, b) => a.n - b.n).slice(-150);
    const upto = Math.max(...parts[i].map((t) => Number(t.match(/^\[#(\d+)/)?.[1] || 0)));
    saveChronicle(chatId, next, upto);
    cur = { ...next, upto };
  }
  return getChronicle(chatId);
}
