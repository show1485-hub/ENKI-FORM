// SUMSUM HOUSE(숨숨집) 화면. 빌드 과정 없이 브라우저에서 그대로 돈다.
import { renderInto, renderStory } from './story.js';
import { createRunner, previewInto } from './jsx/runner.js';
import { VIEW_DEFAULT, PRESETS, loadView, saveView, applyView } from './view.js';
import { ART, hashPick, randPick } from './art.js';

const $app = document.getElementById('app');
let pageCleanup = null; // 화면을 떠날 때 정리할 것 (JSX 러너 등)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICON = {
  back: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  next: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 18l6-6-6-6"/></svg>',
  prev: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>',
  redo: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
  edit: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  copy: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  trash: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  send: '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  stop: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>',
  close: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  plus: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  grid: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7.6 7.2L7 3.2l3.4 2.4M16.4 7.2L17 3.2l-3.4 2.4"/><path d="M4.5 20v-7.5a7.5 7.5 0 0 1 15 0V20Z"/><path d="M10 20v-3a2 2 0 0 1 4 0v3"/></svg>',
  book: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M9 9h6M9 13h6"/></svg>',
  star: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><g transform="rotate(-35 12 12)"><path d="M8 9.6h8a2.3 2.3 0 1 1 2.6 2.4 2.3 2.3 0 1 1-2.6 2.4H8A2.3 2.3 0 1 1 5.4 12 2.3 2.3 0 1 1 8 9.6z"/></g></svg>',
  paw: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12.5c-2.8 0-5 2.6-5 4.6 0 1.6 1.2 2.4 2.6 2.4 1 0 1.6-.5 2.4-.5s1.4.5 2.4.5c1.4 0 2.6-.8 2.6-2.4 0-2-2.2-4.6-5-4.6z"/><circle cx="5.5" cy="10" r="1.8"/><circle cx="9.3" cy="6" r="1.8"/><circle cx="14.7" cy="6" r="1.8"/><circle cx="18.5" cy="10" r="1.8"/></svg>',
  globe: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/></svg>',
  code: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7.5"/><path d="M5 8.5c4-1 8 .5 11.5 4M4.2 12.5c4.5-1.5 9 .5 11 5M9 3.8c-1 4 .5 9.5 5.5 14"/><path d="M17 16.5c1.5 1.5 3 2 4 1.5"/></svg>',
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
const initial = (c) => (c.has_avatar ? '' : `<img class="thumb-px" src="${hashPick(ART.stickers, c.id || c.name)}" alt="">`);

// ---------- 공통 틀 ----------
function shell(active, inner) {
  const link = (href, key, icon, label) => `<a href="${href}" ${active === key ? 'aria-current="page"' : ''}>${icon}${label}</a>`;
  return `<div class="shell">
    <aside class="side"><a class="brand" href="#/"><img src="/icon-192.png" alt="" width="36" height="36"><span>SUMSUM HOUSE<small>숨숨집</small></span></a><nav aria-label="메인 메뉴">
      ${link('#/', 'chars', ICON.grid, '캐릭터')}${link('#/chats', 'chats', ICON.book, '대화')}${link('#/memory', 'memory', ICON.star, '기억')}${link('#/lore', 'lore', ICON.globe, '로어북')}${link('#/components', 'components', ICON.code, '컴포넌트')}${link('#/receipts', 'receipts', ICON.receipt, '영수증')}${link('#/settings', 'settings', ICON.gear, '설정')}
    </nav><img class="side-peek" src="${hashPick(ART.scenes, active)}" alt=""></aside>
    <div class="content">${inner}</div>
    <nav class="tabbar" aria-label="메인 메뉴">
      ${link('#/', 'chars', ICON.grid, '캐릭터')}${link('#/chats', 'chats', ICON.book, '대화')}${link('#/memory', 'memory', ICON.star, '기억')}${link('#/lore', 'lore', ICON.globe, '로어북')}${link('#/components', 'components', ICON.code, '컴포넌트')}${link('#/settings', 'settings', ICON.gear, '설정')}
    </nav></div>`;
}


// ---------- 모델·영수증 도우미 ----------
const shortModel = (id) => String(id || '').split('/').pop() || '모델';
function modelLabel(id, settings) {
  const m = (settings?.models || []).find((x) => x.id === id);
  return (m && m.label) || shortModel(id);
}
const n0 = (v) => Number(v || 0).toLocaleString();
function money(usd, settings) {
  if (usd == null) return '—';
  const krw = usd * (Number(settings?.krw_rate) || 1400);
  return `$${usd < 0.01 ? usd.toFixed(5) : usd.toFixed(4)} <small>≈ ₩${krw < 10 ? krw.toFixed(1) : Math.round(krw).toLocaleString()}</small>`;
}
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const when = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

