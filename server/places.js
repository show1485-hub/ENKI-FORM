// 장소 도안: 지금 이야기의 장소(집·회사·외출지·실내)를 칸 지도로 그리고,
// 어디에 누가 있고 무엇을 하는지, 어떤 NPC가 있는지 적는다. AI가 JSON으로 만들고 화면이 그림으로 그린다.
import { db, now, newId } from './db.js';
import { complete } from './openrouter.js';

db.exec(`
CREATE TABLE IF NOT EXISTS places (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  request TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS places_chat ON places(chat_id, created_at);
`);

const FLOORS = ['wood', 'stone', 'tile', 'carpet', 'grass', 'water', 'dirt', 'snow', 'sand', 'concrete'];
const clip = (s, n) => String(s ?? '').trim().slice(0, n);
const int = (v, lo, hi, d) => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };

export function cleanPlace(j) {
  const W = int(j.width, 6, 24, 14); const H = int(j.height, 5, 18, 10);
  const rooms = (Array.isArray(j.rooms) ? j.rooms : []).slice(0, 16).map((r, i) => {
    const x = int(r.x, 0, W - 1, 0); const y = int(r.y, 0, H - 1, 0);
    return { id: clip(r.id || `r${i}`, 20), name: clip(r.name, 24), x, y, w: int(r.w, 1, W - x, 2), h: int(r.h, 1, H - y, 2), floor: FLOORS.includes(r.floor) ? r.floor : 'wood', note: clip(r.note, 80) };
  });
  const inBox = (o) => ({ x: int(o.x, 0, W - 1, 0), y: int(o.y, 0, H - 1, 0) });
  return {
    name: clip(j.name || '이름 없는 곳', 40), kind: clip(j.kind, 12), time: clip(j.time, 40), summary: clip(j.summary, 300),
    width: W, height: H, outside: FLOORS.includes(j.outside) ? j.outside : '',
    rooms,
    doors: (Array.isArray(j.doors) ? j.doors : []).slice(0, 30).map(inBox),
    items: (Array.isArray(j.items) ? j.items : []).slice(0, 60).map((o) => ({ ...inBox(o), name: clip(o.name, 20), icon: clip(o.icon, 4) || '•' })),
    people: (Array.isArray(j.people) ? j.people : []).slice(0, 16).map((p) => ({ ...inBox(p), name: clip(p.name, 20), role: ['char', 'user', 'npc', 'animal'].includes(p.role) ? p.role : 'npc', doing: clip(p.doing, 80), mood: clip(p.mood, 20), note: clip(p.note, 120) })),
    notes: (Array.isArray(j.notes) ? j.notes : []).slice(0, 6).map((t) => clip(t, 120))
  };
}

