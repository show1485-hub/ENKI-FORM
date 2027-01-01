// 보기 설정: 테마·글씨색·글자 크기·간격. 브라우저(localStorage)에 기기별로 저장한다.
export const PRESETS = {
  sumsum: { label: '숨숨집', chrome: { panel: '#FFF9F1', ui: '#4A3A30', muted: '#85705F', line: '#EBDCC8', field: '#F5EAD9', accent: '#B4572F', onAccent: '#FFFFFF' }, colors: { bg: '#FCF6EE', cN: '#4A3A30', cD: '#3A2C23', cS: '#7F6A5B', uN: '#9A4F31', uD: '#B4572F', uS: '#A07E69' } },
  night:  { label: '밤 숨숨집', chrome: { panel: '#3A2F29', ui: '#F3E7DA', muted: '#C2AB9A', line: '#4E4038', field: '#44372F', accent: '#F2A27A', onAccent: '#2B221D' }, colors: { bg: '#2F2621', cN: '#F3E7DA', cD: '#FFF6EC', cS: '#C9B4A3', uN: '#F6C3A2', uD: '#F2A27A', uS: '#CDAE99' } },
  light:  { label: '밝게',   chrome: { panel: '#FFFFFF', ui: '#26232B', muted: '#6F6A75', line: '#E8E3DE', field: '#F4F1EE', accent: '#5B47B8', onAccent: '#FFFFFF' }, colors: { bg: '#FCFBF9', cN: '#26232B', cD: '#26232B', cS: '#5E5866', uN: '#4E3FA0', uD: '#5B47B8', uS: '#7A70A8' } },
  paper:  { label: '종이',   chrome: { panel: '#FAF4E8', ui: '#3A3024', muted: '#75664F', line: '#E1D5BF', field: '#EFE5D2', accent: '#8A5A2B', onAccent: '#FFFFFF' }, colors: { bg: '#F4ECDD', cN: '#3A3024', cD: '#2E2519', cS: '#6A5A45', uN: '#7A4A1E', uD: '#8A5A2B', uS: '#8E7556' } },
  mint:   { label: '민트',   chrome: { panel: '#F3F8F4', ui: '#1F3328', muted: '#56685C', line: '#CFE0D4', field: '#DCEAE0', accent: '#2C7A5F', onAccent: '#FFFFFF' }, colors: { bg: '#E6F0E8', cN: '#1F3328', cD: '#17291F', cS: '#4E6356', uN: '#22684F', uD: '#2C7A5F', uS: '#5E7F70' } },
  forest: { label: '숲',     chrome: { panel: '#243F33', ui: '#E6EFE9', muted: '#A9BFB2', line: '#355446', field: '#2C4A3D', accent: '#7FD6AE', onAccent: '#14261D' }, colors: { bg: '#1E352B', cN: '#E6EFE9', cD: '#FFFFFF', cS: '#A9BFB2', uN: '#BFE9D3', uD: '#7FD6AE', uS: '#9CBFAE' } },
  dark:   { label: '어둡게', chrome: { panel: '#26232B', ui: '#ECE8EF', muted: '#A39CAA', line: '#3A3640', field: '#2F2B35', accent: '#B9A8FF', onAccent: '#1C1A20' }, colors: { bg: '#1C1A20', cN: '#ECE8EF', cD: '#FFFFFF', cS: '#B3ACBA', uN: '#D6CCFF', uD: '#B9A8FF', uS: '#A79FC0' } },
  black:  { label: '검정',   chrome: { panel: '#1A1A1A', ui: '#F2F2F2', muted: '#A0A0A0', line: '#333333', field: '#262626', accent: '#FFD60A', onAccent: '#1A1A1A' }, colors: { bg: '#000000', cN: '#FFF7A8', cD: '#FFD60A', cS: '#D2D2D2', uN: '#FFF7A8', uD: '#8EC5FF', uS: '#C8C8C8' } }
};

