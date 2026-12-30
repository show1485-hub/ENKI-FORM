// 장면 이미지: 지금 장면을 NAI(NovelAI) 태그로 바꿔서 그림을 그린다.
// 1) 보조 모델이 장면 → 영어 태그(배경 + 캐릭터별 동작·표정·위치)  2) NAI 이미지 API로 생성
import zlib from 'node:zlib';
import { db, now, newId } from './db.js';
import { complete } from './openrouter.js';
import { sealKey, openKey } from './connections.js';

db.exec(`
CREATE TABLE IF NOT EXISTS secrets (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS char_art (character_id TEXT PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE, tags TEXT NOT NULL DEFAULT '', negative TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS scenes (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  message_id TEXT,
  prompt TEXT NOT NULL,
  image BLOB NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_scenes_chat ON scenes(chat_id, created_at);
`);

const NAI_BASE = process.env.NAI_BASE || 'https://image.novelai.net';
export const NAI_MODELS = [
  ['nai-diffusion-5-full', 'V5 Full (최신)'], ['nai-diffusion-5-curated', 'V5 Curated'],
  ['nai-diffusion-4-5-full', 'V4.5 Full'], ['nai-diffusion-4-5-curated', 'V4.5 Curated']
];
export const NAI_SIZES = { portrait: [832, 1216], landscape: [1216, 832], square: [1024, 1024] };

// ---------- NAI 토큰 (암호화해서 저장, 화면에는 끝 4자리만) ----------
export function naiTokenInfo() {
  const r = db.prepare("SELECT value FROM secrets WHERE key = 'nai_token'").get();
  const t = r ? openKey(r.value) : (process.env.NAI_TOKEN || '');
  return { has: !!t, last4: t ? t.slice(-4) : '', from_env: !r && !!process.env.NAI_TOKEN };
}
function naiToken() { const r = db.prepare("SELECT value FROM secrets WHERE key = 'nai_token'").get(); return r ? openKey(r.value) : (process.env.NAI_TOKEN || ''); }
export function setNaiToken(t) {
  t = String(t || '').trim();
  if (!t) db.prepare("DELETE FROM secrets WHERE key = 'nai_token'").run();
  else db.prepare("INSERT INTO secrets(key, value) VALUES('nai_token', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(sealKey(t));
  return naiTokenInfo();
}

// ---------- 캐릭터 외모 태그 ----------
export function getArt(cid) { return db.prepare('SELECT tags, negative FROM char_art WHERE character_id = ?').get(cid) || { tags: '', negative: '' }; }
export function setArt(cid, { tags = '', negative = '' } = {}) {
  db.prepare('INSERT INTO char_art(character_id, tags, negative, updated_at) VALUES(?,?,?,?) ON CONFLICT(character_id) DO UPDATE SET tags = excluded.tags, negative = excluded.negative, updated_at = excluded.updated_at')
    .run(cid, String(tags).slice(0, 2000), String(negative).slice(0, 1000), now());
  return getArt(cid);
}

// ---------- 1) 장면 → 태그 ----------
function pickJson(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = t.indexOf('{'); const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('AI가 장면 태그를 돌려주지 않았어요. 다시 해 주세요.');
  return JSON.parse(t.slice(a, b + 1));
}
const clean = (s) => String(s || '').replace(/[\n\r]+/g, ', ').replace(/\s*,\s*/g, ', ').replace(/^[,\s]+|[,\s]+$/g, '').slice(0, 1500);

export async function scenePrompt({ conn, chatId, people, userName, userTags, recent, focus }) {
  const sys = `너는 NovelAI 이미지 프롬프트 작가다. 소설 장면을 읽고 NovelAI Diffusion용 영어 태그(Danbooru 스타일, 쉼표로 구분)로 바꾼다.
규칙:
- scene: 배경·장소·시간대·날씨·조명·구도·분위기 태그. 인원수 태그(예: 2girls, 1boy, 1girl 1boy)를 맨 앞에. 사람 외모는 쓰지 않는다.
- chars: 그림에 나올 인물마다 하나씩. tags 에는 그 장면의 동작·자세·표정·시선·손에 든 것만 (외모는 내가 따로 붙인다). x, y 는 화면 위치(0~1, 왼쪽 위가 0).
- 장면에 실제로 보이는 인물만 넣는다. ${userName}(나)이 보이는 장면이면 이름을 "${userName}"으로 넣는다.
- 동물·생물도 장면에 중요하면 scene 태그에 넣는다.
- 성적인 내용이 있으면 태그로 노골적으로 쓰지 말고 분위기 위주로 순화한다.
JSON만 출력: {"scene":"...","chars":[{"name":"...","tags":"...","x":0.3,"y":0.5}],"caption":"한국어로 한 줄 장면 설명"}`;
  const who = people.map((p) => `- ${p.name}${p.tags ? ` (외모 태그: ${p.tags})` : ''}`).join('\n');
  const user = `[등장인물]\n${who}\n- ${userName}${userTags ? ` (외모 태그: ${userTags})` : ''}\n\n[최근 이야기 — 맨 마지막 장면을 그린다]\n${recent}${focus ? `\n\n[특히 이렇게 그려 줘]\n${focus}` : ''}`;
  const { text } = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId, kind: 'scene' },
    body: { model: conn.model, temperature: 0.6, max_tokens: 1500, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }] } });
  const j = pickJson(text);
  return { scene: clean(j.scene), caption: String(j.caption || '').slice(0, 200), chars: (Array.isArray(j.chars) ? j.chars : []).slice(0, 6).map((c) => ({ name: String(c.name || '').slice(0, 40), tags: clean(c.tags), x: Math.min(0.9, Math.max(0.1, Number(c.x) || 0.5)), y: Math.min(0.9, Math.max(0.1, Number(c.y) || 0.5)) })) };
}