// AI가 준 글에서 JSON 하나를 꺼낸다. 끝이 잘렸거나 쉼표가 남은 것도 최대한 고쳐서 읽는다
export function pickJson(text) {
  let t = String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)(```|$)/i); if (fence && fence[1].includes('{')) t = fence[1];
  const a = t.indexOf('{');
  if (a < 0) return null;
  t = t.slice(a);
  const tryParse = (x) => { try { return JSON.parse(x); } catch { return undefined; } };
  const clean = (x) => x.replace(/\/\/[^\n"]*$/gm, '').replace(/,\s*([}\]])/g, '$1');
  const b = t.lastIndexOf('}');
  let j = b > 0 ? tryParse(t.slice(0, b + 1)) ?? tryParse(clean(t.slice(0, b + 1))) : undefined;
  if (j !== undefined) return j;
  // 잘린 JSON: 열린 따옴표·괄호를 닫아 본다 (마지막 미완성 항목은 버림)
  let s = clean(t); const stack = []; let inStr = false; let esc = false; let lastSafe = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') { stack.pop(); lastSafe = i + 1; }
    else if (c === ',') lastSafe = i;
  }
  for (let cut = lastSafe; cut > 0; cut = s.lastIndexOf(',', cut - 1)) {
    let x = s.slice(0, cut).replace(/,\s*$/, '');
    const st = []; let q = false; let e = false;
    for (const c of x) { if (q) { if (e) e = false; else if (c === '\\') e = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{') st.push('}'); else if (c === '[') st.push(']'); else if (c === '}' || c === ']') st.pop(); }
    if (q) continue;
    j = tryParse(x + st.reverse().join(''));
    if (j !== undefined) return j;
  }
  return null;
}

const FOCUS = {
  now: '지금 장면이 벌어지는 장소',
  home: `캐릭터가 사는 집 (전체 도면)`,
  work: '캐릭터가 일하거나 지내는 곳 (회사·가게·성·길드 등 세계관에 맞게)',
  out: '캐릭터가 자주 가는 외출지 (세계관에 맞게)'
};

export async function drawPlace({ conn, chatId, ctx, focus = 'now', text = '' }) {
  const target = focus === 'custom' ? clip(text, 200) : FOCUS[focus] || FOCUS.now;
  const sys = `너는 소설 속 장소를 위에서 내려다본 칸 지도(도면)로 설계하는 장소 도안가다. 결과는 앱이 그림으로 그린다.
- 세계관·시대·지명·사물을 지키고, 이야기에 나온 것을 우선 쓴다. 없으면 그럴듯하게 채우되 설정과 어긋나지 않게.
- 칸 좌표: 왼쪽 위가 (0,0). width·height 는 칸 수 (가로 8~20, 세로 6~14 권장). 방(구역)은 서로 겹치지 않게, 꽉 차게 배치.
- floor 는 wood|stone|tile|carpet|grass|water|dirt|snow|sand|concrete 중 하나. 실외 공간도 구역으로 만든다.
- items: 가구·물건, icon 은 이모지 하나. people: 지금 그곳에 있는 사람과 동물 (role: char=${ctx.charName}, user=${ctx.userName}, npc=그 외 사람, animal=동물). 지금 그 장소에 없으면 넣지 않는다.
- 장소에 맞는 사람·동물을 빠뜨리지 않는다 (예: 보호소면 직원·봉사자와 보호 중인 동물들을 이름·종·특징과 함께, 카페면 손님·직원). 동물은 note 에 종·나이·성격을 짧게.
- doing: 지금 하는 일을 짧게. 이야기에 근거가 없는 NPC는 「추정」이라고 note 에 적는다. ${ctx.userName}의 속마음·행동은 지어내지 않는다 (위치만).
- 한국어. 반드시 JSON 하나만 출력.`;
  const user = `# 캐릭터 ${ctx.charName}
${clip(ctx.card.description, 2000)}
${ctx.card.scenario ? `상황: ${clip(ctx.card.scenario, 600)}` : ''}
${ctx.lore ? `# 세계관\n${clip(ctx.lore, 3000)}` : ''}
${ctx.memories ? `# 지금까지 (요약)\n${clip(ctx.memories, 2000)}` : ''}
# 최근 장면
${clip(ctx.recent, 5000)}

그릴 곳: ${target}
JSON 형식:
{"name":"장소 이름","kind":"집|회사|외출지|실내|야외","time":"시간·날씨 (알면)","summary":"한두 문장 설명","width":14,"height":10,"outside":"grass 등 바깥 바닥 (없으면 빈칸)",
 "rooms":[{"id":"r1","name":"거실","x":0,"y":0,"w":6,"h":5,"floor":"wood","note":"짧은 설명"}],
 "doors":[{"x":6,"y":2}],
 "items":[{"name":"소파","icon":"🛋️","x":2,"y":3}],
 "people":[{"name":"${ctx.charName}","role":"char","x":3,"y":2,"doing":"지금 하는 일","mood":"기분","note":""}],
 "notes":["이 장소에 대해 알아 둘 것"]}`;
  // 생각하는 모델은 생각에 토큰을 다 써 버려 답이 비거나 잘리기 쉬워서, 생각은 가볍게·넉넉한 길이로 묻고 한 번 더 시도한다
  let data = null; let why = '';
  for (let tryNo = 0; tryNo < 2 && !data; tryNo++) {
    const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId, kind: 'place' },
      body: { model: conn.model, temperature: 0.7, max_tokens: 12000, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
        messages: [{ role: 'system', content: sys }, { role: 'user', content: tryNo ? `${user}\n\n(앞선 답이 JSON이 아니었다. 설명 없이 JSON 하나만, 짧게.)` : user }] } });
    const j = pickJson(r.text);
    if (j && Array.isArray(j.rooms) && j.rooms.length) { data = cleanPlace(j); break; }
    why = !r.text ? (r.finish === 'length' ? '모델이 생각하느라 글자 한도를 다 써서 답이 비었어요' : '모델이 빈 답을 돌려줬어요')
      : r.finish === 'length' ? '답이 너무 길어서 중간에 잘렸어요' : j ? '방이 하나도 없는 도안이 왔어요' : '모델이 도안 JSON 대신 다른 글을 돌려줬어요';
  }
  if (!data) throw new Error(`도안을 못 그렸어요: ${why}. 「설정 → 연결」의 장소 도안 모델을 생각 안 하는 빠른 모델로 바꾸면 잘 돼요.`);
  if (!data.rooms.length) throw new Error('방이 하나도 없는 도안이 왔어요. 다시 해 주세요.');
  const id = newId();
  db.prepare('INSERT INTO places(id, chat_id, request, data, created_at) VALUES(?,?,?,?,?)').run(id, chatId, target, JSON.stringify(data), now());
  return getPlace(id);
}

for (const [c, t] of [['art', 'BLOB'], ['art_prompt', "TEXT NOT NULL DEFAULT ''"]]) if (!db.prepare('PRAGMA table_info(places)').all().some((x) => x.name === c)) db.exec(`ALTER TABLE places ADD COLUMN ${c} ${t}`);
const shape = (r) => ({ id: r.id, chat_id: r.chat_id, request: r.request, pinned: !!r.pinned, created_at: r.created_at, has_art: !!r.has_art, art_who: (() => { try { return JSON.parse(r.art_prompt || '{}').who || []; } catch { return []; } })(), ...JSON.parse(r.data) });
export const placeArt = (id) => db.prepare('SELECT art FROM places WHERE id = ?').get(id)?.art;
export function savePlaceArt(id, png, prompt) { db.prepare('UPDATE places SET art = ?, art_prompt = ? WHERE id = ?').run(png, JSON.stringify(prompt || {}), id); return getPlace(id); }
export const listPlaces = (chatId) => db.prepare('SELECT id, chat_id, request, pinned, created_at, data, art_prompt, (art IS NOT NULL) AS has_art FROM places WHERE chat_id = ? ORDER BY created_at DESC LIMIT 50').all(chatId).map(shape);
export const getPlace = (id) => { const r = db.prepare('SELECT id, chat_id, request, pinned, created_at, data, art_prompt, (art IS NOT NULL) AS has_art FROM places WHERE id = ?').get(id); return r ? shape(r) : null; };
export function pinPlace(id, on) {
  const p = getPlace(id); if (!p) return null;
  if (on) db.prepare('UPDATE places SET pinned = 0 WHERE chat_id = ?').run(p.chat_id); // 대화에 넣는 도안은 하나만
  db.prepare('UPDATE places SET pinned = ? WHERE id = ?').run(on ? 1 : 0, id);
  return getPlace(id);
}
export function updatePeople(id, people) {
  const p = getPlace(id); if (!p) return null;
  const data = cleanPlace({ ...p, people });
  db.prepare('UPDATE places SET data = ? WHERE id = ?').run(JSON.stringify(data), id);
  return getPlace(id);
}

// 고정한 도안을 짧게 요약해 마지막 메시지 쪽에 넣는다 (캐시 안전)
export function placeTail(chatId) {
  const r = db.prepare('SELECT id, chat_id, request, pinned, created_at, data, art_prompt, (art IS NOT NULL) AS has_art FROM places WHERE chat_id = ? AND pinned = 1 LIMIT 1').get(chatId);
  if (!r) return [];
  const p = shape(r);
  const where = (o) => p.rooms.find((rm) => o.x >= rm.x && o.x < rm.x + rm.w && o.y >= rm.y && o.y < rm.y + rm.h)?.name || '바깥';
  return [`[장소 도안 — ${p.name}${p.time ? ` (${p.time})` : ''}]\n${p.summary}\n공간: ${p.rooms.map((rm) => rm.name + (rm.note ? `(${rm.note})` : '')).join(', ')}\n있는 사람: ${p.people.map((o) => `${o.name}@${where(o)}${o.doing ? ` - ${o.doing}` : ''}`).join(' / ') || '없음'}\n장소 묘사가 이 도안과 어긋나지 않게 참고만 한다. 이야기 흐름이 다른 곳으로 옮겨 갔으면 무시한다.`];
}
