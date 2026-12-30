// 캐릭터 카드 읽기: 실리태번/루미버스식 PNG(tEXt 'chara' 또는 'ccv3') 와 JSON(V1/V2/V3)을 받는다.
import zlib from 'node:zlib';

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function isPng(buf) {
  return buf.length > 8 && buf.subarray(0, 8).equals(PNG_SIG);
}

// PNG 안의 텍스트 청크(tEXt, zTXt, iTXt)를 { keyword: text } 로 꺼낸다.
export function readPngText(buf) {
  const out = {};
  let pos = 8;
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const start = pos + 8;
    const end = start + len;
    if (end > buf.length) break;
    const data = buf.subarray(start, end);
    if (type === 'tEXt') {
      const z = data.indexOf(0);
      if (z > 0) out[data.toString('latin1', 0, z)] = data.toString('latin1', z + 1);
    } else if (type === 'zTXt') {
      const z = data.indexOf(0);
      if (z > 0) {
        try { out[data.toString('latin1', 0, z)] = zlib.inflateSync(data.subarray(z + 2)).toString('latin1'); } catch { /* 깨진 청크는 건너뜀 */ }
      }
    } else if (type === 'iTXt') {
      const z = data.indexOf(0);
      if (z > 0) {
        const key = data.toString('latin1', 0, z);
        const compressed = data[z + 1] === 1;
        let p = z + 3;
        p = data.indexOf(0, p) + 1; // language tag
        p = data.indexOf(0, p) + 1; // translated keyword
        const raw = data.subarray(p);
        try { out[key] = compressed ? zlib.inflateSync(raw).toString('utf8') : raw.toString('utf8'); } catch { /* 건너뜀 */ }
      }
    } else if (type === 'IEND') {
      break;
    }
    pos = end + 4; // CRC
  }
  return out;
}

function decodeB64Json(s) {
  const txt = Buffer.from(s.trim(), 'base64').toString('utf8');
  return JSON.parse(txt);
}

function keepExtensions(ext) {
  if (!ext || typeof ext !== 'object' || Array.isArray(ext)) return {};
  try {
    const json = JSON.stringify(ext);
    return json.length <= 2_000_000 ? JSON.parse(json) : {};
  } catch { return {}; }
}

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));

// 어떤 버전이 와도 같은 모양으로 맞춘다.
export function normalizeCard(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('카드 내용이 비어 있어요.');
  const d = raw.data && typeof raw.data === 'object' ? raw.data : raw; // V2/V3는 data 안에, V1은 바로
  const name = str(d.name || raw.name || raw.char_name).trim();
  if (!name) throw new Error('카드에서 캐릭터 이름을 찾지 못했어요.');
  return {
    name,
    description: str(d.description || raw.description || raw.char_persona),
    personality: str(d.personality || raw.personality),
    scenario: str(d.scenario || raw.scenario || raw.world_scenario),
    first_mes: str(d.first_mes || raw.first_mes || raw.char_greeting),
    mes_example: str(d.mes_example || raw.mes_example || raw.example_dialogue),
    system_prompt: str(d.system_prompt),
    post_history_instructions: str(d.post_history_instructions),
    creator_notes: str(d.creator_notes || raw.creatorcomment),
    creator: str(d.creator),
    character_version: str(d.character_version),
    tagline: str(d.tagline || d.extensions?.enki?.tagline).slice(0, 120), // 한 줄 소개 (숨숨집 확장)
    user_role: str(d.user_role || d.extensions?.enki?.user_role),         // 유저 역할 (숨숨집 확장)
    frame_ears: str(d.frame_ears || d.extensions?.enki?.frame_ears).slice(0, 20), // 카드 틀 귀 (숨숨집 확장)
    alternate_greetings: Array.isArray(d.alternate_greetings) ? d.alternate_greetings.map(str).filter(Boolean) : [],
    tags: Array.isArray(d.tags) ? d.tags.map(str).filter(Boolean).slice(0, 30) : [],
    // 확장 데이터는 그대로 보관한다 (JSX 러너 컴포넌트 jsx_runner_lv 등). 너무 크면 버린다.
    extensions: keepExtensions(d.extensions)
  };
}

// 카드 안에 들어 있는 로어북 (character_book)
function bookOf(raw) {
  const b = raw?.data?.character_book || raw?.character_book;
  return b && (Array.isArray(b.entries) ? b.entries.length : b.entries && Object.keys(b.entries).length) ? b : null;
}

// 업로드된 파일 하나를 { card, avatar, avatarType } 로 바꾼다.
export function parseCardFile(buf) {
  if (isPng(buf)) {
    const text = readPngText(buf);
    const payload = text.ccv3 || text.chara;
    if (!payload) throw new Error('이 PNG에는 캐릭터 카드 정보가 없어요.');
    const raw = decodeB64Json(payload);
    return { card: normalizeCard(raw), avatar: buf, avatarType: 'image/png', book: bookOf(raw) };
  }
  let json;
  try { json = JSON.parse(buf.toString('utf8')); } catch { throw new Error('PNG 카드나 JSON 카드만 가져올 수 있어요.'); }
  return { card: normalizeCard(json), avatar: null, avatarType: null, book: bookOf(json) };
}

// ---------- 내보내기 ----------
function crc32(buf) {
  let crc = 0xffffffff;
  for (const b of buf) { let c = (crc ^ b) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

// PNG의 기존 카드 정보(chara/ccv3)를 지우고 새 카드를 넣는다.
export function writeCardPng(png, cardJson) {
  if (!isPng(png)) throw new Error('PNG 이미지가 아니에요.');
  const parts = [png.subarray(0, 8)];
  let pos = 8;
  while (pos + 8 <= png.length) {
    const len = png.readUInt32BE(pos);
    const type = png.toString('latin1', pos + 4, pos + 8);
    const end = pos + 12 + len;
    const data = png.subarray(pos + 8, pos + 8 + len);
    const key = type === 'tEXt' || type === 'iTXt' || type === 'zTXt' ? data.toString('latin1', 0, Math.max(0, data.indexOf(0))) : '';
    if (type === 'IEND') {
      parts.push(chunk('tEXt', Buffer.concat([Buffer.from('chara\0', 'latin1'), Buffer.from(Buffer.from(JSON.stringify(cardJson)).toString('base64'), 'latin1')])));
      parts.push(png.subarray(pos, end));
      break;
    }
    if (!(key === 'chara' || key === 'ccv3')) parts.push(png.subarray(pos, end));
    pos = end;
  }
  return Buffer.concat(parts);
}

// 실리태번·루미버스와 호환되는 V2 카드
export function toCardV2(card, { book = null, creatorNotesFallback = '' } = {}) {
  const ext = { ...(card.extensions || {}) };
  ext.enki = { ...(ext.enki || {}), tagline: card.tagline || '', user_role: card.user_role || '', frame_ears: card.frame_ears || '' };
  const data = {
    name: card.name, description: card.description || '', personality: card.personality || '', scenario: card.scenario || '',
    first_mes: card.first_mes || '', mes_example: card.mes_example || '', creator_notes: card.creator_notes || creatorNotesFallback,
    system_prompt: card.system_prompt || '', post_history_instructions: card.post_history_instructions || '',
    alternate_greetings: card.alternate_greetings || [], tags: card.tags || [], creator: card.creator || '',
    character_version: card.character_version || '', extensions: ext
  };
  if (book) data.character_book = book;
  return { spec: 'chara_card_v2', spec_version: '2.0', data };
}