function receiptPaper(r, settings) {
  const ratio = pct(r.cached_tokens, r.prompt_tokens);
  const fresh = Math.max(0, r.prompt_tokens - r.cached_tokens);
  return `<div class="paper">
    <div class="paper-head"><img class="paper-px" src="${hashPick(ART.pets, r.id)}" alt=""><b>SUMSUM HOUSE</b><span>숨숨집 영수증 · ${esc(r.kind_label || '대화')}</span></div>
    <div class="paper-meta"><span>${esc(when(r.created_at))}</span><span>${r.ms ? `${(r.ms / 1000).toFixed(1)}초` : ''}</span></div>
    ${r.character_name ? `<div class="paper-meta"><span>${esc(r.character_name)}</span><span>${esc(r.chat_title || '')}</span></div>` : ''}
    <hr>
    <div class="paper-row"><span>모델</span><b>${esc(modelLabel(r.model, settings))}</b></div>
    <div class="paper-sub">${esc(r.model || '')}${r.provider ? ` · ${esc(r.provider)}` : ''}</div>
    <hr>
    <div class="paper-row"><span>입력 (새로 읽음)</span><span>${n0(fresh)}</span></div>
    <div class="paper-row"><span>입력 (캐시)</span><span>${n0(r.cached_tokens)}</span></div>
    <div class="paper-row"><span>출력</span><span>${n0(r.completion_tokens)}</span></div>
    <div class="paper-bar" aria-label="캐시 적중 ${ratio}%"><i style="width:${ratio}%"></i></div>
    <div class="paper-row"><span>캐시 적중</span><b>${ratio}%</b></div>
    <hr>
    <div class="paper-row total"><span>합계</span><b>${money(r.cost, settings)}</b></div>
    ${r.notes?.length ? `<hr><div class="paper-notes"><b>🐾 캐시 메모</b>${r.notes.map((t) => `<p>${esc(t)}</p>`).join('')}</div>` : ''}
    <div class="paper-foot"><img class="paper-foot-px" src="${hashPick(ART.pairs, r.id + 'f')}" alt="">이용해 주셔서 고마워요</div>
  </div>`;
}
function openReceipt(r, settings) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg center';
  bg.innerHTML = `<div class="receipt-sheet" role="dialog" aria-modal="true" aria-label="영수증">
    <button class="icon-btn close" aria-label="닫기">${ICON.close}</button>${r ? receiptPaper(r, settings) : '<div class="paper"><p class="muted" style="text-align:center">이 답변은 영수증이 없어요.<br>영수증 기능을 넣기 전에 만든 답변이거나, 사용량을 받지 못했어요.</p></div>'}</div>`;
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('.close')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(bg);
  bg.querySelector('.close').focus();
}

// 대화 화면의 모델 고르기
function openModelPicker({ settings, current, onPick }) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  const list = settings.models?.length ? settings.models : [{ id: settings.model, label: '' }];
  bg.innerHTML = `<div class="model-sheet" role="dialog" aria-modal="true" aria-label="이 대화의 모델">
    <img src="/art/st-heads.webp" alt="" style="width:120px;align-self:center">
    <div class="vhead"><b>이 대화의 모델</b><button class="icon-btn close" aria-label="닫기">${ICON.close}</button></div>
    <button class="model-opt" data-pick="" aria-pressed="${!current}"><b>기본 모델 따르기</b><span>${esc(modelLabel(settings.model, settings))}</span></button>
    ${list.map((m) => `<button class="model-opt" data-pick="${esc(m.id)}" aria-pressed="${current === m.id}"><b>${esc(m.label || shortModel(m.id))}</b><span>${esc(m.id)}</span></button>`).join('')}
    <p class="note">모델을 바꾸면 캐시가 처음부터 다시 쌓여요. 모델 목록은 「설정 → 연결」에서 추가해요.</p>
  </div>`;
  const close = () => bg.remove();
  bg.addEventListener('click', (e) => {
    if (e.target === bg || e.target.closest('.close')) return close();
    const b = e.target.closest('[data-pick]'); if (b) { close(); onPick(b.dataset.pick); }
  });
  document.body.appendChild(bg);
}

