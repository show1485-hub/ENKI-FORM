// 세계관 확장: 다인물·시뮬레이터 챗봇.
// 세계 정의는 캐릭터 카드의 extensions.sumsum_world 에 들어가서 카드와 같이 옮겨 다닌다.
// 대화 중의 세계 상태(시간·장소·수치·소지품·호감도·단계·등장 후보)는 답변마다 world_state 에 남고,
// 다음 턴엔 프롬프트 꼬리에만 붙는다 (캐시 안전).
import { db, now, newId } from './db.js';
import { complete } from './openrouter.js';
import { pickJson } from './places.js';
import { createBook, insertEntry } from './lore.js';

db.exec(`
CREATE TABLE IF NOT EXISTS world_state (
  message_id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  data TEXT NOT NULL,
  edited INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS world_state_chat ON world_state(chat_id, created_at);
`);
if (!db.prepare('PRAGMA table_info(chats)').all().some((x) => x.name === 'world_on')) db.exec('ALTER TABLE chats ADD COLUMN world_on INTEGER NOT NULL DEFAULT 1');
for (const [col, def] of [['hud_theme', "''"], ['hud_color', "'navy'"]]) if (!db.prepare('PRAGMA table_info(chats)').all().some((x) => x.name === col)) db.exec(`ALTER TABLE chats ADD COLUMN ${col} TEXT NOT NULL DEFAULT ${def}`); // 상태창·세계 패널 테마
if (!db.prepare('PRAGMA table_info(chats)').all().some((x) => x.name === 'world_start')) db.exec("ALTER TABLE chats ADD COLUMN world_start TEXT NOT NULL DEFAULT ''"); // 첫 답변 전에 손본 시작 상태

const str = (v, n = 4000) => String(v ?? '').slice(0, n);
const arr = (v, n = 100) => (Array.isArray(v) ? v.slice(0, n) : []);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const list = (v) => (Array.isArray(v) ? v : String(v || '').split(',')).map((x) => String(x).trim()).filter(Boolean).slice(0, 12);
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// ---------- 세계 정의 ----------
export const EMPTY_WORLD = {
  on: false, title: '', genre: '', overview: '', rules: '', narration: '',
  cast: [], places: [], factions: [],
  stats: [], money: { label: '', unit: '', start: 0 }, items: [],
  affinity: { on: true, start: 0, min: -100, max: 100, levels: '' },
  time: { on: true, start: '', step: '' },
  events: [], stages: [], book_id: ''
};

export function cleanWorld(w = {}) {
  const x = { ...EMPTY_WORLD, ...(w || {}) };
  return {
    on: !!x.on,
    title: str(x.title, 80), genre: str(x.genre, 200), overview: str(x.overview, 8000), rules: str(x.rules, 8000), narration: str(x.narration, 4000),
    cast: arr(x.cast, 60).map((c) => ({
      name: str(c?.name, 60).trim(), alias: list(c?.alias), role: str(c?.role, 200), look: str(c?.look, 1500), personality: str(c?.personality, 1500),
      speech: str(c?.speech, 800), background: str(c?.background, 2500), where: str(c?.where, 500), when: str(c?.when, 500),
      relation: str(c?.relation, 300), affinity: num(c?.affinity, num(x.affinity?.start, 0)), key: !!c?.key
    })).filter((c) => c.name),
    places: arr(x.places, 60).map((p) => ({ name: str(p?.name, 60).trim(), alias: list(p?.alias), desc: str(p?.desc, 2000), links: list(p?.links), people: str(p?.people, 300) })).filter((p) => p.name),
    factions: arr(x.factions, 40).map((f) => ({ name: str(f?.name, 60).trim(), alias: list(f?.alias), desc: str(f?.desc, 2000) })).filter((f) => f.name),
    stats: arr(x.stats, 20).map((s) => ({ key: str(s?.key || s?.label, 30).trim(), label: str(s?.label || s?.key, 30).trim(), start: num(s?.start, 0), min: num(s?.min, 0), max: num(s?.max, 100), note: str(s?.note, 200) })).filter((s) => s.label),
    money: { label: str(x.money?.label, 20), unit: str(x.money?.unit, 10), start: num(x.money?.start, 0) },
    items: arr(x.items, 40).map((i) => str(typeof i === 'string' ? i : i?.name, 80).trim()).filter(Boolean),
    affinity: { on: x.affinity?.on !== false, start: num(x.affinity?.start, 0), min: num(x.affinity?.min, -100), max: num(x.affinity?.max, 100), levels: str(x.affinity?.levels, 400) },
    time: { on: x.time?.on !== false, start: str(x.time?.start, 60), step: str(x.time?.step, 300) },
    events: arr(x.events, 60).map((e) => ({ title: str(e?.title, 80).trim(), when: str(e?.when, 300), where: str(e?.where, 200), who: str(e?.who, 200), desc: str(e?.desc, 2000), once: e?.once !== false })).filter((e) => e.title),
    stages: arr(x.stages, 30).map((g) => ({ title: str(g?.title, 80).trim(), goal: str(g?.goal, 800), clear: str(g?.clear, 600), rules: str(g?.rules, 1500) })).filter((g) => g.title),
    book_id: str(x.book_id, 60)
  };
}

