// SUMSUM HOUSE(숨숨집) 화면. 빌드 과정 없이 브라우저에서 그대로 돈다.
import { renderInto, renderStory, proseLength, textLines, linesHash, withTranslation } from './story.js';
import { createRunner, previewInto } from './jsx/runner.js';
import { VIEW_DEFAULT, PRESETS, loadView, saveView, applyView, getMode, setMode } from './view.js';
import { openSalon } from './salon.js';
import { ART, hashPick, randPick } from './art.js';

const $app = document.getElementById('app');
let pageCleanup = null; // 화면을 떠날 때 정리할 것 (JSX 러너 등)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICON = {
  keep: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M137 290V266Q137 250 153 250H178M296 250H315Q332 250 332 267V290M332 398V422Q332 439 315 439H296M178 439H152Q137 439 137 423V398" transform="translate(-13.044 -24.791) scale(0.10680)" stroke-width="14.05"/><g transform="translate(-3.142 -4.850) scale(0.02476)" stroke-width="60.6"><path d="M416 628C366 590 364 506 424 474C476 448 530 470 548 520C590 508 634 508 676 520C694 470 748 448 800 474C860 506 858 590 808 628C852 664 874 710 874 765C874 880 770 943 614 943C450 943 349 875 349 770C349 712 372 666 416 628Z"/><g fill="currentColor" stroke="none"><circle cx="513" cy="739" r="31"/><circle cx="722" cy="739" r="31"/><circle cx="616" cy="779" r="19"/></g></g></svg>',
  back: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  next: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 18l6-6-6-6"/></svg>',
  prev: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>',
  redo: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
  edit: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  copy: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  bmark: '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"/></svg>',
  bmarkOn: '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"/></svg>',
  trash: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  send: '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  stop: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>',
  close: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  plus: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  grid: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7.6 7.2L7 3.2l3.4 2.4M16.4 7.2L17 3.2l-3.4 2.4"/><path d="M4.5 20v-7.5a7.5 7.5 0 0 1 15 0V20Z"/><path d="M10 20v-3a2 2 0 0 1 4 0v3"/></svg>',
  book: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C10.3 5.2 7.8 4.6 4 4.8v13.4c3.8-.2 6.3.4 8 1.7 1.7-1.3 4.2-1.9 8-1.7V4.8c-3.8-.2-6.3.4-8 1.7z"/><path d="M12 6.5v13.4"/></svg>',
  star: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><g transform="rotate(-35 12 12)"><path d="M8 9.6h8a2.3 2.3 0 1 1 2.6 2.4 2.3 2.3 0 1 1-2.6 2.4H8A2.3 2.3 0 1 1 5.4 12 2.3 2.3 0 1 1 8 9.6z"/></g></svg>',
  paw: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12.5c-2.8 0-5 2.6-5 4.6 0 1.6 1.2 2.4 2.6 2.4 1 0 1.6-.5 2.4-.5s1.4.5 2.4.5c1.4 0 2.6-.8 2.6-2.4 0-2-2.2-4.6-5-4.6z"/><circle cx="5.5" cy="10" r="1.8"/><circle cx="9.3" cy="6" r="1.8"/><circle cx="14.7" cy="6" r="1.8"/><circle cx="18.5" cy="10" r="1.8"/></svg>',
  globe: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/></svg>',
  code: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7.5"/><path d="M5 8.5c4-1 8 .5 11.5 4M4.2 12.5c4.5-1.5 9 .5 11 5M9 3.8c-1 4 .5 9.5 5.5 14"/><path d="M17 16.5c1.5 1.5 3 2 4 1.5"/></svg>',
  menu: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>',
  place: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 12h7v8M10 4v5M14 12h7M14 12v-3"/><circle cx="17" cy="16.5" r="1.3"/></svg>',
  search: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
  download: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14"/></svg>',
  branch: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="8" r="2"/><path d="M6 7v10M18 10c0 4-6 3-11.5 7.5"/></svg>',
  bell: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>',
  globe2: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h9M8.5 4v2M6 6c.6 3 2.6 5.4 5 6.6M11 6c-.6 3-2.8 5.6-6 7"/><path d="m12.5 20 3.5-8 3.5 8M13.8 17h4.4"/></svg>',
  camera: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.5" r="3.3"/></svg>',
  art: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 3.5 3 3-2.5L20 17"/></svg>',
  phone: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></svg>',
  tower: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="9" height="3" rx="1.2"/><rect x="10" y="10" width="10" height="3" rx="1.2"/><path d="M8.5 6v15M15 13v8M4 21h16"/><path d="M8.5 9h-.01M8.5 12h-.01M8.5 15h-.01"/></svg>',
  ham: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6.5 8.5 5 4.5l4 2M17.5 8.5 19 4.5l-4 2"/><path d="M4 15c0-4.4 3.6-8 8-8s8 3.6 8 8c0 2.8-3.6 4.5-8 4.5S4 17.8 4 15z"/><circle cx="9.3" cy="13" r=".9" fill="currentColor" stroke="none"/><circle cx="14.7" cy="13" r=".9" fill="currentColor" stroke="none"/></svg>',
  talk: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M17 9h3a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-1v3l-4-3h-3"/></svg>',
  receipt: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
  gear: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/></svg>'
};

// ---------- 서버 호출 ----------
async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: opts.body && !(opts.body instanceof Blob) && !(opts.body instanceof ArrayBuffer) ? { 'Content-Type': 'application/json', ...(opts.headers || {}) } : opts.headers,
    body: opts.body && typeof opts.body === 'object' && !(opts.body instanceof Blob) && !(opts.body instanceof ArrayBuffer) ? JSON.stringify(opts.body) : opts.body
  });
  if (res.status === 401 && path !== '/api/login') { showLogin(); throw new Error('로그인이 필요해요.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `오류 ${res.status}`);
  return data;
}

// 앱 설치용 서비스 워커 (https 주소에서만 켜진다)
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => {});

// SSE를 POST로 받는다.
async function stream(path, body, { onEvent, signal }) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), signal });
  if (res.status === 401) { showLogin(); throw new Error('로그인이 필요해요.'); }
  if (!res.ok || !res.body) { const d = await res.json().catch(() => ({})); throw new Error(d.error || `오류 ${res.status}`); }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      const ev = /^event: (.*)$/m.exec(block)?.[1];
      const data = /^data: (.*)$/m.exec(block)?.[1];
      if (ev && data) onEvent(ev, JSON.parse(data));
    }
  }
}

function toast(msg) {
  document.querySelectorAll('.toast').forEach((x) => x.remove()); // 앞 알림은 치우고 새것만
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

const avatarStyle = (c) => (c.has_avatar ? `style="background-image:url('/api/characters/${esc(c.id)}/avatar')"` : '');
// 그림이 없는 캐릭터는 자기만의 픽셀 스티커를 보여 준다
// 카드 틀 귀: 틀(644×982) 위에 덮는 부품. 위치는 틀 크기에 대한 %
const EAR_SETS = {
  '': { label: '기본 고양이' },
  black: { label: '검은 고양이', l: 'ear-black-l', r: 'ear-black-r', kind: 'cat' },
  calico: { label: '삼색이', l: 'ear-calico-l', r: 'ear-calico-r', kind: 'cat' },
  white: { label: '하얀 고양이', l: 'ear-white-l', r: 'ear-white-r', kind: 'cat' },
  fluffy: { label: '복슬 고양이', l: 'ear-cat-l', r: 'ear-cat-r', kind: 'cat' },
  dog: { label: '갈색 강아지', l: 'ear-dog-l', r: 'ear-dog-r', kind: 'dog' },
  cream: { label: '크림 강아지', l: 'ear-cream-l', r: 'ear-cream-r', kind: 'dog' },
  bunny: { label: '토끼 머리띠', band: 'band-bunny' },
  bear: { label: '곰 머리띠', band: 'band-bear' }
};
function frameEars(key) {
  const e = EAR_SETS[key]; if (!e || !key) return '';
  if (e.band) return `<img class="cf-band ${key}" src="/art/frame-${e.band}.webp" alt="">`;
  return `<img class="cf-ear l ${e.kind}" src="/art/frame-${e.l}.webp" alt=""><img class="cf-ear r ${e.kind}" src="/art/frame-${e.r}.webp" alt="">`;
}
// 카드 틀: 고양이 귀는 머리띠 뒤에서 자라난 것처럼 (귀를 지운 띠 그림을 귀 위에 덮는다)
function frameArt(key) {
  const e = EAR_SETS[key];
  if (e?.kind === 'cat') return `${frameEars(key)}<img class="cframe-img" src="/art/frame-cat-band.webp" alt="">`;
  return `<img class="cframe-img" src="/art/frame-cat.webp" alt="">${frameEars(key)}`;
}
const initial = (c) => (c.has_avatar ? '' : `<img class="thumb-px" src="${hashPick(ART.stickers, c.id || c.name)}" alt="">`);

// 🌗 화면 모드: 시스템 따라가기 · 밝게 · 어둡게 (기기마다 저장)
const modeSeg = () => `<div class="mode-seg" role="group" aria-label="화면 모드">${[['auto', '🌗 시스템'], ['light', '☀️ 밝게'], ['dark', '🌙 어둡게']].map(([k, l]) => `<button type="button" data-mode="${k}" aria-pressed="${getMode() === k}">${l}</button>`).join('')}</div>`;
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]'); if (!b) return;
  setMode(b.dataset.mode);
  document.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.mode === b.dataset.mode)));
});

// ---------- 공통 틀 ----------
// 새 버전 알림 (앱 켤 때 한 번 확인, 설정 메뉴에 점)
let UPD = null; let updChecked = false;
function markUpd() { for (const a of document.querySelectorAll('a[href="#/settings"]')) a.classList.toggle('upd-dot', !!UPD?.available); }
function checkUpdateOnce() { if (updChecked) return; updChecked = true; api('/api/update').then((u) => { UPD = u; markUpd(); }).catch(() => {}); }

function shell(active, inner) {
  const link = (href, key, icon, label) => `<a href="${href}" ${active === key ? 'aria-current="page"' : ''}>${icon}${label}</a>`;
  return `<div class="shell">
    <aside class="side"><a class="brand" href="#/"><img src="/icon-192.png" alt="" width="36" height="36"><span>SUMSUM HOUSE<small>숨숨집</small></span></a><nav aria-label="메인 메뉴">
      ${link('#/', 'chars', ICON.grid, '캐릭터')}${link('#/chats', 'chats', ICON.book, '대화')}${link('#/lore', 'lore', ICON.globe, '로어북')}${link('#/components', 'components', ICON.code, '컴포넌트')}${link('#/tower', 'tower', ICON.tower, '캣타워')}${link('#/settings', 'settings', ICON.gear, '설정')}
    </nav><img class="side-peek" src="${hashPick(ART.scenes, active)}" alt=""></aside>
    <div class="content">${inner}</div>
    <nav class="tabbar" aria-label="메인 메뉴">
      ${link('#/', 'chars', ICON.grid, '캐릭터')}${link('#/chats', 'chats', ICON.book, '대화')}${link('#/lore', 'lore', ICON.globe, '로어북')}${link('#/components', 'components', ICON.code, '컴포넌트')}${link('#/tower', 'tower', ICON.tower, '캣타워')}${link('#/settings', 'settings', ICON.gear, '설정')}
    </nav></div>`;
}


// ---------- 모델·영수증 도우미 ----------
const shortModel = (id) => String(id || '').split('/').pop() || '모델';
function modelLabel(id, settings) {
  const c = (settings?.connections || []).find((x) => x.id === id || x.model === id);
  if (c) return c.name;
  const m = (settings?.models || []).find((x) => x.id === id);
  return (m && m.label) || shortModel(id);
}
const n0 = (v) => Number(v || 0).toLocaleString();
let FXRATE = 0; // 마지막으로 받은 실시간 환율
function money(usd, settings) {
  if (usd == null) return '—';
  const krw = usd * (FXRATE || Number(settings?.krw_rate) || 1400);
  return `$${usd < 0.01 ? usd.toFixed(5) : usd.toFixed(4)} <small>≈ ₩${krw < 10 ? krw.toFixed(1) : Math.round(krw).toLocaleString()}</small>`;
}
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const when = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const usd = (v) => (v == null ? '—' : `$${v === 0 ? '0' : v < 0.0001 ? v.toFixed(6) : v < 0.01 ? v.toFixed(5) : v.toFixed(4)}`);
const won = (v, rate) => { const k = v * rate; return `₩${k < 10 ? k.toFixed(1) : Math.round(k).toLocaleString()}`; };

// 종량제 영수증 한 장
function receiptPaper(r, settings) {
  const p = r.price || {};
  const rate = r.fx?.rate || FXRATE || Number(settings?.krw_rate) || 1400;
  const reasoning = Number(r.reasoning_tokens) || 0;
  const fresh = Math.max(0, r.prompt_tokens - r.cached_tokens);
  const part = (v) => (p.priced ? ` <span class="rq-usd">(${usd(v)})</span>` : '');
  const row = (chip, cls, label, n, v) => `<div class="rq-row"><span class="rq-chip ${cls}">${chip}</span><b>${label}</b><span class="rq-v"><b>${n0(n)}</b> 토큰${part(v)}</span></div>`;
  return `<div class="rq">
    <div class="rq-head"><b>🧾 종량제 영수증</b><small>USAGE RECEIPT</small></div>
    <div class="rq-meta"><span>${esc(r.kind_label || '대화')} · ${esc(when(r.created_at))}</span><span>${r.ms ? `${(r.ms / 1000).toFixed(1)}초` : ''}</span></div>
    ${r.character_name ? `<div class="rq-meta"><span>${esc(r.character_name)}</span><span>${esc(r.chat_title || '')}</span></div>` : ''}
    <div class="rq-dash"></div>
    <div class="rq-pill"><span class="rq-k">✦ 모델</span><span class="rq-model"><b>${esc(modelLabel(r.model, settings))}</b>${p.flexed ? '<span class="rq-flex">⚡FLEX</span>' : ''}</span></div>
    ${r.chars ? `<div class="rq-row"><span class="rq-k">📄 총 글자수</span><span class="rq-v"><b>${n0(r.chars.total)}</b>자</span></div>
      <div class="rq-row"><span class="rq-k">⌨ 순 글자수</span><span class="rq-v"><b>${n0(r.chars.pure)}</b>자<small>코드·HTML 제외</small></span></div><div class="rq-dash"></div>` : '<div class="rq-dash"></div>'}
    ${row('→', 'in', '입력', fresh, p.parts?.input)}
    ${r.cached_tokens ? row('↺', 'ca', '캐시', r.cached_tokens, p.parts?.cache) : ''}
    ${row('←', 'out', '출력', Math.max(0, r.completion_tokens - reasoning), p.parts?.output)}
    ${reasoning ? row('🧠', 're', '추론', reasoning, p.parts?.reasoning) : ''}
    <div class="rq-bar" aria-label="캐시 적중 ${pct(r.cached_tokens, r.prompt_tokens)}%"><i style="width:${pct(r.cached_tokens, r.prompt_tokens)}%"></i></div>
    <div class="rq-row small"><span class="rq-k">캐시 적중</span><span class="rq-v"><b>${pct(r.cached_tokens, r.prompt_tokens)}%</b></span></div>
    ${p.discount_pct ? `<div class="rq-disc"><span>🏷️ ${p.promo ? '할인' : 'flex 할인'} (−${p.discount_pct}%)</span><span>( − ${usd(p.discount_usd)})</span></div>` : ''}
    <div class="rq-rule"></div>
    <div class="rq-total"><span class="lab">🪙 총</span><span><b class="big">${usd(p.final)}</b><span class="krw">(${p.final == null ? '—' : won(p.final, rate)})</span></span></div>
    <div class="rq-fx">* USD 1 = ₩${rate.toLocaleString('ko-KR', { maximumFractionDigits: 2 })} ${r.fx?.auto === false ? '(직접 입력한 환율)' : `(실시간 환율${r.fx?.source ? ` · ${esc(r.fx.source)}` : ''}${r.fx?.date ? ` · ${esc(r.fx.date)}` : ''})`}</div>
    ${!p.priced ? '<div class="rq-note">이 모델은 오픈라우터 단가표에서 못 찾아서, 오픈라우터가 알려 준 청구액으로 보여 줘요.</div>' : r.cost != null && Math.abs(r.cost - p.final) > 0.000001 ? `<div class="rq-note">오픈라우터 실제 청구액: ${usd(r.cost)}</div>` : ''}
    <details class="rq-more"><summary><span>⌄ 오픈라우터 실시간 단가</span><span>⤢</span></summary>
      ${p.rates ? `<div class="rq-rates"><div><span>입력</span><span>$${p.rates.prompt.toFixed(3)} / 1M</span></div><div><span>캐시 읽기</span><span>$${p.rates.cache_read.toFixed(3)} / 1M</span></div><div><span>출력</span><span>$${p.rates.completion.toFixed(3)} / 1M</span></div><div class="muted"><span>단가 기준</span><span>${esc(p.rates.matched)}</span></div></div>` : '<p class="muted" style="margin:6px 0">단가를 찾지 못했어요.</p>'}
      <div class="rq-detect">감지된 티어: ${esc(r.tier || '표준(표기 없음)')}${p.flex_auto ? ' · flex 자동 감지됨' : ''}</div>
      <div class="rq-flexset"><span>Flex 할인율</span><input type="number" min="0" max="100" step="any" value="${esc(p.flex_pct ?? 50)}" data-flexpct aria-label="Flex 할인율"><span>%</span><button type="button" data-flexsave>저장</button></div>
      ${p.flex_auto ? '' : `<label class="rq-mflex"><input type="checkbox" data-flexmodel="${esc(r.model || '')}" ${p.flexed ? 'checked' : ''}> 이 모델을 flex로 계산 (${esc(r.model || '')})</label>`}
    </details>
    ${r.notes?.length ? `<div class="rq-notes"><b><img class="paw-i" src="/art/st-paw-pink.webp" alt="">캐시 메모</b>${r.notes.map((t) => `<p>${esc(t)}</p>`).join('')}</div>` : ''}
    <div class="rq-foot"><div class="rq-barcode"></div><img src="${hashPick(ART.pairs, r.id || 'r')}" alt=""></div>
  </div>`;
}
function openReceipt(r, settings, refetch) {
  if (r?.fx?.rate) FXRATE = r.fx.rate;
  const bg = document.createElement('div');
  bg.className = 'sheet-bg center';
  const paint = (rr) => {
    bg.innerHTML = `<div class="receipt-sheet" role="dialog" aria-modal="true" aria-label="영수증">
      <button class="icon-btn close" aria-label="닫기">${ICON.close}</button>${rr ? receiptPaper(rr, settings) : '<div class="rq"><p class="muted" style="text-align:center">이 답변은 영수증이 없어요.<br>영수증 기능을 넣기 전에 만든 답변이거나, 사용량을 받지 못했어요.</p></div>'}</div>`;
  };
  paint(r);
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  bg.addEventListener('click', async (e) => {
    if (e.target === bg || e.target.closest('.close')) { close(); return; }
    if (e.target.closest('[data-flexsave]')) {
      const v = Number(bg.querySelector('[data-flexpct]').value);
      settings.flex_pct = Math.max(0, Math.min(100, v || 0));
      await api('/api/settings', { method: 'PUT', body: { flex_pct: settings.flex_pct } });
      if (refetch) { r = await refetch(); paint(r); bg.querySelector('.rq-more').open = true; } toast('flex 할인율을 저장했어요.');
    }
  });
  bg.addEventListener('change', async (e) => {
    const cb = e.target.closest('[data-flexmodel]'); if (!cb) return;
    const fm = { ...(settings.flex_models || {}) };
    if (cb.checked) fm[cb.dataset.flexmodel] = true; else delete fm[cb.dataset.flexmodel];
    settings.flex_models = fm;
    await api('/api/settings', { method: 'PUT', body: { flex_models: fm } });
    if (refetch) { r = await refetch(); paint(r); bg.querySelector('.rq-more').open = true; }
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(bg);
  bg.querySelector('.close').focus();
}

// 대화 화면의 모델 고르기
function openModelPicker({ settings, current, onPick, personas, personaId, onPersona }) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  const conns = settings.connections || [];
  const def = conns.find((c) => c.id === settings.default_connection) || conns[0];
  // 폴더 탭: 지금 쓰는 연결의 폴더 → 지난번에 본 폴더 → 전체
  const folders = [...new Set(conns.map((c) => c.folder || ''))];
  let tab = '*';
  const curF = conns.find((c) => c.id === current);
  let last = null; try { last = localStorage.getItem('sumsum.connFolder'); } catch { /* */ }
  if (curF && folders.length > 1) tab = curF.folder || '';
  else if (last != null && (last === '*' || folders.includes(last))) tab = last;
  bg.innerHTML = `<div class="model-sheet" role="dialog" aria-modal="true" aria-label="이 대화의 모델">
    <img src="/art/st-heads.webp" alt="" style="width:120px;align-self:center">
    <div class="vhead"><b>이 대화의 연결</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
    <button class="model-opt" data-pick="" aria-pressed="${!current}"><b>기본 연결 따르기</b><span>${esc(def ? `${def.name} · ${def.model}` : '')}</span></button>
    ${folders.length > 1 ? `<div class="cf-tabs" role="tablist" aria-label="연결 폴더">${['*', ...folders].map((f) => `<button type="button" role="tab" data-ctab="${esc(f)}" aria-selected="${f === tab}">${f === '*' ? '전체' : f === '' ? '폴더 없음' : esc(f)}</button>`).join('')}</div>` : ''}
    ${conns.map((c) => `<button class="model-opt" data-pick="${esc(c.id)}" data-f="${esc(c.folder || '')}" aria-pressed="${current === c.id}" ${tab !== '*' && (c.folder || '') !== tab ? 'hidden' : ''}><b>${esc(c.name)}${c.folder && tab === '*' ? ` <small class="muted">${esc(c.folder)}</small>` : ''}</b><span>${esc(c.model)}</span></button>`).join('')}
    <p class="note">연결을 바꾸면 캐시가 처음부터 다시 쌓여요. 연결은 「설정 → 연결」에서 만들어요.</p>
    ${personas?.list?.length ? `<div class="vhead" style="margin-top:6px"><b>이 대화의 페르소나</b></div>
      <button class="model-opt" data-persona="" aria-pressed="${!personaId}"><b>기본 페르소나 따르기</b><span>${esc(personas.list.find((p) => p.id === personas.default)?.name || '')}</span></button>
      ${personas.list.map((p) => `<button class="model-opt" data-persona="${esc(p.id)}" aria-pressed="${personaId === p.id}"><b>${esc(p.name)}</b><span>${esc((p.description || '').slice(0, 60))}</span></button>`).join('')}
      <p class="note">페르소나를 바꾸면 앞쪽 고정 블록이 달라져서 캐시가 한 번 처음부터 쌓여요.</p>` : ''}
  </div>`;
  const close = () => bg.remove();
  bg.addEventListener('click', (e) => {
    if (e.target === bg || e.target.closest('.close')) return close();
    const tb = e.target.closest('[data-ctab]');
    if (tb) {
      tab = tb.dataset.ctab; try { localStorage.setItem('sumsum.connFolder', tab); } catch { /* */ }
      for (const x of bg.querySelectorAll('[data-ctab]')) x.setAttribute('aria-selected', String(x.dataset.ctab === tab));
      for (const x of bg.querySelectorAll('[data-f]')) {
        x.hidden = tab !== '*' && x.dataset.f !== tab;
        const sm = x.querySelector('b small'); if (sm) sm.hidden = tab !== '*';
      }
      return;
    }
    const b = e.target.closest('[data-pick]'); if (b) { close(); onPick(b.dataset.pick); }
    const pb = e.target.closest('[data-persona]'); if (pb && onPersona) { close(); onPersona(pb.dataset.persona); }
  });
  document.body.appendChild(bg);
}

// 대화방 안의 소메뉴 (기억·펫·커뮤니티·영수증)
const ROOM_TABS = [['chat', '대화', 'book'], ['phone', '폰', 'phone'], ['memory', '기억', 'star'], ['place', '장소', 'place'], ['pet', '펫', 'paw'], ['community', '커뮤니티', 'talk'], ['receipts', '영수증', 'receipt']];
const roomHref = (k, id) => (k === 'chat' ? `#/chat/${id}` : k === 'receipts' ? `#/receipts?chat=${id}` : `#/${k}/${id}`);
function roomTabs(chatId, active) {
  return `<nav class="room-tabs" aria-label="이 대화방 메뉴">${ROOM_TABS.map(([k, l, ic]) => `<a href="${roomHref(k, esc(chatId))}" ${k === active ? 'aria-current="page"' : ''}>${ICON[ic]}${l}</a>`).join('')}</nav>`;
}
// 프롬프트에 쓰인 모드 변수 찾기 ({{#if .이름 == 값}}) — 서버의 scanVars 와 같은 규칙
function scanPromptVars(st) {
  const out = {};
  const unq = (v) => String(v ?? '').trim().replace(/^(["'])(.*)\1$/, '$2').trim();
  const texts = [st.system_prompt, st.nsfw_prompt, st.jailbreak_prompt, st.style?.extra, st.style?.sample, ...(st.custom_blocks || []).map((b) => b.content)];
  for (const t of texts) for (const m of String(t || '').matchAll(/\{\{\s*#if\s+!?\s*\.?([^\s=!}]+)\s*(?:(?:==|!=)\s*([^}]*?))?\s*\}\}/g)) { (out[m[1]] ||= []); const v = unq(m[2]); if (v && !out[m[1]].includes(v)) out[m[1]].push(v); }
  return out;
}
const varLabel = (k) => k.replace(/^cfg_/, '').replace(/_/g, ' ');

// 대화방별 문체 모드 (모드 변수 덮어쓰기)
async function openPromptVars(chatId) {
  const d = await api(`/api/prompt-vars?chat=${encodeURIComponent(chatId)}`);
  let chat = { ...d.chat };
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  const draw = () => {
    const keys = Object.keys(d.vars);
    bg.innerHTML = `<div class="model-sheet gm-sheet" role="dialog" aria-modal="true" aria-label="문체 모드"><div class="vhead"><b>문체 모드</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
    <div class="gm-sheet-body">${keys.length ? keys.map((k) => `<div class="mk-field"><span class="lbl">${esc(varLabel(k))} <small class="mono muted">${esc(k)}</small></span>
      <div class="tone-chips"><button class="chip" data-pvk="${esc(k)}" data-pvv="" aria-pressed="${chat[k] == null}">기본 따르기${d.global[k] ? ` (${esc(d.global[k])})` : ' (꺼짐)'}</button>
      ${(d.vars[k].length ? d.vars[k] : ['켜기']).map((v) => `<button class="chip" data-pvk="${esc(k)}" data-pvv="${esc(v === '켜기' && !d.vars[k].length ? '1' : v)}" aria-pressed="${chat[k] === (v === '켜기' && !d.vars[k].length ? '1' : v)}">${esc(v)}</button>`).join('')}
      <button class="chip" data-pvk="${esc(k)}" data-pvv="__off" aria-pressed="${chat[k] === '__off'}">끄기</button></div></div>`).join('')
      : '<p class="muted" style="margin:0;font-size:14px">프롬프트에 모드 변수가 없어요. 「설정 → 프롬프트」의 블록에 <code>{{#if .cfg_이름 == 값}}…{{/if}}</code>를 쓰면 여기서 고를 수 있어요.</p>'}
      <p class="muted" style="font-size:12px;margin:0">이 대화방에만 적용돼요. 「기본 따르기」는 「설정 → 프롬프트 → 모드 변수」에서 고른 값을 써요. 모드를 바꾸면 다음 답변 한 번은 캐시가 새로 쌓여요.</p></div></div>`;
  };
  bg.addEventListener('click', async (e) => {
    if (e.target === bg || e.target.closest('.close')) { bg.remove(); return; }
    const b = e.target.closest('[data-pvk]'); if (!b) return;
    const k = b.dataset.pvk; const v = b.dataset.pvv;
    if (!v) delete chat[k]; else chat[k] = v;
    chat = (await api(`/api/chats/${chatId}/prompt-vars`, { method: 'PUT', body: { vars: chat } })).chat;
    draw();
  });
  draw(); document.body.appendChild(bg);
}

// ---------- 검색 · 내보내기 ----------
const hlText = (t, q) => { const e = esc(t); if (!q) return e; const k = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return e.replace(new RegExp(k, 'gi'), (x) => `<mark>${x}</mark>`); };
const hitRow = (h, q, showChat) => `<a class="hit" href="#/chat/${esc(h.chat_id)}?m=${esc(h.id)}" data-hit="${esc(h.id)}">
  <div class="hit-top">${showChat ? `<b>${esc(h.chat_name)}</b><span>${esc(h.chat_title)}</span>` : ''}<i class="${h.role === 'user' ? 'u' : 'c'}">${esc(h.who)}</i><small>${new Date(h.at).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' })}</small></div>
  <p>${hlText(h.snippet, q)}</p></a>`;

function openExport(chatId) {
  const FMT = [['txt', '텍스트 (.txt)', '어디서나 열려요'], ['md', '마크다운 (.md)', '노션·옵시디언에 붙여 넣기 좋아요'], ['html', '웹페이지 (.html)', '브라우저로 소설처럼 보기'], ['epub', '전자책 (.epub)', '리디·구글 북스·애플 북스에서 읽기'], ['json', 'JSON', '다른 프로그램으로 옮길 때']];
  let fmt = 'txt'; let thinking = false; let times = false;
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  const draw = () => {
    bg.innerHTML = `<div class="model-sheet gm-sheet" role="dialog" aria-modal="true" aria-label="대화 내보내기"><div class="vhead"><b>대화 내보내기</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
      <div class="gm-sheet-body"><div class="ex-fmts">${FMT.map(([k, l, d]) => `<button data-fmt="${k}" aria-pressed="${fmt === k}"><b>${l}</b><small>${d}</small></button>`).join('')}</div>
      ${fmt !== 'json' ? `<label class="tog"><input type="checkbox" id="exTh" ${thinking ? 'checked' : ''}> 생각 과정도 넣기</label><label class="tog"><input type="checkbox" id="exTm" ${times ? 'checked' : ''}> 보낸 시각 넣기</label>` : ''}
      <a class="btn primary" style="text-decoration:none;display:inline-flex;justify-content:center" href="/api/chats/${esc(chatId)}/export?format=${fmt}&thinking=${thinking ? 1 : 0}&times=${times ? 1 : 0}" download>${ICON.download} 받기</a>
      <p class="muted" style="font-size:12px;margin:0">지금 보이는 답변(넘겨 본 답 중 고른 것)으로 내보내요.</p></div></div>`;
  };
  bg.addEventListener('change', (e) => { if (e.target.id === 'exTh') thinking = e.target.checked; if (e.target.id === 'exTm') times = e.target.checked; draw(); });
  bg.addEventListener('click', (e) => {
    if (e.target === bg || e.target.closest('.close')) { bg.remove(); return; }
    const b = e.target.closest('[data-fmt]'); if (b) { fmt = b.dataset.fmt; draw(); return; }
    if (e.target.closest('a[download]')) setTimeout(() => bg.remove(), 300);
  });
  draw(); document.body.appendChild(bg);
}

// ---------- 장면 이미지 (NAI) ----------
// 장면 그리기 창: 캐릭터 외모 태그 + 「이렇게 그려 줘」 → NAI
async function openSceneMaker(chatId, { messageId, people, onDone }) {
  const arts = await Promise.all(people.map((p) => api(`/api/characters/${p.id}/art`).catch(() => ({ tags: '', negative: '' }))));
  const look = people.map((p, i) => ({ ...p, tags: arts[i].tags, negative: arts[i].negative, dirty: false }));
  let focus = ''; let busy = false; let err = '';
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  const draw = () => {
    bg.innerHTML = `<div class="model-sheet gm-sheet" role="dialog" aria-modal="true" aria-label="장면 그리기"><div class="vhead"><b>장면 그리기</b><button class="icon-btn close" aria-label="닫기" ${busy ? 'disabled' : ''}>${ICON.close}</button></div>
    <div class="gm-sheet-body">
      <label class="mk-field"><span class="lbl">이렇게 그려 줘 <small>(선택)</small></span><input class="field" id="scFocus" value="${esc(focus)}" placeholder="예: 둘이 눈 덮인 창밖을 보는 뒷모습, 따뜻한 조명"></label>
      <div class="lbl" style="font-weight:800;font-size:14px">캐릭터 외모 태그 <small class="muted">영어 태그로 · 한 번 넣으면 계속 써요</small></div>
      ${look.map((p, i) => `<div class="sc-look">${faceOf(p)}<div><b>${esc(p.name)}</b><textarea class="field" rows="2" data-look="${i}" placeholder="예: 1boy, dragon horns, long silver hair, red eyes, black coat">${esc(p.tags)}</textarea></div></div>`).join('')}
      ${err ? `<div class="err" role="alert">${esc(err)}</div>` : ''}
      <button class="btn primary" data-scgo ${busy ? 'disabled' : ''}>${busy ? '<span class="spin"></span> 그리는 중… (10~30초)' : `${ICON.art} 그리기`}</button>
      <p class="muted" style="font-size:12px;margin:0">이 메시지까지의 장면을 보조 모델이 태그로 바꾸고, NAI가 그려요. 그림은 그 메시지 아래에 붙어요.</p>
    </div></div>`;
  };
  bg.addEventListener('input', (e) => { if (e.target.id === 'scFocus') focus = e.target.value; if (e.target.dataset.look) { const p = look[Number(e.target.dataset.look)]; p.tags = e.target.value; p.dirty = true; } });
  bg.addEventListener('click', async (e) => {
    if (!busy && (e.target === bg || e.target.closest('.close'))) { bg.remove(); return; }
    if (!e.target.closest('[data-scgo]') || busy) return;
    busy = true; err = ''; draw();
    try {
      await Promise.all(look.filter((p) => p.dirty).map((p) => api(`/api/characters/${p.id}/art`, { method: 'PUT', body: { tags: p.tags, negative: p.negative } })));
      look.forEach((p) => { p.dirty = false; });
      const sc = await api(`/api/chats/${chatId}/scenes`, { method: 'POST', body: { message_id: messageId, focus } });
      bg.remove(); onDone?.(sc);
    } catch (e2) { err = e2.message; busy = false; draw(); }
  });
  draw(); document.body.appendChild(bg);
}

// 그림 크게 보기: 다시 그리기 · 태그 고쳐서 그리기 · 받기 · 지우기
async function openSceneView(chatId, sceneId, { onChange } = {}) {
  let list = await api(`/api/chats/${chatId}/scenes`);
  let cur = list.find((x) => x.id === sceneId) || list[list.length - 1];
  if (!cur) return;
  let editing = false; let busy = false; let err = '';
  const bg = document.createElement('div'); bg.className = 'sheet-bg sc-view';
  const draw = () => {
    const p = cur.prompt;
    const i = list.findIndex((x) => x.id === cur.id);
    bg.innerHTML = `<div class="sc-box" role="dialog" aria-modal="true" aria-label="장면 그림">
      <div class="sc-top"><span>${i + 1} / ${list.length}</span><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
      <div class="sc-img">${i > 0 ? `<button class="sc-nav l" data-nav="-1" aria-label="이전 그림">${ICON.prev}</button>` : ''}<img src="/api/scenes/${esc(cur.id)}/image" alt="${esc(p.caption || '장면 그림')}">${i < list.length - 1 ? `<button class="sc-nav r" data-nav="1" aria-label="다음 그림">${ICON.next}</button>` : ''}</div>
      ${p.caption ? `<p class="sc-cap">${esc(p.caption)}</p>` : ''}
      ${editing ? `<div class="sc-edit"><label class="mk-field"><span class="lbl">장면 태그</span><textarea class="field mono" rows="3" id="scScene">${esc(p.scene || '')}</textarea></label>
        ${(p.tagChars || []).map((c, k) => `<label class="mk-field"><span class="lbl">${esc(c.name)} 동작·표정</span><textarea class="field mono" rows="2" data-ctag="${k}">${esc(c.tags || '')}</textarea></label>`).join('')}</div>` : ''}
      ${err ? `<div class="err" role="alert">${esc(err)}</div>` : ''}
      <div class="sc-acts">
        <button class="btn primary" data-redo ${busy ? 'disabled' : ''}>${busy ? '<span class="spin"></span> 그리는 중…' : editing ? '고친 태그로 그리기' : '같은 장면 다시 그리기'}</button>
        <button class="btn" data-edit>${editing ? '고치기 닫기' : '태그 고치기'}</button>
        <a class="btn" href="/api/scenes/${esc(cur.id)}/image" download="sumsum-scene-${esc(cur.id.slice(0, 8))}.png">${ICON.download} 받기</a>
        <button class="btn" data-del>지우기</button></div>
      <details class="sc-info"><summary>그린 설정</summary><div class="mono">${esc(p.model)} · ${p.width}×${p.height} · 스텝 ${p.steps} · CFG ${p.scale} · seed ${p.seed}<br><b>프롬프트</b> ${esc(p.prompt)}${(p.chars || []).map((c) => `<br><b>${esc(c.name)}</b> ${esc(c.prompt)}`).join('')}</div></details>
    </div>`;
  };
  bg.addEventListener('click', async (e) => {
    if (e.target === bg || e.target.closest('.close')) { bg.remove(); return; }
    const b = e.target.closest('button'); if (!b || busy) return;
    if (b.dataset.nav) { const i = list.findIndex((x) => x.id === cur.id) + Number(b.dataset.nav); cur = list[i] || cur; editing = false; err = ''; draw(); return; }
    if ('edit' in b.dataset) { editing = !editing; draw(); return; }
    if ('del' in b.dataset) { if (!confirm('이 그림을 지울까요?')) return; await api(`/api/scenes/${cur.id}`, { method: 'DELETE' }); list = list.filter((x) => x.id !== cur.id); onChange?.(); if (!list.length) { bg.remove(); return; } cur = list[list.length - 1]; draw(); return; }
    if ('redo' in b.dataset) {
      const p = cur.prompt;
      const prompt = { scene: editing ? bg.querySelector('#scScene').value : p.scene, caption: p.caption, chars: (p.tagChars || []).map((c, k) => ({ ...c, tags: editing ? bg.querySelector(`[data-ctag="${k}"]`).value : c.tags })) };
      busy = true; err = ''; draw();
      try { const sc = await api(`/api/chats/${chatId}/scenes`, { method: 'POST', body: { message_id: cur.message_id, prompt } }); list.push(sc); cur = sc; editing = false; onChange?.(); }
      catch (e2) { err = e2.message; }
      busy = false; draw();
    }
  });
  draw(); document.body.appendChild(bg);
}

// 장면 앨범: 이 대화방의 그림 모아 보기
async function openAlbum(chatId, onChange) {
  const list = await api(`/api/chats/${chatId}/scenes`);
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="model-sheet gm-sheet" role="dialog" aria-modal="true" aria-label="장면 앨범"><div class="vhead"><b>장면 앨범</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
    <div class="gm-sheet-body">${list.length ? `<div class="album">${list.map((x) => `<button data-sid="${esc(x.id)}" aria-label="${esc(x.prompt.caption || '장면 그림')}"><img src="/api/scenes/${esc(x.id)}/image" loading="lazy" alt=""></button>`).join('')}</div>` : `<p class="muted" style="margin:0;font-size:14px">아직 그림이 없어요. 메시지를 눌러 나오는 ${ICON.art.replace('width="20" height="20"', 'width="14" height="14" style="vertical-align:-2px"')} 버튼으로 장면을 그려 보세요.</p>`}</div></div>`;
  bg.addEventListener('click', (e) => {
    if (e.target === bg || e.target.closest('.close')) { bg.remove(); return; }
    const b = e.target.closest('[data-sid]'); if (b) { bg.remove(); openSceneView(chatId, b.dataset.sid, { onChange }); }
  });
  document.body.appendChild(bg);
}

// ---------- 휴대폰 알림 ----------
const b64key = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); };
async function pushState() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !window.isSecureContext) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && await reg.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}
async function enablePush() {
  if (!window.isSecureContext) throw new Error('알림은 https 주소에서만 돼요. (tailscale serve 로 연 주소)');
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('이 브라우저는 알림을 못 받아요. 아이폰은 먼저 「홈 화면에 추가」로 설치한 앱에서 켜 주세요.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('알림이 허용되지 않았어요. 브라우저나 휴대폰 설정에서 숨숨집 알림을 허용해 주세요.');
  const reg = await navigator.serviceWorker.ready;
  const { key } = await api('/api/push/key');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64key(key) });
  return api('/api/push/subscribe', { method: 'POST', body: { sub: sub.toJSON() } });
}
async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && await reg.pushManager.getSubscription();
  if (sub) { await api('/api/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }); await sub.unsubscribe(); }
}

// 먼저 말 걸기 설정 (대화방마다)
async function openProactive(chatId, onSpoke) {
  const d = await api(`/api/chats/${chatId}/proactive`);
  let c = d.config; let dev = await pushState(); let busy = false;
  const IDLE = [[0.5, '30분'], [1, '1시간'], [2, '2시간'], [3, '3시간'], [6, '6시간'], [12, '12시간'], [24, '하루'], [48, '이틀'], [72, '사흘'], [168, '일주일']];
  const H = Array.from({ length: 24 }, (_, i) => [i, `${i < 12 ? '오전' : '오후'} ${i % 12 || 12}시`]);
  const opt = (list, v) => list.map(([k, l]) => `<option value="${k}" ${Number(v) === k ? 'selected' : ''}>${l}</option>`).join('');
  const DEV = { on: '🔔 이 기기에서 알림 받는 중', off: '🔕 이 기기는 아직 알림을 안 받아요', denied: '🚫 알림이 막혀 있어요 (휴대폰·브라우저 설정에서 허용)', unsupported: '⚠️ 여기서는 알림을 못 받아요 (https 주소, 아이폰은 설치한 앱에서)' };
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  const save = async () => { c = (await api(`/api/chats/${chatId}/proactive`, { method: 'PUT', body: c })).config; };
  const draw = () => {
    bg.innerHTML = `<div class="model-sheet gm-sheet" role="dialog" aria-modal="true" aria-label="먼저 말 걸기"><div class="vhead"><b>먼저 말 걸기</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
    <div class="gm-sheet-body">
      <div class="row"><div class="lab"><b>캐릭터가 먼저 말 걸기</b><small>한동안 답이 없으면 캐릭터가 먼저 메시지를 보내요</small></div><button type="button" class="switch" data-pro="on" aria-pressed="${c.on}" aria-label="먼저 말 걸기"></button></div>
      <label class="mk-field"><span class="lbl">얼마나 답이 없으면</span><select class="field" data-pf="idle_h">${opt(IDLE, c.idle_h)}</select></label>
      <div class="mk-field"><span class="lbl">조용한 시간 <small>이때는 말 걸지 않아요</small></span><div style="display:flex;gap:8px;align-items:center"><select class="field" data-pf="quiet_from">${opt(H, c.quiet_from)}</select><span>부터</span><select class="field" data-pf="quiet_to">${opt(H, c.quiet_to)}</select><span>까지</span></div></div>
      <label class="mk-field"><span class="lbl">답이 없을 때 몇 번까지</span><small>내가 답하면 다시 처음부터 세요</small><select class="field" data-pf="max_n">${opt([[1, '한 번만'], [2, '두 번'], [3, '세 번']], c.max_n)}</select></label>
      <label class="mk-field"><span class="lbl">어떻게 말 걸지 메모 <small>(선택)</small></span><textarea class="field" data-pf="hint" rows="2" placeholder="예: 카톡처럼 짧게. 투덜대면서 걱정하는 티 내기.">${esc(c.hint)}</textarea></label>
      <div class="row"><div class="lab"><b>휴대폰 알림 보내기</b><small>먼저 말 걸면 알림으로 알려 줘요</small></div><button type="button" class="switch" data-pro="notify" aria-pressed="${c.notify}" aria-label="휴대폰 알림"></button></div>
      <div class="note">${DEV[dev]}${d.devices ? ` · 알림 받는 기기 ${d.devices}대` : ''}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${dev === 'on' ? '<button class="btn" data-push="test">시험 알림</button><button class="btn" data-push="off">이 기기 알림 끄기</button>' : dev === 'off' ? '<button class="btn primary" data-push="on">이 기기에서 알림 받기</button>' : ''}</div>
      <button class="btn" data-pro-test ${busy ? 'disabled' : ''}>${busy ? '쓰는 중…' : '💌 지금 한 번 먼저 말 걸어 보기'}</button>
      <p class="muted" style="font-size:12px;margin:0">먼저 말 걸 때마다 답변 하나만큼 요금이 들어요 (영수증에 「먼저 말 걸기」로 남아요). 서버는 5분마다 살펴봐요.</p>
    </div></div>`;
  };
  bg.addEventListener('change', async (e) => { const k = e.target.dataset.pf; if (!k) return; c[k] = k === 'hint' ? e.target.value : Number(e.target.value); await save(); });
  bg.addEventListener('click', async (e) => {
    if (e.target === bg || e.target.closest('.close')) { bg.remove(); return; }
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pro) { c[b.dataset.pro] = !c[b.dataset.pro]; await save(); if (b.dataset.pro === 'on' && c.on && dev === 'off') toast('알림도 받으려면 「이 기기에서 알림 받기」를 눌러 주세요.'); draw(); return; }
    if (b.dataset.push === 'on') { try { const r = await enablePush(); d.devices = r.devices; dev = await pushState(); toast('이 기기에서 알림을 받아요.'); } catch (err) { toast(err.message); } draw(); return; }
    if (b.dataset.push === 'off') { await disablePush().catch(() => {}); dev = await pushState(); d.devices = Math.max(0, (d.devices || 1) - 1); draw(); return; }
    if (b.dataset.push === 'test') { const r = await api('/api/push/test', { method: 'POST' }); toast(r.sent ? '알림을 보냈어요.' : '보낼 기기가 없어요.'); return; }
    if ('proTest' in b.dataset) { busy = true; draw(); try { const r = await api(`/api/chats/${chatId}/proactive/test`, { method: 'POST' }); toast(`${r.name}가 먼저 말을 걸었어요.`); bg.remove(); onSpoke?.(); } catch (err) { toast(err.message); busy = false; draw(); } }
  });
  draw(); document.body.appendChild(bg);
}

// 갈림길 나무: 같은 뿌리에서 갈라진 대화방들
async function openBranches(chatId) {
  const tree = await api(`/api/chats/${chatId}/branches`);
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="model-sheet gm-sheet" role="dialog" aria-modal="true" aria-label="갈림길"><div class="vhead"><b>갈림길</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
    <div class="gm-sheet-body">${tree.length > 1 ? `<ul class="br-tree">${tree.map((b) => `<li><a href="#/chat/${esc(b.id)}" class="${b.id === chatId ? 'on' : ''}">
      <b>${esc(b.title)}${b.depth ? ' <span class="br-tag">분기</span>' : ''}</b>${b.id === chatId ? '<em>지금 여기</em>' : ''}
      <small>${b.at ? `${b.at.seq + 1}번째 메시지에서 갈라짐 · 「${esc(b.at.text)}…」` : '처음 이야기'} · 메시지 ${b.messages}개</small></a></li>`).join('')}</ul>`
      : '<p class="muted" style="margin:0;font-size:14px">아직 갈림길이 없어요.</p>'}
      <p class="muted" style="font-size:12px;margin:0">메시지를 눌러 나오는 ${ICON.branch.replace('width="20" height="20"', 'width="14" height="14" style="vertical-align:-2px"')} 버튼으로, 그 턴에서 이야기를 나눠 새 대화방을 만들 수 있어요. 원래 대화는 그대로 남아요.</p></div></div>`;
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('.close') || e.target.closest('a')) bg.remove(); });
  document.body.appendChild(bg);
}

// 채팅방 안에서 찾기: 찾은 줄을 누르면 그 대사로 이동
function openChatSearch(chatId, onPick) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="model-sheet gm-sheet" role="dialog" aria-modal="true" aria-label="이 대화에서 찾기"><div class="vhead"><b>이 대화에서 찾기</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
    <div class="gm-sheet-body"><label class="srch">${ICON.search}<span class="sr">찾을 말</span><input id="csQ" placeholder="찾을 말 (예: 금화, 약속)" autocomplete="off"></label><div class="hits" id="csHits"></div></div></div>`;
  let t = null; let q = '';
  const go = async () => {
    const box = bg.querySelector('#csHits');
    if (!q.trim()) { box.innerHTML = ''; return; }
    const hits = await api(`/api/search?chat=${encodeURIComponent(chatId)}&q=${encodeURIComponent(q)}`).catch(() => []);
    box.innerHTML = hits.length ? `<div class="muted" style="font-size:12px">${hits.length}${hits.length >= 100 ? '+' : ''}개 찾았어요</div>${hits.map((h) => hitRow(h, q, false)).join('')}` : '<div class="muted" style="font-size:13px">찾지 못했어요.</div>';
  };
  bg.addEventListener('input', (e) => { if (e.target.id === 'csQ') { q = e.target.value; clearTimeout(t); t = setTimeout(go, 250); } });
  bg.addEventListener('click', (e) => {
    if (e.target === bg || e.target.closest('.close')) { bg.remove(); return; }
    const a = e.target.closest('[data-hit]'); if (a) { e.preventDefault(); bg.remove(); onPick(a.dataset.hit); }
  });
  document.body.appendChild(bg); bg.querySelector('#csQ').focus();
}

// 그룹 멤버 얼굴 (사진 없으면 첫 글자)
const faceOf = (m, cls = 'gm-av') => `<span class="${cls}${m.has_avatar ? '' : ' px'}" style="background-image:url('${m.has_avatar ? `/api/characters/${esc(m.id)}/avatar` : hashPick(ART.breeds, m.id || m.name)}')"></span>`;

// 캐릭터 여럿 고르기 시트 (그룹 만들기·멤버 편집 공용). 고른 순서가 곧 순서.
async function openMemberSheet({ title, members = [], withTitle = false, onSave }) {
  const chars = await api('/api/characters');
  let list = members.map((m) => ({ id: m.id, name: m.name, muted: !!m.muted, has_avatar: m.has_avatar }));
  let name = ''; let greet = true;
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  const draw = () => {
    const picked = new Set(list.map((m) => m.id));
    bg.innerHTML = `<div class="model-sheet gm-sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="vhead"><b>${esc(title)}</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
      <div class="gm-sheet-body">
        ${withTitle ? `<label class="mk-field"><span class="lbl">대화방 이름 <small>(비우면 멤버 이름)</small></span><input class="field" id="gmTitle" value="${esc(name)}" placeholder="예: 설산 마을 모험대"></label>` : ''}
        <div class="lbl" style="font-weight:800;font-size:14px">멤버 <small class="muted">${list.length}명 · 위에서부터 순서</small></div>
        <ul class="gm-list">${list.map((m, i) => `<li>${faceOf(m)}<b>${esc(m.name)}</b>
          <button class="chip" data-mute="${i}" aria-pressed="${m.muted}" title="쉬는 캐릭터는 자동으로 말하지 않아요">${m.muted ? '💤 쉬는 중' : '말해요'}</button>
          <button class="icon-btn" data-up="${i}" aria-label="${esc(m.name)} 위로" ${i ? '' : 'disabled'}>▲</button>
          <button class="icon-btn" data-rm="${i}" aria-label="${esc(m.name)} 빼기">${ICON.close}</button></li>`).join('') || '<li class="muted">아래에서 캐릭터를 골라 주세요.</li>'}</ul>
        <div class="lbl" style="font-weight:800;font-size:14px">캐릭터 추가</div>
        <div class="gm-pick">${chars.filter((c) => !picked.has(c.id)).map((c) => `<button data-add="${esc(c.id)}">${faceOf(c)}<span>${esc(c.name)}</span></button>`).join('') || '<span class="muted">모두 들어 있어요.</span>'}</div>
        ${withTitle ? `<label class="tog"><input type="checkbox" id="gmGreet" ${greet ? 'checked' : ''}> 멤버마다 첫 인사로 시작</label>` : ''}
        <button class="btn primary" data-save ${list.length >= (withTitle ? 2 : 1) ? '' : 'disabled'}>${withTitle ? '그룹 대화 만들기' : '저장'}</button>
        ${withTitle ? '<p class="muted" style="font-size:12px;margin:0">두 명 이상 골라 주세요. 대화할 때는 내 메시지와 흐름을 보고 어울리는 캐릭터가 대답하고, 필요하면 다른 캐릭터가 이어서 말해요.</p>' : ''}
      </div></div>`;
  };
  bg.addEventListener('input', (e) => { if (e.target.id === 'gmTitle') name = e.target.value; if (e.target.id === 'gmGreet') greet = e.target.checked; });
  bg.addEventListener('click', async (e) => {
    if (e.target === bg || e.target.closest('.close')) { bg.remove(); return; }
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.add) { const c = chars.find((x) => x.id === d.add); list.push({ id: c.id, name: c.name, muted: false, has_avatar: c.has_avatar }); draw(); return; }
    if (d.rm) { list.splice(Number(d.rm), 1); draw(); return; }
    if (d.up) { const i = Number(d.up); [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw(); return; }
    if (d.mute) { const m = list[Number(d.mute)]; m.muted = !m.muted; draw(); return; }
    if ('save' in d) { b.disabled = true; try { await onSave({ members: list, title: name, greetings: greet }); bg.remove(); } catch (err) { toast(err.message); b.disabled = false; } }
  });
  draw();
  document.body.appendChild(bg);
}

function openRoomMenu(chatId, extra = []) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="model-sheet room-sheet" role="dialog" aria-modal="true" aria-label="이 대화방 메뉴">
    <div class="vhead"><b>이 대화방</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
    <div class="room-grid">${ROOM_TABS.filter(([k]) => k !== 'chat').map(([k, l, ic]) => `<a href="${roomHref(k, esc(chatId))}">${ICON[ic]}<span>${l}</span></a>`).join('')}
      ${extra.map((x) => `<button type="button" data-room="${x.key}">${x.icon}<span>${x.label}</span></button>`).join('')}</div></div>`;
  const close = () => bg.remove();
  bg.addEventListener('click', (e) => {
    if (e.target === bg || e.target.closest('.close') || e.target.closest('a')) { close(); return; }
    const b = e.target.closest('[data-room]'); if (b) { close(); extra.find((x) => x.key === b.dataset.room)?.run(); }
  });
  document.body.appendChild(bg);
}

// ---------- 화면 장식 (빈 화면 수채화, 제목 옆 스티커) ----------
const HEAD_ART = { chats: ART.houses, memory: ART.sleepy, lore: ART.dogs, components: ART.houses, settings: ART.cats, receipts: ART.dogs, tower: ART.cats };
function decorate() {
  for (const el of document.querySelectorAll('.empty:not([data-art])')) {
    el.dataset.art = '1';
    const tall = Math.random() < 0.3;
    el.insertAdjacentHTML('afterbegin', `<span class="polaroid${tall ? ' tall' : ''}" aria-hidden="true"><img src="${randPick(tall ? ART.tall : ART.wide)}" alt=""></span>`);
  }
  const head = document.querySelector('.page-head h1:not([data-art])');
  const key = document.querySelector('.side nav a[aria-current="page"]')?.getAttribute('href')?.replace('#/', '') || '';
  if (head && HEAD_ART[key]) { head.dataset.art = '1'; head.insertAdjacentHTML('afterbegin', `<img class="h1-px" src="${hashPick(HEAD_ART[key], location.hash)}" alt="">`); }
}
new MutationObserver(() => { decorate(); if (UPD?.available) markUpd(); }).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });


// ---------- 숨숨집 도우미 (어느 화면에서나) ----------
const HELPER_KEY = 'sumsum.helper';
const helper = { open: false, busy: false, msgs: [] };
try { helper.msgs = JSON.parse(localStorage.getItem(HELPER_KEY) || '[]'); } catch { helper.msgs = []; }
const helperSave = () => { try { localStorage.setItem(HELPER_KEY, JSON.stringify(helper.msgs.slice(-40))); } catch { /* 무시 */ } };
const ACTION_LABEL = { update_character: '캐릭터 고치기', add_lore_entry: '로어 항목 넣기', add_memory_note: '기억 노트 넣기', update_settings: '설정 바꾸기', navigate: '화면 이동' };
function helperContext() {
  const h = location.hash || '#/';
  const m = (re) => (h.match(re) || [])[1];
  return { route: h, characterId: m(/^#\/(?:char|make|components)\/([\w-]{8,})/), chatId: m(/^#\/(?:chat|memory|pet|community)\/([\w-]{8,})/) };
}
const md = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\n/g, '<br>');
function helperActionHtml(a, mi, ai) {
  const detail = a.type === 'update_character' ? Object.entries(a.fields || {}).map(([k, v]) => `<b>${esc(k)}</b>\n${esc(Array.isArray(v) ? v.join(', ') : String(v))}`).join('\n\n')
    : a.type === 'add_lore_entry' ? `<b>${esc(a.entry?.title || '')}</b> · 키워드: ${esc((a.entry?.keys || []).join(', '))}\n${esc(a.entry?.content || '')}`
    : a.type === 'add_memory_note' ? `<b>${esc(a.title || '')}</b>\n${esc(a.body || '')}`
    : a.type === 'update_settings' ? esc(JSON.stringify(a.patch || {}, null, 1)) : esc(a.hash || '');
  return `<div class="h-act${a.done ? ' done' : ''}"><div class="h-act-top"><span class="rc-kind">${ACTION_LABEL[a.type] || a.type}</span><b>${esc(a.summary || '')}</b></div>
    ${detail ? `<details><summary>내용 보기</summary><pre>${detail}</pre></details>` : ''}
    <button class="btn ${a.done ? '' : 'primary'}" data-happly="${mi}:${ai}" ${a.done ? 'disabled' : ''}>${a.done ? '적용했어요' : a.type === 'navigate' ? '가 보기' : '적용'}</button></div>`;
}
function helperDraw() {
  let root = document.getElementById('helper');
  if (!root) { root = document.createElement('div'); root.id = 'helper'; document.body.appendChild(root); }
  const h = location.hash || '#/';
  const hideFab = /^#\/(chat|tower\/hamdoku)\//.test(h) || !document.querySelector('.shell, .chat');
  if (!helper.open) {
    root.innerHTML = hideFab ? '' : `<button class="h-fab" id="hFab" aria-label="숨숨집 도우미 열기"><img src="${ART.HELPER}" alt=""><span>도우미</span></button>`;
    return;
  }
  root.innerHTML = `<div class="h-panel" role="dialog" aria-label="숨숨집 도우미">
    <div class="h-head"><img src="${ART.HELPER}" alt=""><div><b>숨숨이</b><span>숨숨집 도우미 · 고칠 땐 꼭 물어봐요</span></div>
      <button class="icon-btn" data-hclear aria-label="대화 지우기">${ICON.trash}</button><button class="icon-btn" data-hclose aria-label="도우미 닫기">${ICON.close}</button></div>
    <div class="h-msgs" id="hMsgs">${helper.msgs.length ? helper.msgs.map((m, mi) => `<div class="h-msg ${m.role}">${m.role === 'assistant' ? `<img src="${ART.HELPER}" alt="">` : ''}<div class="h-bubble"><div class="h-text">${md(m.content)}</div>${(m.actions || []).map((a, ai) => helperActionHtml(a, mi, ai)).join('')}</div></div>`).join('')
      : `<div class="h-hello"><img src="/art/st-cat-box.webp" alt=""><p>안녕하세요, 숨숨이에요! 캐릭터 설정 다듬기, 로어북 만들기, 설정 추천, 캐시가 안 맞는 이유 같은 걸 도와드려요.</p></div>`}
      ${helper.busy ? '<div class="h-msg assistant"><div class="h-bubble muted">생각하는 중… <img class="paw-i" src="/art/st-paw-pink.webp" alt=""></div></div>' : ''}</div>
    <div class="h-quick">${['캐시가 왜 덜 맞아?', '이 캐릭터 설정 다듬어 줘', '로어북 항목 만들어 줘', '소설용 추천 설정 알려 줘'].map((q) => `<button class="chip" data-hq="${esc(q)}">${q}</button>`).join('')}</div>
    <form class="h-input" id="hForm"><label style="flex:1"><span class="sr">도우미에게 할 말</span><textarea id="hText" rows="1" placeholder="숨숨이에게 물어보기…" ${helper.busy ? 'disabled' : ''}></textarea></label><button class="icon-btn send" type="submit" aria-label="보내기" ${helper.busy ? 'disabled' : ''}>${ICON.send}</button></form>
  </div>`;
  const box = document.getElementById('hMsgs'); box.scrollTop = box.scrollHeight;
}
async function helperSend(text) {
  text = String(text || '').trim(); if (!text || helper.busy) return;
  helper.msgs.push({ role: 'user', content: text }); helper.busy = true; helperSave(); helperDraw();
  try {
    const r = await api('/api/helper', { method: 'POST', body: { context: helperContext(), messages: helper.msgs.map((m) => ({ role: m.role, content: m.content + (m.actions?.length ? `\n(제안: ${m.actions.map((a) => `${a.summary || a.type}${a.done ? ' ✓적용됨' : ''}`).join(' / ')})` : '') })) } });
    helper.msgs.push({ role: 'assistant', content: r.reply, actions: r.actions || [] });
  } catch (err) { helper.msgs.push({ role: 'assistant', content: `앗, 대답을 못 받았어요. (${err.message})` }); }
  helper.busy = false; helperSave(); helperDraw();
  document.getElementById('hText')?.focus();
}
document.addEventListener('click', async (e) => {
  const t = e.target.closest('#hFab, [data-hclose], [data-hclear], [data-hq], [data-happly], .chat-peek');
  if (!t) return;
  if (t.id === 'hFab' || t.classList.contains('chat-peek')) { helper.open = true; helperDraw(); document.getElementById('hText')?.focus(); return; }
  if ('hclose' in t.dataset) { helper.open = false; helperDraw(); return; }
  if ('hclear' in t.dataset) { if (!confirm('도우미와의 대화를 지울까요?')) return; helper.msgs = []; helperSave(); helperDraw(); return; }
  if (t.dataset.hq) { helperSend(t.dataset.hq); return; }
  if (t.dataset.happly) {
    const [mi, ai] = t.dataset.happly.split(':').map(Number); const a = helper.msgs[mi]?.actions?.[ai]; if (!a) return;
    if (a.type !== 'navigate' && !confirm(`「${a.summary || ACTION_LABEL[a.type]}」을(를) 적용할까요?`)) return;
    try {
      const r = await api('/api/helper/apply', { method: 'POST', body: { action: a } });
      a.done = a.type !== 'navigate'; helperSave();
      if (r.message) toast(r.message);
      if (r.go && a.type === 'navigate') { location.hash = r.go; } else if (r.go && location.hash !== r.go) { route(); } else { route(); }
      helperDraw();
    } catch (err) { toast(err.message); }
  }
});
document.addEventListener('submit', (e) => { if (e.target.id !== 'hForm') return; e.preventDefault(); const t = document.getElementById('hText'); helperSend(t.value); });
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'hText' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); helperSend(e.target.value); }
  if (e.key === 'Escape' && helper.open) { helper.open = false; helperDraw(); }
});

// ---------- 로그인 ----------
function showLogin() {
  $app.innerHTML = `<div class="login"><form id="login">
    <img class="login-art" src="${randPick(ART.scenes)}" alt="">
    <h1>SUMSUM HOUSE<small>숨숨집에 오신 걸 환영해요</small></h1>
    <label><span class="sr">비밀번호</span><input class="field" type="password" name="password" autocomplete="current-password" placeholder="비밀번호" required></label>
    <button class="btn primary" type="submit">숨숨집 들어가기</button>
    <div class="err" id="loginErr" role="alert"></div>
  </form></div>`;
  document.getElementById('login').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/api/login', { method: 'POST', body: { password: e.target.password.value } }); route(); }
    catch (err) { document.getElementById('loginErr').textContent = err.message; }
  };
}

// ---------- 캐릭터 목록 ----------
async function viewList() {
  const chars = await api('/api/characters');
  const recent = chars.find((c) => c.last_chat_id);
  let filter = 'all';
  const draw = () => {
    const shown = filter === 'recent' ? chars.filter((c) => c.last_chat_id) : chars;
    $app.innerHTML = shell('chars', `<div class="page">
      <div class="page-head"><h1>캐릭터</h1>
        <a class="btn primary" href="#/make/new" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;margin-left:auto">${ICON.plus}캐릭터 만들기</a>
      </div>
      <div class="quick-row">
        <button class="quick" id="newWorld" type="button"><span>🌍</span>세계관 만들기</button>
        <label class="quick"><span>🃏</span>카드 가져오기<input id="importFile" type="file" accept=".png,.json,image/png,application/json" multiple class="sr"></label>
        <a class="quick" href="#/move"><span>🚚</span>이사센터</a>
      </div>
      <section class="welcome"><img class="welcome-wc" src="${randPick(ART.wide)}" alt=""><img class="welcome-px" src="${randPick([...ART.pairs, '/art/st-cat-box.webp'])}" alt=""><div><b>오늘은 누구랑 숨어 볼까요?</b><span>${chars.length ? `숨숨집에 ${chars.length}명이 기다리고 있어요` : '첫 식구를 데려와 주세요'}</span></div></section>
      ${recent ? `<section style="display:flex;flex-direction:column;gap:10px"><div class="muted" style="font-size:12px;letter-spacing:.06em">이어 읽기</div>
        <a class="continue" href="#/chat/${esc(recent.last_chat_id)}"><div class="thumb" ${avatarStyle(recent)}>${initial(recent)}</div>
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px"><div class="who">${esc(recent.name)}</div><div class="ch" id="recentTitle"></div><div class="line" id="recentLine"></div></div></a></section>` : ''}
      <div style="display:flex;gap:6px">
        <button class="chip" data-f="all" aria-pressed="${filter === 'all'}">전체</button>
        <button class="chip" data-f="recent" aria-pressed="${filter === 'recent'}">최근 대화</button>
      </div>
      ${shown.length ? `<div class="grid">${shown.map((c) => `<a class="card" href="#/char/${esc(c.id)}">
          <div class="cframe"><div class="thumb" ${avatarStyle(c)}>${initial(c)}</div>${frameArt(c.frame_ears)}</div><div class="name">${esc(c.name)}</div>
          ${c.tagline ? `<div class="tags" style="color:var(--ui)">${esc(c.tagline)}</div>` : ''}
          <div class="tags">${c.tags.length ? esc(c.tags.slice(0, 4).map((t) => '#' + t).join(' ')) : c.tagline ? '' : esc(c.intro)}</div></a>`).join('')}</div>`
        : `<div class="empty">아직 캐릭터가 없어요.<br>「캐릭터 만들기」로 새로 만들거나, 실리태번·루미버스에서 쓰던 PNG·JSON 카드를 「카드 가져오기」로 넣어 주세요.</div>`}
    </div>`);
    $app.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { filter = b.dataset.f; draw(); }));
    document.getElementById('newWorld').onclick = async () => { const t = prompt('세계 이름을 정해 주세요 (나중에 바꿀 수 있어요)', ''); if (t == null) return; const r = await api('/api/worlds', { method: 'POST', body: { title: t } }); location.hash = `#/world/${r.id}`; };
    document.getElementById('importFile').onchange = async (e) => {
      for (const f of e.target.files) {
        try { const r = await api('/api/characters/import', { method: 'POST', body: await f.arrayBuffer(), headers: { 'Content-Type': 'application/octet-stream' } }); toast(r.lorebook ? `${r.name}을(를) 가져왔어요. 카드 속 로어북 ${r.lorebook.count}개 항목도 연결했어요.` : `${r.name}을(를) 가져왔어요.`); }
        catch (err) { toast(`${f.name}: ${err.message}`); }
      }
      viewList();
    };
    if (recent) api(`/api/chats/${recent.last_chat_id}`).then((d) => {
      const t = document.getElementById('recentTitle'); const l = document.getElementById('recentLine');
      if (t) t.textContent = d.chat.title;
      const last = [...d.messages].reverse().find((m) => m.role === 'assistant' && m.content);
      if (l && last) l.textContent = last.content.replace(/\s+/g, ' ').slice(-80);
    }).catch(() => {});
  };
  draw();
}

// ---------- 캐릭터 한 명 ----------
async function viewChar(id) {
  const [c, chats] = await Promise.all([api(`/api/characters/${id}`), api(`/api/chats?character_id=${encodeURIComponent(id)}`)]);
  const card = c.card;
  $app.innerHTML = shell('chars', `<div class="page">
    <div class="page-head"><a class="icon-btn" href="#/" aria-label="뒤로">${ICON.back}</a><h1>${esc(c.name)}</h1></div>
    <div style="display:flex;gap:24px;flex-wrap:wrap;align-items:flex-start">
      <div class="thumb" style="width:min(240px,100%);aspect-ratio:3/4;border-radius:18px;font-size:40px;${c.has_avatar ? `background-image:url('/api/characters/${esc(c.id)}/avatar')` : ''}">${initial(c)}</div>
      <div style="flex:1 1 320px;min-width:0;display:flex;flex-direction:column;gap:14px">
        ${card.tags?.length ? `<div class="muted" style="font-size:13px">${esc(card.tags.map((t) => '#' + t).join(' '))}</div>` : ''}
        ${card.tagline ? `<div style="font-size:16px;font-weight:600">${esc(card.tagline)}</div>` : ''}
        <div style="font-size:15px;line-height:1.7;white-space:pre-wrap;max-height:320px;overflow:auto">${esc(String(card.creator_notes || card.description || '').replace(/\{\{\s*char\s*\}\}/gi, card.name || '').replace(/\{\{\s*user\s*\}\}/gi, '나'))}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${chats[0] ? `<a class="btn primary" style="display:inline-flex;align-items:center;text-decoration:none" href="#/chat/${esc(chats[0].id)}">이어 읽기 · ${esc(chats[0].title)}</a>` : ''}
          <button class="btn ${chats[0] ? '' : 'primary'}" id="newChat">새 장 시작</button>
          <a class="btn" href="#/make/${esc(c.id)}" style="display:inline-flex;align-items:center;text-decoration:none">수정</a>
          <a class="btn" href="#/world/${esc(c.id)}" style="display:inline-flex;align-items:center;text-decoration:none">🌍 세계관</a>
          <a class="btn" href="#/check/${esc(c.id)}" style="display:inline-flex;align-items:center;text-decoration:none">🔍 점검·비교</a>
          <a class="btn" href="/api/characters/${esc(c.id)}/export.${c.has_avatar ? 'png' : 'json'}" download style="display:inline-flex;align-items:center;text-decoration:none">카드 내보내기</a>
          <button class="btn" id="delChar">캐릭터 지우기</button>
        </div>
      </div>
    </div>
    ${chats.length ? `<section style="display:flex;flex-direction:column;gap:8px"><h2 style="margin:0;font-size:16px">지난 장</h2>
      ${chats.map((ch) => `<a href="#/chat/${esc(ch.id)}" style="display:flex;justify-content:space-between;padding:12px 14px;border-radius:12px;background:var(--field);text-decoration:none"><span>${esc(ch.title)}</span><span class="muted" style="font-size:12px">${new Date(ch.updated_at).toLocaleString('ko-KR')}</span></a>`).join('')}</section>` : ''}
    <section id="charLore" style="display:flex;flex-direction:column;gap:10px"></section>
    <section id="comps" style="display:flex;flex-direction:column;gap:10px"></section>
  </div>`);
  charLore(document.getElementById('charLore'), c);
  componentSummary(document.getElementById('comps'), c);
  document.getElementById('newChat').onclick = async () => { const r = await api('/api/chats', { method: 'POST', body: { character_id: id } }); location.hash = `#/chat/${r.id}`; };
  document.getElementById('delChar').onclick = async () => {
    if (!confirm(`${c.name}과(와) 모든 대화를 지울까요? 되돌릴 수 없어요.`)) return;
    await api(`/api/characters/${id}`, { method: 'DELETE' }); location.hash = '#/';
  };
}



// ---------- 캐릭터 만들기 · 수정 ----------
const MAKER_STEPS = [
  ['profile', '프로필'],
  ['persona', '캐릭터 설정'],
  ['start', '시작 상황'],
  ['examples', '대화 예시'],
  ['extra', '고급']
];
const EMPTY_CARD = { name: '', tagline: '', frame_ears: '', tags: [], creator_notes: '', description: '', personality: '', scenario: '', user_role: '', first_mes: '', alternate_greetings: [], mes_example: '', system_prompt: '', post_history_instructions: '', creator: '' };
const estTok = (t) => Math.ceil(String(t || '').length / 1.6);

// 고른 이미지를 최대 1024px PNG로 바꾼다 (카드로 내보낼 때 PNG가 필요해서)
async function toPng(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  return { blob, url: URL.createObjectURL(blob) };
}

async function viewMaker(charId) {
  const isNew = charId === 'new';
  const DRAFT = 'enki.draft.new';
  let card, hasAvatar = false;
  if (isNew) {
    let d = null; try { d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch { /* 무시 */ }
    card = { ...EMPTY_CARD, ...(d || {}) };
  } else {
    const c = await api(`/api/characters/${charId}`);
    card = { ...EMPTY_CARD, ...c.card };
    hasAvatar = c.has_avatar;
  }
  const settings = await api('/api/settings');
  let step = 'profile';
  let avatar = null; // { blob, url } 새로 고른 이미지
  let dirty = false;
  let greetIdx = 0; // 미리보기로 볼 시작 상황
  const greetings = () => [card.first_mes, ...(card.alternate_greetings || [])];
  const setGreetings = (arr) => { card.first_mes = arr[0] || ''; card.alternate_greetings = arr.slice(1); };
  const avatarUrl = () => (avatar ? avatar.url : hasAvatar ? `/api/characters/${charId}/avatar?t=${Date.now() % 1e6}` : '');
  const doneOf = {
    profile: () => !!card.name.trim() && !!card.tagline.trim(),
    persona: () => card.description.trim().length >= 20,
    start: () => !!card.first_mes.trim(),
    examples: () => !!card.mes_example.trim(),
    extra: () => !!(card.system_prompt || card.post_history_instructions)
  };
  const saveDraft = () => { if (isNew) try { localStorage.setItem(DRAFT, JSON.stringify(card)); } catch { /* 무시 */ } };
  const field = (key, label, { sub = '', rows = 0, req = false, ph = '', max = 0 } = {}) => `<label class="mk-field"><span class="lbl">${label}${req ? ' <span class="req">*</span>' : ''}</span>${sub ? `<small>${sub}</small>` : ''}
    ${rows ? `<textarea class="field" data-k="${key}" rows="${rows}" placeholder="${esc(ph)}" ${max ? `maxlength="${max}"` : ''}>${esc(card[key])}</textarea>` : `<input class="field" data-k="${key}" value="${esc(card[key])}" placeholder="${esc(ph)}" ${max ? `maxlength="${max}"` : ''}>`}
    ${rows ? `<span class="mk-count" data-count="${key}">${card[key].length.toLocaleString()}자 · 약 ${estTok(card[key]).toLocaleString()}토큰</span>` : ''}</label>`;

  function stepBody() {
    if (step === 'profile') return `<div class="mk-card"><h2>프로필</h2><p class="hint">캐릭터 목록과 프로필에 보이는 정보예요.</p>
      <div class="mk-photo"><button class="thumb" id="mkPhoto" type="button" aria-label="프로필 이미지 고르기" style="${avatarUrl() ? `background-image:url('${avatarUrl()}')` : ''}">${avatarUrl() ? '' : '+'}</button>
        <div style="display:flex;flex-direction:column;gap:8px"><span class="muted" style="font-size:12px;line-height:1.5">세로 3:4 이미지가 가장 잘 어울려요.<br>PNG로 바뀌어 저장돼요 (카드 내보내기용).</span>
          <div style="display:flex;gap:6px"><button class="btn" type="button" id="mkPick">이미지 고르기</button>${avatarUrl() ? '<button class="btn" type="button" id="mkNoPhoto">빼기</button>' : ''}</div></div>
        <input type="file" id="mkFile" accept="image/*" class="sr"></div>
      <div class="mk-field"><span class="lbl">카드 틀 귀</span><small>캐릭터 목록의 창틀에 붙는 귀예요</small>
        <div class="ear-pick">${Object.entries(EAR_SETS).map(([k, e]) => `<button type="button" data-ears="${k}" aria-pressed="${(card.frame_ears || '') === k}" aria-label="${e.label}"><span class="cframe mini">${frameArt(k)}</span><small>${e.label}</small></button>`).join('')}</div></div>
      ${field('name', '이름', { req: true, ph: '예: 제르델', max: 60 })}
      ${field('tagline', '한 줄 소개', { req: true, ph: '예: 동굴에 사는 츤데레 드래곤', max: 120 })}
      <div class="mk-field"><span class="lbl">태그</span><small>Enter나 쉼표로 추가해요</small><div class="mk-tags" id="mkTags">${card.tags.map((t, i) => `<span>#${esc(t)}<button type="button" data-untag="${i}" aria-label="${esc(t)} 태그 빼기">×</button></span>`).join('')}<input id="mkTagIn" placeholder="${card.tags.length ? '' : '드래곤, 츤데레'}" aria-label="태그 입력"></div></div>
      ${field('creator_notes', '소개글', { sub: '프로필에 보이는 긴 소개예요. 모델에게는 보내지 않아요', rows: 5, ph: '이 캐릭터와 어떤 이야기를 할 수 있는지 소개해 주세요' })}
      ${field('creator', '제작자', { ph: '내 닉네임', max: 60 })}</div>`;
    if (step === 'persona') return `<div class="mk-card"><h2>캐릭터 설정</h2><p class="hint">모델이 캐릭터를 연기할 때 매번 읽는 핵심 설정이에요. 성격 형용사보다 <b>상황에 따라 어떻게 행동하는지</b>, 원하는 것, 관계가 바뀌는 계기를 적으면 더 살아 있어요.</p>
      ${field('description', '캐릭터 설정', { req: true, rows: 14, sub: '외모·배경·말투·행동 방식·욕망·비밀 등', ph: '{{char}}는 북쪽 설산 동굴에 사는 드래곤이다.\n말투: 퉁명스럽고 반말. 부끄러우면 꼬리로 바닥을 친다.\n…' })}
      ${field('personality', '성격 요약', { rows: 3, sub: '선택. 짧게', ph: '츤데레, 외로움을 숨김, 사과를 좋아함' })}</div>`;
    if (step === 'start') {
      const gs = greetings();
      return `<div class="mk-card"><h2>시작 상황</h2><p class="hint">이야기가 어디서 시작하는지, 그리고 내가 어떤 역할인지 정해요. 첫 메시지는 설명만 하지 말고, 내가 바로 첫 행동을 할 수 있는 장면으로 끝내 주세요.</p>
        ${field('scenario', '세계관·상황', { rows: 5, ph: '눈보라가 치는 겨울, 길을 잃은 {{user}}가 동굴로 피신해 들어온다.' })}
        ${field('user_role', '유저 역할', { rows: 3, sub: `{{user}}(지금 이름: ${esc(settings.user_name || '나')})가 이 이야기에서 맡는 역할`, ph: '마을에서 온 약초꾼. 드래곤을 처음 본다.' })}
        <div class="mk-field"><span class="lbl">시작 메시지 <span class="req">*</span></span><small>여러 개 만들면 새 장을 시작할 때 넘겨 가며 고를 수 있어요</small></div>
        ${gs.map((g, i) => `<div class="mk-greet"><div class="top"><b>${i === 0 ? '대표 시작' : `시작 ${i + 1}`}</b>
            <button class="txt-btn gray" type="button" data-gview="${i}">미리보기</button>
            ${i > 0 ? `<button class="txt-btn gray" type="button" data-gmain="${i}">대표로</button><button class="txt-btn gray" type="button" data-gdel="${i}">지우기</button>` : ''}</div>
          <label><span class="sr">${i === 0 ? '대표 시작' : `시작 ${i + 1}`} 메시지</span><textarea class="field" data-greet="${i}" rows="7" placeholder="*눈보라 속, 동굴 깊은 곳에서 금빛 눈이 번뜩였다.*\n&quot;...누구냐.&quot;">${esc(g)}</textarea></label></div>`).join('')}
        <button class="btn" type="button" id="mkAddGreet" style="align-self:flex-start">+ 시작 상황 추가</button></div>`;
    }
    if (step === 'examples') return `<div class="mk-card"><h2>대화 예시</h2><p class="hint">캐릭터의 말투와 문체를 보여 주는 짧은 예시예요. 장면마다 &lt;START&gt;로 나누고, {{user}}: / {{char}}: 로 시작하면 돼요.</p>
      ${field('mes_example', '대화 예시', { rows: 14, ph: '<START>\n{{user}}: 사과 가져왔어.\n{{char}}: *귀 끝이 붉어진다.* "...누가 달래?"' })}
      <button class="btn" type="button" id="mkExStart" style="align-self:flex-start">+ 새 장면(&lt;START&gt;) 넣기</button></div>`;
    return `<div class="mk-card"><h2>고급</h2><p class="hint">비워 두면 설정 화면의 기본값을 써요. 시간·랜덤 값처럼 매번 바뀌는 글자는 넣지 마세요. 캐시가 깨져요.</p>
      ${field('system_prompt', '시스템 프롬프트', { rows: 6, sub: '이 캐릭터 전용', ph: settings.system_prompt })}
      ${field('post_history_instructions', '기록 뒤 지침', { rows: 4, sub: '매 답변 직전에 붙는 짧은 지시 (마지막 내 메시지 쪽에 들어가요)', ph: '답변은 3~5문단. {{user}}의 행동은 쓰지 않는다.' })}
      <div class="mk-field"><span class="lbl">로어북·JSX 컴포넌트</span><small>${isNew ? '저장한 뒤 캐릭터 페이지에서 연결할 수 있어요' : '캐릭터 페이지와 「컴포넌트」 메뉴에서 관리해요'}</small>
        ${isNew ? '' : `<div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn" href="#/char/${esc(charId)}" style="display:inline-flex;align-items:center;text-decoration:none">로어북 연결</a><a class="btn" href="#/components/${esc(charId)}" style="display:inline-flex;align-items:center;text-decoration:none">JSX 컴포넌트</a></div>`}</div></div>`;
  }

  function preview() {
    const m = { char: card.name || '캐릭터', user: settings.user_name || '나' };
    const fill = (t) => String(t || '').replace(/\{\{\s*char\s*\}\}/gi, m.char).replace(/\{\{\s*user\s*\}\}/gi, m.user);
    const gs = greetings(); const gi = Math.min(greetIdx, gs.length - 1);
    const total = estTok([card.description, card.personality, card.scenario, card.user_role, card.mes_example, card.system_prompt || settings.system_prompt].join('\n'));
    return `<div class="pcard"><div class="thumb" style="${avatarUrl() ? `background-image:url('${avatarUrl()}')` : ''}">${avatarUrl() ? '' : esc((card.name || '?').slice(0, 1))}</div>
        <b style="font-size:16px;margin-top:4px">${esc(card.name || '이름')}</b><span class="muted" style="font-size:13px">${esc(card.tagline || '한 줄 소개')}</span>
        <span class="muted" style="font-size:12px">${esc(card.tags.map((t) => '#' + t).join(' '))}</span></div>
      <div><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px"><b>${gi === 0 ? '대표 시작' : `시작 ${gi + 1}`} 미리보기</b>${gs.length > 1 ? `<span class="muted">${gi + 1} / ${gs.length}</span>` : ''}</div>
        <div class="first">${gs[gi]?.trim() ? renderStory(fill(gs[gi])) : '<p class="muted">시작 메시지를 쓰면 여기에 소설처럼 보여요.</p>'}</div></div>
      <div class="muted" style="font-size:12px;line-height:1.6">매번 보내는 고정 설정 약 ${total.toLocaleString()}토큰. 이 부분은 매 턴 같아서 캐시에 들어가요.</div>`;
  }

  function draw() {
    const idx = MAKER_STEPS.findIndex(([k]) => k === step);
    $app.innerHTML = shell('chars', `<div class="page" style="max-width:1280px">
      <div class="page-head"><a class="icon-btn" href="${isNew ? '#/' : `#/char/${esc(charId)}`}" aria-label="뒤로">${ICON.back}</a>
        <h1>${isNew ? '캐릭터 만들기' : `${esc(card.name || '캐릭터')} 수정`}</h1>
        <button class="btn primary" id="mkSave">${isNew ? '만들기' : '저장'}</button></div>
      <div class="maker">
        <nav class="steps" aria-label="제작 단계">${MAKER_STEPS.map(([k, l], i) => `<button type="button" data-step="${k}" ${k === step ? 'aria-current="step"' : ''} class="${doneOf[k]() ? 'done' : ''}"><span class="num">${doneOf[k]() ? '✓' : i + 1}</span>${l}</button>`).join('')}</nav>
        <div style="display:flex;flex-direction:column;gap:14px">${stepBody()}
          <div class="mk-nav">${idx > 0 ? `<button class="btn" type="button" data-step="${MAKER_STEPS[idx - 1][0]}">← ${MAKER_STEPS[idx - 1][1]}</button>` : '<span></span>'}
            ${idx < MAKER_STEPS.length - 1 ? `<button class="btn" type="button" data-step="${MAKER_STEPS[idx + 1][0]}">${MAKER_STEPS[idx + 1][1]} →</button>` : `<button class="btn primary" type="button" id="mkSave2">${isNew ? '만들기' : '저장'}</button>`}</div>
        </div>
        <aside class="mk-preview" id="mkPrev" aria-label="미리보기">${preview()}</aside>
      </div></div>`);
  }
  const refreshPreview = () => { const p = document.getElementById('mkPrev'); if (p) p.innerHTML = preview(); document.querySelectorAll('.steps [data-step]').forEach((b) => { const ok = doneOf[b.dataset.step](); b.classList.toggle('done', ok); b.querySelector('.num').textContent = ok ? '✓' : MAKER_STEPS.findIndex(([k]) => k === b.dataset.step) + 1; }); };

  async function save() {
    if (!card.name.trim()) { step = 'profile'; draw(); toast('이름을 적어 주세요.'); return; }
    const body = { ...card, tags: card.tags };
    try {
      let id = charId;
      if (isNew) id = (await api('/api/characters', { method: 'POST', body })).id;
      else await api(`/api/characters/${charId}`, { method: 'PUT', body });
      if (avatar) await api(`/api/characters/${id}/avatar`, { method: 'PUT', body: avatar.blob, headers: { 'Content-Type': 'image/png' } });
      else if (!isNew && !hasAvatar && card.__removeAvatar) await api(`/api/characters/${id}/avatar`, { method: 'DELETE' });
      dirty = false;
      if (isNew) try { localStorage.removeItem(DRAFT); } catch { /* 무시 */ }
      toast(isNew ? `${card.name}을(를) 만들었어요.` : '저장했어요.');
      location.hash = `#/char/${id}`;
    } catch (err) { toast(err.message); }
  }

  // 태그 칸만 다시 그린다 (입력칸은 그대로 두어 포커스·blur 이벤트가 꼬이지 않게)
  const drawTags = () => {
    const box = document.getElementById('mkTags'); if (!box) return;
    box.querySelectorAll('span').forEach((x) => x.remove());
    const input = document.getElementById('mkTagIn');
    for (const [i, t] of card.tags.entries()) {
      const sp = document.createElement('span');
      sp.innerHTML = `#${esc(t)}<button type="button" data-untag="${i}" aria-label="${esc(t)} 태그 빼기">×</button>`;
      box.insertBefore(sp, input);
    }
    input.placeholder = card.tags.length ? '' : '드래곤, 츤데레';
    refreshPreview();
  };
  const addTag = (raw) => {
    const t = raw.split(',').map((x) => x.trim().replace(/^#/, '')).filter(Boolean);
    const input = document.getElementById('mkTagIn'); if (input) input.value = '';
    if (!t.length) return;
    card.tags = [...new Set([...card.tags, ...t])].slice(0, 30); dirty = true; saveDraft();
    drawTags();
  };

  $app.oninput = (e) => {
    const t = e.target;
    if (t.dataset.k) {
      card[t.dataset.k] = t.value; dirty = true; saveDraft();
      const c = document.querySelector(`[data-count="${t.dataset.k}"]`); if (c) c.textContent = `${t.value.length.toLocaleString()}자 · 약 ${estTok(t.value).toLocaleString()}토큰`;
      refreshPreview();
    } else if (t.dataset.greet) {
      const gs = greetings(); gs[Number(t.dataset.greet)] = t.value; setGreetings(gs); greetIdx = Number(t.dataset.greet); dirty = true; saveDraft(); refreshPreview();
    }
  };
  $app.onkeydown = (e) => {
    if (e.target.id === 'mkTagIn' && (e.key === 'Enter' || e.key === ',') && !e.isComposing) { e.preventDefault(); addTag(e.target.value); }
    if (e.target.id === 'mkTagIn' && e.key === 'Backspace' && !e.target.value && card.tags.length) { card.tags = card.tags.slice(0, -1); dirty = true; saveDraft(); drawTags(); }
  };
  $app.onchange = async (e) => {
    if (e.target.id === 'mkTagIn' && e.target.value.trim()) addTag(e.target.value);
    if (e.target.id === 'mkFile' && e.target.files[0]) {
      try { avatar = await toPng(e.target.files[0]); dirty = true; draw(); } catch { toast('이미지를 읽지 못했어요.'); }
    }
  };
  $app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.step) { step = b.dataset.step; draw(); window.scrollTo({ top: 0 }); return; }
    if (b.id === 'mkSave' || b.id === 'mkSave2') { await save(); return; }
    if (b.id === 'mkPhoto' || b.id === 'mkPick') { document.getElementById('mkFile').click(); return; }
    if (b.id === 'mkNoPhoto') { avatar = null; if (hasAvatar) { hasAvatar = false; card.__removeAvatar = true; } dirty = true; draw(); return; }
    if (b.dataset.untag) { card.tags.splice(Number(b.dataset.untag), 1); dirty = true; saveDraft(); drawTags(); return; }
    if (b.dataset.ears != null) { card.frame_ears = b.dataset.ears; dirty = true; saveDraft(); for (const x of document.querySelectorAll('[data-ears]')) x.setAttribute('aria-pressed', String(x.dataset.ears === card.frame_ears)); return; }
    if (b.id === 'mkAddGreet') { const gs = greetings(); gs.push(''); setGreetings(gs); greetIdx = gs.length - 1; draw(); document.querySelector(`[data-greet="${gs.length - 1}"]`)?.focus(); return; }
    if (b.dataset.gview) { greetIdx = Number(b.dataset.gview); refreshPreview(); return; }
    if (b.dataset.gmain) { const gs = greetings(); const i = Number(b.dataset.gmain); const [g] = gs.splice(i, 1); gs.unshift(g); setGreetings(gs); greetIdx = 0; dirty = true; saveDraft(); draw(); return; }
    if (b.dataset.gdel) { if (!confirm('이 시작 상황을 지울까요?')) return; const gs = greetings(); gs.splice(Number(b.dataset.gdel), 1); setGreetings(gs); greetIdx = 0; dirty = true; saveDraft(); draw(); return; }
    if (b.id === 'mkExStart') { const ta = document.querySelector('[data-k="mes_example"]'); card.mes_example = `${card.mes_example.trim() ? card.mes_example.trimEnd() + '\n' : ''}<START>\n{{user}}: \n{{char}}: `; dirty = true; saveDraft(); draw(); const n = document.querySelector('[data-k="mes_example"]'); n?.focus(); n?.setSelectionRange(n.value.length, n.value.length); void ta; }
  };
  const warn = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', warn);
  pageCleanup = () => { window.removeEventListener('beforeunload', warn); if (avatar) URL.revokeObjectURL(avatar.url); $app.onkeydown = null; };
  draw();
}

// ---------- JSX 컴포넌트 (제작 · 관리 · 실행) ----------
const STARTERS = [
  { key: 'blank', name: '빈 컴포넌트', desc: '블록 글자(RAW)를 줄마다 보여 주는 기본 틀', make: () => ({ name: '새 컴포넌트', tag: '', command: '', instruction: '', sample: '첫 줄\n둘째 줄', code: 'function App() {\n  // RAW: 모델이 블록 안에 쓴 글자 그대로\n  const lines = String(RAW || "").split("\\n").filter(Boolean);\n  return (\n    <div style={{ padding: 14, borderRadius: 12, background: "#fff", color: "#222", border: "1px solid #0002" }}>\n      {lines.map((l, i) => <div key={i}>{l}</div>)}\n    </div>\n  );\n}' }) },
  { key: 'status', name: '상태창', desc: 'HP·MP 같은 수치를 막대로', make: () => ({ name: '상태창', tag: 'status', command: '!상태', instruction: 'Show the current status of the characters in the scene. One line per stat: label|value|max. 3-6 lines. Use {arg} as a hint if given.', sample: 'HP|72|100\nMP|15|50\n호감도|38|100', code: 'function App() {\n  const rows = String(RAW || "").split("\\n").map((l) => l.split("|").map((s) => s.trim())).filter((r) => r[0]);\n  return (\n    <div style={{ padding: 14, borderRadius: 12, background: "#17121f", color: "#eee", border: "1px solid #403359" }}>\n      <div style={{ fontWeight: 700, marginBottom: 8 }}>⚔️ 상태</div>\n      {rows.map((r, i) => {\n        const v = Number(r[1]) || 0, max = Number(r[2]) || 100;\n        return (\n          <div key={i} style={{ marginBottom: 6 }}>\n            <div style={{ fontSize: 12, display: "flex", justifyContent: "space-between" }}><span>{r[0]}</span><span>{v}/{max}</span></div>\n            <div style={{ height: 8, background: "#2a2440", borderRadius: 5 }}><div style={{ height: "100%", width: Math.min(100, (v / max) * 100) + "%", background: "#c9a7ff", borderRadius: 5 }} /></div>\n          </div>\n        );\n      })}\n    </div>\n  );\n}' }) },
  { key: 'inventory', name: '인벤토리', desc: '아이템 추가·버리기 (대화별 저장)', make: () => ({ name: '인벤토리', tag: 'inventory', command: '', instruction: '', sample: '', code: 'function App() {\n  const [items, setItems] = React.useState(null);\n  const [t, setT] = React.useState("");\n  React.useEffect(() => { lumi.get("inv").then((v) => setItems(v || ["물약", "단검"])); }, []);\n  if (!items) return <div style={{ padding: 10, opacity: 0.6 }}>…</div>;\n  const save = (a) => { setItems(a); lumi.set("inv", a); };\n  return (\n    <div style={{ padding: 14, borderRadius: 12, background: "#141a17", border: "1px solid #2f4a3a", color: "#eee" }}>\n      <div style={{ fontWeight: 700, marginBottom: 8 }}>🎒 인벤토리</div>\n      {items.map((it, i) => (\n        <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", borderBottom: "1px solid #ffffff14" }}>\n          <span>{it}</span><button onClick={() => save(items.filter((_, j) => j !== i))}>버리기</button>\n        </div>\n      ))}\n      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>\n        <input value={t} onChange={(e) => setT(e.target.value)} placeholder="아이템명" style={{ flex: 1 }} />\n        <button onClick={() => { if (t.trim()) { save([...items, t.trim()]); setT(""); } }}>추가</button>\n      </div>\n    </div>\n  );\n}' }) },
  { key: 'dice', name: '주사위', desc: 'd20 굴리기 (전체 횟수 공용 저장)', make: () => ({ name: '주사위', tag: 'dice', command: '', instruction: '', sample: '', code: 'function App() {\n  const [r, setR] = React.useState(null);\n  const [total, setTotal] = React.useState(0);\n  React.useEffect(() => { lumi.getGlobal("rolls").then((v) => setTotal(v || 0)); }, []);\n  const roll = () => {\n    setR(1 + Math.floor(Math.random() * 20));\n    lumi.getGlobal("rolls").then((v) => { const t = (v || 0) + 1; setTotal(t); lumi.setGlobal("rolls", t); });\n  };\n  return (\n    <div style={{ padding: 16, borderRadius: 12, background: "#1a1420", border: "1px solid #4a3359", color: "#eee", textAlign: "center" }}>\n      <div style={{ fontSize: 40, fontWeight: 800, color: r === 20 ? "#ffd36b" : r === 1 ? "#ff6b7a" : "#c9a7ff" }}>{r ?? "🎲"}</div>\n      <button onClick={roll} style={{ marginTop: 6 }}>d20 굴리기</button>\n      <div style={{ fontSize: 12, opacity: 0.6, marginTop: 6 }}>누적 {total}회</div>\n    </div>\n  );\n}' }) }
];

// 캐릭터 페이지의 요약 칸
async function componentSummary(root, character) {
  const list = await api(`/api/characters/${character.id}/components`);
  root.innerHTML = `<div style="display:flex;align-items:center;gap:10px"><h2 style="margin:0;font-size:16px;flex:1">JSX 컴포넌트</h2>
      <a class="btn" href="#/components/${esc(character.id)}" style="display:inline-flex;align-items:center;text-decoration:none">컴포넌트 만들기·관리</a></div>
    ${list.length ? `<div style="display:flex;flex-wrap:wrap;gap:8px">${list.map((x) => `<a class="chip" href="#/components/${esc(character.id)}/${esc(x.id)}" style="display:inline-flex;align-items:center;text-decoration:none;${x.enabled ? '' : 'opacity:.55'}">${esc(x.name || x.tag)} · \`\`\`${esc(x.tag)}</a>`).join('')}</div>`
      : '<div class="muted" style="font-size:13px">아직 이 캐릭터의 컴포넌트가 없어요. AI에게 설명만 해도 만들어 줘요.</div>'}`;
}

// 컴포넌트 목록 (캐릭터 고르기 → 목록)
async function viewComponents(charId) {
  const chars = await api('/api/characters');
  if (!charId && chars[0]) { location.replace(`#/components/${chars[0].id}`); return; }
  if (!chars.length) { $app.innerHTML = shell('components', '<div class="page"><div class="page-head"><h1>JSX 컴포넌트</h1></div><div class="empty">먼저 캐릭터를 가져와 주세요. 컴포넌트는 캐릭터 카드에 함께 저장돼요.</div></div>'); return; }
  const ch = chars.find((c) => c.id === charId) || chars[0];
  let list = await api(`/api/characters/${ch.id}/components`);
  const save = async (next) => { list = await api(`/api/characters/${ch.id}/components`, { method: 'PUT', body: next }); };

  function draw() {
    $app.innerHTML = shell('components', `<div class="page">
      <div class="page-head"><h1>JSX 컴포넌트</h1><a class="btn primary" href="#/components/${esc(ch.id)}/new" style="display:inline-flex;align-items:center;text-decoration:none">+ 새 컴포넌트</a></div>
      <div class="muted" style="font-size:13px;line-height:1.6">대화에 \`\`\`블록이름 블록이 나오면 그 자리에 컴포넌트 화면이 그려져요. 명령어를 정해 두면 채팅창에 「!명령어」를 보냈을 때 그 턴에만 그 형식으로 답해요. 기본 제공: \`\`\`kakao · kakaopeek · boggle · bogglelog, <b>!카톡</b> · <b>!훔쳐보기 카톡</b> · <b>!검색</b> · <b>!슬쩍검색</b>.</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${chars.map((c) => `<a class="chip" href="#/components/${esc(c.id)}" aria-pressed="${c.id === ch.id}" style="display:inline-flex;align-items:center;text-decoration:none;${c.id === ch.id ? 'background:var(--ui);color:var(--bg);border-color:var(--ui);font-weight:600' : ''}">${esc(c.name)}</a>`).join('')}</div>
      ${list.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">${list.map((x) => `<article class="mcard ${x.enabled ? '' : 'off'}">
          <div class="top"><b>${esc(x.name || x.tag)}</b><span class="range">\`\`\`${esc(x.tag)}</span>
            <button class="switch" data-ctog="${esc(x.id)}" aria-pressed="${x.enabled}" aria-label="${esc(x.name || x.tag)} 사용"></button></div>
          <div class="muted" style="font-size:12px">${x.command ? `명령어 ${esc(x.command)}` : '명령어 없음'} · 코드 ${x.code.length.toLocaleString()}자</div>
          <div class="foot"><span></span><a class="txt-btn" href="#/components/${esc(ch.id)}/${esc(x.id)}" style="display:inline-flex;align-items:center;text-decoration:none">편집</a>
            <button class="txt-btn gray" data-cdup="${esc(x.id)}">복제</button><button class="txt-btn gray" data-cdel="${esc(x.id)}">지우기</button></div></article>`).join('')}</div>`
        : `<div class="empty">${esc(ch.name)}의 컴포넌트가 아직 없어요. 「+ 새 컴포넌트」에서 AI에게 설명하거나 예시에서 시작할 수 있어요.</div>`}
    </div>`);
  }
  $app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    try {
      if (b.dataset.ctog) await save(list.map((x) => (x.id === b.dataset.ctog ? { ...x, enabled: !x.enabled } : x)));
      else if (b.dataset.cdel) { if (!confirm('이 컴포넌트를 지울까요?')) return; await save(list.filter((x) => x.id !== b.dataset.cdel)); }
      else if (b.dataset.cdup) {
        const o = list.find((x) => x.id === b.dataset.cdup);
        let tag = `${o.tag}-2`; let n = 2;
        while (list.some((x) => x.tag === tag)) tag = `${o.tag}-${++n}`;
        await save([...list, { ...o, id: undefined, name: `${o.name} 복사본`, tag, command: '' }]);
      }
      draw();
    } catch (err) { toast(err.message); }
  };
  draw();
}

// 컴포넌트 편집기: AI로 만들기/고치기 + 실시간 미리보기
async function viewComponentEdit(charId, compId) {
  const [c, list0] = await Promise.all([api(`/api/characters/${charId}`), api(`/api/characters/${charId}/components`)]);
  let list = list0;
  const isNew = compId === 'new';
  let cur = isNew ? null : list.find((x) => x.id === compId);
  if (!isNew && !cur) { toast('컴포넌트를 찾지 못했어요.'); location.replace(`#/components/${charId}`); return; }
  let stopPreview = null; let timer = null; let busy = false;

  function form(v) {
    return `<form class="form comp-edit" id="compForm" style="max-width:none" autocomplete="off">
      <div class="two">
        <label>이름<input class="field" name="name" value="${esc(v.name)}" placeholder="예: 상태창" maxlength="60"></label>
        <label>블록 이름 <small>영어 소문자. 모델이 \`\`\`이 이름 블록을 쓰면 그려져요</small><input class="field" name="tag" value="${esc(v.tag)}" placeholder="예: status" pattern="[a-z][a-z0-9_-]{0,30}" required></label>
      </div>
      <label>명령어 <small>선택. 예: !상태 → 채팅창에 「!상태 …」를 보내면 그 턴에만 이 블록으로 답해요</small><input class="field" name="command" value="${esc(v.command)}" placeholder="예: !상태" maxlength="40"></label>
      <label>형식 지시 <small>명령어가 들어왔을 때 모델에게 줄 설명. {arg}는 명령어 뒤 글자로 바뀌어요</small><textarea class="field" name="instruction" rows="3">${esc(v.instruction)}</textarea></label>
      <label>예시 데이터 <small>미리보기에 쓰는 블록 안 글자</small><textarea class="field" name="sample" rows="4">${esc(v.sample)}</textarea></label>
      <label>JSX 코드 <small>function App() 을 만들어 주세요. 블록 글자는 RAW, React와 lumi는 바로 쓸 수 있어요</small><textarea class="field" name="code" rows="18" spellcheck="false">${esc(v.code)}</textarea></label>
      <div class="row"><div class="lab">사용</div><button class="switch" type="button" id="compOn" aria-pressed="${v.enabled !== false}" aria-label="이 컴포넌트 사용"></button></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" type="submit">저장</button><a class="btn" href="#/components/${esc(charId)}" style="display:inline-flex;align-items:center;text-decoration:none">목록으로</a></div>
    </form>`;
  }

  function draw(v) {
    stopPreview?.(); stopPreview = null;
    $app.innerHTML = shell('components', `<div class="page" style="max-width:1280px">
      <div class="page-head"><a class="icon-btn" href="#/components/${esc(charId)}" aria-label="컴포넌트 목록">${ICON.back}</a>
        <div style="flex:1;min-width:0"><h1 style="margin:0">${v ? esc(v.name || v.tag || '컴포넌트') : '새 컴포넌트'}</h1><div class="muted" style="font-size:13px;margin-top:2px">${esc(c.name)}의 JSX 컴포넌트</div></div></div>
      <section class="pet-box">
        <h2>✨ AI로 ${v && !isNew ? '고치기' : '만들기'}</h2>
        <label><span class="sr">만들고 싶은 화면 설명</span><textarea class="field" id="aiDesc" rows="3" placeholder="${v && !isNew ? '예: 막대 색을 수치에 따라 초록·노랑·빨강으로 바꿔 줘' : '예: 제르델의 금화 장부. 날짜|내용|금액 줄로 쓰고, 맨 아래에 합계를 보여 줘. 명령어는 !장부'}"></textarea></label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="btn accent" id="aiGo">${v && !isNew ? 'AI로 고치기' : 'AI로 만들기'}</button><span class="muted" id="aiState" style="font-size:12px">결과는 아래에 채워지고, 저장을 눌러야 카드에 들어가요.</span></div>
      </section>
      ${v ? `<div class="mem-cols"><section>${form(v)}</section><section style="position:sticky;top:16px"><h2>미리보기</h2><div id="compPrev"></div><div class="muted" style="font-size:12px">코드나 예시 데이터를 고치면 잠시 뒤 다시 그려져요. 미리보기에서 저장한 lumi 값은 실제 대화와 따로예요.</div></section></div>`
        : `<section style="display:flex;flex-direction:column;gap:10px"><h2 class="mem-h2">예시에서 시작하기</h2>
            <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">${STARTERS.map((st) => `<button class="mcard" data-start="${st.key}" style="text-align:left;cursor:pointer"><b style="font-size:14px">${esc(st.name)}</b><span class="muted" style="font-size:12px">${esc(st.desc)}</span></button>`).join('')}
            ${['kakao', 'kakaopeek', 'boggle', 'bogglelog'].map((k) => `<button class="mcard" data-builtin="${k}" style="text-align:left;cursor:pointer"><b style="font-size:14px">기본 ${k} 고쳐 쓰기</b><span class="muted" style="font-size:12px">같은 이름으로 저장하면 이 캐릭터에서는 기본 대신 이걸 써요</span></button>`).join('')}</div></section>`}
    </div>`);
    if (v) schedulePreview(0);
  }

  const readForm = () => {
    const f = document.getElementById('compForm'); if (!f) return cur;
    return { ...cur, ...Object.fromEntries(new FormData(f)), enabled: document.getElementById('compOn').getAttribute('aria-pressed') === 'true' };
  };
  function schedulePreview(delay = 800) {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const v = readForm(); const el = document.getElementById('compPrev'); if (!el || !v) return;
      stopPreview?.();
      stopPreview = await previewInto(el, { lang: v.tag || 'preview', code: v.code, sample: v.sample, charName: c?.name || '캐릭터' });
      if (v.tag && v.tag !== 'jsx' && !String(v.sample || '').trim()) el.insertAdjacentHTML('beforeend', '<div class="jsx-note">💡 「예시 데이터」 칸이 비어 있어서 빈 화면(…)으로 보여요. 채팅에서 이 블록 안에 들어갈 글을 예시 데이터에 적으면 실제처럼 그려져요.</div>');
    }, delay);
  }

  $app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.start) { cur = STARTERS.find((x) => x.key === b.dataset.start).make(); cur.enabled = true; draw(cur); return; }
    if (b.dataset.builtin) {
      const { BUILTIN_BODIES, BUILTIN_SAMPLES } = await import('./jsx/templates.js');
      cur = { name: `${b.dataset.builtin} (고친 것)`, tag: b.dataset.builtin, command: '', instruction: '', sample: BUILTIN_SAMPLES[b.dataset.builtin] || '', code: BUILTIN_BODIES[b.dataset.builtin], enabled: true };
      draw(cur); return;
    }
    if (b.id === 'compOn') { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); return; }
    if (b.id === 'aiGo') {
      if (busy) return;
      const desc = document.getElementById('aiDesc').value.trim();
      if (!desc) { toast('만들고 싶은 화면을 적어 주세요.'); return; }
      busy = true; b.disabled = true; document.getElementById('aiState').textContent = 'AI가 만드는 중이에요… (30초쯤 걸릴 수 있어요)';
      try {
        const base = cur && document.getElementById('compForm') ? readForm() : null;
        const r = await api('/api/jsx/generate', { method: 'POST', body: { description: desc, character_id: charId, base: base && !isNew ? base : (base || null) } });
        cur = { ...(cur || {}), ...r, enabled: cur?.enabled !== false };
        draw(cur); toast('채워 넣었어요. 미리보기를 보고 저장해 주세요.');
      } catch (err) { document.getElementById('aiState').textContent = err.message; }
      busy = false; const g = document.getElementById('aiGo'); if (g) g.disabled = false;
    }
  };
  $app.oninput = (e) => { if (e.target.name === 'code' || e.target.name === 'sample' || e.target.name === 'tag') schedulePreview(); };
  $app.onsubmit = async (e) => {
    e.preventDefault();
    const v = readForm();
    if (v.command && !v.command.startsWith('!')) { toast('명령어는 !로 시작해야 해요.'); return; }
    if (['jsx', 'tsx', 'react'].includes(v.tag)) { toast('jsx·tsx·react는 블록 이름으로 쓸 수 없어요.'); return; }
    const next = v.id ? list.map((x) => (x.id === v.id ? v : x)) : [...list, v];
    try {
      list = await api(`/api/characters/${charId}/components`, { method: 'PUT', body: next });
      const saved = list.find((x) => x.tag === v.tag);
      toast('저장했어요.');
      if (isNew || !v.id) { location.replace(`#/components/${charId}/${saved.id}`); return; }
      cur = saved; draw(cur);
    } catch (err) { toast(err.message); }
  };
  draw(cur);
  pageCleanup = () => { clearTimeout(timer); stopPreview?.(); };
}

// ---------- 대화 목록 ----------
async function viewChats() {
  const chats = await api('/api/chats');
  $app.innerHTML = shell('chats', `<div class="page"><div class="page-head"><h1>대화</h1><button class="btn btn-ico" id="newGroup" style="margin-left:auto">${ICON.paw}<span>그룹 대화 만들기</span></button></div>
    <label class="srch">${ICON.search}<span class="sr">모든 대화에서 찾기</span><input id="allQ" placeholder="모든 대화에서 찾기" autocomplete="off"></label>
    <div class="hits" id="allHits" hidden></div>
    ${chats.length ? `<div class="room-list">${chats.map((ch) => `<div class="room-row"><a class="room-main" href="#/chat/${esc(ch.id)}"><img class="room-hide" src="${hashPick(ART.hideouts, ch.id)}" alt="">
      <b>${ch.unread ? `<span class="unread" aria-label="안 읽은 메시지 ${ch.unread}개">${ch.unread}</span>` : ''}${ch.members ? `<span class="gm-faces">${ch.members.slice(0, 4).map((m) => faceOf(m, 'gm-av sm')).join('')}</span>${esc(ch.members.map((m) => m.name).join(' · '))}` : esc(ch.character_name)}</b><span class="muted">${esc(ch.title)} · ${new Date(ch.updated_at).toLocaleString('ko-KR')}</span></a>
      <div class="room-links">${ROOM_TABS.filter(([k]) => k !== 'chat').map(([k, l, ic]) => `<a href="${roomHref(k, esc(ch.id))}" aria-label="${esc(ch.character_name)} ${esc(ch.title)} ${l}" title="${l}">${ICON[ic]}</a>`).join('')}<button class="room-del" data-delchat="${esc(ch.id)}" data-name="${esc(ch.members ? ch.members.map((m) => m.name).join(' · ') : ch.character_name)} · ${esc(ch.title)}" aria-label="${esc(ch.character_name)} ${esc(ch.title)} 지우기" title="지우기">${ICON.trash}</button></div></div>`).join('')}</div>`
      : '<div class="empty">아직 대화가 없어요.</div>'}</div>`);
  let qt = null;
  document.getElementById('allQ').oninput = (e) => {
    const q = e.target.value; clearTimeout(qt);
    qt = setTimeout(async () => {
      const box = document.getElementById('allHits'); const list = document.querySelector('.room-list');
      if (!q.trim()) { box.hidden = true; if (list) list.hidden = false; return; }
      const hits = await api(`/api/search?q=${encodeURIComponent(q)}`).catch(() => []);
      box.hidden = false; if (list) list.hidden = true;
      box.innerHTML = hits.length ? `<div class="muted" style="font-size:12px">${hits.length}${hits.length >= 100 ? '+' : ''}개 찾았어요</div>${hits.map((h) => hitRow(h, q, true)).join('')}` : '<div class="empty" style="padding:24px">찾지 못했어요.</div>';
    }, 250);
  };
  document.querySelector('.room-list')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-delchat]'); if (!b) return;
    if (!confirm(`「${b.dataset.name}」 대화를 지울까요?\n메시지·기억·상태창까지 모두 지워지고 되돌릴 수 없어요.\n(갈림길로 갈라진 대화는 따로 남아요)`)) return;
    try { await api(`/api/chats/${b.dataset.delchat}`, { method: 'DELETE' }); toast('대화를 지웠어요.'); b.closest('.room-row').remove(); if (!document.querySelector('.room-row')) viewChats(); } catch (err) { toast(err.message); }
  });
  document.getElementById('newGroup').onclick = () => openMemberSheet({ title: '그룹 대화 만들기', withTitle: true,
    onSave: async ({ members, title, greetings }) => { const r = await api('/api/chats', { method: 'POST', body: { members: members.map((m) => m.id), title, greetings } }); if (members.some((m) => m.muted)) await api(`/api/chats/${r.id}/members`, { method: 'PUT', body: { members } }); location.hash = `#/chat/${r.id}`; } });
}

// ---------- 설정 ----------
async function viewSettings() {
  let [s, me, nai] = await Promise.all([api('/api/settings'), api('/api/me'), api('/api/nai').catch(() => ({ token: {}, models: [] }))]);
  const TABS = [['conn', '연결'], ['gen', '생성'], ['prompt', '프롬프트'], ['style', '문체'], ['persona', '페르소나'], ['regex', '정규식'], ['data', '데이터'], ['update', '업데이트']];
  let upd = UPD; let updBusy = false;
  let tab = (location.hash.split('?tab=')[1] || 'conn');
  if (!TABS.some(([k]) => k === tab)) tab = 'conn';
  let catalog = [];
  let presets = [];
  let personas = { list: [], default: '' };
  const dirty = new Set();

  // ---------- 공통 부품 ----------
  const num = (v, d) => (v === '' || v == null || Number.isNaN(Number(v)) ? d : Number(v));
  const slider = (key, label, desc, min, max, step, def) => `<div class="srow" data-key="${key}">
      <div class="slab"><b>${label}</b><small>${desc}</small></div>
      <input type="range" min="${min}" max="${max}" step="${step}" value="${esc(num(s[key], def))}" data-range="${key}" aria-label="${label}">
      <input class="field sval" type="number" min="${min}" max="${max}" step="${step}" value="${esc(num(s[key], def))}" data-num="${key}" aria-label="${label} 값">
      <button type="button" class="txt-btn gray" data-reset="${key}" data-def="${def}" ${num(s[key], def) === def ? 'hidden' : ''}>기본값</button></div>`;
  const sel = (key, label, desc, opts) => `<label class="mk-field"><span class="lbl">${label}</span>${desc ? `<small>${desc}</small>` : ''}
      <select class="field" data-sel="${key}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(s[key] ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
  const sw = (key, label, desc) => `<div class="row"><div class="lab">${label}${desc ? `<small>${desc}</small>` : ''}</div><button type="button" class="switch" data-sw="${key}" aria-pressed="${!!s[key]}" aria-label="${label}"></button></div>`;
  const chipsInput = (key, label, desc, ph) => `<div class="mk-field"><span class="lbl">${label}</span>${desc ? `<small>${desc}</small>` : ''}
      <div class="mk-tags" data-chips="${key}">${(s[key] || []).map((t, i) => `<span>${esc(t)}<button type="button" data-unchip="${key}:${i}" aria-label="${esc(t)} 빼기">×</button></span>`).join('')}<input data-chipin="${key}" placeholder="${esc(ph)}" aria-label="${label} 추가"></div></div>`;
  const chipsFlex = () => `<div class="mk-tags">${Object.keys(s.flex_models || {}).map((m) => `<span>${esc(m)}<button type="button" data-unflex="${esc(m)}" aria-label="${esc(m)} flex 끄기">×</button></span>`).join('')}</div>`;
  const saveBar = () => `<div class="savebar"><button class="btn primary" type="button" data-save>저장</button><span class="muted" style="font-size:12px">${dirty.size ? '저장하지 않은 변경이 있어요' : ''}</span></div>`;
  const set = (k, v) => { s[k] = v; dirty.add(k); const bar = document.querySelector('.savebar span'); if (bar) bar.textContent = '저장하지 않은 변경이 있어요'; };

  // ---------- 탭: 연결 ----------
  // ---------- 임베딩 모델 고르기 ----------
  let embModels = []; let embQuery = null;
  // ---------- 연결 프로필 ----------
  let conns = { list: [], default: '', providers: {}, env_key: false };
  let editing = null;       // 편집 중인 연결 id 또는 'new'
  let draft = null;         // 편집 중인 값
  const modelCache = {};    // 'provider|주소|id' → 모델 목록
  let modelOpen = false;
  const REASON = [['', '설정 따르기'], ['minimal', '최소'], ['low', '낮게'], ['medium', '보통'], ['high', '높게']];
  const price = (m) => (m && (m.prompt || m.completion) ? `입력 $${(m.prompt * 1e6).toFixed(2)} · 출력 $${(m.completion * 1e6).toFixed(2)} /1M${m.context ? ` · ${Math.round(m.context / 1000)}K` : ''}` : '');
  const cacheKey = (d) => `${d.provider}|${d.base_url || ''}|${d.id || ''}`;
  const modelsFor = (d) => modelCache[cacheKey(d)] || [];
  function connEditor() {
    const d = draft; const list = modelsFor(d);
    const q = (d.model || '').toLowerCase();
    const shown = list.filter((m) => !q || m.id.toLowerCase().includes(q) || (m.name || '').toLowerCase().includes(q)).slice(0, 60);
    const folders = [...new Set(conns.list.map((c) => c.folder).filter(Boolean))];
    const cur = conns.list.find((c) => c.id === d.id);
    return `<div class="conn-edit">
      <div class="two"><label class="mk-field"><span class="lbl">이름</span><input class="field" data-cf="name" value="${esc(d.name)}" maxlength="40" placeholder="예: 제미니 4"></label>
        <label class="mk-field"><span class="lbl">폴더</span><input class="field" data-cf="folder" value="${esc(d.folder)}" list="connFolders" maxlength="30" placeholder="비우면 미분류"><datalist id="connFolders">${folders.map((f) => `<option value="${esc(f)}">`).join('')}</datalist></label></div>
      <label class="mk-field"><span class="lbl">프로바이더</span><select class="field" data-cf="provider">${Object.entries(conns.providers).map(([k, l]) => `<option value="${k}" ${d.provider === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      ${d.provider === 'openai' ? `<label class="mk-field"><span class="lbl">주소</span><small>/chat/completions 앞까지. 예: https://api.deepseek.com/v1 , http://localhost:11434/v1</small><input class="field mono" data-cf="base_url" value="${esc(d.base_url)}" placeholder="https://…/v1"></label>` : ''}
      <label class="mk-field"><span class="lbl">API 키</span><small>${cur?.key_set ? `저장된 키 ${esc(cur.key_hint)} · 비워 두면 그대로 둬요` : d.provider === 'openrouter' ? (conns.env_key ? '비워 두면 서버 .env 의 키를 써요' : '서버 .env 에 키가 없어요. 여기에 넣어 주세요') : '필요 없는 곳(로컬 모델 등)은 비워 두세요'}</small>
        <input class="field" type="password" data-cf="api_key" value="${esc(d.api_key || '')}" autocomplete="new-password" placeholder="${cur?.key_set ? esc(cur.key_hint) : 'sk-…'}"></label>
      ${cur?.key_set ? `<label class="row" style="gap:8px;font-size:13px"><input type="checkbox" data-cf="clear_key" ${d.clear_key ? 'checked' : ''}> 저장된 키 지우기</label>` : ''}
      <div class="mk-field"><span class="lbl">모델</span><small>${list.length ? `${list.length}개 중에서 찾기` : '↻ 를 눌러 모델 목록을 불러오거나 이름을 직접 적어요'}</small>
        <div class="combo"><input class="field" data-cf="model" value="${esc(d.model)}" placeholder="예: google/gemini-3.5-flash" autocomplete="off" role="combobox" aria-expanded="${modelOpen && shown.length > 0}" aria-controls="modelPick">
          <button type="button" class="btn" data-cmodels aria-label="모델 목록 불러오기">↻</button></div>
        ${modelOpen && (shown.length || q.includes('/')) ? `<div class="combo-list" id="modelPick" role="listbox">${q.includes('/') && !list.some((m) => m.id.toLowerCase() === q) ? `<button type="button" role="option" data-pickm="${esc(d.model.trim())}" class="combo-free"><b>✏️ 적은 그대로 쓰기</b><span>${esc(d.model.trim())} · 목록엔 없지만 주소로 부르면 되는 모델도 있어요</span></button>` : ''}${shown.map((m) => `<button type="button" role="option" data-pickm="${esc(m.id)}"><b>${esc(m.name || m.id)}</b><span>${esc(m.id)}${price(m) ? ` · ${esc(price(m))}` : ''}</span></button>`).join('')}</div>` : ''}
        ${price(list.find((m) => m.id === d.model)) ? `<span class="model-price">${esc(price(list.find((m) => m.id === d.model)))}</span>` : ''}</div>
      ${d.provider === 'openrouter' ? `<div class="mk-field"><span class="lbl">공급자 순서 (이 연결만)</span><small>비우면 아래 「공급자 지정」의 순서를 따라요</small>${providerBox('c')}</div>` : ''}
      <label class="mk-field"><span class="lbl">추론 세기</span><small>생각하는 모델에서만. 비우면 「생성」 탭의 값</small><select class="field" data-cf="reasoning_effort">${REASON.map(([v, l]) => `<option value="${v}" ${d.reasoning_effort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn primary" data-csave>저장</button><button type="button" class="btn" data-ccancel>취소</button></div>
    </div>`;
  }
  function connGroups() {
    const groups = {};
    for (const c of conns.list) (groups[c.folder || '미분류'] ||= []).push(c);
    const keys = Object.keys(groups); const named = keys.filter((f) => f !== '미분류');
    return Object.entries(groups).map(([f, list]) => `<div class="conn-group"><div class="conn-folder"><span>${esc(f)}</span>${f !== '미분류' && named.length > 1 ? `<span class="conn-move"><button type="button" class="icon-btn" data-fup="${esc(f)}" aria-label="${esc(f)} 폴더 위로" ${named[0] === f ? 'disabled' : ''}>▲</button><button type="button" class="icon-btn" data-fdown="${esc(f)}" aria-label="${esc(f)} 폴더 아래로" ${named[named.length - 1] === f ? 'disabled' : ''}>▼</button></span>` : ''}</div>${list.map((c) => editing === c.id ? connEditor() : `<div class="conn-row">
        <button type="button" class="radio" data-cdef="${c.id}" aria-pressed="${c.id === conns.default}" aria-label="${esc(c.name)}을 기본 연결로"></button>
        <div class="conn-info"><b>${esc(c.name)}</b><span>${esc(conns.providers[c.provider] || c.provider)} · ${esc(c.model || '모델 없음')}</span><span>${c.key_set ? `키 ${esc(c.key_hint)}` : c.provider === 'openrouter' ? (conns.env_key ? '서버 키 사용' : '키 없음') : '키 없음'}${c.reasoning_effort ? ` · 추론 ${esc(c.reasoning_effort)}` : ''}</span></div>
        <span class="conn-move"><button type="button" class="icon-btn" data-cup="${c.id}" aria-label="${esc(c.name)} 위로" ${list[0] === c ? 'disabled' : ''}>▲</button><button type="button" class="icon-btn" data-cdown="${c.id}" aria-label="${esc(c.name)} 아래로" ${list[list.length - 1] === c ? 'disabled' : ''}>▼</button></span>
        <button type="button" class="txt-btn" data-cedit="${c.id}">편집</button><button type="button" class="txt-btn gray" data-cdup="${c.id}">복제</button><button type="button" class="icon-btn" data-cdel2="${c.id}" aria-label="${esc(c.name)} 지우기" ${conns.list.length < 2 ? 'disabled' : ''}>${ICON.trash}</button></div>`).join('')}</div>`).join('');
  }
  const auxSel = (key, label) => {
    const v = s[key] || '';
    const legacy = v && !conns.list.some((c) => c.id === v);
    return `<label class="mk-field"><span class="lbl">${label}</span><select class="field" data-sel="${key}"><option value="">대화 연결 따르기</option>${conns.list.map((c) => `<option value="${c.id}" ${v === c.id ? 'selected' : ''}>${esc(c.name)} · ${esc(c.model)}</option>`).join('')}${legacy ? `<option value="${esc(v)}" selected>${esc(v)} (예전 설정)</option>` : ''}</select></label>`;
  };
  // ---------- 공급자 고르기 (전체 설정용 g / 연결 편집용 c) ----------
  let provs = [];               // 오픈라우터 공급자 전체 목록
  const endpoints = {};         // 모델 → 그 모델을 돌리는 공급자들
  const epModel = { g: '', c: '' };
  const pvQuery = { g: null, c: null, i: null }; // 열려 있는 검색어 (null = 닫힘)
  // 고를 수 있는 공급자: 오픈라우터 공급자 목록 + 불러온 모델별 공급자의 세부 이름(…/global, …/flex 등)
  function pvChoices() {
    const map = new Map(provs.map((p) => [p.slug, p.name]));
    for (const list of Object.values(endpoints)) for (const e of list || []) if (e.tag && !map.has(e.tag)) {
      const [base, ...rest] = e.tag.split('/');
      map.set(e.tag, `${map.get(base) || e.name}${rest.length ? ` — ${rest.map((x) => x[0].toUpperCase() + x.slice(1)).join(' / ')}` : ''}`);
    }
    return [...map.entries()].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.slug.localeCompare(b.slug));
  }
  const pvList = (t) => (t === 'i' ? (s.provider_ignore || []) : t === 'g' ? (s.provider_order || []) : (draft?.provider_order || []));
  function pvInput(t, ph) {
    const order = pvList(t); const q = pvQuery[t];
    const shown = q == null ? [] : pvChoices().filter((p) => !order.includes(p.slug) && (!q || p.slug.includes(q.toLowerCase()) || p.name.toLowerCase().includes(q.toLowerCase()))).slice(0, 40);
    return `<div class="mk-tags">${order.map((x, i) => `<span>${t === 'i' ? '' : `${i + 1}. `}${esc(x)}${i && t !== 'i' ? `<button type="button" data-pv-up="${t}:${i}" aria-label="${esc(x)} 앞으로">↑</button>` : ''}<button type="button" data-pv-del="${t}:${i}" aria-label="${esc(x)} 빼기">×</button></span>`).join('')}
        <input data-pv-in="${t}" value="${esc(q || '')}" placeholder="${order.length ? '' : esc(ph)}" aria-label="공급자 검색" autocomplete="off" role="combobox" aria-expanded="${shown.length > 0}"></div>
      ${shown.length ? `<div class="combo-list pv-drop" role="listbox">${shown.map((p) => `<button type="button" role="option" data-pv-add="${t}:${esc(p.slug)}"><b>${esc(p.name)}</b><span>${esc(p.slug)}</span></button>`).join('')}</div>` : ''}`;
  }
  const fmt1M = (v) => (v == null ? '—' : `$${(v * 1e6).toFixed(v * 1e6 < 1 ? 3 : 2)}`);
  function providerBox(t) {
    const order = t === 'g' ? (s.provider_order || []) : (draft?.provider_order || []);
    const model = t === 'g' ? (epModel.g || (conns.list.find((c) => c.id === conns.default) || conns.list[0])?.model || '') : (draft?.model || '');
    const eps = endpoints[model];
    const orConns = conns.list.filter((c) => c.provider === 'openrouter');
    return `<div class="pv-box">
      ${pvInput(t, '공급자 검색 (예: google)')}
      <div class="pv-head">${t === 'g' ? `<label style="flex:1"><span class="sr">모델</span><select class="field" data-pv-model>${orConns.map((c) => `<option value="${esc(c.model)}" ${c.model === model ? 'selected' : ''}>${esc(c.name)} · ${esc(c.model)}</option>`).join('')}</select></label>` : `<span class="muted" style="flex:1;font-size:12px">${esc(model || '모델을 먼저 골라 주세요')}</span>`}
        <button type="button" class="btn" data-pv-load="${t}" ${model ? '' : 'disabled'}>이 모델의 공급자 보기</button></div>
      ${eps ? (eps.length ? `<div class="pv-list">${eps.map((e) => `<div class="pv-item">
          <div class="pv-name"><b>${esc(e.name)}</b><span>${esc(e.tag)}${e.quantization && e.quantization !== 'unknown' ? ` · ${esc(e.quantization)}` : ''}${e.context ? ` · ${Math.round(e.context / 1000)}K` : ''}</span>
            <span>입력 ${fmt1M(e.prompt)} · 캐시 ${e.cache_read == null ? '<b class="pv-warn">없음</b>' : fmt1M(e.cache_read)} · 출력 ${fmt1M(e.completion)} /1M</span>
            ${e.uptime != null || e.latency != null ? `<span>${e.uptime != null ? `가동률 ${Math.round(e.uptime)}%` : ''}${e.latency != null ? ` · 첫 글자 ${(e.latency / 1000).toFixed(1)}초` : ''}${e.throughput != null ? ` · ${Math.round(e.throughput)} tok/s` : ''}</span>` : ''}</div>
          <button type="button" class="btn" data-pv-add="${t}:${esc(e.tag)}" ${order.includes(e.tag) ? 'disabled' : ''}>${order.includes(e.tag) ? '추가됨' : '+ 추가'}</button></div>`).join('')}</div>
          <p class="muted" style="margin:0;font-size:12px">캐시 단가가 「없음」인 곳은 캐시가 안 되거나 할인이 없어요. 캐시를 쓰려면 캐시 단가가 있는 곳을 앞에 두세요.</p>` : '<p class="muted" style="margin:0;font-size:13px">이 모델을 돌리는 공급자를 찾지 못했어요.</p>') : ''}
    </div>`;
  }
  const pvOrder = (t) => [...pvList(t)];
  const pvSet = (t, arr) => { if (t === 'i') set('provider_ignore', arr); else if (t === 'g') set('provider_order', arr); else draft.provider_order = arr; pvQuery[t] = null; draw(); };

  async function loadModels() {
    const d = draft; const key = cacheKey(d);
    try { modelCache[key] = await api('/api/connections/models', { method: 'POST', body: { id: d.id, provider: d.provider, base_url: d.base_url, api_key: d.api_key || undefined } }); modelOpen = true; }
    catch (err) { toast(err.message); }
    draw(); document.querySelector('[data-cf="model"]')?.focus();
  }
  const tabConn = () => `
    ${me.hasKey ? '' : '<div class="note" style="color:#B3261E">서버에 OPENROUTER_API_KEY가 없어요. .env 파일에 넣고 다시 켜 주세요.</div>'}
    <section class="set-card"><h2>연결</h2><p class="hint">「제미니 4」「클로드 오푸스」처럼 공급자·키·모델을 묶어 이름 붙여 저장해요. ◉ 가 기본 연결이고, 대화 화면 위쪽 버튼으로 대화마다 바꿀 수 있어요. 키는 서버에 암호화해서 저장하고 끝 4자리만 보여 줘요.</p>
      <div class="conn-list">${connGroups()}</div>
      ${editing === 'new' ? connEditor() : ''}
      ${editing ? '' : '<button class="btn" type="button" data-cnew style="align-self:flex-start">+ 새 연결</button>'}
    </section>
    <section class="set-card"><h2>보조 작업 연결</h2><p class="hint">비워 두면 그 대화에서 쓰는 연결을 그대로 따라요. 싼 모델을 골라 두면 비용을 아낄 수 있어요.</p>
      <div class="two">${auxSel('mem_model', '기억 정리')}${auxSel('community_model', '익명 커뮤니티')}${auxSel('helper_model', '도우미 숨숨이')}${auxSel('place_model', '장소 도안')}${auxSel('scene_model', '장면 → 그림 태그')}${auxSel('phone_model', '숨숨폰')}${auxSel('status_model', '상태창')}${auxSel('translate_model', '번역·병기')}${auxSel('migrate_model', '이사센터')}${auxSel('world_model', '세계 상태·세계관 공방')}</div>
      <label class="mk-field"><span class="lbl">번역할 언어</span><small>번역·병기를 켠 방에서 이 언어로 옮겨요</small><input class="field" data-text="translate_lang" value="${esc(s.translate_lang || '한국어')}" placeholder="한국어" style="max-width:220px"></label></section>
    <section class="set-card"><h2>장면 이미지 <small>NovelAI</small></h2><p class="hint">채팅에서 메시지의 🎨 버튼을 누르면 그 장면을 NAI로 그려요. 먼저 보조 모델이 장면을 영어 태그로 바꾸고(영수증에 「장면 태그」), 그 태그로 NAI가 그림을 그려요. NAI 비용은 NAI 구독·Anlas에서 나가요.</p>
      <div class="mk-field"><span class="lbl">NAI 토큰</span><small>NovelAI 웹 → 설정 → 계정 → 「Get Persistent API Token」. 암호화해서 저장하고 화면에는 끝 4자리만 보여요.</small>
        ${nai.token?.has ? `<div class="row" style="gap:8px"><span class="mono">••••${esc(nai.token.last4)}</span>${nai.token.from_env ? '<small class="muted">서버 .env의 NAI_TOKEN</small>' : '<button type="button" class="btn" data-naitok-del>지우기</button>'}</div>` : ''}
        <div class="row" style="gap:8px"><input class="field" type="password" id="naiTok" placeholder="${nai.token?.has ? '새 토큰으로 바꾸기' : 'pst-로 시작하는 토큰'}" autocomplete="off" style="flex:1"><button type="button" class="btn" data-naitok-save>저장</button></div></div>
      <div class="two">${sel('nai_model', '모델', '', (nai.models || []).map(([v, l]) => [v, l]))}${sel('nai_size', '크기', '', [['portrait', '세로 832×1216'], ['landscape', '가로 1216×832'], ['square', '정사각 1024×1024']])}</div>
      <div class="two"><label class="mk-field"><span class="lbl">스텝</span><small>28 이하 + 기본 크기면 Opus 구독은 무료 생성</small><input class="field" type="number" min="1" max="50" data-numfield="nai_steps" value="${esc(s.nai_steps ?? 28)}"></label>
        <label class="mk-field"><span class="lbl">프롬프트 따르는 정도 (CFG)</span><input class="field" type="number" min="1" max="10" step="0.1" data-numfield="nai_scale" value="${esc(s.nai_scale ?? 5)}"></label></div>
      <label class="mk-field"><span class="lbl">그림체 태그 <small>(앞에 항상 붙어요)</small></span><input class="field" data-text="nai_style" value="${esc(s.nai_style || '')}" placeholder="예: artist:xxx, watercolor, soft lighting"></label>
      <label class="mk-field"><span class="lbl">내 외모 태그</span><small>장면에 내가 나올 때 붙여요</small><input class="field" data-text="nai_user_tags" value="${esc(s.nai_user_tags || '')}" placeholder="예: 1girl, short brown hair, round glasses, hoodie"></label>
      ${sw('nai_quality', '품질 태그 붙이기', s.nai_quality_tags || '')}
      <label class="mk-field"><span class="lbl">빼고 싶은 것 (네거티브)</span><textarea class="field" rows="3" data-text="nai_negative">${esc(s.nai_negative || '')}</textarea></label>
      <p class="hint" style="margin:0">캐릭터 외모 태그는 채팅방의 🎨 장면 그리기 창에서 캐릭터마다 넣어요.</p></section>
    <section class="set-card"><h2>공급자 지정 <small>오픈라우터</small></h2><p class="hint">같은 모델도 여러 회사(공급자)가 돌려요. 공급자를 고정하면 <b>캐시가 같은 곳에 쌓여서</b> 더 잘 맞아요. 대화마다 같은 공급자로 보내는 건 기본으로 하고 있어요.</p>
      <div class="mk-field"><span class="lbl">먼저 쓸 공급자</span><small>순서대로 시도해요. 연결 편집에서 연결마다 따로 정하면 그쪽이 먼저예요.</small>${providerBox('g')}</div>
      ${sw('provider_fallbacks', '다른 공급자로 넘어가도 됨', '끄면 위 목록에 있는 공급자만 써요 (실패하면 오류)')}
      <div class="mk-field"><span class="lbl">제외할 공급자</span><small>여기 넣은 곳으로는 절대 보내지 않아요</small>${pvInput('i', '제외할 공급자 검색')}</div>
      <div class="mk-field"><span class="lbl">양자화 수준</span><small>고른 양자화로 돌리는 공급자만 써요. 아무것도 안 고르면 상관없음</small>
        <div class="tone-chips">${['int4', 'int8', 'fp4', 'fp6', 'fp8', 'fp16', 'bf16', 'fp32', 'unknown'].map((q) => `<button type="button" class="chip" data-quant="${q}" aria-pressed="${(s.provider_quantizations || []).includes(q)}">${q === 'unknown' ? '모름(표기 없음)' : q}</button>`).join('')}</div></div>
      ${sel('provider_sort', '정렬 기준', '공급자 목록이 비어 있을 때 고르는 방법', [['', '오픈라우터에 맡기기'], ['price', '싼 곳'], ['throughput', '빠른 곳 (처리량)'], ['latency', '첫 글자가 빨리 오는 곳']])}
      ${sel('provider_data_collection', '데이터 학습', '', [['', '상관없음'], ['deny', '내 대화로 학습하는 공급자는 빼기']])}
    </section>
    <section class="set-card"><h2>임베딩 <small>뜻으로 찾기</small></h2><p class="hint">켜면 키워드가 안 걸려도 <b>뜻이 비슷한 로어북 항목</b>을 찾아 넣어요. 기억 넣기 방식을 「관련 있는 것만」으로 하면 기억도 뜻으로 골라요. 찾은 내용은 마지막 메시지 쪽에 붙어서 캐시를 깨지 않아요. 임베딩 비용도 영수증에 남아요.</p>
      ${sw('embed_on', '임베딩 쓰기', '')}
      <div class="mk-field"><span class="lbl">임베딩 모델</span><small>${embModels.length ? `${embModels.length}개 중에서 찾기 (한국어는 다국어 모델이 좋아요)` : '↻ 를 눌러 오픈라우터 임베딩 모델을 불러와요'}</small>
        <div class="combo"><input class="field" data-emb value="${esc(s.embed_model || '')}" placeholder="openai/text-embedding-3-small" autocomplete="off" role="combobox" aria-expanded="${embQuery != null}">
          <button type="button" class="btn" data-embload aria-label="임베딩 모델 목록 불러오기">↻</button></div>
        ${(() => { if (embQuery == null || !embModels.length) return ''; const q = embQuery.toLowerCase(); const shown = embModels.filter((m) => !q || m.id.toLowerCase().includes(q) || (m.name || '').toLowerCase().includes(q)).slice(0, 50);
          return shown.length ? `<div class="combo-list" role="listbox">${shown.map((m) => `<button type="button" role="option" data-embpick="${esc(m.id)}"><b>${esc(m.name || m.id)}</b><span>${esc(m.id)}${m.prompt ? ` · $${(m.prompt * 1e6).toFixed(3)} /1M` : ''}${m.context ? ` · ${Math.round(m.context / 1000)}K` : ''}</span></button>`).join('')}</div>` : ''; })()}
        ${embQuery == null && s.embed_model && embModels.length && !embModels.some((m) => m.id === s.embed_model) ? '<span class="pv-warn" style="font-size:12px">목록에 없는 이름이에요. 철자를 확인해 주세요.</span>' : ''}</div>
      ${sw('embed_lore', '로어북 항목 찾기', '키워드로 안 걸린 항목 중 비슷한 것을 더해요')}
      ${sw('embed_memory', '기억 고르기', '「기억」 화면에서 넣기 방식을 「관련 있는 것만」으로 했을 때')}
      ${slider('embed_top_k', '최대 개수', '한 번에 찾아 넣을 최대 항목 수', 1, 20, 1, 4)}
      ${slider('embed_threshold', '비슷함 기준', '이 값보다 비슷한 것만 (높을수록 깐깐)', 0, 1, 0.01, 0.35)}
      ${slider('embed_query_depth', '찾을 때 볼 메시지', '최근 몇 개 메시지의 뜻으로 찾을지', 1, 10, 1, 3)}
      <div class="row" style="gap:10px;flex-wrap:wrap"><button class="btn" type="button" data-embed-build>로어북 미리 임베딩하기</button><span class="muted" id="embedStat" style="font-size:12px"></span></div>
    </section>
    <section class="set-card"><h2>영수증</h2>
      <p class="hint">금액은 <b>오픈라우터 실시간 단가</b>(입력·캐시·출력·추론)로 계산해요. flex로 돌린 모델은 영수증의 「오픈라우터 실시간 단가」를 펼쳐서 「이 모델을 flex로 계산」을 켜면 할인돼요.</p>
      ${sw('fx_auto', '실시간 환율 쓰기', '1시간마다 USD→KRW 환율을 새로 받아요 (frankfurter, 안 되면 ExchangeRate-API)')}
      <div class="row" style="gap:8px"><span class="muted" style="font-size:13px" id="fxNow">지금 환율 불러오는 중…</span></div>
      <label class="mk-field"><span class="lbl">직접 입력 환율</span><small>실시간 환율을 끄거나 못 받아올 때 써요</small><input class="field" type="number" min="100" step="1" data-numfield="krw_rate" value="${esc(s.krw_rate)}" style="max-width:160px"></label>
      <label class="mk-field"><span class="lbl">Flex 할인율 (%)</span><small>flex로 계산하는 모델에 적용돼요</small><input class="field" type="number" min="0" max="100" step="any" data-numfield="flex_pct" value="${esc(s.flex_pct ?? 50)}" style="max-width:160px"></label>
      ${Object.keys(s.flex_models || {}).length ? `<div class="mk-field"><span class="lbl">flex로 계산하는 모델</span>${chipsFlex()}</div>` : ''}
      <a class="btn" href="#/receipts" style="align-self:flex-start;display:inline-flex;align-items:center;gap:6px;text-decoration:none">${ICON.receipt}영수증 보기</a></section>
    ${saveBar()}`;

  // ---------- 탭: 생성 ----------
  const tabGen = () => `
    <section class="set-card"><h2>프리셋</h2><p class="hint">생성 설정·시스템 프롬프트·프롬프트 블록·문체를 한 묶음으로 저장해 두고 바꿔 끼워요.</p>
      <div class="preset-bar"><label style="flex:1"><span class="sr">프리셋</span><select class="field" id="presetSel"><option value="">프리셋 고르기…</option>${presets.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
        <button class="btn" type="button" data-pset="apply">불러오기</button><button class="btn" type="button" data-pset="overwrite">지금 값으로 덮어쓰기</button><button class="btn" type="button" data-pset="del">지우기</button></div>
      <div class="preset-bar"><label style="flex:1"><span class="sr">새 프리셋 이름</span><input class="field" id="presetName" placeholder="새 프리셋 이름 (예: 제미니 소설용)"></label><button class="btn" type="button" data-pset="new">지금 값으로 새로 저장</button></div>
    </section>
    <section class="set-card"><h2>샘플러</h2><p class="hint">모르면 기본값 그대로 두세요. 지원하지 않는 모델에서는 오픈라우터가 무시해요. 이 값들은 캐시에 영향을 주지 않아요.</p>
      ${slider('temperature', '온도', '높을수록 엉뚱하고 다양해요', 0, 2, 0.05, 1)}
      ${slider('top_p', 'Top P', '확률 상위 몇 %의 단어 중에서 고를지', 0, 1, 0.01, 1)}
      ${slider('top_k', 'Top K', '상위 몇 개의 단어 중에서 고를지 (0 = 끔)', 0, 200, 1, 0)}
      ${slider('min_p', 'Min P', '가장 그럴듯한 단어 대비 이 비율보다 낮은 단어는 버려요', 0, 1, 0.01, 0)}
      ${slider('top_a', 'Top A', 'Min P와 비슷하지만 제곱 기준', 0, 1, 0.01, 0)}
      ${slider('repetition_penalty', '반복 페널티', '같은 말 되풀이를 줄여요 (1 = 끔)', 0.5, 2, 0.01, 1)}
      ${slider('frequency_penalty', '빈도 페널티', '자주 나온 단어일수록 덜 쓰게', -2, 2, 0.05, 0)}
      ${slider('presence_penalty', '존재 페널티', '한 번이라도 나온 단어를 덜 쓰게 (새 화제로)', -2, 2, 0.05, 0)}
    </section>
    <section class="set-card"><h2>길이 · 기타</h2>
      <div class="two">
        <label class="mk-field"><span class="lbl">답변 최대 토큰</span><input class="field" type="number" min="64" max="32000" data-numfield="max_tokens" value="${esc(s.max_tokens)}"></label>
        <label class="mk-field"><span class="lbl">시드</span><small>같은 시드면 비슷한 답 (비우면 무작위)</small><input class="field" data-text="seed" value="${esc(s.seed ?? '')}" inputmode="numeric" placeholder="비우면 무작위"></label>
      </div>
    </section>
    <section class="set-card"><h2>출력량</h2><p class="hint">답변 본문을 몇 자로 쓸지 정해요. JSX·HTML 코드와 마크다운 기호(*, #, > 등)는 세지 않고, 서술과 대사만 세요. 답변마다 아래쪽에 실제 글자 수가 보여요.</p>
      ${sw('stream_show', '쓰는 동안 실시간으로 보여주기', '끄면 답변을 다 쓴 뒤 한 번에 보여줘요. 번역·병기를 켠 방에서는 번역까지 끝난 뒤에 보여줘요')}
      ${sw('out_len_on', '출력량 지시 켜기', '켜면 프롬프트 맨 끝에 글자 수 범위를 붙여요 (캐시는 거의 그대로예요)')}
      <div class="two">
        <label class="mk-field"><span class="lbl">최소 글자 수</span><input class="field" type="number" min="0" max="20000" step="100" data-numfield="out_len_min" value="${esc(s.out_len_min ?? 1500)}"></label>
        <label class="mk-field"><span class="lbl">최대 글자 수</span><input class="field" type="number" min="100" max="20000" step="100" data-numfield="out_len_max" value="${esc(s.out_len_max ?? 2000)}"></label>
      </div>
      ${sw('out_len_spaces', '공백 포함해서 세기', '끄면 띄어쓰기를 빼고 세요')}
      <p class="hint" style="margin:0">「답변 최대 토큰」이 모자라면 중간에 끊겨요. 한국어는 대략 글자 수의 1.5배에 JSX 몫을 더해 잡으시면 안전해요${Number(s.max_tokens) < (Number(s.out_len_max) || 0) * 1.5 ? ` — <b>지금 ${esc(s.max_tokens)}토큰은 최대 ${esc(s.out_len_max)}자엔 모자랄 수 있어요</b>` : ''}.</p>
    </section>
    <section class="set-card"><h2>정지 문자열</h2>
      ${chipsInput('stop', '정지 문자열', '이 글자가 나오면 답변을 멈춰요 (최대 4개). 예: {{user}}:', '문자열 + Enter')}
    </section>
    <section class="set-card"><h2>추론 (생각하는 모델)</h2><p class="hint">Gemini 2.5 Pro, Claude, o-시리즈처럼 답하기 전에 생각하는 모델에서 써요.</p>
      ${sel('reasoning_effort', '생각 세기', '', [['', '모델 기본값'], ['minimal', '최소'], ['low', '낮게'], ['medium', '보통'], ['high', '높게']])}
      ${slider('reasoning_max_tokens', '생각 최대 토큰', '0이면 위의 세기를 따라요. 정하면 세기 대신 이 값을 써요', 0, 32000, 256, 0)}
      ${sw('reasoning_exclude', '생각 과정은 받지 않기', '끄면 생각 과정을 받아서 답변 위에 접힌 상자로 보여 줘요 (생각 토큰은 똑같이 청구돼요)')}
      ${sw('reasoning_collapsed', '생각 상자 접어 두기', '끄면 펼친 채로 보여요')}
      <p class="hint" style="margin:0">연결마다 다른 생각 세기를 쓰려면 「연결」 탭에서 연결을 편집하세요. 생각 과정은 다음 턴에 다시 보내지 않아서 캐시에 영향이 없어요.</p>
    </section>
    ${saveBar()}`;

  // ---------- 탭: 프롬프트 ----------
  const BLOCK_LABEL = { system: ['시스템 프롬프트', '카드에 없으면 아래 기본 시스템 프롬프트'], nsfw: ['성인 콘텐츠 지침', '아래 「지침 칸」의 첫 번째 칸'], style: ['문체', '「문체」 탭에서 고른 지시문'], char: ['캐릭터 설정', '설정·성격·상황'], user_role: ['유저 역할', '카드의 유저 역할'], lore: ['세계관 (항상 켜진 로어)', '키워드 없이 늘 들어가는 로어북 항목'], persona: ['페르소나', '내 페르소나 설명'], examples: ['대화 예시', '카드의 대화 예시'] };
  const blocks = () => {
    let b = (s.prompt_blocks?.length ? s.prompt_blocks : Object.keys(BLOCK_LABEL).map((id) => ({ id, on: true }))).map((x) => ({ ...x }));
    for (const id of Object.keys(BLOCK_LABEL)) if (!b.some((x) => x.id === id)) b.splice(id === 'style' || id === 'nsfw' ? 1 : b.length, 0, { id, on: true });
    for (const c of s.custom_blocks || []) if ((c.where || 'front') === 'front' && !b.some((x) => x.id === `custom:${c.id}`)) b.push({ id: `custom:${c.id}`, on: true });
    b = b.filter((x) => BLOCK_LABEL[x.id] || (s.custom_blocks || []).some((c) => `custom:${c.id}` === x.id && (c.where || 'front') === 'front'));
    return b;
  };
  const customOf = (bid) => (s.custom_blocks || []).find((c) => `custom:${c.id}` === bid);
  const tabPrompt = () => {
    const b = blocks();
    const tails = (s.custom_blocks || []).filter((c) => c.where === 'tail');
    return `
    <section class="set-card"><h2>기본 시스템 프롬프트</h2><p class="hint">카드에 시스템 프롬프트가 없을 때 써요. {{char}}, {{user}}를 쓸 수 있어요. 시간·랜덤 값처럼 매번 바뀌는 글자는 넣지 마세요.</p>
      <label><span class="sr">기본 시스템 프롬프트</span><textarea class="field" rows="6" data-text="system_prompt">${esc(s.system_prompt)}</textarea></label></section>
    <section class="set-card"><h2>프롬프트 관리자</h2><p class="hint">모델에게 보내는 <b>앞쪽 고정 블록</b>의 순서예요. 이 부분이 매번 같아야 캐시가 맞아요. 순서를 바꾸거나 끄면 다음 답변 한 번은 캐시가 처음부터 쌓여요.</p>
      <ol class="blocks">${b.map((x, i) => { const c = customOf(x.id); const [name, desc] = c ? [c.name || '내 블록', '내가 만든 블록 · 앞쪽'] : BLOCK_LABEL[x.id]; return `<li class="${x.on === false ? 'off' : ''}">
        <span class="bnum">${i + 1}</span><div class="bname"><b>${esc(name)}</b><small>${desc}</small></div>
        <button type="button" class="icon-btn" data-bmove="${i}:-1" aria-label="${esc(name)} 위로" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="icon-btn" data-bmove="${i}:1" aria-label="${esc(name)} 아래로" ${i === b.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="switch" data-bon="${i}" aria-pressed="${x.on !== false}" aria-label="${esc(name)} 켜기"></button></li>`; }).join('')}</ol>
      <div class="blocks-tail"><b>그다음</b> 대화 기록 → <b>마지막 내 메시지</b> 안에 로어(키워드)·기억·펫·기록 뒤 지침·뒤쪽 블록이 붙어요. 이쪽은 매번 바뀌어도 캐시를 깨지 않아요.</div>
    </section>
    <section class="set-card"><h2>지침 칸</h2><p class="hint">실리태번의 NSFW·탈옥 칸처럼 쓰는 두 칸이에요. 내용은 직접 채워 주세요. 모델·공급자의 이용 정책은 여전히 적용돼요.</p>
      <label class="mk-field"><span class="lbl">① 성인 콘텐츠 지침</span><small>앞쪽 고정 블록에 들어가요 (캐시 안전). 위 목록에서 위치를 옮기거나 끌 수 있어요</small><textarea class="field" rows="4" data-text="nsfw_prompt">${esc(s.nsfw_prompt || '')}</textarea></label>
      <div class="mk-field"><div class="row"><div class="lab"><span class="lbl">② 마지막 지침</span><small>매 턴 마지막 내 메시지의 맨 끝에 붙어요. 모델이 가장 마지막에 읽어요</small></div><button type="button" class="switch" data-sw="jailbreak_on" aria-pressed="${s.jailbreak_on !== false}" aria-label="마지막 지침 켜기"></button></div>
        <label><span class="sr">마지막 지침</span><textarea class="field" rows="4" data-text="jailbreak_prompt">${esc(s.jailbreak_prompt || '')}</textarea></label></div>
    </section>
    <section class="set-card"><h2>내가 만든 블록</h2><p class="hint">원하는 지시문을 블록으로 넣어요. <b>앞쪽</b>은 고정 블록 사이에(캐시 안전, 자주 바꾸지 않을 것), <b>뒤쪽</b>은 매 턴 마지막 메시지에 붙어요(탈옥·리마인더 같은 것).</p>
      ${(s.custom_blocks || []).map((c) => `<div class="cblock" data-cid="${c.id}">
        <div class="row"><input class="field" data-cname="${c.id}" value="${esc(c.name || '')}" placeholder="블록 이름" aria-label="블록 이름" style="flex:1">
          <select class="field" data-cwhere="${c.id}" style="width:auto" aria-label="위치"><option value="front" ${(c.where || 'front') === 'front' ? 'selected' : ''}>앞쪽 (고정)</option><option value="tail" ${c.where === 'tail' ? 'selected' : ''}>뒤쪽 (매 턴)</option></select>
          <button type="button" class="switch" data-con="${c.id}" aria-pressed="${c.on !== false}" aria-label="블록 켜기"></button>
          <button type="button" class="icon-btn" data-cdel="${c.id}" aria-label="블록 지우기">${ICON.trash}</button></div>
        <textarea class="field" rows="4" data-ccontent="${c.id}" placeholder="지시문 ({{char}}, {{user}} 사용 가능)">${esc(c.content || '')}</textarea></div>`).join('') || '<p class="muted" style="margin:0;font-size:13px">아직 없어요.</p>'}
      <button class="btn" type="button" data-cadd style="align-self:flex-start">+ 블록 추가</button>
      ${tails.length ? `<p class="muted" style="margin:0;font-size:12px">뒤쪽 블록 ${tails.length}개는 매 턴 마지막 메시지에 붙어요.</p>` : ''}
    </section>
    ${(() => { const V = scanPromptVars(s); const pv = s.prompt_vars || {}; const keys = Object.keys(V); return `<section class="set-card"><h2>모드 변수</h2><p class="hint">루미버스·실리태번식 조건 매크로를 쓸 수 있어요: <code>{{#if .cfg_이름 == 값}} … {{else}} … {{/if}}</code>, <code>{{// 주석}}</code>, <code>{{trim}}</code>. 프롬프트에 쓰인 변수를 찾아서 아래에 고르는 칸으로 보여 줘요. 대화방마다 다르게 고르려면 채팅방 ⋯ → 「문체 모드」.</p>
      ${keys.length ? keys.map((k) => `<div class="mk-field"><span class="lbl">${esc(varLabel(k))} <small class="mono muted">${esc(k)}</small></span><div class="tone-chips">
        <button type="button" class="chip" data-gpv="${esc(k)}" data-gpvv="" aria-pressed="${!pv[k]}">꺼짐</button>
        ${(V[k].length ? V[k] : ['1']).map((v) => `<button type="button" class="chip" data-gpv="${esc(k)}" data-gpvv="${esc(v)}" aria-pressed="${pv[k] === v}">${esc(v === '1' && !V[k].length ? '켜기' : v)}</button>`).join('')}</div></div>`).join('')
        : '<p class="muted" style="margin:0;font-size:13px">아직 프롬프트에 모드 변수가 없어요.</p>'}
      <button type="button" class="btn" data-pvrescan style="align-self:flex-start">변수 다시 찾기</button></section>`; })()}
    <section class="set-card"><h2>대화 기록</h2>
      <div class="two">
        <label class="mk-field"><span class="lbl">기록 글자 한도</span><small>넘으면 오래된 기록을 묶음으로 잘라요</small><input class="field" type="number" min="4000" step="1000" data-numfield="context_chars" value="${esc(s.context_chars)}"></label>
        <label class="mk-field"><span class="lbl">한 번에 자를 메시지 수</span><small>클수록 캐시가 오래 유지돼요</small><input class="field" type="number" min="1" max="200" data-numfield="trim_chunk" value="${esc(s.trim_chunk)}"></label>
        <label class="mk-field"><span class="lbl">그룹 대화: 한 번에 말하는 최대 인원</span><small>내가 여러 명을 부르거나 대답 속에서 다른 멤버를 부르면 이 수만큼 이어서 말해요. 1이면 한 명씩만.</small><input class="field" type="number" min="1" max="6" data-numfield="group_chain" value="${esc(s.group_chain ?? 2)}"></label>
      </div>
      <div class="two">
        <label class="mk-field"><span class="lbl">로어 키워드 검사 깊이</span><small>최근 몇 개 메시지에서 키워드를 찾을지</small><input class="field" type="number" min="1" max="50" data-numfield="lore_scan_depth" value="${esc(s.lore_scan_depth)}"></label>
        <label class="mk-field"><span class="lbl">로어 글자 예산</span><small>키워드로 켜진 항목에 쓸 최대 글자 수</small><input class="field" type="number" min="500" step="500" data-numfield="lore_budget" value="${esc(s.lore_budget)}"></label>
      </div></section>
    <section class="set-card"><h2>미리보기</h2><p class="hint">가장 최근 대화에 지금 설정으로 보낼 프롬프트를 그대로 보여 줘요. (저장한 설정 기준)</p>
      <button class="btn" type="button" data-preview style="align-self:flex-start">프롬프트 미리보기</button><div id="previewBox"></div></section>
    ${saveBar()}`;
  };

  // ---------- 탭: 문체 ----------
  const TONES = ['담백한', '서정적인', '유머러스한', '하드보일드', '몽환적인', '긴장감 있는', '따뜻한', '냉소적인', '고전 문학풍', '웹소설풍', '시적인', '건조한'];
  const st = () => ({ on: false, tones: [], ...(s.style || {}) });
  const radio = (key, label, opts) => `<div class="mk-field"><span class="lbl">${label}</span><div class="seg wrap" role="group" aria-label="${label}">${[['', '정하지 않음'], ...opts].map(([v, l]) => `<button type="button" data-st="${key}" data-v="${v}" aria-pressed="${(st()[key] || '') === v}">${l}</button>`).join('')}</div></div>`;
  const tabStyle = () => `
    <section class="set-card"><div class="row"><div class="lab"><b style="font-size:17px">문체 지시 쓰기</b><small>켜면 아래에서 고른 대로 지시문을 만들어 앞쪽 고정 블록에 넣어요 (캐시 안전)</small></div><button type="button" class="switch" data-ston aria-pressed="${!!st().on}" aria-label="문체 지시 켜기"></button></div></section>
    <section class="set-card ${st().on ? '' : 'dim'}"><h2>기본 꼴</h2>
      ${radio('pov', '시점', [['third', '3인칭'], ['first', '1인칭 (캐릭터)'], ['second', '2인칭 (너/당신)']])}
      ${radio('tense', '시제', [['past', '과거형'], ['present', '현재형']])}
      ${radio('quote', '대사 표기', [['double', '"큰따옴표"'], ['corner', '「낫표」'], ['dash', '― 줄표']])}
      ${radio('action', '행동 묘사', [['star', '*별표*'], ['plain', '일반 문장']])}
      ${radio('length', '답변 길이', [['short', '짧게 1~2문단'], ['medium', '보통 3~5문단'], ['long', '길게 6문단+']])}
      ${radio('balance', '대사와 묘사', [['dialogue', '대사 위주'], ['balanced', '고르게'], ['prose', '묘사 위주']])}
    </section>
    <section class="set-card ${st().on ? '' : 'dim'}"><h2>분위기</h2><p class="hint">여러 개 골라도 돼요.</p>
      <div class="tone-chips">${TONES.map((t) => `<button type="button" class="chip" data-tone="${esc(t)}" aria-pressed="${st().tones.includes(t)}">${t}</button>`).join('')}</div>
      <label class="mk-field"><span class="lbl">직접 추가</span><input class="field" id="toneIn" placeholder="분위기 + Enter (예: 느와르)"></label></section>
    <section class="set-card ${st().on ? '' : 'dim'}"><h2>더 자세히</h2>
      <label class="mk-field"><span class="lbl">피할 표현</span><small>예: 갑자기, 순간, 마치 ~처럼 남발, 영어 섞기</small><textarea class="field" rows="2" data-sttext="avoid">${esc(st().avoid || '')}</textarea></label>
      <label class="mk-field"><span class="lbl">문체 예시</span><small>이런 느낌으로 써 달라는 예시 문단. 내용은 따라 하지 않고 문체만 따라요</small><textarea class="field" rows="5" data-sttext="sample">${esc(st().sample || '')}</textarea></label>
      <label class="mk-field"><span class="lbl">자유 지침</span><textarea class="field" rows="3" data-sttext="extra" placeholder="예: 감각 묘사(소리·냄새·온도)를 한 문단에 하나씩 넣는다.">${esc(st().extra || '')}</textarea></label></section>
    <section class="set-card"><h2>만들어지는 지시문</h2><pre class="code" id="stylePreview" style="white-space:pre-wrap"></pre></section>
    ${saveBar()}`;
  const styleLocal = () => {
    const x = st(); if (!x.on) return '(꺼져 있어요)';
    const L = [];
    const map = { pov: { third: '3인칭 시점', first: '1인칭 시점', second: '2인칭 시점' }, tense: { past: '지문은 과거형', present: '지문은 현재형' }, quote: { double: '대사는 큰따옴표', corner: '대사는 낫표', dash: '대사는 줄표' }, action: { star: '행동 묘사는 *별표*', plain: '행동 묘사는 일반 문장' }, length: { short: '1~2문단', medium: '3~5문단', long: '6문단 이상' }, balance: { dialogue: '대사 위주', balanced: '대사와 묘사 고르게', prose: '묘사 위주' } };
    for (const k of Object.keys(map)) if (map[k][x[k]]) L.push(map[k][x[k]]);
    if (x.tones?.length) L.push(`분위기: ${x.tones.join(', ')}`);
    if (x.avoid) L.push(`피할 표현: ${x.avoid}`);
    if (x.extra) L.push(x.extra);
    if (x.sample) L.push('+ 문체 예시 문단');
    return L.length ? `# 문체\n${L.map((l) => `- ${l}`).join('\n')}` : '(아직 고른 게 없어요)';
  };

  // ---------- 탭: 페르소나 ----------
  // 페르소나: 폴더로 묶은 목록 + ▲▼ 순서 + 펼쳐서 편집
  let pedit = null;
  const pFolders = () => [...new Set(personas.list.map((p) => p.folder).filter(Boolean))];
  const pEditor = (p) => `<div class="conn-edit persona-edit">
      <div class="two"><label class="mk-field"><span class="lbl">이름</span><input class="field" data-pname="${p.id}" value="${esc(p.name)}" maxlength="40"></label>
        <label class="mk-field"><span class="lbl">폴더 <small>(비우면 미분류)</small></span><input class="field" data-pfolder="${p.id}" value="${esc(p.folder || '')}" list="pFolderList" maxlength="40" placeholder="예: 판타지, 현대"></label></div>
      <datalist id="pFolderList">${pFolders().map((f) => `<option value="${esc(f)}">`).join('')}</datalist>
      <label class="mk-field"><span class="lbl">설명</span><textarea class="field" rows="6" data-pdesc="${p.id}" placeholder="외모, 성격, 말투, 이야기 속 위치…">${esc(p.description)}</textarea></label>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn" data-pcancel>닫기</button><button type="button" class="btn primary" data-psave="${p.id}">저장</button></div></div>`;
  const tabPersona = () => {
    const groups = {};
    for (const p of personas.list) (groups[p.folder || '미분류'] ||= []).push(p);
    return `<section class="set-card"><h2>페르소나</h2><p class="hint">이야기 속 「나」예요. {{user}} 자리에 이름이 들어가고, 설명은 모델에게 보내져요. ◉ 가 기본 페르소나이고, 대화마다 다른 페르소나를 고를 수 있어요 (대화 화면 위쪽 모델 버튼). ▲▼ 로 순서를, 편집에서 폴더를 정해요.</p>
      ${Object.entries(groups).map(([f, list]) => `<div class="conn-group"><div class="conn-folder">${esc(f)}</div>${list.map((p) => (pedit === p.id ? pEditor(p) : `<div class="conn-row">
        <button type="button" class="radio" data-pdef="${p.id}" aria-pressed="${p.id === personas.default}" aria-label="${esc(p.name)}을 기본 페르소나로"></button>
        <div class="conn-info"><b>${esc(p.name)}</b><span>${esc((p.description || '설명 없음').replace(/\s+/g, ' ').slice(0, 70))}</span></div>
        <span class="conn-move"><button type="button" class="icon-btn" data-pup="${p.id}" aria-label="${esc(p.name)} 위로" ${list[0] === p ? 'disabled' : ''}>▲</button><button type="button" class="icon-btn" data-pdown="${p.id}" aria-label="${esc(p.name)} 아래로" ${list[list.length - 1] === p ? 'disabled' : ''}>▼</button></span>
        <button type="button" class="txt-btn" data-pedit="${p.id}">편집</button><button type="button" class="txt-btn gray" data-pdup="${p.id}">복제</button>
        <button type="button" class="icon-btn" data-pdel="${p.id}" aria-label="${esc(p.name)} 지우기" ${personas.list.length < 2 ? 'disabled' : ''}>${ICON.trash}</button></div>`)).join('')}</div>`).join('')}
      <button class="btn" type="button" data-padd style="align-self:flex-start">+ 새 페르소나</button></section>`;
  };

  // ---------- 탭: 정규식 ----------
  const TGT = [['input', '내 입력'], ['output', '답변 (저장 전)'], ['display', '화면에만']];
  const tabRegex = () => `
    <section class="set-card"><h2>정규식 스크립트</h2><p class="hint">글자를 찾아서 바꾸는 규칙이에요. <b>내 입력</b>은 보내기 전에, <b>답변</b>은 저장하기 전에 바꾸고, <b>화면에만</b>은 저장된 글은 그대로 두고 보이는 것만 바꿔요. 바꿀 말에 $1, $2로 묶음을 쓸 수 있어요.</p>
      ${(s.regex_scripts || []).map((r) => `<div class="rx" data-rid="${r.id}">
        <div class="row"><input class="field" data-rname="${r.id}" value="${esc(r.name || '')}" placeholder="이름 (예: 영어 괄호 지우기)" aria-label="이름" style="flex:1"><button type="button" class="switch" data-ron="${r.id}" aria-pressed="${r.on !== false}" aria-label="켜기"></button><button type="button" class="icon-btn" data-rdel="${r.id}" aria-label="지우기">${ICON.trash}</button></div>
        <div class="rx-grid"><label class="mk-field"><span class="lbl">찾을 식</span><input class="field mono" data-rfind="${r.id}" value="${esc(r.find || '')}" placeholder="예: \\(([A-Za-z ]+)\\)"></label>
          <label class="mk-field"><span class="lbl">옵션</span><input class="field mono" data-rflags="${r.id}" value="${esc(r.flags ?? 'g')}" style="width:80px"></label>
          <label class="mk-field" style="grid-column:1/-1"><span class="lbl">바꿀 말</span><input class="field mono" data-rrep="${r.id}" value="${esc(r.replace || '')}" placeholder="비우면 지워요"></label></div>
        <div class="row" style="flex-wrap:wrap;gap:6px">${TGT.map(([k, l]) => `<button type="button" class="chip" data-rt="${r.id}:${k}" aria-pressed="${(r.targets || []).includes(k)}">${l}</button>`).join('')}</div>
        <label class="mk-field"><span class="lbl">시험해 보기</span><input class="field" data-rtest="${r.id}" placeholder="여기에 글을 넣으면 바뀐 결과가 아래에 보여요"></label><div class="rx-out" data-rout="${r.id}"></div></div>`).join('') || '<p class="muted" style="margin:0;font-size:13px">아직 없어요.</p>'}
      <button class="btn" type="button" data-radd style="align-self:flex-start">+ 스크립트 추가</button></section>
    ${saveBar()}`;

  // ---------- 탭: 데이터 ----------
  const tabData = () => `
    <section class="set-card"><h2>🚚 숨숨집 이사센터</h2><p class="hint">다른 플랫폼에서 쓰던 캐릭터 설정을 카드·로어북으로, 대화 기록을 새 방으로 옮겨서 이어 가요.</p><div><a class="btn" href="#/move" style="display:inline-flex;text-decoration:none">이사센터 열기</a></div></section>
    <section class="set-card"><h2>설정 내보내기 · 가져오기</h2><p class="hint">설정·프리셋·페르소나만 담아요. 다른 서버로 옮기거나 남과 나눌 때 써요. (캐릭터·대화는 빠져요)</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn" href="/api/settings/export" download style="display:inline-flex;align-items:center;text-decoration:none">설정 내보내기</a>
        <label class="btn" style="display:inline-flex;align-items:center">설정 가져오기<input type="file" accept=".json,application/json" class="sr" id="setImport"></label></div></section>
    <section class="set-card"><h2>💾 자동 백업</h2><p class="hint">서버 안 <code>data/backups</code> 폴더에 숨숨집 전체를 압축해서 쌓아 둬요. 업데이트나 실수로 날아가도 여기서 되살릴 수 있어요. (서버 디스크가 통째로 망가지면 같이 사라지니까, 가끔은 「받기」로 휴대폰이나 PC에도 한 부 챙겨 두세요)</p>
      <div class="row"><div class="lab">자동 백업<small>켜 두면 정한 시간마다 한 번씩 백업해요</small></div><button type="button" class="switch" data-bksw aria-pressed="${!!s.backup_auto}" aria-label="자동 백업"></button></div>
      <div class="two"><label class="mk-field"><span class="lbl">얼마마다</span><select class="field" data-bksel="backup_every_h">${[[6, '6시간'], [12, '12시간'], [24, '하루'], [72, '사흘'], [168, '일주일']].map(([v, l]) => `<option value="${v}" ${Number(s.backup_every_h) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="mk-field"><span class="lbl">자동 백업 몇 개 남길지</span><select class="field" data-bksel="backup_keep">${[3, 5, 7, 14, 30].map((v) => `<option value="${v}" ${Number(s.backup_keep) === v ? 'selected' : ''}>${v}개</option>`).join('')}</select></label></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" type="button" data-bknow>지금 백업하기</button></div>
      <div id="bkList" class="bk-list"><span class="muted" style="font-size:12px">백업 목록을 불러오는 중…</span></div></section>
    <section class="set-card"><h2>📦 골라서 내보내기 · 가져오기</h2><p class="hint">고른 캐릭터를 <b>카드 + 로어북 + 대화 + 기억 + 상태창 + 숨숨폰 기록 + 북마크</b>까지 한 묶음으로 받아요. 가져올 때는 <b>지금 데이터를 지우지 않고 더해요.</b> 이미 있는 캐릭터면 사본으로 들어가요.</p>
      <div id="bdList" class="bd-list"><span class="muted" style="font-size:12px">캐릭터 목록을 불러오는 중…</span></div>
      <label class="mv-check"><input type="checkbox" id="bdChats" checked><span><b>대화도 같이 담기</b><small>끄면 카드·로어북·기억 노트만 담아요.</small></span></label>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" type="button" data-bdexp>고른 캐릭터 내보내기</button>
        <label class="btn" style="display:inline-flex;align-items:center">묶음 가져오기<input type="file" accept=".gz,.sumsum,.json,application/gzip,application/json" class="sr" id="bdImport"></label></div></section>
    <section class="set-card"><h2>전체 백업 파일</h2><p class="hint">숨숨집 전부를 파일 하나로 받아요. 되살리면 <b>지금 데이터는 모두 지워지고</b> 백업으로 바뀌어요. (바꾸기 직전 상태는 자동으로 서버 백업에 한 부 남겨요)</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn" href="/api/backup" download style="display:inline-flex;align-items:center;text-decoration:none">백업 받기</a>
        <label class="btn" style="display:inline-flex;align-items:center">백업으로 되살리기<input type="file" accept=".json,.gz,application/json,application/gzip" class="sr" id="restoreFile"></label></div></section>
    <section class="set-card"><h2>계정</h2><button class="btn" type="button" id="logout" style="align-self:flex-start">로그아웃</button></section>`;

  // ---------- 탭: 업데이트 ----------
  const day = (t) => (t ? new Date(t).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' }) : '');
  const tabUpdate = () => {
    const u = upd;
    if (!u) return '<section class="set-card"><h2>숨숨집 업데이트</h2><p class="muted" style="margin:0">새 버전을 확인하는 중…</p></section>';
    const st = u.state || {};
    const cmd = 'cd SUMSUMHOUSE && git pull && sudo docker compose up -d --build';
    const head = u.available
      ? `<div class="upd-hero">🐾 새 버전이 있어요${u.behind ? ` · 바뀐 점 ${u.behind}개` : ''}${u.needs_rebuild && !u.behind ? ' · 받아 둔 새 버전을 아직 적용하지 않았어요' : ''}</div>`
      : u.behind === null || u.error ? '<div class="upd-hero gray">최신인지 확인하지 못했어요</div>' : '<div class="upd-hero ok">최신 버전이에요 ✨</div>';
    return `<section class="set-card"><h2>숨숨집 업데이트</h2>
      ${head}
      <p class="hint" style="margin:0">지금 버전: <b class="mono">${esc(u.app_sha ? u.app_sha.slice(0, 7) : (u.head || '').slice(0, 7) || '알 수 없음')}</b>${u.remote ? ` · 최신: <span class="mono">${esc(u.remote.slice(0, 7))}</span>` : ''} · 저장소 <span class="mono">${esc(u.repo)}</span></p>
      ${u.commits?.length ? `<div class="lbl" style="font-weight:800;font-size:14px">${u.available ? '바뀐 점' : '최근 바뀐 점'}</div><ul class="upd-list">${u.commits.slice(0, 20).map((c) => `<li><span>${esc(c.subject)}</span><small>${day(c.time)}</small></li>`).join('')}</ul>` : ''}
      ${u.updater
        ? `${u.dirty ? '<div class="note">서버의 저장소 폴더에 직접 고친 파일이 있어요. 업데이트가 실패하면 서버에서 <code>git status</code>로 확인해 주세요.</div>' : ''}
           <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-updgo ${u.available && !st.running && !updBusy ? '' : 'disabled'}>${st.running || updBusy ? '업데이트하는 중…' : '지금 업데이트'}</button><button class="btn" data-updcheck ${st.running || updBusy ? 'disabled' : ''}>다시 확인</button></div>
           <p class="muted" style="font-size:12px;margin:0">누르면 서버가 새 버전을 받아서 숨숨집을 다시 켜요. 1~3분쯤 걸리고, 그동안은 잠깐 연결이 끊겨요. 대화·설정은 그대로예요.</p>
           ${st.log ? `<details class="upd-log" ${st.running || st.ok === false ? 'open' : ''}><summary>${st.running ? '진행 기록' : st.ok ? '지난 업데이트 기록 ✔' : '지난 업데이트 기록 ✘'}</summary><pre>${esc(st.log.slice(-4000))}</pre></details>` : ''}`
        : `<div class="note">버튼으로 업데이트하려면 <b>업데이트 도우미</b>가 필요해요. 서버에서 아래 명령을 한 번 실행하면 도우미도 같이 켜지고, 그다음부터는 이 화면의 버튼으로 업데이트할 수 있어요.</div>
           <pre class="upd-cmd mono">${cmd}</pre>
           <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-updcopy>명령 복사</button><button class="btn" data-updcheck>다시 확인</button></div>
           ${u.updater_error ? `<p class="muted" style="font-size:12px;margin:0">도우미 상태: ${esc(u.updater_error)}</p>` : ''}`}
    </section>`;
  };
  async function loadUpd(fresh) {
    try { upd = await api(`/api/update${fresh ? '?fresh=1' : ''}`); UPD = upd; markUpd(); } catch (err) { upd = { error: err.message, commits: [], repo: '' }; }
    if (tab === 'update') draw();
  }
  async function startUpdate() {
    if (!confirm('지금 업데이트할까요? 1~3분쯤 숨숨집이 잠깐 꺼졌다 켜져요.')) return;
    updBusy = true; draw();
    const before = (await api('/api/me').catch(() => ({}))).version || '';
    try { await api('/api/update/apply', { method: 'POST' }); } catch (err) { updBusy = false; toast(err.message); draw(); return; }
    toast('업데이트를 시작했어요. 화면을 닫아도 괜찮아요.');
    const t0 = Date.now();
    while (Date.now() - t0 < 15 * 60_000) {
      await new Promise((ok) => setTimeout(ok, 2500));
      try {
        const u = await api('/api/update?fresh=1');
        upd = u; if (tab === 'update' && location.hash.startsWith('#/settings')) draw();
        if (u.state && !u.state.running && u.state.ok === false) { updBusy = false; draw(); toast('업데이트가 실패했어요. 기록을 확인해 주세요.'); return; }
        const me = await api('/api/me');
        if (me.version && me.version !== before) { toast('업데이트 끝! 새 버전으로 다시 열어요.'); setTimeout(() => location.reload(), 900); return; }
        if (u.state && !u.state.running && u.state.ok) { toast('업데이트 끝! 새 버전으로 다시 열어요.'); setTimeout(() => location.reload(), 900); return; }
      } catch { /* 다시 켜지는 중 */ }
    }
    updBusy = false; draw();
  }

  function draw() {
    const body = { conn: tabConn, gen: tabGen, prompt: tabPrompt, style: tabStyle, persona: tabPersona, regex: tabRegex, data: tabData, update: tabUpdate }[tab]();
    $app.innerHTML = shell('settings', `<div class="page" style="max-width:1100px"><div class="page-head"><h1>설정</h1>${modeSeg()}</div>
      <div class="set-layout"><nav class="set-tabs" aria-label="설정 분류">${TABS.map(([k, l]) => `<button type="button" data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''} ${k === 'update' && UPD?.available ? 'class="upd-dot"' : ''}>${l}</button>`).join('')}</nav>
      <div class="set-body">${body}</div></div></div>`);
    if (tab === 'conn') api('/api/fx').then((f) => { const el = document.getElementById('fxNow'); if (el) el.textContent = `지금: USD 1 = ₩${Number(f.rate).toLocaleString('ko-KR', { maximumFractionDigits: 2 })} · ${f.source}${f.date ? ` · ${f.date}` : ''}`; }).catch(() => {});
    if (tab === 'style') { const p = document.getElementById('stylePreview'); if (p) p.textContent = styleLocal(); }
    if (tab === 'regex') for (const el of document.querySelectorAll('[data-rtest]')) testRegex(el.dataset.rtest);
    if (tab === 'data') fillData();
  }
  const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);
  async function fillData() {
    const bk = document.getElementById('bkList'); const bd = document.getElementById('bdList');
    api('/api/backups').then((l) => {
      if (!bk) return;
      bk.innerHTML = l.length ? l.map((b) => `<div class="bk-row"><div><b>${esc(new Date(b.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</b><small>${b.auto ? '자동' : '직접'} · ${kb(b.size)}</small></div>
        <a class="btn" href="/api/backups/${encodeURIComponent(b.name)}" download>받기</a><button class="btn" type="button" data-bkrestore="${esc(b.name)}">되살리기</button><button class="icon-btn" type="button" data-bkdel="${esc(b.name)}" aria-label="이 백업 지우기">${ICON.trash}</button></div>`).join('')
        : '<span class="muted" style="font-size:12px">아직 서버에 백업이 없어요. 「지금 백업하기」를 눌러 보세요.</span>';
    }).catch((e) => { if (bk) bk.innerHTML = `<span class="err">${esc(e.message)}</span>`; });
    api('/api/bundle/info').then((l) => {
      if (!bd) return;
      bd.innerHTML = l.length ? l.map((c) => `<label class="bd-row"><input type="checkbox" data-bdc="${esc(c.id)}"><span class="thumb" ${avatarStyle(c)}>${c.has_avatar ? '' : initial(c)}</span><span><b>${esc(c.name)}</b><small>대화 ${c.chats}개</small></span></label>`).join('')
        : '<span class="muted" style="font-size:12px">캐릭터가 없어요.</span>';
    }).catch(() => {});
  }
  function testRegex(id) {
    const r = s.regex_scripts.find((x) => x.id === id); const inp = document.querySelector(`[data-rtest="${id}"]`); const out = document.querySelector(`[data-rout="${id}"]`);
    if (!r || !inp || !out) return;
    if (!inp.value) { out.textContent = ''; return; }
    try { out.textContent = `→ ${inp.value.replace(new RegExp(r.find, (r.flags || 'g').replace(/[^gimsuy]/g, '')), r.replace || '')}`; out.classList.remove('bad'); } catch (e) { out.textContent = `식이 잘못됐어요: ${e.message}`; out.classList.add('bad'); }
  }
  async function save() {
    const patch = {};
    for (const k of dirty) patch[k] = s[k];
    if (!Object.keys(patch).length) { toast('바뀐 게 없어요.'); return; }
    s = await api('/api/settings', { method: 'PUT', body: patch });
    dirty.clear(); toast('저장했어요.'); draw();
  }
  const reload = async () => { [presets, personas] = await Promise.all([api('/api/presets'), api('/api/personas')]); };
  await reload();
  conns = await api('/api/connections');
  api('/api/providers').then((l) => { provs = l || []; }).catch(() => {});
  api('/api/embed/models').then((l) => { embModels = l || []; }).catch(() => {});
  // 기본 연결 모델의 공급자도 미리 받아 둔다 (…/global, …/flex 같은 세부 공급자가 검색에 나오게)
  { const dm = (conns.list.find((c) => c.id === conns.default) || conns.list[0])?.model; if (dm) api(`/api/providers/endpoints?model=${encodeURIComponent(dm)}`).then((l) => { endpoints[dm] = l; }).catch(() => {}); }

  $app.oninput = (e) => {
    const t = e.target; const d = t.dataset;
    if (d.range || d.num) {
      const k = d.range || d.num; const v = Number(t.value); set(k, v);
      const row = t.closest('.srow'); row.querySelector(d.range ? '[data-num]' : '[data-range]').value = v;
      const rb = row.querySelector('[data-reset]'); rb.hidden = v === Number(rb.dataset.def);
    } else if (d.text) set(d.text, t.value);
    else if (d.numfield) set(d.numfield, Number(t.value));
    else if ('emb' in d) { set('embed_model', t.value.trim()); embQuery = t.value; const pos = t.selectionStart; draw(); const el = document.querySelector('[data-emb]'); el?.focus(); el?.setSelectionRange(pos, pos); }
    else if (d.pvIn) { pvQuery[d.pvIn] = t.value; const pos = t.selectionStart; draw(); const el = document.querySelector(`[data-pv-in="${d.pvIn}"]`); el?.focus(); el?.setSelectionRange(pos, pos); }
    else if (d.cf && draft) {
      draft[d.cf] = t.type === 'checkbox' ? t.checked : t.value;
      if (d.cf === 'model') { modelOpen = true; const pos = t.selectionStart; draw(); const el = document.querySelector('[data-cf="model"]'); el?.focus(); el?.setSelectionRange(pos, pos); }
    }
    else if (d.sttext) { set('style', { ...st(), [d.sttext]: t.value }); const p = document.getElementById('stylePreview'); if (p) p.textContent = styleLocal(); }
    else if (d.cname || d.ccontent) { const id = d.cname || d.ccontent; set('custom_blocks', s.custom_blocks.map((c) => (c.id === id ? { ...c, [d.cname ? 'name' : 'content']: t.value } : c))); }
    else if (d.rname || d.rfind || d.rflags || d.rrep) {
      const id = d.rname || d.rfind || d.rflags || d.rrep; const f = d.rname ? 'name' : d.rfind ? 'find' : d.rflags ? 'flags' : 'replace';
      set('regex_scripts', s.regex_scripts.map((r) => (r.id === id ? { ...r, [f]: t.value } : r))); testRegex(id);
    } else if (d.rtest) testRegex(d.rtest);
  };
  $app.onchange = async (e) => {
    const t = e.target; const d = t.dataset;
    if (d.bksel) { s = { ...s, ...(await api('/api/settings', { method: 'PUT', body: { [d.bksel]: Number(t.value) } })) }; toast('저장했어요.'); }
    else if (d.sel) set(d.sel, t.value);
    else if ('pvModel' in d) { epModel.g = t.value; draw(); }
    else if (d.cf === 'provider' && draft) { draft.provider = t.value; modelOpen = false; draw(); }
    else if (d.cwhere) {
      const id = d.cwhere; set('custom_blocks', s.custom_blocks.map((c) => (c.id === id ? { ...c, where: t.value } : c)));
      if (t.value === 'tail') set('prompt_blocks', blocks().filter((b) => b.id !== `custom:${id}`)); else set('prompt_blocks', blocks());
      draw();
    } else if (t.id === 'setImport' && t.files[0]) {
      try { await api('/api/settings/import', { method: 'POST', body: JSON.parse(await t.files[0].text()) }); s = await api('/api/settings'); await reload(); toast('설정을 가져왔어요.'); draw(); } catch (err) { toast(err.message || '파일을 읽지 못했어요.'); }
    } else if (t.id === 'bdImport' && t.files[0]) {
      try {
        const r = await api('/api/bundle/import', { method: 'POST', body: await t.files[0].arrayBuffer(), headers: { 'Content-Type': 'application/octet-stream' } });
        toast(`${r.names.join(', ') || '캐릭터'}${r.copied ? ' (사본)' : ''}을(를) 들였어요. 대화 ${r.chats}개도 같이요.`); fillData();
      } catch (err) { toast(err.message); }
      t.value = '';
    } else if (t.id === 'restoreFile' && t.files[0]) {
      if (!confirm('지금 데이터를 모두 지우고 백업으로 바꿀까요? 되돌릴 수 없어요.')) { t.value = ''; return; }
      try {
        const res = await fetch('/api/restore', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: await t.files[0].arrayBuffer() });
        const j = await res.json(); if (!res.ok) throw new Error(j.error || '실패');
        toast('백업으로 되살렸어요.'); setTimeout(() => location.reload(), 800);
      } catch (err) { toast(err.message); }
    }
  };
  $app.onkeydown = (e) => {
    const t = e.target;
    if (e.key !== 'Enter' || e.isComposing) return;
    if (t.dataset.pvIn) {
      e.preventDefault(); const v = t.value.trim(); if (!v) return;
      const slug = provs.find((p) => p.slug === v || p.name.toLowerCase() === v.toLowerCase())?.slug || v;
      const arr = pvOrder(t.dataset.pvIn); if (!arr.includes(slug)) arr.push(slug); pvSet(t.dataset.pvIn, arr.slice(0, 10));
      document.querySelector(`[data-pv-in="${t.dataset.pvIn}"]`)?.focus(); return;
    }
    if (t.dataset.chipin) {
      e.preventDefault(); const k = t.dataset.chipin; const v = t.value.trim(); if (!v) return;
      if (k === 'stop' && (s.stop || []).length >= 4) { toast('정지 문자열은 4개까지예요.'); return; }
      set(k, [...(s[k] || []), v]); draw(); document.querySelector(`[data-chipin="${k}"]`)?.focus();
    } else if (t.id === 'toneIn') { e.preventDefault(); const v = t.value.trim(); if (v) { set('style', { ...st(), tones: [...new Set([...st().tones, v])] }); draw(); } }
  };
  if (tab === 'update' && !upd) loadUpd(false);
  $app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.tab) { if (dirty.size && !confirm('저장하지 않은 변경이 있어요. 그냥 넘어갈까요?')) return; if (dirty.size) { s = await api('/api/settings'); dirty.clear(); } tab = d.tab; history.replaceState(null, '', `#/settings?tab=${tab}`); draw(); if (tab === 'update') loadUpd(false); return; }
    if ('bksw' in d) { s = { ...s, ...(await api('/api/settings', { method: 'PUT', body: { backup_auto: !s.backup_auto } })) }; b.setAttribute('aria-pressed', String(!!s.backup_auto)); toast(s.backup_auto ? '자동 백업을 켰어요.' : '자동 백업을 껐어요.'); return; }
    if ('bknow' in d) { b.disabled = true; try { await api('/api/backups', { method: 'POST' }); toast('백업했어요.'); } catch (err) { toast(err.message); } fillData(); b.disabled = false; return; }
    if (d.bkrestore) { if (!confirm('지금 데이터를 모두 지우고 이 백업으로 바꿀까요?\n(바꾸기 직전 상태는 새 백업으로 한 부 남겨 둬요)')) return; try { await api(`/api/backups/${encodeURIComponent(d.bkrestore)}/restore`, { method: 'POST' }); toast('백업으로 되살렸어요.'); setTimeout(() => location.reload(), 800); } catch (err) { toast(err.message); } return; }
    if (d.bkdel) { if (!confirm('이 백업 파일을 지울까요?')) return; try { await api(`/api/backups/${encodeURIComponent(d.bkdel)}`, { method: 'DELETE' }); } catch (err) { toast(err.message); } fillData(); return; }
    if ('bdexp' in d) {
      const ids = [...document.querySelectorAll('[data-bdc]:checked')].map((x) => x.dataset.bdc);
      if (!ids.length) { toast('내보낼 캐릭터를 골라 주세요.'); return; }
      const a = document.createElement('a'); a.href = `/api/bundle?ids=${ids.map(encodeURIComponent).join(',')}&chats=${document.getElementById('bdChats').checked ? 1 : 0}`; a.download = ''; document.body.appendChild(a); a.click(); a.remove();
      return;
    }
    if ('updgo' in d) { startUpdate(); return; }
    if ('naitokSave' in d) { const v = document.getElementById('naiTok').value.trim(); if (!v) { toast('토큰을 넣어 주세요.'); return; } nai.token = (await api('/api/nai/token', { method: 'PUT', body: { token: v } })).token; toast('NAI 토큰을 저장했어요.'); draw(); return; }
    if ('naitokDel' in d) { if (!confirm('NAI 토큰을 지울까요?')) return; nai.token = (await api('/api/nai/token', { method: 'PUT', body: { token: '' } })).token; draw(); return; }
    if ('updcheck' in d) { upd = null; draw(); loadUpd(true); return; }
    if ('updcopy' in d) { navigator.clipboard?.writeText('cd SUMSUMHOUSE && git pull && sudo docker compose up -d --build').then(() => toast('명령을 복사했어요.')).catch(() => toast('복사하지 못했어요.')); return; }
    if ('save' in d) { await save(); return; }
    if (d.reset) { set(d.reset, Number(d.def)); draw(); return; }
    if (d.sw) { set(d.sw, !s[d.sw]); b.setAttribute('aria-pressed', String(!!s[d.sw])); return; }
    if (d.unflex) { const fm = { ...(s.flex_models || {}) }; delete fm[d.unflex]; set('flex_models', fm); draw(); return; }
    if (d.unchip) { const [k, i] = d.unchip.split(':'); const arr = [...(s[k] || [])]; arr.splice(Number(i), 1); set(k, arr); draw(); return; }
    // 연결
    if (!d.pvAdd && !b.closest('.pv-drop') && Object.values(pvQuery).some((v) => v != null)) { for (const k in pvQuery) pvQuery[k] = null; }
    if (!d.embpick && !('embload' in d) && embQuery != null) embQuery = null;
    if ('embload' in d) { b.textContent = '…'; try { embModels = await api('/api/embed/models'); embQuery = ''; if (!embModels.length) toast('임베딩 모델 목록을 못 받았어요. 이름을 직접 적어 주세요.'); } catch (err) { toast(err.message); } draw(); return; }
    if (d.embpick) { set('embed_model', d.embpick); embQuery = null; draw(); return; }
    if (d.pvLoad) {
      const t = d.pvLoad; const model = t === 'g' ? (document.querySelector('[data-pv-model]')?.value || '') : draft?.model;
      if (!model) return; epModel[t] = model; b.textContent = '불러오는 중…';
      try { endpoints[model] = await api(`/api/providers/endpoints?model=${encodeURIComponent(model)}${t === 'c' && draft?.id ? `&conn=${draft.id}` : ''}`); } catch (err) { toast(err.message); }
      draw(); return;
    }
    if (d.quant) { const cur = s.provider_quantizations || []; set('provider_quantizations', cur.includes(d.quant) ? cur.filter((x) => x !== d.quant) : [...cur, d.quant]); draw(); return; }
    if (d.pvAdd) { const [t, tag] = [d.pvAdd.slice(0, 1), d.pvAdd.slice(2)]; const arr = pvOrder(t); if (!arr.includes(tag)) arr.push(tag); pvSet(t, arr.slice(0, 20)); return; }
    if (d.pvDel) { const [t, i] = d.pvDel.split(':'); const arr = pvOrder(t); arr.splice(Number(i), 1); pvSet(t, arr); return; }
    if (d.pvUp) { const [t, i] = d.pvUp.split(':'); const arr = pvOrder(t); const k = Number(i); [arr[k - 1], arr[k]] = [arr[k], arr[k - 1]]; pvSet(t, arr); return; }
    if ('cnew' in d) { editing = 'new'; draft = { id: '', name: '', folder: '', provider: 'openrouter', base_url: '', api_key: '', model: '', reasoning_effort: '', provider_order: [] }; modelOpen = false; draw(); document.querySelector('[data-cf="name"]')?.focus(); return; }
    if (d.cedit) { const c = conns.list.find((x) => x.id === d.cedit); editing = c.id; draft = { ...c, api_key: '', clear_key: false }; modelOpen = false; draw(); return; }
    if ('ccancel' in d) { editing = null; draft = null; draw(); return; }
    if ('cmodels' in d) { await loadModels(); return; }
    if (d.pickm) { draft.model = d.pickm; modelOpen = false; draw(); return; }
    if ('csave' in d) {
      const body = { name: draft.name, folder: draft.folder, provider: draft.provider, base_url: draft.base_url, model: draft.model, reasoning_effort: draft.reasoning_effort, clear_key: !!draft.clear_key, provider_order: draft.provider_order || [] };
      if (draft.api_key) body.api_key = draft.api_key;
      if (!body.model) { toast('모델을 골라 주세요.'); return; }
      try {
        if (editing === 'new') await api('/api/connections', { method: 'POST', body }); else await api(`/api/connections/${editing}`, { method: 'PUT', body });
        conns = await api('/api/connections'); editing = null; draft = null; toast('연결을 저장했어요.'); draw();
      } catch (err) { toast(err.message); }
      return;
    }
    if (d.cdef) { await api(`/api/connections/${d.cdef}`, { method: 'PUT', body: { make_default: true } }); conns = await api('/api/connections'); toast('기본 연결로 정했어요.'); draw(); return; }
    if (d.fup || d.fdown) {
      // 폴더 통째로 한 칸 옮기기 (미분류는 늘 맨 뒤)
      const f = d.fup || d.fdown;
      const named = [...new Set(conns.list.map((x) => x.folder).filter(Boolean))];
      const i = named.indexOf(f); const j = d.fup ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= named.length) return;
      [named[i], named[j]] = [named[j], named[i]];
      const rank = (x) => (x.folder ? named.indexOf(x.folder) : named.length);
      conns.list = conns.list.map((x, k) => [x, k]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([x]) => x);
      s.conn_folder_order = named; draw();
      await api('/api/settings', { method: 'PUT', body: { conn_folder_order: named } });
      s.connections = (await api('/api/settings')).connections;
      return;
    }
    if (d.cup || d.cdown) {
      // 같은 폴더 안에서 한 칸 옮기고, 보이는 순서 그대로 저장
      const id = d.cup || d.cdown; const c = conns.list.find((x) => x.id === id);
      const same = conns.list.filter((x) => (x.folder || '미분류') === (c.folder || '미분류'));
      const i = same.indexOf(c); const j = d.cup ? i - 1 : i + 1;
      if (j < 0 || j >= same.length) return;
      [same[i], same[j]] = [same[j], same[i]];
      const groups = {}; for (const x of conns.list) (groups[x.folder || '미분류'] ||= []).push(x);
      groups[c.folder || '미분류'] = same;
      conns.list = Object.values(groups).flat();
      draw();
      await api('/api/connections/order', { method: 'POST', body: { ids: conns.list.map((x) => x.id) } });
      return;
    }
    if (d.cdup) { await api(`/api/connections/${d.cdup}/duplicate`, { method: 'POST' }); conns = await api('/api/connections'); draw(); return; }
    if (d.cdel2) { const c = conns.list.find((x) => x.id === d.cdel2); if (!confirm(`「${c.name}」 연결을 지울까요?`)) return; try { await api(`/api/connections/${c.id}`, { method: 'DELETE' }); conns = await api('/api/connections'); draw(); } catch (err) { toast(err.message); } return; }
    // 프리셋
    if (d.pset) {
      const id = document.getElementById('presetSel')?.value;
      if (d.pset === 'new') {
        if (dirty.size) await save();
        const name = document.getElementById('presetName').value.trim(); if (!name) { toast('프리셋 이름을 적어 주세요.'); return; }
        await api('/api/presets', { method: 'POST', body: { name } }); await reload(); toast(`「${name}」 프리셋을 저장했어요.`); draw(); return;
      }
      if (!id) { toast('프리셋을 먼저 골라 주세요.'); return; }
      const p = presets.find((x) => x.id === id);
      if (d.pset === 'apply') { s = await api(`/api/presets/${id}/apply`, { method: 'POST' }); dirty.clear(); toast(`「${p.name}」을(를) 불러왔어요.`); draw(); }
      if (d.pset === 'overwrite') { if (dirty.size) await save(); if (!confirm(`「${p.name}」을(를) 지금 값으로 덮어쓸까요?`)) return; await api(`/api/presets/${id}`, { method: 'PUT', body: {} }); await reload(); toast('덮어썼어요.'); }
      if (d.pset === 'del') { if (!confirm(`「${p.name}」 프리셋을 지울까요?`)) return; await api(`/api/presets/${id}`, { method: 'DELETE' }); await reload(); draw(); }
      return;
    }
    // 프롬프트
    if (d.bmove) { const [i, dir] = d.bmove.split(':').map(Number); const arr = blocks(); const [x] = arr.splice(i, 1); arr.splice(i + dir, 0, x); set('prompt_blocks', arr); draw(); return; }
    if (d.bon) { const arr = blocks(); arr[Number(d.bon)].on = arr[Number(d.bon)].on === false; set('prompt_blocks', arr); draw(); return; }
    if ('cadd' in d) { const id = Math.random().toString(36).slice(2, 9); set('custom_blocks', [...(s.custom_blocks || []), { id, name: '내 블록', content: '', on: true, where: 'front' }]); set('prompt_blocks', [...blocks()]); draw(); return; }
    if (d.con) { set('custom_blocks', s.custom_blocks.map((c) => (c.id === d.con ? { ...c, on: c.on === false } : c))); b.setAttribute('aria-pressed', String(s.custom_blocks.find((c) => c.id === d.con).on !== false)); return; }
    if (d.cdel) { if (!confirm('이 블록을 지울까요?')) return; set('custom_blocks', s.custom_blocks.filter((c) => c.id !== d.cdel)); set('prompt_blocks', blocks().filter((x) => x.id !== `custom:${d.cdel}`)); draw(); return; }
    if ('preview' in d) {
      const chats = await api('/api/chats'); const box = document.getElementById('previewBox');
      if (!chats[0]) { box.innerHTML = '<p class="muted">대화가 아직 없어요.</p>'; return; }
      const p = await api(`/api/chats/${chats[0].id}/prompt`);
      box.innerHTML = `<p class="muted" style="font-size:12px">${esc(chats[0].character_name || '')} · ${esc(p.model)} · 고정 블록 ${n0(p.system_chars)}자${p.dropped ? ` · 오래된 메시지 ${p.dropped}개 잘림` : ''}</p>
        <div class="pv">${p.messages.map((m, i) => `<details ${i === 0 || i === p.messages.length - 1 ? 'open' : ''}><summary><b>${m.role}</b> ${i === 0 ? '(고정 · 캐시 대상)' : i === p.messages.length - 1 ? '(마지막 · 매번 바뀜)' : ''} <small>${n0(m.content.length)}자</small></summary><pre class="code" style="white-space:pre-wrap">${esc(m.content)}</pre></details>`).join('')}</div>
        <pre class="code">${esc(JSON.stringify(p.sampler, null, 1))}</pre>`;
      return;
    }
    // 문체
    if ('ston' in d) { set('style', { ...st(), on: !st().on }); draw(); return; }
    if (d.st) { set('style', { ...st(), [d.st]: d.v }); draw(); return; }
    if (d.tone) { const tones = st().tones.includes(d.tone) ? st().tones.filter((x) => x !== d.tone) : [...st().tones, d.tone]; set('style', { ...st(), tones }); draw(); return; }
    // 페르소나
    if (d.pdef) { await api(`/api/personas/${d.pdef}`, { method: 'PUT', body: { make_default: true } }); await reload(); s = await api('/api/settings'); toast('기본 페르소나로 정했어요.'); draw(); return; }
    if (d.psave) {
      const id = d.psave;
      await api(`/api/personas/${id}`, { method: 'PUT', body: { name: document.querySelector(`[data-pname="${id}"]`).value, description: document.querySelector(`[data-pdesc="${id}"]`).value, folder: document.querySelector(`[data-pfolder="${id}"]`).value } });
      pedit = null; await reload(); s = await api('/api/settings'); toast('저장했어요.'); draw(); return;
    }
    if (d.pedit) { pedit = d.pedit; draw(); document.querySelector(`[data-pname="${d.pedit}"]`)?.focus(); return; }
    if ('pcancel' in d) { pedit = null; draw(); return; }
    if (d.pdup) { await api(`/api/personas/${d.pdup}/duplicate`, { method: 'POST' }); await reload(); draw(); return; }
    if (d.pup || d.pdown) {
      const id = d.pup || d.pdown; const p = personas.list.find((x) => x.id === id);
      const same = personas.list.filter((x) => (x.folder || '미분류') === (p.folder || '미분류'));
      const i = same.indexOf(p); const j = d.pup ? i - 1 : i + 1;
      if (j < 0 || j >= same.length) return;
      [same[i], same[j]] = [same[j], same[i]];
      const groups = {}; for (const x of personas.list) (groups[x.folder || '미분류'] ||= []).push(x);
      groups[p.folder || '미분류'] = same;
      personas.list = Object.values(groups).flat();
      draw();
      await api('/api/personas/order', { method: 'POST', body: { ids: personas.list.map((x) => x.id) } });
      return;
    }
    if (d.gpv) { const pv = { ...(s.prompt_vars || {}) }; if (d.gpvv) pv[d.gpv] = d.gpvv; else delete pv[d.gpv]; set('prompt_vars', pv); draw(); return; }
    if ('pvrescan' in d) { draw(); toast('변수를 다시 찾았어요.'); return; }
    if ('padd' in d) { const r = await api('/api/personas', { method: 'POST', body: { name: '새 페르소나' } }); await reload(); pedit = r.id; draw(); return; }
    if (d.pdel) { if (!confirm('이 페르소나를 지울까요? 이 페르소나를 쓰던 대화는 기본 페르소나로 돌아가요.')) return; try { await api(`/api/personas/${d.pdel}`, { method: 'DELETE' }); await reload(); draw(); } catch (err) { toast(err.message); } return; }
    // 정규식
    if ('radd' in d) { const id = Math.random().toString(36).slice(2, 9); set('regex_scripts', [...(s.regex_scripts || []), { id, name: '', find: '', flags: 'g', replace: '', on: true, targets: ['output'] }]); draw(); return; }
    if (d.ron) { set('regex_scripts', s.regex_scripts.map((r) => (r.id === d.ron ? { ...r, on: r.on === false } : r))); b.setAttribute('aria-pressed', String(s.regex_scripts.find((r) => r.id === d.ron).on !== false)); return; }
    if (d.rdel) { if (!confirm('이 스크립트를 지울까요?')) return; set('regex_scripts', s.regex_scripts.filter((r) => r.id !== d.rdel)); draw(); return; }
    if (d.rt) { const [id, k] = d.rt.split(':'); set('regex_scripts', s.regex_scripts.map((r) => (r.id === id ? { ...r, targets: (r.targets || []).includes(k) ? r.targets.filter((x) => x !== k) : [...(r.targets || []), k] } : r))); draw(); return; }
    if ('embedBuild' in d) {
      if (dirty.size) await save();
      const st = document.getElementById('embedStat'); st.textContent = '만드는 중…';
      try { const r = await api('/api/embed/rebuild', { method: 'POST' }); st.textContent = `로어 항목 ${r.count}개 준비됨`; } catch (err) { st.textContent = err.message; }
      return;
    }
    if (b.id === 'logout') { await api('/api/logout', { method: 'POST' }); showLogin(); }
  };
  const onFocusIn = (e) => { if ('emb' in (e.target.dataset || {}) && embQuery == null && embModels.length) { embQuery = ''; draw(); const el = document.querySelector('[data-emb]'); el?.focus(); el?.select(); return; }
    const t = e.target.dataset?.pvIn; if (t && pvQuery[t] == null) { pvQuery[t] = ''; draw(); document.querySelector(`[data-pv-in="${t}"]`)?.focus(); } };
  $app.addEventListener('focusin', onFocusIn);
  const warn = (e) => { if (dirty.size) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', warn);
  pageCleanup = () => { window.removeEventListener('beforeunload', warn); $app.removeEventListener('focusin', onFocusIn); };
  draw();
}


// ---------- 캣타워 (영수증·햄도쿠 같은 놀거리 모음) ----------
const TOWER = [
  { key: 'hamdoku', title: '햄도쿠', desc: '캐릭터와 함께 햄스터 찾기 퍼즐 · 협동·대결·구경', art: '/art/hide-strawberry.webp', needChat: true, href: (id) => `#/tower/hamdoku/${id}` },
  { key: 'phone', title: '숨숨폰', desc: '이야기 속 휴대폰 · 문자·X·인스타·일정, 캐릭터 폰 훔쳐보기', art: '/art/hide-shark.webp', needChat: true, href: (id) => `#/phone/${id}` },
  { key: 'place', title: '장소 도안', desc: '캐릭터가 있는 곳을 도면으로 · 누가 어디서 뭘 하는지', art: '/art/hide-tent.webp', needChat: true, href: (id) => `#/place/${id}` },
  { key: 'receipts', title: '영수증', desc: '답변마다 모델·토큰·캐시·비용 · 이번 달 합계', art: '/art/hide-library.webp', href: () => '#/receipts' },
  { key: 'community', title: '익명 커뮤니티', desc: '이야기를 본 그 세계 사람들의 게시판', art: '/art/hide-cake.webp', needChat: true, href: (id) => `#/community/${id}` },
  { key: 'pet', title: '우리의 작은 가족', desc: '대화방마다 함께 키우는 반려동물', art: '/art/hide-cat.webp', needChat: true, href: (id) => `#/pet/${id}` },
  { key: 'qna', title: '멍냥 Q&A', desc: '매일 바뀌는 커플 문답 · 서로 답하고 코멘트 달기', art: '/art/qna.webp', needChat: true, href: (id) => `#/qna/${id}` },
  { key: 'mail', title: '우편함', desc: '편지와 택배 · 캐릭터와 주고받는 마음', art: '/art/ext-mail.webp', needChat: true, href: (id) => `#/mail/${id}` },
  { key: 'aqua', title: '수족관', desc: '같이 키우는 작은 어항 · 먹이·물갈이·합사·번식', art: '/art/ext-aqua.webp', needChat: true, href: (id) => `#/aqua/${id}` },
  { key: 'bearpocket', title: '베어포켓', desc: '마음에 드는 글을 유리병에 간직하고 쪽지로 꺼내 보기 · OOC·캐붕 로그·완결 로그 보관', art: '/art/bearpocket.svg', href: () => '#/bearpocket' },
  { key: 'salon', title: '숨숨살롱', desc: '캐릭터와 나란히 · 영화·음악·책을 같이 감상', art: '/art/salon.webp', needChat: true, href: (id) => `#/salon/${id}` },
  { key: 'helper', title: '도우미 숨숨이', desc: '설정·캐릭터·로어북을 같이 다듬어요', art: '/art/hide-bear.webp', run: () => { helper.open = true; helperDraw(); } }
];
async function viewTower(sub = '') {
  const [key, chatId] = sub.split('/');
  const item = TOWER.find((t) => t.key === key);
  if (item && item.needChat && !chatId) {
    // 대화방 고르기
    const chats = await api('/api/chats');
    $app.innerHTML = shell('tower', `<div class="page" style="max-width:760px">
      <div class="page-head"><a class="icon-btn" href="#/tower" aria-label="캣타워로">${ICON.back}</a><h1>${esc(item.title)}</h1></div>
      <p class="muted" style="margin:-8px 0 0;font-size:14px">어느 대화방에서 할까요?</p>
      ${chats.length ? `<div class="room-list">${chats.map((ch) => `<div class="room-row"><a class="room-main" href="${item.href(esc(ch.id))}"><b>${esc(ch.character_name)}</b><span class="muted">${esc(ch.title)} · ${new Date(ch.updated_at).toLocaleString('ko-KR')}</span></a></div>`).join('')}</div>` : '<div class="empty">대화방이 아직 없어요. 캐릭터와 대화를 먼저 시작해 주세요.</div>'}
    </div>`);
    return;
  }
  if (key === 'hamdoku' && chatId) return viewHamdoku(chatId);
  sessionStorage.setItem('mailBack', '#/tower');
  $app.innerHTML = shell('tower', `<div class="page" style="max-width:820px">
    <div class="page-head"><h1>캣타워</h1></div>
    <section class="tower-hero"><img src="${randPick(ART.scenes)}" alt=""><div><b>놀거리가 층층이</b><span>캣타워 칸마다 기능이 하나씩 올라가 있어요.</span></div></section>
    <div class="tower">
      <div class="tower-floor soon"><span class="tower-board"></span><div class="tower-card"><img src="/art/st-cat-box.webp" alt=""><div><b>새 칸 준비 중</b><span>더 올라올 거예요</span></div></div></div>
      ${TOWER.slice().reverse().map((t, i) => `<div class="tower-floor ${i % 2 ? 'right' : 'left'}"><span class="tower-board"></span>
        ${t.run ? `<button class="tower-card" data-tower="${t.key}">` : `<a class="tower-card" href="${t.needChat ? `#/tower/${t.key}` : t.href()}">`}
          <img src="${t.art}" alt=""><div><b>${esc(t.title)}</b><span>${esc(t.desc)}</span></div>${t.run ? '</button>' : '</a>'}</div>`).join('')}
      <div class="tower-base"></div>
    </div></div>`);
  $app.onclick = (e) => { const b = e.target.closest('[data-tower]'); if (b) TOWER.find((t) => t.key === b.dataset.tower)?.run(); };
}
// 🐟 수족관
async function viewAqua(chatId) {
  const { mountAqua } = await import('/aqua.js');
  $app.innerHTML = shell('tower', '<div id="aquaRoot"></div>');
  pageCleanup = mountAqua(document.getElementById('aquaRoot'), { chatId, api, esc, toast, ICON, backHref: sessionStorage.getItem('mailBack') || '#/tower' });
}
// 🐻 베어포켓 (원 제작자의 bearpocket.js를 올려서 그대로 씀)
async function viewBearPocket() {
  const { bpInfo, openPocket, BEAR_ICON } = await import('/bp-link.js');
  const draw = async () => {
    const st = await bpInfo(api, true);
    $app.innerHTML = shell('tower', `<div class="page bpk" style="max-width:720px"><div class="page-head"><a class="icon-btn" href="#/tower" aria-label="뒤로">${ICON.back}</a><div style="flex:1;min-width:0"><h1 style="margin:0">베어포켓</h1><div class="muted" style="font-size:13px">마음에 드는 글을 유리병에 간직하고, 쪽지로 꺼내 봐요</div></div></div>
      <section class="bpk-card"><span class="bpk-ico">${BEAR_ICON}</span>
      ${st.installed ? `<button class="btn primary bpk-open" id="bpOpen">🫙 유리병 열기</button>
        <ul class="bpk-tips"><li>대화 메시지 도구의 곰돌이 단추로 그 메시지를 간직해요.</li><li>유리병을 톡 누르면 쪽지가 나와요. 오른쪽 위 목록에서 모아 보고, ＋로 글이나 로그 파일을 더해요.</li><li>간직한 글은 숨숨집 서버에 저장돼서 폰·PC에서 같이 보고, 숨숨집 백업에도 들어가요. <b>AI에게는 보내지 않아요.</b></li></ul>
        <details class="bpk-more"><summary>파일 관리</summary><p class="muted bpk-small">올린 파일: bearpocket.js · ${(st.size / 1024 / 1024).toFixed(1)}MB · ${new Date(st.at).toLocaleDateString('ko-KR')}</p>
        <div class="bpk-row"><label class="btn">새 버전 올리기<input type="file" id="bpFile" accept=".zip,.js,application/zip,text/javascript" hidden></label><button class="btn danger" id="bpDel">파일 지우기</button></div>
        <p class="muted bpk-small">파일을 지워도 간직한 글은 남아요.</p></details>`
      : `<p>베어포켓 제작자님이 배포한 파일을 그대로 올려서 써요.</p>
        <ol class="bpk-tips"><li>받은 <b>베어포켓 압축파일(.zip)</b>을 그대로 고르거나, 압축을 푼 <b>bearpocket.js</b>를 골라요.</li><li>파일은 이 숨숨집 서버에만 저장되고, GitHub 저장소에는 올라가지 않아요.</li></ol>
        <label class="btn primary bpk-open">파일 고르기<input type="file" id="bpFile" accept=".zip,.js,application/zip,text/javascript" hidden></label>`}
      </section></div>`);
    const f = document.getElementById('bpFile');
    if (f) f.onchange = async () => {
      const file = f.files[0]; if (!file) return;
      try {
        const r = await fetch(`/api/ext/bearpocket?name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file, credentials: 'same-origin' });
        const j = await r.json(); if (!r.ok) throw new Error(j.error || '올리지 못했어요.');
        toast(st.installed ? '새 파일로 바꿨어요.' : '베어포켓을 올렸어요! 🐻');
        if (st.installed) location.reload(); else { await draw(); openPocket(api).catch((e) => toast(e.message)); }
      } catch (e) { toast(e.message); }
    };
    document.getElementById('bpOpen')?.addEventListener('click', () => openPocket(api).catch((e) => toast(e.message)));
    document.getElementById('bpDel')?.addEventListener('click', async () => { if (!confirm('올린 베어포켓 파일을 지울까요? (간직한 글은 남아요)')) return; await api('/api/ext/bearpocket', { method: 'DELETE' }); location.reload(); });
    return st;
  };
  const st = await draw();
  if (st.installed) openPocket(api).catch((e) => toast(e.message));
}
// 🐶🐱 멍냥 Q&A
async function viewQna(chatId) {
  const { mountQna } = await import('/qna.js');
  if (!document.getElementById('penFont')) document.head.insertAdjacentHTML('beforeend', '<link id="penFont" rel="stylesheet" href="/fonts/nanum-pen/nanum-pen.css">');
  $app.innerHTML = shell('tower', '<div id="qnaRoot"></div>');
  const back = sessionStorage.getItem('mailBack') || '#/tower';
  pageCleanup = mountQna(document.getElementById('qnaRoot'), { chatId, api, esc, toast, ICON, backHref: back, mvRun });
}
// 💌 우편함
async function viewMail(chatId) {
  const { mountMail } = await import('/mail.js');
  if (!document.getElementById('penFont')) document.head.insertAdjacentHTML('beforeend', '<link id="penFont" rel="stylesheet" href="/fonts/nanum-pen/nanum-pen.css">'); // 편지 손글씨 (필요한 글자만 받아요)
  $app.innerHTML = shell('tower', '<div id="mailRoot"></div>');
  const back = sessionStorage.getItem('mailBack') || '#/tower';
  pageCleanup = mountMail(document.getElementById('mailRoot'), { chatId, api, esc, toast, ICON, backHref: back });
}
// 캣타워에서 연 숨숨살롱: 닫으면 캣타워로
async function viewSalonPage(chatId) {
  const [data, st] = await Promise.all([api(`/api/chats/${chatId}`), api('/api/settings')]);
  $app.innerHTML = shell('tower', '<div class="page"></div>');
  openSalon({ chatId, api, esc, toast, ICON, character: data.character, userName: st.user_name || '나', onClose: () => { if (location.hash.startsWith('#/salon/')) location.hash = '#/tower'; } });
}
async function viewHamdoku(chatId) {
  const [data, conns] = await Promise.all([api(`/api/chats/${chatId}`), api('/api/connections')]);
  $app.innerHTML = shell('tower', `<div class="page" style="max-width:640px">
    <div class="page-head"><a class="icon-btn" href="#/chat/${esc(chatId)}" aria-label="대화로">${ICON.back}</a>
      <div style="flex:1;min-width:0"><h1 style="margin:0">햄도쿠</h1><div class="muted" style="font-size:13px;margin-top:2px">${esc(data.character.name)} · ${esc(data.chat.title)} · <a href="#/tower">캣타워</a></div></div></div>
    <div id="hdRoot"></div></div>`);
  const mod = await import('/tower/hamdoku.js');
  const recent = data.messages.slice(-8).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', text: m.content })).filter((m) => m.text);
  const unmount = mod.mountHamdoku(document.getElementById('hdRoot'), { chatId, recent, connections: conns.list.map((c) => ({ id: c.id, name: c.name, model: c.model })) });
  pageCleanup = () => { try { unmount(); } catch { /* 무시 */ } };
}


// ---------- 숨숨폰 ----------
async function viewPhone(chatId) {
  const { mountPhone } = await import('/phone.js');
  $app.innerHTML = '<div class="ph-page"></div>';
  const stop = mountPhone($app.querySelector('.ph-page'), { chatId, api, esc, toast, backHref: `#/chat/${chatId}` });
  pageCleanup = stop;
}

// ---------- 장소 도안 ----------
const FLOOR_COLOR = { wood: '#E9CDA4', stone: '#D3CBC1', tile: '#DCE7EC', carpet: '#EBC1BC', grass: '#C6E0AE', water: '#AFD3EC', dirt: '#DDC39E', snow: '#F1F5F8', sand: '#F1E1B8', concrete: '#D9D9D6' };
const ROLE_COLOR = { char: '#E0825A', user: '#5B8BD6', npc: '#8E8A84', animal: '#C9A227' };
const ROLE_KO = { char: '캐릭터', user: '나', npc: 'NPC', animal: '동물' };
function placeSvg(p, sel) {
  const C = 34; const W = p.width * C; const H = p.height * C;
  const roomOf = (o) => p.rooms.find((rm) => o.x >= rm.x && o.x < rm.x + rm.w && o.y >= rm.y && o.y < rm.y + rm.h);
  const grid = [];
  for (let x = 1; x < p.width; x++) grid.push(`<line x1="${x * C}" y1="0" x2="${x * C}" y2="${H}"/>`);
  for (let y = 1; y < p.height; y++) grid.push(`<line x1="0" y1="${y * C}" x2="${W}" y2="${y * C}"/>`);
  // 같은 칸에 여러 명이면 조금씩 비켜 놓기
  const seen = {};
  const people = p.people.map((o, i) => { const k = `${o.x},${o.y}`; const n = (seen[k] = (seen[k] || 0) + 1) - 1; return { ...o, i, dx: [0, 9, -9, 0, 9, -9][n % 6], dy: [0, 0, 0, 9, 9, 9][n % 6] }; });
  return `<svg class="place-svg" viewBox="-6 -6 ${W + 12} ${H + 12}" role="img" aria-label="${esc(p.name)} 도면">
    <rect x="-6" y="-6" width="${W + 12}" height="${H + 12}" rx="14" fill="${FLOOR_COLOR[p.outside] || '#F7EEDF'}"/>
    <g stroke="#0000000d" stroke-width="1">${grid.join('')}</g>
    ${p.rooms.map((rm) => `<g><rect x="${rm.x * C + 2}" y="${rm.y * C + 2}" width="${rm.w * C - 4}" height="${rm.h * C - 4}" rx="7" fill="${FLOOR_COLOR[rm.floor] || '#EFE3D1'}" stroke="#7A6352" stroke-width="3.5"/>
      <text x="${rm.x * C + 9}" y="${rm.y * C + 17}" class="pl-room">${esc(rm.name)}</text></g>`).join('')}
    ${p.doors.map((d) => `<rect x="${d.x * C + 6}" y="${d.y * C + 6}" width="${C - 12}" height="${C - 12}" rx="4" fill="#C79A6B" opacity=".55"/>`).join('')}
    ${p.items.map((it) => `<text x="${it.x * C + C / 2}" y="${it.y * C + C / 2 + 7}" text-anchor="middle" class="pl-item"><title>${esc(it.name)}</title>${esc(it.icon)}</text>`).join('')}
    ${people.map((o) => `<g class="pl-who${sel === o.i ? ' on' : ''}" data-who="${o.i}" transform="translate(${o.x * C + C / 2 + o.dx} ${o.y * C + C / 2 + o.dy})">
      <circle r="${sel === o.i ? 15 : 12.5}" fill="${ROLE_COLOR[o.role]}" stroke="#fff" stroke-width="3"/>
      <text y="4.5" text-anchor="middle" class="pl-ini">${o.role === 'animal' ? '🐾' : esc((o.name || '?').slice(0, 1))}</text></g>`).join('')}
  </svg>`;
}
async function viewPlace(chatId) {
  const [data, list0] = await Promise.all([api(`/api/chats/${chatId}`), api(`/api/chats/${chatId}/places`)]);
  let list = list0; let cur = list[0]?.id || null; let sel = null; let busy = false; let focus = 'now'; let custom = ''; let artBusy = ''; let artVer = Date.now();
  const FOCUS = [['now', '지금 있는 곳'], ['home', '집'], ['work', '일터'], ['out', '외출지'], ['custom', '직접 적기']];
  function draw() {
    const p = list.find((x) => x.id === cur);
    const roomOf = (o) => p?.rooms.find((rm) => o.x >= rm.x && o.x < rm.x + rm.w && o.y >= rm.y && o.y < rm.y + rm.h)?.name || '바깥';
    $app.innerHTML = shell('chats', `<div class="page" style="max-width:900px">
      <div class="page-head"><a class="icon-btn" href="#/chat/${esc(chatId)}" aria-label="채팅으로">${ICON.back}</a>
        <div style="flex:1;min-width:0"><h1 style="margin:0">장소 도안</h1><div class="muted" style="font-size:13px;margin-top:2px">${esc(data.character.name)} · ${esc(data.chat.title)}</div></div></div>
      ${roomTabs(chatId, 'place')}
      <section class="set-card"><div class="mk-field"><span class="lbl">어디를 그릴까요?</span><small>지금까지의 이야기와 세계관을 보고 도면을 그려요. 누가 어디서 뭘 하는지, 어떤 NPC·동물이 있는지도 표시해요.</small></div>
        <div class="tone-chips">${FOCUS.map(([k, l]) => `<button class="chip" data-focus="${k}" aria-pressed="${focus === k}">${l}</button>`).join('')}</div>
        ${focus === 'custom' ? `<label><span class="sr">그릴 곳</span><input class="field" id="plText" value="${esc(custom)}" placeholder="예: 유기동물 보호소 봉사하러 간 곳, 제르델의 보물 창고"></label>` : ''}
        <button class="btn primary" data-draw style="align-self:flex-start" ${busy ? 'disabled' : ''}>${busy ? '도면 그리는 중…' : '도안 그리기'}</button></section>
      ${list.length ? `<div class="pl-tabs">${list.map((x) => `<button class="chip" data-pl="${x.id}" aria-pressed="${x.id === cur}">${x.pinned ? '📌 ' : ''}${esc(x.name)}</button>`).join('')}</div>` : ''}
      ${p ? `<section class="pl-card">
        <div class="pl-head"><div><b>${esc(p.name)}</b><span>${[p.kind, p.time].filter(Boolean).map(esc).join(' · ')}</span></div>
          <button class="btn ${p.pinned ? 'primary' : ''}" data-pin="${p.id}" aria-pressed="${p.pinned}">${p.pinned ? '📌 대화에 반영 중' : '대화에 반영'}</button></div>
        ${p.summary ? `<p class="pl-sum">${esc(p.summary)}</p>` : ''}
        ${p.has_art ? `<button class="pl-art" data-artview="${p.id}" aria-label="방 그림 크게 보기"><img src="/api/places/${esc(p.id)}/art?v=${artVer}" alt="${esc(p.name)} 그림"></button>` : ''}
        ${p.has_art && p.art_who?.length ? `<div class="pl-who">${p.art_who.map((w) => `<span><b>${esc(w.name)}</b>${w.look ? ` ${esc(w.look.split(',').slice(0, 4).join(','))}` : ' <em>외모 태그 없음</em>'}</span>`).join('')}</div>` : ''}
        <div class="pl-art-bar"><button class="btn ${p.has_art ? '' : 'primary'}" data-art="${p.id}" ${artBusy ? 'disabled' : ''}>${artBusy === p.id ? '🎨 그리는 중… (30초쯤)' : p.has_art ? '🎨 방 그림 다시 그리기' : '🎨 귀여운 방 그림으로 보기 (NAI)'}</button><small class="muted">도안의 가구·사람 위치와 캐릭터 외모 태그로 그려요. NAI 생성 1장이 들어가요.</small></div>
        <details class="pl-plan" ${p.has_art ? '' : 'open'}><summary>도면 보기</summary><div class="pl-map">${placeSvg(p, sel)}</div></details>
        <div class="pl-legend">${Object.entries(ROLE_KO).map(([k, l]) => `<span><i style="background:${ROLE_COLOR[k]}"></i>${l}</span>`).join('')}</div>
        <h3 class="pl-h3">누가 어디서 뭘 하나요</h3>
        <ul class="pl-people">${p.people.map((o, i) => `<li class="${sel === i ? 'on' : ''}"><button data-who="${i}"><i style="background:${ROLE_COLOR[o.role]}">${o.role === 'animal' ? '🐾' : esc((o.name || '?').slice(0, 1))}</i>
          <div><b>${esc(o.name)}</b> <small>${ROLE_KO[o.role]} · ${esc(roomOf(o))}${o.mood ? ` · ${esc(o.mood)}` : ''}</small><span>${esc(o.doing || '')}</span>${o.note ? `<em>${esc(o.note)}</em>` : ''}</div></button></li>`).join('') || '<li class="muted">아무도 없어요.</li>'}</ul>
        <h3 class="pl-h3">공간</h3>
        <ul class="pl-rooms">${p.rooms.map((rm) => `<li><i style="background:${FLOOR_COLOR[rm.floor]}"></i><b>${esc(rm.name)}</b>${rm.note ? ` <span>${esc(rm.note)}</span>` : ''}</li>`).join('')}</ul>
        ${p.notes.length ? `<div class="note">${p.notes.map((t) => `· ${esc(t)}`).join('<br>')}</div>` : ''}
        <p class="muted" style="font-size:12px;margin:0">「대화에 반영」을 켜면 이 도안을 짧게 요약해 마지막 메시지 쪽에 붙여요 (캐시 안전). 한 대화방에 하나만 반영돼요.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-redraw>같은 곳 다시 그리기</button><button class="btn" data-delpl="${p.id}">이 도안 지우기</button></div>
      </section>` : '<div class="empty">아직 도안이 없어요.<br>「도안 그리기」를 누르면 지금 이야기 속 장소를 그려 드려요.</div>'}
    </div>`);
  }
  async function make(f, text) {
    busy = true; draw();
    try { const p = await api(`/api/chats/${chatId}/places`, { method: 'POST', body: { focus: f, text } }); list = [p, ...list]; cur = p.id; sel = null; }
    catch (err) { toast(err.message); }
    busy = false; draw();
  }
  $app.oninput = (e) => { if (e.target.id === 'plText') custom = e.target.value; };
  $app.onclick = async (e) => {
    const w = e.target.closest('[data-who]'); if (w) { const i = Number(w.dataset.who); sel = sel === i ? null : i; draw(); return; }
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.focus) { focus = d.focus; draw(); if (focus === 'custom') document.getElementById('plText')?.focus(); return; }
    if ('draw' in d) { if (focus === 'custom' && !custom.trim()) { toast('그릴 곳을 적어 주세요.'); return; } await make(focus, custom); return; }
    if ('redraw' in d) { const p = list.find((x) => x.id === cur); await make('custom', p.request || p.name); return; }
    if (d.pl) { cur = d.pl; sel = null; draw(); return; }
    if (d.art) {
      artBusy = d.art; draw();
      try { const r = await api(`/api/places/${d.art}/art`, { method: 'POST', body: {} }); list = list.map((x) => (x.id === r.id ? r : x)); artVer = Date.now(); }
      catch (err) { toast(err.message); }
      artBusy = ''; draw(); return;
    }
    if (d.artview) { window.open(`/api/places/${d.artview}/art?v=${artVer}`, '_blank'); return; }
    if (d.pin) { const p = list.find((x) => x.id === d.pin); const r = await api(`/api/places/${p.id}/pin`, { method: 'POST', body: { on: !p.pinned } }); list = list.map((x) => (x.id === r.id ? r : { ...x, pinned: r.pinned ? false : x.pinned })); toast(r.pinned ? '이 도안을 대화에 반영해요.' : '반영을 껐어요.'); draw(); return; }
    if (d.delpl) { if (!confirm('이 도안을 지울까요?')) return; await api(`/api/places/${d.delpl}`, { method: 'DELETE' }); list = list.filter((x) => x.id !== d.delpl); cur = list[0]?.id || null; draw(); }
  };
  draw();
}

// ---------- 익명 커뮤니티 ----------
const STYLE_LABEL = { auto: '세계관 맞춤', dc: '갤러리', everytime: '익명 커뮤', sns: 'SNS', news: '소식·제보' };
function ago(t) {
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return '방금'; if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}시간 전`;
  return `${Math.floor(h / 24)}일 전`;
}
async function viewCommunity(chatId) {
  let d = await api(`/api/chats/${chatId}/community`);
  let open = null; // 열어 본 글 id
  let writing = false;
  let busy = '';
  const art = hashPick([...ART.pairs, ...ART.pets], chatId + 'board');
  function row(p) {
    return `<button class="post-row${p.mine ? ' mine' : ''}" data-open="${p.id}">
      <span class="pt">${esc(p.title)}${p.comments.length ? ` <em>[${p.comments.length}]</em>` : ''}</span>
      <span class="pm"><b>${esc(p.nick)}</b><span>${ago(p.created_at)}</span><span>조회 ${n0(p.views)}</span><span>추천 ${n0(p.likes)}</span></span></button>`;
  }
  function detail(p) {
    return `<article class="post-view">
      <button class="txt-btn gray" data-back type="button">← 목록</button>
      <h2>${esc(p.title)}</h2>
      <div class="pm"><b>${esc(p.nick)}</b>${p.mine ? '<span class="me">내 글</span>' : ''}<span>${ago(p.created_at)}</span><span>조회 ${n0(p.views)}</span></div>
      <div class="post-body">${esc(p.body)}</div>
      <div class="post-acts"><button class="like${p.liked ? ' on' : ''}" data-like="${p.id}" aria-pressed="${p.liked}"><img src="/art/st-heart.webp" alt="">추천 ${n0(p.likes)}</button></div>
      <h3>댓글 ${p.comments.length}</h3>
      <ul class="cmts">${p.comments.map((c) => `<li><b>${esc(c.nick)}</b><p>${esc(c.body)}</p>${c.likes ? `<span>♥ ${n0(c.likes)}</span>` : ''}</li>`).join('') || '<li class="muted">아직 댓글이 없어요.</li>'}</ul>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-more="${p.id}" ${busy ? 'disabled' : ''}>${busy === 'more' ? '댓글 다는 중…' : '댓글 더 불러오기'}</button>
        <button class="btn" data-delpost="${p.id}">글 지우기</button></div>
    </article>`;
  }
  function draw() {
    const p = open && d.posts.find((x) => x.id === open);
    $app.innerHTML = shell('chats', `<div class="page" style="max-width:820px">
      <div class="page-head"><a class="icon-btn" href="#/chat/${esc(chatId)}" aria-label="대화로 돌아가기">${ICON.back}</a><h1>익명 커뮤니티</h1></div>
      ${roomTabs(chatId, 'community')}
      <section class="board-head">
        <img src="${art}" alt="">
        <div><b>${esc(d.meta.board || `${d.character.name} 이야기 게시판`)}</b><span>${esc(d.chat.title)} · 이 세계 사람들의 가상 반응이에요</span></div>
      </section>
      ${p ? detail(p) : `
      <div class="board-tools">
        <div class="board-styles" role="group" aria-label="게시판 말투">${d.styles.map((k) => `<button class="chip" data-style="${k}" aria-pressed="${d.meta.style === k}">${STYLE_LABEL[k] || k}</button>`).join('')}</div>
        <div style="display:flex;gap:8px"><button class="btn" data-write>글쓰기</button><button class="btn primary" data-refresh ${busy ? 'disabled' : ''}>${busy === 'refresh' ? '사람들이 글 쓰는 중…' : '새 글 불러오기'}</button></div>
      </div>
      ${writing ? `<form class="mk-card" id="writeForm"><h2>글쓰기</h2>
        <label class="mk-field"><span class="lbl">닉네임</span><input class="field" name="nick" value="ㅇㅇ" maxlength="24"></label>
        <label class="mk-field"><span class="lbl">제목</span><input class="field" name="title" maxlength="80" required placeholder="예: 동굴 앞에서 사과 들고 있던 사람 봤냐"></label>
        <label class="mk-field"><span class="lbl">내용</span><textarea class="field" name="body" rows="5" required placeholder="올리면 이 세계 사람들이 댓글을 달아요"></textarea></label>
        <div style="display:flex;gap:8px"><button class="btn primary" type="submit" ${busy ? 'disabled' : ''}>${busy === 'post' ? '올리는 중…' : '올리기'}</button><button class="btn" type="button" data-cancel>취소</button></div></form>` : ''}
      <div class="post-list">${d.posts.length ? d.posts.map(row).join('') : '<div class="empty">아직 글이 없어요.<br>「새 글 불러오기」를 누르면 지금까지의 이야기를 본 사람들이 글을 올려요.</div>'}</div>
      <details class="board-set"><summary>게시판 설정</summary>
        <label class="mk-field"><span class="lbl">게시판 이름</span><input class="field" id="boardName" value="${esc(d.meta.board)}" placeholder="비우면 AI가 세계관에 맞게 지어요" maxlength="40"></label>
        <label class="mk-field"><span class="lbl">게시판 지침</span><small>예: 다들 제르델을 무서워함, 마을 사람들 위주로</small><textarea class="field" id="boardGuide" rows="3">${esc(d.meta.guide)}</textarea></label>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-savemeta>저장</button><button class="btn" data-clear>글 모두 지우기</button></div>
      </details>`}
    </div>`);
  }
  const fail = (e) => { busy = ''; draw(); toast(e.message); };
  $app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.open) { open = b.dataset.open; const p = d.posts.find((x) => x.id === open); if (p) p.views++; api(`/api/community/posts/${open}/view`, { method: 'POST' }).catch(() => {}); draw(); window.scrollTo({ top: 0 }); return; }
    if ('back' in b.dataset) { open = null; draw(); return; }
    if (b.dataset.style) { d.meta = await api(`/api/chats/${chatId}/community/meta`, { method: 'PUT', body: { style: b.dataset.style } }); draw(); return; }
    if ('write' in b.dataset) { writing = !writing; draw(); document.querySelector('#writeForm [name=title]')?.focus(); return; }
    if ('cancel' in b.dataset) { writing = false; draw(); return; }
    if ('refresh' in b.dataset) {
      busy = 'refresh'; draw();
      try { const r = await api(`/api/chats/${chatId}/community/refresh`, { method: 'POST', body: { count: 5 } }); d.posts = r.posts; d.meta = r.meta; busy = ''; draw(); } catch (err) { fail(err); }
      return;
    }
    if (b.dataset.like) { const r = await api(`/api/community/posts/${b.dataset.like}/like`, { method: 'POST' }); d.posts = d.posts.map((x) => (x.id === r.id ? r : x)); draw(); return; }
    if (b.dataset.more) {
      busy = 'more'; draw();
      try { const r = await api(`/api/community/posts/${b.dataset.more}/comments`, { method: 'POST' }); d.posts = d.posts.map((x) => (x.id === r.id ? r : x)); busy = ''; draw(); } catch (err) { fail(err); }
      return;
    }
    if (b.dataset.delpost) { if (!confirm('이 글을 지울까요?')) return; await api(`/api/community/posts/${b.dataset.delpost}`, { method: 'DELETE' }); d.posts = d.posts.filter((x) => x.id !== b.dataset.delpost); open = null; draw(); return; }
    if ('savemeta' in b.dataset) { d.meta = await api(`/api/chats/${chatId}/community/meta`, { method: 'PUT', body: { board: document.getElementById('boardName').value, guide: document.getElementById('boardGuide').value } }); toast('저장했어요.'); draw(); return; }
    if ('clear' in b.dataset) { if (!confirm('이 대화의 커뮤니티 글을 모두 지울까요?')) return; await api(`/api/chats/${chatId}/community`, { method: 'DELETE' }); d.posts = []; draw(); }
  };
  $app.onsubmit = async (e) => {
    if (e.target.id !== 'writeForm') return;
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    busy = 'post'; draw();
    try {
      const r = await api(`/api/chats/${chatId}/community/posts`, { method: 'POST', body: f });
      d.posts = [r, ...d.posts]; writing = false; busy = ''; open = r.id; draw();
      if (r.error) toast(`글은 올렸지만 댓글을 못 받았어요: ${r.error}`);
    } catch (err) { fail(err); }
  };
  draw();
}

// ---------- 영수증 ----------
async function viewReceipts(chatId = '') {
  const settings = await api('/api/settings');
  const room = chatId ? await api(`/api/chats/${chatId}`).catch(() => null) : null;
  let range = room ? 'all' : 'month';
  async function draw() {
    const d = await api(`/api/receipts?range=${range}&limit=200${room ? `&chat=${encodeURIComponent(chatId)}` : ''}`);
    if (d.fx?.rate) FXRATE = d.fx.rate;
    const rate = d.fx?.rate || Number(settings.krw_rate) || 1400;
    const t = d.total;
    const fresh = Math.max(0, t.prompt_tokens - t.cached_tokens);
    const saved = Math.max(0, (t.standard || 0) - (t.final || 0));
    const label = range === 'today' ? '오늘' : range === 'month' ? '이번 달' : '지금까지';
    $app.innerHTML = shell(room ? 'chats' : 'tower', `<div class="page">
      ${room ? `<div class="page-head"><a class="icon-btn" href="#/chat/${esc(chatId)}" aria-label="채팅으로">${ICON.back}</a>
        <div style="flex:1;min-width:0"><h1 style="margin:0">이 대화의 영수증</h1><div class="muted" style="font-size:13px;margin-top:2px">${esc(room.character.name)} · ${esc(room.chat.title)} · <a href="#/receipts">전체 영수증 보기</a></div></div></div>
      ${roomTabs(chatId, 'receipts')}` : `<div class="page-head"><a class="icon-btn" href="#/tower" aria-label="캣타워로">${ICON.back}</a><h1>영수증</h1></div>`}
      <div style="display:flex;gap:6px">${[['today', '오늘'], ['month', '이번 달'], ['all', '전체']].map(([k, l]) => `<button class="chip" data-range="${k}" aria-pressed="${range === k}">${l}</button>`).join('')}</div>
      <div class="rc-layout">
        <section class="rq total-paper" aria-label="합계">
          <div class="rq-head"><b>🧾 ${label} 합계</b><small>MONTHLY STATEMENT</small></div>
          <div class="rq-dash"></div>
          <div class="rq-row"><span class="rq-k">요청</span><span class="rq-v"><b>${n0(t.calls)}</b>번</span></div>
          <div class="rq-row"><span class="rq-chip in">→</span><b>입력</b><span class="rq-v"><b>${n0(fresh)}</b> 토큰</span></div>
          <div class="rq-row"><span class="rq-chip ca">↺</span><b>캐시</b><span class="rq-v"><b>${n0(t.cached_tokens)}</b> 토큰</span></div>
          <div class="rq-row"><span class="rq-chip out">←</span><b>출력</b><span class="rq-v"><b>${n0(t.completion_tokens)}</b> 토큰</span></div>
          ${t.reasoning_tokens ? `<div class="rq-row"><span class="rq-chip re">🧠</span><b>추론 (출력 중)</b><span class="rq-v"><b>${n0(t.reasoning_tokens)}</b> 토큰</span></div>` : ''}
          <div class="rq-bar"><i style="width:${pct(t.cached_tokens, t.prompt_tokens)}%"></i></div>
          <div class="rq-row small"><span class="rq-k">캐시 적중</span><span class="rq-v"><b>${pct(t.cached_tokens, t.prompt_tokens)}%</b></span></div>
          ${saved > 0.000001 ? `<div class="rq-disc"><span>🏷️ 할인 받은 금액</span><span>( − ${usd(saved)})</span></div>` : ''}
          <div class="rq-rule"></div>
          <div class="rq-total"><span class="lab">🪙 총</span><span><b class="big">${usd(t.final || 0)}</b><span class="krw">(${won(t.final || 0, rate)})</span></span></div>
          <div class="rq-fx">* USD 1 = ₩${rate.toLocaleString('ko-KR', { maximumFractionDigits: 2 })} ${d.fx?.auto === false ? '(직접 입력)' : `(실시간 환율${d.fx?.source ? ` · ${esc(d.fx.source)}` : ''})`}</div>
          ${d.byModel.length ? `<div class="rq-dash"></div><div class="rq-k" style="margin-bottom:6px">모델별</div>${d.byModel.map((m) => `<div class="rq-row"><span>${esc(modelLabel(m.model, settings))}${m.flexed ? ' <span class="rq-flex sm">⚡FLEX</span>' : ''} <small class="muted">${n0(m.calls)}번 · 캐시 ${pct(m.cached_tokens, m.prompt_tokens)}%</small></span><span class="rq-v">${usd(m.final)}</span></div>`).join('')}` : ''}
          <div class="rq-foot"><div class="rq-barcode"></div><img src="/art/st-pair-eat.webp" alt=""></div>
        </section>
        <section class="rc-list" aria-label="영수증 목록">
          ${d.items.length ? d.items.map((r, i) => `<button class="rc-item" data-i="${i}">
              <span class="rc-top"><b>${esc(r.character_name || r.kind_label)}</b><span>${esc(when(r.created_at))}</span></span>
              <span class="rc-mid"><span class="rc-kind">${esc(r.kind_label)}</span>${esc(modelLabel(r.model, settings))}${r.price?.flexed ? ' <span class="rq-flex sm">⚡FLEX</span>' : ''}</span>
              <span class="rc-bot"><span>입력 ${n0(r.prompt_tokens)} · 출력 ${n0(r.completion_tokens)}</span><span class="rc-cache ${r.cache_ratio >= 0.5 ? 'good' : ''}">캐시 ${pct(r.cached_tokens, r.prompt_tokens)}%</span><b>${usd(r.price?.final)} <small>${r.price?.final == null ? '' : won(r.price.final, rate)}</small></b></span>
              ${r.notes?.length ? `<span class="rc-note"><img class="paw-i" src="/art/st-paw-pink.webp" alt="">${esc(r.notes[0])}</span>` : ''}
            </button>`).join('') : '<div class="empty">아직 영수증이 없어요.<br>대화를 하면 답변마다 영수증이 쌓여요.</div>'}
        </section>
      </div></div>`);
    $app.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.range) { range = b.dataset.range; draw(); }
      if (b.dataset.i) {
        const it = d.items[Number(b.dataset.i)];
        const get = async () => (it.message_id ? (await api(`/api/messages/${it.message_id}/receipt`)) || it : { ...it, fx: d.fx });
        openReceipt(await get(), settings, async () => { const r = await get(); draw(); return r; });
      }
    };
  }
  await draw();
}

// ---------- 채팅 ----------
async function viewChat(chatId, focusId = null) {
  const [data, settings] = await Promise.all([api(`/api/chats/${chatId}?seen=1`), api('/api/settings')]);
  const { chat, character } = data;
  window.__sumsumChar = character.id; // 베어포켓: 지금 대화 중인 캐릭터
  let messages = data.messages;
  let members = data.members || [];
  let branchPts = data.branch_points || {};
  let scenes = data.scenes || [];
  // 번역·병기
  // 번역은 답변(다시 쓰기 포함)마다 따로: 키 = 「메시지id|해시」
  let transMap = Object.fromEntries((data.translations || []).map((x) => [`${x.message_id}|${x.hash}`, x]));
  const tKey = (m) => `${m.id}|${linesHash(textLines(m.content))}`;
  const transShow = new Set(); const transBusy = new Set(); const transErr = new Map();
  const transMode = () => chat.trans_mode || 'off';
  function displayText(m) {
    if (m.role === 'user') {
      if (!m.orig) return m.content;
      if (transMode() === 'only') return m.orig;
      return withTranslation(m.content, textLines(m.orig), 'both');
    }
    if (m.role !== 'assistant') return m.content;
    const on = transMode() !== 'off' || transShow.has(m.id);
    if (!on) return m.content;
    const t = transMap[tKey(m)];
    if (!t) return m.content;
    return withTranslation(m.content, t.lines, transMode() === 'only' ? 'only' : 'both');
  }
  async function translateMsg(m, quiet = false) {
    const lines = textLines(m.content); if (!lines.length || transBusy.has(m.id)) return;
    const hash = linesHash(lines);
    if (transMap[`${m.id}|${hash}`]) return;
    transBusy.add(m.id); transErr.delete(m.id); drawMessages();
    try { transMap[`${m.id}|${hash}`] = await api(`/api/messages/${m.id}/translate`, { method: 'POST', body: { lines, hash } }); }
    catch (err) { transErr.set(m.id, err.message); if (!quiet) toast(err.message); }
    transBusy.delete(m.id); if (document.body.contains($story)) drawMessages();
  }
  function autoTrans() {
    if (transMode() === 'off') return;
    const last = [...messages].reverse().find((m) => m.role === 'assistant' && m.content.trim());
    if (last) translateMsg(last, true);
  }
  function openTransMenu() {
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    const opts = [['off', '끄기', '원문만 보여요. 답변의 🌐 버튼으로 그 답변만 병기할 수 있어요.'], ['both', '병기', '원문 줄 아래에 번역 줄을 함께 보여요.'], ['only', '번역만', '번역문만 보여요.']];
    bg.innerHTML = `<div class="model-sheet" role="dialog" aria-modal="true" aria-label="번역·병기"><div class="vhead"><b>번역·병기</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
      ${opts.map(([k, l, d]) => `<button class="model-opt" data-tm="${k}" aria-pressed="${transMode() === k}"><b>${l}</b><span>${d}</span></button>`).join('')}
      <div class="vhead" style="margin-top:6px"><b>캐릭터 언어</b></div>
      <p class="note" style="margin:0">정하면 내가 한국어로 쓴 메시지를 이 언어로 바꿔서 캐릭터에게 보내요. 기록에는 그 언어로 남고, 화면에는 내 원문이 아래에 함께 보여요.</p>
      <div class="tone-chips">${[['', '안 바꿈'], ['English', 'English'], ['日本語', '日本語'], ['中文', '中文']].map(([v, l]) => `<button class="chip" data-cl="${v}" aria-pressed="${(chat.char_lang || '') === v}">${l}</button>`).join('')}</div>
      <div class="tone-chips">${[['all', '전부 그 언어로'], ['speech', '대사만 그 언어로']].map(([v, l]) => `<button class="chip" data-ls="${v}" aria-pressed="${(chat.lang_scope || 'all') === v}">${l}</button>`).join('')}</div>
      <div style="display:flex;gap:6px"><input class="field" id="clCustom" placeholder="직접 적기 (예: Español)" value="${esc(['', 'English', '日本語', '中文'].includes(chat.char_lang || '') ? '' : chat.char_lang)}"><button class="btn" data-clset style="white-space:nowrap">정하기</button></div>
      <p class="note">「${esc(settings.translate_lang || '한국어')}」로 번역해요. 켜 두면 새 답변이 올 때마다 자동으로 번역해요. 언어와 번역 모델은 「설정 → 연결」에서 바꿔요. JSX·HTML 코드는 번역하지 않아요.</p></div>`;
    bg.addEventListener('click', async (e) => {
      if (e.target === bg || e.target.closest('.close')) return bg.remove();
      const ls = e.target.closest('[data-ls]');
      if (ls) {
        await api(`/api/chats/${chatId}`, { method: 'PATCH', body: { lang_scope: ls.dataset.ls } }); chat.lang_scope = ls.dataset.ls; setPlaceholder();
        for (const x of bg.querySelectorAll('[data-ls]')) x.setAttribute('aria-pressed', String(x.dataset.ls === chat.lang_scope));
        toast(chat.lang_scope === 'speech' ? '서술은 한국어, 대사만 바꿔요. 내 메시지도 따옴표 안만 바꿔 보내요.' : '서술과 대사 모두 그 언어로 써요.');
        return;
      }
      const cl = e.target.closest('[data-cl], [data-clset]');
      if (cl) {
        const v = cl.dataset.clset != null ? bg.querySelector('#clCustom').value.trim() : cl.dataset.cl;
        await api(`/api/chats/${chatId}`, { method: 'PATCH', body: { char_lang: v } }); chat.char_lang = v; bg.remove(); setPlaceholder();
        toast(v ? `이제 내 메시지를 ${v}로 바꿔서 보내요.` : '내 메시지를 그대로 보내요.');
        return;
      }
      const b = e.target.closest('[data-tm]'); if (!b) return;
      await api(`/api/chats/${chatId}`, { method: 'PATCH', body: { trans_mode: b.dataset.tm } }); chat.trans_mode = b.dataset.tm; bg.remove(); drawMessages();
      if (b.dataset.tm !== 'off') autoTrans();
    });
    document.body.appendChild(bg);
  }
  // 대화 캡처: 시작 메시지를 누르고, 다른 메시지를 누르면 거기까지 범위가 잡힌다
  let cap = null; // { a, b, status, title }
  function capIds() {
    if (!cap) return [];
    const ia = messages.findIndex((m) => m.id === cap.a); const ib = messages.findIndex((m) => m.id === cap.b);
    const [lo, hi] = ia <= ib ? [ia, ib] : [ib, ia];
    return messages.slice(lo, hi + 1).map((m) => m.id);
  }
  function drawCapBar() {
    document.getElementById('capBar')?.remove();
    for (const t of $inner.querySelectorAll('.turn')) t.classList.remove('cap-on', 'cap-pick');
    if (!cap) { $story.classList.remove('capturing'); return; }
    $story.classList.add('capturing');
    const ids = capIds();
    for (const id of ids) document.getElementById(`m-${id}`)?.classList.add('cap-on');
    const bar = document.createElement('div'); bar.id = 'capBar'; bar.className = 'cap-bar';
    bar.innerHTML = `<div class="cap-info"><b>${ids.length}개 메시지</b><small>다른 메시지를 누르면 거기까지 잡혀요</small></div>
      <label class="cap-opt"><input type="checkbox" data-capst ${cap.status ? 'checked' : ''}> 상태창</label>
      <button class="btn" data-capx>취소</button><button class="btn primary" data-capgo>캡처</button>`;
    document.querySelector('.composer')?.before(bar) || $story.after(bar);
    bar.addEventListener('click', (e) => {
      if (e.target.closest('[data-capx]')) { cap = null; drawCapBar(); }
      else if (e.target.closest('[data-capgo]')) doCapture();
    });
    bar.querySelector('[data-capst]').onchange = (e) => { cap.status = e.target.checked; };
  }
  let capBound = false;
  function startCapture(id) {
    if (!capBound) {
      capBound = true;
      $inner.addEventListener('click', (e) => {
        if (!cap || e.target.closest('button, a, summary, details, iframe')) return;
        const t = e.target.closest('.turn'); if (!t) return;
        e.stopPropagation(); cap.b = t.id.slice(2); drawCapBar();
      }, true);
    }
    cap = { a: id, b: id, status: false }; drawCapBar(); toast('캡처할 마지막 메시지를 눌러 주세요.');
  }
  async function doCapture() {
    const ids = capIds(); if (!ids.length) return;
    const go = document.querySelector('[data-capgo]'); if (go) { go.disabled = true; go.textContent = '만드는 중…'; }
    const wrap = document.createElement('div'); wrap.className = 'cap-stage';
    const names = isGrp() ? members.map((m) => m.name).join(' · ') : character.name;
    const day = new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
    wrap.innerHTML = `<div class="cap-paper"><div class="cap-head"><img src="/art/st-heads.webp" alt=""><div><b>${esc(names)}</b><span>${esc(chat.title)} · ${day}</span></div></div><div class="story-inner cap-inner"></div><div class="cap-foot">🐾 SUMSUM HOUSE</div></div>`;
    const inner = wrap.querySelector('.cap-inner');
    for (const id of ids) {
      const src = document.getElementById(`m-${id}`); if (!src) continue;
      const t = src.cloneNode(true);
      t.classList.remove('cap-on', 'last', 'streaming'); t.removeAttribute('id');
      t.querySelectorAll('.tools, .turn-foot, .br-mark, details.think, .st-wait').forEach((x) => x.remove());
      if (!cap.status) t.querySelectorAll('.st-card').forEach((x) => x.remove());
      else t.querySelectorAll('.st-card').forEach((x) => { x.open = true; x.querySelector('.st-tools')?.remove(); });
      t.querySelectorAll('.jsx-slot').forEach((x) => { x.innerHTML = '<div class="cap-jsx">[ UI 컴포넌트 ]</div>'; });
      t.querySelectorAll('iframe').forEach((x) => x.replaceWith(Object.assign(document.createElement('div'), { className: 'cap-jsx', textContent: '[ UI 컴포넌트 ]' })));
      inner.appendChild(t);
    }
    document.body.appendChild(wrap);
    try {
      const { domToBlob } = await import('/vendor/modern-screenshot.mjs');
      await Promise.all([...wrap.querySelectorAll('img')].map((im) => (im.complete ? 0 : new Promise((ok) => { im.onload = im.onerror = ok; }))));
      const paper = wrap.querySelector('.cap-paper');
      const scale = paper.offsetHeight > 7000 ? 1 : 2;
      const blob = await domToBlob(paper, { scale, type: 'image/png', backgroundColor: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#fffaf3' });
      showCapture(blob, `${names}-${ids.length}.png`.replace(/[^\p{L}\p{N} ._-]/gu, ''));
      cap = null; drawCapBar();
    } catch (err) { toast(`캡처를 못 만들었어요: ${err.message}`); if (go) { go.disabled = false; go.textContent = '캡처'; } }
    wrap.remove();
  }
  function showCapture(blob, name) {
    const url = URL.createObjectURL(blob);
    const file = new File([blob], name, { type: 'image/png' });
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = `<div class="model-sheet cap-sheet" role="dialog" aria-modal="true" aria-label="대화 캡처"><div class="vhead"><b>대화 캡처</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
      <div class="cap-prev"><img src="${url}" alt="캡처 미리보기"></div>
      <div style="display:flex;gap:8px"><a class="btn primary" href="${url}" download="${esc(name)}">저장</a>${canShare ? '<button class="btn" data-share>공유</button>' : ''}</div>
      <p class="note">휴대폰에서는 이미지를 길게 눌러 사진에 저장할 수도 있어요.</p></div>`;
    const close = () => { bg.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
    bg.addEventListener('click', async (e) => {
      if (e.target === bg || e.target.closest('.close')) return close();
      if (e.target.closest('[data-share]')) { try { await navigator.share({ files: [file], title: name }); } catch { /* 취소 */ } }
    });
    document.body.appendChild(bg);
  }
  // 다시 쓰기: 지시를 적어서 / 그냥
  function openRegen() {
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = `<div class="model-sheet" role="dialog" aria-modal="true" aria-label="다시 쓰기"><div class="vhead"><b>다시 쓰기</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
      <label class="mk-field"><span class="lbl">이번만 이렇게 써 줘 <small>(비워도 돼요)</small></span><textarea class="field" id="rgNote" rows="3" placeholder="예: 더 다정하게, 대사를 늘려서, 시우가 먼저 우산을 건네게"></textarea></label>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-rg="note">지시대로 다시 쓰기</button><button class="btn" data-rg="plain">그냥 다시 쓰기</button></div>
      <p class="note">지시는 이번 답변에만 쓰이고 기록에는 남지 않아요. 앞 답변은 ‹ › 로 넘겨 다시 볼 수 있어요.</p></div>`;
    bg.addEventListener('click', (e) => {
      if (e.target === bg || e.target.closest('.close')) return bg.remove();
      const b = e.target.closest('[data-rg]'); if (!b) return;
      const note = b.dataset.rg === 'note' ? bg.querySelector('#rgNote').value.trim() : '';
      if (b.dataset.rg === 'note' && !note) { toast('지시를 적어 주세요. 그냥 다시 쓰려면 옆 버튼을 눌러요.'); return; }
      bg.remove(); run(`/api/chats/${chatId}/regenerate`, note ? { note } : undefined);
    });
    document.body.appendChild(bg); setTimeout(() => bg.querySelector('#rgNote')?.focus(), 50);
  }
  function openDelete(m) {
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    const later = messages.length - 1 - messages.findIndex((x) => x.id === m.id);
    bg.innerHTML = `<div class="model-sheet" role="dialog" aria-modal="true" aria-label="지우기"><div class="vhead"><b>지우기</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
      <button class="model-opt" data-dl="only"><b>이 메시지만 지우기</b><span>앞뒤 이야기는 그대로 둬요.</span></button>
      ${later ? `<button class="model-opt" data-dl="all"><b>여기서부터 전부 지우기</b><span>이 메시지와 뒤의 ${later}개를 지워요.</span></button>` : ''}</div>`;
    bg.addEventListener('click', async (e) => {
      if (e.target === bg || e.target.closest('.close')) return bg.remove();
      const b = e.target.closest('[data-dl]'); if (!b) return;
      bg.remove();
      await api(`/api/messages/${m.id}${b.dataset.dl === 'only' ? '?only=1' : ''}`, { method: 'DELETE' });
      messages = (await api(`/api/chats/${chatId}`)).messages; drawMessages();
    });
    document.body.appendChild(bg);
  }
  function openBookmarks() {
    const list = messages.filter((x) => x.bookmark);
    const who = (x) => (x.role === 'user' ? (settings.user_name || '나') : isGrp() ? (memberOf(x.speaker_id || character.id)?.name || '') : character.name);
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = `<div class="model-sheet" role="dialog" aria-modal="true" aria-label="북마크"><div class="vhead"><b>북마크 ${list.length}개</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
      <div id="bmList"></div></div>`;
    const ex = (x) => esc(x.content.replace(/```[\s\S]*?```/g, '').replace(/\s+/g, ' ').slice(0, 80));
    let editing = null;
    const drawList = () => {
      const list = messages.filter((x) => x.bookmark);
      bg.querySelector('.vhead b').textContent = `북마크 ${list.length}개`;
      bg.querySelector('#bmList').innerHTML = list.length ? list.map((x) => editing === x.id
        ? `<div class="bm-row editing"><input class="field" id="bmNote" maxlength="100" value="${esc(x.bookmark_note)}" placeholder="북마크 이름 (예: 시우가 처음 웃은 장면)"><div class="bm-acts"><button class="btn primary" data-bmsave="${x.id}">저장</button><button class="btn" data-bmcancel>취소</button></div></div>`
        : `<div class="bm-row"><button class="bm-go" data-bmgo="${x.id}"><b>${x.bookmark_note ? `🔖 ${esc(x.bookmark_note)}` : `${esc(who(x))} · ${messages.indexOf(x) + 1}번째`}</b><span>${x.bookmark_note ? `${esc(who(x))} · ` : ''}${ex(x)}…</span></button><div class="bm-acts"><button class="icon-btn" data-bmedit="${x.id}" aria-label="이름 고치기">${ICON.edit}</button><button class="icon-btn" data-bmdel="${x.id}" aria-label="북마크 빼기">${ICON.trash}</button></div></div>`).join('')
        : '<p class="muted" style="margin:6px 0">아직 북마크가 없어요. 메시지 아래 🔖 버튼으로 표시해 두세요.</p>';
      if (editing) setTimeout(() => bg.querySelector('#bmNote')?.focus(), 30);
    };
    bg.addEventListener('click', async (e) => {
      if (e.target === bg || e.target.closest('.close')) return bg.remove();
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.bmgo) { bg.remove(); focusTurn(d.bmgo); return; }
      if (d.bmedit) { editing = d.bmedit; drawList(); return; }
      if ('bmcancel' in d) { editing = null; drawList(); return; }
      if (d.bmsave) { const m = messages.find((x) => x.id === d.bmsave); const r = await api(`/api/messages/${m.id}`, { method: 'PATCH', body: { bookmark_note: bg.querySelector('#bmNote').value } }); m.bookmark_note = r.bookmark_note; editing = null; drawList(); return; }
      if (d.bmdel) { const m = messages.find((x) => x.id === d.bmdel); await api(`/api/messages/${m.id}`, { method: 'PATCH', body: { bookmark: false } }); m.bookmark = false; drawList(); drawMessages(); return; }
    });
    bg.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'bmNote') bg.querySelector('[data-bmsave]')?.click(); });
    document.body.appendChild(bg); drawList();
  }
  // 실시간 보여주기를 끈 경우: 다 쓸 때까지(병기면 번역까지) 답변을 가려 둔다
  let holdId = null;
  const holdOn = () => settings.stream_show === false;
  const holdHtml = (n) => `<div class="hold-wait"><img src="${ART.HELPER}" alt=""><span>다 쓰면 한 번에 보여 드릴게요…${n ? ` <small>${n0(n)}자</small>` : ''}</span></div>`;
  async function releaseHold() {
    if (!holdId) return;
    const m = messages.find((x) => x.id === holdId);
    if (m && m.role === 'assistant' && (transMode() !== 'off' || transShow.has(m.id)) && textLines(m.content).length) {
      const el = document.querySelector(`#m-${CSS.escape(m.id)} .turn-body`); if (el) el.innerHTML = holdHtml(0).replace('다 쓰면 한 번에 보여 드릴게요…', '번역하는 중이에요…');
      await translateMsg(m, true);
    }
    const id = holdId; holdId = null; drawMessages();
    const t = document.getElementById(`m-${id}`); if (t && view.autoScroll) { programmatic = true; t.scrollIntoView({ block: 'start', behavior: 'smooth' }); setTimeout(() => { programmatic = false; }, 600); }
  }
  let statusMap = Object.fromEntries((data.status || []).map((x) => [x.message_id, x])); let statusBusy = false; let statusErr = null;
  // 상태창 카드 (답변 아래, 기록에는 안 남는다)
  // 🎨 상태창·세계 패널 테마 (대화방마다)
  const HUD_COLORS = [['navy', '남색·금', '#232741', '#d8b46a'], ['noir', '흑·은', '#1b1b1e', '#c9ccd2'], ['wine', '자주·금', '#3a1a28', '#e0b872'], ['crimson', '진홍·금', '#3a1417', '#e6b85c'], ['forest', '숲·동', '#1c2e22', '#c89b62'], ['frost', '푸른·은', '#1d3346', '#cfe3f0'], ['cream', '크림·금', '#fbf1e1', '#c39a55']];
  const hudOn = () => chat.hud_theme === 'game';
  const hudCls = () => (hudOn() ? `hud-game hud-c-${HUD_COLORS.some((c) => c[0] === chat.hud_color) ? chat.hud_color : 'navy'}` : '');
  function applyHud() {
    const el = document.querySelector('.chat-main'); if (!el) return;
    el.className = `chat-main ${hudCls()}`.trim();
  }
  function openHudTheme(after) {
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    const draw = () => {
      bg.innerHTML = `<div class="model-sheet hud-pick" role="dialog" aria-modal="true" aria-label="상태창 테마"><div class="vhead"><b>🎨 상태창 테마</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
        <p class="note" style="margin:0">상태창과 세계 패널에 같이 적용돼요. 이 대화방에만 적용돼요.</p>
        <div class="ym-chips"><button data-hth="" class="${hudOn() ? '' : 'on'}">🐾 기본 (숨숨집)</button><button data-hth="game" class="${hudOn() ? 'on' : ''}">⚔️ 게임풍</button></div>
        ${hudOn() ? `<div class="hud-swatches">${HUD_COLORS.map(([k, l, a, b]) => `<button data-hcol="${k}" class="${(chat.hud_color || 'navy') === k ? 'on' : ''}"><i style="background:linear-gradient(135deg,${a} 55%,${b} 55%)"></i><small>${l}</small></button>`).join('')}</div>` : ''}</div>`;
    };
    bg.addEventListener('click', async (e) => {
      if (e.target === bg || e.target.closest('.close')) return bg.remove();
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.hth != null) { chat.hud_theme = b.dataset.hth; if (!chat.hud_color) chat.hud_color = 'navy'; }
      else if (b.dataset.hcol) chat.hud_color = b.dataset.hcol; else return;
      await api(`/api/chats/${chatId}`, { method: 'PATCH', body: { hud_theme: chat.hud_theme, hud_color: chat.hud_color } });
      applyHud(); drawMessages(); drawWdBar?.(); after?.(); draw();
    });
    draw(); document.body.appendChild(bg);
  }
  function hudFace(name) {
    const m = members.find((x) => x.name === name) || (character?.name === name ? { ...character, has_avatar: character.has_avatar } : null);
    return m ? faceOf(m, 'hud-face') : `<span class="hud-face px"><b>${esc([...(name || '?')][0])}</b></span>`;
  }
  // ⛶ 게임식 상태 화면: 왼쪽 메뉴 · 가운데 캐릭터 그림 · 오른쪽 상태 항목
  function openHudScreen(mid, start = 0) {
    const st = statusMap[mid]; if (!st) return;
    const W0 = WD?.world ? WD : null; const ws = W0?.state || null; const w = W0?.world || null;
    const u = st.user || {};
    const units = [...(st.chars || []).map((c) => ({ ...c, me: false })), ...(u.location || u.outfit || u.pose ? [{ ...u, name: u.name || settings.user_name || '나', me: true }] : [])];
    if (!units.length) return;
    let cur = Math.min(start, units.length - 1);
    const tabs = [['info', '상세'], ['rel', '관계'], ...(w && (w.stats.length || w.money.label || ws?.items?.length) ? [['inv', '소지품']] : []), ...(w?.stages.length ? [['quest', '퀘스트']] : []), ...(st.rumors?.length || ws?.next?.due?.length ? [['news', '소식']] : [])];
    let tab = 'info';
    let fold = (() => { try { return localStorage.getItem('hscFold') === '1'; } catch { return false; } })();
    const palette = hudOn() ? hudCls() : 'hud-game hud-c-navy';
    const artOf = (x) => {
      if (x.me) return '';
      const m = members.find((y) => y.name === x.name) || (character?.name === x.name ? character : null);
      return m?.has_avatar ? `/api/characters/${m.id}/avatar` : m ? hashPick(ART.breeds, m.id) : '';
    };
    const bar = (v, min, max) => `<span class="hsc-bar"><i style="width:${Math.max(0, Math.min(100, ((v - min) / ((max - min) || 1)) * 100))}%"></i></span>`;
    const row = (ic, k, v) => (v ? `<div class="hsc-row"><i>${ic}</i><span>${k}</span><b>${esc(v)}</b></div>` : '');
    const el = document.createElement('div'); el.className = `hud-screen ${palette}`; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '상태 화면');
    const panel = (x) => {
      const aff = ws?.affinity?.[x.name];
      if (tab === 'info') return `<div class="hsc-sec"><h4>✦ 상태</h4>${row('◈', '위치', x.location)}${row('◇', '복장', x.outfit)}${row('◆', '자세', x.pose)}${!x.location && !x.outfit && !x.pose ? '<p class="hsc-empty">기록이 없어요.</p>' : ''}</div>
`;
      if (tab === 'rel') return `<div class="hsc-sec"><h4>✦ 관계</h4>${x.me ? '<p class="hsc-empty">나 자신이에요.</p>' : `${row('♥', '관계', x.relation)}${row('✧', '만난 날', x.met)}
          ${aff && w?.affinity.on ? `<div class="hsc-aff"><div><span>호감도</span><b>${aff.value}</b>${aff.level ? `<small>${esc(aff.level)}</small>` : ''}</div>${bar(aff.value, w.affinity.min, w.affinity.max)}</div>` : ''}
          ${(x.extra || []).map((e) => row('◇', e.label, e.value)).join('')}`}</div>`;
      if (tab === 'inv') return `<div class="hsc-sec"><h4>✦ 능력치</h4>${w.stats.map((s) => `<div class="hsc-stat"><span>${esc(s.label)}</span>${bar(ws?.stats?.[s.label] ?? s.start, s.min, s.max)}<b>${ws?.stats?.[s.label] ?? s.start}</b></div>`).join('')}${w.money.label ? `<div class="hsc-row"><i>◎</i><span>${esc(w.money.label)}</span><b>${Number(ws?.money ?? w.money.start).toLocaleString()}${esc(w.money.unit)}</b></div>` : ''}</div>
        <div class="hsc-sec"><h4>✦ 소지품</h4>${ws?.items?.length ? `<div class="hsc-items">${ws.items.map((i) => `<span>${esc(i)}</span>`).join('')}</div>` : '<p class="hsc-empty">비어 있어요.</p>'}</div>`;
      if (tab === 'quest') { const g = w.stages[ws?.stage?.index ?? 0]; return `<div class="hsc-sec"><h4>✦ 진행 ${((ws?.stage?.index) ?? 0) + 1} / ${w.stages.length}</h4><div class="hsc-steps">${w.stages.map((_, i) => `<i class="${i < (ws?.stage?.index ?? 0) ? 'done' : i === (ws?.stage?.index ?? 0) ? 'now' : ''}"></i>`).join('')}</div>
        ${g ? `<b class="hsc-qt">${esc(g.title)}</b>${g.goal ? `<p class="hsc-text">목표 · ${esc(g.goal)}</p>` : ''}${ws?.stage?.note ? `<p class="hsc-text dim">${esc(ws.stage.note)}</p>` : ''}` : ''}</div>`; }
      return `<div class="hsc-sec"><h4>✦ 주변 소식</h4>${(st.rumors || []).map((r) => `<p class="hsc-text">· ${esc(r)}</p>`).join('') || '<p class="hsc-empty">조용해요.</p>'}</div>
        ${ws?.next?.due?.length ? `<div class="hsc-sec"><h4>✦ 곧 일어날 일</h4>${ws.next.due.map((d) => `<p class="hsc-text">⚡ ${esc(d.title)}</p>`).join('')}</div>` : ''}`;
    };
    const draw = () => {
      const x = units[cur]; const art = artOf(x);
      el.innerHTML = `<header class="hsc-head"><span class="hs-gem">✦</span><div><b>상태창</b><small>STATUS</small></div><span class="hsc-time">${esc(st.time || '')}</span><button class="hsc-x" aria-label="닫기">${ICON.close}</button></header>
        <div class="hsc-main ${fold ? 'folded' : ''}">
          <button class="hsc-fold" data-hsfold aria-label="${fold ? '상태 항목 펴기' : '상태 항목 접기'}" aria-expanded="${!fold}"><img class="hsc-arrow" src="/art/hud-${fold ? 'left' : 'right'}.webp" alt=""></button>
          <div class="hsc-art ${art ? '' : 'none'} ${x.me ? 'me' : ''}" ${art ? `style="background-image:url('${art}')"` : ''}>${!art ? `<span class="hsc-emblem">${x.me ? '✦' : esc([...x.name][0])}</span>` : ''}
</div>
          ${x.thought ? `<p class="hsc-quote">${esc(x.thought)}</p>` : ''}
          <nav class="hsc-rail">${tabs.map(([k, l]) => `<button data-hst="${k}" class="${tab === k ? 'on' : ''}">${l}${tab === k ? '<i>✦</i>' : ''}</button>`).join('')}</nav>
          <aside class="hsc-panel"><div class="hsc-plate"><span class="hs-gem">◆</span><b>${esc(x.name)}</b>${x.met ? `<em>${esc(x.met)}</em>` : ''}</div>${x.relation && !x.me ? `<div class="hsc-sub">${esc(x.relation)}</div>` : x.me ? '<div class="hsc-sub">나</div>' : ''}
            <div class="hsc-scroll">${panel(x)}</div>
            <div class="hsc-btns"><button class="hsc-btn gold" data-hsa="edit">고치기</button><button class="hsc-btn teal" data-hsa="redo">다시 적기</button></div></aside>
          ${units.length > 1 ? `<div class="hsc-picks">${units.map((y, i) => { const a = artOf(y); return `<button data-hsu="${i}" class="${i === cur ? 'on' : ''}" aria-label="${esc(y.name)}"><span ${a ? `style="background-image:url('${a}')"` : ''}>${a ? '' : y.me ? '✦' : esc([...y.name][0])}</span></button>`; }).join('')}</div>` : ''}
        </div>`;
    };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('hsc-x')) { el.remove(); return; }
      if ('hsfold' in b.dataset) { fold = !fold; try { localStorage.setItem('hscFold', fold ? '1' : '0'); } catch { /* 저장 못 해도 괜찮다 */ } draw(); return; }
      if (b.dataset.hst) { tab = b.dataset.hst; if (fold) { fold = false; } draw(); }
      else if (b.dataset.hsu) { cur = Number(b.dataset.hsu); draw(); }
      else if (b.dataset.hsa === 'edit') { el.remove(); openStatusEdit(mid); }
      else if (b.dataset.hsa === 'redo') { el.remove(); $inner.querySelector(`[data-act="stredo"][data-id="${mid}"]`)?.click(); }
    });
    const onKey = (e) => { if (e.key === 'Escape') { el.remove(); document.removeEventListener('keydown', onKey); } };
    document.addEventListener('keydown', onKey);
    draw(); document.body.appendChild(el);
  }
  function statusCardGame(st, open) {
    const row = (ic, k, v) => (v ? `<div class="hs-row"><i>${ic}</i><span>${k}</span><b>${esc(v)}</b></div>` : '');
    const chars = (st.chars || []).map((c, ci) => `<section class="hs-unit">
        <div class="hs-plate" data-act="hudbig" data-id="${st.message_id}" data-u="${ci}">${hudFace(c.name)}<div><b>${esc(c.name)}</b>${c.relation ? `<small>${esc(c.relation)}</small>` : ''}</div>${c.met ? `<em>${esc(c.met)}</em>` : ''}</div>
        ${c.thought ? `<p class="hs-quote">${esc(c.thought)}</p>` : ''}
        <div class="hs-stats">${row('◈', '위치', c.location)}${row('◇', '복장', c.outfit)}${row('◆', '자세', c.pose)}</div>
        ${c.extra?.length ? `<div class="hs-tags">${c.extra.map((e) => `<span>${esc(e.label)} <b>${esc(e.value)}</b></span>`).join('')}</div>` : ''}</section>`).join('');
    const u = st.user || {};
    const user = u.location || u.outfit || u.pose ? `<section class="hs-unit me"><div class="hs-plate"><span class="hud-face px me"><b>✦</b></span><div><b>${esc(u.name || settings.user_name || '나')}</b><small>나</small></div></div><div class="hs-stats">${row('◈', '위치', u.location)}${row('◇', '복장', u.outfit)}${row('◆', '자세', u.pose)}</div></section>` : '';
    return `<details class="st-card hs" ${open ? 'open' : ''}><summary><span class="hs-gem">✦</span><b>${esc(st.time || '상태창')}</b>${st.edited ? '<small>고침</small>' : ''}</summary>
      <div class="hs-body">${chars}${user}
      ${st.rumors?.length ? `<section class="hs-unit hs-news"><div class="hs-title">✧ 주변 소식</div>${st.rumors.map((r) => `<p>${esc(r)}</p>`).join('')}</section>` : ''}
      <div class="st-tools"><button type="button" class="txt-btn gray" data-act="hudbig" data-id="${st.message_id}">크게 보기</button><button type="button" class="txt-btn gray" data-act="hudtheme">테마</button><button type="button" class="txt-btn gray" data-act="stedit" data-id="${st.message_id}">고치기</button><button type="button" class="txt-btn gray" data-act="stredo" data-id="${st.message_id}">다시 적기</button></div></div></details>`;
  }
  function statusCard(st, open) {
    if (hudOn()) return statusCardGame(st, open);
    const row = (k, v) => (v ? `<div class="st-row"><span>${k}</span><b>${esc(v)}</b></div>` : '');
    const chars = (st.chars || []).map((c) => `<div class="st-who"><div class="st-name">${esc(c.name)}</div>
        ${row('위치', c.location)}${row('복장', c.outfit)}${row('자세', c.pose)}
        ${c.thought ? `<div class="st-thought">💭 ${esc(c.thought)}</div>` : ''}
        ${c.relation || c.met || c.extra?.length ? `<div class="st-rel">${c.relation ? `<span>💞 ${esc(c.relation)}</span>` : ''}${c.met ? `<span>만난 지 <b>${esc(c.met)}</b></span>` : ''}${(c.extra || []).map((e) => `<span>${esc(e.label)} <b>${esc(e.value)}</b></span>`).join('')}</div>` : ''}</div>`).join('');
    const u = st.user || {};
    const user = u.location || u.outfit || u.pose ? `<div class="st-who me"><div class="st-name">${esc(u.name || settings.user_name || '나')}</div>${row('위치', u.location)}${row('복장', u.outfit)}${row('자세', u.pose)}</div>` : '';
    return `<details class="st-card" ${open ? 'open' : ''}><summary><span class="st-ic">📋</span><b>${esc(st.time || '상태창')}</b>${st.edited ? '<small>고침</small>' : ''}</summary>
      <div class="st-body">${chars}${user}
      ${st.rumors?.length ? `<div class="st-rumor"><div class="st-name">📢 주변 소식</div>${st.rumors.map((r) => `<p>${esc(r)}</p>`).join('')}</div>` : ''}
      <div class="st-tools"><button type="button" class="txt-btn gray" data-act="hudbig" data-id="${st.message_id}">⛶ 크게 보기</button><button type="button" class="txt-btn gray" data-act="hudtheme">테마</button><button type="button" class="txt-btn gray" data-act="stedit" data-id="${st.message_id}">고치기</button><button type="button" class="txt-btn gray" data-act="stredo" data-id="${st.message_id}">다시 적기</button></div></div></details>`;
  }
  async function pollStatus() {
    if (!chat.status_on) return;
    const last = [...messages].reverse().find((m) => m.role === 'assistant');
    if (!last) return;
    statusBusy = true; drawMessages();
    for (let i = 0; i < 40 && document.body.contains($story); i++) {
      await sleep(i ? 2500 : 1500);
      const r = await api(`/api/chats/${chatId}/status`).catch(() => null); if (!r) continue;
      statusErr = r.error && r.error.message_id === last.id ? r.error.error : null;
      const mine = r.list.find((x) => x.message_id === last.id);
      if (mine && (!statusMap[last.id] || mine.created_at !== statusMap[last.id].created_at) || !r.busy) { statusMap = Object.fromEntries(r.list.map((x) => [x.message_id, x])); break; }
    }
    statusBusy = false; if (document.body.contains($story)) { const f = view.autoScroll && atBottom(); drawMessages(); if (f) toBottom(); }
  }
  async function openStatusEdit(mid) {
    const st = JSON.parse(JSON.stringify(statusMap[mid]));
    const f = (k, l, v, ta) => `<label class="mk-field"><span class="lbl">${l}</span>${ta ? `<textarea class="field" data-sf="${k}" rows="2">${esc(v || '')}</textarea>` : `<input class="field" data-sf="${k}" value="${esc(v || '')}">`}</label>`;
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = `<div class="model-sheet" role="dialog" aria-modal="true" aria-label="상태창 고치기"><div class="vhead"><b>상태창 고치기</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
      ${f('time', '시간', st.time)}
      ${(st.chars || []).map((c, i) => `<h3 class="pl-h3">${esc(c.name)}</h3>${f(`c${i}.location`, '위치', c.location)}${f(`c${i}.outfit`, '복장', c.outfit)}${f(`c${i}.pose`, '자세', c.pose)}${f(`c${i}.thought`, '속마음', c.thought, true)}${f(`c${i}.relation`, '관계', c.relation)}${f(`c${i}.met`, '만난 지 (D+n)', c.met)}${f(`c${i}.extra`, '추가 기록 (한 줄에 하나, 「사귄 지=D+3」)', (c.extra || []).map((e) => `${e.label}=${e.value}`).join('\n'), true)}`).join('')}
      <h3 class="pl-h3">${esc(st.user?.name || '나')}</h3>${f('u.location', '위치', st.user?.location)}${f('u.outfit', '복장', st.user?.outfit)}${f('u.pose', '자세', st.user?.pose)}
      ${f('rumors', '주변 소식 (한 줄에 하나)', (st.rumors || []).join('\n'), true)}
      <button class="btn primary" data-stsave>저장</button><p class="note">고친 상태는 다음 답변부터 반영돼요.</p></div>`;
    const close = () => bg.remove();
    bg.addEventListener('click', async (e) => {
      if (e.target === bg || e.target.closest('.close')) return close();
      if (!e.target.closest('[data-stsave]')) return;
      for (const el of bg.querySelectorAll('[data-sf]')) {
        const k = el.dataset.sf; const v = el.value.trim();
        if (k === 'time') st.time = v;
        else if (k === 'rumors') st.rumors = v.split('\n').map((x) => x.trim()).filter(Boolean);
        else if (k.startsWith('u.')) { st.user = st.user || {}; st.user[k.slice(2)] = v; }
        else { const [ci, key] = k.slice(1).split('.'); const c = st.chars[Number(ci)]; if (key === 'extra') c.extra = v.split('\n').map((x) => x.split('=')).filter((p) => p[0]?.trim() && p[1]?.trim()).map(([l, ...r]) => ({ label: l.trim(), value: r.join('=').trim() })); else c[key] = v; }
      }
      try { statusMap[mid] = await api(`/api/status/${mid}`, { method: 'PUT', body: st }); close(); drawMessages(); toast('상태창을 고쳤어요.'); } catch (err) { toast(err.message); }
    });
    document.body.appendChild(bg);
  }
  const reloadScenes = async () => { scenes = (await api(`/api/chats/${chatId}/scenes`)).map((x) => ({ id: x.id, message_id: x.message_id, caption: x.prompt.caption || '' })); const keep = atBottom(); drawMessages(); if (keep) toBottom(); };
  const scenePeople = () => (isGrp() ? members : [{ id: character.id, name: character.name, has_avatar: character.has_avatar }]);
  const isGrp = () => members.length >= 2;
  const memberOf = (id) => members.find((m) => m.id === id);
  const runner = createRunner({ chatId, character, chatTitle: chat.title, userName: settings.user_name, getMessages: () => messages });
  pageCleanup = () => runner.destroy();
  // 정규식 스크립트 중 「화면에만」은 보이는 글만 바꾼다
  const displayRx = (settings.regex_scripts || []).filter((r) => r.on !== false && r.find && (r.targets || []).includes('display'));
  const showText = (t) => displayRx.reduce((acc, r) => { try { return acc.replace(new RegExp(r.find, (r.flags || 'g').replace(/[^gimsuy]/g, '')), r.replace || ''); } catch { return acc; } }, String(t ?? ''));
  const paintBody = (el, text) => renderInto(el, showText(text), { isBlock: runner.isBlock, onBlock: runner.onBlock });
  let view = loadView(chatId);
  applyView(view);
  let viewerOpen = false;
  let vtab = 'theme';
  let busy = null; // AbortController
  let editing = null;

  $app.innerHTML = `<div class="chat">
    <div class="chat-main">
      <header class="chat-head" id="chatHead">
        <a class="icon-btn" href="${members.length >= 2 ? '#/chats' : `#/char/${esc(character.id)}`}" aria-label="뒤로">${ICON.back}</a>
        ${data.branched ? `<button class="icon-btn br-head" id="brBtn" aria-label="갈림길 보기">${ICON.branch}</button>` : ''}
        <div class="title"><b id="chatName">${esc(members.length >= 2 ? members.map((m) => m.name).join(' · ') : character.name)}</b><span>${esc(chat.title)}</span></div>
        <button class="imp-chip" id="impBtn" type="button"></button>
        <button class="model-chip" id="modelBtn" type="button" aria-label="이 대화의 연결 바꾸기"></button>
        <span class="cache" id="cache" title="최근 답변들의 입력 토큰 중 캐시로 읽은 비율"></span>
        <button class="icon-btn" id="roomBtn" aria-label="이 대화방 메뉴 (기억·펫·커뮤니티·영수증)">${ICON.menu}</button>
        <button class="icon-btn aa" id="aa" aria-label="보기 설정">Aa</button>
      </header>
      <button class="wd-bar" id="wdBar" type="button" hidden aria-label="세계 패널 열기"></button>
      <div class="story" id="story"><div class="story-inner" id="storyInner"></div></div>
      <div class="jump-btns"><button class="jump" id="jumpTop" aria-label="맨 위로" hidden>▲</button><button class="jump" id="jumpBot" aria-label="맨 아래로" hidden>▼</button></div>
      <div class="composer"><div class="gm-bar" id="gmBar" hidden></div><div class="composer-inner">
        <label style="flex:1;display:flex"><span class="sr">이어 쓸 내용</span><textarea id="input" rows="2" placeholder="이야기를 이어 쓰세요…"></textarea></label>
        <button class="icon-btn ooc-btn" id="oocBtn" aria-label="OOC 보관함"><img src="/art/ghost-shield.webp" alt=""></button>
        <button class="icon-btn ghost-btn" id="ghostBtn" aria-pressed="false" aria-label="고스트 모드: 기록 안 남는 이야기 밖 대화"><img src="/art/ghost-plain.webp" alt=""></button>
        <button class="icon-btn send" id="send" aria-label="보내기">${ICON.send}</button>
      </div></div>
    </div>
    <aside class="viewer" id="viewer" hidden aria-label="보기 설정"></aside>
  </div>`;

  const $story = document.getElementById('story');
  const $inner = document.getElementById('storyInner');
  const $input = document.getElementById('input');
  const setPlaceholder = () => { $input.placeholder = !chat.char_lang ? '이야기를 이어 쓰세요…' : chat.lang_scope === 'speech' ? `"따옴표 안 대사"만 ${chat.char_lang}로 바꿔서 보내요…` : `한국어로 쓰면 ${chat.char_lang}로 바꿔서 보내요…`; };
  setPlaceholder();
  const $send = document.getElementById('send');
  const $modelBtn = document.getElementById('modelBtn');
  document.getElementById('brBtn')?.addEventListener('click', () => openBranches(chatId));
  const editMembers = () => openMemberSheet({ title: isGrp() ? '그룹 멤버' : '캐릭터 불러와서 그룹으로', members: members.length ? members : [{ id: character.id, name: character.name, has_avatar: character.has_avatar }],
    onSave: async ({ members: list }) => {
      members = await api(`/api/chats/${chatId}/members`, { method: 'PUT', body: { members: list } });
      document.getElementById('chatName').textContent = isGrp() ? members.map((m) => m.name).join(' · ') : members[0]?.name || character.name;
      drawGm(); drawMessages(); toast(isGrp() ? '멤버를 바꿨어요.' : '1:1 대화가 됐어요.');
    } });
  // 사칭 토글: OFF(기본) = 캐릭터가 내 말·행동을 쓰지 않음, ON = 함께 써도 됨
  const $imp = document.getElementById('impBtn');
  const drawImp = () => {
    const on = !!chat.impersonate;
    $imp.textContent = on ? '사칭 ON' : '사칭 OFF';
    $imp.classList.toggle('on', on);
    $imp.setAttribute('aria-pressed', String(on));
    $imp.setAttribute('aria-label', on ? '사칭 켜짐: 캐릭터가 내 대사·행동도 써요. 눌러서 끄기' : '사칭 꺼짐: 캐릭터가 내 대사·행동을 쓰지 않아요. 눌러서 켜기');
  };
  const toggleImp = async () => {
    const on = !chat.impersonate;
    await api(`/api/chats/${chatId}`, { method: 'PATCH', body: { impersonate: on } });
    chat.impersonate = on ? 1 : 0; drawImp();
    toast(on ? '사칭 ON — 캐릭터가 내 대사·행동도 함께 써요.' : '사칭 OFF — 캐릭터가 내 대사·행동을 쓰지 않고, 쓰면 그 줄부터 잘라요.');
  };
  $imp.onclick = toggleImp; drawImp();
  // 🎲 이벤트 카드: 이야기에 던질 사건 세 장
  function openEvents() {
    const E = { mood: '아무거나', wish: '', cards: null, busy: false, err: '' };
    const MOODS = ['아무거나', '설렘', '위기', '미스터리', '일상', '반전', '코믹', '감동'];
    const KIND = { 설렘: '💗', 위기: '⚠️', 미스터리: '🔮', 일상: '☕', 반전: '🌀', 코믹: '🤭', 감동: '🥹' };
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = '<div class="model-sheet ev-sheet" role="dialog" aria-modal="true" aria-label="이벤트 카드"></div>';
    const sheet = bg.firstChild;
    const draw = () => {
      sheet.innerHTML = `<div class="vhead"><b>🎲 이벤트 카드</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
        <p class="note" style="margin:0">이야기가 잔잔할 때 사건을 던져요. 고른 카드는 OOC로 입력창에 들어가요.</p>
        <div class="ym-chips">${MOODS.map((m) => `<button data-evm="${m}" class="${E.mood === m ? 'on' : ''}">${KIND[m] || '🎲'} ${m}</button>`).join('')}</div>
        <input class="field" id="evWish" value="${esc(E.wish)}" placeholder="바라는 것 (선택) 예: 비 오는 날, 옛 친구 등장">
        <button class="btn primary" data-evgo ${E.busy ? 'disabled' : ''}>${E.busy ? '카드 섞는 중…' : E.cards ? '🎲 다시 뽑기' : '🎲 카드 뽑기'}</button>
        ${E.err ? `<div class="err" role="alert">${esc(E.err)}</div>` : ''}
        ${E.cards ? `<div class="ev-cards">${E.cards.map((c, i) => `<article class="ev-card k-${esc(c.kind)}"><div class="ev-top"><span class="ev-kind">${KIND[c.kind] || '🎲'} ${esc(c.kind)}</span><span class="ev-size" aria-label="크기 ${c.size}">${'●'.repeat(c.size)}${'○'.repeat(3 - c.size)}</span></div>
          <b>${esc(c.title)}</b><p>${esc(c.desc)}</p>${c.hook ? `<p class="ev-hook">→ ${esc(c.hook)}</p>` : ''}
          <div class="ev-acts"><button class="btn" data-evput="${i}">입력창에 넣기</button><button class="btn primary" data-evsend="${i}">바로 일으키기</button></div></article>`).join('')}</div>` : ''}`;
    };
    bg.addEventListener('click', async (e) => {
      if (e.target === bg || e.target.closest('.close')) return bg.remove();
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      const w = sheet.querySelector('#evWish'); if (w) E.wish = w.value;
      if (d.evm) { E.mood = d.evm; draw(); }
      else if ('evgo' in d) { E.busy = true; E.err = ''; draw(); try { E.cards = await api(`/api/chats/${chatId}/events`, { method: 'POST', body: { mood: E.mood, wish: E.wish } }); } catch (err) { E.err = err.message; } E.busy = false; draw(); }
      else if (d.evput != null || d.evsend != null) {
        const c = E.cards[Number(d.evput ?? d.evsend)];
        $input.value = $input.value.trim() ? `${$input.value.trimEnd()}\n${c.ooc}` : c.ooc; autoGrow(); bg.remove();
        if (d.evsend != null) send(); else $input.focus();
      }
    });
    document.body.appendChild(bg); draw();
  }
  // 🗺️ 인물 관계도·연표
  function openChronicle() {
    let C = null; let tab = 'map'; let pick = null; let busy = ''; let err = '';
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = '<div class="model-sheet cr-sheet" role="dialog" aria-modal="true" aria-label="인물 관계도와 연표"></div>';
    const sheet = bg.firstChild;
    const MOOD = { '-2': '#d9534f', '-1': '#e89a4a', 0: '#b9ad9f', 1: '#6fae7c', 2: '#e0709a' };
    const layout = (people, links) => {
      // 작은 힘 배치: 연결된 사람끼리 당기고 모두 서로 밀어낸다. 주인공은 가운데
      const W = 360, H = 340; const n = people.length;
      const main = people.findIndex((p) => p.name === character?.name);
      const P = people.map((p, i) => { const a = (i / Math.max(1, n)) * Math.PI * 2; return { ...p, x: W / 2 + Math.cos(a) * 120, y: H / 2 + Math.sin(a) * 110 }; });
      if (main >= 0) { P[main].x = W / 2; P[main].y = H / 2; }
      const idx = new Map(P.map((p, i) => [p.name, i]));
      const E = links.map((l) => [idx.get(l.a), idx.get(l.b)]).filter(([a, b]) => a != null && b != null);
      for (let it = 0; it < 260; it++) {
        const f = P.map(() => [0, 0]);
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
          let dx = P[i].x - P[j].x, dy = P[i].y - P[j].y; const d2 = Math.max(80, dx * dx + dy * dy); const k = 5200 / d2; const d = Math.sqrt(d2);
          f[i][0] += (dx / d) * k; f[i][1] += (dy / d) * k; f[j][0] -= (dx / d) * k; f[j][1] -= (dy / d) * k;
        }
        for (const [a, b] of E) { const dx = P[b].x - P[a].x, dy = P[b].y - P[a].y; const d = Math.max(1, Math.hypot(dx, dy)); const k = (d - 120) * 0.03; f[a][0] += (dx / d) * k; f[a][1] += (dy / d) * k; f[b][0] -= (dx / d) * k; f[b][1] -= (dy / d) * k; }
        for (let i = 0; i < n; i++) { if (i === main) continue; P[i].x = Math.max(30, Math.min(W - 30, P[i].x + f[i][0] + (W / 2 - P[i].x) * 0.004)); P[i].y = Math.max(28, Math.min(H - 36, P[i].y + f[i][1] + (H / 2 - P[i].y) * 0.004)); }
      }
      // 빈 곳 없이 판을 채우도록 늘린다
      if (n > 1) {
        const xs = P.map((p) => p.x), ys = P.map((p) => p.y);
        const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
        for (const p of P) { p.x = 44 + ((p.x - x0) / Math.max(1, x1 - x0)) * (W - 88); p.y = 34 + ((p.y - y0) / Math.max(1, y1 - y0)) * (H - 80); }
      }
      return { P, idx, W, H };
    };
    const mapSvg = () => {
      if (!C.people.length) return '<p class="note">아직 정리된 인물이 없어요.</p>';
      const { P, idx, W, H } = layout(C.people, C.links);
      const on = (l) => !pick || l.a === pick || l.b === pick;
      const edges = C.links.map((l) => { const a = P[idx.get(l.a)], b = P[idx.get(l.b)]; if (!a || !b) return ''; const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        return `<g class="cr-e ${on(l) ? '' : 'dim'}"><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${MOOD[l.mood]}" stroke-width="${Math.abs(l.mood) === 2 ? 3 : 2}" ${l.mood < 0 ? 'stroke-dasharray="5 4"' : ''}/>${l.label ? `<text x="${mx}" y="${my}" class="cr-el">${esc(l.label)}</text>` : ''}</g>`; }).join('');
      const nodes = P.map((p) => { const rel = !pick || p.name === pick || C.links.some((l) => (l.a === pick && l.b === p.name) || (l.b === pick && l.a === p.name));
        return `<g class="cr-n ${rel ? '' : 'dim'} ${p.name === pick ? 'on' : ''} ${p.me ? 'me' : ''} ${p.gone ? 'gone' : ''}" data-crp="${esc(p.name)}"><circle cx="${p.x}" cy="${p.y}" r="${p.name === character?.name ? 20 : 16}"/><text x="${p.x}" y="${p.y + 5}" class="cr-ini">${esc([...p.name][0])}</text><text x="${p.x}" y="${p.y + (p.name === character?.name ? 36 : 31)}" class="cr-nm">${esc(p.name)}</text></g>`; }).join('');
      return `<svg class="cr-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="인물 관계도">${edges}${nodes}</svg>
        <div class="cr-legend">${[[2, '깊은 애정'], [1, '호의'], [0, '보통'], [-1, '껄끄러움'], [-2, '적대']].map(([m, l]) => `<span><i style="background:${MOOD[m]}"></i>${l}</span>`).join('')}</div>`;
    };
    const personCard = () => {
      const p = C.people.find((x) => x.name === pick); if (!p) return '<p class="note" style="margin:0">인물을 누르면 그 사람의 관계만 보여요.</p>';
      const rel = C.links.filter((l) => l.a === p.name || l.b === p.name);
      return `<div class="cr-card"><b>${esc(p.name)}${p.me ? ' (나)' : ''}${p.gone ? ' · 떠남' : ''}</b>${p.role ? `<small>${esc(p.role)}</small>` : ''}${p.note ? `<p>${esc(p.note)}</p>` : ''}
        ${rel.length ? `<div class="wd-chips">${rel.map((l) => `<span style="border-color:${MOOD[l.mood]}">${esc(l.a === p.name ? l.b : l.a)} · ${esc(l.label || '관계')}</span>`).join('')}</div>` : ''}</div>`;
    };
    const timeline = () => C.timeline.length ? `<ol class="cr-tl">${C.timeline.map((t) => `<li><i></i><div><div class="cr-tl-h">${t.when ? `<small>${esc(t.when)}</small>` : ''}<b>${esc(t.title)}</b></div>${t.desc ? `<p>${esc(t.desc)}</p>` : ''}
        <div class="cr-tl-f">${t.who.map((w) => `<span>${esc(w)}</span>`).join('')}${t.n && messages[t.n - 1] ? `<button class="txt-btn" data-crgo="${t.n}">#${t.n} 보러 가기</button>` : ''}</div></div></li>`).join('')}</ol>` : '<p class="note">아직 정리된 사건이 없어요.</p>';
    const draw = () => {
      const left = C ? Math.max(0, C.total - C.upto) : 0;
      sheet.innerHTML = `<div class="vhead"><b>🗺️ 인물 관계도 · 연표</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
        ${!C ? '<p class="note">불러오는 중…</p>' : busy ? `<div class="mv-busy"><img src="/art/st-cat-box.webp" alt=""><span>${esc(busy)}</span></div>` : `
        <div class="ym-chips"><button data-crt="map" class="${tab === 'map' ? 'on' : ''}">관계도</button><button data-crt="tl" class="${tab === 'tl' ? 'on' : ''}">연표 ${C.timeline.length || ''}</button></div>
        ${err ? `<div class="err" role="alert">${esc(err)}</div>` : ''}
        ${!C.upto ? `<p class="note" style="margin:0">지금까지의 이야기를 읽고 등장인물·관계·큰 사건을 정리해요. 메시지 ${C.total}개${C.total > 200 ? ' — 길어서 몇 분 걸려요' : ''}.</p><button class="btn primary" data-crrun>정리하기</button>`
          : tab === 'map' ? `${mapSvg()}${personCard()}` : timeline()}
        ${C.upto ? `<div class="cr-foot"><span class="muted" style="font-size:12px">메시지 ${C.upto}번째까지 정리${left ? ` · 새 메시지 ${left}개` : ''}</span>${left ? '<button class="btn primary" data-crrun>새 내용 정리</button>' : ''}<button class="btn" data-crreset>처음부터</button></div>` : ''}`}`;
    };
    const run = async (reset) => {
      err = ''; busy = '이야기를 읽고 있어요…'; draw();
      const tick = setInterval(async () => { const r = await api(`/api/chats/${chatId}/chronicle`).catch(() => null); if (r?.busy?.of) { busy = `이야기를 읽고 있어요… (${r.busy.step}/${r.busy.of})`; draw(); } }, 3000);
      try { await mvRun(`/api/chats/${chatId}/chronicle`, { reset: !!reset }); } catch (e) { err = e.message; }
      clearInterval(tick); busy = ''; C = await api(`/api/chats/${chatId}/chronicle`); draw();
    };
    bg.addEventListener('click', async (e) => {
      if (e.target === bg || e.target.closest('.close')) return bg.remove();
      const node = e.target.closest('[data-crp]'); if (node) { pick = pick === node.dataset.crp ? null : node.dataset.crp; draw(); return; }
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.crt) { tab = d.crt; draw(); }
      else if ('crrun' in d) run(false);
      else if ('crreset' in d) { if (confirm('처음부터 다시 정리할까요? (손으로 고친 건 없어요. 비용이 다시 들어요)')) run(true); }
      else if (d.crgo) { const m = messages[Number(d.crgo) - 1]; if (m) { bg.remove(); focusTurn(m.id); } }
    });
    document.body.appendChild(bg); draw();
    api(`/api/chats/${chatId}/chronicle`).then((r) => { C = r; if (r.busy) run(false); else draw(); }).catch((e) => { C = { people: [], links: [], timeline: [], upto: 0, total: 0 }; err = e.message; draw(); });
  }
  // 🌍 세계 패널: 세계관이 붙은 캐릭터면 시간·장소·단계를 머리 아래 띠로, 누르면 자세히
  let WD = null; let wdBusy = false;
  const $wdBar = document.getElementById('wdBar');
  function drawWdBar() {
    if (!WD?.world) { $wdBar.hidden = true; return; }
    const st = WD.state || {}; const w = WD.world;
    const g = st.stage && w.stages[st.stage.index];
    $wdBar.hidden = false;
    $wdBar.classList.toggle('off', !WD.on);
    $wdBar.innerHTML = WD.on ? `${wdBusy ? '<span class="wd-spin">🌍</span>' : '🌍'}${st.time ? `<span>⏰ ${esc(st.time.replace(/^\d{4}\//, ''))}</span>` : ''}${st.location ? `<span>📍 ${esc(st.location)}</span>` : ''}${g ? `<span>🎬 ${st.stage.index + 1}. ${esc(g.title)}</span>` : ''}${WD.error ? '<span class="wd-err">⚠ 정리 실패</span>' : ''}${!st.time && !st.location && !g ? '<span>세계 패널</span>' : ''}`
      : '🌍 <span>세계 진행 꺼짐</span>';
  }
  async function loadWorld() { WD = await api(`/api/chats/${chatId}/world`).catch(() => null); wdBusy = !!WD?.busy; drawWdBar(); if (wdBusy) pollWorld(); }
  async function pollWorld() {
    if (!WD?.world || !WD.on) return;
    wdBusy = true; drawWdBar();
    for (let i = 0; i < 40 && document.body.contains($story); i++) {
      await sleep(i ? 2500 : 2000);
      const r = await api(`/api/chats/${chatId}/world`).catch(() => null); if (!r) continue;
      WD = r; if (!r.busy) break;
    }
    wdBusy = false; if (document.body.contains($story)) { drawWdBar(); const open = document.querySelector('.wd-sheet'); if (open) openWorldPanel(true); }
  }
  function openWorldPanel(refreshOnly = false) {
    document.querySelector('.wd-sheet')?.closest('.sheet-bg')?.remove();
    if (refreshOnly && !WD) return;
    const w = WD.world; let st = structuredClone(WD.state || {}); let edit = false;
    const bar = (v, min, max) => `<span class="wd-barv"><i style="width:${Math.max(0, Math.min(100, ((v - min) / ((max - min) || 1)) * 100))}%"></i></span>`;
    const bg = document.createElement('div'); bg.className = `sheet-bg ${hudCls()}`;
    const render = () => {
      bg.className = `sheet-bg ${hudCls()}`;
      const g = st.stage && w.stages[st.stage.index];
      const affs = Object.entries(st.affinity || {}).sort((a, b) => (st.met?.includes(b[0]) ? 1 : 0) - (st.met?.includes(a[0]) ? 1 : 0));
      const inp = (k, v, type = 'text') => `<input class="field" data-we="${k}" type="${type}" value="${esc(v ?? '')}">`;
      bg.innerHTML = `<div class="model-sheet wd-sheet" role="dialog" aria-modal="true" aria-label="세계 패널"><div class="vhead"><b>🌍 ${esc(w.title || '세계')}</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
        ${WD.start ? '<p class="note" style="margin:0">첫 답변 전 시작 상태예요. 답변이 끝날 때마다 AI가 정리해요.</p>' : ''}
        ${WD.error ? `<div class="err" role="alert">정리하지 못했어요: ${esc(WD.error.error)}</div>` : ''}
        <section class="wd-sec"><h3>지금</h3>${edit ? `<div class="two"><label class="mk-field"><span class="lbl">시간</span>${inp('time', st.time)}</label><label class="mk-field"><span class="lbl">장소</span>${inp('location', st.location)}</label></div><label class="mk-field"><span class="lbl">곁에 있는 인물 (쉼표)</span>${inp('present', (st.present || []).join(', '))}</label>`
          : `<div class="wd-now">${st.time ? `<span>⏰ ${esc(st.time)}</span>` : ''}${st.location ? `<span>📍 ${esc(st.location)}</span>` : ''}</div>${st.present?.length ? `<div class="wd-chips">${st.present.map((n) => `<span>👤 ${esc(n)}</span>`).join('')}</div>` : ''}`}
          ${st.log && !edit ? `<p class="note" style="margin:0">방금: ${esc(st.log)}</p>` : ''}</section>
        ${w.stages.length ? `<section class="wd-sec"><h3>진행 단계 ${(st.stage?.index ?? 0) + 1} / ${w.stages.length}</h3>${edit ? `<select class="field" data-we="stage">${w.stages.map((x, i) => `<option value="${i}" ${i === st.stage?.index ? 'selected' : ''}>${i + 1}. ${esc(x.title)}</option>`).join('')}</select>`
          : `<div class="wd-steps">${w.stages.map((x, i) => `<i class="${i < st.stage.index ? 'done' : i === st.stage.index ? 'now' : ''}"></i>`).join('')}</div>${g ? `<b>${esc(g.title)}</b>${g.goal ? `<p class="note" style="margin:0">목표: ${esc(g.goal)}</p>` : ''}${st.stage.note ? `<p class="note" style="margin:0">진행: ${esc(st.stage.note)}</p>` : ''}` : ''}`}</section>` : ''}
        ${w.stats.length || w.money.label ? `<section class="wd-sec"><h3>${esc(settings.user_name || '나')}의 수치</h3>${w.stats.map((x) => `<div class="wd-stat"><span>${esc(x.label)}</span>${edit ? inp(`stat:${x.label}`, st.stats?.[x.label] ?? x.start, 'number') : `${bar(st.stats?.[x.label] ?? x.start, x.min, x.max)}<b>${st.stats?.[x.label] ?? x.start}</b>`}</div>`).join('')}
          ${w.money.label ? `<div class="wd-stat"><span>${esc(w.money.label)}</span>${edit ? inp('money', st.money ?? 0, 'number') : `<b class="wd-money">${Number(st.money ?? 0).toLocaleString()}${esc(w.money.unit)}</b>`}</div>` : ''}</section>` : ''}
        <section class="wd-sec"><h3>소지품</h3>${edit ? inp('items', (st.items || []).join(', ')) : st.items?.length ? `<div class="wd-chips">${st.items.map((n) => `<span>🎒 ${esc(n)}</span>`).join('')}</div>` : '<p class="note" style="margin:0">비어 있어요.</p>'}</section>
        ${w.affinity.on && affs.length ? `<section class="wd-sec"><h3>호감도</h3>${affs.map(([n, a]) => `<div class="wd-stat ${st.met?.includes(n) || st.present?.includes(n) ? '' : 'unmet'}"><span>${esc(n)}</span>${edit ? inp(`aff:${n}`, a.value, 'number') : `${bar(a.value, w.affinity.min, w.affinity.max)}<b>${a.value}</b>${a.level ? `<small>${esc(a.level)}</small>` : ''}`}</div>`).join('')}</section>` : ''}
        ${!edit && (st.next?.may_appear?.length || st.next?.due?.length) ? `<section class="wd-sec"><h3>다음 장면에 챙길 것</h3>${(st.next.may_appear || []).map((x) => `<p class="note" style="margin:0">👤 ${esc(x.name)}${x.why ? ` — ${esc(x.why)}` : ''}</p>`).join('')}${(st.next.due || []).map((x) => `<p class="note" style="margin:0">⚡ ${esc(x.title)}${x.why ? ` — ${esc(x.why)}` : ''}</p>`).join('')}</section>` : ''}
        <div class="wd-foot">${edit ? '<button class="btn" data-wa="cancel">취소</button><button class="btn primary" data-wa="save">저장</button>'
          : `<label class="un-sw"><span>진행</span><button type="button" class="switch" data-wa="on" aria-pressed="${!!WD.on}" aria-label="세계 진행"></button></label><a class="btn" href="#/world/${esc(chat.character_id)}">공방</a><button class="btn" data-wa="theme">테마</button><button class="btn" data-wa="edit">고치기</button><button class="btn primary" data-wa="refresh" ${wdBusy || WD.start ? 'disabled' : ''}>${wdBusy ? '정리 중…' : '다시 정리'}</button>`}</div></div>`;
    };
    const readEdit = () => {
      bg.querySelectorAll('[data-we]').forEach((el) => {
        const k = el.dataset.we; const v = el.value;
        if (k === 'time' || k === 'location') st[k] = v;
        else if (k === 'present' || k === 'items') st[k] = v.split(',').map((x) => x.trim()).filter(Boolean);
        else if (k === 'stage') st.stage = { ...(st.stage || {}), index: Number(v) };
        else if (k === 'money') st.money = Number(v) || 0;
        else if (k.startsWith('stat:')) st.stats = { ...(st.stats || {}), [k.slice(5)]: Number(v) || 0 };
        else if (k.startsWith('aff:')) { const n = k.slice(4); st.affinity = { ...(st.affinity || {}), [n]: { ...(st.affinity?.[n] || {}), value: Number(v) || 0 } }; }
      });
    };
    bg.addEventListener('click', async (e) => {
      if (e.target === bg || e.target.closest('.close')) return bg.remove();
      const a = e.target.closest('[data-wa]')?.dataset.wa; if (!a) return;
      if (a === 'theme') { openHudTheme(render); return; }
      if (a === 'edit') { edit = true; render(); }
      else if (a === 'cancel') { edit = false; st = structuredClone(WD.state || {}); render(); }
      else if (a === 'save') { readEdit(); await api(`/api/chats/${chatId}/world`, { method: 'PUT', body: { state: st } }); WD.state = st; edit = false; render(); drawWdBar(); toast('고쳤어요. 다음 답변부터 반영돼요.'); }
      else if (a === 'on') { WD.on = !WD.on; await api(`/api/chats/${chatId}/world`, { method: 'PUT', body: { on: WD.on } }); render(); drawWdBar(); toast(WD.on ? '세계 진행을 켰어요.' : '세계 진행을 껐어요. 세계 규칙은 로어북으로만 들어가요.'); }
      else if (a === 'refresh') { wdBusy = true; render(); drawWdBar(); try { await api(`/api/chats/${chatId}/world/refresh`, { method: 'POST' }); } catch (err) { toast(err.message); } wdBusy = false; await loadWorld(); st = structuredClone(WD.state || {}); render(); }
    });
    render(); document.body.appendChild(bg);
  }
  $wdBar.onclick = () => WD && openWorldPanel();
  loadWorld(); applyHud();
  // 💌 안 읽은 편지가 있으면 머리 아래에 봉투 칩
  api(`/api/chats/${chatId}/mail`).then((m) => {
    const n = m.list.filter((x) => x.dir === 'in' && x.status === 'new').length;
    if (!n || !document.body.contains($story)) return;
    const chip = document.createElement('button'); chip.className = 'mail-chip'; chip.type = 'button';
    chip.innerHTML = `<img src="/art/ext-mail.webp" alt=""><span>${esc(character?.name || '')}의 ${m.list.find((x) => x.dir === 'in' && x.status === 'new')?.kind === 'parcel' ? '택배' : '편지'} ${n}통</span>`;
    chip.onclick = () => { sessionStorage.setItem('mailBack', `#/chat/${chatId}`); location.hash = `#/mail/${chatId}`; };
    document.querySelector('.chat-main')?.appendChild(chip);
  }).catch(() => {});
  document.getElementById('roomBtn').onclick = () => openRoomMenu(chatId, [
    { key: 'unote', label: `유저노트${chat.user_note && chat.user_note_on !== 0 ? ' ●' : ''}`, icon: ICON.edit, run: openUserNote },
    ...(WD?.world ? [{ key: 'world', label: '세계 패널', icon: '<b style="font-size:16px">🌍</b>', run: () => openWorldPanel() }] : []),
    { key: 'qna', label: '멍냥 Q&A', icon: '<img src="/art/qna.webp" alt="" style="width:26px;height:auto">', run: () => { sessionStorage.setItem('mailBack', `#/chat/${chatId}`); location.hash = `#/qna/${chatId}`; } },
    { key: 'mail', label: '우편함', icon: '<img src="/art/ext-mail.webp" alt="" style="width:26px;height:auto">', run: () => { sessionStorage.setItem('mailBack', `#/chat/${chatId}`); location.hash = `#/mail/${chatId}`; } },
    { key: 'aqua', label: '수족관', icon: '<img src="/art/ext-aqua.webp" alt="" style="width:26px;height:auto">', run: () => { sessionStorage.setItem('mailBack', `#/chat/${chatId}`); location.hash = `#/aqua/${chatId}`; } },
    { key: 'salon', label: '숨숨살롱', icon: '<img src="/art/salon-s.webp" alt="" style="width:24px;height:24px">', run: () => openSalon({ chatId, api, esc, toast, ICON, character, userName: settings.user_name || '나' }) },
    { key: 'hud', label: '상태창 테마', icon: '<b style="font-size:16px">🎨</b>', run: () => openHudTheme() },
    { key: 'events', label: '이벤트 카드', icon: '<b style="font-size:16px">🎲</b>', run: openEvents },
    { key: 'chron', label: '관계도·연표', icon: '<b style="font-size:16px">🗺️</b>', run: openChronicle },
    { key: 'bookmarks', label: '북마크', icon: ICON.bmark, run: openBookmarks },
    { key: 'trans', label: '번역·병기', icon: ICON.globe2, run: openTransMenu },
    { key: 'status', label: chat.status_on ? '상태창 ON → 끄기' : '상태창 OFF → 켜기', icon: '<b style="font-size:16px">📋</b>', run: async () => {
      const on = !chat.status_on;
      await api(`/api/chats/${chatId}`, { method: 'PATCH', body: { status_on: on } }); chat.status_on = on ? 1 : 0;
      toast(on ? '상태창을 켰어요. 답변이 끝날 때마다 아래에 붙어요.' : '상태창을 껐어요.');
      if (on && !busy && messages.some((m) => m.role === 'assistant')) { api(`/api/chats/${chatId}/status/refresh`, { method: 'POST', body: {} }).catch(() => {}); pollStatus(); } else drawMessages();
    } },
    { key: 'imp', label: chat.impersonate ? '사칭 ON → 끄기' : '사칭 OFF → 켜기', icon: ICON.paw, run: toggleImp },
    { key: 'members', label: isGrp() ? '그룹 멤버' : '그룹으로', icon: ICON.paw, run: editMembers },
    { key: 'pvars', label: '문체 모드', icon: ICON.gear, run: () => openPromptVars(chatId) },
    { key: 'proactive', label: '먼저 말 걸기', icon: ICON.bell, run: () => openProactive(chatId, async () => { messages = (await api(`/api/chats/${chatId}`)).messages; drawMessages(); toBottom(); }) },
    { key: 'album', label: '장면 앨범', icon: ICON.art, run: () => openAlbum(chatId, reloadScenes) },
    { key: 'branches', label: '갈림길', icon: ICON.branch, run: () => openBranches(chatId) },
    { key: 'search', label: '검색', icon: ICON.search, run: () => openChatSearch(chatId, (id) => focusTurn(id)) },
    { key: 'export', label: '내보내기', icon: ICON.download, run: () => openExport(chatId) },
    { key: 'ham', label: '햄도쿠', icon: ICON.ham, run: () => { location.hash = `#/tower/hamdoku/${chatId}`; } },
    { key: 'conn', label: '연결·페르소나', icon: ICON.gear, run: () => $modelBtn.click() },
    { key: 'view', label: '보기 설정', icon: '<b style="font-size:15px">Aa</b>', run: () => document.getElementById('aa').click() }
  ]);
  const curConn = () => (settings.connections || []).find((c) => c.id === chat.connection_id) || (settings.connections || []).find((c) => c.id === settings.default_connection);
  const drawModelChip = () => { const c = curConn(); $modelBtn.textContent = c ? c.name : modelLabel(chat.model || settings.model, settings); $modelBtn.classList.toggle('own', !!chat.connection_id); };
  drawModelChip();
  $modelBtn.onclick = async () => openModelPicker({ settings, current: chat.connection_id || '', personas: await api('/api/personas').catch(() => null), personaId: chat.persona_id || '',
    onPersona: async (pid) => {
      await api(`/api/chats/${chatId}`, { method: 'PATCH', body: { persona_id: pid } });
      chat.persona_id = pid || null; toast('이 대화의 페르소나를 바꿨어요.');
    },
    onPick: async (id) => {
    if ((id || null) === (chat.connection_id || null)) return;
    await api(`/api/chats/${chatId}`, { method: 'PATCH', body: { connection_id: id } });
    chat.connection_id = id || null; chat.model = null; drawModelChip();
    toast(`이제 「${curConn()?.name || '기본 연결'}」로 답해요. 캐시는 처음부터 다시 쌓여요.`);
  } });
  // 방석 구석에 이 대화의 펫(없으면 고양이·강아지)이 앉아 있다
  (async () => {
    const box = document.querySelector('.composer'); if (!box) return;
    try {
      const d = await api(`/api/chats/${chatId}/pet`);
      if (d.state?.pet) {
        const sp = await speciesData();
        box.insertAdjacentHTML('afterbegin', `<a class="chat-pet" href="#/pet/${esc(chatId)}" aria-label="${esc(d.state.pet.name || '펫')} 보러 가기"><img src="${spriteSrc(d.state.pet.species, sp)}" alt=""></a>`);
        return;
      }
    } catch { /* 펫이 없어도 괜찮다 */ }
    box.insertAdjacentHTML('afterbegin', `<img class="chat-peek" src="${hashPick([...ART.pets, ...ART.pairs], chatId)}" alt="">`);
  })();
  const $viewer = document.getElementById('viewer');
  const $head = document.getElementById('chatHead');

  // 그룹: 입력창 위 멤버 줄. 누르면 그 캐릭터가 지금 말해요.
  const $gm = document.getElementById('gmBar');
  function drawGm() {
    $gm.hidden = !isGrp();
    if (!isGrp()) { $gm.innerHTML = ''; return; }
    $gm.innerHTML = members.map((m) => `<button class="gm-chip${m.muted ? ' muted' : ''}" data-speak="${esc(m.id)}" aria-label="${esc(m.name)}가 지금 말하게">${faceOf(m)}<span>${esc(m.name)}${m.muted ? ' 💤' : ''}</span></button>`).join('')
      + `<button class="gm-chip edit" data-gmedit aria-label="멤버 바꾸기">${ICON.edit}</button>`;
  }
  $gm.addEventListener('click', (e) => {
    if (e.target.closest('[data-gmedit]')) { editMembers(); return; }
    const b = e.target.closest('[data-speak]'); if (!b) return;
    if (busy) { toast('지금 답을 쓰는 중이에요.'); return; }
    run(`/api/chats/${chatId}/speak`, { speaker_id: b.dataset.speak });
  });
  drawGm();

  const atBottom = () => $story.scrollHeight - $story.scrollTop - $story.clientHeight < 80;
  let programmatic = false;
  const toBottom = () => { programmatic = true; $story.scrollTop = $story.scrollHeight; requestAnimationFrame(() => { programmatic = false; }); };

  // 답변 글자 수 (코드·HTML·마크다운 기호 빼고). 출력량 범위를 벗어나면 색으로 알려 준다
  function lenTag(text) {
    const n = proseLength(text, { spaces: settings.out_len_spaces !== false });
    if (!n) return '';
    const on = settings.out_len_on; const lo = Number(settings.out_len_min) || 0; const hi = Number(settings.out_len_max) || 0;
    const st = !on || !hi ? '' : n < lo ? ' short' : n > hi ? ' long' : ' ok';
    return `<span class="len-tag${st}" title="코드·HTML·마크다운 기호를 뺀 글자 수 (${settings.out_len_spaces !== false ? '공백 포함' : '공백 제외'})">${n0(n)}자</span>`;
  }
  function drawMessages() {
    const lastAsst = [...messages].reverse().find((m) => m.role === 'assistant');
    $inner.innerHTML = `<div class="chapter"><img src="${hashPick(ART.items, chat.id)}" alt="">${esc(chat.title)}</div>` + messages.map((m) => {
      const cls = m.role === 'user' ? 'u' : 'c';
      if (editing === m.id) {
        return `<div class="turn ${cls}"><textarea class="field edit-box" id="editBox">${esc(m.content)}</textarea>
          <div style="display:flex;gap:8px;margin-top:8px"><button class="btn primary" data-act="saveEdit" data-id="${m.id}">저장</button><button class="btn" data-act="cancelEdit">취소</button></div></div>`;
      }
      const isLast = lastAsst && m.id === lastAsst.id;
      const bm = `<button class="icon-btn${m.bookmark ? ' on' : ''}" data-act="bmark" data-id="${m.id}" aria-label="${m.bookmark ? '북마크 빼기' : '북마크'}" aria-pressed="${!!m.bookmark}">${m.bookmark ? ICON.bmarkOn : ICON.bmark}</button>`;
      const tools = m.role === 'user' ? `<div class="tools u-tools">
          <button class="icon-btn" data-act="copy" data-id="${m.id}" aria-label="복사">${ICON.copy}</button>
          <button class="icon-btn" data-act="edit" data-id="${m.id}" aria-label="수정">${ICON.edit}</button>
          ${bm}
          <button class="icon-btn" data-act="keep" data-id="${m.id}" aria-label="베어포켓에 간직하기">${ICON.keep}</button>
          <button class="icon-btn" data-act="del" data-id="${m.id}" aria-label="지우기">${ICON.trash}</button>
        </div>` : `<div class="tools">
          ${isLast && m.swipe_count > 1 ? `<span class="sw"><button class="icon-btn" data-act="swipe" data-d="-1" data-id="${m.id}" aria-label="이전 답변" ${m.swipe_idx === 0 ? 'disabled' : ''}>${ICON.prev}</button><span>${m.swipe_idx + 1}/${m.swipe_count}</span><button class="icon-btn" data-act="swipe" data-d="1" data-id="${m.id}" aria-label="다음 답변" ${m.swipe_idx >= m.swipe_count - 1 ? 'disabled' : ''}>${ICON.next}</button></span>` : ''}
          ${isLast && messages.length > 1 ? `<button class="icon-btn" data-act="regen" aria-label="다시 쓰기">${ICON.redo}</button>` : ''}
          <button class="icon-btn" data-act="edit" data-id="${m.id}" aria-label="수정">${ICON.edit}</button>
          <button class="icon-btn" data-act="copy" data-id="${m.id}" aria-label="복사">${ICON.copy}</button>
          <button class="icon-btn" data-act="branch" data-id="${m.id}" aria-label="여기서 갈림길 만들기">${ICON.branch}</button>
          <button class="icon-btn" data-act="scene" data-id="${m.id}" aria-label="이 장면 그리기">${ICON.art}</button>
          <button class="icon-btn" data-act="keep" data-id="${m.id}" aria-label="베어포켓에 간직하기">${ICON.keep}</button>
          ${m.role === 'assistant' ? `<button class="icon-btn${transShow.has(m.id) || transMode() !== 'off' ? ' on' : ''}" data-act="trans" data-id="${m.id}" aria-label="${transBusy.has(m.id) ? '번역하는 중' : '번역 병기'}">${transBusy.has(m.id) ? '…' : ICON.globe2}</button>` : ''}
          <button class="icon-btn" data-act="capture" data-id="${m.id}" aria-label="여기서부터 캡처">${ICON.camera}</button>
          ${bm}
          <button class="icon-btn" data-act="del" data-id="${m.id}" aria-label="지우기">${ICON.trash}</button>
        </div>`;
      // 생각 과정(추론 모델)은 접힌 상자로, 영수증 아이콘은 답변마다 늘 보이게
      const think = m.role === 'assistant' && m.thinking ? `<details class="think" ${settings.reasoning_collapsed === false ? 'open' : ''}><summary>💭 생각 과정 <small>${n0(m.thinking.length)}자</small></summary><div class="think-body">${esc(m.thinking)}</div></details>` : '';
      const foot = m.role === 'assistant' ? `<div class="turn-foot">${lenTag(m.content)}<button class="rc-btn" data-act="receipt" data-id="${m.id}" aria-label="이 답변의 영수증">${ICON.receipt}</button></div>` : '';
      const spk = isGrp() && m.role === 'assistant' ? memberOf(m.speaker_id || character.id) || { id: m.speaker_id, name: '(나간 캐릭터)' } : null;
      const tag = (spk ? `<div class="spk">${faceOf(spk)}<b>${esc(spk.name)}</b>${m.proactive ? '<span class="pro-tag">💌 먼저 말 걸었어요</span>' : ''}</div>` : '') + (!spk && m.proactive ? '<div class="pro-tag solo">💌 먼저 말 걸었어요</div>' : '');
      const bp = branchPts[m.id];
      const brMark = bp ? `<button class="br-mark" data-act="brlist" data-id="${m.id}">${ICON.branch} 여기서 갈라진 이야기 ${bp.length}개</button>` : '';
      const pics = scenes.filter((x) => x.message_id === m.id);
      const scn = pics.length ? `<div class="scn-row">${pics.map((x) => `<button class="scn" data-act="scnview" data-sid="${esc(x.id)}" aria-label="${esc(x.caption || '장면 그림')} 크게 보기"><img src="/api/scenes/${esc(x.id)}/image" loading="lazy" alt=""></button>`).join('')}</div>` : '';
      const wantTr = m.role === 'assistant' && m.content.trim() && (transMode() !== 'off' || transShow.has(m.id)) && !transMap[tKey(m)] && (isLast || transBusy.has(m.id) || transErr.has(m.id) || transShow.has(m.id));
      const trNote = !wantTr ? '' : transBusy.has(m.id) ? '<div class="tr-note">🌐 번역하는 중…</div>'
        : `<div class="tr-note">🌐 ${transErr.has(m.id) ? `번역을 못 했어요 — ${esc(transErr.get(m.id))}` : '아직 번역 전이에요'} <button type="button" class="txt-btn" data-act="trnow" data-id="${m.id}">${transErr.has(m.id) ? '다시 번역' : '번역하기'}</button></div>`;
      const stc = m.role !== 'assistant' ? '' : statusMap[m.id] ? statusCard(statusMap[m.id], isLast) : isLast && statusBusy ? '<div class="st-card st-wait">📋 상태창 적는 중…</div>'
        : isLast && chat.status_on && m.content.trim() ? `<div class="st-card st-miss"><span>📋 ${statusErr ? `상태창을 못 적었어요 — ${esc(statusErr)}` : '이 답변엔 아직 상태창이 없어요'}</span><button type="button" class="txt-btn" data-act="stredo" data-id="${m.id}">${statusErr ? '다시 적기' : '지금 적기'}</button></div>` : '';
      return `<div class="turn ${cls}${isLast ? ' last' : ''}${spk ? ' grp' : ''}${m.bookmark ? ' bm' : ''}" id="m-${m.id}">${m.bookmark ? `<span class="bm-ribbon" title="${esc(m.bookmark_note || '북마크')}" aria-hidden="true"></span>` : ''}${tag}${think}<div class="turn-body"></div>${trNote}${scn}${stc}${foot}${brMark}${tools}</div>`;
    }).join('');
    if (cap) setTimeout(drawCapBar, 0);
    if (ghostOn || ghost.length) setTimeout(drawGhost, 0);
    for (const m of messages) {
      const body = document.querySelector(`#m-${CSS.escape(m.id)} .turn-body`);
      if (body) { if (m.id === holdId) body.innerHTML = holdHtml(m.content.length); else paintBody(body, displayText(m)); }
    }
    runner.changed();
  }

  async function refreshCache() {
    try {
      const st = await api(`/api/chats/${chatId}/stats`);
      document.getElementById('cache').textContent = st.turns ? `캐시 ${Math.round(st.ratio * 100)}%` : '';
    } catch { /* 무시 */ }
  }

  function setBusy(ctrl) {
    busy = ctrl;
    $send.innerHTML = ctrl ? ICON.stop : ICON.send;
    $send.setAttribute('aria-label', ctrl ? '멈추기' : '보내기');
  }

  // 서버가 쓰고 있는 답을 따라가며 보여 준다 (앱 전환·새로고침 뒤에도 이어서)
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function follow() {
    let stopped = false;
    setBusy({ abort() { stopped = true; } });
    let el = null; let lastId = null;
    while (!stopped && document.body.contains($story)) {
      let lv;
      try { lv = await api(`/api/chats/${chatId}/live`); } catch { await sleep(1500); continue; }
      if (!lv.busy) break;
      if (!el || lastId !== lv.id || !document.body.contains(el)) {
        try { messages = (await api(`/api/chats/${chatId}`)).messages; drawMessages(); } catch { /* 다음 번에 */ }
        const t = document.getElementById(`m-${lv.id}`);
        el = t && t.querySelector('.turn-body'); lastId = lv.id;
        if (t) t.classList.add('streaming');
      }
      if (el) { const f = view.autoScroll && atBottom(); if (holdOn()) { holdId = lv.id || holdId; el.innerHTML = holdHtml(lv.text.length); } else paintBody(el, lv.text); if (f) toBottom(); }
      await sleep(700);
    }
    if (!document.body.contains($story)) return;
    setBusy(null);
    try { messages = (await api(`/api/chats/${chatId}`)).messages; drawMessages(); } catch { /* 무시 */ }
    if (view.autoScroll) toBottom();
    setTimeout(refreshCache, 400);
    if (holdId) await releaseHold();
    pollStatus(); pollWorld(); autoTrans();
  }
  // 다른 앱 갔다 오면: 끊겼을지 모르는 연결은 놓고 서버를 따라간다
  let detach = null;
  const onVisible = () => {
    if (!document.body.contains($story)) { document.removeEventListener('visibilitychange', onVisible); return; }
    if (document.visibilityState !== 'visible') return;
    if (detach) { detach(); return; }
    // 그동안 캐릭터가 먼저 말을 걸었을 수 있다
    if (!busy) api(`/api/chats/${chatId}/live`).then(async (lv) => {
      if (lv.busy) { follow(); return; }
      const fresh = (await api(`/api/chats/${chatId}?seen=1`)).messages;
      if (fresh.length !== messages.length || fresh[fresh.length - 1]?.content !== messages[messages.length - 1]?.content) { messages = fresh; drawMessages(); if (view.autoScroll) toBottom(); }
    }).catch(() => {});
  };
  document.addEventListener('visibilitychange', onVisible);
  api(`/api/chats/${chatId}/live`).then((lv) => { if (lv.busy && !busy) follow(); }).catch(() => {});
  if (chat.status_on) api(`/api/chats/${chatId}/status`).then((r) => { const last = [...messages].reverse().find((m) => m.role === 'assistant'); statusErr = r.error && r.error.message_id === last?.id ? r.error.error : null; if (r.busy) pollStatus(); else if (statusErr) drawMessages(); }).catch(() => {});

  async function run(path, body) {
    const ctrl = new AbortController();
    let detached = false;
    detach = () => { detached = true; ctrl.abort(); };
    setBusy(ctrl);
    let target = null; let text = '';
    let thinkEl = null; let thinkText = '';
    const errBox = document.createElement('div');
    try {
      await stream(path, body, {
        signal: ctrl.signal,
        onEvent: async (ev, d) => {
          if (ev === 'start') {
            const fresh = await api(`/api/chats/${chatId}`);
            messages = fresh.messages; drawMessages();
            const turnEl = document.getElementById(`m-${d.id}`);
            target = turnEl && turnEl.querySelector('.turn-body');
            if (holdOn()) holdId = d.id;
            if (target) { turnEl.classList.add('streaming'); if (holdId) target.innerHTML = holdHtml(0); else paintBody(target, ''); }
            thinkEl = null;
            if (view.autoScroll) toBottom();
          } else if (ev === 'think') {
            if (!thinkEl && target) {
              target.insertAdjacentHTML('beforebegin', `<details class="think live" ${settings.reasoning_collapsed === false ? 'open' : ''}><summary>💭 생각하는 중… <small></small></summary><div class="think-body"></div></details>`);
              thinkEl = target.previousElementSibling; thinkText = '';
            }
            if (thinkEl) { thinkText += d.t; thinkEl.querySelector('.think-body').textContent = thinkText; thinkEl.querySelector('small').textContent = `${n0(thinkText.length)}자`; }
            if (view.autoScroll && atBottom()) toBottom();
          } else if (ev === 'delta') {
            text += d.t;
            const follow = view.autoScroll && atBottom();
            if (target) { if (holdId) target.innerHTML = holdHtml(text.length); else paintBody(target, text); }
            if (follow) toBottom();
          } else if (ev === 'done') {
            if (d.receipt) { const mm = messages.find((x) => x.id === d.id); if (mm) mm.receipt = d.receipt; }
            if (d.usage) {
              const p = d.usage.prompt_tokens || 0; const c = d.usage.prompt_tokens_details?.cached_tokens || 0;
              document.getElementById('cache').textContent = p ? `캐시 ${Math.round((c / p) * 100)}%` : '';
            }
          } else if (ev === 'error') {
            errBox.className = 'err'; errBox.setAttribute('role', 'alert'); errBox.textContent = d.error;
          }
        }
      });
    } catch (e) {
      if (!ctrl.signal.aborted) {
        // 연결만 끊긴 거면 서버는 계속 쓰고 있다 → 따라가기
        const lv = await api(`/api/chats/${chatId}/live`).catch(() => null);
        if (lv?.busy) detached = true;
        else { errBox.className = 'err'; errBox.textContent = e.message; }
      }
    }
    detach = null;
    if (detached) { await follow(); return; }
    setBusy(null);
    const fresh = await api(`/api/chats/${chatId}`);
    messages = fresh.messages; drawMessages();
    if (errBox.textContent) $inner.appendChild(errBox);
    if (view.autoScroll && !holdId) toBottom();
    setTimeout(refreshCache, 400);
    if (holdId) await releaseHold();
    if (!errBox.textContent) { pollStatus(); pollWorld(); autoTrans(); }
  }

  // 🗒️ 유저노트: 이 대화방에서만 쓰는 설정·진행 상황 메모. 매 답변 직전에 붙는다
  function openUserNote() {
    let on = chat.user_note_on !== 0;
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = `<div class="model-sheet un-sheet" role="dialog" aria-modal="true" aria-label="유저노트"><div class="vhead"><b>유저노트</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
      <p class="note" style="margin:0">이 대화방에서만 쓰는 메모예요. 캐릭터가 꼭 알고 지켜야 할 설정이나 지금까지의 관계·진행 상황을 적어 두면, 매 답변 직전에 붙어서 잊지 않아요. 기록에는 안 남고 캐시도 그대로예요. <code>{{user}}</code> <code>{{char}}</code>도 써요.</p>
      <textarea class="field" id="unText" rows="9" maxlength="4000" placeholder="예:&#10;- 연화는 백련당 직원이 된 지 한 달째, 시우는 연화를 '煙花'라고 부른다&#10;- 시우는 연화에게 호감이 있지만 아직 티를 내지 않는다&#10;- 연화의 목 흉터 이야기는 연화가 먼저 꺼내기 전엔 묻지 않는다">${esc(chat.user_note || '')}</textarea>
      <div class="un-foot"><span id="unCount"></span><label class="un-sw"><span>사용</span><button type="button" class="switch" id="unOn" aria-pressed="${on}" aria-label="유저노트 사용"></button></label></div>
      <button class="btn primary" id="unSave">저장</button></div>`;
    const ta = bg.querySelector('#unText'); const cnt = bg.querySelector('#unCount');
    const count = () => { cnt.textContent = `${ta.value.length.toLocaleString()} / 4,000자`; }; count(); ta.oninput = count;
    bg.addEventListener('click', async (e) => {
      if (e.target === bg || e.target.closest('.close')) return bg.remove();
      if (e.target.closest('#unOn')) { on = !on; bg.querySelector('#unOn').setAttribute('aria-pressed', String(on)); return; }
      if (e.target.closest('#unSave')) {
        await api(`/api/chats/${chatId}`, { method: 'PATCH', body: { user_note: ta.value, user_note_on: on } });
        chat.user_note = ta.value; chat.user_note_on = on ? 1 : 0; bg.remove(); toast(ta.value.trim() ? (on ? '유저노트를 저장했어요. 다음 답변부터 반영돼요.' : '저장했어요. 지금은 꺼 둔 상태예요.') : '유저노트를 비웠어요.');
      }
    });
    document.body.appendChild(bg); setTimeout(() => ta.focus(), 50);
  }
  // 📝 OOC 보관함: 자주 쓰는 OOC·연출 지시를 모아 두고 꺼내 쓴다 (모든 대화방 공용)
  function openOocBox() {
    let box = Array.isArray(settings.ooc_box) ? settings.ooc_box.map((x) => ({ ...x })) : [];
    let editing = null; let folder = '전체';
    const lab = { want: '', mode: 'short', busy: false, out: null };
    const save = async () => { await api('/api/settings', { method: 'PUT', body: { ooc_box: box } }); settings.ooc_box = box; };
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = '<div class="model-sheet ooc-sheet" role="dialog" aria-modal="true" aria-label="OOC 보관함"></div>';
    const sheet = bg.firstChild;
    const draw = () => {
      const folders = ['전체', ...new Set(box.map((x) => x.folder).filter(Boolean))];
      const list = box.filter((x) => folder === '전체' || x.folder === folder);
      const ed = editing && (editing === 'new' ? { id: '', title: '', text: $input.value.trim(), folder: folder === '전체' ? '' : folder } : box.find((x) => x.id === editing));
      sheet.innerHTML = `<div class="vhead"><b class="ooc-title"><img src="/art/ghost-laptop.webp" alt="">OOC 보관함</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
        ${ed ? `<div class="ooc-edit">
            <input class="field" id="oocTitle" maxlength="40" placeholder="이름 (예: 시점 고정, 수위 조절, 장면 전환)" value="${esc(ed.title)}">
            <input class="field" id="oocFolder" maxlength="20" placeholder="폴더 (비워도 돼요)" value="${esc(ed.folder || '')}" list="oocFolders"><datalist id="oocFolders">${folders.slice(1).map((f) => `<option value="${esc(f)}">`).join('')}</datalist>
            <textarea class="field" id="oocText" rows="5" placeholder="예: (OOC: 다음 답변은 시우의 시점으로, 대사보다 행동 묘사를 많이.)">${esc(ed.text)}</textarea>
            <div style="display:flex;gap:8px"><button class="btn primary" data-oocsave="${ed.id}">저장</button><button class="btn" data-ooccancel>취소</button></div></div>`
        : `<p class="note" style="margin:0 0 8px">자주 쓰는 OOC·연출 지시를 모아 두는 곳이에요. 모든 대화방에서 같이 써요.</p>
          ${folders.length > 1 ? `<div class="ym-chips ooc-folders">${folders.map((f) => `<button data-oocf="${esc(f)}" class="${f === folder ? 'on' : ''}">${esc(f)}</button>`).join('')}</div>` : ''}
          <button class="btn" data-oocnew style="width:100%;margin-bottom:10px">＋ 새 OOC${$input.value.trim() ? ' (입력창 내용으로)' : ''}</button>
          ${list.length ? list.map((x) => `<div class="ooc-item"><div class="ooc-main"><b>${esc(x.title || '이름 없음')}${x.folder ? ` <small>${esc(x.folder)}</small>` : ''}</b><p>${esc(x.text)}</p></div>
              <div class="ooc-acts"><button class="btn primary" data-oocput="${x.id}">넣기</button><button class="icon-btn" data-oocedit="${x.id}" aria-label="고치기">${ICON.edit}</button><button class="icon-btn" data-oocdel="${x.id}" aria-label="지우기">${ICON.trash}</button></div></div>`).join('')
            : '<p class="muted" style="margin:8px 0">아직 보관한 OOC가 없어요.</p>'}
          <section class="ooc-lab"><b class="ooc-title"><img src="/art/ghost-shield.webp" alt="">OOC 제작소</b>
            <p class="note" style="margin:0">바라는 걸 편하게 적으면 AI가 바로 쓸 수 있는 OOC로 다듬어 줘요. 이미 있는 OOC를 붙여 넣고 「압축」을 고르면 짧게 줄여 줘요.</p>
            <textarea class="field" id="labWant" rows="3" placeholder="예: 시우가 질투하는 티를 좀 더 냈으면 좋겠어. 근데 폭력적이진 않게">${esc(lab.want)}</textarea>
            <div class="ym-chips">${[['short', '짧게'], ['detail', '자세히'], ['compress', '압축'], ['en', '영어로']].map(([k, l]) => `<button data-labm="${k}" class="${lab.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
            <button class="btn primary" data-labgo ${lab.busy ? 'disabled' : ''}>${lab.busy ? '만드는 중…' : '✨ OOC 만들기'}</button>
            ${lab.out ? `<div class="ooc-lab-out"><input class="field" id="labTitle" maxlength="40" value="${esc(lab.out.title)}" placeholder="이름"><textarea class="field" id="labText" rows="4">${esc(lab.out.text)}</textarea>
              <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-labput>바로 넣기</button><button class="btn" data-labkeep>보관하기</button><button class="btn" data-labgo>다시 만들기</button></div></div>` : ''}
          </section>`}`;
      if (ed) setTimeout(() => sheet.querySelector(ed.title ? '#oocText' : '#oocTitle')?.focus(), 30);
    };
    bg.addEventListener('click', async (e) => {
      if (e.target === bg || e.target.closest('.close')) return bg.remove();
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      const readLab = () => { const w = sheet.querySelector('#labWant'); if (w) lab.want = w.value; if (lab.out) { const t = sheet.querySelector('#labTitle'); const x = sheet.querySelector('#labText'); if (t) lab.out.title = t.value; if (x) lab.out.text = x.value; } };
      if (d.labm) { readLab(); lab.mode = d.labm; draw(); return; }
      if ('labgo' in d) {
        readLab(); if (!lab.want.trim()) { toast('바라는 걸 적어 주세요.'); return; }
        lab.busy = true; draw();
        try { lab.out = await api('/api/ooc/make', { method: 'POST', body: { want: lab.want, mode: lab.mode, chat_id: chatId } }); } catch (err) { toast(err.message); }
        lab.busy = false; draw(); sheet.querySelector('.ooc-lab')?.scrollIntoView({ block: 'end' }); return;
      }
      if ('labput' in d) { readLab(); $input.value = $input.value.trim() ? `${$input.value.trimEnd()}\n${lab.out.text}` : lab.out.text; autoGrow(); bg.remove(); $input.focus(); return; }
      if ('labkeep' in d) { readLab(); box.unshift({ id: Math.random().toString(36).slice(2, 10), title: lab.out.title || lab.out.text.slice(0, 20), text: lab.out.text, folder: folder === '전체' ? '' : folder }); await save(); lab.out = null; lab.want = ''; draw(); toast('보관했어요.'); return; }
      if (d.oocf) { folder = d.oocf; draw(); return; }
      if ('oocnew' in d) { editing = 'new'; draw(); return; }
      if (d.oocedit) { editing = d.oocedit; draw(); return; }
      if ('ooccancel' in d) { editing = null; draw(); return; }
      if ('oocsave' in d) {
        const title = sheet.querySelector('#oocTitle').value.trim(); const text = sheet.querySelector('#oocText').value.trim(); const f = sheet.querySelector('#oocFolder').value.trim();
        if (!text) { toast('내용을 적어 주세요.'); return; }
        if (d.oocsave) Object.assign(box.find((x) => x.id === d.oocsave), { title, text, folder: f });
        else box.unshift({ id: Math.random().toString(36).slice(2, 10), title: title || text.slice(0, 20), text, folder: f });
        editing = null; await save(); draw(); toast('보관했어요.'); return;
      }
      if (d.oocdel) { if (!confirm('이 OOC를 지울까요?')) return; box = box.filter((x) => x.id !== d.oocdel); await save(); draw(); return; }
      if (d.oocput) {
        const x = box.find((y) => y.id === d.oocput);
        $input.value = $input.value.trim() ? `${$input.value.trimEnd()}\n${x.text}` : x.text; autoGrow(); bg.remove(); $input.focus();
        return;
      }
    });
    document.body.appendChild(bg); draw();
  }
  // 👻 고스트 모드: 이야기 밖 대화. 화면에만 잠깐 보이고 저장되지 않는다
  let ghostOn = false; let ghost = []; let ghostCtrl = null;
  function drawGhost() {
    let zone = document.getElementById('ghostZone');
    if (!ghostOn && !ghost.length) { zone?.remove(); return; }
    if (!zone) { zone = document.createElement('div'); zone.id = 'ghostZone'; zone.className = 'ghost-zone'; }
    $inner.appendChild(zone);
    zone.innerHTML = `<div class="ghost-head"><span><img class="gh-ic" src="/art/ghost-lantern.webp" alt="">고스트 모드 — 이 대화는 저장되지 않고, 이야기에도 안 남아요</span>${ghost.length ? '<button type="button" class="txt-btn gray" id="ghostClear">지우기</button>' : ''}</div>
      ${ghost.map((g, i) => `<div class="ghost-turn ${g.role === 'user' ? 'me' : 'ai'}" data-gi="${i}"><div class="turn-body"></div></div>`).join('') || '<p class="ghost-empty"><img class="gh-big" src="/art/ghost-sleep.webp" alt="">캐릭터의 속마음을 묻거나, 장면 연출을 상의해 보세요. 예: "시우는 지금 연화를 어떻게 생각해?"</p>'}`;
    zone.querySelectorAll('.ghost-turn').forEach((el) => paintBody(el.querySelector('.turn-body'), ghost[Number(el.dataset.gi)].content || '…'));
    zone.querySelector('#ghostClear')?.addEventListener('click', () => { ghost = []; drawGhost(); });
  }
  function setGhost(on) {
    ghostOn = on;
    const b = document.getElementById('ghostBtn'); b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); b.querySelector('img').src = on ? '/art/ghost-happy.webp' : '/art/ghost-plain.webp';
    document.querySelector('.composer')?.classList.toggle('ghosting', on);
    $input.placeholder = on ? '고스트 모드 · 기록 안 남는 이야기 밖 대화…' : ''; if (!on) setPlaceholder();
    drawGhost(); toBottom();
  }
  async function sendGhost(text) {
    ghost.push({ role: 'user', content: text }, { role: 'assistant', content: '' });
    const me = ghost[ghost.length - 1]; drawGhost(); toBottom();
    ghostCtrl = new AbortController(); $send.innerHTML = ICON.stop; $send.setAttribute('aria-label', '멈추기');
    try {
      await stream(`/api/chats/${chatId}/ghost`, { text, ghost: ghost.slice(0, -2) }, { signal: ghostCtrl.signal, onEvent: (ev, d) => {
        if (ev === 'delta') { me.content += d.t; const el = document.querySelector(`#ghostZone [data-gi="${ghost.length - 1}"] .turn-body`); if (el) paintBody(el, me.content); if (atBottom()) toBottom(); }
        else if (ev === 'done' && d.text) { me.content = d.text; drawGhost(); }
        else if (ev === 'error') { me.content = `⚠️ ${d.error}`; drawGhost(); }
      } });
    } catch (e) { if (!ghostCtrl.signal.aborted) { me.content = `⚠️ ${e.message}`; drawGhost(); } }
    if (!me.content) { ghost.splice(-2, 2); drawGhost(); }
    ghostCtrl = null; $send.innerHTML = ICON.send; $send.setAttribute('aria-label', '보내기');
  }
  async function send() {
    if (ghostCtrl) { ghostCtrl.abort(); return; }
    if (ghostOn) { const t = $input.value.trim(); if (!t || busy) return; $input.value = ''; autoGrow(); sendGhost(t); return; }
    if (busy) { api(`/api/chats/${chatId}/stop`, { method: 'POST' }).catch(() => {}); detach = null; busy.abort(); return; }
    const text = $input.value.trim();
    if (text === '!펫') { $input.value = ''; location.hash = `#/pet/${chatId}`; return; } // 펫 화면 열기
    if (text === '!폰' || text === '!휴대폰') { $input.value = ''; location.hash = `#/phone/${chatId}`; return; } // 숨숨폰 열기
    if (text === '!장소' || text === '!도안') { $input.value = ''; location.hash = `#/place/${chatId}`; return; } // 장소 도안 열기
    if (text === '!햄도쿠' || text === '!햄스터') { $input.value = ''; location.hash = `#/tower/hamdoku/${chatId}`; return; } // 햄도쿠 열기
    const last = messages[messages.length - 1];
    if (!last && !text) return;
    // 빈 칸인데 마지막이 답변이면: 한 번 누르면 묻고, 한 번 더 누르면 이어서 쓴다
    if (!text && last.role !== 'user') {
      if (!contAsk) { askContinue(); return; }
      clearContinue();
      await run(`/api/chats/${chatId}/continue`, {});
      return;
    }
    $input.value = ''; autoGrow();
    if (text) { messages.push({ id: 'tmp', role: 'user', content: text, swipe_count: 1, swipe_idx: 0 }); drawMessages(); toBottom(); }
    await run(`/api/chats/${chatId}/send`, { text });
  }

  let contAsk = null;
  function askContinue() {
    contAsk = setTimeout(clearContinue, 4000);
    $send.classList.add('ask'); $send.innerHTML = '<span>이어서 쓸까요?</span>'; $send.setAttribute('aria-label', '이어서 쓸까요? 한 번 더 누르면 이어서 써요');
  }
  function clearContinue() {
    if (!contAsk) return;
    clearTimeout(contAsk); contAsk = null;
    $send.classList.remove('ask'); $send.innerHTML = busy ? ICON.stop : ICON.send; $send.setAttribute('aria-label', busy ? '멈추기' : '보내기');
  }
  $input.addEventListener('input', () => clearContinue());
  function autoGrow() { $input.style.height = 'auto'; $input.style.height = Math.min($input.scrollHeight, window.innerHeight * 0.4) + 'px'; }
  $input.addEventListener('input', autoGrow);
  $input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); }
  });
  $send.onclick = send;
  document.getElementById('ghostBtn').onclick = () => setGhost(!ghostOn);
  document.getElementById('oocBtn').onclick = openOocBox;

  $inner.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) {
      // 본문을 누르면 그 문단의 도구(수정·복사·지우기)를 열고 닫는다.
      const turn = e.target.closest('.turn');
      if (turn && !window.getSelection()?.toString()) turn.classList.toggle('open');
      return;
    }
    if (busy) return;
    const id = b.dataset.id;
    const m = messages.find((x) => x.id === id);
    switch (b.dataset.act) {
      case 'swipe': {
        const r = await api(`/api/messages/${id}`, { method: 'PATCH', body: { swipe_idx: m.swipe_idx + Number(b.dataset.d) } });
        Object.assign(m, r); drawMessages(); if (transMode() !== 'off' && !transMap[tKey(m)]) translateMsg(m, true); break;
      }
      case 'regen': openRegen(); break;
      case 'bmark': {
        const r = await api(`/api/messages/${id}`, { method: 'PATCH', body: { bookmark: !m.bookmark } });
        m.bookmark = r.bookmark; drawMessages(); toast(m.bookmark ? '북마크했어요. 방 메뉴 → 북마크에서 모아 봐요.' : '북마크를 뺐어요.');
        break;
      }
      case 'del': openDelete(m); break;
      case 'trnow': translateMsg(m); break;
      case 'brlist': openBranches(chatId); break;
      case 'stedit': openStatusEdit(id); break;
      case 'hudtheme': openHudTheme(); break;
      case 'hudbig': openHudScreen(id, Number(b.dataset.u || 0)); break;
      case 'trans': {
        if (transMode() !== 'off') { if (!transMap[tKey(m)]) translateMsg(m); else openTransMenu(); break; }
        if (transShow.has(id)) { transShow.delete(id); drawMessages(); break; }
        transShow.add(id); if (transMap[tKey(m)]) drawMessages(); else translateMsg(m);
        break;
      }
      case 'capture': startCapture(id); break;
      case 'stredo': {
        b.textContent = '적는 중…'; b.disabled = true;
        try { statusMap[id] = await api(`/api/chats/${chatId}/status/refresh`, { method: 'POST', body: { message_id: id } }); statusErr = null; drawMessages(); } catch (err) { statusErr = err.message; drawMessages(); toast(err.message); }
        break;
      }
      case 'keep': {
        const who = m.role === 'user' ? character : (members.find((x) => x.id === m.speaker_id) || character);
        const uname = settings?.user_name || '나';
        const text = String(m.content || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/\{\{user\}\}/gi, uname).replace(/\{\{char\}\}/gi, who.name).trim();
        try { const { keepToPocket } = await import('/bp-link.js'); await keepToPocket(api, { text, characterId: who.id, characterName: who.name }); }
        catch (e) { if (e.code === 'none') { if (confirm('베어포켓 파일을 아직 안 올렸어요. 지금 올리러 갈까요?')) location.hash = '#/bearpocket'; } else toast(e.message); }
        break;
      }
      case 'scene': openSceneMaker(chatId, { messageId: id, people: scenePeople(), onDone: async (sc) => { await reloadScenes(); openSceneView(chatId, sc.id, { onChange: reloadScenes }); } }); break;
      case 'scnview': openSceneView(chatId, b.dataset.sid, { onChange: reloadScenes }); break;
      case 'branch': {
        const idx = messages.findIndex((x) => x.id === id);
        if (!confirm(`${idx + 1}번째 메시지까지 복사해서 새 갈림길을 만들까요?\n원래 대화는 그대로 남아요.`)) break;
        const r = await api(`/api/messages/${id}/branch`, { method: 'POST' });
        toast(`「${r.title}」을 만들었어요.`); location.hash = `#/chat/${r.id}`; break;
      }
      case 'edit': editing = id; drawMessages(); document.getElementById('editBox')?.focus(); break;
      case 'cancelEdit': editing = null; drawMessages(); break;
      case 'saveEdit': {
        const r = await api(`/api/messages/${id}`, { method: 'PATCH', body: { content: document.getElementById('editBox').value } });
        Object.assign(m, r); editing = null; drawMessages(); break;
      }
      case 'receipt': { const get = () => api(`/api/messages/${id}/receipt`); openReceipt(await get(), settings, get); break; }
      case 'copy': await navigator.clipboard.writeText(m.content).then(() => toast('복사했어요.'), () => toast('복사하지 못했어요.')); break;
      case 'rewind':
        if (!confirm('이 메시지와 그 뒤를 모두 지울까요?')) return;
        await api(`/api/messages/${id}`, { method: 'DELETE' });
        messages = (await api(`/api/chats/${chatId}`)).messages; drawMessages(); break;
    }
  });

  // 헤더 자동 숨김: 사람이 직접 스크롤할 때만, 40px 넘게 움직였을 때만 바꾼다.
  // (헤더가 숨겨지면 본문 높이가 바뀌어 스크롤이 다시 일어나므로 바꾼 직후엔 잠깐 무시한다.)
  let lastY = 0; let acc = 0; let quietUntil = 0; let hidden = false;
  const setHidden = (v) => { if (hidden === v) return; hidden = v; $head.style.marginTop = v ? `-${$head.offsetHeight}px` : '0'; quietUntil = Date.now() + 300; };
  // 맨 위 / 맨 아래 버튼
  const $jt = document.getElementById('jumpTop'); const $jb = document.getElementById('jumpBot');
  const drawJump = () => { const y = $story.scrollTop; const left = $story.scrollHeight - y - $story.clientHeight; $jt.hidden = y < 600; $jb.hidden = left < 600; };
  $jt.onclick = () => $story.scrollTo({ top: 0, behavior: 'smooth' });
  $jb.onclick = () => $story.scrollTo({ top: $story.scrollHeight, behavior: 'smooth' });
  $story.addEventListener('scroll', drawJump, { passive: true }); setTimeout(drawJump, 800);
  $story.addEventListener('scroll', () => {
    const y = $story.scrollTop; const d = y - lastY; lastY = y;
    if (!view.autoHide) { setHidden(false); return; }
    if (Date.now() < quietUntil || programmatic) { acc = 0; return; }
    acc = Math.sign(d) === Math.sign(acc) ? acc + d : d;
    if (acc > 40 && y > 60) setHidden(true);
    else if (acc < -40) setHidden(false);
  }, { passive: true });

  // ---------- 보기 설정 패널 ----------
  function drawViewer() {
    const v = view;
    const stepper = (label, sub, val, key, d, min, max, digits = 0) =>
      `<div class="row"><div class="lab">${label}<small>${sub}</small></div>
        <button class="step" data-step="${key}" data-d="${-d}" data-min="${min}" data-max="${max}" data-dg="${digits}" aria-label="${label} 줄이기">−</button>
        <div class="val">${val}</div>
        <button class="step" data-step="${key}" data-d="${d}" data-min="${min}" data-max="${max}" data-dg="${digits}" aria-label="${label} 늘리기">+</button></div>`;
    const colorRow = (prefix, k, label) => `<label><span>${label}</span><input type="color" data-color="${prefix}${k}" value="${v.colors[prefix + k]}"></label>`;
    const opt = (key, val, label) => `<button class="opt" data-opt="${key}" data-v="${val}" aria-pressed="${v[key] === val}">${label}</button>`;
    const toggle = (key, label, sub) => `<div class="row"><div class="lab">${label}<small>${sub}</small></div><button class="opt" data-tog="${key}" aria-pressed="${!!v[key]}">${v[key] ? '켜짐' : '꺼짐'}</button></div>`;
    $viewer.innerHTML = `<div class="vpanel">
      <div class="vhead"><b>보기 설정</b><button class="icon-btn" id="vClose" aria-label="닫기">${ICON.close}</button></div>
      <div class="seg">${[['theme', '테마'], ['text', '텍스트'], ['screen', '화면']].map(([k, l]) => `<button data-vtab="${k}" aria-pressed="${vtab === k}">${l}</button>`).join('')}</div>
      ${vtab === 'theme' ? `
        <div class="row"><div class="lab">화면 모드<small>숨숨집·밤 숨숨집 색은 이걸 따라가요</small></div></div>${modeSeg()}
        <div class="presets">${Object.entries(PRESETS).map(([k, p]) => `<button data-preset="${k}" aria-pressed="${v.preset === k}" aria-label="${p.label}" style="background:${p.colors.bg};color:${p.colors.cD}">A</button>`).join('')}</div>
        <label class="bgrow"><span>배경색</span><input type="color" data-color="bg" value="${v.colors.bg}"></label>
        <div class="colors">
          <div><b>캐릭터</b>${colorRow('c', 'N', '일반 텍스트')}${colorRow('c', 'D', '대사 ("")')}${colorRow('c', 'S', '묘사 (**)')}</div>
          <div><b>나</b>${colorRow('u', 'N', '일반 텍스트')}${colorRow('u', 'D', '대사 ("")')}${colorRow('u', 'S', '묘사 (**)')}</div>
        </div>` : ''}
      ${vtab === 'text' ? `
        ${stepper('글자 크기', '본문 글자 크기', v.fs + 'px', 'fs', 1, 12, 26)}
        ${stepper('줄 간격', `줄 높이 ${Math.round(v.lh * 100)}%`, v.lh.toFixed(1), 'lh', 0.1, 1.3, 2.4, 1)}
        ${stepper('문단 간격', `문단 사이 ${v.gap}px`, v.gap, 'gap', 2, 0, 24)}
        ${stepper('자간', `글자 크기의 ${v.ls}%`, v.ls, 'ls', 1, -5, 5)}
        <div class="row"><div class="lab">줄바꿈</div>${opt('wrap', 'keep', '단어 단위')}${opt('wrap', 'all', '글자 단위')}</div>
        <div class="row"><div class="lab">정렬</div>${opt('align', 'left', '왼쪽')}${opt('align', 'justify', '양쪽')}</div>` : ''}
      ${vtab === 'screen' ? `
        ${stepper('좌우 여백', `본문 좌우 ${v.pad}px`, v.pad, 'pad', 4, 8, 48)}
        ${toggle('autoScroll', '자동 스크롤', '답변이 오는 동안 화면이 따라 내려가요.')}
        ${toggle('autoHide', '헤더 자동 숨김', '아래로 읽어 내려가면 위쪽 바를 숨겨요.')}` : ''}
      <button class="linkbtn" id="vReset">기본값 복원</button>
      <div class="note">지금 값은 이 화면에서 바로 보여요. 「이 채팅에 적용」은 이 채팅에만, 「모든 채팅에 저장」은 다른 채팅에도 쓰여요.</div>
      <div style="display:flex;gap:8px"><button class="btn" style="flex:1" id="vChat">이 채팅에 적용</button><button class="btn accent" style="flex:1" id="vAll">모든 채팅에 저장</button></div>
    </div>`;
  }
  const setView = (patch) => { view = { ...view, ...patch }; applyView(view); drawViewer(); };
  $viewer.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'vClose') { viewerOpen = false; $viewer.hidden = true; return; }
    if (t.dataset.vtab) { vtab = t.dataset.vtab; drawViewer(); return; }
    if (t.dataset.preset) { const p = PRESETS[t.dataset.preset]; setView({ preset: t.dataset.preset, colors: { ...p.colors }, chrome: { ...p.chrome } }); return; }
    if (t.dataset.step) {
      const k = t.dataset.step, dg = Number(t.dataset.dg);
      setView({ [k]: Math.min(Number(t.dataset.max), Math.max(Number(t.dataset.min), +(view[k] + Number(t.dataset.d)).toFixed(dg))) }); return;
    }
    if (t.dataset.opt) { setView({ [t.dataset.opt]: t.dataset.v }); return; }
    if (t.dataset.tog) { setView({ [t.dataset.tog]: !view[t.dataset.tog] }); return; }
    if (t.id === 'vReset') { setView(structuredClone(VIEW_DEFAULT)); return; }
    if (t.id === 'vChat') { saveView(view, chatId); toast('이 채팅에 적용했어요.'); return; }
    if (t.id === 'vAll') { saveView(view, null); toast('모든 채팅의 기본으로 저장했어요.'); }
  });
  $viewer.addEventListener('input', (e) => {
    const k = e.target.dataset.color; if (!k) return;
    view = { ...view, preset: 'custom', colors: { ...view.colors, [k]: e.target.value } };
    applyView(view);
  });
  document.getElementById('aa').onclick = () => { viewerOpen = !viewerOpen; $viewer.hidden = !viewerOpen; if (viewerOpen) drawViewer(); };

  drawMessages();
  // 찾은 대사로 이동해서 잠깐 반짝
  const focusTurn = (id) => {
    const el = document.getElementById(`m-${id}`); if (!el) { toast('그 대사를 찾지 못했어요.'); return; }
    programmatic = true; el.scrollIntoView({ block: 'center' }); requestAnimationFrame(() => { programmatic = false; });
    el.classList.remove('hl'); void el.offsetWidth; el.classList.add('hl');
  };
  if (focusId) { setTimeout(() => focusTurn(focusId), 60); history.replaceState(null, '', `#/chat/${chatId}`); } else toBottom();
  refreshCache();
  // 캐릭터 컴포넌트를 다 불러오면, 그 블록들이 그려지도록 한 번 더 그린다.
  runner.ready.then(() => { if (!busy && !editing) { const keep = atBottom(); drawMessages(); if (keep) toBottom(); } });
  if (!messages.length || messages[messages.length - 1].role === 'assistant') $input.focus({ preventScroll: true });
}


// ---------- 기억 ----------
async function viewMemory(chatId) {
  const chatData = await api(`/api/chats/${chatId}`);
  let d = await api(`/api/chats/${chatId}/memory`);
  let tab = 'sum';
  let editing = null;     // 수정 중인 기억/노트 id
  let adding = false;     // 새 노트 쓰는 중
  let guide = { ...d.settings };
  let poll = null;

  const reload = async () => { d = await api(`/api/chats/${chatId}/memory`); draw(); };
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

  function memCard(m) {
    const title = m.kind === 'long' ? `장기 기억 #${m.no}` : `단기 기억 #${m.no}`;
    const meta = m.kind === 'long'
      ? `단기 기억 ${d.shorts.filter((x) => x.merged_into === m.id).sort((a, b) => a.no - b.no).map((x) => '#' + x.no).join('·') || ''}을 합침 · 약 ${m.text.length}자${m.edited ? ' · 직접 고침' : ''}`
      : `${m.merged_no ? `장기 #${m.merged_no}에 합쳐짐` : '아직 장기 기억 전'} · 약 ${m.text.length}자${m.edited ? ' · 직접 고침' : ''}`;
    if (editing === m.id) {
      return `<article class="mcard"><div class="top"><b>${title}</b><span class="range">${m.start_turn}~${m.end_turn}턴</span></div>
        <label><span class="sr">${title} 내용</span><textarea class="field" id="editText" rows="6">${esc(m.text)}</textarea></label>
        <div class="foot"><span></span><button class="txt-btn" data-act="saveMem" data-id="${m.id}">저장</button><button class="txt-btn gray" data-act="cancel">취소</button></div></article>`;
    }
    return `<article class="mcard"><div class="top"><b>${title}</b><span class="range">${m.start_turn}~${m.end_turn}턴</span></div>
      <div class="body">${esc(m.text)}</div>
      <div class="foot"><span>${meta}</span>
        <button class="txt-btn" data-act="editMem" data-id="${m.id}">수정</button>
        <button class="txt-btn gray" data-act="redoMem" data-id="${m.id}">다시 정리</button>
        <button class="txt-btn gray" data-act="delMem" data-id="${m.id}">지우기</button></div></article>`;
  }

  function noteCard(n) {
    if (editing === n.id) {
      return `<article class="mcard">
        <label><span class="sr">제목</span><input class="field" id="noteTitle" value="${esc(n.title)}" maxlength="60"></label>
        <label><span class="sr">내용</span><textarea class="field" id="noteBody" rows="4">${esc(n.body)}</textarea></label>
        <div class="foot"><span></span><button class="txt-btn" data-act="saveNote" data-id="${n.id}">저장</button><button class="txt-btn gray" data-act="cancel">취소</button></div></article>`;
    }
    return `<article class="mcard ${n.enabled ? '' : 'off'}"><div class="top"><b>${esc(n.title)}</b>
        <button class="switch" data-act="toggleNote" data-id="${n.id}" aria-pressed="${n.enabled}" aria-label="${esc(n.title)} 노트 사용"></button></div>
      <div class="body">${esc(n.body)}</div>
      <div class="foot"><span>약 ${n.tokens}토큰</span><button class="txt-btn" data-act="editNote" data-id="${n.id}">수정</button><button class="txt-btn gray" data-act="delNote" data-id="${n.id}">지우기</button></div></article>`;
  }

  function stepper(label, sub, key, step, min, max, unit) {
    return `<div class="row"><div class="lab">${label}<small>${sub}</small></div>
      <button class="step" data-g="${key}" data-d="${-step}" data-min="${min}" data-max="${max}" aria-label="${label} 줄이기">−</button>
      <div class="val">${guide[key]}${unit}</div>
      <button class="step" data-g="${key}" data-d="${step}" data-min="${min}" data-max="${max}" aria-label="${label} 늘리기">+</button></div>`;
  }

  function draw() {
    const ns = d.next_short; const nl = d.next_long;
    const on = d.notes.filter((n) => n.enabled);
    const longEveryTurns = guide.mem_short_every * guide.mem_long_every;
    const body = tab === 'sum' ? `
      <div class="mem-progress">
        <div><div class="lbl"><b>다음 단기 기억 #${ns.no}</b><span class="muted">${ns.left}턴 남음</span></div><div class="bar"><i style="width:${pct(ns.done, ns.done + ns.left)}%"></i></div></div>
        <div><div class="lbl"><b>다음 장기 기억 #${nl.no}</b><span class="muted">${nl.turns_left}턴 남음</span></div><div class="bar dark"><i style="width:${pct(nl.shorts_done, nl.shorts_needed)}%"></i></div></div>
        <div class="muted" style="font-size:12px;line-height:1.5">${d.running ? '<span class="badge">정리하는 중…</span> ' : ''}${d.settings.mem_inject === 'always' ? '기억은 항상 대화에 넣어요.' : d.settings.mem_inject === 'semantic' ? '지금 장면과 뜻이 가까운 기억만 골라 넣어요 (설정에서 임베딩을 켜야 해요).' : '기록에서 잘려 나간 부분의 기억만 대화에 넣어요.'} 기억은 마지막 내 메시지 쪽에 붙어서 앞쪽 캐시를 깨지 않아요.</div>
      </div>
      ${d.settings.mem_enabled ? '' : '<div class="note">기억 자동 정리가 꺼져 있어요. 「정리 지침」에서 켤 수 있어요.</div>'}
      <div class="mem-cols">
        <section><h2>장기 기억</h2>${d.longs.length ? d.longs.map(memCard).join('') : `<div class="empty">단기 기억이 ${guide.mem_long_every}개 모이면 (${longEveryTurns}턴마다) 장기 기억이 생겨요.</div>`}</section>
        <section><h2>단기 기억</h2>
          <div class="mcard pending"><b style="flex:1;font-size:14px">단기 기억 #${ns.no} <small class="muted" style="font-weight:400">${ns.left ? '만드는 중' : '만들 차례 · 아직 안 만들어졌어요'}</small></b><span class="muted" style="font-size:12px">${ns.start}~${ns.end}턴 · ${ns.done}/${ns.done + ns.left}턴 ${ns.left ? '진행 중' : '다 참'}</span></div>
          ${d.shorts.map(memCard).join('')}
        </section>
      </div>
      <div style="display:flex;gap:8px"><button class="btn" id="runNow" ${d.running ? 'disabled' : ''}>밀린 기억 지금 정리하기</button></div>`
    : tab === 'notes' ? `
      <div class="muted" style="font-size:13px;line-height:1.55">${esc(chatData.character.name)}의 모든 장에 함께 쓰는, 직접 적는 기억이에요. 켜 둔 노트만 대화에 넣어요. · 켜짐 ${on.length}개 · 약 ${on.reduce((a, n) => a + n.tokens, 0)}토큰</div>
      ${adding ? `<article class="mcard">
        <label><span class="sr">제목</span><input class="field" id="noteTitle" placeholder="제목 (예: 호칭)" maxlength="60"></label>
        <label><span class="sr">내용</span><textarea class="field" id="noteBody" rows="4" placeholder="기억해 둘 내용"></textarea></label>
        <div class="foot"><span></span><button class="txt-btn" data-act="createNote">추가</button><button class="txt-btn gray" data-act="cancel">취소</button></div></article>`
      : '<button class="btn" data-act="addNote" style="align-self:flex-start">+ 새 노트</button>'}
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">${d.notes.map(noteCard).join('')}</div>`
    : `
      <div class="mem-cols">
        <section>
          <div class="row"><div class="lab">기억 자동 정리<small>끄면 새 기억을 만들지 않아요 (노트는 그대로 쓰여요)</small></div><button class="switch" data-gt="mem_enabled" aria-pressed="${!!guide.mem_enabled}" aria-label="기억 자동 정리"></button></div>
          ${stepper('단기 기억 주기', `${guide.mem_short_every}턴마다 단기 기억 1개`, 'mem_short_every', 1, 2, 20, '턴')}
          ${stepper('단기 기억 길이', `한 개에 ${guide.mem_short_len}자 안팎`, 'mem_short_len', 10, 50, 400, '자')}
          ${stepper('장기 기억 주기', `단기 기억 ${guide.mem_long_every}개 = ${longEveryTurns}턴마다 1개`, 'mem_long_every', 1, 2, 6, '개')}
          ${stepper('장기 기억 길이', `한 개에 ${guide.mem_long_len}자 안팎`, 'mem_long_len', 50, 100, 1000, '자')}
          <div class="row row-opts"><div class="lab">대화에 넣는 기억<small>잘린 부분만: 이미 기록에 있는 내용은 빼서 토큰을 아껴요</small></div>
            <button class="opt" data-gopt="mem_inject" data-v="dropped" aria-pressed="${guide.mem_inject !== 'always' && guide.mem_inject !== 'semantic'}">잘린 부분만</button>
            <button class="opt" data-gopt="mem_inject" data-v="always" aria-pressed="${guide.mem_inject === 'always'}">항상</button>
            <button class="opt" data-gopt="mem_inject" data-v="semantic" aria-pressed="${guide.mem_inject === 'semantic'}">관련 있는 것만 (임베딩)</button></div>
          <label style="display:flex;flex-direction:column;gap:6px;font-size:14px">요약 모델 <small class="muted">비우면 대화 모델을 그대로 써요. 싼 모델을 넣어도 돼요.</small><input class="field" id="memModel" value="${esc(guide.mem_model || '')}" placeholder="예: google/gemini-3.1-flash-lite"></label>
        </section>
        <section>
          <label style="display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:700">단기 기억 정리 지침<textarea class="field" id="gShort" rows="6">${esc(guide.mem_short_guide)}</textarea></label>
          <label style="display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:700">장기 기억 정리 지침<textarea class="field" id="gLong" rows="6">${esc(guide.mem_long_guide)}</textarea></label>
          <div class="muted" style="font-size:12px;line-height:1.5">글자 수는 위에서 정한 값이 자동으로 붙어요. {{char}}, {{user}}를 쓸 수 있어요.</div>
          <div style="display:flex;gap:8px"><button class="btn primary" id="saveGuide">저장</button></div>
          <div class="note">주기를 바꾸면 앞으로 만들 기억부터 적용돼요. 이미 만든 기억까지 다시 나누려면 「요약」에서 단기 기억 #1을 지운 뒤 「밀린 기억 지금 정리하기」를 누르세요.</div>
        </section>
      </div>`;

    $app.innerHTML = shell('chats', `<div class="page">
      <div class="page-head"><a class="icon-btn" href="#/chat/${esc(chatId)}" aria-label="채팅으로">${ICON.back}</a>
        <div style="flex:1;min-width:0"><h1 style="margin:0">기억</h1><div class="muted" style="font-size:13px;margin-top:2px">${esc(chatData.character.name)} · ${esc(chatData.chat.title)} · 지금 ${d.turn}턴</div></div>
      </div>
      ${roomTabs(chatId, 'memory')}
      <div class="seg" style="max-width:420px">${[['sum', '요약'], ['notes', '기억 노트'], ['guide', '정리 지침']].map(([k, l]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>
      ${body}
    </div>`);

    if (d.running && !poll) poll = setTimeout(async () => { poll = null; if (location.hash === `#/memory/${chatId}`) await reload(); }, 2500);
  }

  $app.onclick = async (e) => {
    const t = e.target.closest('button'); if (!t || !$app.contains(t)) return;
    if (t.dataset.tab) { tab = t.dataset.tab; editing = null; adding = false; draw(); return; }
    if (t.dataset.g) { const k = t.dataset.g; guide[k] = Math.min(Number(t.dataset.max), Math.max(Number(t.dataset.min), Number(guide[k]) + Number(t.dataset.d))); draw(); return; }
    if (t.dataset.gopt) { guide[t.dataset.gopt] = t.dataset.v; draw(); return; }
    if (t.dataset.gt) { guide[t.dataset.gt] = !guide[t.dataset.gt]; draw(); return; }
    if (t.id === 'saveGuide') {
      guide.mem_short_guide = document.getElementById('gShort').value;
      guide.mem_long_guide = document.getElementById('gLong').value;
      guide.mem_model = document.getElementById('memModel').value.trim();
      await api('/api/settings', { method: 'PUT', body: guide }); toast('저장했어요.'); await reload(); return;
    }
    if (t.id === 'runNow') {
      t.disabled = true; t.textContent = '정리하는 중…';
      try { const r = await api(`/api/chats/${chatId}/memory/run`, { method: 'POST' }); toast(r.made.length ? `${r.made.join(', ')}을(를) 만들었어요.` : '밀린 기억이 없어요.'); }
      catch (err) { toast(err.message); }
      await reload(); return;
    }
    const id = t.dataset.id;
    try {
      switch (t.dataset.act) {
        case 'cancel': editing = null; adding = false; draw(); break;
        case 'editMem': case 'editNote': editing = id; draw(); break;
        case 'saveMem': await api(`/api/memories/${id}`, { method: 'PATCH', body: { text: document.getElementById('editText').value } }); editing = null; await reload(); break;
        case 'redoMem': t.textContent = '정리하는 중…'; t.disabled = true; await api(`/api/memories/${id}/redo`, { method: 'POST' }); await reload(); break;
        case 'delMem': {
          const m = [...d.longs, ...d.shorts].find((x) => x.id === id);
          const msg = m.kind === 'short' ? `단기 기억 #${m.no}부터 뒤의 단기 기억과, 이 구간을 품은 장기 기억을 지워요. 다음 정리 때 다시 만들어져요.` : `장기 기억 #${m.no}부터 뒤의 장기 기억을 지워요. 합쳐졌던 단기 기억은 다시 풀려요.`;
          if (!confirm(msg)) return;
          await api(`/api/memories/${id}`, { method: 'DELETE' }); await reload(); break;
        }
        case 'addNote': adding = true; draw(); document.getElementById('noteTitle')?.focus(); break;
        case 'createNote': await api(`/api/characters/${d.character_id}/notes`, { method: 'POST', body: { title: document.getElementById('noteTitle').value, body: document.getElementById('noteBody').value } }); adding = false; await reload(); break;
        case 'saveNote': await api(`/api/notes/${id}`, { method: 'PATCH', body: { title: document.getElementById('noteTitle').value, body: document.getElementById('noteBody').value } }); editing = null; await reload(); break;
        case 'toggleNote': { const n = d.notes.find((x) => x.id === id); await api(`/api/notes/${id}`, { method: 'PATCH', body: { enabled: !n.enabled } }); await reload(); break; }
        case 'delNote': if (!confirm('이 노트를 지울까요?')) return; await api(`/api/notes/${id}`, { method: 'DELETE' }); await reload(); break;
      }
    } catch (err) { toast(err.message); await reload(); }
  };
  draw();
}



// ---------- 로어북 ----------
const LOGIC_LABEL = { and_any: '하나라도 있으면', and_all: '모두 있으면', not_any: '하나도 없으면', not_all: '모두 있지는 않으면' };

async function charLore(root, character) {
  const [all, mine] = await Promise.all([api('/api/lorebooks'), api(`/api/characters/${character.id}/lorebooks`)]);
  const linked = new Set(mine.filter((b) => !b.global).map((b) => b.id));
  const draw = () => {
    root.innerHTML = `<div style="display:flex;align-items:center;gap:10px"><h2 style="margin:0;font-size:16px;flex:1">로어북</h2><a class="btn" href="#/lore" style="display:inline-flex;align-items:center;text-decoration:none">로어북 관리</a></div>
      ${all.length ? `<div style="display:flex;flex-wrap:wrap;gap:8px">${all.map((b) => b.global
        ? `<span class="chip" style="display:inline-flex;align-items:center;opacity:.8" title="모든 채팅에 적용 중">${esc(b.name)} · 전체</span>`
        : `<button class="chip" data-lb="${esc(b.id)}" aria-pressed="${linked.has(b.id)}">${esc(b.name)}</button>`).join('')}</div>
        <div class="muted" style="font-size:12px">누르면 이 캐릭터에 연결하거나 풀어요. 「전체」로 표시된 책은 모든 채팅에 이미 쓰이고 있어요.</div>`
      : '<div class="muted" style="font-size:13px">아직 로어북이 없어요. 「로어북 관리」에서 만들거나 실리태번 월드 인포 JSON을 가져올 수 있어요.</div>'}`;
  };
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-lb]'); if (!b) return;
    const id = b.dataset.lb;
    linked.has(id) ? linked.delete(id) : linked.add(id);
    try { await api(`/api/characters/${character.id}/lorebooks`, { method: 'PUT', body: [...linked] }); } catch (err) { toast(err.message); }
    draw();
  });
  draw();
}

async function viewLoreList() {
  const books = await api('/api/lorebooks');
  $app.innerHTML = shell('lore', `<div class="page">
    <div class="page-head"><h1>로어북</h1>
      <label class="btn" style="display:inline-flex;align-items:center;gap:6px">JSON 가져오기<input id="loreFile" type="file" accept=".json,application/json" multiple class="sr"></label>
      <button class="btn primary" id="newBook">+ 새 로어북</button></div>
    <div class="muted" style="font-size:13px;line-height:1.6">세계관·인물·장소 설정을 키워드로 넣어 두면, 대화에 그 키워드가 나올 때만 모델에게 알려 줘요. 실리태번 월드 인포 JSON과 캐릭터 카드 속 로어북을 그대로 가져올 수 있어요.</div>
    ${books.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${books.map((b) => `<a class="mcard" href="#/lore/${esc(b.id)}" style="text-decoration:none">
        <div class="top"><b>${esc(b.name)}</b>${b.global ? '<span class="range">모든 채팅</span>' : ''}</div>
        <div class="muted" style="font-size:13px">항목 ${b.entry_count}개${b.characters.length ? ' · ' + esc(b.characters.map((c) => c.name).join(', ')) : b.global ? '' : ' · 연결된 캐릭터 없음'}</div></a>`).join('')}</div>`
      : '<div class="empty">아직 로어북이 없어요.</div>'}
  </div>`);
  document.getElementById('newBook').onclick = async () => { const r = await api('/api/lorebooks', { method: 'POST', body: { name: '새 로어북' } }); location.hash = `#/lore/${r.id}`; };
  document.getElementById('loreFile').onchange = async (e) => {
    for (const f of e.target.files) {
      try { const r = await api(`/api/lorebooks/import?name=${encodeURIComponent(f.name.replace(/\.json$/i, ''))}`, { method: 'POST', body: await f.arrayBuffer(), headers: { 'Content-Type': 'application/octet-stream' } }); toast(`${f.name}: 항목 ${r.count}개를 가져왔어요.`); }
      catch (err) { toast(`${f.name}: ${err.message}`); }
    }
    viewLoreList();
  };
}

async function viewLoreBook(bookId) {
  let b = await api(`/api/lorebooks/${bookId}`);
  let open = null; // 펼친 항목 id
  let q = '';
  const kw = (a) => a.join(', ');

  function entryForm(e) {
    return `<form class="form" data-eform="${esc(e.id)}" style="max-width:none;margin-top:8px">
      <label>제목 <small>나만 보는 이름이에요</small><input class="field" name="title" value="${esc(e.title)}" maxlength="120"></label>
      <div class="two">
        <label>키워드 <small>쉼표로 나눠요. /정규식/ 도 돼요</small><input class="field" name="keys" value="${esc(kw(e.keys))}" placeholder="제르델, 드래곤"></label>
        <label>보조 키워드 <small>선택</small><input class="field" name="secondary" value="${esc(kw(e.secondary))}" placeholder="동굴, 금화"></label>
      </div>
      <label>보조 키워드 조건<select class="field" name="logic">${Object.entries(LOGIC_LABEL).map(([k, l]) => `<option value="${k}" ${e.logic === k ? 'selected' : ''}>보조 키워드가 ${l}</option>`).join('')}</select></label>
      <label>내용<textarea class="field" name="content" rows="6">${esc(e.content)}</textarea></label>
      <div class="two">
        <label>우선순위 <small>클수록 먼저 골라요</small><input class="field" type="number" name="priority" value="${esc(e.priority)}" min="-9999" max="9999"></label>
        <label>넣는 자리 <small>앞쪽은 「항상 켜기」 항목만 돼요 (캐시에 함께 들어가요)</small><select class="field" name="position"><option value="tail" ${e.position !== 'front' ? 'selected' : ''}>뒤쪽 (내 메시지 옆)</option><option value="front" ${e.position === 'front' ? 'selected' : ''}>앞쪽 (캐릭터 설정 옆)</option></select></label>
      </div>
      <div style="display:flex;gap:16px;flex-wrap:wrap;font-size:14px;font-weight:400">
        <label style="flex-direction:row;align-items:center;gap:6px;font-weight:400"><input type="checkbox" name="constant" ${e.constant ? 'checked' : ''}> 키워드 없이 항상 켜기</label>
        <label style="flex-direction:row;align-items:center;gap:6px;font-weight:400"><input type="checkbox" name="case_sensitive" ${e.case_sensitive ? 'checked' : ''}> 대소문자 구분</label>
        <label style="flex-direction:row;align-items:center;gap:6px;font-weight:400"><input type="checkbox" name="whole_word" ${e.whole_word ? 'checked' : ''}> 영어 통단어만</label>
      </div>
      <div style="display:flex;gap:8px"><button class="btn primary" type="submit">저장</button><button class="btn" type="button" data-eclose>접기</button><button class="btn" type="button" data-edel="${esc(e.id)}">지우기</button></div>
    </form>`;
  }

  function draw() {
    const shown = b.entries.filter((e) => !q || [e.title, e.content, ...e.keys].join(' ').toLowerCase().includes(q.toLowerCase()));
    $app.innerHTML = shell('lore', `<div class="page">
      <div class="page-head"><a class="icon-btn" href="#/lore" aria-label="로어북 목록">${ICON.back}</a><h1>${esc(b.name)}</h1>
        <a class="btn" href="/api/lorebooks/${esc(b.id)}/export" download style="display:inline-flex;align-items:center;text-decoration:none">내보내기</a></div>
      <form class="form" id="bookForm" style="max-width:none">
        <div class="two"><label>이름<input class="field" name="name" value="${esc(b.name)}" maxlength="80"></label>
          <label>키워드 찾는 범위 <small>최근 몇 개 메시지에서 찾을지 (비우면 기본 4개)</small><input class="field" type="number" name="scan_depth" min="1" max="100" value="${b.scan_depth ?? ''}" placeholder="4"></label></div>
        <label>설명<textarea class="field" name="description" rows="2">${esc(b.description)}</textarea></label>
        <div class="row"><div class="lab">모든 채팅에 적용<small>끄면 연결한 캐릭터에서만 써요${b.characters.length ? ` · 연결: ${esc(b.characters.map((c) => c.name).join(', '))}` : ''}</small></div><button class="switch" type="button" id="bookGlobal" aria-pressed="${b.global}" aria-label="모든 채팅에 적용"></button></div>
        <div style="display:flex;gap:8px"><button class="btn primary" type="submit">책 정보 저장</button><button class="btn" type="button" id="bookDel">로어북 지우기</button></div>
      </form>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><h2 class="mem-h2" style="flex:1">항목 ${b.entries.length}개</h2>
        <label style="display:flex;flex:0 1 260px"><span class="sr">항목 검색</span><input class="field" id="entrySearch" placeholder="항목 검색" value="${esc(q)}"></label>
        <button class="btn primary" id="addEntry">+ 항목 추가</button></div>
      ${shown.map((e) => `<article class="mcard ${e.enabled ? '' : 'off'}">
        <div class="top"><b>${esc(e.title || e.keys[0] || '(제목 없음)')}</b>
          ${e.constant ? `<span class="range">항상${e.position === 'front' ? ' · 앞쪽' : ''}</span>` : ''}
          <button class="switch" data-etog="${esc(e.id)}" aria-pressed="${e.enabled}" aria-label="${esc(e.title || '항목')} 사용"></button></div>
        ${open === e.id ? entryForm(e) : `<div class="muted" style="font-size:12px">${e.constant ? '키워드 없이 항상' : esc(kw(e.keys) || '키워드 없음')}${e.secondary.length ? ` · 보조: ${esc(kw(e.secondary))}` : ''} · 우선순위 ${e.priority}</div>
          <div class="body" style="max-height:4.9em;overflow:hidden">${esc(e.content)}</div>
          <div class="foot"><span>${e.content.length.toLocaleString()}자</span><button class="txt-btn" data-eopen="${esc(e.id)}">편집</button></div>`}
      </article>`).join('') || '<div class="empty">항목이 없어요.</div>'}
    </div>`);
    const s = document.getElementById('entrySearch');
    s.oninput = () => { q = s.value; const pos = s.selectionStart; draw(); const n = document.getElementById('entrySearch'); n.focus(); n.setSelectionRange(pos, pos); };
  }

  const reload = async () => { b = await api(`/api/lorebooks/${bookId}`); draw(); };
  $app.onclick = async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    try {
      if (t.id === 'bookGlobal') { await api(`/api/lorebooks/${bookId}`, { method: 'PATCH', body: { global: !b.global } }); await reload(); }
      else if (t.id === 'bookDel') { if (!confirm(`「${b.name}」과 항목을 모두 지울까요? 되돌릴 수 없어요.`)) return; await api(`/api/lorebooks/${bookId}`, { method: 'DELETE' }); location.hash = '#/lore'; }
      else if (t.id === 'addEntry') { const r = await api(`/api/lorebooks/${bookId}/entries`, { method: 'POST', body: { title: '새 항목', keys: [], content: '' } }); open = r.id; await reload(); }
      else if (t.dataset.eopen) { open = t.dataset.eopen; draw(); }
      else if (t.hasAttribute('data-eclose')) { open = null; draw(); }
      else if (t.dataset.etog) { const en = b.entries.find((x) => x.id === t.dataset.etog); await api(`/api/lore-entries/${en.id}`, { method: 'PATCH', body: { enabled: !en.enabled } }); await reload(); }
      else if (t.dataset.edel) { if (!confirm('이 항목을 지울까요?')) return; await api(`/api/lore-entries/${t.dataset.edel}`, { method: 'DELETE' }); open = null; await reload(); }
    } catch (err) { toast(err.message); }
  };
  $app.onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      if (f.id === 'bookForm') {
        const d = Object.fromEntries(new FormData(f));
        await api(`/api/lorebooks/${bookId}`, { method: 'PATCH', body: { name: d.name, description: d.description, scan_depth: d.scan_depth === '' ? null : Number(d.scan_depth) } });
        toast('저장했어요.'); await reload();
      } else if (f.dataset.eform) {
        const d = Object.fromEntries(new FormData(f));
        const body = { ...d, priority: Number(d.priority), constant: !!d.constant, case_sensitive: !!d.case_sensitive, whole_word: !!d.whole_word };
        const r = await api(`/api/lore-entries/${f.dataset.eform}`, { method: 'PATCH', body });
        if (d.position === 'front' && r.position !== 'front') toast('키워드 항목은 캐시를 지키려고 뒤쪽에 넣어요. 앞쪽은 「항상 켜기」 항목만 돼요.');
        else toast('저장했어요.');
        open = null; await reload();
      }
    } catch (err) { toast(err.message); }
  };
  draw();
}

// ---------- 펫 (My Little Family) ----------
let SPECIES_CACHE = null;
// 받침에 맞춰 조사 고르기 (서버의 josa와 같음)
function josa(word, withFinal, withoutFinal) {
  const w = String(word || ''); const code = w.charCodeAt(w.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return `${w}${withFinal}(${withoutFinal})`;
  return w + ((code - 0xac00) % 28 ? withFinal : withoutFinal);
}
async function speciesData() {
  if (!SPECIES_CACHE) SPECIES_CACHE = await fetch('/pets/species.json').then((r) => r.json());
  return SPECIES_CACHE;
}
const spriteSrc = (id, sp) => `/pets/${encodeURIComponent(sp.species[id] ? id : 'cream_korat')}.png`;
function moodMark(c) {
  if (!c) return '';
  if (c.health < 40 || c.hunger < 22) return '💧';
  if (c.energy < 28) return '💤';
  if (c.mood >= 72) return '✨';
  if (c.mood >= 50) return '💕';
  return '';
}
const CARE_LABELS = [['feed', '🍚 밥 주기'], ['water', '💧 물 갈아주기'], ['walk', '🦮 산책'], ['play', '🧸 놀아주기'], ['cuddle', '🤲 쓰다듬기'], ['rest', '🛏️ 휴식 돕기'], ['clean', '🧼 위생 관리']];

async function viewPet(chatId) {
  const sp = await speciesData();
  let d = await api(`/api/chats/${chatId}/pet`);
  const chatData = await api(`/api/chats/${chatId}`);
  let view = 'home';
  let hop = false;
  let actor = 'user';
  const dateLabel = (x) => (x ? new Date(x + 'T00:00:00').toLocaleDateString('ko-KR') : '미설정');
  const stat = (label, n) => `<div><div class="lbl"><b style="font-weight:600">${label}</b><span class="muted">${n}/100</span></div><div class="bar"><i style="width:${Math.max(0, Math.min(100, Number(n) || 0))}%"></i></div></div>`;
  const logItem = (e, star) => `<div class="pet-log"><b>${star ? '✦ ' : ''}${dateLabel(e.date)} · ${esc(e.type)}</b><p>${esc(e.text)}</p></div>`;
  const petImg = (id, cls = '') => `<div class="pet-wrap"><img class="pet-sprite ${cls}" src="${spriteSrc(id, sp)}" alt="${esc(sp.species[id] || '반려동물')}">${d.state.pet && moodMark(d.state.care) ? `<span class="pet-mood" aria-hidden="true">${moodMark(d.state.care)}</span>` : ''}</div>`;

  function createForm() {
    const first = sp.groups[0][1][0];
    return `<section class="pet-box"><h2>새로운 가족을 맞이해요</h2>
      <p class="muted" style="margin:0;font-size:13px;line-height:1.6">이 대화방에서 ${esc(josa(d.names.char, '과', '와'))} 함께 키울 반려동물 한 마리를 등록해요. 장마다 따로 키울 수 있어요.</p>
      <div id="petPrev">${petImg(first)}</div>
      <form id="petCreate" class="pet-form">
        <label>종류<select class="field" name="species" id="petSpecies">${sp.groups.map(([g, ids]) => `<optgroup label="${esc(g)}">${ids.map((id) => `<option value="${id}">${esc(sp.species[id])}</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label>이름<input class="field" name="name" maxlength="30" required></label>
        <label>생일<input class="field" type="date" name="birthDate" max="${new Date().toISOString().slice(0, 10)}"></label>
        <label>성별<select class="field" name="sex"><option>미상</option><option>암컷</option><option>수컷</option></select></label>
        <label style="grid-column:1/-1">성격 / 특징<input class="field" name="personality" maxlength="100" placeholder="예: 겁이 많지만 간식 앞에선 용감함"></label>
        <div style="grid-column:1/-1"><button class="btn primary" type="submit">우리 가족으로 맞이하기</button></div>
      </form></section>`;
  }

  function hero() {
    const p = d.state.pet;
    return `<section class="pet-hero">${petImg(p.species, hop ? 'hop' : '')}
      <div class="pet-eyebrow">OUR LITTLE FAMILY</div><div class="pet-name">${esc(p.name)}</div>
      <div style="font-size:14px">${esc(p.speciesLabel || sp.species[p.species] || '')} · 약 ${d.age_days}일 · ${esc(d.stage)}</div>
      <div class="muted" style="font-size:12px;line-height:1.6">생일 ${dateLabel(p.birthDate)} · 입양일 ${dateLabel(p.adoptedAt)} · ${esc(p.sex)} · 성격 ${esc(p.personality || '미설정')}</div></section>`;
  }

  function body() {
    const st = d.state;
    if (!st.pet) return createForm();
    if (view === 'care') return `${hero()}<section class="pet-box"><h2>함께 돌보기</h2>
      <div class="row"><div class="lab">돌본 사람</div>
        <button class="opt" data-actor="user" aria-pressed="${actor === 'user'}">${esc(d.names.user)}</button>
        <button class="opt" data-actor="character" aria-pressed="${actor === 'character'}">${esc(d.names.char)}</button></div>
      <div class="pet-actions">${CARE_LABELS.map(([k, l]) => `<button class="btn" data-care="${k}">${l}</button>`).join('')}</div>
      <p class="muted" style="margin:0;font-size:12px">앱을 꺼 둔 시간만큼 수치가 떨어지지는 않아요. 돌보면 폴짝 반응해요!</p></section>`;
    if (view === 'diary') return `<section class="pet-box"><h2>육성일지 기록</h2>
      <form id="petDiary" class="pet-form">
        <label>기록 종류<select class="field" name="category"><option>일상</option><option>특별한 추억</option><option>건강</option><option>성장</option></select></label>
        <label style="grid-column:1/-1">내용<textarea class="field" name="text" rows="3" maxlength="500" required></textarea></label>
        <div style="grid-column:1/-1"><button class="btn primary" type="submit">기록하기</button></div>
      </form></section>
      <section class="pet-box"><h2>전체 기록</h2>${st.diary.slice().reverse().map((e) => logItem(e)).join('') || '<p class="muted" style="margin:0">아직 기록이 없어요.</p>'}</section>`;
    if (view === 'memories') {
      const a = st.diary.filter((e) => ['특별한 추억', '첫 만남', '성장'].includes(e.type));
      return `<section class="pet-box"><h2>소중한 순간들</h2>${a.slice().reverse().map((e) => logItem(e, true)).join('') || '<p class="muted" style="margin:0">아직 앨범에 담긴 순간이 없어요.</p>'}</section>`;
    }
    return `${hero()}
      <div style="display:flex;justify-content:center"><button class="btn" data-act="event">🎲 오늘의 한 컷</button></div>
      <section class="pet-box"><h2>오늘의 컨디션</h2><div class="pet-stats">${stat('기분', st.care.mood)}${stat('건강', st.care.health)}${stat('포만감', st.care.hunger)}${stat('수분', st.care.hydration)}${stat('에너지', st.care.energy)}${stat('위생', st.care.hygiene)}</div></section>
      <section class="pet-box"><h2>우리와의 유대감</h2><p class="muted" style="margin:0;font-size:12px">펫은 ${esc(josa(d.names.char, '과', '와'))} ${esc(josa(d.names.user, '을', '를'))} 구분해 알아봐요.</p><div class="pet-stats">${stat(esc(d.names.char), st.bond.character)}${stat(esc(d.names.user), st.bond.user)}</div></section>
      <section class="pet-box"><h2>최근 일상</h2>${st.diary.slice(-3).reverse().map((e) => logItem(e)).join('') || '<p class="muted" style="margin:0">아직 기록이 없어요.</p>'}</section>
      <div><button class="linkbtn" data-act="farewell" style="align-self:flex-start">이 대화방의 펫과 기록 지우기</button></div>`;
  }

  function draw() {
    $app.innerHTML = shell('chats', `<div class="page" style="max-width:760px">
      <div class="page-head"><a class="icon-btn" href="#/chat/${esc(chatId)}" aria-label="채팅으로">${ICON.back}</a>
        <div style="flex:1;min-width:0"><h1 style="margin:0">우리의 작은 가족</h1><div class="muted" style="font-size:13px;margin-top:2px">${esc(chatData.character.name)} · ${esc(chatData.chat.title)}</div></div></div>
      ${roomTabs(chatId, 'pet')}
      ${d.state.pet ? `<div class="seg">${[['home', '펫 홈'], ['care', '돌보기'], ['diary', '육성일지'], ['memories', '추억 앨범']].map(([k, l]) => `<button data-view="${k}" aria-pressed="${view === k}">${l}</button>`).join('')}</div>` : ''}
      ${body()}
      <p class="muted" style="font-size:12px;line-height:1.6;margin:0">펫 상황은 답변을 만들 때 마지막 내 메시지 쪽에 붙어서 캐릭터가 자연스럽게 알아요. 채팅창에 <b>!펫</b>이라고 보내도 이 화면이 열려요.</p>
    </div>`);
    hop = false;
  }

  const act = async (path, body) => {
    try { d = await api(`/api/chats/${chatId}/pet/${path}`, { method: 'POST', body }); hop = path !== 'create'; draw(); }
    catch (e) { toast(e.message); }
  };

  $app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.view) { view = b.dataset.view; draw(); }
    else if (b.dataset.actor) { actor = b.dataset.actor; draw(); }
    else if (b.dataset.care) await act('care', { care: b.dataset.care, actor });
    else if (b.dataset.act === 'event') await act('event', {});
    else if (b.dataset.act === 'farewell') {
      if (!confirm(`${josa(d.state.pet.name, '과', '와')} 모든 기록을 지울까요? 되돌릴 수 없어요.`)) return;
      await api(`/api/chats/${chatId}/pet`, { method: 'DELETE' }); d = await api(`/api/chats/${chatId}/pet`); view = 'home'; draw();
    }
  };
  $app.onchange = (e) => {
    if (e.target.id === 'petSpecies') document.getElementById('petPrev').innerHTML = petImg(e.target.value);
  };
  $app.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (e.target.id === 'petCreate') await act('create', { pet: { ...f, speciesLabel: sp.species[f.species] || f.species } });
    if (e.target.id === 'petDiary') await act('diary', f);
  };
  draw();
}

// ---------- 길 찾기 ----------
// ---------- 🔍 캐릭터 점검 · ⚖️ 비교 ----------
const CK_KIND = { conflict: ['설정 충돌', '#d9534f'], ooc: ['캐붕 위험', '#e08a3a'], impersonate: ['유저 사칭', '#b35fd1'], waste: ['토큰 낭비', '#5b8bd6'], missing: ['빠진 것', '#6fae7c'], format: ['형식', '#9a8f84'] };
const CK_FIELD = Object.fromEntries([['name', '이름'], ['tagline', '한 줄 소개'], ['description', '설명'], ['personality', '성격'], ['scenario', '상황'], ['user_role', '유저 역할'], ['first_mes', '첫 메시지'], ['mes_example', '예시 대화'], ['system_prompt', '시스템 프롬프트'], ['post_history_instructions', '답변 직전 지시'], ['creator_notes', '제작자 메모'], ['alternate_greetings', '다른 첫 메시지'], ['lore', '로어북']]);
const ckMemo = {}; // 화면을 나갔다 와도 결과 유지 (새로 고치기 전까지)
async function viewCheck(charId, qs) {
  const [chars, stats] = await Promise.all([api('/api/characters'), api(`/api/characters/${charId}/stats`)]);
  const me = chars.find((c) => c.id === charId);
  if (!me) { location.hash = '#/'; return; }
  const q = new URLSearchParams(qs || '');
  const S = ckMemo[charId] || (ckMemo[charId] = { tab: q.get('tab') || 'check', check: null, cmp: null, other: chars.find((c) => c.id !== charId)?.id || '', busy: '', err: '' });
  if (q.get('tab')) S.tab = q.get('tab');
  const score = (n) => `<div class="ck-score" style="--p:${n}"><b>${n}</b><small>점</small></div>`;
  function checkTab() {
    if (!S.check) return `<section class="mk-card"><h2>🔍 카드 점검</h2><p class="hint">AI가 카드와 연결된 로어북을 읽고 설정 충돌, 캐붕 위험, 유저 사칭을 부르는 문장, 토큰 낭비, 빠진 정보, 형식 문제를 찾아 고칠 방향을 알려 줘요.</p><button class="btn primary" data-ck="run">점검하기</button></section>`;
    const c = S.check;
    return `<section class="mk-card ck-head">${score(c.score)}<div><b>총평</b><p>${esc(c.summary)}</p>${c.good.length ? `<div class="wd-chips">${c.good.map((g) => `<span>👍 ${esc(g)}</span>`).join('')}</div>` : ''}</div></section>
      ${c.issues.length ? c.issues.map((x, i) => { const [kl, col] = CK_KIND[x.kind] || ['기타', '#999']; return `<article class="ck-issue" style="--c:${col}"><div class="ck-top"><span class="ck-kind">${kl}</span><span class="ck-lv">${'!'.repeat(x.level)}</span>${x.field ? `<span class="ck-field">${esc(CK_FIELD[x.field] || x.field)}</span>` : ''}</div>
        ${x.quote ? `<blockquote>${esc(x.quote)}</blockquote>` : ''}<p>${esc(x.problem)}</p>${x.fix ? `<div class="ck-fix"><b>이렇게 고쳐 보세요</b><p>${esc(x.fix)}</p><button class="txt-btn" data-ckcopy="${i}">복사</button></div>` : ''}</article>`; }).join('') : '<section class="mk-card"><p>눈에 띄는 문제가 없어요! 🎉</p></section>'}
      <div class="mv-row"><a class="btn" href="#/make/${esc(charId)}" style="display:inline-flex;align-items:center;text-decoration:none">제작 화면에서 고치기</a><button class="btn" data-ck="run">다시 점검</button></div>`;
  }
  function sizeTab() {
    const max = Math.max(1, ...stats.rows.map((r) => r.tokens));
    return `<section class="mk-card"><h2>📏 칸별 분량</h2><p class="hint">대략의 토큰 수예요 (한글 한 글자 ≈ 1토큰). 매 답변마다 들어가는 양은 <b>약 ${stats.base.toLocaleString()}토큰</b>이에요 (첫 메시지·제작자 메모·키워드 로어북 빼고).</p>
      <div class="ck-size">${stats.rows.map((r) => `<div><span>${esc(r.label)}</span><i><b style="width:${(r.tokens / max) * 100}%"></b></i><em>${r.tokens.toLocaleString()}</em></div>`).join('') || '<p class="note">비어 있는 카드예요.</p>'}</div></section>`;
  }
  function cmpTab() {
    const others = chars.filter((c) => c.id !== charId);
    if (!others.length) return '<section class="mk-card"><p class="hint">비교할 다른 캐릭터가 없어요.</p></section>';
    const pick = `<section class="mk-card"><h2>⚖️ 캐릭터 비교</h2><p class="hint">두 캐릭터가 어디서 다르고 어디서 겹치는지 나란히 보여 줘요.</p>
      <div class="ck-vs"><b>${esc(me.name)}</b><span>vs</span><select class="field" id="ckOther">${others.map((c) => `<option value="${esc(c.id)}" ${c.id === S.other ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      <button class="btn primary" data-ck="cmp">비교하기</button></section>`;
    if (!S.cmp) return pick;
    const r = S.cmp;
    return `${pick}<section class="mk-card"><p style="margin:0">${esc(r.summary)}</p>
      <div class="ck-table"><div class="ck-tr ck-th"><span></span><b>${esc(r.a)}</b><b>${esc(r.b)}</b></div>${r.aspects.map((x) => `<div class="ck-tr ${x.same ? 'same' : ''}"><span>${esc(x.label)}${x.same ? '<small>비슷</small>' : ''}</span><p>${esc(x.a)}</p><p>${esc(x.b)}</p></div>`).join('')}</div></section>
      ${r.diff.length ? `<section class="mk-card"><h2>가장 큰 차이</h2><ul class="ck-ul">${r.diff.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
      ${r.overlap.length ? `<section class="mk-card"><h2>겹치는 점</h2><ul class="ck-ul">${r.overlap.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
      <section class="mk-card"><h2>이럴 땐 누구?</h2><p><b>${esc(r.a)}</b> — ${esc(r.pick.a)}</p><p><b>${esc(r.b)}</b> — ${esc(r.pick.b)}</p></section>
      ${r.advice.length ? `<section class="mk-card"><h2>더 또렷하게 나누려면</h2><ul class="ck-ul">${r.advice.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}`;
  }
  const draw = () => {
    $app.innerHTML = shell('chars', `<div class="page mv ck">
      <div class="page-head"><a class="icon-btn" href="#/char/${esc(charId)}" aria-label="뒤로">${ICON.back}</a><h1>${esc(me.name)} 점검</h1></div>
      <div class="mv-tabs"><button class="chip" data-tab="check" aria-pressed="${S.tab === 'check'}">🔍 점검</button><button class="chip" data-tab="cmp" aria-pressed="${S.tab === 'cmp'}">⚖️ 비교</button><button class="chip" data-tab="size" aria-pressed="${S.tab === 'size'}">📏 분량</button></div>
      ${S.err ? `<div class="err" role="alert">${esc(S.err)}</div>` : ''}
      ${S.busy ? `<div class="mv-busy"><img src="/art/st-cat-box.webp" alt=""><span>${esc(S.busy)}</span></div>` : S.tab === 'check' ? checkTab() : S.tab === 'cmp' ? cmpTab() : sizeTab()}</div>`);
  };
  $app.onchange = (e) => { if (e.target.id === 'ckOther') { S.other = e.target.value; S.cmp = null; draw(); } };
  $app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.tab) { S.tab = d.tab; S.err = ''; draw(); return; }
    if (d.ckcopy != null) { await navigator.clipboard?.writeText(S.check.issues[+d.ckcopy].fix).catch(() => {}); toast('복사했어요.'); return; }
    if (d.ck === 'run') { S.busy = '카드를 꼼꼼히 읽는 중이에요… 1분쯤 걸려요.'; S.err = ''; draw(); try { S.check = await mvRun(`/api/characters/${charId}/check`, {}); } catch (err) { S.err = err.message; } S.busy = ''; draw(); }
    if (d.ck === 'cmp') { S.busy = '두 카드를 나란히 읽는 중이에요…'; S.err = ''; draw(); try { S.cmp = await mvRun('/api/characters/compare', { a: charId, b: S.other }); } catch (err) { S.err = err.message; } S.busy = ''; draw(); }
  };
  draw();
}

// ---------- 세계관 공방 (다인물·시뮬레이터) ----------
const WD_TABS = [['base', '🌍 개요'], ['cast', '👥 인물'], ['places', '🗺️ 장소·세력'], ['sim', '📊 수치·시간'], ['flow', '🎬 사건·단계']];
const WD_LIST = {
  cast: { label: '인물', key: 'name', blank: { name: '', alias: [], role: '', look: '', personality: '', speech: '', background: '', where: '', when: '', relation: '', affinity: 0, key: false },
    fields: [['name', '이름'], ['alias', '다른 이름 (쉼표)', 0, 'list'], ['role', '역할·직업'], ['look', '외모', 2], ['personality', '성격', 2], ['speech', '말투', 2], ['background', '배경', 3], ['relation', '{{user}}와의 관계'], ['where', '주로 있는 곳', 0, '', '장소 이름이면 그 장소에서 잘 나와요'], ['when', '나타나는 때·조건', 0, '', '예: 평일 저녁, 2단계부터, 비 오는 날'], ['affinity', '시작 호감도', 0, 'num']] },
  places: { label: '장소', key: 'name', blank: { name: '', alias: [], desc: '', links: [], people: '' }, fields: [['name', '이름'], ['alias', '다른 이름 (쉼표)', 0, 'list'], ['desc', '설명', 3], ['links', '이어진 곳 (쉼표)', 0, 'list'], ['people', '자주 보이는 인물']] },
  factions: { label: '세력', key: 'name', blank: { name: '', alias: [], desc: '' }, fields: [['name', '이름'], ['alias', '다른 이름 (쉼표)', 0, 'list'], ['desc', '설명', 3]] },
  stats: { label: '수치', key: 'label', blank: { label: '', start: 50, min: 0, max: 100, note: '' }, fields: [['label', '이름 (예: 체력)'], ['start', '시작', 0, 'num'], ['min', '최소', 0, 'num'], ['max', '최대', 0, 'num'], ['note', '바뀌는 규칙 (선택)']] },
  events: { label: '사건', key: 'title', blank: { title: '', when: '', where: '', who: '', desc: '', once: true }, fields: [['title', '제목'], ['when', '언제·조건', 0, '', '예: 3일째 밤, 호감 50 넘으면'], ['where', '어디서'], ['who', '누가'], ['desc', '내용', 3], ['once', '한 번만 일어나기', 0, 'bool']] },
  stages: { label: '단계', key: 'title', blank: { title: '', goal: '', clear: '', rules: '' }, fields: [['title', '제목'], ['goal', '목표', 2], ['clear', '넘어가는 조건', 2], ['rules', '이 단계만의 규칙', 2]] }
};
async function viewWorld(charId) {
  const d = await api(`/api/characters/${charId}/world`);
  let W = d.world || { on: true, title: d.name, genre: '', overview: '', rules: '', narration: '', cast: [], places: [], factions: [], stats: [], money: { label: '', unit: '', start: 0 }, items: [], affinity: { on: true, start: 0, min: -100, max: 100, levels: '' }, time: { on: true, start: '', step: '' }, events: [], stages: [] };
  let tab = 'base', dirty = false, busy = '', open = new Set();
  const idea = {};
  const get = (path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), W);
  const setP = (path, v) => { const ks = path.split('.'); const last = ks.pop(); const o = ks.reduce((x, k) => x[k], W); o[last] = v; dirty = true; };
  const fld = (path, label, rows = 0, kind = '', sub = '') => {
    const v = get(path);
    if (kind === 'bool') return `<label class="mv-check"><input type="checkbox" data-wp="${path}" data-kind="bool" ${v ? 'checked' : ''}><span><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></label>`;
    const val = kind === 'list' ? (v || []).join(', ') : v ?? '';
    return `<label class="mk-field"><span class="lbl">${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}${rows ? `<textarea class="field" rows="${rows}" data-wp="${path}" data-kind="${kind}">${esc(val)}</textarea>` : `<input class="field" ${kind === 'num' ? 'type="number" inputmode="decimal"' : ''} data-wp="${path}" data-kind="${kind}" value="${esc(val)}">`}</label>`;
  };
  const aiBox = (sec, hint) => `<div class="wd-ai"><input class="field" data-idea="${sec}" value="${esc(idea[sec] || '')}" placeholder="${esc(hint)}"><button class="btn" data-ai="${sec}">✨ AI로 채우기</button></div>`;
  const listBlock = (name) => {
    const L = WD_LIST[name]; const items = W[name] || [];
    return `<section class="mk-card"><div class="mv-head"><h2>${L.label} ${items.length}</h2><button class="btn" data-add="${name}">+ ${L.label}</button></div>
      ${items.map((it, i) => { const k = `${name}.${i}`; const isOpen = open.has(k) || !it[L.key]; return `<div class="wd-item ${isOpen ? 'open' : ''}"><div class="wd-item-head"><button class="wd-toggle" data-open="${k}">${esc(it[L.key] || `새 ${L.label}`)}${name === 'cast' && it.role ? `<small>${esc(it.role)}</small>` : ''}${name === 'events' && it.when ? `<small>${esc(it.when)}</small>` : ''}</button>
        ${name === 'stages' ? `<span class="muted" style="font-size:11px">${i + 1}단계</span>` : ''}${name === 'cast' ? `<button class="chip" data-keyc="${i}" aria-pressed="${!!it.key}" title="주요 인물">★</button>` : ''}
        <button class="icon-btn" data-up="${k}" aria-label="위로">▲</button><button class="icon-btn" data-del="${k}" aria-label="빼기">${ICON.trash}</button></div>
        ${isOpen ? `<div class="wd-body">${L.fields.map(([f, lab, rows, kind, sub]) => fld(`${k}.${f}`, lab, rows, kind, sub)).join('')}</div>` : ''}</div>`; }).join('') || `<p class="hint">아직 ${L.label}이(가) 없어요.</p>`}</section>`;
  };
  function body() {
    if (busy) return `<div class="mv-busy"><img src="/art/st-cat-box.webp" alt=""><span>${esc(busy)}</span></div>`;
    if (tab === 'base') return `<section class="mk-card"><h2>✨ 아이디어로 한 번에</h2><p class="hint">한두 줄 아이디어만 적으면 AI가 비어 있는 칸을 채우고 인물·장소·사건·단계를 더해요. 이미 적은 건 바꾸지 않아요.</p>
        <textarea class="field" rows="3" data-idea="all" placeholder="예: 1920년대 경성의 비밀 찻집. 손님마다 사연이 있고, 주인공은 새로 온 점원. 30일 동안 찻집을 지키는 게임">${esc(idea.all || '')}</textarea>
        <div class="mv-row"><button class="btn primary" data-ai="all">✨ 세계 초안 만들기</button></div></section>
      <section class="mk-card"><div class="mv-head"><h2>세계</h2><label class="mv-const" style="font-size:13px"><input type="checkbox" data-wp="on" data-kind="bool" ${W.on ? 'checked' : ''}>대화에 쓰기</label></div>
        ${fld('title', '세계 이름')}${fld('genre', '장르·분위기')}${fld('overview', '세계 설명', 8)}${fld('rules', '세계 규칙·시스템', 5, '', '마법 규칙, 금기, 게임 시스템 같은 것. 늘 프롬프트에 들어가요')}${fld('narration', '진행 방식', 3, '', '예: 장면마다 선택지 3개를 준다 / 시점은 3인칭 / 전투는 주사위로')}</section>`;
    if (tab === 'cast') return `${aiBox('cast', 'AI에게: 예) 주인공을 의심하는 형사 한 명 더')}${listBlock('cast')}`;
    if (tab === 'places') return `${aiBox('places', 'AI에게: 예) 시장 주변 골목들')}${listBlock('places')}${aiBox('factions', 'AI에게: 세력 만들기')}${listBlock('factions')}`;
    if (tab === 'sim') return `${aiBox('stats', 'AI에게: 예) 생존 게임에 맞는 수치')}${listBlock('stats')}
      <section class="mk-card"><h2>돈 · 소지품</h2><div class="two">${fld('money.label', '돈 이름 (비우면 안 씀)')}${fld('money.unit', '단위')}</div>${fld('money.start', '처음 가진 돈', 0, 'num')}${fld('items', '시작 소지품 (쉼표)', 0, 'list')}</section>
      <section class="mk-card"><h2>호감도</h2>${fld('affinity.on', '인물별 호감도 쓰기', 0, 'bool')}<div class="two">${fld('affinity.min', '최소', 0, 'num')}${fld('affinity.max', '최대', 0, 'num')}</div>${fld('affinity.levels', '관계 단계 기준', 2, '', '예: -50 이하 적대, 0 남남, 30 친구, 70 썸, 90 연인')}</section>
      <section class="mk-card"><h2>시간</h2>${fld('time.on', '날짜·시간 흐르게 하기', 0, 'bool')}${fld('time.start', '시작 날짜·시각', 0, '', '예: 1925/04/01 (수) 오전 09:00')}${fld('time.step', '시간이 흐르는 규칙', 2, '', '예: 장면 하나에 30분~2시간, 잠들면 다음 날 아침')}</section>`;
    return `${aiBox('events', 'AI에게: 예) 3일째에 일어날 큰 사건')}${listBlock('events')}${aiBox('stages', 'AI에게: 예) 탈출 게임 5단계')}${listBlock('stages')}`;
  }
  const draw = () => {
    $app.innerHTML = shell('chars', `<div class="page mv wd">
      <div class="page-head"><a class="icon-btn" href="#/char/${esc(charId)}" aria-label="뒤로">${ICON.back}</a><h1>세계관 공방</h1></div>
      <p class="hint" style="margin:0">${esc(d.name)} 카드에 세계를 붙여요. 대화방에선 진행자가 여러 인물을 맡고, 시간·장소·수치·호감도·단계가 답변마다 정리돼요.</p>
      <div class="mv-tabs wd-tabs">${WD_TABS.map(([k, l]) => `<button class="chip" data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>
      ${body()}
      <div class="mv-row mv-sticky"><span class="muted" style="font-size:12px;flex:1">${dirty ? '저장하지 않은 변경이 있어요' : ''}</span><button class="btn" data-save>저장</button><button class="btn primary" data-apply>저장하고 로어북에 펼치기</button></div></div>`);
  };
  const save = async () => { W = await api(`/api/characters/${charId}/world`, { method: 'PUT', body: W }); dirty = false; };
  $app.oninput = (e) => {
    const t = e.target;
    if (t.dataset.idea) { idea[t.dataset.idea] = t.value; return; }
    const p = t.dataset.wp; if (!p) return;
    const k = t.dataset.kind;
    setP(p, k === 'bool' ? t.checked : k === 'num' ? Number(t.value) || 0 : k === 'list' ? t.value.split(',').map((x) => x.trim()).filter(Boolean) : t.value);
    if (t.type === 'checkbox') draw();
  };
  $app.onchange = $app.oninput;
  $app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const ds = b.dataset;
    if (ds.tab) { tab = ds.tab; draw(); return; }
    if (ds.open) { open.has(ds.open) ? open.delete(ds.open) : open.add(ds.open); draw(); return; }
    if (ds.add) { const L = WD_LIST[ds.add]; W[ds.add] = [...(W[ds.add] || []), structuredClone(L.blank)]; open.add(`${ds.add}.${W[ds.add].length - 1}`); dirty = true; draw(); return; }
    if (ds.del) { const [n, i] = ds.del.split('.'); if (!confirm('이 항목을 뺄까요?')) return; W[n].splice(+i, 1); open.clear(); dirty = true; draw(); return; }
    if (ds.up) { const [n, i] = ds.up.split('.'); const j = +i; if (j > 0) { [W[n][j - 1], W[n][j]] = [W[n][j], W[n][j - 1]]; open.clear(); dirty = true; draw(); } return; }
    if (ds.keyc != null) { W.cast[+ds.keyc].key = !W.cast[+ds.keyc].key; dirty = true; draw(); return; }
    if (ds.ai) {
      busy = ds.ai === 'all' ? 'AI가 세계를 짓는 중이에요… 1~3분 걸려요. 화면을 켜 둔 채로 기다려 주세요.' : 'AI가 채우는 중이에요…'; draw();
      try { W = await mvRun(`/api/characters/${charId}/world/draft`, { idea: idea[ds.ai] || '', section: ds.ai, world: W }); dirty = true; toast('채웠어요. 마음에 들면 저장해 주세요.'); } catch (err) { toast(err.message); }
      busy = ''; draw(); return;
    }
    if ('save' in ds) { try { await save(); toast('저장했어요.'); } catch (err) { toast(err.message); } draw(); return; }
    if ('apply' in ds) {
      try { await save(); const r = await api(`/api/characters/${charId}/world/apply`, { method: 'POST' }); toast(`저장하고 로어북 항목 ${r.count}개로 펼쳤어요.`); } catch (err) { toast(err.message); }
      draw();
    }
  };
  draw();
}

// ---------- 숨숨집 이사센터 ----------
const MV_FIELDS = [
  ['name', '이름', 1], ['tagline', '한 줄 소개', 1], ['description', '캐릭터 설명', 6], ['personality', '성격·말투', 4], ['scenario', '상황·배경', 4],
  ['user_role', '유저 역할', 3], ['first_mes', '첫 메시지', 6], ['mes_example', '예시 대화', 5], ['system_prompt', '시스템 프롬프트 (진행 지침)', 5],
  ['post_history_instructions', '답변 직전 지시', 3], ['creator_notes', '제작자 메모', 3]
];
// 뒤에서 도는 작업: 시작하고 끝날 때까지 몇 초마다 물어본다
async function mvRun(path, body) {
  const r = await api(path, { method: 'POST', body });
  if (!r.job) return r;
  for (let i = 0; i < 900; i++) {
    await new Promise((ok) => setTimeout(ok, 2500));
    let j;
    try { j = await api(`/api/migrate/job/${r.job}`); } catch (e) { if (/찾지 못했/.test(e.message)) throw e; continue; } // 잠깐 끊긴 건 다시 물어본다
    if (j.status === 'done') return j.result;
    if (j.status === 'error') throw new Error(j.error);
  }
  throw new Error('너무 오래 걸려요. 잠시 뒤 다시 해 주세요.');
}
async function viewMigrate(qs) {
  const q = new URLSearchParams(qs || '');
  let tab = q.get('tab') === 'chat' ? 'chat' : 'card';
  const [platforms, chars, personas] = await Promise.all([api('/api/migrate/platforms'), api('/api/characters'), api('/api/personas').catch(() => ({ list: [] }))]);
  const plist = Array.isArray(personas) ? personas : personas.list || [];
  const C = { platform: '유니챗', text: '', busy: false, draft: null, showEmpty: false, saved: null, err: '' };
  const T = { charId: q.get('char') || chars[0]?.id || '', persona: '', title: '', text: '', uname: '', cname: '', busy: '', msgs: null, how: '', noMarks: false, story: true, greet: false, err: '', all: false };
  const charName = () => chars.find((c) => c.id === T.charId)?.name || '';
  const busyBox = (msg) => `<div class="mv-busy"><img src="/art/st-cat-box.webp" alt=""><span>${esc(msg)}</span></div>`;

  function cardTab() {
    if (C.saved) return `<section class="mk-card mv-done"><img src="/art/st-cat-box.webp" alt=""><h2>${esc(C.saved.name)} 이사 완료!</h2>
      <p class="hint">${C.saved.lorebook ? `로어북 항목 ${C.saved.lorebook.count}개도 「${esc(C.saved.name)}의 로어북」으로 만들어 연결했어요.` : '캐릭터 카드를 만들었어요.'} 프로필 사진은 제작 화면에서 넣어 주세요.</p>
      <div class="mv-row"><a class="btn primary" href="#/make/${esc(C.saved.id)}">제작 화면에서 다듬기</a><a class="btn" href="#/move?tab=chat&char=${esc(C.saved.id)}">이 캐릭터 대화도 옮기기</a><button class="btn" data-mv="again">하나 더 옮기기</button></div></section>`;
    if (C.busy) return busyBox('설정을 칸마다 나누는 중이에요… 글이 길면 몇 분 걸려요. 이 화면을 켜 둔 채로 기다려 주세요.');
    if (!C.draft) return `<section class="mk-card"><h2>어디서 이사 오나요?</h2>
      <div class="mv-chips">${platforms.map((p) => `<button class="chip" data-plat="${esc(p)}" aria-pressed="${C.platform === p}">${esc(p)}</button>`).join('')}</div>
      <label class="mk-field"><span class="lbl">쓰던 설정 글</span><small>캐릭터 설명, 세계관, 로어북, 첫 메시지, 출력 지침… 칸 구분 없이 통째로 붙여 넣어도 돼요. 글은 고치지 않고 칸만 나눠요. 카드 JSON을 넣으면 AI 없이 바로 읽어요.</small>
        <textarea class="field" id="mvText" rows="12" placeholder="여기에 붙여 넣기">${esc(C.text)}</textarea><span class="mk-count" id="mvCount">${C.text.length.toLocaleString()}자</span></label>
      <div class="mv-row"><label class="btn" style="display:inline-flex;align-items:center">파일로 넣기<input type="file" id="mvFile" accept=".txt,.md,.json,text/plain,application/json" class="sr"></label><button class="btn primary" data-mv="split" ${C.text.trim() ? '' : 'disabled'}>칸 나누기</button></div>
      ${C.err ? `<div class="err" role="alert">${esc(C.err)}</div>` : ''}
      <p class="hint">PNG 카드 파일은 캐릭터 화면의 「카드 가져오기」가 더 빨라요. 칸 나누기는 설정의 「이사센터」 보조 모델(비우면 도우미 모델)을 써요.</p></section>`;
    const d = C.draft;
    const fields = MV_FIELDS.filter(([k]) => C.showEmpty || k === 'name' || String(d.card[k] || '').trim());
    return `<section class="mk-card"><div class="mv-head"><h2>이렇게 나눴어요</h2><button class="chip" data-mv="empty" aria-pressed="${C.showEmpty}">빈 칸도 보기</button></div>
      ${d.notes?.length ? `<ul class="mv-notes">${d.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
      ${fields.map(([k, label, rows]) => `<label class="mk-field"><span class="lbl">${label}</span>${rows > 1 ? `<textarea class="field" data-ck="${k}" rows="${Math.min(rows, Math.max(2, Math.ceil(String(d.card[k] || '').length / 60)))}">${esc(d.card[k] || '')}</textarea>` : `<input class="field" data-ck="${k}" value="${esc(d.card[k] || '')}">`}</label>`).join('')}
      ${d.card.alternate_greetings?.length ? `<div class="mk-field"><span class="lbl">다른 첫 메시지 ${d.card.alternate_greetings.length}개</span>${d.card.alternate_greetings.map((g, i) => `<textarea class="field" data-alt="${i}" rows="3">${esc(g)}</textarea>`).join('')}</div>` : ''}
      <label class="mk-field"><span class="lbl">태그</span><input class="field" data-ck="tags" value="${esc((d.card.tags || []).join(', '))}" placeholder="쉼표로 나눠요"></label></section>
      <section class="mk-card"><div class="mv-head"><h2>로어북 ${d.lore.length}개</h2><button class="btn" data-mv="addlore">항목 더하기</button></div>
      ${d.lore.length ? d.lore.map((e, i) => `<div class="mv-lore"><div class="mv-row"><input class="field" data-lt="${i}" value="${esc(e.title)}" placeholder="제목"><label class="mv-const"><input type="checkbox" data-lc="${i}" ${e.constant ? 'checked' : ''}>늘 넣기</label><button class="icon-btn" data-ldel="${i}" aria-label="항목 빼기">${ICON.trash}</button></div>
        <input class="field" data-lk="${i}" value="${esc(e.keys.join(', '))}" placeholder="떠올릴 낱말 (쉼표)"><textarea class="field" data-lx="${i}" rows="3">${esc(e.content)}</textarea></div>`).join('') : '<p class="hint">따로 뺄 세계관 설정이 없었어요.</p>'}</section>
      ${d.leftover?.trim() ? `<section class="mk-card"><h2>어디 넣을지 모르겠는 글</h2><p class="hint">알맞은 칸에 직접 옮겨 주세요. 그냥 두면 버려져요.</p><textarea class="field" rows="4" readonly>${esc(d.leftover)}</textarea></section>` : ''}
      ${C.err ? `<div class="err" role="alert">${esc(C.err)}</div>` : ''}
      <div class="mv-row mv-sticky"><button class="btn" data-mv="back">처음으로</button><button class="btn primary" data-mv="savecard">숨숨집에 들이기</button></div>`;
  }

  function chatTab() {
    if (T.busy) return busyBox(T.busy);
    if (!chars.length) return '<section class="mk-card"><p class="hint">먼저 캐릭터를 데려와 주세요. 「캐릭터 옮기기」나 캐릭터 화면의 「카드 가져오기」로요.</p></section>';
    const top = `<section class="mk-card"><h2>누구와의 이야기인가요?</h2>
      <div class="two"><label class="mk-field"><span class="lbl">캐릭터</span><select class="field" id="mvChar">${chars.map((c) => `<option value="${esc(c.id)}" ${c.id === T.charId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="mk-field"><span class="lbl">내 페르소나</span><select class="field" id="mvPersona"><option value="">기본 페르소나</option>${plist.map((p) => `<option value="${esc(p.id)}" ${p.id === T.persona ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div></section>`;
    if (!T.msgs) return `${top}<section class="mk-card"><h2>대화 기록</h2>
      <label class="mk-field"><span class="lbl">붙여 넣거나 파일로</span><small>실리태번 .jsonl, 숨숨집 대화 json/txt/md, 그리고 "이름: 대사"처럼 말한 사람이 적힌 글을 바로 나눠요. 표시가 없는 글은 AI로 나눌 수 있어요.</small>
        <textarea class="field" id="mvLog" rows="10" placeholder="대화 기록 붙여 넣기">${esc(T.text)}</textarea><span class="mk-count" id="mvLogCount">${T.text.length.toLocaleString()}자</span></label>
      <div class="two"><label class="mk-field"><span class="lbl">기록 속 내 이름</span><input class="field" id="mvUname" value="${esc(T.uname)}" placeholder="예: 희"></label>
        <label class="mk-field"><span class="lbl">기록 속 캐릭터 이름</span><input class="field" id="mvCname" value="${esc(T.cname || charName())}"></label></div>
      <div class="mv-row"><label class="btn" style="display:inline-flex;align-items:center">파일로 넣기<input type="file" id="mvLogFile" accept=".jsonl,.json,.txt,.md,text/plain,application/json" class="sr"></label><button class="btn primary" data-mv="parse" ${T.text.trim() ? '' : 'disabled'}>나누기</button></div>
      ${T.noMarks ? `<div class="mv-warn">말한 사람 표시를 찾지 못했어요. 이름 칸을 기록에 쓰인 그대로 고쳐 보거나, AI로 나눠 주세요. (AI가 글을 한 번 다시 적어서 긴 기록은 비용이 들어요)<div class="mv-row"><button class="btn" data-mv="ai">AI로 나누기</button></div></div>` : ''}
      ${T.err ? `<div class="err" role="alert">${esc(T.err)}</div>` : ''}</section>`;
    const n = T.msgs.length;
    const shown = T.all || n <= 12 ? T.msgs.map((m, i) => [m, i]) : [...T.msgs.slice(0, 5).map((m, i) => [m, i]), null, ...T.msgs.slice(-5).map((m, i) => [m, n - 5 + i])];
    const uCount = T.msgs.filter((m) => m.role === 'user').length;
    return `${top}<section class="mk-card"><div class="mv-head"><h2>메시지 ${n.toLocaleString()}개</h2><span class="muted" style="font-size:12px">나 ${uCount} · ${esc(charName())} ${n - uCount}${T.how === 'ai' ? ' · AI로 나눔' : ''}</span></div>
      <p class="hint">말한 사람이 틀렸으면 이름표를 눌러 바꿔요.</p>
      <div class="mv-msgs">${shown.map((x) => x ? `<div class="mv-msg ${x[0].role === 'user' ? 'u' : 'c'}"><button class="mv-who" data-flip="${x[1]}">${x[0].role === 'user' ? '나' : esc(charName() || '캐릭터')}</button><p>${esc(x[0].content.slice(0, 160))}${x[0].content.length > 160 ? '…' : ''}</p><button class="icon-btn" data-mdel="${x[1]}" aria-label="메시지 빼기">${ICON.trash}</button></div>` : `<button class="btn mv-more" data-mv="all">가운데 ${n - 10}개 더 보기</button>`).join('')}</div></section>
      <section class="mk-card"><h2>어떻게 이어 갈까요?</h2>
      <label class="mk-field"><span class="lbl">방 이름</span><input class="field" id="mvTitle" value="${esc(T.title)}" placeholder="${esc(charName())} · 이사 온 이야기"></label>
      <label class="mv-check"><input type="checkbox" id="mvStory" ${T.story ? 'checked' : ''}><span><b>지금까지 줄거리 만들기</b><small>AI가 기록을 읽고 줄거리·관계·남은 떡밥·마지막 장면을 정리해요. 기억이 켜져 있으면 장기 기억 #1로, 꺼져 있으면 유저노트로 들어가요. 옛 대화를 다시 요약하지 않아서 긴 이야기도 바로 이어 갈 수 있어요.</small></span></label>
      <label class="mv-check"><input type="checkbox" id="mvGreet" ${T.greet ? 'checked' : ''}><span><b>캐릭터 첫 메시지를 맨 앞에 넣기</b><small>기록에 첫 장면이 빠져 있을 때만요.</small></span></label>
      ${T.err ? `<div class="err" role="alert">${esc(T.err)}</div>` : ''}
      <div class="mv-row"><button class="btn" data-mv="reset">다시 넣기</button><button class="btn primary" data-mv="savechat">새 방에서 이어 가기</button></div></section>`;
  }

  const draw = () => {
    $app.innerHTML = shell('chars', `<div class="page mv">
      <div class="page-head"><a class="icon-btn" href="#/" aria-label="뒤로">${ICON.back}</a><h1>숨숨집 이사센터</h1></div>
      <section class="welcome mv-hero"><img class="welcome-px" src="/art/st-cat-box.webp" alt=""><div><b>다른 집에서 쓰던 것도 데려와요</b><span>캐릭터 설정은 카드·로어북으로, 대화는 새 방으로 옮겨서 그대로 이어 가요.</span></div></section>
      <div class="mv-tabs"><button class="chip" data-tab="card" aria-pressed="${tab === 'card'}">🏷️ 캐릭터 옮기기</button><button class="chip" data-tab="chat" aria-pressed="${tab === 'chat'}">💬 대화 옮기기</button></div>
      ${tab === 'card' ? cardTab() : chatTab()}</div>`);
  };
  const readDraft = () => {
    const d = C.draft; if (!d) return;
    $app.querySelectorAll('[data-ck]').forEach((el) => { d.card[el.dataset.ck] = el.dataset.ck === 'tags' ? el.value.split(',').map((x) => x.trim()).filter(Boolean) : el.value; });
    $app.querySelectorAll('[data-alt]').forEach((el) => { d.card.alternate_greetings[+el.dataset.alt] = el.value; });
    d.lore.forEach((e, i) => {
      const g = (a) => $app.querySelector(`[${a}="${i}"]`);
      if (g('data-lt')) { e.title = g('data-lt').value; e.keys = g('data-lk').value.split(',').map((x) => x.trim()).filter(Boolean); e.content = g('data-lx').value; e.constant = g('data-lc').checked; }
    });
  };
  const readChat = () => {
    const g = (id) => document.getElementById(id);
    if (g('mvChar')) T.charId = g('mvChar').value;
    if (g('mvPersona')) T.persona = g('mvPersona').value;
    if (g('mvLog')) T.text = g('mvLog').value;
    if (g('mvUname')) T.uname = g('mvUname').value;
    if (g('mvCname')) T.cname = g('mvCname').value;
    if (g('mvTitle')) T.title = g('mvTitle').value;
    if (g('mvStory')) T.story = g('mvStory').checked;
    if (g('mvGreet')) T.greet = g('mvGreet').checked;
  };
  const parse = async (ai) => {
    readChat(); T.err = ''; T.noMarks = false;
    T.busy = ai ? 'AI가 누가 한 말인지 나누는 중이에요… 긴 기록은 몇 분 걸려요.' : '나누는 중…'; draw();
    try {
      const r = await mvRun('/api/migrate/chat/parse', { text: T.text, user_name: T.uname, char_name: T.cname || charName(), ai: !!ai });
      if (r.messages) { T.msgs = r.messages; T.how = r.how; T.all = false; } else T.noMarks = true;
    } catch (e) { T.err = e.message; }
    T.busy = ''; draw();
  };

  $app.oninput = (e) => {
    if (e.target.id === 'mvText') { C.text = e.target.value; const c = document.getElementById('mvCount'); if (c) c.textContent = `${C.text.length.toLocaleString()}자`; const b = $app.querySelector('[data-mv="split"]'); if (b) b.disabled = !C.text.trim(); }
    if (e.target.id === 'mvLog') { T.text = e.target.value; const c = document.getElementById('mvLogCount'); if (c) c.textContent = `${T.text.length.toLocaleString()}자`; const b = $app.querySelector('[data-mv="parse"]'); if (b) b.disabled = !T.text.trim(); }
  };
  $app.onchange = async (e) => {
    const f = e.target.files?.[0];
    if (e.target.id === 'mvFile' && f) { C.text = await f.text(); draw(); }
    if (e.target.id === 'mvLogFile' && f) { T.text = await f.text(); if (!T.title) T.title = f.name.replace(/\.[^.]+$/, '').slice(0, 60); draw(); }
    if (e.target.id === 'mvChar') { readChat(); T.cname = charName(); draw(); }
  };
  $app.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.tab) { if (tab === 'card') readDraft(); else readChat(); tab = d.tab; draw(); return; }
    if (d.plat) { C.platform = d.plat; draw(); return; }
    if (d.ldel != null) { readDraft(); C.draft.lore.splice(+d.ldel, 1); draw(); return; }
    if (d.flip != null) { readChat(); const m = T.msgs[+d.flip]; m.role = m.role === 'user' ? 'assistant' : 'user'; draw(); return; }
    if (d.mdel != null) { readChat(); T.msgs.splice(+d.mdel, 1); draw(); return; }
    const a = d.mv;
    if (a === 'split') {
      C.busy = true; C.err = ''; draw();
      try { C.draft = await mvRun('/api/migrate/card', { text: C.text, platform: C.platform }); } catch (err) { C.err = err.message; }
      C.busy = false; draw();
    } else if (a === 'empty') { readDraft(); C.showEmpty = !C.showEmpty; draw(); }
    else if (a === 'addlore') { readDraft(); C.draft.lore.push({ title: '', keys: [], content: '', constant: false }); draw(); }
    else if (a === 'back') { C.draft = null; C.err = ''; draw(); }
    else if (a === 'again') { C.draft = null; C.saved = null; C.text = ''; draw(); }
    else if (a === 'savecard') {
      readDraft(); C.err = '';
      if (!C.draft.card.name.trim()) { C.err = '이름을 넣어 주세요.'; draw(); return; }
      b.disabled = true;
      try { C.saved = await api('/api/migrate/card/save', { method: 'POST', body: C.draft }); chars.unshift({ id: C.saved.id, name: C.saved.name }); C.draft = null; C.text = ''; } catch (err) { C.err = err.message; }
      draw();
    } else if (a === 'parse') parse(false);
    else if (a === 'ai') parse(true);
    else if (a === 'all') { readChat(); T.all = true; draw(); }
    else if (a === 'reset') { readChat(); T.msgs = null; T.err = ''; draw(); }
    else if (a === 'savechat') {
      readChat(); T.err = '';
      T.busy = T.story && T.msgs.length >= 4 ? '새 방을 만들고 지금까지 줄거리를 정리하는 중이에요… 긴 이야기는 몇 분 걸려요.' : '새 방을 만드는 중…'; draw();
      try {
        const r = await mvRun('/api/migrate/chat/save', { character_id: T.charId, persona_id: T.persona || null, title: T.title, messages: T.msgs, story: T.story, keep_greeting: T.greet });
        toast(`메시지 ${r.count}개를 옮겼어요.${r.storyIn === 'memory' ? ' 줄거리는 장기 기억 #1에 넣었어요.' : r.storyIn === 'note' ? ' 줄거리는 유저노트에 넣었어요.' : ''}`);
        location.hash = `#/chat/${r.id}`; return;
      } catch (err) { T.err = err.message; T.busy = ''; draw(); }
    }
  };
  draw();
}

async function route() {
  try { pageCleanup?.(); } catch { /* 무시 */ }
  pageCleanup = null;
  $app.onclick = null; $app.onchange = null; $app.onsubmit = null; $app.oninput = null; $app.onkeydown = null;
  const h = location.hash.replace(/^#/, '') || '/';
  if (!h.startsWith('/chat/')) applyView(loadView(null));
  try {
    await api('/api/me');
    if (h.startsWith('/chat/')) { const [cid, qs] = h.slice(6).split('?'); await viewChat(decodeURIComponent(cid), new URLSearchParams(qs || '').get('m')); }
    else if (h.startsWith('/make/')) await viewMaker(decodeURIComponent(h.slice(6)));
    else if (h.startsWith('/char/')) await viewChar(decodeURIComponent(h.slice(6)));
    else if (h === '/chats') await viewChats();
    else if (h === '/memory') location.replace('#/chats'); // 기억은 이제 대화방마다 들어가요
    else if (h.startsWith('/memory/')) await viewMemory(decodeURIComponent(h.slice(8)));
    else if (h.startsWith('/pet/')) await viewPet(decodeURIComponent(h.slice(5)));
    else if (h === '/components') await viewComponents(null);
    else if (/^\/components\/[^/]+\/[^/]+$/.test(h)) { const [, , cid, comp] = h.split('/'); await viewComponentEdit(decodeURIComponent(cid), decodeURIComponent(comp)); }
    else if (h.startsWith('/components/')) await viewComponents(decodeURIComponent(h.slice(12)));
    else if (h === '/bearpocket' || h === '/keep') await viewBearPocket();
    else if (h.startsWith('/aqua/')) await viewAqua(decodeURIComponent(h.slice(6)));
    else if (h.startsWith('/qna/')) await viewQna(decodeURIComponent(h.slice(5)));
    else if (h.startsWith('/mail/')) await viewMail(decodeURIComponent(h.slice(6)));
    else if (h.startsWith('/salon/')) await viewSalonPage(decodeURIComponent(h.slice(7)));
    else if (h.startsWith('/check/')) { const [cid, qs] = h.slice(7).split('?'); await viewCheck(decodeURIComponent(cid), qs); }
    else if (h.startsWith('/world/')) await viewWorld(decodeURIComponent(h.slice(7)));
    else if (h === '/move' || h.startsWith('/move?')) await viewMigrate(h.split('?')[1] || '');
    else if (h === '/lore') await viewLoreList();
    else if (h.startsWith('/lore/')) await viewLoreBook(decodeURIComponent(h.slice(6)));
    else if (h.split('?')[0] === '/settings') await viewSettings();
    else if (h.split('?')[0] === '/receipts') await viewReceipts(new URLSearchParams(h.split('?')[1] || '').get('chat') || '');
    else if (h.startsWith('/community/')) await viewCommunity(decodeURIComponent(h.slice(11)));
    else if (h.startsWith('/place/')) await viewPlace(decodeURIComponent(h.slice(7)));
    else if (h.startsWith('/phone/')) await viewPhone(decodeURIComponent(h.slice(7)));
    else if (h === '/tower' || h.startsWith('/tower/')) await viewTower(h.slice(7).replace(/^\//, ''));
    else await viewList();
  } catch (e) {
    if (e.message !== '로그인이 필요해요.') { $app.innerHTML = shell('', `<div class="page"><div class="err" role="alert">${esc(e.message)}</div><a href="#/">처음으로</a></div>`); }
  }
  helperDraw();
  if (!$app.querySelector('.login')) checkUpdateOnce();
}
window.addEventListener('hashchange', route);
route();
