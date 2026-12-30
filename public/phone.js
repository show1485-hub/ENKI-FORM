// 숨숨폰: 이야기 속 휴대폰 (내 폰 + 캐릭터 폰 훔쳐보기)
// 메시지 · 연락처 · 메모 · X · 인스타그램 · 일정 · 갤러리 · 날씨 · 설정
export function mountPhone(root, { chatId, api, esc, toast, backHref }) {
  let data = null;          // /phone 응답
  let owner = 'me';         // 'me' 또는 캐릭터 연락처 id
  const stack = [{ s: 'home' }];
  let alive = true;
  let busy = '';            // 진행 중인 작업 이름
  let typing = null;        // 답장 기다리는 대화방 id
  let replyTimer = null;
  const cache = {};         // 화면별 불러온 데이터

  const cur = () => stack[stack.length - 1];
  const go = (s, extra = {}) => { stack.push({ s, ...extra }); load(); };
  const back = () => { if (stack.length > 1) { stack.pop(); load(); } else location.hash = backHref; };
  const isMe = () => owner === 'me';
  const contact = (id) => data?.contacts.find((c) => c.id === id);
  const nm = (id) => (id === 'me' ? data.user_name : contact(id)?.name || '?');
  const ownerName = () => (isMe() ? data.user_name : contact(owner)?.name || '');
  const hhmm = (t) => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); if (m < 1) return '방금'; if (m < 60) return `${m}분`; if (m < 1440) return `${Math.round(m / 60)}시간`; return `${Math.round(m / 1440)}일`; };
  const face = (id, cls = 'ph-av') => { const c = id === 'me' ? { name: data.user_name, color: '#D86A8C' } : contact(id) || { name: '?', color: '#999' }; return `<span class="${cls}" style="background:${c.color || '#999'}">${esc((c.name || '?').slice(0, 1))}</span>`; };
  const fail = (e) => { busy = ''; toast(e.message); draw(); };

  async function refresh() { data = await api(`/api/chats/${chatId}/phone?owner=${encodeURIComponent(owner)}`); }
  async function load() {
    const c = cur();
    try {
      if (!data || c.s === 'home' || c.s === 'msgs' || c.s === 'contacts') await refresh();
      if (c.s === 'thread') cache.thread = await api(`/api/phone/threads/${c.id}?read=${isMe() ? 1 : 0}`);
      if (c.s === 'notes') cache.notes = await api(`/api/chats/${chatId}/phone/notes?owner=${encodeURIComponent(owner)}`);
      if (c.s === 'sns') cache.sns = await api(`/api/chats/${chatId}/phone/sns/${c.app}`);
      if (c.s === 'events') cache.events = await api(`/api/chats/${chatId}/phone/events`);
      if (c.s === 'gallery') cache.gallery = await api(`/api/chats/${chatId}/phone/gallery`);
    } catch (e) { toast(e.message); }
    if (alive) draw();
  }

  // ---------- 화면 조각 ----------
  // X · 인스타그램 아이콘: 진짜 로고를 베끼지 않은 숨숨폰용 그림
  const ICO_X = '<svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true"><text x="20" y="30.5" text-anchor="middle" font-size="30" font-weight="900" font-family="Pretendard, system-ui, sans-serif" fill="#fff">X</text></svg>';
  const ICO_IG = '<svg viewBox="0 0 40 40" width="44" height="44" aria-hidden="true"><rect x="9" y="7" width="22" height="26" rx="3" fill="#fff"/><rect x="12" y="10" width="16" height="14" rx="1.5" fill="#F6B39C"/><path d="M20 21.5s-4.2-2.6-4.2-5.2a2.2 2.2 0 0 1 4.2-.9 2.2 2.2 0 0 1 4.2.9c0 2.6-4.2 5.2-4.2 5.2z" fill="#fff"/></svg>';
  const APPS_ME = [['msgs', '메시지', '💬', '#7FC8A9'], ['contacts', '연락처', '👥', '#8FB7E8'], ['notes', '메모', '📝', '#F3D27A'], ['sns:chirp', 'X', ICO_X, '#2B2B2E'], ['sns:nyang', '인스타그램', ICO_IG, 'linear-gradient(135deg,#F7A07A,#E9739B 55%,#B27BD6)'], ['events', '일정', '📅', '#F29C7A'], ['gallery', '갤러리', '🖼️', '#B9A3E3'], ['weather', '날씨', '⛅', '#9DD3E8'], ['settings', '설정', '⚙️', '#B8AFA6']];
  const APPS_CHAR = [['msgs', '메시지', '💬', '#7FC8A9'], ['contacts', '연락처', '👥', '#8FB7E8'], ['notes', '비밀 일기', '📔', '#F3D27A'], ['sns:chirp', 'X', ICO_X, '#2B2B2E'], ['sns:nyang', '인스타그램', ICO_IG, 'linear-gradient(135deg,#F7A07A,#E9739B 55%,#B27BD6)'], ['weather', '날씨', '⛅', '#9DD3E8']];
  const head = (title, right = '') => `<header class="ph-head"><button class="ph-back" data-back aria-label="뒤로">‹</button><b>${title}</b><span class="ph-right">${right}</span></header>`;
  const spin = (t) => `<span class="ph-spin"></span> ${t}`;

  function screenHome() {
    const apps = isMe() ? APPS_ME : APPS_CHAR;
    const w = data.weather;
    const badge = (k) => (k === 'msgs' ? data.threads.reduce((a, t) => a + (isMe() ? t.unread : 0), 0) : k === 'events' ? data.events : 0);
    const chars = data.contacts.filter((c) => c.kind === 'char');
    return `<div class="ph-home">
      <div class="ph-who">${chars.length ? `<button class="ph-swap" data-swap>${isMe() ? `🔄 ${esc(chars.length === 1 ? chars[0].name : '캐릭터')} 폰 훔쳐보기` : '🔄 내 폰으로'}</button>` : ''}</div>
      <div class="ph-clock"><b>${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })}</b><span>${new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })}</span>
        ${w ? `<button class="ph-wmini" data-open="weather">${esc(w.emoji || '⛅')} ${esc(String(w.temp ?? ''))}° · ${esc(w.place || '')}</button>` : ''}</div>
      ${!isMe() ? `<div class="ph-spy">🔒 ${esc(ownerName())}의 폰을 몰래 보는 중</div>` : ''}
      <div class="ph-grid">${apps.map(([k, l, e, c]) => { const n = badge(k); return `<button class="ph-app" data-open="${k}"><span class="ph-ico" style="background:${c}">${e}${n ? `<i>${n}</i>` : ''}</span><span>${l}</span></button>`; }).join('')}</div>
    </div>`;
  }

  function screenMsgs() {
    const list = data.threads;
    const title = (t) => t.title || t.members.filter((m) => m !== owner).map(nm).join(', ');
    return `${head(isMe() ? '메시지' : `${esc(ownerName())}의 메시지`, isMe() ? '<button data-newthread aria-label="새 대화">＋</button>' : `<button data-peek ${busy ? 'disabled' : ''}>${busy === 'peek' ? spin('훔쳐보는 중') : '더 보기'}</button>`)}
      <div class="ph-body">${!isMe() && !list.length ? `<div class="ph-empty">${esc(ownerName())}의 폰에 아직 대화가 없어요.<br><button class="ph-btn" data-peek ${busy ? 'disabled' : ''}>${busy === 'peek' ? spin('훔쳐보는 중…') : '👀 몰래 들여다보기'}</button></div>` : ''}
      ${isMe() && !list.length ? '<div class="ph-empty">아직 대화가 없어요.<br>＋를 눌러 문자를 보내 보세요.</div>' : ''}
      <ul class="ph-list">${list.map((t) => { const others = t.members.filter((m) => m !== owner); return `<li><button data-thread="${t.id}">
        <span class="ph-avs">${others.slice(0, 2).map((m) => face(m)).join('')}</span>
        <div><b>${esc(title(t))}${others.length > 1 ? ` <small>${others.length + 1}</small>` : ''}</b><span>${t.last ? esc((t.last.kind === 'photo' ? '📷 사진' : t.last.kind === 'sticker' ? t.last.text : t.last.text).slice(0, 40)) : ''}</span></div>
        <em>${t.last ? ago(t.last.created_at) : ''}${isMe() && t.unread ? `<i>${t.unread}</i>` : ''}</em></button></li>`; }).join('')}</ul></div>`;
  }

  function screenThread() {
    const { thread: t, messages } = cache.thread || { thread: null, messages: [] };
    if (!t) return head('대화');
    const others = t.members.filter((m) => m !== owner);
    const group = others.length > 1;
    const canSend = isMe() && t.owner === 'me';
    let lastDay = '';
    const rows = messages.map((m, i) => {
      const mine = m.sender === owner;
      const prev = messages[i - 1];
      const day = new Date(m.created_at).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
      const sep = day !== lastDay ? `<div class="ph-day">${day}</div>` : ''; lastDay = day;
      const showName = !mine && (group || true) && (!prev || prev.sender !== m.sender || sep);
      const body = m.kind === 'photo' ? `<div class="ph-photo">📷<span>${esc(m.text)}</span></div>` : m.kind === 'sticker' ? `<div class="ph-sticker">${esc(m.text)}</div>` : `<div class="ph-bub">${esc(m.text)}</div>`;
      return `${sep}<div class="ph-row ${mine ? 'me' : ''}">${!mine ? (showName ? face(m.sender) : '<span class="ph-av sp"></span>') : ''}<div class="ph-col">${showName ? `<small>${esc(nm(m.sender))}</small>` : ''}<div class="ph-line">${body}<time>${hhmm(m.created_at)}</time></div></div></div>`;
    }).join('');
    return `${head(esc(t.title || others.map(nm).join(', ')), canSend ? `<button data-delthread="${t.id}" aria-label="대화방 지우기">🗑</button>` : '')}
      <div class="ph-body ph-chat" id="phChat">${rows || '<div class="ph-empty">첫 메시지를 보내 보세요.</div>'}${typing === t.id ? `<div class="ph-row"><span class="ph-av sp"></span><div class="ph-bub ph-typing"><i></i><i></i><i></i></div></div>` : ''}</div>
      ${canSend ? `<div class="ph-plus" id="phPlus" hidden><button data-photo>📷 사진</button>${['🐾', '😺', '🐶', '💗', '😭', '😤', '🥺', '👍', '🎉', '💤'].map((e) => `<button data-stk="${e}">${e}</button>`).join('')}</div>
        <form class="ph-compose" id="phForm"><button type="button" class="ph-pbtn" data-plus aria-label="더하기">＋</button><input id="phIn" placeholder="메시지" autocomplete="off"><button class="ph-send" aria-label="보내기">↑</button></form>`
        : `<div class="ph-ro">${t.owner === 'me' ? `🔒 ${esc(ownerName())}의 폰에서 보는 중이에요` : `🔒 ${esc(ownerName())}의 대화예요 · 몰래 보는 중`}</div>`}`;
  }

  function screenContacts() {
    const cs = data.contacts;
    return `${head('연락처', isMe() ? '<button data-addcontact aria-label="연락처 추가">＋</button>' : '')}
      <div class="ph-body">${isMe() ? `<button class="ph-btn wide" data-discover ${busy ? 'disabled' : ''}>${busy === 'discover' ? spin('이야기에서 찾는 중…') : '🔍 이야기 속 인물 찾아서 추가'}</button>` : ''}
      <ul class="ph-list">${cs.map((c) => `<li><button data-contact="${c.id}">${face(c.id)}<div><b>${esc(c.name)}${c.kind === 'char' ? ' <small>⭐</small>' : ''}</b><span>${esc(c.relation || (c.kind === 'char' ? '캐릭터' : ''))}</span></div></button></li>`).join('')}</ul></div>`;
  }
  function screenContact() {
    const c = contact(cur().id); if (!c) return head('연락처');
    return `${head(esc(c.name))}<div class="ph-body ph-card">
      <div class="ph-prof">${face(c.id, 'ph-av big')}<b>${esc(c.name)}</b><span>${esc(c.relation || (c.kind === 'char' ? '캐릭터' : ''))}</span></div>
      ${isMe() ? `<button class="ph-btn wide" data-dm="${c.id}">💬 메시지 보내기</button>` : ''}
      ${c.kind === 'char' && isMe() ? `<button class="ph-btn wide ghost" data-spy="${c.id}">👀 ${esc(c.name)} 폰 훔쳐보기</button>` : ''}
      ${isMe() ? `<label class="ph-f"><span>관계</span><input id="cRel" value="${esc(c.relation)}" placeholder="예: 직장 동료"></label>
        <label class="ph-f"><span>메모</span><textarea id="cBio" rows="4" placeholder="이 사람에 대해">${esc(c.bio)}</textarea></label>
        <div class="ph-acts"><button class="ph-btn" data-savecontact="${c.id}">저장</button>${c.kind === 'npc' ? `<button class="ph-btn ghost" data-delcontact="${c.id}">삭제</button>` : ''}</div>` : `<p class="ph-bio">${esc(c.bio || '')}</p>`}
    </div>`;
  }
  function screenPick() {
    const sel = cur().sel || [];
    return `${head('새 메시지', `<button data-startthread ${sel.length ? '' : 'disabled'}>시작</button>`)}<div class="ph-body">
      <p class="ph-hint">한 명이면 1:1, 여러 명이면 단톡방이에요.</p>
      <ul class="ph-list">${data.contacts.map((c) => `<li><button data-pickc="${c.id}" class="${sel.includes(c.id) ? 'on' : ''}">${face(c.id)}<div><b>${esc(c.name)}</b><span>${esc(c.relation || '')}</span></div><em>${sel.includes(c.id) ? '✔' : ''}</em></button></li>`).join('')}</ul>
      <label class="ph-f"><span>단톡방 이름 (선택)</span><input id="tTitle" placeholder="예: 설산 마을 모험대"></label></div>`;
  }

  function screenNotes() {
    const ns = cache.notes || [];
    return `${head(isMe() ? '메모' : `${esc(ownerName())}의 비밀 일기`, isMe() ? '<button data-newnote aria-label="새 메모">＋</button>' : '')}
      <div class="ph-body">${!isMe() ? `<button class="ph-btn wide" data-diary ${busy ? 'disabled' : ''}>${busy === 'diary' ? spin('몰래 읽는 중…') : '📔 최근 일기 훔쳐보기'}</button>` : ''}
      ${ns.length ? `<ul class="ph-notes">${ns.map((n) => `<li><button data-note="${n.id}"><b>${n.pinned ? '📌 ' : ''}${esc(n.title || '제목 없음')}</b><span>${esc(n.body.slice(0, 70))}</span><small>${new Date(n.updated_at).toLocaleDateString('ko-KR')}</small></button></li>`).join('')}</ul>` : `<div class="ph-empty">${isMe() ? '메모가 없어요.' : '아직 일기를 못 봤어요.'}</div>`}</div>`;
  }
  function screenNote() {
    const n = (cache.notes || []).find((x) => x.id === cur().id) || { id: '', title: '', body: '', pinned: false };
    if (!isMe()) return `${head(esc(n.title || '일기'))}<div class="ph-body ph-paper"><h3>${esc(n.title)}</h3><p>${esc(n.body).replace(/\n/g, '<br>')}</p></div>`;
    return `${head(n.id ? '메모' : '새 메모', '<button data-savenote>완료</button>')}<div class="ph-body ph-paper">
      <input id="nTitle" class="ph-ntitle" value="${esc(n.title)}" placeholder="제목"><textarea id="nBody" class="ph-nbody" placeholder="내용">${esc(n.body)}</textarea>
      <div class="ph-acts"><label><input type="checkbox" id="nPin" ${n.pinned ? 'checked' : ''}> 맨 위에 고정</label>${n.id ? `<button class="ph-btn ghost" data-delnote="${n.id}">삭제</button>` : ''}</div></div>`;
  }

  const SNS = { chirp: { name: 'X', color: '#2B2B2E' }, nyang: { name: '인스타그램', color: '#D86A8C' } };
  function postText(t, app) {
    const m = /^\s*\[사진:\s*([^\]]+)\]\s*/.exec(t);
    const body = esc(m ? t.slice(m[0].length) : t).replace(/(#[^\s#]+)/g, '<span class="ph-tag">$1</span>');
    return `${m ? `<div class="ph-pimg ${app}">📷<span>${esc(m[1])}</span></div>` : ''}<p>${body}</p>`;
  }
  function screenSns() {
    const app = cur().app; const A = SNS[app]; const posts = cache.sns || [];
    const open = cur().openPost;
    return `${head(`<span style="color:${A.color}">${A.name}</span>`, `<button data-snsrefresh ${busy ? 'disabled' : ''}>${busy === 'sns' ? spin('') : '↻'}</button>`)}
      <div class="ph-body ph-feed ${app}">
      ${isMe() ? `<form class="ph-write" id="snsForm"><input id="snsIn" placeholder="${app === 'nyang' ? '[사진: 설명] 글… 처럼 올려요' : '무슨 일이 있나요?'}"><button ${busy ? 'disabled' : ''}>${busy === 'post' ? spin('') : '올리기'}</button></form>` : ''}
      ${!posts.length ? `<div class="ph-empty">아직 게시물이 없어요.<br><button class="ph-btn" data-snsrefresh ${busy ? 'disabled' : ''}>${busy === 'sns' ? spin('불러오는 중…') : '피드 불러오기'}</button></div>` : ''}
      ${posts.map((p) => `<article class="ph-post">
        <div class="ph-ptop"><span class="ph-av" style="background:${p.mine ? '#D86A8C' : A.color}">${esc(p.author.slice(0, 1))}</span><b>${esc(p.author)}</b><small>${esc(p.handle)} · ${ago(p.created_at)}</small>${p.mine ? `<button class="ph-x" data-delpost="${p.id}" aria-label="삭제">×</button>` : ''}</div>
        ${postText(p.text, app)}
        <div class="ph-pact"><button data-like="${p.id}" class="${p.liked ? 'on' : ''}">${p.liked ? '♥' : '♡'} ${p.likes}</button><button data-openpost="${p.id}">💬 ${p.comments.length}</button></div>
        ${open === p.id ? `<div class="ph-cmts">${p.comments.map((c) => `<div class="ph-cmt ${c.mine ? 'me' : ''}"><b>${esc(c.author)}</b> ${esc(c.text)}</div>`).join('') || '<div class="ph-hint">댓글이 없어요.</div>'}
          ${isMe() ? `<form class="ph-write sm" data-cform="${p.id}"><input placeholder="댓글 달기"><button ${busy ? 'disabled' : ''}>${busy === `c${p.id}` ? spin('') : '달기'}</button></form>` : ''}</div>` : ''}
      </article>`).join('')}</div>`;
  }

  function screenEvents() {
    const evs = cache.events || [];
    return `${head('일정', '<button data-addevent aria-label="일정 추가">＋</button>')}<div class="ph-body">
      <button class="ph-btn wide" data-findevents ${busy ? 'disabled' : ''}>${busy === 'events' ? spin('약속 찾는 중…') : '🔍 이야기·문자에서 약속 찾기'}</button>
      ${cur().adding ? `<form class="ph-evform" id="evForm"><input id="evT" placeholder="일정 (예: 꽃집 앞에서 만나기)" required><input id="evW" placeholder="언제 (예: 토요일 오후 3시)"><button class="ph-btn">추가</button></form>` : ''}
      ${evs.length ? `<ul class="ph-evs">${evs.map((e) => `<li class="${e.done ? 'done' : ''}"><button data-evdone="${e.id}" aria-label="${e.done ? '안 끝남으로' : '끝남으로'}">${e.done ? '☑' : '☐'}</button><div><b>${esc(e.title)}</b><span>${esc(e.when_text || '때 미정')}${e.participants.length ? ` · ${esc(e.participants.join(', '))}` : ''}</span>${e.note ? `<small>${esc(e.note)}</small>` : ''}</div><button class="ph-x" data-delevent="${e.id}" aria-label="삭제">×</button></li>`).join('')}</ul>` : '<div class="ph-empty">잡힌 일정이 없어요.</div>'}</div>`;
  }
  function screenGallery() {
    const g = cache.gallery || { scenes: [], photos: [] };
    return `${head('갤러리')}<div class="ph-body">
      ${g.scenes.length ? `<div class="ph-sub">장면 그림</div><div class="ph-gal">${g.scenes.map((x) => `<a href="/api/scenes/${esc(x.id)}/image" target="_blank" rel="noopener"><img src="/api/scenes/${esc(x.id)}/image" loading="lazy" alt="${esc(x.caption)}"></a>`).join('')}</div>` : ''}
      ${g.photos.length ? `<div class="ph-sub">주고받은 사진</div><div class="ph-gal">${g.photos.map((x) => `<div class="ph-photo sq">📷<span>${esc(x.text)}</span><small>${esc(nm(x.sender))}</small></div>`).join('')}</div>` : ''}
      ${!g.scenes.length && !g.photos.length ? '<div class="ph-empty">아직 사진이 없어요.<br>채팅의 🎨 장면 그리기나 문자 사진이 여기 모여요.</div>' : ''}</div>`;
  }
  function screenWeather() {
    const w = data.weather;
    return `${head('날씨', `<button data-weather ${busy ? 'disabled' : ''}>${busy === 'weather' ? spin('') : '↻'}</button>`)}<div class="ph-body ph-wx">
      ${w ? `<div class="ph-wbig"><span>${esc(w.place || '')}</span><b>${esc(String(w.temp ?? ''))}°</b><em>${esc(w.emoji || '')} ${esc(w.sky || '')}</em>${w.feels ? `<small>${esc(w.feels)}</small>` : ''}</div>
        ${w.hourly?.length ? `<div class="ph-hours">${w.hourly.map((h) => `<div><small>${esc(h.t)}</small><span>${esc(h.emoji || '')}</span><b>${esc(String(h.temp ?? ''))}°</b></div>`).join('')}</div>` : ''}
        ${w.days?.length ? `<ul class="ph-days">${w.days.map((d) => `<li><span>${esc(d.d)}</span><span>${esc(d.emoji || '')}</span><b>${esc(String(d.hi ?? ''))}° / ${esc(String(d.lo ?? ''))}°</b></li>`).join('')}</ul>` : ''}
        ${w.note ? `<p class="ph-wnote">${esc(w.note)}</p>` : ''}`
        : `<div class="ph-empty">이야기 속 장소의 날씨를 불러올까요?<br><button class="ph-btn" data-weather ${busy ? 'disabled' : ''}>${busy === 'weather' ? spin('하늘 보는 중…') : '⛅ 날씨 보기'}</button></div>`}</div>`;
  }
  function screenSettings() {
    const c = data.config;
    const WP = [['cream', '크림'], ['pink', '분홍'], ['mint', '민트'], ['night', '밤']];
    return `${head('설정')}<div class="ph-body ph-card">
      <div class="ph-set"><div><b>이야기에 반영</b><small>최근 문자·내 SNS 글·잡힌 일정을 소설 채팅의 마지막 메시지 쪽에 짧게 붙여요 (캐시 안전). 캐릭터 폰 훔쳐본 내용은 반영하지 않아요.</small></div><button class="ph-sw" data-reflect aria-pressed="${!!c.reflect}" aria-label="이야기에 반영"></button></div>
      <div class="ph-sub">배경</div><div class="ph-wps">${WP.map(([k, l]) => `<button data-wp="${k}" class="wp-${k} ${c.wallpaper === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="ph-hint">숨숨폰의 문자·SNS·일기를 쓰는 비용은 영수증에 「숨숨폰」으로 남아요. 「설정 → 연결 → 보조 작업 연결」에서 싼 모델로 정할 수 있어요.</p></div>`;
  }

  // ---------- 그리기 ----------
  function draw() {
    if (!alive || !data) return;
    const c = cur();
    const sc = { home: screenHome, msgs: screenMsgs, thread: screenThread, contacts: screenContacts, contact: screenContact, pick: screenPick, notes: screenNotes, note: screenNote, sns: screenSns, events: screenEvents, gallery: screenGallery, weather: screenWeather, settings: screenSettings }[c.s] || screenHome;
    const keepIn = document.getElementById('phIn')?.value || '';
    const chatEl = document.getElementById('phChat'); const nearBottom = !chatEl || chatEl.scrollHeight - chatEl.scrollTop - chatEl.clientHeight < 80;
    root.innerHTML = `<div class="ph-stage"><a class="ph-exit" href="${esc(backHref)}">‹ 이야기로</a>
      <div class="ph-dev wp-${esc(data.config.wallpaper || 'cream')} ${isMe() ? '' : 'spy'}">
        <div class="ph-status"><span>${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })}</span><span>${isMe() ? '🐾 숨숨텔레콤' : `🔒 ${esc(ownerName())}`}</span><span>▮▮▮ 87%</span></div>
        <div class="ph-screen">${sc()}</div>
        <button class="ph-homebar" data-home aria-label="홈으로"></button>
      </div></div>`;
    const inp = document.getElementById('phIn'); if (inp && keepIn) inp.value = keepIn;
    const ch = document.getElementById('phChat'); if (ch && nearBottom) ch.scrollTop = ch.scrollHeight;
  }

  // ---------- 답장: 보내고 잠깐 기다렸다가 (여러 번 끊어 보내도 한 번에 답) ----------
  function scheduleReply(tid) {
    clearTimeout(replyTimer);
    replyTimer = setTimeout(async () => {
      typing = tid; draw();
      try { await api(`/api/phone/threads/${tid}/reply`, { method: 'POST' }); }
      catch (e) { toast(e.message); }
      typing = null;
      if (cur().s === 'thread' && cur().id === tid) await load(); else draw();
    }, 2200);
  }

  // ---------- 이벤트 ----------
  root.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('back' in d) { back(); return; }
    if ('home' in d) { stack.length = 1; await load(); return; }
    if ('swap' in d) { const chars = data.contacts.filter((c) => c.kind === 'char'); owner = isMe() ? chars[0].id : 'me'; stack.length = 1; await load(); return; }
    if (d.spy) { owner = d.spy; stack.length = 1; await load(); return; }
    if (d.open) { const [s, app] = d.open.split(':'); go(s, app ? { app } : {}); return; }
    if (d.thread) { go('thread', { id: d.thread }); return; }
    if ('newthread' in d) { go('pick', { sel: [] }); return; }
    if (d.pickc) { const sel = cur().sel; const i = sel.indexOf(d.pickc); if (i >= 0) sel.splice(i, 1); else sel.push(d.pickc); draw(); return; }
    if ('startthread' in d) { try { const t = await api(`/api/chats/${chatId}/phone/threads`, { method: 'POST', body: { members: cur().sel, title: document.getElementById('tTitle')?.value || '' } }); stack.pop(); go('thread', { id: t.id }); } catch (err) { toast(err.message); } return; }
    if (d.dm) { try { const t = await api(`/api/chats/${chatId}/phone/threads`, { method: 'POST', body: { members: [d.dm] } }); go('thread', { id: t.id }); } catch (err) { toast(err.message); } return; }
    if (d.delthread) { if (!confirm('이 대화방을 지울까요?')) return; await api(`/api/phone/threads/${d.delthread}`, { method: 'DELETE' }); back(); return; }
    if ('plus' in d) { const p = document.getElementById('phPlus'); p.hidden = !p.hidden; return; }
    if (d.stk) { await sendMsg(d.stk, 'sticker'); return; }
    if ('photo' in d) { const t = prompt('어떤 사진을 보낼까요? (사진 설명)'); if (t && t.trim()) await sendMsg(t.trim(), 'photo'); return; }
    if ('peek' in d) { busy = 'peek'; draw(); try { await api(`/api/chats/${chatId}/phone/peek`, { method: 'POST', body: { owner } }); busy = ''; await load(); } catch (err) { fail(err); } return; }
    if (d.contact) { go('contact', { id: d.contact }); return; }
    if ('addcontact' in d) { const n = prompt('이름'); if (!n || !n.trim()) return; const r = prompt('관계 (선택, 예: 동네 빵집 사장)') || ''; try { await api(`/api/chats/${chatId}/phone/contacts`, { method: 'POST', body: { name: n, relation: r } }); await load(); } catch (err) { toast(err.message); } return; }
    if ('discover' in d) { busy = 'discover'; draw(); try { const r = await api(`/api/chats/${chatId}/phone/contacts/discover`, { method: 'POST' }); busy = ''; toast(r.length ? `${r.length}명을 추가했어요.` : '새로 찾은 사람이 없어요.'); await load(); } catch (err) { fail(err); } return; }
    if (d.savecontact) { await api(`/api/phone/contacts/${d.savecontact}`, { method: 'PUT', body: { relation: document.getElementById('cRel').value, bio: document.getElementById('cBio').value } }); toast('저장했어요.'); await refresh(); draw(); return; }
    if (d.delcontact) { if (!confirm('이 연락처를 지울까요?')) return; await api(`/api/phone/contacts/${d.delcontact}`, { method: 'DELETE' }); back(); return; }
    if ('newnote' in d) { go('note', { id: '' }); return; }
    if (d.note) { go('note', { id: d.note }); return; }
    if ('savenote' in d) { const body = { title: document.getElementById('nTitle').value, body: document.getElementById('nBody').value, pinned: document.getElementById('nPin').checked }; const id = cur().id; if (id) await api(`/api/phone/notes/${id}`, { method: 'PUT', body }); else await api(`/api/chats/${chatId}/phone/notes`, { method: 'POST', body }); back(); return; }
    if (d.delnote) { if (!confirm('이 메모를 지울까요?')) return; await api(`/api/phone/notes/${d.delnote}`, { method: 'DELETE' }); back(); return; }
    if ('diary' in d) { busy = 'diary'; draw(); try { const n = await api(`/api/chats/${chatId}/phone/diary`, { method: 'POST', body: { owner } }); busy = ''; await load(); go('note', { id: n.id }); } catch (err) { fail(err); } return; }
    if ('snsrefresh' in d) { busy = 'sns'; draw(); try { cache.sns = await api(`/api/chats/${chatId}/phone/sns/${cur().app}/refresh`, { method: 'POST' }); busy = ''; draw(); } catch (err) { fail(err); } return; }
    if (d.like) { await api(`/api/phone/posts/${d.like}/like`, { method: 'POST' }); const p = cache.sns.find((x) => x.id === d.like); p.likes += p.liked ? -1 : 1; p.liked = !p.liked; draw(); return; }
    if (d.openpost) { cur().openPost = cur().openPost === d.openpost ? null : d.openpost; draw(); return; }
    if (d.delpost) { if (!confirm('이 게시물을 지울까요?')) return; await api(`/api/phone/posts/${d.delpost}`, { method: 'DELETE' }); cache.sns = cache.sns.filter((x) => x.id !== d.delpost); draw(); return; }
    if ('addevent' in d) { cur().adding = !cur().adding; draw(); document.getElementById('evT')?.focus(); return; }
    if ('findevents' in d) { busy = 'events'; draw(); try { const before = (cache.events || []).length; cache.events = await api(`/api/chats/${chatId}/phone/events/discover`, { method: 'POST' }); busy = ''; toast(cache.events.length > before ? `일정 ${cache.events.length - before}개를 찾았어요.` : '새로 찾은 약속이 없어요.'); draw(); } catch (err) { fail(err); } return; }
    if (d.evdone) { const ev = cache.events.find((x) => x.id === d.evdone); cache.events = await api(`/api/phone/events/${ev.id}`, { method: 'PUT', body: { ...ev, done: !ev.done } }); draw(); return; }
    if (d.delevent) { await api(`/api/phone/events/${d.delevent}`, { method: 'DELETE' }); cache.events = cache.events.filter((x) => x.id !== d.delevent); draw(); return; }
    if ('weather' in d) { busy = 'weather'; draw(); try { data.weather = await api(`/api/chats/${chatId}/phone/weather`, { method: 'POST' }); busy = ''; draw(); } catch (err) { fail(err); } return; }
    if ('reflect' in d) { data.config = await api(`/api/chats/${chatId}/phone/config`, { method: 'PUT', body: { ...data.config, reflect: !data.config.reflect } }); toast(data.config.reflect ? '폰 일이 이야기에 반영돼요.' : '반영을 껐어요.'); draw(); return; }
    if (d.wp) { data.config = await api(`/api/chats/${chatId}/phone/config`, { method: 'PUT', body: { ...data.config, wallpaper: d.wp } }); draw(); }
  };
  async function sendMsg(text, kind = 'text') {
    const tid = cur().id;
    try {
      const m = await api(`/api/phone/threads/${tid}/send`, { method: 'POST', body: { text, kind } });
      cache.thread.messages.push(m); draw(); scheduleReply(tid);
    } catch (err) { toast(err.message); }
  }
  root.onsubmit = async (e) => {
    e.preventDefault();
    if (e.target.id === 'phForm') { const inp = document.getElementById('phIn'); const t = inp.value.trim(); if (!t) return; inp.value = ''; await sendMsg(t); document.getElementById('phIn')?.focus(); return; }
    if (e.target.id === 'snsForm') { const t = document.getElementById('snsIn').value.trim(); if (!t) return; busy = 'post'; draw(); try { cache.sns = await api(`/api/chats/${chatId}/phone/sns/${cur().app}/post`, { method: 'POST', body: { text: t } }); busy = ''; draw(); } catch (err) { fail(err); } return; }
    if (e.target.dataset.cform) { const pid = e.target.dataset.cform; const t = e.target.querySelector('input').value.trim(); if (!t) return; busy = `c${pid}`; draw(); try { const p = await api(`/api/phone/posts/${pid}/comment`, { method: 'POST', body: { text: t } }); cache.sns = cache.sns.map((x) => (x.id === pid ? p : x)); busy = ''; draw(); } catch (err) { fail(err); } return; }
    if (e.target.id === 'evForm') { cache.events = await api(`/api/chats/${chatId}/phone/events`, { method: 'POST', body: { title: document.getElementById('evT').value, when_text: document.getElementById('evW').value } }); cur().adding = false; draw(); }
  };
  // 시계는 30초마다
  const clock = setInterval(() => { if (cur().s === 'home' && !document.activeElement?.closest?.('.ph-dev input,.ph-dev textarea')) draw(); }, 30000);
  load();
  return () => { alive = false; clearInterval(clock); clearTimeout(replyTimer); root.onclick = null; root.onsubmit = null; };
}