// 장소 도안 → 귀여운 방 일러스트 태그. 사람 위치는 도안 좌표를 그대로 화면 위치로 쓴다
export const PLACE_ART_STYLE = 'chibi, super deformed, cute, room interior, from above, high angle, cutaway, dollhouse view, cozy, pastel colors, soft lighting, clean lineart, flat color, game cg, detailed furniture, indoors';
export async function placeArtPrompt({ conn, chatId, place, people, userName }) {
  const sys = `너는 NovelAI 이미지 프롬프트 작가다. 앱이 그린 장소 도면(JSON)을 보고, 그 공간을 위에서 비스듬히 내려다본 귀여운 미니어처 방 일러스트용 영어 태그(Danbooru 스타일, 쉼표 구분)로 바꾼다.
규칙:
- scene: 인원수 태그(예: 1girl 1boy, 2boys, no humans)를 맨 앞에. 그다음 공간 종류, 바닥·벽 재질, 창문·문, 가구와 물건(도면의 items를 영어 태그로), 시간대·조명·분위기. 실외면 실외 태그. 사람 외모는 쓰지 않는다.
- 방이 여럿이면 사람이 있는 가장 중요한 방 하나를 중심으로 그린다.
- chars: 도면의 people 중 사람마다 정확히 하나 (동물은 scene 태그에). 도면에 없는 사람은 넣지 않는다.
  - sex: girl | boy | other
  - look: 외모 태그. [등장인물]에 「외모 태그」가 있으면 빈칸. 없으면 설명을 읽고 머리색·머리 모양·눈 색·뿔/귀/꼬리 같은 특징·지금 옷을 영어 태그로 (예: "silver hair, long hair, red eyes, dragon horns, black shirt"). 사람들끼리 한눈에 구별되게 특징을 꼭 넣는다.
  - tags: 지금 하는 일·자세·표정·손에 든 것만.
- 성적인 내용은 순화한다.
JSON만 출력: {"scene":"...","chars":[{"name":"...","sex":"girl","look":"...","tags":"..."}],"caption":"한국어 한 줄 설명"}`;
  const brief = { name: place.name, kind: place.kind, time: place.time, summary: place.summary, rooms: place.rooms.map((r) => ({ name: r.name, floor: r.floor, note: r.note })), items: place.items.map((i) => ({ name: i.name, icon: i.icon })), people: place.people.map((p) => ({ name: p.name, role: p.role, doing: p.doing, mood: p.mood, note: p.note })) };
  const who = people.map((p) => `- ${p.name}${p.tags ? ` (외모 태그: ${p.tags})` : p.desc ? `\n  설명: ${String(p.desc).replace(/\s+/g, ' ').slice(0, 700)}` : ''}`).join('\n');
  const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId, kind: 'scene' },
    body: { model: conn.model, temperature: 0.5, max_tokens: 6000, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }), messages: [{ role: 'system', content: sys }, { role: 'user', content: `[등장인물]\n${who}\n\n[도면]\n${JSON.stringify(brief)}` }] } });
  const j = pickJson(r.text);
  // 화면 위치: 도면 좌표 (가장자리는 살짝 안쪽으로)
  const pos = (n) => { const p = place.people.find((x) => x.name === n); if (!p) return { x: 0.5, y: 0.6 }; return { x: Math.min(0.85, Math.max(0.15, (p.x + 0.5) / place.width)), y: Math.min(0.85, Math.max(0.2, (p.y + 0.5) / place.height)) }; };
  // 도면에 있는 사람만, 이름당 하나씩 (분신 방지)
  const seen = new Set(); const humans = new Set(place.people.filter((p) => p.role !== 'animal').map((p) => p.name));
  const chars = (Array.isArray(j.chars) ? j.chars : []).filter((c) => c?.name && (humans.has(c.name) || !humans.size) && !seen.has(c.name) && seen.add(c.name)).slice(0, 5)
    .map((c) => ({ name: String(c.name).slice(0, 40), sex: ['girl', 'boy', 'other'].includes(c.sex) ? c.sex : 'other', look: clean(c.look), tags: clean(c.tags), ...pos(c.name) }));
  return { scene: clean(j.scene), caption: String(j.caption || '').slice(0, 200), chars };
}
// 인원수 태그는 직접 센다: 1girl 1boy 처럼, 사람이 없으면 no humans
export function countTags(chars) {
  const n = { girl: 0, boy: 0, other: 0 }; for (const c of chars) n[c.sex || 'other']++;
  const t = [];
  if (n.girl) t.push(`${n.girl}girl${n.girl > 1 ? 's' : ''}`);
  if (n.boy) t.push(`${n.boy}boy${n.boy > 1 ? 's' : ''}`);
  if (n.other) t.push(`${n.other}other${n.other > 1 ? 's' : ''}`);
  return t.length ? t.join(', ') : 'no humans';
}
export const stripCounts = (s) => String(s || '').split(',').map((x) => x.trim()).filter((x) => x && !/^(\d+\+?(girl|boy|other)s?|no humans|solo|multiple (girls|boys)|group)$/i.test(x)).join(', ');
// ---------- 2) NAI 생성 ----------
// 응답은 zip 안의 PNG 하나. 의존성 없이 첫 파일만 꺼낸다.
function firstFileFromZip(buf) {
  if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error('NAI가 이미지를 돌려주지 않았어요.');
  const method = buf.readUInt16LE(8); let size = buf.readUInt32LE(18);
  const nameLen = buf.readUInt16LE(26); const extra = buf.readUInt16LE(28);
  const start = 30 + nameLen + extra;
  if (!size) { const c = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); size = buf.readUInt32LE(c + 20); }
  const data = buf.subarray(start, start + size);
  return method === 8 ? zlib.inflateRawSync(data) : Buffer.from(data);
}

