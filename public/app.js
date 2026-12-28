// ENKI-FORM 화면. 빌드 과정 없이 브라우저에서 그대로 돈다.
import { renderStory } from './story.js';
import { VIEW_DEFAULT, PRESETS, loadView, saveView, applyView } from './view.js';

const $app = document.getElementById('app');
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
  grid: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
  book: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M9 9h6M9 13h6"/></svg>',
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
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

const avatarStyle = (c) => (c.has_avatar ? `style="background-image:url('/api/characters/${esc(c.id)}/avatar')"` : '');
const initial = (c) => (c.has_avatar ? '' : esc((c.name || '?').slice(0, 1)));

// ---------- 공통 틀 ----------
function shell(active, inner) {
  const link = (href, key, icon, label) => `<a href="${href}" ${active === key ? 'aria-current="page"' : ''}>${icon}${label}</a>`;
  return `<div class="shell">
    <aside class="side"><div class="brand">ENKI-FORM</div><nav aria-label="메인 메뉴">
      ${link('#/', 'chars', ICON.grid, '캐릭터')}${link('#/chats', 'chats', ICON.book, '대화')}${link('#/settings', 'settings', ICON.gear, '설정')}
    </nav></aside>
    <div class="content">${inner}</div>
    <nav class="tabbar" aria-label="메인 메뉴">
      ${link('#/', 'chars', ICON.grid, '캐릭터')}${link('#/chats', 'chats', ICON.book, '대화')}${link('#/settings', 'settings', ICON.gear, '설정')}
    </nav></div>`;
}

// ---------- 로그인 ----------
function showLogin() {
  $app.innerHTML = `<div class="login"><form id="login">
    <h1>ENKI-FORM</h1>
    <label><span class="sr">비밀번호</span><input class="field" type="password" name="password" autocomplete="current-password" placeholder="비밀번호" required></label>
    <button class="btn primary" type="submit">들어가기</button>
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
        <label class="btn primary" style="display:inline-flex;align-items:center;gap:6px">${ICON.plus}카드 가져오기<input id="importFile" type="file" accept=".png,.json,image/png,application/json" multiple class="sr"></label>
      </div>
      ${recent ? `<section style="display:flex;flex-direction:column;gap:10px"><div class="muted" style="font-size:12px;letter-spacing:.06em">이어 읽기</div>
        <a class="continue" href="#/chat/${esc(recent.last_chat_id)}"><div class="thumb" ${avatarStyle(recent)}>${initial(recent)}</div>
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px"><div class="who">${esc(recent.name)}</div><div class="ch" id="recentTitle"></div><div class="line" id="recentLine"></div></div></a></section>` : ''}
      <div style="display:flex;gap:6px">
        <button class="chip" data-f="all" aria-pressed="${filter === 'all'}">전체</button>
        <button class="chip" data-f="recent" aria-pressed="${filter === 'recent'}">최근 대화</button>
      </div>
      ${shown.length ? `<div class="grid">${shown.map((c) => `<a class="card" href="#/char/${esc(c.id)}">
          <div class="thumb" ${avatarStyle(c)}>${initial(c)}</div><div class="name">${esc(c.name)}</div>
          <div class="tags">${c.tags.length ? esc(c.tags.slice(0, 4).map((t) => '#' + t).join(' ')) : esc(c.intro)}</div></a>`).join('')}</div>`
        : `<div class="empty">아직 캐릭터가 없어요.<br>실리태번·루미버스에서 쓰던 PNG 카드나 JSON 카드를 「카드 가져오기」로 넣어 주세요.</div>`}
    </div>`);
    $app.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { filter = b.dataset.f; draw(); }));
    document.getElementById('importFile').onchange = async (e) => {
      for (const f of e.target.files) {
        try { const r = await api('/api/characters/import', { method: 'POST', body: await f.arrayBuffer(), headers: { 'Content-Type': 'application/octet-stream' } }); toast(`${r.name}을(를) 가져왔어요.`); }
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
        <div style="font-size:15px;line-height:1.7;white-space:pre-wrap;max-height:320px;overflow:auto">${esc(card.creator_notes || card.description || '')}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${chats[0] ? `<a class="btn primary" style="display:inline-flex;align-items:center;text-decoration:none" href="#/chat/${esc(chats[0].id)}">이어 읽기 · ${esc(chats[0].title)}</a>` : ''}
          <button class="btn ${chats[0] ? '' : 'primary'}" id="newChat">새 장 시작</button>
          <button class="btn" id="delChar">캐릭터 지우기</button>
        </div>
      </div>
    </div>
    ${chats.length ? `<section style="display:flex;flex-direction:column;gap:8px"><h2 style="margin:0;font-size:16px">지난 장</h2>
      ${chats.map((ch) => `<a href="#/chat/${esc(ch.id)}" style="display:flex;justify-content:space-between;padding:12px 14px;border-radius:12px;background:var(--field);text-decoration:none"><span>${esc(ch.title)}</span><span class="muted" style="font-size:12px">${new Date(ch.updated_at).toLocaleString('ko-KR')}</span></a>`).join('')}</section>` : ''}
  </div>`);
  document.getElementById('newChat').onclick = async () => { const r = await api('/api/chats', { method: 'POST', body: { character_id: id } }); location.hash = `#/chat/${r.id}`; };
  document.getElementById('delChar').onclick = async () => {
    if (!confirm(`${c.name}과(와) 모든 대화를 지울까요? 되돌릴 수 없어요.`)) return;
    await api(`/api/characters/${id}`, { method: 'DELETE' }); location.hash = '#/';
  };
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
      <label>모델 <small>오픈라우터 모델 이름 (예: google/gemini-2.5-flash)</small><input class="field" name="model" value="${esc(s.model)}"></label>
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
  const f = document.getElementById('setForm');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    for (const k of ['temperature', 'max_tokens', 'context_chars', 'trim_chunk']) d[k] = Number(d[k]);
    await api('/api/settings', { method: 'PUT', body: d }); toast('저장했어요.');
  };
  document.getElementById('logout').onclick = async () => { await api('/api/logout', { method: 'POST' }); showLogin(); };
}