const charRow = (id) => db.prepare('SELECT id, name, card FROM characters WHERE id = ?').get(id);
export function getWorld(characterId) {
  const r = charRow(characterId);
  if (!r) return null;
  const card = JSON.parse(r.card || '{}');
  const w = card.extensions?.sumsum_world;
  return w ? cleanWorld(w) : null;
}
export function saveWorld(characterId, w) {
  const r = charRow(characterId);
  if (!r) throw new Error('캐릭터가 없어요.');
  const card = JSON.parse(r.card || '{}');
  const clean = cleanWorld(w);
  card.extensions = { ...(card.extensions || {}), sumsum_world: clean };
  db.prepare('UPDATE characters SET card = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(card), now(), r.id);
  return clean;
}

// 로어북으로 펼치기: 세계관 전용 로어북을 비우고 다시 채운다 (인물·장소·세력·사건은 이름이 나오면 떠오른다)
export function applyWorld(characterId) {
  const r = charRow(characterId);
  const w = getWorld(characterId);
  if (!r || !w) throw new Error('세계관이 없어요.');
  let bid = w.book_id && db.prepare('SELECT id FROM lorebooks WHERE id = ?').get(w.book_id) ? w.book_id : '';
  if (!bid) bid = createBook({ name: `${w.title || r.name} 세계관`, description: '세계관 공방이 만든 로어북이에요. 「로어북에 펼치기」를 누르면 다시 채워져서, 여기서 고친 건 사라져요. 고칠 건 세계관 공방에서 고쳐 주세요.' });
  db.prepare('INSERT OR IGNORE INTO character_lorebooks(character_id, book_id) VALUES(?,?)').run(r.id, bid);
  db.prepare('DELETE FROM lore_entries WHERE book_id = ?').run(bid);
  let n = 0;
  const put = (e) => { insertEntry(bid, e); n++; };
  if (w.overview || w.rules || w.genre) put({ title: '세계 개요·규칙', constant: true, position: 'front', priority: 900, keys: [], content: [w.genre && `장르: ${w.genre}`, w.overview && `[세계]\n${w.overview}`, w.rules && `[규칙]\n${w.rules}`].filter(Boolean).join('\n\n') });
  for (const c of w.cast) put({ title: `인물: ${c.name}`, keys: [c.name, ...c.alias], priority: c.key ? 300 : 200, constant: false, content: [
    `[${c.name}]${c.role ? ` ${c.role}` : ''}`, c.look && `외모: ${c.look}`, c.personality && `성격: ${c.personality}`, c.speech && `말투: ${c.speech}`,
    c.background && `배경: ${c.background}`, c.relation && `{{user}}와의 관계: ${c.relation}`, c.where && `주로 있는 곳: ${c.where}`, c.when && `나타나는 때: ${c.when}`
  ].filter(Boolean).join('\n') });
  for (const p of w.places) put({ title: `장소: ${p.name}`, keys: [p.name, ...p.alias], priority: 150, content: [`[장소: ${p.name}]`, p.desc, p.people && `여기서 볼 수 있는 인물: ${p.people}`, p.links.length && `이어진 곳: ${p.links.join(', ')}`].filter(Boolean).join('\n') });
  for (const f of w.factions) put({ title: `세력: ${f.name}`, keys: [f.name, ...f.alias], priority: 150, content: `[세력: ${f.name}]\n${f.desc}` });
  for (const e of w.events) put({ title: `사건: ${e.title}`, keys: [e.title, ...(e.where ? [e.where] : [])], priority: 120, content: [`[사건: ${e.title}]`, e.when && `때: ${e.when}`, e.where && `곳: ${e.where}`, e.who && `인물: ${e.who}`, e.desc].filter(Boolean).join('\n') });
  db.prepare('UPDATE lorebooks SET updated_at = ? WHERE id = ?').run(now(), bid);
  if (w.book_id !== bid) saveWorld(characterId, { ...w, book_id: bid });
  return { book_id: bid, count: n };
}

// ---------- 세계 상태 ----------
export function initialState(w) {
  return cleanState({
    time: w.time.on ? w.time.start : '',
    location: w.places[0]?.name || '',
    stats: Object.fromEntries(w.stats.map((s) => [s.label, s.start])),
    money: w.money.label ? w.money.start : null,
    items: w.items,
    affinity: w.affinity.on ? Object.fromEntries(w.cast.map((c) => [c.name, { value: c.affinity, level: '' }])) : {},
    stage: w.stages.length ? { index: 0, note: '' } : null,
    present: [], met: [], events_done: [], next: { may_appear: [], due: [] }, log: ''
  }, w);
}

export function cleanState(j, w) {
  const statKeys = new Set((w?.stats || []).map((s) => s.label));
  const lim = (label, v) => { const d = (w?.stats || []).find((s) => s.label === label); const n = num(v, d?.start ?? 0); return d ? Math.max(d.min, Math.min(d.max, n)) : n; };
  const aff = {};
  for (const [k, v] of Object.entries(j?.affinity || {}).slice(0, 60)) {
    const val = typeof v === 'object' ? v?.value : v;
    aff[clip(k, 40)] = { value: Math.max(num(w?.affinity?.min, -100), Math.min(num(w?.affinity?.max, 100), num(val, 0))), level: clip(typeof v === 'object' ? v?.level : '', 30) };
  }
  const st = {};
  for (const [k, v] of Object.entries(j?.stats || {}).slice(0, 30)) if (!statKeys.size || statKeys.has(k)) st[clip(k, 30)] = lim(k, v);
  const stageN = (w?.stages || []).length;
  return {
    time: clip(j?.time, 60), location: clip(j?.location, 80),
    stats: st,
    money: j?.money == null || !w?.money?.label ? null : num(j.money, 0),
    items: arr(j?.items, 60).map((i) => clip(typeof i === 'string' ? i : i?.name, 60)).filter(Boolean),
    affinity: aff,
    stage: stageN ? { index: Math.max(0, Math.min(stageN - 1, Math.round(num(j?.stage?.index, 0)))), note: clip(j?.stage?.note, 200) } : null,
    present: arr(j?.present, 20).map((x) => clip(x, 40)).filter(Boolean),
    met: [...new Set(arr(j?.met, 80).map((x) => clip(x, 40)).filter(Boolean))],
    events_done: [...new Set(arr(j?.events_done, 80).map((x) => clip(x, 80)).filter(Boolean))],
    next: {
      may_appear: arr(j?.next?.may_appear, 6).map((x) => ({ name: clip(x?.name ?? x, 40), why: clip(x?.why, 120) })).filter((x) => x.name),
      due: arr(j?.next?.due, 6).map((x) => ({ title: clip(x?.title ?? x, 80), why: clip(x?.why, 120) })).filter((x) => x.title)
    },
    log: clip(j?.log, 200)
  };
}

export function getState(messageId) { const r = db.prepare('SELECT * FROM world_state WHERE message_id = ?').get(messageId); return r ? { message_id: r.message_id, edited: !!r.edited, ...JSON.parse(r.data) } : null; }
export function saveState(chatId, messageId, data, edited = false) {
  db.prepare('INSERT INTO world_state(message_id, chat_id, data, edited, created_at) VALUES(?,?,?,?,?) ON CONFLICT(message_id) DO UPDATE SET data = excluded.data, edited = excluded.edited, created_at = excluded.created_at')
    .run(messageId, chatId, JSON.stringify(data), edited ? 1 : 0, now());
  return getState(messageId);
}
export function latestState(chatId, messageIds) {
  const ids = new Set(messageIds);
  const r = db.prepare('SELECT * FROM world_state WHERE chat_id = ? ORDER BY created_at DESC').all(chatId).find((x) => ids.has(x.message_id));
  return r ? { message_id: r.message_id, ...JSON.parse(r.data) } : null;
}
// 첫 답변 전 시작 상태 (손본 게 있으면 그것)
export function startState(chatId, w) {
  const c = db.prepare('SELECT world_start FROM chats WHERE id = ?').get(chatId);
  if (c?.world_start) { try { return cleanState(JSON.parse(c.world_start), w); } catch { /* 아래로 */ } }
  return initialState(w);
}

// 프롬프트 꼬리: 진행 규칙 + 지금 상태 + 이번 장면에서 챙길 것
export function worldTail(w, st, userName) {
  if (!w?.on) return '';
  const out = [`[세계 진행 — 너는 이 세계의 진행자다. 여러 인물을 맡아 연기하되, 지금 장면에 있는 인물만 말하고 움직인다. 인물마다 말투와 속셈을 따로 지킨다. 인물은 세계 설정의 있을 곳·나타날 때에 맞게 자연스럽게 등장하고 퇴장한다. ${userName}의 대사·행동·속마음은 쓰지 않는다. 수치나 상태창을 본문에 쓰지 않고, 변화는 이야기로 보여 준다]`];
  if (w.narration) out.push(`진행 방식: ${w.narration}`);
  if (st) {
    const line = [st.time && `시간 ${st.time}`, st.location && `장소 ${st.location}`].filter(Boolean).join(' · ');
    if (line) out.push(`지금: ${line}`);
    if (st.present?.length) out.push(`장면에 있는 인물: ${st.present.join(', ')}`);
    const stats = Object.entries(st.stats || {}).map(([k, v]) => `${k} ${v}`);
    if (st.money != null && w.money.label) stats.push(`${w.money.label} ${st.money}${w.money.unit}`);
    if (stats.length) out.push(`${userName}의 수치: ${stats.join(', ')}`);
    if (st.items?.length) out.push(`소지품: ${st.items.join(', ')}`);
    const aff = Object.entries(st.affinity || {}).filter(([k]) => !st.met?.length || st.met.includes(k) || st.present?.includes(k));
    if (w.affinity.on && aff.length) out.push(`호감도: ${aff.map(([k, v]) => `${k} ${v.value}${v.level ? `(${v.level})` : ''}`).join(', ')} — 인물의 태도는 호감도에 맞춘다`);
    if (st.stage && w.stages[st.stage.index]) {
      const g = w.stages[st.stage.index];
      out.push(`진행 단계 ${st.stage.index + 1}/${w.stages.length} 「${g.title}」${g.goal ? ` 목표: ${g.goal}` : ''}${g.rules ? ` / 이 단계 규칙: ${g.rules}` : ''}${g.clear ? ` / 넘어가는 조건: ${g.clear} (조건이 채워지기 전엔 다음 단계 사건을 꺼내지 않는다)` : ''}`);
    }
    if (st.next?.may_appear?.length) out.push(`이번 장면에 나올 만한 인물: ${st.next.may_appear.map((x) => `${x.name}${x.why ? `(${x.why})` : ''}`).join(', ')} — 흐름에 맞을 때만 등장시킨다`);
    if (st.next?.due?.length) out.push(`때가 된 사건: ${st.next.due.map((x) => `${x.title}${x.why ? `(${x.why})` : ''}`).join(', ')} — 자연스럽게 일어나게 한다`);
  }
  return out.join('\n');
}

// 답변 뒤 상태 갱신 (보조 모델)
export async function makeWorldState({ conn, chatId, w, ctx, prev }) {
  const stageList = w.stages.map((g, i) => `${i}. ${g.title} — 목표: ${g.goal}${g.clear ? ` / 넘어가는 조건: ${g.clear}` : ''}`).join('\n');
  const sys = `너는 다인물 롤플레이·시뮬레이션 게임의 기록관이다. 이전 상태와 방금 장면을 읽고, 장면이 끝난 순간의 세계 상태를 JSON으로 갱신한다.
규칙:
- time: ${w.time.on ? `"YYYY/MM/DD (요일) 오전|오후 HH:MM" 형식. 장면에서 흐른 만큼 더한다.${w.time.step ? ` 시간 규칙: ${w.time.step}` : ''}` : '빈 문자열'}
- location: ${ctx.userName}이 지금 있는 장소. 세계의 장소 이름이 맞으면 그 이름 그대로.
- stats: ${w.stats.length ? w.stats.map((s) => `"${s.label}"(${s.min}~${s.max}${s.note ? `, ${s.note}` : ''})`).join(', ') : '없음 — 빈 객체'}. 장면에서 실제로 일어난 일만큼만 바꾼다. 이유 없이 바꾸지 않는다.
- money: ${w.money.label ? `${w.money.label}(${w.money.unit}). 쓰거나 번 만큼만.` : 'null'}
- items: 소지품 목록 전체. 얻으면 더하고 쓰거나 잃으면 뺀다.
- affinity: ${w.affinity.on ? `인물 이름 → {"value":숫자(${w.affinity.min}~${w.affinity.max}),"level":"관계 단계 짧게"}. 장면에서 그 인물과 실제로 주고받은 일에 따라 보통 -5~+5, 큰 사건이면 더. 나오지 않은 인물은 그대로.${w.affinity.levels ? ` 단계 기준: ${w.affinity.levels}` : ''}` : '빈 객체'}
- stage: ${w.stages.length ? `{"index":지금 단계 번호,"note":"진행 상황 한 줄"}. 넘어가는 조건이 장면에서 확실히 채워졌을 때만 index를 1 올린다.\n단계:\n${stageList}` : 'null'}
- present: 장면 끝에 ${ctx.userName} 곁에 있는 인물 이름들.
- met: 지금까지 ${ctx.userName}이 만난 인물 전부 (이전 목록에 더한다).
- events_done: 이미 일어난 사건 제목 전부 (이전 목록에 더한다. 한 번만 일어나는 사건).
- next.may_appear: 다음 장면에 나올 만한 인물 0~3명 {"name","why"}. 인물의 "있을 곳·나타날 때"와 지금 시간·장소·단계를 맞춰 본다. 억지로 채우지 않는다.
- next.due: 지금 시간·장소·단계로 볼 때 곧 일어나야 할 사건 0~2개 {"title","why"}. events_done에 있는 한 번짜리 사건은 빼고.
- log: 이번 장면에서 바뀐 것 한 줄 (예: "금화 -30, 레아 호감 +3, 2단계로").
- 한국어. JSON 하나만.
{"time":"","location":"","stats":{},"money":null,"items":[],"affinity":{},"stage":{"index":0,"note":""},"present":[],"met":[],"events_done":[],"next":{"may_appear":[],"due":[]},"log":""}`;
  const castText = w.cast.map((c) => `- ${c.name}${c.role ? ` (${c.role})` : ''}${c.where ? ` / 있을 곳: ${c.where}` : ''}${c.when ? ` / 나타날 때: ${c.when}` : ''}`).join('\n');
  const evText = w.events.map((e) => `- ${e.title}${e.once ? '' : ' (반복)'}${e.when ? ` / 때: ${e.when}` : ''}${e.where ? ` / 곳: ${e.where}` : ''}${e.who ? ` / 인물: ${e.who}` : ''}`).join('\n');
  const user = `# 세계 「${w.title}」 ${w.genre}
${w.overview.slice(0, 2500)}
${w.places.length ? `# 장소\n${w.places.map((p) => `- ${p.name}${p.links.length ? ` (이어진 곳: ${p.links.join(', ')})` : ''}`).join('\n')}\n` : ''}${castText ? `# 인물\n${castText}\n` : ''}${evText ? `# 사건\n${evText}\n` : ''}# 이전 상태
${JSON.stringify(prev)}
# ${ctx.userName} (페르소나)
${ctx.persona || '(정보 없음)'}
# 방금 장면 (맨 마지막 순간의 상태를 적는다)
${ctx.recent}`;
  let j = null;
  for (let i = 0; i < 2 && !j; i++) {
    const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId, kind: 'world' },
      body: { model: conn.model, temperature: 0.3, max_tokens: 8000, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
        messages: [{ role: 'system', content: sys }, { role: 'user', content: i ? `${user}\n\n(JSON 하나만, 설명 없이.)` : user }] } });
    j = pickJson(r.text);
  }
  if (!j) throw new Error('세계 상태를 못 만들었어요. 다시 해 주세요.');
  // 모델이 빠뜨린 건 이전 상태에서 이어 온다
  const merged = { ...prev, ...j, stats: { ...(prev?.stats || {}), ...(j.stats || {}) }, affinity: { ...(prev?.affinity || {}), ...(j.affinity || {}) },
    met: [...new Set([...(prev?.met || []), ...arr(j.met)])], events_done: [...new Set([...(prev?.events_done || []), ...arr(j.events_done)])] };
  if (!Array.isArray(j.items)) merged.items = prev?.items || [];
  if (prev?.stage && j.stage && num(j.stage.index) > prev.stage.index + 1) merged.stage = { ...j.stage, index: prev.stage.index + 1 }; // 한 번에 한 단계씩만
  return cleanState(merged, w);
}

// ---------- 세계관 공방: AI로 채우기 ----------
const SECTION_GUIDE = {
  all: '세계 전체 초안: title, genre, overview(세계 설명 500~1000자), rules(세계의 규칙·금기·시스템 300~800자), narration(진행 방식), cast(주요 인물 4~8명), places(4~8곳), factions(0~4개), stats(0~5개), money, items(시작 소지품), affinity, time(start: 시작 날짜·시각), events(3~6개), stages(게임물이면 3~6단계, 아니면 빈 배열)',
  cast: 'cast 배열에 새 인물 3~5명 (기존 인물과 겹치지 않게)',
  places: 'places 배열에 새 장소 3~6곳 (links는 이어진 장소 이름)',
  factions: 'factions 배열에 세력 2~4개',
  stats: 'stats(3~5개, 시뮬레이션에 맞는 수치), money, items(시작 소지품 3~6개)',
  events: 'events 배열에 사건 3~6개 (when은 날짜·시각·조건, where는 장소 이름)',
  stages: 'stages 배열에 진행 단계 3~6개 (goal 목표, clear 넘어가는 조건, rules 그 단계만의 규칙)'
};
export async function draftWorld({ conn, idea, section = 'all', world }) {
  const sec = SECTION_GUIDE[section] ? section : 'all';
  const sys = `너는 AI 캐릭터 챗의 "다인물·시뮬레이터" 세계관 설계자다. 사용자의 아이디어와 지금까지의 세계 설정을 읽고 ${SECTION_GUIDE[sec]}를 만든다.
- 이미 정해진 설정은 바꾸지 않고, 그 위에 맞춰 붙인다. 한국어.
- 인물: {"name","alias":[],"role","look","personality","speech","background","where":"주로 있는 장소(장소 이름)","when":"나타나는 때·조건","relation":"유저와의 관계","affinity":시작 호감도,"key":주요 인물이면 true}
- 장소: {"name","alias":[],"desc","links":["이어진 장소"],"people":"자주 보이는 인물"}
- 세력: {"name","alias":[],"desc"} / 수치: {"label","start","min","max","note"} / money: {"label","unit","start"}
- 사건: {"title","when","where","who","desc","once":true} / 단계: {"title","goal","clear","rules"}
- time: {"on":true,"start":"YYYY/MM/DD (요일) 오전|오후 HH:MM","step":"시간이 흐르는 규칙"} / affinity: {"on":true,"start":0,"min":-100,"max":100,"levels":"-100~-50 적대, … 80~ 연인 같은 단계 기준"}
- 유저({{user}})의 성격이나 행동은 정하지 않는다.
JSON 객체 하나만.`;
  const user = `# 아이디어\n${String(idea || '').slice(0, 6000) || '(없음 — 지금 설정에 어울리게)'}\n\n# 지금까지의 세계 설정\n${JSON.stringify({ ...cleanWorld(world), book_id: undefined }).slice(0, 30000)}`;
  let j = null;
  for (let i = 0; i < 2 && !j; i++) {
    const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { kind: 'world' },
      body: { model: conn.model, temperature: 0.8, max_tokens: 24000, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
        messages: [{ role: 'system', content: sys }, { role: 'user', content: i ? `${user}\n\n(JSON 하나만, 설명 없이.)` : user }] } });
    j = pickJson(r.text);
  }
  if (!j) throw new Error('초안을 만들지 못했어요. 다시 해 주세요.');
  const base = cleanWorld(world);
  if (sec === 'all') {
    const d = cleanWorld({ ...j, on: true });
    // 비어 있는 칸만 채우고, 목록은 이름이 겹치지 않게 더한다
    const out = { ...base, on: true };
    for (const k of ['title', 'genre', 'overview', 'rules', 'narration']) if (!out[k].trim()) out[k] = d[k];
    for (const k of ['cast', 'places', 'factions', 'events', 'stages', 'stats']) out[k] = mergeBy(out[k], d[k], k === 'events' || k === 'stages' ? 'title' : k === 'stats' ? 'label' : 'name');
    out.items = [...new Set([...out.items, ...d.items])];
    if (!out.money.label) out.money = d.money;
    if (!out.time.start) out.time = d.time;
    if (!out.affinity.levels) out.affinity = { ...d.affinity, on: out.affinity.on };
    return cleanWorld(out);
  }
  const d = cleanWorld({ ...base, ...j });
  const out = { ...base };
  if (sec === 'stats') { out.stats = mergeBy(base.stats, d.stats, 'label'); if (!base.money.label) out.money = d.money; out.items = [...new Set([...base.items, ...d.items])]; }
  else out[sec] = mergeBy(base[sec], cleanWorld({ [sec]: j[sec] || (Array.isArray(j) ? j : []) })[sec], sec === 'events' || sec === 'stages' ? 'title' : 'name');
  return cleanWorld(out);
}
function mergeBy(a, b, key) {
  const seen = new Set(a.map((x) => x[key]));
  return [...a, ...b.filter((x) => x[key] && !seen.has(x[key]) && seen.add(x[key]))];
}

// 새 세계관 캐릭터 (진행자 카드)
export function createWorldCharacter(title) {
  const name = String(title || '').trim().slice(0, 60) || '새 세계';
  const id = newId();
  const card = {
    name, description: `${name}의 진행자. 이 세계의 여러 인물과 사건을 맡아 이야기를 이끈다.`, personality: '', scenario: '', first_mes: '', mes_example: '',
    system_prompt: '', post_history_instructions: '', creator_notes: '세계관 공방에서 만든 다인물·시뮬레이터 카드예요.', creator: '', character_version: '',
    tagline: '다인물·시뮬레이터 세계', user_role: '', frame_ears: '', alternate_greetings: [], tags: ['세계관', '다인물'],
    extensions: { sumsum_world: cleanWorld({ on: true, title: name }) }
  };
  db.prepare('INSERT INTO characters(id, name, card, created_at, updated_at) VALUES(?,?,?,?,?)').run(id, name, JSON.stringify(card), now(), now());
  return id;
}
