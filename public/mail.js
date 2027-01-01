// 💌 우편함 화면: 받은 편지 · 보낸 편지 · 선물함, 편지 읽기, 답장·선물 보내기
const day = (t) => new Date(t).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });

export function mountMail(root, { chatId, api, esc, toast, ICON, backHref }) {
  let D = null; let tab = 'in'; let open = null; let compose = null; let poll = null; let alive = true;
  const S = { busy: '' };
  const char = () => D?.character?.name || '캐릭터';
  const load = async () => {
    const [m, c] = await Promise.all([api(`/api/chats/${chatId}/mail`), D?.character ? Promise.resolve({ character: D.character, chat: D.chat }) : api(`/api/chats/${chatId}`)]);
    D = { ...m, character: c.character, chat: c.chat };
    if (D.pending) startPoll();
  };
  function startPoll() {
    if (poll) return;
    poll = setInterval(async () => {
      if (!alive) return clearInterval(poll);
      const before = D.list.length;
      const m = await api(`/api/chats/${chatId}/mail`).catch(() => null); if (!m) return;
      D = { ...D, ...m };
      if (!m.pending) { clearInterval(poll); poll = null; if (m.list.length > before) toast(`💌 ${char()}에게서 ${m.list[0].kind === 'parcel' ? '택배가' : '편지가'} 왔어요!`); }
      draw();
    }, 4000);
  }
  const inbox = () => D.list.filter((m) => m.dir === 'in');
  const unread = () => inbox().filter((m) => m.status === 'new').length;

  function envelope(m) {
    return `<button class="ml-env p-${esc(m.paper)} ${m.status === 'new' && m.dir === 'in' ? 'new' : ''}" data-open="${m.id}">
      <span class="ml-stamp">${m.kind === 'parcel' ? '📦' : m.dir === 'in' ? '💌' : '✉️'}</span>
      <div><b>${esc(m.title || '(제목 없음)')}</b><small>${m.dir === 'in' ? `${esc(char())}에게서` : `${esc(char())}에게`} · ${day(m.created_at)}${m.story_date ? ` · 이야기 속 ${esc(m.story_date.split(' ')[0])}` : ''}</small>${m.kind === 'parcel' ? `<small class="ml-item">🎁 ${esc(m.item)}</small>` : ''}</div>
      ${m.status === 'new' && m.dir === 'in' ? '<em>NEW</em>' : ''}</button>`;
  }
  function listView() {
    const rows = tab === 'in' ? inbox().filter((m) => m.kind === 'letter') : tab === 'out' ? D.list.filter((m) => m.dir === 'out') : D.list.filter((m) => m.kind === 'parcel');
    return `<section class="ml-hero"><img src="/art/ext-mail.webp" alt=""><div><b>${esc(char())}와 나의 우편함</b><span>${D.pending ? '<i class="ml-dot"></i> 우체부가 오고 있어요…' : unread() ? `안 읽은 편지 ${unread()}통` : '말로는 못 한 이야기를 편지로 나눠요'}</span></div></section>
      <div class="ml-acts"><button class="btn primary" data-act="write">✍️ 편지 쓰기</button><button class="btn" data-act="gift">🎁 선물 보내기</button><button class="btn" data-act="wait" ${D.pending || S.busy ? 'disabled' : ''}>📮 기다리기</button></div>
      <div class="ml-tabs">${[['in', `받은 편지${unread() ? ` ${unread()}` : ''}`], ['out', '보낸 편지'], ['gift', '선물함']].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="ml-list">${rows.map(envelope).join('') || `<p class="ml-empty">${tab === 'in' ? `아직 ${esc(char())}의 편지가 없어요. 이야기가 흐르면 가끔 저절로 와요.` : tab === 'out' ? '아직 보낸 편지가 없어요.' : '아직 주고받은 선물이 없어요.'}</p>`}</div>
      <section class="ml-opts"><label class="mv-check"><input type="checkbox" data-opt="auto" ${D.auto ? 'checked' : ''}><span><b>가끔 저절로 편지가 와요</b><small>이야기가 어느 정도 흐르면 하루에 한 통쯤, 우편함을 열 때 도착해요.</small></span></label>
        <label class="mv-check"><input type="checkbox" data-opt="story" ${D.story ? 'checked' : ''}><span><b>편지를 이야기에 남기기</b><small>최근 주고받은 편지 네 통의 날짜와 요지가 본 이야기에 짧게 붙어요.</small></span></label></section>`;
  }
  function letterView(m) {
    const from = m.dir === 'in' ? char() : '나';
    return `<div class="ml-read"><article class="ml-paper p-${esc(m.paper)}">
        <div class="ml-ph"><small>${day(m.created_at)}${m.story_date ? ` · 이야기 속 ${esc(m.story_date)}` : ''}</small><b>${esc(m.title)}</b></div>
        ${m.kind === 'parcel' ? `<div class="ml-parcel"><img src="/art/ext-mail.webp" alt=""><div><b>🎁 ${esc(m.item)}</b>${m.item_desc ? `<p>${esc(m.item_desc)}</p>` : ''}</div></div>` : ''}
        ${m.body ? `<div class="ml-body">${esc(m.body).replace(/\n/g, '<br>')}</div>` : ''}
        ${/[—–-]\s*\S+\s*$/.test(m.body.trim().split('\n').pop() || '') ? '' : `<div class="ml-from">— ${esc(from)}</div>`}</article>
      <div class="ml-acts">${m.dir === 'in' ? '<button class="btn primary" data-act="reply">✍️ 답장 쓰기</button>' : ''}<button class="btn" data-act="back">목록으로</button><button class="btn" data-act="del">지우기</button></div></div>`;
  }
  function composeView() {
    const c = compose;
    return `<div class="ml-compose">
      <div class="ml-tabs">${[['letter', '✉️ 편지'], ['parcel', '🎁 선물 택배']].map(([k, l]) => `<button data-ck="${k}" class="${c.kind === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${c.replyTo ? `<p class="ml-re">↩︎ 「${esc(c.replyTo.title)}」에 답장</p>` : ''}
      <div class="ml-papers">${Object.entries(D.papers).map(([k, l]) => `<button data-paper="${k}" class="p-${k} ${c.paper === k ? 'on' : ''}"><i></i><small>${l}</small></button>`).join('')}</div>
      ${c.kind === 'parcel' ? `<input class="field" data-c="item" value="${esc(c.item)}" placeholder="보낼 선물 (예: 손뜨개 목도리)"><textarea class="field" data-c="item_desc" rows="2" placeholder="어떤 물건인지, 왜 골랐는지 (선택)">${esc(c.item_desc)}</textarea>` : ''}
      <article class="ml-paper p-${esc(c.paper)} edit"><input class="ml-title-in" data-c="title" value="${esc(c.title)}" placeholder="봉투에 쓸 제목"><textarea class="ml-body-in" data-c="body" rows="${c.kind === 'parcel' ? 5 : 12}" placeholder="${c.kind === 'parcel' ? '함께 넣을 쪽지 (선택)' : `${esc(char())}에게…`}">${esc(c.body)}</textarea></article>
      <label class="mv-check"><input type="checkbox" data-c="want_reply" ${c.want_reply ? 'checked' : ''}><span><b>답장 받기</b><small>${esc(char())}가 읽고 답장을 보내요 (조금 뒤에 도착해요).</small></span></label>
      <div class="ml-acts"><button class="btn" data-act="cancel">취소</button><button class="btn primary" data-act="send" ${S.busy ? 'disabled' : ''}>${S.busy ? '부치는 중…' : '📮 보내기'}</button></div></div>`;
  }
  function draw() {
    if (!alive) return;
    root.innerHTML = `<div class="page ml" style="max-width:720px">
      <div class="page-head"><a class="icon-btn" href="${esc(backHref)}" aria-label="뒤로">${ICON.back}</a><div style="flex:1;min-width:0"><h1 style="margin:0">우편함</h1><div class="muted" style="font-size:13px">${esc(char())} · ${esc(D?.chat?.title || '')}</div></div></div>
      ${!D ? '<p class="muted">여는 중…</p>' : compose ? composeView() : open ? letterView(open) : listView()}</div>`;
  }
  root.addEventListener('input', (e) => {
    const k = e.target.dataset.c; if (!k || !compose) return;
    compose[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  });
  root.addEventListener('change', async (e) => {
    const o = e.target.dataset.opt; if (!o) return;
    D[o] = e.target.checked; await api(`/api/chats/${chatId}/mail`, { method: 'PUT', body: { [o]: e.target.checked } });
  });
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.tab) { tab = d.tab; draw(); return; }
    if (d.open) {
      open = D.list.find((m) => m.id === d.open); draw(); window.scrollTo(0, 0);
      if (open.status === 'new' && open.dir === 'in') { open.status = 'read'; api(`/api/mail/${open.id}`, { method: 'PATCH', body: { read: true } }).catch(() => {}); }
      return;
    }
    if (d.ck) { compose.kind = d.ck; draw(); return; }
    if (d.paper) { compose.paper = d.paper; draw(); return; }
    const a = d.act;
    if (a === 'write' || a === 'gift' || a === 'reply') {
      compose = { kind: a === 'gift' ? 'parcel' : 'letter', paper: 'cream', title: a === 'reply' ? `Re: ${open.title}` : '', body: '', item: '', item_desc: '', want_reply: true, replyTo: a === 'reply' ? open : null };
      open = null; draw(); return;
    }
    if (a === 'cancel') { compose = null; draw(); return; }
    if (a === 'back') { open = null; draw(); return; }
    if (a === 'del') { if (!confirm('이 편지를 지울까요?')) return; await api(`/api/mail/${open.id}`, { method: 'DELETE' }); D.list = D.list.filter((m) => m.id !== open.id); open = null; draw(); return; }
    if (a === 'send') {
      S.busy = 'send'; draw();
      try {
        const r = await api(`/api/chats/${chatId}/mail`, { method: 'POST', body: { ...compose, reply_to: compose.replyTo?.id || null, replyTo: undefined } });
        D.list.unshift(r.out); D.pending = r.pending; compose = null; tab = 'out';
        toast(r.pending ? `보냈어요! ${char()}의 답장이 오면 알려 줄게요.` : '보냈어요!');
        if (r.pending) startPoll();
      } catch (err) { toast(err.message); }
      S.busy = ''; draw(); return;
    }
    if (a === 'wait') {
      S.busy = 'wait'; D.pending = true; draw();
      try { const m = await api(`/api/chats/${chatId}/mail/wait`, { method: 'POST', body: {} }); D.list.unshift(m); tab = m.kind === 'parcel' ? 'gift' : 'in'; toast(`💌 ${m.kind === 'parcel' ? '택배가' : '편지가'} 왔어요!`); }
      catch (err) { toast(err.message); }
      S.busy = ''; D.pending = false; draw();
    }
  });
  draw();
  load().then(draw).catch((e) => { root.innerHTML = `<div class="page"><p class="err">${esc(e.message)}</p></div>`; });
  return () => { alive = false; clearInterval(poll); };
}
