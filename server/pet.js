// My Little Family — 대화방마다 한 마리의 현실 반려동물을 캐릭터와 내가 함께 돌보고 기록한다.
// 루미버스 확장(show1485-hub/My-lolvey-pet)을 ENKI-FORM에 옮긴 것.
//
// 원래 확장은 펫 상황을 프롬프트 맨 앞에 시스템 메시지로 넣었지만, 그러면 상태가 바뀔 때마다
// 앞부분이 달라져 캐시가 깨진다. 여기서는 기억처럼 마지막 사용자 메시지의 <지침>에 넣는다.
import { db, now } from './db.js';

db.exec(`CREATE TABLE IF NOT EXISTS pets (
  chat_id TEXT PRIMARY KEY REFERENCES chats(id) ON DELETE CASCADE,
  state TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);`);

const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};
const fresh = () => ({
  version: 1, pet: null,
  care: { hunger: 70, hydration: 75, energy: 80, mood: 80, hygiene: 85, health: 100 },
  bond: { character: 0, user: 0 }, diary: [],
  lastEventAt: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
});
// 받침에 맞춰 조사를 고른다: josa('보리', '이', '가') → '보리가'
export function josa(word, withFinal, withoutFinal) {
  const w = String(word || '');
  const code = w.charCodeAt(w.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return `${w}${withFinal}(${withoutFinal})`; // 한글이 아니면 둘 다 적는다
  const hasFinal = (code - 0xac00) % 28 !== 0;
  return w + (hasFinal ? withFinal : withoutFinal);
}
const PAIRS = { '이(가)': ['이', '가'], '을(를)': ['을', '를'], '은(는)': ['은', '는'], '와(과)': ['과', '와'] };
// '{n}이(가)' 같은 자리를 이름에 맞는 조사로 바꾼다.
const fillName = (tpl, name) => tpl.replace(/\{n\}(이\(가\)|을\(를\)|은\(는\)|와\(과\))?/g, (_, p) => (p ? josa(name, ...PAIRS[p]) : name));

const clamp = (n) => Math.max(0, Math.min(100, Number(n) || 0));

function normalize(v) {
  const d = fresh();
  if (!v || typeof v !== 'object') return d;
  return { ...d, ...v, care: { ...d.care, ...(v.care || {}) }, bond: { ...d.bond, ...(v.bond || {}) }, diary: Array.isArray(v.diary) ? v.diary.slice(-150) : [] };
}

export function ageDays(date) {
  const birth = new Date(date + 'T00:00:00');
  const t = new Date(today() + 'T00:00:00');
  return Number.isNaN(birth.getTime()) ? 0 : Math.max(0, Math.floor((t - birth) / 86400000));
}
export const stage = (days) => (days < 90 ? '아기' : days < 365 ? '유년기' : days < 2555 ? '성체' : '노년기');

export function loadPet(chatId) {
  const r = db.prepare('SELECT state FROM pets WHERE chat_id = ?').get(chatId);
  try { return r ? normalize(JSON.parse(r.state)) : fresh(); } catch { return fresh(); }
}
export function savePet(chatId, s) {
  s.updatedAt = new Date().toISOString();
  db.prepare('INSERT INTO pets(chat_id, state, updated_at) VALUES(?,?,?) ON CONFLICT(chat_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at')
    .run(chatId, JSON.stringify(s), now());
}

function log(s, text, type = '일상') {
  s.diary.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), date: today(), type, text: String(text).slice(0, 500) });
  s.diary = s.diary.slice(-150);
}

// 생활 이벤트 (펫 혼자 하는 행동만. 나나 캐릭터의 행동을 정하지 않는다)
export const EVENTS = [
  { t: '{n}이(가) 햇볕 드는 자리에서 늘어지게 낮잠을 잤다.', care: { energy: 7, mood: 2 } },
  { t: '{n}이(가) 창밖의 참새를 한참 구경했다.', care: { mood: 4 } },
  { t: '{n}이(가) 몰래 간식 봉지를 노리다 들켰다.', care: { mood: 3, hygiene: -2 } },
  { t: '{n}이(가) 빈 상자를 발견하고 쏙 들어가 앉았다.', care: { mood: 5 } },
  { t: '{n}이(가) 발라당 누워 배를 보이며 뒹굴었다.', care: { mood: 3 }, bond: 3 },
  { t: '{n}이(가) 제 꼬리를 쫓아 빙글빙글 돌았다.', care: { energy: -4, mood: 5 } },
  { t: '{n}이(가) 좋아하는 장난감을 물어다 자랑했다.', care: { mood: 5 }, bond: 3 },
  { t: '{n}이(가) 조용히 그루밍하며 털을 골랐다.', care: { hygiene: 6 } },
  { t: '{n}이(가) 폭신한 방석을 앞발로 꾹꾹 눌렀다.', care: { mood: 4 } },
  { t: '{n}이(가) 문 앞에서 기다리다 꾸벅 졸았다.', care: { energy: 3, mood: 1 } },
  { t: '{n}이(가) 재채기를 하고 스스로 놀랐다.', care: { mood: 2 } },
  { t: '{n}이(가) 물그릇을 엎을 뻔하다 멈칫했다.', care: { mood: 2, hydration: -3 } },
  { t: '{n}이(가) 이불 속으로 파고들어 자리를 잡았다.', care: { energy: 5, mood: 3 } },
  { t: '{n}이(가) 바스락 소리에 귀를 쫑긋 세웠다.', care: { mood: 2 } }
];