// ---------- 채팅 ----------
async function viewChat(chatId) {
  const data = await api(`/api/chats/${chatId}`);
  const { chat, character } = data;
  let messages = data.messages;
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
        <span class="cache" id="cache" title="최근 답변들의 입력 토큰 중 캐시로 읽은 비율"></span>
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
  const $viewer = document.getElementById('viewer');
  const $head = document.getElementById('chatHead');

  const atBottom = () => $story.scrollHeight - $story.scrollTop - $story.clientHeight < 80;
  let programmatic = false;
  const toBottom = () => { programmatic = true; $story.scrollTop = $story.scrollHeight; requestAnimationFrame(() => { programmatic = false; }); };

  function drawMessages() {
    const lastAsst = [...messages].reverse().find((m) => m.role === 'assistant');
    $inner.innerHTML = `<div class="chapter">${esc(chat.title)}</div>` + messages.map((m) => {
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
          <button class="icon-btn" data-act="rewind" data-id="${m.id}" aria-label="여기서부터 지우기">${ICON.trash}</button>
        </div>`;
      return `<div class="turn ${cls}${isLast ? ' last' : ''}" id="m-${m.id}">${renderStory(m.content)}${tools}</div>`;
    }).join('');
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
            target = document.getElementById(`m-${d.id}`);
            if (target) { target.classList.add('streaming'); target.innerHTML = renderStory(''); }
            if (view.autoScroll) toBottom();
          } else if (ev === 'delta') {
            text += d.t;
            const follow = view.autoScroll && atBottom();
            if (target) target.innerHTML = renderStory(text);
            if (follow) toBottom();
          } else if (ev === 'done') {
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
  if (!messages.length || messages[messages.length - 1].role === 'assistant') $input.focus({ preventScroll: true });
}

// ---------- 길 찾기 ----------
async function route() {
  const h = location.hash.replace(/^#/, '') || '/';
  if (!h.startsWith('/chat/')) applyView(loadView(null));
  try {
    await api('/api/me');
    if (h.startsWith('/chat/')) await viewChat(decodeURIComponent(h.slice(6)));
    else if (h.startsWith('/char/')) await viewChar(decodeURIComponent(h.slice(6)));
    else if (h === '/chats') await viewChats();
    else if (h === '/settings') await viewSettings();
    else await viewList();
  } catch (e) {
    if (e.message !== '로그인이 필요해요.') { $app.innerHTML = shell('', `<div class="page"><div class="err" role="alert">${esc(e.message)}</div><a href="#/">처음으로</a></div>`); }
  }
}
window.addEventListener('hashchange', route);
route();
