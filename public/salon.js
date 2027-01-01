// 🍿 숨숨살롱 — 동반 감상 화면.
// ① 외부 플레이어 연동: 유튜브 링크는 안에서 재생하며 위치를 자동으로 읽고, 넷플릭스 등은 바깥에서 열고 타이머로 위치를 센다.
// ② 감상 타임라인: 장면 공유·대화·메모가 위치와 함께 쌓이고, 끝나면 캐릭터 후기와 공동 감상 기록을 남긴다.
const KINDS = [['video', '🎬', '영상'], ['music', '🎵', '음악'], ['book', '📖', '책'], ['other', '✨', '기타']];
const fmt = (sec) => { const s = Math.max(0, Math.floor(sec)); const h = Math.floor(s / 3600); return `${h ? `${String(h).padStart(2, '0')}:` : ''}${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const ytId = (u) => { const m = String(u || '').match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{11})/); return m ? m[1] : ''; };
let ytReady = null;
function loadYT() {
  if (window.YT?.Player) return Promise.resolve();
  if (ytReady) return ytReady;
  ytReady = new Promise((ok, no) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); ok(); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { ytReady = null; no(new Error('유튜브 플레이어를 못 불러왔어요.')); };
    document.head.appendChild(s);
  });
  return ytReady;
}
async function shrink(file) {
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); });
  const k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

export async function openSalon({ chatId, api, esc, toast, ICON, character, userName, onClose }) {
  const el = document.createElement('div'); el.className = 'salon'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '숨숨살롱');
  document.body.appendChild(el);
  let D = await api(`/api/chats/${chatId}/salon`).catch((e) => { toast(e.message); return null; });
  if (!D) { el.remove(); return; }
  const S = { form: { kind: 'video', title: '', url: '', info: '', text: '', subs: '', subsName: '', remember: true }, busy: '', err: '', scene: false, sceneImg: null, note: false, autoPage: true, done: null };
  // 위치: 유튜브면 플레이어에서, 아니면 타이머(바깥 플레이어)에서
  let yt = null; let timer = { run: false, base: D.live?.pos || 0, t0: 0 }; let tick = null;
  const pos = () => (D.live?.kind === 'book' ? D.live.pos : yt?.getCurrentTime ? yt.getCurrentTime() : timer.run ? timer.base + (Date.now() - timer.t0) / 1000 : timer.base);
  const av = character?.has_avatar ? `/api/characters/${esc(character.id)}/avatar` : '';
  const close = () => { clearInterval(tick); try { yt?.destroy?.(); } catch { /* 무시 */ } el.remove(); document.removeEventListener('keydown', onKey); window.removeEventListener('hashchange', close); onClose?.(); };
  window.addEventListener('hashchange', close, { once: true }); // 다른 화면으로 가면 닫는다
  const onKey = (e) => { if (e.key === 'Escape' && !e.target.closest('textarea,input')) close(); };
  document.addEventListener('keydown', onKey);

  const head = (title) => `<header class="sl-head"><img src="/art/salon-s.webp" alt=""><div><b>숨숨살롱</b><small>${esc(title || '동반 감상')}</small></div>${D.live ? '<button class="sl-end" data-sl="end">감상 끝내기</button>' : ''}<button class="sl-x" data-sl="close" aria-label="닫기">${ICON.close}</button></header>`;

  function setup() {
    const f = S.form;
    return `<div class="sl-body"><section class="sl-hero"><img src="/art/salon.webp" alt=""><p>${esc(character?.name || '캐릭터')}와 나란히 앉아 같이 보고, 듣고, 읽어요. 캐릭터는 화면을 직접 보진 못하니까, 장면을 공유하거나 말을 걸면 옆에서 반응해요.</p></section>
      <section class="sl-card"><div class="sl-kinds">${KINDS.map(([k, ic, l]) => `<button data-kind="${k}" class="${f.kind === k ? 'on' : ''}"><span>${ic}</span>${l}</button>`).join('')}</div>
        <label class="sl-f"><span>제목</span><input class="field" data-f="title" value="${esc(f.title)}" placeholder="${f.kind === 'book' ? '예: 어린 왕자' : f.kind === 'music' ? '예: 비 오는 날 듣는 재즈' : '예: 화양연화'}"></label>
        ${f.kind !== 'book' ? `<label class="sl-f"><span>링크 (선택)</span><input class="field" data-f="url" value="${esc(f.url)}" placeholder="유튜브 링크면 여기서 재생, 넷플릭스 등은 바깥에서 열어요"></label>` : ''}
        <label class="sl-f"><span>작품 정보 (선택)</span><textarea class="field" data-f="info" rows="3" placeholder="줄거리 첫 부분, 장르, 출연 등. 캐릭터가 이걸 알고 같이 봐요. 스포일러는 빼 주세요">${esc(f.info)}</textarea></label>
        ${f.kind === 'book' ? `<label class="sl-f"><span>같이 읽을 글</span><textarea class="field" data-f="text" rows="6" placeholder="소설·시·내가 쓴 글 등을 붙여 넣어요. 쪽으로 나눠서 한 쪽씩 넘겨요">${esc(f.text)}</textarea></label>
          <label class="btn sl-file">txt 파일로 넣기<input type="file" accept=".txt,.md,text/plain" class="sr" data-file="text"></label>`
        : f.kind === 'video' ? `<label class="btn sl-file">${f.subsName ? `자막: ${esc(f.subsName)}` : '자막 파일 넣기 (.srt, 선택)'}<input type="file" accept=".srt,.vtt,text/plain" class="sr" data-file="subs"></label><small class="sl-hint">자막이 있으면 캐릭터가 지금 장면의 대사를 읽고 반응해요. 직접 갖고 있는 자막만 넣어 주세요.</small>` : ''}
        <label class="mv-check"><input type="checkbox" data-f="remember" ${f.remember ? 'checked' : ''}><span><b>같이 본 기억을 이야기에 남기기</b><small>끝나면 한두 줄 기록이 생겨서, 본 이야기에서도 캐릭터가 가끔 떠올려요.</small></span></label>
        ${S.err ? `<div class="err" role="alert">${esc(S.err)}</div>` : ''}
        <button class="btn primary sl-go" data-sl="start" ${S.busy ? 'disabled' : ''}>${S.busy ? '자리 잡는 중…' : '🍿 같이 보기 시작'}</button></section>
      ${D.history.length ? `<section class="sl-card"><h3>같이 본 작품</h3>${D.history.map((h) => `<div class="sl-hist"><div><b>${KINDS.find((k) => k[0] === h.kind)?.[1] || ''} ${esc(h.title)}</b><small>${new Date(h.ended_at || h.created_at).toLocaleDateString('ko-KR')}${h.remember ? ' · 기억함' : ''}</small>${h.review ? `<p>“${esc(h.review)}”</p>` : ''}${h.record ? `<p class="dim">${esc(h.record)}</p>` : ''}</div><button class="icon-btn" data-del="${h.id}" aria-label="지우기">${ICON.trash}</button></div>`).join('')}</section>` : ''}</div>`;
  }

  function stage() {
    const L = D.live;
    if (L.kind === 'book') {
      const p = Math.round(L.pos);
      return `<div class="sl-book"><div class="sl-page">${esc(L.pages[p] || '').replace(/\n/g, '<br>')}</div>
        <div class="sl-pnav"><button class="btn" data-sl="prev" ${p <= 0 ? 'disabled' : ''}>◀ 앞</button><span>${p + 1} / ${L.page_count}쪽</span><button class="btn primary" data-sl="next" ${p >= L.page_count - 1 ? 'disabled' : ''}>다음 ▶</button></div>
        <label class="sl-auto"><input type="checkbox" data-sl-auto ${S.autoPage ? 'checked' : ''}> 쪽을 넘기면 ${esc(character?.name || '캐릭터')}가 반응</label></div>`;
    }
    const id = ytId(L.url);
    return `${id ? '<div class="sl-yt"><div id="slYT"></div></div>' : `<div class="sl-ext"><div class="sl-poster"><img src="/art/salon.webp" alt=""><b>${esc(L.title)}</b>${L.url ? `<a class="btn" href="${esc(L.url)}" target="_blank" rel="noopener">▶ 바깥에서 열기</a>` : '<small>TV나 다른 앱에서 틀고, 시작할 때 타이머를 눌러 주세요</small>'}</div></div>`}
      ${timeRow()}`;
  }
  function timeRow() {
    const L = D.live; const id = ytId(L.url);
    return `<div class="sl-time"><span class="sl-pos" id="slPos" data-sl="setpos" role="button" title="눌러서 위치 고치기">${fmt(pos())}</span>${id ? '<small>유튜브 위치를 따라가요</small>' : `<button class="sl-tbtn" data-sl="back">−10초</button><button class="sl-tbtn main" data-sl="toggle">${timer.run ? '⏸ 멈춤' : '▶ 타이머'}</button><button class="sl-tbtn" data-sl="fwd">+10초</button>`}${L.cue_count ? `<small>자막 ${L.cue_count}줄</small>` : ''}</div>`;
  }

  function feed() {
    const who = (m) => m.role === 'char' ? `<span class="sl-av" ${av ? `style="background-image:url('${av}')"` : ''}>${av ? '' : esc([...(character?.name || '캐')][0])}</span>` : '';
    const at = (m) => (m.pos == null ? '' : `<em>${D.live.kind === 'book' ? `${Math.round(m.pos) + 1}쪽` : fmt(m.pos)}</em>`);
    return D.msgs.map((m) => m.role === 'scene' ? `<div class="sl-scene">📍 ${at(m)} ${esc(m.content)}${m.has_image ? ' <span>🖼️</span>' : ''}</div>`
      : m.role === 'note' ? `<div class="sl-note">📝 ${at(m)} ${esc(m.content)}</div>`
      : `<div class="sl-msg ${m.role === 'user' ? 'me' : 'ch'}">${who(m)}<p>${esc(m.content).replace(/\*([^*]+)\*/g, '<i>$1</i>')}</p></div>`).join('') || `<p class="sl-empty">감상하면서 편하게 말을 걸어 보세요.</p>`;
  }

  function live() {
    return `<div class="sl-live"><div class="sl-stage">${stage()}</div><div class="sl-lower">${lower()}</div></div>`;
  }
  function lower() {
    return `<div class="sl-acts"><button data-sl="scene" class="${S.scene ? 'on' : ''}">📍 ${D.live.kind === 'book' ? '구절 공유' : '장면 공유'}</button><button data-sl="pause">⏸ 잠깐 이야기</button><button data-sl="note" class="${S.note ? 'on' : ''}">📝 메모</button></div>
      ${S.scene ? `<div class="sl-pop"><textarea class="field" id="slScene" rows="2" placeholder="지금 장면을 한두 줄로 (예: 주인공이 비 맞으며 전화 부스 앞에 서 있어)"></textarea>
        <div class="sl-pop-row"><label class="btn">${S.sceneImg ? '🖼️ 캡처 붙임' : '🖼️ 캡처 붙이기'}<input type="file" accept="image/*" class="sr" data-file="shot"></label><button class="btn primary" data-sl="sendscene">공유하기</button></div></div>` : ''}
      ${S.note ? `<div class="sl-pop"><textarea class="field" id="slNote" rows="2" placeholder="나만 보는 감상 메모 (캐릭터는 대답하지 않아요. 후기에만 반영돼요)"></textarea><div class="sl-pop-row"><button class="btn primary" data-sl="sendnote">메모하기</button></div></div>` : ''}
      <div class="sl-feed" id="slFeed">${feed()}${S.busy ? `<div class="sl-msg ch typing">${`<span class="sl-av" ${av ? `style="background-image:url('${av}')"` : ''}></span>`}<p>…</p></div>` : ''}</div>
      ${S.err ? `<div class="err" role="alert">${esc(S.err)}</div>` : ''}
      <form class="sl-input" id="slForm"><textarea id="slText" rows="1" placeholder="${esc(character?.name || '캐릭터')}에게 말 걸기…"></textarea><button class="btn primary" ${S.busy ? 'disabled' : ''}>보내기</button></form>`;
  }

  function doneView() {
    const r = S.done;
    return `<div class="sl-body"><section class="sl-card sl-done"><img src="/art/salon.webp" alt=""><h3>「${esc(r.title)}」 감상 끝!</h3>
      ${r.review ? `<div class="sl-msg ch"><span class="sl-av" ${av ? `style="background-image:url('${av}')"` : ''}></span><p>${esc(r.review)}</p></div>` : ''}
      ${r.record ? `<p class="sl-record">${esc(r.record)}</p>` : ''}
      <label class="mv-check"><input type="checkbox" data-remember ${r.remember ? 'checked' : ''}><span><b>이 기억을 이야기에 남기기</b><small>본 이야기에서 캐릭터가 가끔 떠올려요.</small></span></label>
      <div class="mv-row" style="justify-content:center"><button class="btn" data-sl="again">다른 것 보기</button><button class="btn primary" data-sl="close">닫기</button></div></section></div>`;
  }

  function draw(keepInput = false) {
    const txt = el.querySelector('#slText')?.value || '';
    const scroll = el.querySelector('#slFeed')?.scrollTop;
    const keepYT = D.live && ytId(D.live.url) && yt && el.querySelector('.sl-yt');
    if (keepYT) {
      // 재생 중인 유튜브는 건드리지 않고 시간 줄과 아래만 다시 그린다 (iframe을 옮기면 처음부터 다시 불러온다)
      el.querySelector('.sl-time').outerHTML = timeRow();
      el.querySelector('.sl-lower').innerHTML = lower();
    } else {
      el.innerHTML = head(D.live?.title || S.done?.title) + (S.done ? doneView() : D.live ? live() : setup());
    }
    const t = el.querySelector('#slText'); if (t) t.value = txt;
    const fd = el.querySelector('#slFeed'); if (fd) fd.scrollTop = scroll != null && keepInput ? scroll : fd.scrollHeight;
    if (D.live && ytId(D.live.url) && !yt) mountYT();
  }
  async function mountYT() {
    try {
      await loadYT();
      yt = new window.YT.Player('slYT', { videoId: ytId(D.live.url), width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, start: Math.floor(D.live.pos || 0) } });
    } catch (e) { S.err = e.message; draw(true); }
  }
  // 위치 표시를 1초마다 고치고, 30초마다 서버에 남긴다
  let lastSave = 0;
  tick = setInterval(() => {
    if (!D.live || D.live.kind === 'book') return;
    const p = pos(); const n = el.querySelector('#slPos'); if (n) n.textContent = fmt(p);
    if (Date.now() - lastSave > 30000) { lastSave = Date.now(); D.live.pos = p; api(`/api/salon/${D.live.id}/pos`, { method: 'PUT', body: { pos: p } }).catch(() => {}); }
  }, 1000);

  async function say(mode, text = '', image = null) {
    if (!D.live) return;
    S.busy = mode === 'note' ? '' : 'reply'; S.err = '';
    const p = pos(); D.live.pos = p;
    const tmp = ['talk', 'scene', 'note'].includes(mode) ? { id: 'tmp', role: mode === 'talk' ? 'user' : mode, content: text || '(장면 캡처)', pos: p, has_image: !!image } : null;
    if (tmp) D.msgs.push(tmp);
    draw();
    try {
      const r = await api(`/api/salon/${D.live.id}/say`, { method: 'POST', body: { mode, text, pos: p, image } });
      if (tmp) D.msgs.splice(D.msgs.indexOf(tmp), 1, r.user);
      if (r.reply) D.msgs.push(r.reply);
    } catch (e) { S.err = e.message; }
    S.busy = ''; draw();
  }

  el.addEventListener('input', (e) => {
    const f = e.target.dataset.f; if (!f) return;
    S.form[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  });
  el.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.dataset.file && t.files?.[0]) {
      const file = t.files[0];
      if (t.dataset.file === 'text') { S.form.text = await file.text(); if (!S.form.title) S.form.title = file.name.replace(/\.[^.]+$/, ''); draw(); }
      else if (t.dataset.file === 'subs') { S.form.subs = await file.text(); S.form.subsName = file.name; draw(); }
      else if (t.dataset.file === 'shot') { const keep = el.querySelector('#slScene')?.value || ''; S.sceneImg = await shrink(file).catch(() => null); draw(); const a = el.querySelector('#slScene'); if (a) a.value = keep; }
    }
    if ('slAuto' in t.dataset) S.autoPage = t.checked;
    if ('remember' in t.dataset && S.done) { S.done = await api(`/api/salon/${S.done.id}`, { method: 'PATCH', body: { remember: t.checked } }); }
  });
  el.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = el.querySelector('#slText'); const v = t.value.trim(); if (!v || S.busy) return;
    t.value = ''; say('talk', v);
  });
  el.addEventListener('keydown', (e) => { if (e.target.id === 'slText' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.stopPropagation(); el.querySelector('#slForm').requestSubmit(); } }, true);
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button,[data-sl]'); if (!b) return;
    if (b.dataset.kind) { S.form.kind = b.dataset.kind; draw(); return; }
    if (b.dataset.del) { if (!confirm('이 감상 기록을 지울까요?')) return; await api(`/api/salon/${b.dataset.del}`, { method: 'DELETE' }); D.history = D.history.filter((h) => h.id !== b.dataset.del); draw(); return; }
    const a = b.dataset.sl; if (!a) return;
    if (a === 'close') return close();
    if (a === 'start') {
      S.busy = 'start'; S.err = ''; draw();
      try {
        const L = await api(`/api/chats/${chatId}/salon`, { method: 'POST', body: S.form });
        D = await api(`/api/chats/${chatId}/salon`); timer = { run: false, base: 0, t0: 0 }; yt = null; S.busy = '';
        draw(); say('start');
        void L;
      } catch (err) { S.err = err.message; S.busy = ''; draw(); }
      return;
    }
    if (a === 'toggle') { if (timer.run) { timer.base = pos(); timer.run = false; } else { timer.t0 = Date.now(); timer.run = true; } draw(true); return; }
    if (a === 'back' || a === 'fwd') { const p = Math.max(0, pos() + (a === 'fwd' ? 10 : -10)); timer.base = p; timer.t0 = Date.now(); draw(true); return; }
    if (a === 'setpos') {
      if (yt) { toast('유튜브는 영상에서 위치를 옮겨 주세요.'); return; }
      const v = prompt('지금 위치 (예: 42:15 또는 1:02:30)', fmt(pos())); if (v == null) return;
      const parts = v.trim().split(':').map(Number); if (parts.some((x) => Number.isNaN(x))) return;
      const sec = parts.reduce((acc, x) => acc * 60 + x, 0); timer.base = sec; timer.t0 = Date.now(); draw(true); return;
    }
    if (a === 'prev' || a === 'next') {
      const p = Math.max(0, Math.min(D.live.page_count - 1, Math.round(D.live.pos) + (a === 'next' ? 1 : -1)));
      const read = a === 'next';
      D.live.pos = p; api(`/api/salon/${D.live.id}/pos`, { method: 'PUT', body: { pos: p } }).catch(() => {});
      el.querySelector('.sl-page')?.scrollTo?.(0, 0);
      if (read && S.autoPage && !S.busy) { D.live.pos = p - 1; await say('page'); D.live.pos = p; api(`/api/salon/${D.live.id}/pos`, { method: 'PUT', body: { pos: p } }).catch(() => {}); draw(); }
      else draw();
      return;
    }
    if (a === 'scene') { S.scene = !S.scene; S.note = false; S.sceneImg = null; draw(true); el.querySelector('#slScene')?.focus(); return; }
    if (a === 'note') { S.note = !S.note; S.scene = false; draw(true); el.querySelector('#slNote')?.focus(); return; }
    if (a === 'sendscene') { const v = el.querySelector('#slScene').value.trim(); if (!v && !S.sceneImg) { toast('장면을 적거나 캡처를 붙여 주세요.'); return; } const img = S.sceneImg; S.scene = false; S.sceneImg = null; say('scene', v, img); return; }
    if (a === 'sendnote') { const v = el.querySelector('#slNote').value.trim(); if (!v) return; S.note = false; say('note', v); return; }
    if (a === 'pause') { if (timer.run) { timer.base = pos(); timer.run = false; } try { yt?.pauseVideo?.(); } catch { /* 무시 */ } say('pause'); return; }
    if (a === 'end') {
      if (!confirm('감상을 끝낼까요? 캐릭터가 후기를 남겨요.')) return;
      S.busy = 'end'; draw(true);
      try { await api(`/api/salon/${D.live.id}/pos`, { method: 'PUT', body: { pos: pos() } }); S.done = await api(`/api/salon/${D.live.id}/end`, { method: 'POST' }); try { yt?.destroy?.(); } catch { /* 무시 */ } yt = null; D.live = null; }
      catch (err) { S.err = err.message; }
      S.busy = ''; draw(); return;
    }
    if (a === 'again') { S.done = null; D = await api(`/api/chats/${chatId}/salon`); draw(); }
  });
  draw();
}
