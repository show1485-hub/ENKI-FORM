// 🐻 베어포켓: 지우기 아까운 글·완결 로그를 모아 두고, 주머니에서 쪽지를 하나씩 꺼내 본다.
// 여기 담긴 글은 AI에게 보내지 않는다.
const PAPER_NAME = { cream: '크림', flower: '꽃', night: '밤', kraft: '크라프트', pink: '분홍', mono: '무지', sky: '하늘', grid: '모눈' };
const BOX = `<svg class="kp-box-svg" viewBox="0 0 200 170" aria-hidden="true">
  <g class="kp-slips"><rect x="62" y="30" width="34" height="46" rx="3" transform="rotate(-14 79 53)" fill="#fffaf0" stroke="#e0c49c" stroke-width="2"/><rect x="92" y="22" width="34" height="50" rx="3" transform="rotate(6 109 47)" fill="#ffe4ec" stroke="#f2a9bb" stroke-width="2"/><rect x="118" y="34" width="30" height="42" rx="3" transform="rotate(18 133 55)" fill="#e8f1ff" stroke="#9fbde8" stroke-width="2"/>
  <path d="M70 46h16M70 53h12M100 38h16M100 45h12" stroke="#c9ab86" stroke-width="2" stroke-linecap="round"/></g>
  <g class="kp-ears"><circle cx="52" cy="78" r="17" fill="#b98253"/><circle cx="52" cy="78" r="9" fill="#e9b98c"/><circle cx="148" cy="78" r="17" fill="#a87244"/><circle cx="148" cy="78" r="9" fill="#e0ad7e"/></g>
  <path d="M34 70 L100 86 L166 70 L166 146 Q166 152 160 153 L100 162 L40 153 Q34 152 34 146Z" fill="#d9a970"/>
  <path d="M100 86 L166 70 L166 146 Q166 152 160 153 L100 162Z" fill="#c8925a"/>
  <path d="M34 70 L100 86 L84 104 L18 86Z" fill="#e8bd86"/><path d="M166 70 L100 86 L116 104 L182 86Z" fill="#dcae74"/>
  <g fill="#8a5a33" opacity=".55"><ellipse cx="130" cy="128" rx="7" ry="6"/><circle cx="121" cy="118" r="3"/><circle cx="128" cy="114" r="3"/><circle cx="136" cy="115" r="3"/><circle cx="141" cy="121" r="3"/></g>
  <ellipse cx="72" cy="124" rx="18" ry="10" fill="#b9824c" opacity=".55"/>
  <text x="72" y="129" text-anchor="middle" font-size="10" font-weight="700" fill="#6b4a2e">BEAR</text>
</svg>`;

// 글 모양: *지문*, "대사", **굵게**
export function prose(t, esc) {
  return esc(t).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/\*([^*\n]+)\*/g, '<i class="kp-act">$1</i>')
    .replace(/(&quot;|“)([^\n]*?)(&quot;|”)/g, '<span class="kp-say">$1$2$3</span>').replace(/\n/g, '<br>');
}
const paras = (t) => String(t || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);