export const hasNaiToken = () => !!naiToken();
export async function naiGenerate({ s, base, chars, negative, size }) {
  const token = naiToken();
  if (!token) throw new Error('NAI 토큰이 없어요. 「설정 → 연결 → 장면 이미지(NAI)」에 넣어 주세요.');
  const model = s.nai_model || 'nai-diffusion-5-full';
  const [width, height] = NAI_SIZES[size || s.nai_size] || NAI_SIZES.portrait;
  const seed = Math.floor(Math.random() * 4294967295);
  const prompt = [s.nai_style, base, s.nai_quality !== false ? (s.nai_quality_tags || 'very aesthetic, masterpiece, no text') : ''].map(clean).filter(Boolean).join(', ');
  const neg = [s.nai_negative, negative].map(clean).filter(Boolean).join(', ');
  const v4 = model.startsWith('nai-diffusion-4') || model.startsWith('nai-diffusion-5');
  const parameters = {
    width, height, n_samples: 1, seed, extra_noise_seed: seed,
    sampler: s.nai_sampler || 'k_euler_ancestral', steps: Math.min(50, Math.max(1, Number(s.nai_steps) || 28)), scale: Number(s.nai_scale) || 5,
    noise_schedule: 'karras', cfg_rescale: 0, negative_prompt: neg,
    params_version: model.startsWith('nai-diffusion-5') ? 4 : 3, legacy: false, legacy_v3_extend: false, prefer_brownian: true,
    ...(v4 ? {
      add_original_image: true, use_coords: chars.length > 1,
      characterPrompts: chars.map((c) => ({ prompt: c.prompt, uc: c.uc || '', center: { x: c.x, y: c.y }, enabled: true })),
      v4_prompt: { caption: { base_caption: prompt, char_captions: chars.map((c) => ({ char_caption: c.prompt, centers: [{ x: c.x, y: c.y }] })) }, use_coords: chars.length > 1, use_order: true },
      v4_negative_prompt: { caption: { base_caption: neg, char_captions: chars.map((c) => ({ char_caption: c.uc || '', centers: [{ x: c.x, y: c.y }] })) }, legacy_uc: false }
    } : {})
  };
  const input = v4 ? prompt : [prompt, ...chars.map((c) => c.prompt)].join(', ');
  const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 120_000);
  let res;
  try {
    res = await fetch(`${NAI_BASE}/ai/generate-image`, { method: 'POST', signal: ctrl.signal, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/zip' }, body: JSON.stringify({ input, model, action: 'generate', parameters }) });
  } finally { clearTimeout(tm); }
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    let msg = t; try { msg = JSON.parse(t).message || t; } catch { /* 글자 그대로 */ }
    if (res.status === 401) throw new Error('NAI 토큰이 맞지 않아요. 설정에서 다시 넣어 주세요.');
    if (res.status === 402) throw new Error('NAI 구독이 없거나 Anlas가 부족해요.');
    if (res.status === 429) throw new Error('NAI가 잠깐 바빠요 (동시 생성 제한). 조금 뒤에 다시 해 주세요.');
    throw new Error(`NAI 오류 ${res.status}: ${String(msg).slice(0, 200)}`);
  }
  const png = firstFileFromZip(Buffer.from(await res.arrayBuffer()));
  return { png, used: { model, width, height, seed, steps: parameters.steps, scale: parameters.scale, sampler: parameters.sampler, prompt, negative: neg, chars: chars.map((c) => ({ name: c.name, prompt: c.prompt, x: c.x, y: c.y })) } };
}

export function saveScene({ chatId, messageId, prompt, png }) {
  const id = newId();
  db.prepare('INSERT INTO scenes(id, chat_id, message_id, prompt, image, created_at) VALUES(?,?,?,?,?,?)').run(id, chatId, messageId || null, JSON.stringify(prompt), png, now());
  return { id, chat_id: chatId, message_id: messageId || null, prompt, created_at: now() };
}
export function listScenes(chatId) {
  return db.prepare('SELECT id, chat_id, message_id, prompt, created_at FROM scenes WHERE chat_id = ? ORDER BY created_at').all(chatId).map((r) => ({ ...r, prompt: JSON.parse(r.prompt) }));
}
export const sceneImage = (id) => db.prepare('SELECT image FROM scenes WHERE id = ?').get(id)?.image;
export const deleteScene = (id) => db.prepare('DELETE FROM scenes WHERE id = ?').run(id);