export function applyEvent(s, ev = EVENTS[Math.floor(Math.random() * EVENTS.length)]) {
  for (const [k, v] of Object.entries(ev.care || {})) s.care[k] = clamp(s.care[k] + v);
  if (ev.bond) { const who = Math.random() < 0.5 ? 'user' : 'character'; s.bond[who] = clamp(s.bond[who] + ev.bond); }
  const text = fillName(ev.t, s.pet.name);
  log(s, text, '이벤트');
  s.lastEventAt = Date.now();
  return text;
}

function maybeAutoEvent(s) {
  if (!s.pet) return null;
  if (Date.now() - (s.lastEventAt || 0) < 9 * 60 * 1000) return null; // 9분 쿨다운
  if (Math.random() > 0.28) return null;
  return applyEvent(s);
}

export const CARE_ACTIONS = {
  feed:   { text: '밥을 챙겨 주었다', care: { hunger: 25, mood: 3 }, bond: 2 },
  water:  { text: '신선한 물을 갈아 주었다', care: { hydration: 30 }, bond: 1 },
  walk:   { text: '함께 산책했다', care: { mood: 12, energy: -8, hunger: -5 }, bond: 5 },
  play:   { text: '함께 놀아 주었다', care: { mood: 14, energy: -10 }, bond: 4 },
  cuddle: { text: '부드럽게 쓰다듬고 교감했다', care: { mood: 8 }, bond: 4 },
  rest:   { text: '편히 쉴 수 있도록 도왔다', care: { energy: 20, mood: 2 }, bond: 1 },
  clean:  { text: '생활 공간과 위생을 정리했다', care: { hygiene: 20 }, bond: 1 }
};

export function createPet(s, p) {
  if (s.pet) throw new Error('이 대화방에는 이미 반려동물이 있어요.');
  if (!String(p?.name || '').trim() || !p?.species) throw new Error('이름과 동물 종류를 입력해 주세요.');
  s.pet = {
    name: String(p.name).trim().slice(0, 30), species: String(p.species).slice(0, 40),
    speciesLabel: String(p.speciesLabel || p.species).slice(0, 40), breed: String(p.breed || '').slice(0, 60),
    sex: ['암컷', '수컷'].includes(p.sex) ? p.sex : '미상',
    birthDate: /^\d{4}-\d{2}-\d{2}$/.test(p.birthDate || '') ? p.birthDate : today(), adoptedAt: today(),
    personality: String(p.personality || '아직 알아가는 중').slice(0, 100)
  };
  log(s, `${josa(s.pet.name, '을', '를')} 가족으로 맞이했다. 함께 돌보기 시작했다.`, '첫 만남');
}

export function doCare(s, action, actor, names) {
  const a = CARE_ACTIONS[action];
  if (!a) throw new Error('알 수 없는 돌봄 행동이에요.');
  for (const [k, v] of Object.entries(a.care)) s.care[k] = clamp(s.care[k] + v);
  const who = actor === 'character' ? 'character' : 'user';
  s.bond[who] = clamp(s.bond[who] + a.bond);
  log(s, `${josa(who === 'character' ? names.char : names.user, '이', '가')} ${s.pet.name}에게 ${a.text}.`, '돌봄');
}

export const DIARY_TYPES = ['일상', '특별한 추억', '건강', '성장'];
export function addDiary(s, text, category) {
  const note = String(text || '').trim();
  if (!note) throw new Error('기록할 내용을 입력해 주세요.');
  log(s, note, DIARY_TYPES.includes(category) ? category : '일상');
}

export function petSummary(s, names) {
  const p = s.pet; const days = ageDays(p.birthDate);
  return [
    `[우리의 작은 가족 — 이 대화방의 반려동물]`,
    `공동 반려동물: ${p.name} (${p.speciesLabel || p.species}${p.breed ? ', ' + p.breed : ''})`,
    `생일: ${p.birthDate}, 나이: 약 ${days}일, 성장 단계: ${stage(days)}, 성격: ${p.personality || '미설정'}`,
    `상태: 기분 ${s.care.mood}/100, 건강 ${s.care.health}/100, 에너지 ${s.care.energy}/100, 포만감 ${s.care.hunger}/100`,
    `유대감: ${names.char} ${s.bond.character}/100, ${names.user} ${s.bond.user}/100`,
    `최근 기록: ${s.diary.slice(-3).map((x) => x.date + ' ' + x.text).join(' / ') || '없음'}`,
    `${josa(p.name, '은', '는')} 지금 장면에 실제로 함께 있다. 상황이 맞으면 자연스럽게 등장시키거나 언급하고, 현재 상태·최근 일에 맞게 반응해도 좋다(${josa(names.char, '과', '와')} ${josa(names.user, '을', '를')} 구분해 인식한다). 단, 억지로 끼워넣지 말고, 기록되지 않은 사건을 지어내지 말며, ${names.user}의 행동·감정·대사는 대신 정하지 않는다.`
  ].join('\n');
}

// 생성 직전에 부른다: 종종 생활 이벤트를 일으키고, 프롬프트에 넣을 글을 돌려준다.
export function petTail(chatId, names) {
  const s = loadPet(chatId);
  if (!s.pet) return [];
  if (maybeAutoEvent(s)) savePet(chatId, s);
  return [petSummary(s, names)];
}