export function mountKeep(root, { api, esc, toast, ICON, backHref = '#/tower', openId = '', chars = [] }) {
  let alive = true;
  let L = null; let q = ''; let fchar = ''; let dchar = ''; let note = null; let shaking = false;
  let K = null; let mode = ''; let hits = null; let editAt = -1; let picks = null; let posTimer = 0;
  const when = (t) => new Date(t).toLocaleDateString('ko-KR', { year: '2-digit', month: 'numeric', day: 'numeric' });

  async function loadList() { L = await api(`/api/keeps?q=${encodeURIComponent(q)}&char=${encodeURIComponent(fchar)}`); }

  // ---------- 첫 화면: 쪽지 상자 + 목록 ----------
  function homeView() {
    const names = (L.chars || []).filter((c) => c.name);
    return `<div class="page kp" style="max-width:820px"><div class="page-head"><a class="icon-btn" href="${esc(backHref)}" aria-label="뒤로">${ICON.back}</a><div style="flex:1;min-width:0"><h1 style="margin:0">베어포켓</h1><div class="muted" style="font-size:13px">지우기 아까운 글과 완결 로그 · AI에게는 보내지 않아요</div></div><button class="btn primary" data-a="add">＋ 담기</button></div>
      <section class="kp-hero">
        <button class="kp-box ${shaking ? 'shake' : ''}" data-a="draw" aria-label="베어포켓에서 쪽지 꺼내기">${BOX}</button>
        <div class="kp-hero-side">${note ? noteCard(note) : `<p class="kp-hint">${L.total ? '주머니를 톡 누르면<br>쪽지가 하나 나와요.' : '아직 담은 글이 없어요.<br>「＋ 담기」나 대화의 📦 단추로 넣어 보세요.'}</p>`}
          ${names.length > 1 ? `<div class="kp-dchips"><span>쪽지:</span><button class="${!dchar ? 'on' : ''}" data-dchar="">모두</button>${names.map((c) => `<button class="${dchar === c.name ? 'on' : ''}" data-dchar="${esc(c.name)}">${esc(c.name)}</button>`).join('')}</div>` : ''}</div>
      </section>
      <div class="kp-tools"><input class="field" id="kpQ" placeholder="제목·내용 검색" value="${esc(q)}"><button class="btn" data-a="more" aria-label="내보내기·가져오기">⋯</button></div>
      ${names.length ? `<div class="kp-chips"><button class="${!fchar ? 'on' : ''}" data-fchar="">전체 ${L.total}</button>${names.map((c) => `<button class="${fchar === c.name ? 'on' : ''}" data-fchar="${esc(c.name)}">${esc(c.name)} ${c.n}</button>`).join('')}${L.chars.some((c) => !c.name) ? `<button class="${fchar === '__none' ? 'on' : ''}" data-fchar="__none">이름 없음</button>` : ''}</div>` : ''}
      <div class="kp-list">${L.items.map((k) => `<button class="kp-item p-${k.paper}" data-open="${k.id}">
        <span class="kp-item-top">${k.pinned ? '<em class="kp-pin">📌</em>' : ''}<b>${esc(k.title)}</b><small>${k.kind === 'log' ? `기록 ${k.msg_count}개` : '글'}</small></span>
        <span class="kp-item-pv">${esc(k.preview)}</span>
        <span class="kp-item-meta">${k.char_name ? `${esc(k.char_name)} · ` : ''}${when(k.updated_at)}${k.marks.length ? ` · 🔖${k.marks.length}` : ''}${k.picks.length ? ' · ✂️쪽지 구간' : ''}</span></button>`).join('') || (L.total ? '<p class="ml-empty">찾는 글이 없어요.</p>' : '')}</div></div>`;
  }
  function noteCard(n) {
    return `<div class="kp-note p-${n.paper}" role="note"><div class="kp-note-head"><b>${esc(n.title)}</b>${n.who || n.char_name ? `<small>${esc(n.who || n.char_name)}</small>` : ''}</div>
      <div class="kp-note-body">${prose(n.text, esc)}</div>
      <div class="kp-note-acts"><button class="btn" data-a="draw">다른 쪽지</button><button class="btn primary" data-opennote="${n.keep_id}" data-at="${n.at}">전체 보기</button></div></div>`;
  }

  // ---------- 담기 ----------
  function addSheet() {
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    const opts = `<option value="">(이름 없음)</option>${chars.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}<option value="__write">직접 적기…</option>`;
    let tab = 'text'; let chats = null;
    const draw = () => {
      bg.innerHTML = `<div class="model-sheet kp-add" role="dialog" aria-modal="true" aria-label="베어포켓에 담기"><div class="vhead"><b>📦 담기</b><button class="icon-btn close" data-x aria-label="닫기">${ICON.close}</button></div>
        <div class="ml-tabs"><button data-t="text" class="${tab === 'text' ? 'on' : ''}">글 붙여넣기</button><button data-t="file" class="${tab === 'file' ? 'on' : ''}">파일</button><button data-t="chat" class="${tab === 'chat' ? 'on' : ''}">대화방 통째로</button></div>
        ${tab !== 'chat' ? `<input class="field" id="kaT" placeholder="제목 (비우면 알아서)" maxlength="80"><div class="kp-row"><select class="field" id="kaC">${opts}</select><input class="field" id="kaCn" placeholder="캐릭터 이름" maxlength="60" hidden></div>` : ''}
        ${tab === 'text' ? '<textarea class="field" id="kaX" rows="9" placeholder="OOC 답변, 캐붕이라 못 쓴 장면, 마음에 드는 문단… 무엇이든 붙여 넣어요.\n(빈 줄로 문단이 나뉘어요)"></textarea><button class="btn primary" data-go="text">담기</button>'
          : tab === 'file' ? `<label class="kp-file"><input type="file" id="kaF" accept=".txt,.json,.jsonl,.md,text/plain,application/json"><span>📄 파일 고르기</span><small id="kaFn">.txt · .json · .jsonl</small></label>
            <input class="field" id="kaU" placeholder="내 인물 이름 (이름: 형식 로그일 때)" maxlength="40">
            <p class="muted kp-small">알아보는 형식: <code>[1] USER:</code> / <code>[2] AI:</code> 로 나뉜 로그, <code>{"messages":[…]}</code> JSON, 실리태번 .jsonl, 「이름: 대사」 줄. 나뉘지 않은 글은 한 편의 글로 담겨요.</p>
            <button class="btn primary" data-go="file">가져오기</button>`
          : `<div class="kp-chatlist">${chats ? chats.map((c) => `<button data-chat="${c.id}"><b>${esc(c.title || '대화')}</b><small>${esc(c.character_name || '')} · ${c.message_count ?? ''}${c.message_count != null ? '개' : ''}</small></button>`).join('') || '<p class="ml-empty">대화방이 없어요.</p>' : '<p class="muted">불러오는 중…</p>'}</div><p class="muted kp-small">대화방의 지금 답변들을 복사해서 기록으로 담아요. 원래 대화는 그대로예요.</p>`}
      </div>`;
      const sel = bg.querySelector('#kaC'); if (sel) sel.onchange = () => { bg.querySelector('#kaCn').hidden = sel.value !== '__write'; };
      const f = bg.querySelector('#kaF'); if (f) f.onchange = () => { bg.querySelector('#kaFn').textContent = f.files[0]?.name || ''; };
    };
    const who = () => { const v = bg.querySelector('#kaC')?.value || ''; if (v === '__write') return { char_name: bg.querySelector('#kaCn').value.trim(), char_id: null }; const c = chars.find((x) => x.id === v); return { char_name: c?.name || '', char_id: c?.id || null }; };
    const done = async (k) => { bg.remove(); toast('간직했어요.'); await openKeep(k.id); };
    bg.addEventListener('click', async (e) => {
      if (e.target === bg || e.target.closest('[data-x]')) { bg.remove(); return; }
      const t = e.target.closest('[data-t]'); if (t) { tab = t.dataset.t; draw(); if (tab === 'chat' && !chats) { chats = await api('/api/chats').catch(() => []); draw(); } return; }
      const c = e.target.closest('[data-chat]');
      if (c) { try { c.disabled = true; await done(await api(`/api/keeps/chat/${c.dataset.chat}`, { method: 'POST', body: {} })); } catch (err) { toast(err.message); c.disabled = false; } return; }
      const g = e.target.closest('[data-go]'); if (!g) return;
      try {
        g.disabled = true;
        const title = bg.querySelector('#kaT').value;
        if (g.dataset.go === 'text') await done(await api('/api/keeps', { method: 'POST', body: { text: bg.querySelector('#kaX').value, title, ...who() } }));
        else {
          const file = bg.querySelector('#kaF').files[0]; if (!file) { toast('파일을 골라 주세요.'); g.disabled = false; return; }
          if (file.size > 50 * 1024 * 1024) { toast('50MB보다 큰 파일은 못 읽어요.'); g.disabled = false; return; }
          const r = await api('/api/keeps/file', { method: 'POST', body: { text: await file.text(), filename: file.name, title, user_name: bg.querySelector('#kaU').value, ...who() } });
          if (!r.parsed) toast('나와 AI로 나뉜 로그가 아니라서 한 편의 글로 담았어요.');
          await done(r);
        }
      } catch (err) { toast(err.message); g.disabled = false; }
    });
    draw(); document.body.appendChild(bg);
  }

  function moreSheet() {
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = `<div class="model-sheet" role="dialog" aria-modal="true" aria-label="내보내기·가져오기"><div class="vhead"><b>베어포켓 옮기기</b><button class="icon-btn close" data-x aria-label="닫기">${ICON.close}</button></div>
      <p class="muted kp-small">베어포켓은 숨숨집 전체 백업에도 같이 들어가요. 베어포켓만 따로 옮길 때 써요.</p>
      <a class="btn" href="/api/keeps/export" download>⬇ 베어포켓 내보내기 (.json)</a>
      <label class="btn kp-imp"><input type="file" accept=".json,application/json" hidden id="kpImp">⬆ 베어포켓 파일 가져오기 (더해져요)</label></div>`;
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-x]')) bg.remove(); });
    bg.querySelector('#kpImp').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { const r = await api('/api/keeps/restore', { method: 'POST', body: JSON.parse(await f.text()) }); toast(`${r.n}개를 가져왔어요.`); bg.remove(); await loadList(); draw(); } catch (err) { toast(err.message || '읽지 못했어요.'); }
    };
    document.body.appendChild(bg);
  }

  // ---------- 읽기 ----------
  async function openKeep(id, at) {
    const k = await api(`/api/keeps/${id}?limit=1`);
    if (k.kind === 'log') { k.messages = []; for (let from = 0; from < k.msg_count; from += 2000) { const r = await api(`/api/keeps/${id}?from=${from}&limit=2000`); k.messages.push(...r.messages); } }
    K = k; mode = ''; hits = null; editAt = -1; picks = null;
    if (location.hash !== `#/keep/${id}`) history.replaceState(null, '', `#/keep/${id}`);
    draw();
    jump(at ?? k.pos, at != null);
  }
  const units = () => (K.kind === 'text' ? paras(K.text).map((c, i) => ({ at: i, c })) : K.messages.map((m) => ({ at: m.idx, c: m.content, m })));
  function readerView() {
    const sel = new Set(picks || K.picks);
    const body = units().map((u) => {
      const on = sel.has(u.at);
      const pick = mode === 'pick' ? ` kp-pickable${on ? ' picked' : ''}` : (K.picks.length && on ? ' kp-picked-soft' : '');
      if (editAt === u.at) return `<div class="kp-u editing" data-at="${u.at}"><textarea class="field" id="kpEd" rows="8">${esc(u.c)}</textarea><div class="kp-row"><button class="btn" data-a="edcancel">취소</button><button class="btn primary" data-a="edsave">저장</button></div></div>`;
      if (u.m) return `<div class="kp-u kp-m ${u.m.role === 'user' ? 'me' : 'ai'}${pick}" data-at="${u.at}">${u.m.name ? `<span class="kp-who">${esc(u.m.name)}</span>` : ''}<div class="kp-txt">${prose(u.c, esc)}</div></div>`;
      return `<div class="kp-u kp-p${pick}" data-at="${u.at}"><div class="kp-txt">${prose(u.c, esc)}</div></div>`;
    }).join('');
    const bar = mode === 'pick' ? `<div class="kp-modebar"><span>쪽지로 나올 ${K.kind === 'log' ? '메시지' : '문단'}를 눌러 골라요 · ${sel.size ? `${sel.size}개` : '안 고르면 전체'}</span><button class="btn" data-a="pickclear">모두 풀기</button><button class="btn primary" data-a="picksave">완료</button></div>`
      : mode === 'edit' ? `<div class="kp-modebar"><span>${K.kind === 'log' ? '고칠 메시지를 눌러요' : '고칠 문단을 눌러요'}</span>${K.kind === 'text' ? '<button class="btn" data-a="edall">전체 고치기</button>' : ''}<button class="btn primary" data-a="modeoff">완료</button></div>` : '';
    return `<div class="page kp kp-read" style="max-width:820px"><div class="page-head"><button class="icon-btn" data-a="home" aria-label="목록으로">${ICON.back}</button><div style="flex:1;min-width:0"><h1 class="kp-title" style="margin:0">${esc(K.title)}</h1><div class="muted" style="font-size:13px">${K.char_name ? `${esc(K.char_name)} · ` : ''}${K.kind === 'log' ? `기록 ${K.msg_count}개` : '글'}</div></div>
        <button class="icon-btn" data-a="pin" aria-label="${K.pinned ? '고정 풀기' : '맨 위에 고정'}" aria-pressed="${K.pinned}">${K.pinned ? '📌' : '📍'}</button></div>
      <div class="kp-toolbar"><button data-a="search" class="${mode === 'search' ? 'on' : ''}">🔍 검색</button><button data-a="marks" class="${mode === 'marks' ? 'on' : ''}">🔖 책갈피${K.marks.length ? ` ${K.marks.length}` : ''}</button><button data-a="pick" class="${mode === 'pick' ? 'on' : ''}">✂️ 쪽지 구간</button><button data-a="paper" class="${mode === 'paper' ? 'on' : ''}">🎨 꾸미기</button><button data-a="edit" class="${mode === 'edit' ? 'on' : ''}">✏️ 편집</button><button data-a="info" class="${mode === 'info' ? 'on' : ''}">⋯</button></div>
      ${mode === 'search' ? `<div class="kp-panel"><div class="kp-row"><input class="field" id="kpS" placeholder="이 글에서 찾기"><button class="btn" data-a="dosearch">찾기</button></div>${hits ? `<div class="kp-hits">${hits.length ? hits.slice(0, 100).map((h) => `<button data-jump="${h.at}">${K.kind === 'log' ? `<small>${h.at + 1}번째</small>` : ''}${esc(h.snippet)}</button>`).join('') : '<p class="muted">찾지 못했어요.</p>'}${hits.length > 100 ? `<p class="muted kp-small">${hits.length}곳 중 100곳만 보여요.</p>` : ''}</div>` : ''}</div>` : ''}
      ${mode === 'marks' ? `<div class="kp-panel"><div class="kp-row"><input class="field" id="kpM" placeholder="책갈피 이름 (예: 처음 웃은 장면)" maxlength="60"><button class="btn primary" data-a="addmark">지금 자리에</button></div><div class="kp-hits">${K.marks.map((m, i) => `<div class="kp-mark"><button data-jump="${m.at}">🔖 ${esc(m.label || `${m.at + 1}번째`)}</button><button class="icon-btn" data-delmark="${i}" aria-label="책갈피 지우기">${ICON.trash}</button></div>`).join('') || '<p class="muted kp-small">읽다가 「지금 자리에」를 누르면 그 자리를 기억해요.</p>'}</div></div>` : ''}
      ${mode === 'paper' ? `<div class="kp-panel kp-papers">${(L?.papers || Object.keys(PAPER_NAME)).map((p) => `<button class="p-${p} ${K.paper === p ? 'on' : ''}" data-paper="${p}"><i></i>${PAPER_NAME[p] || p}</button>`).join('')}</div>` : ''}
      ${mode === 'info' ? `<div class="kp-panel"><div class="kp-row"><input class="field" id="kpTi" value="${esc(K.title)}" maxlength="80" aria-label="제목"><input class="field" id="kpCh" value="${esc(K.char_name)}" maxlength="60" placeholder="캐릭터 이름" aria-label="캐릭터 이름"><button class="btn" data-a="saveinfo">저장</button></div><div class="kp-row"><span class="muted kp-small" style="flex:1">담은 날 ${when(K.created_at)} · 쪽지로 ${K.drawn}번 나왔어요</span><button class="btn danger" data-a="del">지우기</button></div></div>` : ''}
      ${bar}
      <article class="kp-paper p-${K.paper}" id="kpBody">${body}</article></div>`;
  }
  function jump(at, flash) {
    requestAnimationFrame(() => {
      const el = root.querySelector(`.kp-u[data-at="${at}"]`); if (!el) return;
      el.scrollIntoView({ block: at ? 'start' : 'nearest' });
      if (flash) { el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1800); }
    });
  }
  // 읽던 자리 기억 (화면 위쪽에 걸친 첫 조각)
  function onScroll() {
    if (!K) return;
    clearTimeout(posTimer);
    posTimer = setTimeout(() => {
      const us = root.querySelectorAll('.kp-u'); let at = 0;
      for (const u of us) { if (u.getBoundingClientRect().bottom > 90) { at = Number(u.dataset.at); break; } }
      if (at !== K.pos) { K.pos = at; api(`/api/keeps/${K.id}`, { method: 'PATCH', body: { pos: at } }).catch(() => {}); }
    }, 700);
  }

  function draw() {
    if (!alive) return;
    root.innerHTML = K ? readerView() : homeView();
    const qi = root.querySelector('#kpQ');
    if (qi) { let t = 0; qi.oninput = () => { clearTimeout(t); t = setTimeout(async () => { q = qi.value; await loadList(); const pos = qi.selectionStart; draw(); const n = root.querySelector('#kpQ'); n.focus(); n.setSelectionRange(pos, pos); }, 300); }; }
    const s = root.querySelector('#kpS'); if (s) { s.focus(); s.onkeydown = (e) => { if (e.key === 'Enter') root.querySelector('[data-a="dosearch"]').click(); }; }
  }
  const patch = async (body) => { const r = await api(`/api/keeps/${K.id}`, { method: 'PATCH', body }); Object.assign(K, { ...r, messages: K.messages, text: r.text ?? K.text }); };

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button, [data-open]'); const d = b?.dataset || {};
    try {
      if (d.open) { await openKeep(d.open); return; }
      if (d.opennote) { await openKeep(d.opennote, Number(d.at)); return; }
      if (d.fchar !== undefined) { fchar = d.fchar; await loadList(); draw(); return; }
      if (d.dchar !== undefined) { dchar = d.dchar; note = null; draw(); return; }
      if (d.jump !== undefined) { jump(Number(d.jump), true); return; }
      if (d.paper) { await patch({ paper: d.paper }); draw(); return; }
      if (d.delmark !== undefined) { const m = K.marks.slice(); m.splice(Number(d.delmark), 1); await patch({ marks: m }); draw(); return; }
      const a = d.a;
      if (!a) {
        // 읽기 화면에서 조각 누르기: 쪽지 구간 고르기 / 고칠 곳 고르기
        const u = e.target.closest('.kp-u'); if (!u || !K) return;
        const at = Number(u.dataset.at);
        if (mode === 'pick') { const s2 = new Set(picks); s2.has(at) ? s2.delete(at) : s2.add(at); picks = [...s2]; u.classList.toggle('picked'); root.querySelector('.kp-modebar span').textContent = `쪽지로 나올 ${K.kind === 'log' ? '메시지' : '문단'}를 눌러 골라요 · ${picks.length ? `${picks.length}개` : '안 고르면 전체'}`; return; }
        if (mode === 'edit' && editAt < 0) { editAt = at; draw(); jump(at); root.querySelector('#kpEd')?.focus(); }
        return;
      }
      if (a === 'add') { addSheet(); return; }
      if (a === 'more') { moreSheet(); return; }
      if (a === 'draw') {
        if (!L.total) { toast('먼저 글을 담아 주세요.'); return; }
        shaking = true; draw();
        const r = await api(`/api/keeps/draw?char=${encodeURIComponent(dchar)}&not=${encodeURIComponent(note?.key || '')}`);
        setTimeout(() => { shaking = false; note = r.note; if (!note) toast('꺼낼 쪽지가 없어요.'); draw(); }, 550);
        return;
      }
      if (a === 'home') { K = null; history.replaceState(null, '', '#/keep'); await loadList(); draw(); return; }
      if (['search', 'marks', 'pick', 'paper', 'edit', 'info'].includes(a)) { mode = mode === a ? '' : a; if (a === 'pick') picks = K.picks.slice(); editAt = -1; draw(); return; }
      if (a === 'modeoff') { mode = ''; editAt = -1; draw(); return; }
      if (a === 'pin') { await patch({ pinned: !K.pinned }); toast(K.pinned ? '맨 위에 고정했어요.' : '고정을 풀었어요.'); draw(); return; }
      if (a === 'dosearch') { const v = root.querySelector('#kpS').value.trim(); if (!v) return; hits = (await api(`/api/keeps/${K.id}/search?q=${encodeURIComponent(v)}`)).hits; draw(); root.querySelector('#kpS').value = v; return; }
      if (a === 'addmark') { const label = root.querySelector('#kpM').value.trim(); await patch({ marks: [...K.marks, { at: K.pos, label }] }); toast('책갈피를 꽂았어요.'); draw(); return; }
      if (a === 'pickclear') { picks = []; draw(); return; }
      if (a === 'picksave') { await patch({ picks }); mode = ''; picks = null; toast(K.picks.length ? `쪽지 구간 ${K.picks.length}개를 정했어요.` : '이제 전체에서 쪽지가 나와요.'); draw(); return; }
      if (a === 'edall') { editAt = -2; root.querySelector('#kpBody').innerHTML = `<div class="kp-u editing"><textarea class="field" id="kpEd" rows="20">${esc(K.text)}</textarea><div class="kp-row"><button class="btn" data-a="edcancel">취소</button><button class="btn primary" data-a="edsave">저장</button></div></div>`; return; }
      if (a === 'edcancel') { editAt = -1; draw(); return; }
      if (a === 'edsave') {
        const v = root.querySelector('#kpEd').value;
        if (K.kind === 'log') { const r = await api(`/api/keeps/${K.id}/msg/${editAt}`, { method: 'PATCH', body: { content: v } }); K.messages.find((m) => m.idx === r.idx).content = r.content; }
        else if (editAt === -2) await patch({ text: v });
        else { const ps = paras(K.text); ps[editAt] = v.trim(); await patch({ text: ps.filter(Boolean).join('\n\n') }); }
        const was = editAt; editAt = -1; toast('고쳤어요.'); draw(); if (was >= 0) jump(was); return;
      }
      if (a === 'saveinfo') { await patch({ title: root.querySelector('#kpTi').value, char_name: root.querySelector('#kpCh').value }); toast('저장했어요.'); draw(); return; }
      if (a === 'del') { if (!confirm(`「${K.title}」을(를) 베어포켓에서 지울까요? 되돌릴 수 없어요.`)) return; await api(`/api/keeps/${K.id}`, { method: 'DELETE' }); K = null; toast('지웠어요.'); history.replaceState(null, '', '#/keep'); await loadList(); draw(); }
    } catch (err) { toast(err.message || '잘 안 됐어요.'); }
  });
  window.addEventListener('scroll', onScroll, { passive: true });
  const onKey = (e) => { if (e.key === 'Escape' && K && mode) { mode = ''; editAt = -1; draw(); } };
  window.addEventListener('keydown', onKey);

  (async () => { await loadList(); if (openId) await openKeep(openId); else draw(); })().catch((e) => { root.innerHTML = `<p class="ml-empty">${esc(e.message)}</p>`; });
  return () => { alive = false; window.removeEventListener('scroll', onScroll); window.removeEventListener('keydown', onKey); };
}
