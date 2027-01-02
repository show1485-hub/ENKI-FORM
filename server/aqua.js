// 🐟 수족관 — 작은 생태계. 대화방마다 캐릭터와 같이 키우는 어항 하나.
// 실제 시간이 흐르면 배고픔·수질·성장·번식이 바뀐다. 물고기는 죽지 않고, 돌봄이 모자라면 아파할 뿐이다.
import { db, now, newId } from './db.js';
import { complete } from './openrouter.js';
import { pickJson } from './places.js';

db.exec('CREATE TABLE IF NOT EXISTS aquarium (chat_id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)');
if (!db.prepare('PRAGMA table_info(chats)').all().some((x) => x.name === 'aqua_story')) db.exec('ALTER TABLE chats ADD COLUMN aqua_story INTEGER NOT NULL DEFAULT 1');

// 종류: 온도 범위, 성체 크기(수질 부담), 성장 일수, 난태생(번식), 사는 층, 모습(그림)
// looks: [그림 키, 품종 이름, 성별(없으면 공용)]
const L = (k, n, sex) => ({ k, n, sex });
export const SPECIES = {
  guppy: { name: '구피', temp: [22, 28], load: 1, grow: 30, live: true, peace: true, zone: 'mid', tip: '새끼를 잘 낳아요. 수컷은 꼬리가 화려해요.',
    looks: [L('guppy-0', '블루 턱시도', 'm'), L('guppy-1', '레드 모자이크', 'm'), L('guppy-2', '옐로우 글래스', 'm'), L('guppy-3', '퍼플 드래곤', 'm'), L('topaz-1', '알비노 블루 토파즈', 'm'), L('banana-0', '몽키바나나', 'f'), L('banana-1', '몽키바나나', 'f'), L('topaz-0', '알비노 블루 토파즈', 'f')] },
  platy: { name: '플래티', temp: [20, 26], load: 1.2, grow: 35, live: true, peace: true, zone: 'mid', tip: '튼튼하고 순해요. 구피처럼 새끼를 낳아요.', looks: [L('platy-0', '레드'), L('platy-1', '화이트 턱시도'), L('platy-2', '칼리코')] },
  molly: { name: '몰리', temp: [24, 28], load: 1.4, grow: 40, live: true, peace: true, zone: 'mid', tip: '이끼도 잘 먹는 순둥이. 새끼를 낳아요.', looks: [L('molly-0', '블랙'), L('molly-1', '화이트'), L('molly-2', '달마시안')] },
  sword: { name: '소드테일', temp: [22, 28], load: 1.5, grow: 40, live: true, peace: true, zone: 'mid', tip: '수컷 꼬리 아래가 칼처럼 길어요. 새끼를 낳아요.', looks: [L('sword-0', '레드'), L('sword-1', '블랙')] },
  neon: { name: '네온테트라', temp: [22, 27], load: 0.6, grow: 40, school: 6, peace: true, zone: 'mid', tip: '여섯 마리 넘게 무리 지어 있어야 편해해요.', looks: [L('neon-0', '네온테트라'), L('neon-1', '네온테트라')] },
  tetra: { name: '테트라', temp: [22, 27], load: 0.7, grow: 40, school: 6, peace: true, zone: 'mid', tip: '무리 지어 다니는 작은 고기. 여섯 마리 넘게 같이 두면 좋아요.', looks: [L('tetra-0', '실버'), L('tetra-1', '핑크'), L('tetra-2', '골드')] },
  ram: { name: '라미레지', temp: [26, 30], load: 1.2, grow: 50, peace: true, zone: 'mid', territory: true, tip: '영역 동물이에요. 따뜻하고 깨끗한 물을 좋아하고, 한 쌍만 넓은 어항에서 키워요.', looks: [L('ram-0', '골드'), L('ram-1', '일렉트릭 블루')] },
  cory: { name: '코리도라스', temp: [22, 27], load: 1.2, grow: 45, school: 3, peace: true, zone: 'bottom', tip: '바닥 청소부. 세 마리 넘게 같이 있으면 좋아해요.', looks: [L('cory-0', '페퍼드'), L('cory-1', '판다'), L('cory-2', '알비노')] },
  ancistrus: { name: '안시', temp: [22, 28], load: 1.6, grow: 60, peace: true, zone: 'glass', tip: '유리와 유목에 붙어 이끼를 갉아 먹어요. 유목을 좋아해요.', looks: [L('ancistrus-0', '롱핀 옐로우'), L('ancistrus-1', '스타라이트'), L('ancistrus-2', '알비노')] },
  oto: { name: '오토싱', temp: [22, 27], load: 0.6, grow: 45, peace: true, zone: 'glass', tip: '유리와 잎의 이끼를 먹어요.', looks: [L('oto-0', '오토싱'), L('oto-1', '오토싱')] },
  shrimp: { name: '새우', temp: [20, 27], load: 0.2, grow: 30, peace: true, zone: 'bottom', nosex: true, tip: '작은 청소부. 수질에 예민해요.', looks: [L('shrimp-0', '체리'), L('shrimp-1', '크리스탈 레드'), L('shrimp-2', '블루 벨벳'), L('shrimp-3', '옐로우'), L('shrimp-4', '블랙')] },
  snail: { name: '달팽이', temp: [18, 28], load: 0.2, grow: 30, peace: true, zone: 'bottom', nosex: true, tip: '남은 먹이와 이끼를 치워 줘요. 느긋해요.', looks: [L('snail-0', '골드 미스터리'), L('snail-1', '램즈혼'), L('snail-2', '제브라 네리나이트'), L('snail-3', '핑크 램즈혼')] },
  betta: { name: '베타', temp: [24, 30], load: 1.5, grow: 50, peace: false, territory: true, zone: 'top', colors: ['#d9304f', '#3d5bd9', '#f2f2f2', '#7a2bd9'], tip: '수컷끼리는 싸워요. 지느러미 화려한 구피 수컷을 쫓기도 해요.',
    looks: [L('betta-0', '레드 크라운테일'), L('betta-1', '로열 블루'), L('betta-2', '플래티넘 화이트'), L('betta-3', '블랙 레드'), L('betta-4', '레드 마블'), L('betta-5', '라벤더'), L('betta-6', '골드'), L('betta-7', '블랙 터콰이즈'), L('betta-8', '핑크'), L('betta-9', '갤럭시')] },
  goldfish: { name: '금붕어', temp: [16, 24], load: 3, grow: 60, eggs: true, peace: true, zone: 'mid', colors: ['#ff8c1a', '#ff5a1f', '#f2f2f2'], fry: ['gold-fry-0', 'gold-fry-1', 'gold-fry-2', 'gold-fry-3'], tip: '찬물을 좋아하고 물을 빨리 더럽혀요. 열대어와는 온도가 안 맞아요. 암수가 건강하면 알을 낳아요.',
    looks: [L('gold-wakin-0', '와킨 홍백'), L('gold-wakin-1', '와킨 황금'), L('gold-ryukin-0', '류킨 칼리코'), L('gold-ryukin-1', '류킨 홍백'), L('gold-ranchu-0', '난주 주황'), L('gold-ranchu-1', '난주 홍백'), L('gold-oranda-0', '오란다 홍백'), L('gold-oranda-1', '오란다 흑등'), L('gold-demekin-0', '데메킨 주황'), L('gold-demekin-1', '데메킨 블랙'), L('gold-tancho-0', '단정'), L('gold-tancho-1', '단정 크림'), L('gold-shogun-0', '쇼군 홍백'), L('gold-shogun-1', '쇼군 블랙'), L('gold-ribbon-0', '리본테일 홍백'), L('gold-ribbon-1', '리본테일 화이트'), L('gold-fancy-0', '칼리코 팬시'), L('gold-fancy-1', '블루 팬시'), L('gold-fancy-2', '초콜릿 팬시'), L('gold-fancy-3', '골드 팬시')] }
};
// 꾸미기: 수초·장식물 (그림 키 → 이름, 층)
export const DECOR = {
  'back-0': ['긴 잎 수초', 'back'], 'back-1': ['풀숲', 'back'], 'back-2': ['줄기 수초 무리', 'back'], 'back-3': ['깃털 수초', 'back'], 'back-4': ['큰 깃털 수초', 'back'],
  'midp-0': ['넓은 잎 수초', 'mid'], 'midp-1': ['줄기 수초', 'mid'], 'midp-2': ['붉은 수초', 'mid'],
  'decor-0': ['이끼 바위', 'mid'], 'decor-1': ['작은 돌', 'mid'], 'decor-2': ['유목', 'mid'], 'decor-3': ['이끼 동굴', 'mid'], 'decor-4': ['통나무 은신처', 'mid'], 'decor-5': ['토관', 'mid'], 'decor-6': ['돌 아치', 'mid'],
  'front-0': ['전경 카펫', 'front'], 'front-1': ['새싹 수초', 'front'], 'front-2': ['작은 줄기 수초', 'front'],
  'fx-0': ['기포기', 'mid']
};
const STARTER_DECOR = [['back-0', 12], ['back-3', 84], ['back-2', 58], ['decor-2', 34], ['decor-0', 72], ['midp-1', 48], ['front-0', 22], ['fx-0', 92]];
const PERSONAS = ['먹보', '겁쟁이', '호기심쟁이', '느긋함', '대장', '수줍음', '장난꾸러기', '예민함', '사교적', '혼자가 좋아'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const H = 3600 * 1000;

function blank() {
  return { name: '우리 어항', liters: 60, temp: 25, water: 95, lastTick: now(), fish: [], decor: STARTER_DECOR.map(([k, x]) => ({ id: newId(), k, x, flip: false })), log: [{ t: now(), text: '새 어항을 꾸몄어요. 물잡이 완료!' }], visits: [] };
}
export function getTank(chatId) {
  const r = db.prepare('SELECT data FROM aquarium WHERE chat_id = ?').get(chatId);
  return r ? JSON.parse(r.data) : null;
}
function save(chatId, t) {
  t.log = t.log.slice(-120); t.visits = (t.visits || []).slice(-30);
  db.prepare('INSERT INTO aquarium(chat_id, data, updated_at) VALUES(?,?,?) ON CONFLICT(chat_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at').run(chatId, JSON.stringify(t), now());
  return t;
}
const log = (t, text, at = now()) => t.log.push({ t: at, text });
export const alive = (t) => t.fish.filter((f) => !f.gone);
const label = (f) => f.name || `이름 없는 ${SPECIES[f.species]?.name || '물고기'}`;

function pickLook(sp, sex, prefer = []) {
  if (!sp.looks) return undefined;
  const pool = sp.looks.filter((l) => !l.sex || sex === '?' || l.sex === sex);
  const ok = prefer.filter((k) => pool.some((l) => l.k === k));
  if (ok.length && Math.random() < 0.75) return pick(ok);
  return pick(pool.length ? pool : sp.looks).k;
}
function newFish(species, o = {}) {
  const sp = SPECIES[species];
  const sex = o.sex || (sp.nosex || species === 'oto' ? '?' : Math.random() < 0.5 ? 'm' : 'f');
  const look = o.look && sp.looks?.some((l) => l.k === o.look && (!l.sex || sex === '?' || l.sex === sex)) ? o.look : pickLook(sp, sex, o.prefer);
  return { id: newId(), name: o.name || '', species, sex, look, color: o.color || (sp.colors ? pick(sp.colors) : ''), personality: o.personality || pick(PERSONAS),
    born: o.born || now(), size: o.size ?? 82, hunger: 20, health: 100, stress: 0, parents: o.parents || [], notes: '', gone: false };
}
export const lookName = (f) => { const n = SPECIES[f.species]?.looks?.find((l) => l.k === f.look)?.n || ''; return n === SPECIES[f.species]?.name ? '' : n; };
// 예전 어항: 모습·꾸밈이 없으면 채워 준다
function upgrade(t) {
  for (const x of t.fish) {
    if (!SPECIES[x.species]) x.species = 'guppy';
    if (!x.look && SPECIES[x.species].looks) x.look = pickLook(SPECIES[x.species], x.sex);
  }
  if (!Array.isArray(t.decor)) t.decor = STARTER_DECOR.map(([k, x]) => ({ id: newId(), k, x, flip: false }));
  return t;
}

// 합사 검사: 새로 들일 종류와 지금 어항
export function compat(t, species) {
  const sp = SPECIES[species]; if (!sp) return ['모르는 물고기예요.'];
  const f = alive(t); const warn = [];
  const has = (k) => f.some((x) => x.species === k);
  if (t.temp < sp.temp[0] || t.temp > sp.temp[1]) warn.push(`${sp.name}는 ${sp.temp[0]}~${sp.temp[1]}℃를 좋아해요. 지금 ${t.temp}℃예요.`);
  if (species === 'goldfish' && f.some((x) => x.species !== 'goldfish')) warn.push('금붕어는 찬물 고기라 열대어와 온도가 안 맞아요.');
  if (species !== 'goldfish' && has('goldfish')) warn.push('어항에 금붕어가 있어요. 온도가 안 맞고, 작은 고기는 먹힐 수 있어요.');
  if (species === 'betta' && has('betta')) warn.push('베타끼리, 특히 수컷끼리는 싸워요.');
  if (species === 'ram' && has('ram')) warn.push('라미레지는 영역 동물이라 좁은 어항에서 서로 싸워요. 한 쌍만 넓은 어항에서 키우는 게 좋아요.');
  if ((species === 'ram' && has('betta')) || (species === 'betta' && has('ram'))) warn.push('베타와 라미레지는 둘 다 영역 동물이라 같이 두면 싸워요.');
  if (species === 'betta' && has('guppy')) warn.push('베타가 꼬리 화려한 구피 수컷을 쫓을 수 있어요.');
  if (species === 'guppy' && has('betta')) warn.push('어항의 베타가 구피 수컷 꼬리를 쫓을 수 있어요.');
  if (species === 'shrimp' && (has('betta') || has('goldfish'))) warn.push('새우는 베타·금붕어에게 간식이 될 수 있어요.');
  const load = f.reduce((a, x) => a + SPECIES[x.species].load * (0.3 + x.size / 140), 0) + sp.load;
  if (load > t.liters / 4) warn.push(`어항이 꽉 차요 (${t.liters}L). 수질이 빨리 나빠질 거예요.`);
  return warn;
}
const bioload = (t) => alive(t).reduce((a, x) => a + SPECIES[x.species].load * (0.3 + x.size / 140), 0);

// 시간 흐르기: 마지막으로 본 뒤 지난 시간만큼 (최대 14일)
export function tick(t) {
  const end = now();
  let hours = Math.min(14 * 24, (end - (t.lastTick || end)) / H);
  if (hours < 0.05) return t;
  const step = Math.min(1, hours);
  let at = t.lastTick;
  while (hours > 0) {
    const h = Math.min(step, hours); hours -= h; at += h * H;
    const f = alive(t);
    t.water = clamp(t.water - h * (0.35 + bioload(t) / t.liters * 2.2), 0, 100);
    for (const x of f) {
      const sp = SPECIES[x.species];
      x.hunger = clamp(x.hunger + h * (100 / 40), 0, 100);
      const cold = t.temp < sp.temp[0] - 1 || t.temp > sp.temp[1] + 1;
      let stress = 0;
      if (x.species === 'betta' && x.sex === 'm' && f.some((y) => y !== x && y.species === 'betta' && y.sex === 'm')) stress += 3;
      if (x.species === 'guppy' && x.sex === 'm' && f.some((y) => y.species === 'betta')) stress += 2;
      if (sp.school && f.filter((y) => y.species === x.species).length < sp.school) stress += 1;
      if (cold) stress += 2;
      x.stress = clamp(x.stress + h * (stress - 1.5), 0, 100);
      const bad = x.hunger > 75 || t.water < 35 || x.stress > 60;
      x.health = clamp(x.health + h * (bad ? -1.2 : 0.8), 5, 100);
      if (x.hunger < 65 && t.water > 45 && x.size < 100) x.size = clamp(x.size + h * (100 / (sp.grow * 24)) * (x.size < 30 ? 1.6 : 1), 0, 100);
    }
    // 번식: 난태생 암컷(다 자람) + 같은 종 수컷, 건강할 때 하루에 약 8%
    if (alive(t).length < 60) for (const mom of alive(t).filter((x) => (SPECIES[x.species].live || SPECIES[x.species].eggs) && x.sex === 'f' && x.size >= 75 && x.health > 70)) {
      const dad = alive(t).find((x) => x.species === mom.species && x.sex === 'm' && x.size >= 70);
      const egg = !!SPECIES[mom.species].eggs;
      if (!dad || Math.random() > (egg ? 0.04 : 0.08) * (h / 24)) continue;
      const n = egg ? 3 + Math.floor(Math.random() * 6) : 2 + Math.floor(Math.random() * 5);
      for (let i = 0; i < n && alive(t).length < 60; i++) t.fish.push(newFish(mom.species, { size: 8, born: at, parents: [mom.id, dad.id], prefer: [mom.look, dad.look], color: Math.random() < 0.5 ? mom.color : dad.color }));
      log(t, egg ? `🥚 ${label(mom)}가 알을 낳았고, 새끼 ${n}마리가 깨어났어요! (아빠: ${label(dad)})` : `🍼 ${label(mom)}가 새끼 ${n}마리를 낳았어요! (아빠: ${label(dad)})`, at);
    }
  }
  for (const x of alive(t)) if (x.health < 30 && !x.sick) { x.sick = true; log(t, `🤒 ${label(x)}가 기운이 없어요. 먹이와 물을 살펴 주세요.`); } else if (x.health >= 60 && x.sick) { x.sick = false; log(t, `🌱 ${label(x)}가 다시 기운을 차렸어요.`); }
  for (const x of alive(t)) if (x.size >= 75 && !x.grown && x.parents.length) { x.grown = true; log(t, `🐟 ${label(x)}가 다 자랐어요.`); }
  t.lastTick = end;
  return t;
}

export function loadTank(chatId) {
  const t = getTank(chatId);
  return t ? save(chatId, tick(upgrade(t))) : null;
}
export function createTank(chatId, o = {}) {
  const t = blank();
  t.name = String(o.name || '').trim().slice(0, 40) || t.name;
  t.liters = clamp(Number(o.liters) || 60, 10, 600);
  // 시작 물고기: 구피 암수 한 쌍 + 코리 세 마리
  if (o.starter !== false) {
    t.fish.push(newFish('guppy', { sex: 'm' }), newFish('guppy', { sex: 'f' }), newFish('cory'), newFish('cory'), newFish('cory'));
    log(t, '🐟 구피 한 쌍과 코리도라스 세 마리를 들였어요.');
  }
  return save(chatId, t);
}

export function act(chatId, a, b = {}) {
  const t = loadTank(chatId); if (!t) throw new Error('어항이 없어요.');
  const f = alive(t);
  const one = () => t.fish.find((x) => x.id === b.fish && !x.gone) || (() => { throw new Error('그 물고기가 없어요.'); })();
  let msg = '';
  if (a === 'feed') {
    const full = f.filter((x) => x.hunger < 15).length;
    for (const x of f) x.hunger = clamp(x.hunger - 60, 0, 100);
    t.water = clamp(t.water - (full > f.length / 2 ? 6 : 2), 0, 100);
    msg = full > f.length / 2 ? '🍤 먹이를 줬는데 다들 배불러서 남았어요. 물이 조금 탁해졌어요.' : '🍤 먹이를 줬어요. 우르르 몰려들어요!';
    log(t, msg);
  } else if (a === 'water') { t.water = clamp(t.water + 35, 0, 100); msg = '💧 물을 30% 갈았어요.'; log(t, msg); for (const x of f) x.stress = clamp(x.stress - 10, 0, 100); }
  else if (a === 'clean') { t.water = clamp(t.water + 12, 0, 100); msg = '🧽 유리와 바닥을 청소했어요.'; log(t, msg); }
  else if (a === 'temp') { t.temp = clamp(Math.round(Number(b.temp) || 25), 16, 32); msg = `🌡️ 온도를 ${t.temp}℃로 맞췄어요.`; log(t, msg); }
  else if (a === 'add') {
    if (!SPECIES[b.species]) throw new Error('모르는 물고기예요.');
    if (f.length >= 60) throw new Error('어항이 가득 찼어요.');
    const warn = compat(t, b.species);
    const n = clamp(Math.round(Number(b.count) || 1), 1, 10);
    const added = [];
    for (let i = 0; i < n; i++) { const x = newFish(b.species, { sex: b.sex && n === 1 ? b.sex : undefined, look: b.look, name: n === 1 ? String(b.name || '').slice(0, 20) : '' }); t.fish.push(x); added.push(x); }
    msg = `🐟 ${SPECIES[b.species].name} ${n}마리를 들였어요.${warn.length ? ` ⚠️ ${warn.join(' ')}` : ''}`;
    log(t, `🤝 합사: ${msg.replace('🐟 ', '')}`);
  } else if (a === 'rename') { const x = one(); const old = label(x); x.name = String(b.name || '').trim().slice(0, 20); msg = `✏️ ${old} → ${label(x)}`; log(t, `✏️ ${old}에게 「${label(x)}」라는 이름을 지어 줬어요.`); }
  else if (a === 'note') { const x = one(); x.notes = String(b.notes || '').slice(0, 400); msg = '메모했어요.'; }
  else if (a === 'rehome') { const x = one(); x.gone = true; x.goneAt = now(); msg = `👋 ${label(x)}를 좋은 곳으로 분양 보냈어요.`; log(t, msg); }
  else if (a === 'decor') {
    const items = (Array.isArray(b.items) ? b.items : []).filter((d) => DECOR[d?.k]).slice(0, 30);
    t.decor = items.map((d) => ({ id: typeof d.id === 'string' && d.id.length < 40 ? d.id : newId(), k: d.k, x: clamp(Math.round((Number(d.x) || 50) * 10) / 10, 0, 100), flip: !!d.flip }));
    msg = '🌿 어항을 새로 꾸몄어요.'; log(t, `🌿 어항을 꾸몄어요. (${[...new Set(t.decor.map((d) => DECOR[d.k][0]))].slice(0, 6).join(', ') || '텅 빈 바닥'})`);
  }
  else if (a === 'tank') { if (b.name) t.name = String(b.name).slice(0, 40); if (b.liters) t.liters = clamp(Number(b.liters), 10, 600); msg = '어항 정보를 바꿨어요.'; }
  else throw new Error('모르는 일이에요.');
  save(chatId, t);
  return { tank: t, msg };
}

export function summary(t) {
  const f = alive(t);
  const by = {};
  for (const x of f) { const k = SPECIES[x.species].name; by[k] = by[k] || { n: 0, fry: 0 }; by[k].n++; if (x.size < 40) by[k].fry++; }
  const wq = t.water >= 75 ? '맑음' : t.water >= 50 ? '보통' : t.water >= 30 ? '탁함' : '나쁨';
  return { line: Object.entries(by).map(([k, v]) => `${k} ${v.n}${v.fry ? `(새끼 ${v.fry})` : ''}`).join(', ') || '빈 어항', wq };
}

// 캐릭터가 어항에 들른다
export async function visit({ conn, chatId, ctx, charName }) {
  const t = loadTank(chatId); if (!t) throw new Error('어항이 없어요.');
  const f = alive(t);
  const s = summary(t);
  const recent = t.log.slice(-8).map((l) => `- ${new Date(l.t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric' })} ${l.text}`).join('\n');
  const unnamed = f.filter((x) => !x.name).slice(0, 6);
  const sys = `너는 ${charName}다. ${ctx.userName}와 같이 키우는 어항 「${t.name}」 앞에 잠깐 들렀다. ${charName}의 말투와 성격 그대로 어항을 들여다보며 한마디 한다 (2~4문장, 행동은 *별표* 안에 짧게).
- 최근에 바뀐 것(새끼, 아픈 고기, 수질, 새 친구)을 알아챈다. 돌봄이 필요하면 ${charName}답게 챙긴다.
- ${ctx.userName}의 말·행동을 대신 쓰지 않는다.
- 이름 없는 물고기가 있으면 ${charName}가 지어 주고 싶은 이름을 names에 제안할 수 있다 (없으면 빈 객체).
JSON 하나만: {"text":"","names":{"물고기id":"이름"}}`;
  const user = `# ${charName}\n${(ctx.cast.find((c) => c.name === charName) || ctx.cast[0])?.brief?.slice(0, 1500) || ''}\n\n# 어항\n${t.liters}L · ${t.temp}℃ · 수질 ${s.wq}(${Math.round(t.water)}) · ${s.line}${t.decor?.length ? `\n꾸밈: ${[...new Set(t.decor.map((d) => DECOR[d.k]?.[0]).filter(Boolean))].join(', ')}` : ''}\n물고기:\n${f.map((x) => `- [${x.id}] ${label(x)} (${SPECIES[x.species].name}${lookName(x) ? ` ${lookName(x)}` : ''}, ${x.sex === 'm' ? '수컷' : x.sex === 'f' ? '암컷' : '?'}, ${x.personality}, 크기 ${Math.round(x.size)}%, 배고픔 ${Math.round(x.hunger)}, 건강 ${Math.round(x.health)})`).join('\n')}\n\n# 최근 일\n${recent}\n\n# 둘의 지난 이야기\n${(ctx.memories || '').slice(0, 1200)}${unnamed.length ? `\n\n이름 없는 물고기: ${unnamed.map((x) => x.id).join(', ')}` : ''}`;
  let j = null;
  for (let i = 0; i < 2 && !j; i++) {
    const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId, kind: 'aqua' },
      body: { model: conn.model, temperature: 0.9, max_tokens: 2000, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
        messages: [{ role: 'system', content: sys }, { role: 'user', content: user }] } });
    j = pickJson(r.text) || (r.text && !r.text.trim().startsWith('{') ? { text: r.text } : null);
  }
  if (!j?.text) throw new Error('들르지 못했어요. 다시 해 주세요.');
  const names = {};
  for (const [id, n] of Object.entries(j.names || {})) if (unnamed.some((x) => x.id === id) && String(n).trim()) names[id] = String(n).trim().slice(0, 20);
  t.visits = [...(t.visits || []), { t: now(), text: String(j.text).slice(0, 800) }];
  log(t, `👀 ${charName}가 어항에 들렀어요.`);
  save(chatId, t);
  return { text: String(j.text).slice(0, 800), names, tank: t };
}

// 본 이야기 꼬리: 어항 한 줄 + 최근 큰일
export function aquaTail(chatId) {
  const c = db.prepare('SELECT aqua_story FROM chats WHERE id = ?').get(chatId);
  if (!c?.aqua_story) return '';
  const t = getTank(chatId); if (!t) return '';
  const s = summary(t);
  const big = t.log.filter((l) => /🍼|🥚|🤒|다 자랐|합사|분양/.test(l.text) && now() - l.t < 3 * 24 * H).slice(-2).map((l) => l.text.replace(/^[^\s]+\s/, '')).join(' / ');
  return `[수족관 — 둘이 같이 키우는 어항 「${t.name}」: ${s.line}, 수질 ${s.wq}${big ? `. 최근: ${big}` : ''}. 자연스러울 때만 떠올린다]`;
}