// ---------- 화면 장식 (빈 화면 수채화, 제목 옆 스티커) ----------
const HEAD_ART = { chats: ART.houses, memory: ART.sleepy, lore: ART.dogs, components: ART.houses, settings: ART.cats, receipts: ART.dogs };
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
new MutationObserver(() => decorate()).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });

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
        <label class="btn" style="display:inline-flex;align-items:center;gap:6px">카드 가져오기<input id="importFile" type="file" accept=".png,.json,image/png,application/json" multiple class="sr"></label>
        <a class="btn primary" href="#/make/new" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none">${ICON.plus}캐릭터 만들기</a>
      </div>
      <section class="welcome" style="--wc:url('${randPick(ART.wide)}')"><img class="welcome-px" src="${randPick([...ART.pairs, '/art/st-cat-box.webp'])}" alt=""><div><b>오늘은 누구랑 숨어 볼까요?</b><span>${chars.length ? `숨숨집에 ${chars.length}명이 기다리고 있어요` : '첫 식구를 데려와 주세요'}</span></div></section>
      ${recent ? `<section style="display:flex;flex-direction:column;gap:10px"><div class="muted" style="font-size:12px;letter-spacing:.06em">이어 읽기</div>
        <a class="continue" href="#/chat/${esc(recent.last_chat_id)}"><div class="thumb" ${avatarStyle(recent)}>${initial(recent)}</div>
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px"><div class="who">${esc(recent.name)}</div><div class="ch" id="recentTitle"></div><div class="line" id="recentLine"></div></div></a></section>` : ''}
      <div style="display:flex;gap:6px">
        <button class="chip" data-f="all" aria-pressed="${filter === 'all'}">전체</button>
        <button class="chip" data-f="recent" aria-pressed="${filter === 'recent'}">최근 대화</button>
      </div>
      ${shown.length ? `<div class="grid">${shown.map((c) => `<a class="card" href="#/char/${esc(c.id)}">
          <div class="thumb" ${avatarStyle(c)}>${initial(c)}</div><div class="name">${esc(c.name)}</div>
          ${c.tagline ? `<div class="tags" style="color:var(--ui)">${esc(c.tagline)}</div>` : ''}
          <div class="tags">${c.tags.length ? esc(c.tags.slice(0, 4).map((t) => '#' + t).join(' ')) : c.tagline ? '' : esc(c.intro)}</div></a>`).join('')}</div>`
        : `<div class="empty">아직 캐릭터가 없어요.<br>「캐릭터 만들기」로 새로 만들거나, 실리태번·루미버스에서 쓰던 PNG·JSON 카드를 「카드 가져오기」로 넣어 주세요.</div>`}
    </div>`);
    $app.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { filter = b.dataset.f; draw(); }));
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
const EMPTY_CARD = { name: '', tagline: '', tags: [], creator_notes: '', description: '', personality: '', scenario: '', user_role: '', first_mes: '', alternate_greetings: [], mes_example: '', system_prompt: '', post_history_instructions: '', creator: '' };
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
      stopPreview = await previewInto(el, { lang: v.tag || 'preview', code: v.code, sample: v.sample });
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
  $app.innerHTML = shell('chats', `<div class="page"><div class="page-head"><h1>대화</h1></div>
    ${chats.length ? chats.map((ch) => `<a href="#/chat/${esc(ch.id)}" style="display:flex;flex-direction:column;gap:2px;padding:12px 14px;border-radius:12px;background:var(--field);text-decoration:none">
      <b style="font-size:14px">${esc(ch.character_name)}</b><span class="muted" style="font-size:12px">${esc(ch.title)} · ${new Date(ch.updated_at).toLocaleString('ko-KR')}</span></a>`).join('')
      : '<div class="empty">아직 대화가 없어요.</div>'}</div>`);
}

// ---------- 설정 ----------
async function viewSettings() {
  const [s, me] = await Promise.all([api('/api/settings'), api('/api/me')]);
  $app.innerHTML = shell('settings', `<div class="page"><div class="page-head"><h1>설정</h1></div>
    <form class="form" id="setForm">
      ${me.hasKey ? '' : '<div class="note" style="color:#B3261E">서버에 OPENROUTER_API_KEY가 없어요. .env 파일에 넣고 다시 켜 주세요.</div>'}
      <section class="models-box"><div class="mem-h2">연결 · 모델</div>
        <p class="muted" style="margin:0;font-size:13px;line-height:1.6">자주 쓰는 오픈라우터 모델을 여러 개 등록해 두고, 대화 화면 위쪽에서 대화마다 바로 바꿀 수 있어요. ◉ 표시가 기본 모델이에요.</p>
        <div id="modelList"></div>
        <div class="model-add"><label style="flex:1"><span class="sr">추가할 모델 이름</span><input class="field" id="modelNew" list="modelCatalog" placeholder="모델 검색 · 예: anthropic/claude-sonnet" autocomplete="off"></label>
          <button class="btn" type="button" id="modelAdd">추가</button></div>
        <datalist id="modelCatalog"></datalist>
        <label>원화 환율 <small>영수증에 ₩로 어림해 보여 줄 때 써요</small><input class="field" name="krw_rate" type="number" min="100" step="10" value="${esc(s.krw_rate)}" style="max-width:160px"></label>
        <a class="btn" href="#/receipts" style="align-self:flex-start;display:inline-flex;align-items:center;gap:6px;text-decoration:none">${ICON.receipt}영수증 보기</a>
      </section>
      <div class="two">
        <label>온도<input class="field" name="temperature" type="number" step="0.05" min="0" max="2" value="${esc(s.temperature)}"></label>
        <label>답변 최대 토큰<input class="field" name="max_tokens" type="number" min="64" max="16000" value="${esc(s.max_tokens)}"></label>
      </div>
      <div class="two">
        <label>기록 글자 한도 <small>넘으면 오래된 기록을 묶음으로 잘라요</small><input class="field" name="context_chars" type="number" min="4000" step="1000" value="${esc(s.context_chars)}"></label>
        <label>한 번에 자를 메시지 수 <small>클수록 캐시가 오래 유지돼요</small><input class="field" name="trim_chunk" type="number" min="1" max="200" value="${esc(s.trim_chunk)}"></label>
      </div>
      <label>내 이름 <small>{{user}} 자리에 들어가요</small><input class="field" name="user_name" value="${esc(s.user_name)}"></label>
      <label>내 페르소나<textarea class="field" name="user_persona" rows="4">${esc(s.user_persona)}</textarea></label>
      <label>기본 시스템 프롬프트 <small>카드에 시스템 프롬프트가 없을 때 써요. 시간·랜덤 값처럼 매번 바뀌는 글자는 넣지 마세요. 캐시가 깨져요.</small><textarea class="field" name="system_prompt" rows="6">${esc(s.system_prompt)}</textarea></label>
      <div style="display:flex;gap:8px"><button class="btn primary" type="submit">저장</button><button class="btn" type="button" id="logout">로그아웃</button></div>
    </form></div>`);
  let models = (s.models?.length ? s.models : [{ id: s.model, label: '' }]).map((m) => ({ ...m }));
  if (!models.some((m) => m.id === s.model)) models.unshift({ id: s.model, label: '' });
  let active = s.model;
  let catalog = [];
  const priceOf = (id) => { const c = catalog.find((x) => x.id === id); return c ? `입력 $${(c.prompt * 1e6).toFixed(2)} · 출력 $${(c.completion * 1e6).toFixed(2)} / 백만 토큰` : ''; };
  const drawModels = () => {
    document.getElementById('modelList').innerHTML = models.map((m, i) => `<div class="model-row">
      <button type="button" class="radio" data-active="${i}" aria-pressed="${m.id === active}" aria-label="${esc(m.id)}을 기본 모델로"></button>
      <div class="model-fields"><label><span class="sr">${esc(m.id)} 별명</span><input class="field" data-mlabel="${i}" value="${esc(m.label || '')}" placeholder="별명 (예: 제미니 빠른 거)"></label>
        <span class="model-id">${esc(m.id)}</span>${priceOf(m.id) ? `<span class="model-price">${esc(priceOf(m.id))}</span>` : ''}</div>
      <button type="button" class="icon-btn" data-mdel="${i}" aria-label="${esc(m.id)} 빼기" ${models.length < 2 ? 'disabled' : ''}>${ICON.trash}</button></div>`).join('');
  };
  drawModels();
  api('/api/models/catalog').then((list) => {
    catalog = list || [];
    document.getElementById('modelCatalog').innerHTML = catalog.slice(0, 2000).map((c) => `<option value="${esc(c.id)}">${esc(c.name || '')}</option>`).join('');
    drawModels();
  }).catch(() => {});
  const addModel = () => {
    const inp = document.getElementById('modelNew'); const id = inp.value.trim();
    if (!id) return;
    if (!/^[\w.-]+\/[\w.:@-]+$/.test(id)) { toast('「회사/모델」 모양으로 적어 주세요. 예: google/gemini-2.5-flash'); return; }
    if (models.some((m) => m.id === id)) { toast('이미 있는 모델이에요.'); return; }
    models.push({ id, label: '' }); inp.value = ''; drawModels();
  };
  document.getElementById('modelAdd').onclick = addModel;
  document.getElementById('modelNew').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addModel(); } };
  document.getElementById('modelList').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.active) { active = models[Number(b.dataset.active)].id; drawModels(); }
    if (b.dataset.mdel) { const [gone] = models.splice(Number(b.dataset.mdel), 1); if (gone.id === active) active = models[0].id; drawModels(); }
  };
  document.getElementById('modelList').oninput = (e) => { if (e.target.dataset.mlabel) models[Number(e.target.dataset.mlabel)].label = e.target.value.slice(0, 40); };
  const f = document.getElementById('setForm');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    for (const k of ['temperature', 'max_tokens', 'context_chars', 'trim_chunk', 'krw_rate']) d[k] = Number(d[k]);
    d.models = models; d.model = active;
    await api('/api/settings', { method: 'PUT', body: d }); toast('저장했어요.');
  };
  document.getElementById('logout').onclick = async () => { await api('/api/logout', { method: 'POST' }); showLogin(); };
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
async function viewReceipts() {
  const settings = await api('/api/settings');
  let range = 'month';
  async function draw() {
    const d = await api(`/api/receipts?range=${range}&limit=200`);
    const t = d.total;
    const fresh = Math.max(0, t.prompt_tokens - t.cached_tokens);
    $app.innerHTML = shell('receipts', `<div class="page">
      <div class="page-head"><h1>영수증</h1></div>
      <div style="display:flex;gap:6px">${[['today', '오늘'], ['month', '이번 달'], ['all', '전체']].map(([k, l]) => `<button class="chip" data-range="${k}" aria-pressed="${range === k}">${l}</button>`).join('')}</div>
      <div class="rc-layout">
        <section class="paper total-paper" aria-label="합계">
          <div class="paper-head"><img class="paper-px" src="${hashPick(ART.houses, range)}" alt=""><b>SUMSUM HOUSE</b><span>${range === 'today' ? '오늘' : range === 'month' ? '이번 달' : '지금까지'} 합계</span></div>
          <hr>
          <div class="paper-row"><span>요청</span><span>${n0(t.calls)}번</span></div>
          <div class="paper-row"><span>입력 (새로 읽음)</span><span>${n0(fresh)}</span></div>
          <div class="paper-row"><span>입력 (캐시)</span><span>${n0(t.cached_tokens)}</span></div>
          <div class="paper-row"><span>출력</span><span>${n0(t.completion_tokens)}</span></div>
          <div class="paper-bar"><i style="width:${pct(t.cached_tokens, t.prompt_tokens)}%"></i></div>
          <div class="paper-row"><span>캐시 적중</span><b>${pct(t.cached_tokens, t.prompt_tokens)}%</b></div>
          <hr>
          <div class="paper-row total"><span>합계</span><b>${money(t.cost ?? (t.calls ? 0 : null), settings)}</b></div>
          ${d.byModel.length ? `<hr><div class="paper-sub" style="margin-bottom:6px">모델별</div>${d.byModel.map((m) => `<div class="paper-row"><span>${esc(modelLabel(m.model, settings))} <small>${n0(m.calls)}번 · 캐시 ${pct(m.cached_tokens, m.prompt_tokens)}%</small></span><span>${money(m.cost, settings)}</span></div>`).join('')}` : ''}
          <div class="paper-foot"><img class="paper-foot-px" src="/art/st-pair-eat.webp" alt="">비용은 오픈라우터가 알려 준 값이에요</div>
        </section>
        <section class="rc-list" aria-label="영수증 목록">
          ${d.items.length ? d.items.map((r, i) => `<button class="rc-item" data-i="${i}">
              <span class="rc-top"><b>${esc(r.character_name || r.kind_label)}</b><span>${esc(when(r.created_at))}</span></span>
              <span class="rc-mid"><span class="rc-kind">${esc(r.kind_label)}</span>${esc(modelLabel(r.model, settings))}</span>
              <span class="rc-bot"><span>입력 ${n0(r.prompt_tokens)} · 출력 ${n0(r.completion_tokens)}</span><span class="rc-cache ${r.cache_ratio >= 0.5 ? 'good' : ''}">캐시 ${pct(r.cached_tokens, r.prompt_tokens)}%</span><b>${money(r.cost, settings)}</b></span>
              ${r.notes?.length ? `<span class="rc-note">🐾 ${esc(r.notes[0])}</span>` : ''}
            </button>`).join('') : '<div class="empty">아직 영수증이 없어요.<br>대화를 하면 답변마다 영수증이 쌓여요.</div>'}
        </section>
      </div></div>`);
    $app.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.range) { range = b.dataset.range; draw(); }
      if (b.dataset.i) openReceipt(d.items[Number(b.dataset.i)], settings);
    };
  }
  await draw();
}

// ---------- 채팅 ----------
async function viewChat(chatId) {
  const [data, settings] = await Promise.all([api(`/api/chats/${chatId}`), api('/api/settings')]);
  const { chat, character } = data;
  let messages = data.messages;
  const runner = createRunner({ chatId, character, chatTitle: chat.title, userName: settings.user_name, getMessages: () => messages });
  pageCleanup = () => runner.destroy();
  const paintBody = (el, text) => renderInto(el, text, { isBlock: runner.isBlock, onBlock: runner.onBlock });
  let view = loadView(chatId);
  applyView(view);
  let viewerOpen = false;
  let vtab = 'theme';
  let busy = null; // AbortController
  let editing = null;

  $app.innerHTML = `<div class="chat">
    <div class="chat-main">
      <header class="chat-head" id="chatHead">
        <a class="icon-btn" href="#/char/${esc(character.id)}" aria-label="뒤로">${ICON.back}</a>
        <div class="title"><b>${esc(character.name)}</b><span>${esc(chat.title)}</span></div>
        <button class="model-chip" id="modelBtn" type="button" aria-label="이 대화의 모델 바꾸기"></button>
        <span class="cache" id="cache" title="최근 답변들의 입력 토큰 중 캐시로 읽은 비율"></span>
        <a class="icon-btn" href="#/community/${esc(chatId)}" aria-label="익명 커뮤니티">${ICON.talk}</a>
        <a class="icon-btn" href="#/pet/${esc(chatId)}" aria-label="우리의 작은 가족 (펫)">${ICON.paw}</a>
        <a class="icon-btn" href="#/memory/${esc(chatId)}" aria-label="기억">${ICON.star}</a>
        <button class="icon-btn aa" id="aa" aria-label="보기 설정">Aa</button>
      </header>
      <div class="story" id="story"><div class="story-inner" id="storyInner"></div></div>
      <div class="composer"><div class="composer-inner">
        <label style="flex:1;display:flex"><span class="sr">이어 쓸 내용</span><textarea id="input" rows="2" placeholder="이야기를 이어 쓰세요…"></textarea></label>
        <button class="icon-btn send" id="send" aria-label="보내기">${ICON.send}</button>
      </div></div>
    </div>
    <aside class="viewer" id="viewer" hidden aria-label="보기 설정"></aside>
  </div>`;

  const $story = document.getElementById('story');
  const $inner = document.getElementById('storyInner');
  const $input = document.getElementById('input');
  const $send = document.getElementById('send');
  const $modelBtn = document.getElementById('modelBtn');
  const drawModelChip = () => { $modelBtn.textContent = modelLabel(chat.model || settings.model, settings); $modelBtn.classList.toggle('own', !!chat.model); };
  drawModelChip();
  $modelBtn.onclick = () => openModelPicker({ settings, current: chat.model || '', onPick: async (id) => {
    if ((id || null) === (chat.model || null)) return;
    await api(`/api/chats/${chatId}`, { method: 'PATCH', body: { model: id } });
    chat.model = id || null; drawModelChip();
    toast(`이제 ${modelLabel(chat.model || settings.model, settings)}로 답해요. 캐시는 처음부터 다시 쌓여요.`);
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

  const atBottom = () => $story.scrollHeight - $story.scrollTop - $story.clientHeight < 80;
  let programmatic = false;
  const toBottom = () => { programmatic = true; $story.scrollTop = $story.scrollHeight; requestAnimationFrame(() => { programmatic = false; }); };

  function drawMessages() {
    const lastAsst = [...messages].reverse().find((m) => m.role === 'assistant');
    $inner.innerHTML = `<div class="chapter"><img src="${hashPick(ART.items, chat.id)}" alt="">${esc(chat.title)}</div>` + messages.map((m) => {
      const cls = m.role === 'user' ? 'u' : 'c';
      if (editing === m.id) {
        return `<div class="turn ${cls}"><textarea class="field edit-box" id="editBox">${esc(m.content)}</textarea>
          <div style="display:flex;gap:8px;margin-top:8px"><button class="btn primary" data-act="saveEdit" data-id="${m.id}">저장</button><button class="btn" data-act="cancelEdit">취소</button></div></div>`;
      }
      const isLast = lastAsst && m.id === lastAsst.id;
      const tools = `<div class="tools">
          ${isLast && m.swipe_count > 1 ? `<button class="icon-btn" data-act="swipe" data-d="-1" data-id="${m.id}" aria-label="이전 답변">${ICON.prev}</button><span>${m.swipe_idx + 1} / ${m.swipe_count}</span><button class="icon-btn" data-act="swipe" data-d="1" data-id="${m.id}" aria-label="다음 답변">${ICON.next}</button>` : ''}
          ${isLast && messages.length > 1 ? `<button class="icon-btn" data-act="regen" aria-label="다시 쓰기">${ICON.redo}</button>` : ''}
          <button class="icon-btn" data-act="edit" data-id="${m.id}" aria-label="수정">${ICON.edit}</button>
          <button class="icon-btn" data-act="copy" data-id="${m.id}" aria-label="복사">${ICON.copy}</button>
          ${m.role === 'assistant' ? `<button class="icon-btn" data-act="receipt" data-id="${m.id}" aria-label="영수증">${ICON.receipt}</button>${m.receipt ? `<span class="rc-mini">캐시 ${pct(m.receipt.cached_tokens, m.receipt.prompt_tokens)}%${m.receipt.cost != null ? ` · ₩${Math.max(0.1, m.receipt.cost * (Number(settings.krw_rate) || 1400)).toFixed(m.receipt.cost * (Number(settings.krw_rate) || 1400) < 10 ? 1 : 0)}` : ''}</span>` : ''}` : ''}
          <button class="icon-btn" data-act="rewind" data-id="${m.id}" aria-label="여기서부터 지우기">${ICON.trash}</button>
        </div>`;
      return `<div class="turn ${cls}${isLast ? ' last' : ''}" id="m-${m.id}"><div class="turn-body"></div>${tools}</div>`;
    }).join('');
    for (const m of messages) {
      const body = document.querySelector(`#m-${CSS.escape(m.id)} .turn-body`);
      if (body) paintBody(body, m.content);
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

  async function run(path, body) {
    const ctrl = new AbortController();
    setBusy(ctrl);
    let target = null; let text = '';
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
            if (target) { turnEl.classList.add('streaming'); paintBody(target, ''); }
            if (view.autoScroll) toBottom();
          } else if (ev === 'delta') {
            text += d.t;
            const follow = view.autoScroll && atBottom();
            if (target) paintBody(target, text);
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
      if (!ctrl.signal.aborted) { errBox.className = 'err'; errBox.textContent = e.message; }
    }
    setBusy(null);
    const fresh = await api(`/api/chats/${chatId}`);
    messages = fresh.messages; drawMessages();
    if (errBox.textContent) $inner.appendChild(errBox);
    if (view.autoScroll) toBottom();
    setTimeout(refreshCache, 400);
  }

  async function send() {
    if (busy) { busy.abort(); return; }
    const text = $input.value.trim();
    if (text === '!펫') { $input.value = ''; location.hash = `#/pet/${chatId}`; return; } // 펫 화면 열기
    const last = messages[messages.length - 1];
    if (!text && (!last || last.role !== 'user')) return;
    $input.value = ''; autoGrow();
    if (text) { messages.push({ id: 'tmp', role: 'user', content: text, swipe_count: 1, swipe_idx: 0 }); drawMessages(); toBottom(); }
    await run(`/api/chats/${chatId}/send`, { text });
  }

  function autoGrow() { $input.style.height = 'auto'; $input.style.height = Math.min($input.scrollHeight, window.innerHeight * 0.4) + 'px'; }
  $input.addEventListener('input', autoGrow);
  $input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); }
  });
  $send.onclick = send;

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
        Object.assign(m, r); drawMessages(); break;
      }
      case 'regen': await run(`/api/chats/${chatId}/regenerate`); break;
      case 'edit': editing = id; drawMessages(); document.getElementById('editBox')?.focus(); break;
      case 'cancelEdit': editing = null; drawMessages(); break;
      case 'saveEdit': {
        const r = await api(`/api/messages/${id}`, { method: 'PATCH', body: { content: document.getElementById('editBox').value } });
        Object.assign(m, r); editing = null; drawMessages(); break;
      }
      case 'receipt': openReceipt(await api(`/api/messages/${id}/receipt`), settings); break;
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
  toBottom();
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
        <div class="muted" style="font-size:12px;line-height:1.5">${d.running ? '<span class="badge">정리하는 중…</span> ' : ''}${d.settings.mem_inject === 'always' ? '기억은 항상 대화에 넣어요.' : '기록에서 잘려 나간 부분의 기억만 대화에 넣어요.'} 기억은 마지막 내 메시지 쪽에 붙어서 앞쪽 캐시를 깨지 않아요.</div>
      </div>
      ${d.settings.mem_enabled ? '' : '<div class="note">기억 자동 정리가 꺼져 있어요. 「정리 지침」에서 켤 수 있어요.</div>'}
      <div class="mem-cols">
        <section><h2>장기 기억</h2>${d.longs.length ? d.longs.map(memCard).join('') : `<div class="empty">단기 기억이 ${guide.mem_long_every}개 모이면 (${longEveryTurns}턴마다) 장기 기억이 생겨요.</div>`}</section>
        <section><h2>단기 기억</h2>
          <div class="mcard pending"><b style="flex:1;font-size:14px">단기 기억 #${ns.no}</b><span class="muted" style="font-size:12px">${ns.start}~${ns.end}턴 · ${ns.done}/${ns.done + ns.left}턴 진행 중</span></div>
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
          <div class="row"><div class="lab">대화에 넣는 기억<small>잘린 부분만: 이미 기록에 있는 내용은 빼서 토큰을 아껴요</small></div>
            <button class="opt" data-gopt="mem_inject" data-v="dropped" aria-pressed="${guide.mem_inject !== 'always'}">잘린 부분만</button>
            <button class="opt" data-gopt="mem_inject" data-v="always" aria-pressed="${guide.mem_inject === 'always'}">항상</button></div>
          <label style="display:flex;flex-direction:column;gap:6px;font-size:14px">요약 모델 <small class="muted">비우면 대화 모델을 그대로 써요. 싼 모델을 넣어도 돼요.</small><input class="field" id="memModel" value="${esc(guide.mem_model || '')}" placeholder="예: google/gemini-2.5-flash-lite"></label>
        </section>
        <section>
          <label style="display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:700">단기 기억 정리 지침<textarea class="field" id="gShort" rows="6">${esc(guide.mem_short_guide)}</textarea></label>
          <label style="display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:700">장기 기억 정리 지침<textarea class="field" id="gLong" rows="6">${esc(guide.mem_long_guide)}</textarea></label>
          <div class="muted" style="font-size:12px;line-height:1.5">글자 수는 위에서 정한 값이 자동으로 붙어요. {{char}}, {{user}}를 쓸 수 있어요.</div>
          <div style="display:flex;gap:8px"><button class="btn primary" id="saveGuide">저장</button></div>
          <div class="note">주기를 바꾸면 앞으로 만들 기억부터 적용돼요. 이미 만든 기억까지 다시 나누려면 「요약」에서 단기 기억 #1을 지운 뒤 「밀린 기억 지금 정리하기」를 누르세요.</div>
        </section>
      </div>`;

    $app.innerHTML = shell('memory', `<div class="page">
      <div class="page-head"><a class="icon-btn" href="#/chat/${esc(chatId)}" aria-label="채팅으로">${ICON.back}</a>
        <div style="flex:1;min-width:0"><h1 style="margin:0">기억</h1><div class="muted" style="font-size:13px;margin-top:2px">${esc(chatData.character.name)} · ${esc(chatData.chat.title)} · 지금 ${d.turn}턴</div></div>
      </div>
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
async function route() {
  try { pageCleanup?.(); } catch { /* 무시 */ }
  pageCleanup = null;
  $app.onclick = null; $app.onchange = null; $app.onsubmit = null; $app.oninput = null; $app.onkeydown = null;
  const h = location.hash.replace(/^#/, '') || '/';
  if (!h.startsWith('/chat/')) applyView(loadView(null));
  try {
    await api('/api/me');
    if (h.startsWith('/chat/')) await viewChat(decodeURIComponent(h.slice(6)));
    else if (h.startsWith('/make/')) await viewMaker(decodeURIComponent(h.slice(6)));
    else if (h.startsWith('/char/')) await viewChar(decodeURIComponent(h.slice(6)));
    else if (h === '/chats') await viewChats();
    else if (h === '/memory') { const chats = await api('/api/chats'); if (chats[0]) location.replace(`#/memory/${chats[0].id}`); else $app.innerHTML = shell('memory', '<div class="page"><div class="page-head"><h1>기억</h1></div><div class="empty">대화를 시작하면 여기에 기억이 쌓여요.</div></div>'); }
    else if (h.startsWith('/memory/')) await viewMemory(decodeURIComponent(h.slice(8)));
    else if (h.startsWith('/pet/')) await viewPet(decodeURIComponent(h.slice(5)));
    else if (h === '/components') await viewComponents(null);
    else if (/^\/components\/[^/]+\/[^/]+$/.test(h)) { const [, , cid, comp] = h.split('/'); await viewComponentEdit(decodeURIComponent(cid), decodeURIComponent(comp)); }
    else if (h.startsWith('/components/')) await viewComponents(decodeURIComponent(h.slice(12)));
    else if (h === '/lore') await viewLoreList();
    else if (h.startsWith('/lore/')) await viewLoreBook(decodeURIComponent(h.slice(6)));
    else if (h === '/settings') await viewSettings();
    else if (h === '/receipts') await viewReceipts();
    else if (h.startsWith('/community/')) await viewCommunity(decodeURIComponent(h.slice(11)));
    else await viewList();
  } catch (e) {
    if (e.message !== '로그인이 필요해요.') { $app.innerHTML = shell('', `<div class="page"><div class="err" role="alert">${esc(e.message)}</div><a href="#/">처음으로</a></div>`); }
  }
}
window.addEventListener('hashchange', route);
route();