export const VIEW_DEFAULT = {
  preset: 'sumsum', colors: { ...PRESETS.sumsum.colors }, chrome: { ...PRESETS.sumsum.chrome },
  fs: 16, lh: 1.7, gap: 4, ls: 0, wrap: 'keep', align: 'left', pad: 26, autoScroll: true, autoHide: true
};

const KEY = 'sumsum.view';
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

export function loadView(chatId) {
  const base = { ...VIEW_DEFAULT, ...(read(KEY) || {}) };
  const own = chatId ? read(`${KEY}.${chatId}`) : null;
  const v = { ...base, ...(own || {}) };
  v.colors = { ...VIEW_DEFAULT.colors, ...(base.colors || {}), ...(own?.colors || {}) };
  v.chrome = { ...VIEW_DEFAULT.chrome, ...(base.chrome || {}), ...(own?.chrome || {}) };
  return v;
}

export function saveView(v, chatId) {
  try {
    if (chatId) localStorage.setItem(`${KEY}.${chatId}`, JSON.stringify(v));
    else {
      localStorage.setItem(KEY, JSON.stringify(v));
      // 모든 채팅에 저장하면 채팅별로 따로 정한 값은 지운다.
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(`${KEY}.`)) localStorage.removeItem(k);
      }
    }
  } catch { /* 저장할 수 없는 브라우저면 그냥 화면에만 적용 */ }
}

// 화면 모드: 시스템 따라가기(auto) · 밝게(light) · 어둡게(dark). 숨숨집 기본 색(밝음)과 밤 숨숨집(어두움)이 짝이다.
// 다른 프리셋을 고른 사람은 그 색을 그대로 둔다.
const MODE_KEY = 'sumsum.mode';
export function getMode() { try { return localStorage.getItem(MODE_KEY) || 'auto'; } catch { return 'auto'; } }
export function setMode(m) { try { localStorage.setItem(MODE_KEY, m); } catch { /* 무시 */ } if (lastView) applyView(lastView); }
const sysDark = () => !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
export const isDark = () => { const m = getMode(); return m === 'dark' || (m === 'auto' && sysDark()); };
let lastView = null;
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (lastView && getMode() === 'auto') applyView(lastView); });
function resolve(v) {
  if (v.preset !== 'sumsum' && v.preset !== 'night') return v;
  const want = isDark() ? 'night' : 'sumsum';
  if (v.preset === want) return v;
  // 짝 프리셋으로 바꾸되, 손으로 바꾼 색이 있으면 그 칸은 남긴다
  const from = PRESETS[v.preset], to = PRESETS[want];
  const swap = (cur, a, b) => Object.fromEntries(Object.keys(b).map((k) => [k, cur[k] && a[k] && cur[k].toLowerCase() !== a[k].toLowerCase() ? cur[k] : b[k]]));
  return { ...v, preset: want, colors: swap(v.colors, from.colors, to.colors), chrome: swap(v.chrome, from.chrome, to.chrome) };
}

export function applyView(v0) {
  lastView = v0;
  const v = resolve(v0);
  document.documentElement.toggleAttribute('data-dark', ['night', 'forest', 'dark', 'black'].includes(v.preset));
  const r = document.documentElement.style;
  const c = v.chrome;
  r.setProperty('--bg', v.colors.bg);
  r.setProperty('--panel', c.panel); r.setProperty('--ui', c.ui); r.setProperty('--muted', c.muted);
  r.setProperty('--line', c.line); r.setProperty('--field', c.field); r.setProperty('--accent', c.accent); r.setProperty('--on-accent', c.onAccent);
  for (const k of ['cN', 'cD', 'cS', 'uN', 'uD', 'uS']) r.setProperty(`--${k}`, v.colors[k]);
  r.setProperty('--fs', `${v.fs}px`); r.setProperty('--lh', String(v.lh)); r.setProperty('--gap', `${v.gap}px`);
  r.setProperty('--ls', `${(v.ls / 100).toFixed(2)}em`); r.setProperty('--wrap', v.wrap === 'all' ? 'break-all' : 'keep-all');
  r.setProperty('--align', v.align); r.setProperty('--pad', `${v.pad}px`);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', v.colors.bg);
}
