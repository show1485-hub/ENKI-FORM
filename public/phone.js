// 숨숨폰: 이야기 속 휴대폰 (내 폰 + 캐릭터 폰 훔쳐보기)
// 메시지 · 연락처 · 메모 · X · 인스타그램 · 일정 · 갤러리 · 날씨 · 설정
import { ART, hashPick } from '/art.js';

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
  const face = (id, cls = 'ph-av') => {
    const c = id === 'me' ? { name: data.user_name, color: '#D86A8C' } : contact(id) || { name: '?', color: '#999' };
    if (c.has_avatar) return `<span class="${cls} img" style="background-image:url('/api/characters/${esc(c.character_id)}/avatar')"></span>`;
    if (id === 'me') return `<span class="${cls}" style="background:${c.color}">${esc((c.name || '?').slice(0, 1))}</span>`;
    return `<span class="${cls} px" style="background-color:${c.color || '#999'}33;background-image:url('${hashPick(ART.breeds, c.name)}')"></span>`;
  };
  const fail = (e) => { busy = ''; toast(e.message); draw(); };

  async function refresh() { data = await api(`/api/chats/${chatId}/phone?owner=${encodeURIComponent(owner)}`); }
  async function load() {
    const c = cur();
    try {
      if (!data || c.s === 'home' || c.s === 'msgs' || c.s === 'contacts') await refresh();
      if (c.s === 'thread') cache.thread = await api(`/api/phone/threads/${c.id}?read=${isMe() ? 1 : 0}`);
      if (c.s === 'notes') cache.notes = await api(`/api/chats/${chatId}/phone/notes?owner=${encodeURIComponent(owner)}`);
      if (c.s === 'sns') { cache.sns = await api(`/api/chats/${chatId}/phone/sns/${c.app}`); setTimeout(watchImages, 0); }
      if (c.s === 'events') cache.events = await api(`/api/chats/${chatId}/phone/events`);
      if (c.s === 'gallery') cache.gallery = await api(`/api/chats/${chatId}/phone/gallery`);
      if (c.s === 'browser') cache.browse = await api(`/api/chats/${chatId}/phone/browser?owner=${encodeURIComponent(owner)}`);
      if (c.s === 'tube' || c.s === 'music' || c.s === 'claude') cache[c.s] = await api(`/api/chats/${chatId}/phone/media/${c.s}?owner=${encodeURIComponent(owner)}`);
      if (LIFE.includes(c.s)) cache[c.s] = await api(`/api/chats/${chatId}/phone/media/${c.s}?owner=${encodeURIComponent(c.s === 'couple' ? 'shared' : owner)}`);
      if (c.s === 'home') { try { const h = await api(`/api/chats/${chatId}/phone/media/hobby?owner=${encodeURIComponent(owner)}`); cache.hobbyDef = h[0]?.data || null; } catch { cache.hobbyDef = null; } }
      if (c.s === 'dorder' && c.id) cache.media = await api(`/api/phone/media/${c.id}`);
      if ((c.s === 'video' || c.s === 'song' || c.s === 'cthread') && c.id) cache.media = await api(`/api/phone/media/${c.id}`);
      if (c.s === 'cthread' && !c.id) cache.media = null;
      if (c.s === 'web') { cache.web = await api(`/api/phone/browse/${c.id}`); if (cache.web.kind === 'search' && !cache.web.data.results) { busy = 'fill'; draw(); try { cache.web = await api(`/api/phone/browse/${c.id}/fill`, { method: 'POST' }); } catch (e) { toast(e.message); } busy = ''; } }
    } catch (e) { toast(e.message); }
    if (alive) draw();
  }

  // ---------- 화면 조각 ----------
  // X · 인스타그램 아이콘: 진짜 로고를 베끼지 않은 숨숨폰용 그림
  const ICO_X = '<svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true"><text x="20" y="30.5" text-anchor="middle" font-size="30" font-weight="900" font-family="Pretendard, system-ui, sans-serif" fill="#fff">X</text></svg>';
  const ICO_IG = '<svg viewBox="0 0 40 40" width="44" height="44" aria-hidden="true"><rect x="9" y="7" width="22" height="26" rx="3" fill="#fff"/><rect x="12" y="10" width="16" height="14" rx="1.5" fill="#F6B39C"/><path d="M20 21.5s-4.2-2.6-4.2-5.2a2.2 2.2 0 0 1 4.2-.9 2.2 2.2 0 0 1 4.2.9c0 2.6-4.2 5.2-4.2 5.2z" fill="#fff"/></svg>';
  const ICO_WEB = '<svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><circle cx="20" cy="20" r="12" fill="none" stroke="#fff" stroke-width="2.6"/><ellipse cx="20" cy="20" rx="5.5" ry="12" fill="none" stroke="#fff" stroke-width="2.2"/><path d="M8.5 16h23M8.5 24h23" stroke="#fff" stroke-width="2.2"/></svg>';
  const ICO_TUBE = '<svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true"><path d="M16 13.5v13l11-6.5z" fill="#fff"/></svg>';
  const ICO_MUSIC = '<svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true"><circle cx="20" cy="20" r="11" fill="none" stroke="#fff" stroke-width="2.6"/><path d="M17.5 15v10.5M17.5 15l6-1.6v8.6" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="15.8" cy="25.5" r="2.2" fill="#fff"/><circle cx="21.8" cy="22" r="2.2" fill="#fff"/></svg>';
  const ICO_CLAUDE = '<svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true"><g stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M20 9v22M9 20h22M12.5 12.5l15 15M27.5 12.5l-15 15"/></g><circle cx="20" cy="20" r="3.4" fill="#fff"/></svg>';
  const LIFE = ['map', 'couple', 'delivery', 'bank', 'shop', 'hobby'];
  const ICO_MAP = '<svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true"><path d="M20 30s-8-7.6-8-13a8 8 0 0 1 16 0c0 5.4-8 13-8 13z" fill="#fff"/><circle cx="20" cy="17" r="3.2" fill="#5BAE8C"/></svg>';
  const LIFE_APPS = (me) => [['map', '냥지도', ICO_MAP, '#5BAE8C'], ['couple', '우리사이', '💞', '#F3A3B5'], ['delivery', '배달숨족', '🛵', '#4FC1C0'], ['bank', '숨숨뱅크', '🏦', '#6C8FD6'], ['shop', '냥팡', '🛍️', '#F08A5D'], ['hobby', (cache.hobbyDef?.name || '취미'), (cache.hobbyDef?.icon || '⭐'), (cache.hobbyDef?.color || '#B7A6E0')]];
  const APPS_ME = [['msgs', '메시지', '💬', '#7FC8A9'], ['contacts', '연락처', '👥', '#8FB7E8'], ['notes', '메모', '📝', '#F3D27A'], ['sns:chirp', 'X', ICO_X, '#2B2B2E'], ['sns:nyang', '인스타그램', ICO_IG, 'linear-gradient(135deg,#F7A07A,#E9739B 55%,#B27BD6)'], ['browser', '브라우저', ICO_WEB, '#5FA8D8'], ['tube', '너튜브', ICO_TUBE, '#E8574F'], ['music', '너튜브 뮤직', ICO_MUSIC, '#3A3236'], ['claude', '클롸드', ICO_CLAUDE, '#D9825B'], ['events', '일정', '📅', '#F29C7A'], ['gallery', '갤러리', '🖼️', '#B9A3E3'], ['weather', '날씨', '⛅', '#9DD3E8'], ['settings', '설정', '⚙️', '#B8AFA6']];
  const APPS_CHAR = [['msgs', '메시지', '💬', '#7FC8A9'], ['contacts', '연락처', '👥', '#8FB7E8'], ['notes', '비밀 일기', '📔', '#F3D27A'], ['sns:chirp', 'X', ICO_X, '#2B2B2E'], ['sns:nyang', '인스타그램', ICO_IG, 'linear-gradient(135deg,#F7A07A,#E9739B 55%,#B27BD6)'], ['browser', '브라우저', ICO_WEB, '#5FA8D8'], ['tube', '너튜브', ICO_TUBE, '#E8574F'], ['music', '너튜브 뮤직', ICO_MUSIC, '#3A3236'], ['claude', '클롸드', ICO_CLAUDE, '#D9825B'], ['weather', '날씨', '⛅', '#9DD3E8']];
  const head = (title, right = '') => `<header class="ph-head"><button class="ph-back" data-back aria-label="뒤로">‹</button><b>${title}</b><span class="ph-right">${right}</span></header>`;
  const spin = (t) => `<span class="ph-spin"></span> ${t}`;

  function screenHome() {
    const base = isMe() ? APPS_ME : APPS_CHAR; const setI = base.findIndex((x) => x[0] === 'settings');
    const apps = setI >= 0 ? [...base.slice(0, setI), ...LIFE_APPS(isMe()), ...base.slice(setI)] : [...base, ...LIFE_APPS(isMe())];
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
  const SV = {
    heart: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 3c0 5.4-7.5 10-7.5 10z"/></svg>',
    heartOn: '<svg viewBox="0 0 24 24" width="24" height="24" fill="#ED4956" stroke="#ED4956" stroke-width="2" stroke-linejoin="round"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 3c0 5.4-7.5 10-7.5 10z"/></svg>',
    cmt: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>',
    send: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/></svg>',
    mark: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>',
    markOn: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>',
    rt: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h11v6M7 7l3-3M7 7l3 3M17 17H6v-6M17 17l-3 3M17 17l-3-3"/></svg>',
    views: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 20V12M10 20V6M15 20v-9M20 20V9"/></svg>',
    tick: '<svg viewBox="0 0 24 24" width="15" height="15" aria-label="인증됨"><circle cx="12" cy="12" r="10" fill="#8E3B5B"/><path d="m7.5 12.3 3 3 6-6.3" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    tickX: '<svg viewBox="0 0 24 24" width="16" height="16" aria-label="인증됨"><path d="M12 2.5l2.4 1.9 3-.3.9 2.9 2.6 1.5-.9 2.9.9 2.9-2.6 1.5-.9 2.9-3-.3L12 21.5l-2.4-1.9-3 .3-.9-2.9-2.6-1.5.9-2.9-.9-2.9 2.6-1.5.9-2.9 3 .3z" fill="#1D9BF0"/><path d="m8 12.2 2.7 2.7L16 9.6" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  const kn = (n) => { n = Number(n) || 0; if (n >= 1e8) return `${(n / 1e8).toFixed(1).replace(/\.0$/, '')}억`; if (n >= 1e4) return `${(n / 1e4).toFixed(1).replace(/\.0$/, '')}만`; return n.toLocaleString('ko-KR'); };
  const agoK = (t) => { const m = Math.round((Date.now() - t) / 60000); if (m < 1) return '방금 전'; if (m < 60) return `${m}분 전`; if (m < 1440) return `${Math.round(m / 60)}시간 전`; return `${Math.round(m / 1440)}일 전`; };
  const tagify = (t) => esc(t).replace(/(#[^\s#]+)/g, '<span class="ph-tag">$1</span>').replace(/(@[A-Za-z0-9_.]+)/g, '<span class="ph-tag">$1</span>');
  // 프사: 캐릭터는 캐릭터 사진, 나는 분홍, 나머지는 이름 첫 글자
  const snsFace = (who, cid, mine, cls) => {
    const ct = cid ? contact(cid) : null;
    if (ct?.has_avatar) return `<span class="${cls} img" style="background-image:url('/api/characters/${esc(ct.character_id)}/avatar')"></span>`;
    if (mine) return `<span class="${cls}" style="background:#D86A8C">${esc(String(data.user_name || '나').slice(0, 1))}</span>`;
    const hue = [...String(who || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
    return `<span class="${cls} px" style="background-color:hsl(${hue} 45% 90%);background-image:url('${hashPick(ART.breeds, who)}')"></span>`;
  };
  const ko = (orig, k) => (k && k.trim() && k.trim() !== String(orig).trim() ? `<div class="sn-ko">${esc(k)}</div>` : '');
  function postImg(p) {
    if (p.image_status === 'done') return `<img src="/api/phone/posts/${esc(p.id)}/image" alt="${esc(p.image_desc)}" loading="lazy">`;
    if (p.image_status === 'pending') return `<div class="sn-wait"><span class="ph-spin"></span> 사진 그리는 중…<small>${esc(p.image_desc)}</small></div>`;
    if (p.image_status === 'error') return `<div class="sn-desc">📷<span>${esc(p.image_desc)}</span><button class="ph-btn ghost" data-imgretry="${esc(p.id)}">다시 그리기</button><small>${esc(p.image_err)}</small></div>`;
    return p.image_desc ? `<div class="sn-desc">📷<span>${esc(p.image_desc)}</span></div>` : '';
  }
  function igPost(p, open) {
    const h = p.handle || p.author;
    return `<article class="ig">
      <div class="ig-top">${snsFace(h, p.author_cid, p.mine, 'ig-av')}<div><b>${esc(h)}${p.verified ? ` ${SV.tick}` : ''}</b>${p.location ? `<small>${esc(p.location)}</small>` : ''}</div>${p.mine ? `<button class="ph-x" data-delpost="${p.id}" aria-label="게시물 지우기">⋯</button>` : '<span class="ig-dots">⋯</span>'}</div>
      ${p.image_desc || p.image_status ? `<div class="ig-img">${postImg(p)}</div>` : ''}
      <div class="ig-acts"><button data-like="${p.id}" aria-label="좋아요">${p.liked ? SV.heartOn : SV.heart}</button><button data-openpost="${p.id}" aria-label="댓글">${SV.cmt}</button><span>${SV.send}</span><button data-savepost="${p.id}" class="ig-mark" aria-label="저장">${p.saved ? SV.markOn : SV.mark}</button></div>
      <b class="ig-likes">좋아요 ${kn(p.likes)}개</b>
      <div class="ig-cap"><b>${esc(h)}</b> ${tagify(p.text)}</div>${ko(p.text, p.text_ko)}
      ${p.comments_total || p.comments.length ? `<button class="ig-cc" data-openpost="${p.id}">댓글 ${kn(Math.max(p.comments_total, p.comments.length))}개${open === p.id ? '' : ' 모두 보기'}</button>` : ''}
      ${open === p.id ? `<div class="ig-cmts">${p.comments.map((c) => `<div class="ig-c">${snsFace(c.handle || c.author, c.author_cid, c.mine, 'ig-cav')}<div><b>${esc(c.handle || c.author)}</b> <small>${agoK(c.created_at)}</small><p>${tagify(c.text)}</p>${ko(c.text, c.text_ko)}</div><span class="ig-cl">♡<small>${kn(c.likes)}</small></span></div>`).join('')}
        ${isMe() ? `<form class="ph-write sm" data-cform="${p.id}"><input placeholder="댓글 달기…"><button ${busy ? 'disabled' : ''}>${busy === `c${p.id}` ? spin('') : '게시'}</button></form>` : ''}</div>` : ''}
      <small class="ig-time">${agoK(p.created_at)}</small></article>`;
  }
  function xPost(p, open) {
    const h = p.handle || p.author;
    return `<article class="xp">${snsFace(h, p.author_cid, p.mine, 'xp-av')}<div class="xp-main">
      <div class="xp-top"><b>${esc(p.author)}</b>${p.verified ? SV.tickX : ''}<span>@${esc(h)} · ${ago(p.created_at)}</span>${p.mine ? `<button class="ph-x" data-delpost="${p.id}" aria-label="게시물 지우기">⋯</button>` : ''}</div>
      <div class="xp-text">${tagify(p.text)}</div>${ko(p.text, p.text_ko)}
      ${p.image_desc || p.image_status ? `<div class="xp-img">${postImg(p)}</div>` : ''}
      <div class="xp-acts"><button data-openpost="${p.id}">${SV.cmt.replace(/24/g, '19')} ${kn(Math.max(p.comments_total, p.comments.length))}</button><span>${SV.rt} ${kn(p.shares)}</span><button data-like="${p.id}" class="${p.liked ? 'on' : ''}">${(p.liked ? SV.heartOn : SV.heart).replace(/24/g, '19')} ${kn(p.likes)}</button><span>${SV.views} ${kn(p.views)}</span><button data-savepost="${p.id}">${(p.saved ? SV.markOn : SV.mark).replace(/24/g, '19')}</button></div>
      ${open === p.id ? `<div class="xp-replies">${p.comments.map((c) => `<div class="xp-r">${snsFace(c.handle || c.author, c.author_cid, c.mine, 'xp-rav')}<div><div class="xp-top"><b>${esc(c.author)}</b><span>@${esc(c.handle || c.author)} · ${ago(c.created_at)}</span></div><p>${tagify(c.text)}</p>${ko(c.text, c.text_ko)}<small>♡ ${kn(c.likes)}</small></div></div>`).join('')}
        ${isMe() ? `<form class="ph-write sm" data-cform="${p.id}"><input placeholder="답글 게시하기"><button ${busy ? 'disabled' : ''}>${busy === `c${p.id}` ? spin('') : '답글'}</button></form>` : ''}</div>` : ''}
    </div></article>`;
  }
  function screenSns() {
    const app = cur().app; const A = SNS[app]; const posts = cache.sns || [];
    const open = cur().openPost;
    const chars = data.contacts.filter((c) => c.kind === 'char');
    const who = isMe() ? chars : chars.filter((c) => c.id === owner);
    return `${head(`<span class="sn-title ${app}">${A.name}</span>`, `<button data-snsrefresh ${busy ? 'disabled' : ''} aria-label="피드 새로 고침">${busy === 'sns' ? spin('') : '↻'}</button>`)}
      <div class="ph-body ph-feed ${app}">
      ${isMe() ? `<form class="sn-write" id="snsForm"><textarea id="snsIn" rows="2" placeholder="${app === 'nyang' ? '문구를 입력하세요…' : '무슨 일이 일어나고 있나요?'}"></textarea>
        <div><input id="snsPh" placeholder="📷 사진 설명 (선택)${data.nai ? ' — NAI가 그려요' : ''}"><button ${busy ? 'disabled' : ''}>${busy === 'post' ? spin('') : app === 'nyang' ? '공유' : '게시하기'}</button></div></form>` : ''}
      ${who.length ? `<div class="sn-chips">${who.map((c) => `<button data-charpost="${c.id}" ${busy ? 'disabled' : ''}>${busy === `cp${c.id}` ? spin('') : '✍️'} ${esc(c.name)} 새 게시물</button>`).join('')}</div>` : ''}
      ${!data.nai ? '<p class="ph-hint">💡 「설정 → 연결 → 장면 이미지」에 NAI 토큰을 넣으면 게시물 사진을 진짜로 그려요.</p>' : ''}
      ${!posts.length ? `<div class="ph-empty">아직 게시물이 없어요.<br><button class="ph-btn" data-snsrefresh ${busy ? 'disabled' : ''}>${busy === 'sns' ? spin('불러오는 중…') : '피드 불러오기'}</button></div>` : ''}
      ${posts.map((p) => (app === 'nyang' ? igPost(p, open) : xPost(p, open))).join('')}</div>`;
  }

  // ---------- 브라우저 ----------
  const KIND = { news: '📰', wiki: '📚', forum: '💬', blog: '✏️', shop: '🛍️', video: '▶️', etc: '🔗' };
  const searchBar = (q = '') => `<form class="wb-bar" id="wbForm"><span>🔍</span><input id="wbQ" value="${esc(q)}" placeholder="${isMe() ? '검색어 또는 주소' : `${esc(ownerName())}의 브라우저`}" ${isMe() ? '' : 'disabled'} autocomplete="off"></form>`;
  // ---------- 너튜브 ----------
  // 썸네일은 숨숨집 그림으로: 수채화 고양이·픽셀 장면은 화면을 꽉 채우고, 스티커는 파스텔 바탕 위에서 살랑살랑 (움짤 느낌)
  const PASTEL = ['#F6D9C9', '#E9DCF3', '#D8EBDF', '#F8E6B8', '#D9E6F5', '#F5D3DC', '#E5E0D3'];
  const ANIM = ['bob', 'sway', 'hop', 'zoom'];
  function thumbArt(key) {
    const k = String(key || '');
    const pool = hashPick([0, 0, 1, 2, 2, 2], k + '#');
    if (pool === 0) return { cls: 'cover', img: hashPick(ART.wide, k), bg: '#3b3340', anim: 'kb' };
    if (pool === 1) return { cls: 'cover px', img: hashPick(ART.scenes, k), bg: '#3b3340', anim: 'kb' };
    return { cls: 'sticker', img: hashPick([...ART.pets, ...ART.hideouts, ...ART.pairs], k), bg: hashPick(PASTEL, k + '!'), anim: hashPick(ANIM, k + '~') };
  }
  const thumbHtml = (v, extraCls = '') => { const t = thumbArt(v.title + v.channel); return `<div class="yt-thumb ${t.cls} ${extraCls}" style="background:${t.bg}"><img class="a-${t.anim}" src="${t.img}" alt="" loading="lazy"><span>${esc(v.thumb || '')}</span>${v.dur ? `<em>${esc(v.dur)}</em>` : ''}</div>`; };
  const vidCard = (v, attr, extra = '') => `<button class="yt-card" ${attr} ${busy ? 'disabled' : ''}>${thumbHtml(v)}<div class="yt-meta"><b>${esc(v.title)}</b><small>${esc(v.channel)}${v.views ? ` · ${esc(v.views)}` : ''}${v.ago ? ` · ${esc(v.ago)}` : ''}${extra}</small></div></button>`;
  function screenTube() {
    const list = cache.tube || [];
    if (!isMe()) {
      const w = list.filter((m) => m.kind === 'watched');
      return `${head(`${esc(ownerName())}의 너튜브`)}<div class="ph-body yt">
        <button class="ph-btn wide" data-mpeek ${busy ? 'disabled' : ''}>${busy === 'mpeek' ? spin('몰래 보는 중…') : '👀 시청 기록 훔쳐보기'}</button>
        ${w.length ? `<div class="ph-sub">시청 기록</div>${w.map((m) => vidCard(m.data.video, `data-vopen="${m.id}"`, `${m.data.times > 1 ? ` · <b class="yt-rep">${m.data.times}번 봄</b>` : ''} · ${ago(m.created_at)}`)).join('')}` : '<div class="ph-empty">아직 기록을 못 봤어요.</div>'}</div>`;
    }
    const sel = list.find((m) => m.id === cur().mid) || list.find((m) => m.kind === 'feed' || m.kind === 'search');
    const seen = list.filter((m) => m.kind === 'video').slice(0, 6);
    return `${head('너튜브', list.length ? '<button data-mclear aria-label="기록 지우기">🗑</button>' : '')}<div class="ph-body yt">
      <form class="wb-bar" id="ytForm"><span>🔍</span><input id="ytQ" placeholder="너튜브 검색" autocomplete="off" value="${esc(sel?.kind === 'search' ? sel.title : '')}"></form>
      <button class="ph-btn wide" data-mfeed ${busy ? 'disabled' : ''}>${busy === 'mfeed' ? spin('불러오는 중…') : '🏠 홈 추천 새로 불러오기'}</button>
      ${busy === 'msearch' ? `<div class="ph-empty">${spin('검색하는 중…')}</div>` : ''}
      ${sel ? `<div class="ph-sub">${sel.kind === 'search' ? `「${esc(sel.title)}」 검색 결과` : '홈 추천'}</div>${sel.data.videos.map((v, i) => vidCard(v, `data-vpick="${sel.id}:${i}"`)).join('')}` : '<div class="ph-empty">세계관 속 너튜브예요.<br>추천을 불러오거나 검색해 보세요.</div>'}
      ${seen.length ? `<div class="ph-sub">최근 본 영상</div>${seen.map((m) => vidCard(m.data.video, `data-vopen="${m.id}"`)).join('')}` : ''}</div>`;
  }
  function screenVideo() {
    const m = cache.media; if (!m) return head('너튜브');
    const d = m.data; const v = d.video || {};
    if (!d.desc && !d.comments) return `${head('너튜브')}<div class="ph-body yt"><div class="yt-player">${thumbHtml({ ...v, dur: '' }, 'in-player')}<b class="yt-play">▶</b></div><h3 class="yt-title">${esc(v.title)}</h3><div class="ph-empty">${busy === 'vopen' ? spin('영상 불러오는 중…') : `<button class="ph-btn" data-vload>▶ 영상 보기</button>`}</div></div>`;
    return `${head('너튜브')}<div class="ph-body yt">
      <div class="yt-player">${thumbHtml({ ...v, dur: '' }, 'in-player playing')}${v.dur ? `<em class="yt-time">0:42 / ${esc(v.dur)}</em><i class="yt-prog"></i>` : ''}</div>
      <h3 class="yt-title">${esc(v.title)}</h3><div class="yt-sub">${esc(v.views || '')}${v.ago ? ` · ${esc(v.ago)}` : ''}</div>
      <div class="yt-ch"><span class="yt-av">${esc((v.channel || '?')[0])}</span><div><b>${esc(v.channel)}</b><small>${esc(d.subs || '')}</small></div><em>구독</em></div>
      <div class="yt-pills"><span>👍 ${esc(d.likes || '')}</span><span>↗ 공유</span><span>⬇ 저장</span></div>
      ${d.desc ? `<div class="yt-desc">${esc(d.desc)}</div>` : ''}
      ${d.scenes?.length ? `<div class="ph-sub">영상 속 장면</div><ol class="yt-scenes">${d.scenes.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
      ${d.comments?.length ? `<div class="ph-sub">댓글 ${d.comments.length}</div>${d.comments.map((c) => `<div class="yt-cmt"><span class="yt-av sm">${esc((c.author || '?')[0])}</span><div><b>@${esc(c.author)}</b><p>${esc(c.text)}</p><small>👍 ${kn(c.likes)}</small></div></div>`).join('')}` : ''}
      ${d.next?.length && isMe() ? `<div class="ph-sub">다음 동영상</div>${d.next.map((x, i) => vidCard(x, `data-vnext="${i}"`)).join('')}` : ''}
      ${busy === 'vopen' ? `<div class="ph-empty">${spin('영상 불러오는 중…')}</div>` : ''}</div>`;
  }
  // ---------- 너튜브 뮤직 ----------
  const coverOf = (key) => `<img src="${hashPick([...ART.pets, ...ART.hideouts], key)}" alt="" loading="lazy">`;
  const trk = (t, attr, extra = '') => `<button class="ym-trk" ${attr} ${busy ? 'disabled' : ''}><span class="ym-art" style="background:${hashPick(PASTEL, t.title + t.artist)}">${coverOf(t.title + t.artist)}</span><div><b>${esc(t.title)}</b><small>${esc(t.artist)}${t.mood ? ` · ${esc(t.mood)}` : ''}${extra}</small></div><em>${esc(t.dur || '')}</em></button>`;
  function screenMusic() {
    const list = cache.music || [];
    const lists = list.filter((m) => m.kind === 'list'); const played = list.filter((m) => m.kind === 'played'); const songs = list.filter((m) => m.kind === 'song').slice(0, 5);
    const sel = lists.find((m) => m.id === cur().mid) || lists[0];
    return `${head(isMe() ? '너튜브 뮤직' : `${esc(ownerName())}의 뮤직`, isMe() && list.length ? '<button data-mclear aria-label="기록 지우기">🗑</button>' : '')}<div class="ph-body ym">
      ${isMe() ? `<form class="wb-bar" id="ymForm"><span>🔍</span><input id="ymQ" placeholder="노래·가수·분위기 검색" autocomplete="off"></form>
        <button class="ph-btn wide" data-mfeed ${busy ? 'disabled' : ''}>${busy === 'mfeed' ? spin('고르는 중…') : '🎧 지금 어울리는 플레이리스트'}</button>`
        : `<button class="ph-btn wide" data-mpeek ${busy ? 'disabled' : ''}>${busy === 'mpeek' ? spin('몰래 보는 중…') : '👀 재생 기록 훔쳐보기'}</button>`}
      ${busy === 'msearch' ? `<div class="ph-empty">${spin('찾는 중…')}</div>` : ''}
      ${lists.length > 1 ? `<div class="ym-chips">${lists.slice(0, 8).map((m) => `<button data-mlist="${m.id}" class="${m.id === sel?.id ? 'on' : ''}">${m.data.own ? '📁 ' : ''}${esc(m.title)}</button>`).join('')}</div>` : ''}
      ${sel ? `<div class="ym-head"><span class="ym-cover" style="background:${hashPick(PASTEL, sel.title)}">${coverOf(sel.title)}</span><div><b>${esc(sel.title)}</b><small>${sel.data.own ? `${esc(ownerName())}이 만든 플레이리스트` : '추천'} · ${sel.data.tracks.length}곡</small></div></div>${sel.data.tracks.map((t, i) => trk(t, `data-tpick="${sel.id}:${i}"`)).join('')}` : ''}
      ${played.length ? `<div class="ph-sub">최근 재생</div>${played.map((m) => trk(m.data.track, `data-tpick="p:${m.id}"`, `${m.data.plays > 1 ? ` · <b class="yt-rep">${m.data.plays}회 재생</b>` : ''} · ${ago(m.created_at)}`)).join('')}` : ''}
      ${songs.length ? `<div class="ph-sub">최근 들은 곡</div>${songs.map((m) => trk(m.data.track, `data-sopen="${m.id}"`)).join('')}` : ''}
      ${!list.length && !busy ? `<div class="ph-empty">${isMe() ? '세계관 속 노래를 들어 보세요.' : '아직 기록을 못 봤어요.'}</div>` : ''}</div>`;
  }
  function screenSong() {
    const m = cache.media; if (!m) return head('재생 중');
    const t = m.data.track || {};
    return `${head('재생 중')}<div class="ph-body ym ym-now">
      <div class="ym-disc" style="background:${hashPick(PASTEL, t.title + t.artist)}">${coverOf(t.title + t.artist)}</div>
      <h3>${esc(t.title)}</h3><div class="ym-artist">${esc(t.artist)}</div>
      <div class="ym-bar"><i></i></div><div class="ym-time"><span>0:42</span><span>${esc(t.dur || '')}</span></div>
      <div class="ym-ctrl"><span>⏮</span><b>⏸</b><span>⏭</span></div>
      ${m.data.about ? `<div class="ym-about">${esc(m.data.about)}</div>` : ''}
      ${m.data.lyrics?.length ? `<div class="ph-sub">가사</div><div class="ym-lyr">${m.data.lyrics.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : ''}</div>`;
  }
  // ---------- 클롸드 ----------
  function screenClaude() {
    const list = cache.claude || [];
    return `${head(isMe() ? '클롸드' : `${esc(ownerName())}의 클롸드`, isMe() && list.length ? '<button data-mclear aria-label="기록 지우기">🗑</button>' : '')}<div class="ph-body cl">
      <div class="cl-hero">${ICO_CLAUDE.replace('#fff', '#D9825B').replace('#fff', '#D9825B').replace('width="38" height="38"', 'width="46" height="46"')}<b>${isMe() ? '무엇을 도와드릴까요?' : '대화 기록'}</b></div>
      ${isMe() ? '<button class="ph-btn wide" data-cnew>✏️ 새 대화</button>' : `<button class="ph-btn wide" data-mpeek ${busy ? 'disabled' : ''}>${busy === 'mpeek' ? spin('몰래 보는 중…') : '👀 대화 기록 훔쳐보기'}</button>`}
      ${list.length ? `<div class="ph-sub">최근 대화</div><ul class="wb-hist">${list.map((m) => `<li><button data-copen="${m.id}"><span>💬</span><div><b>${esc(m.title)}</b><small>${esc((m.data.msgs || []).find((x) => x.role === 'ai')?.text?.slice(0, 40) || '')}</small></div><em>${ago(m.created_at)}</em></button></li>`).join('')}</ul>` : `<div class="ph-empty">${isMe() ? '세계관 속 AI 비서예요. 뭐든 물어보세요.' : '아직 기록을 못 봤어요.'}</div>`}</div>`;
  }
  function screenCThread() {
    const m = cache.media; const msgs = m?.data?.msgs || [];
    return `${head(esc(m?.title || '새 대화'))}<div class="ph-body cl cl-chat" id="phChat">
      ${msgs.map((x) => `<div class="cl-msg ${x.role === 'user' ? 'me' : 'ai'}">${x.role === 'ai' ? '<span class="cl-dot">✳</span>' : ''}<div>${esc(x.text).replace(/\n/g, '<br>')}</div></div>`).join('') || '<div class="ph-empty">무엇이든 물어보세요.</div>'}
      ${busy === 'csend' ? `<div class="cl-msg ai"><span class="cl-dot">✳</span><div>${spin('생각하는 중…')}</div></div>` : ''}</div>
      ${isMe() ? `<form class="ph-compose" id="clForm"><input id="clIn" placeholder="클롸드에게 물어보기" autocomplete="off" ${busy ? 'disabled' : ''}><button class="ph-send" aria-label="보내기">↑</button></form>` : ''}`;
  }

  // ---------- 생활 앱 공통 ----------
  const lifeGo = async (app, mode = 'feed', q = '', extra = null, label = '불러오는 중…') => {
    busy = `life-${mode}`; draw();
    try { const r = await api(`/api/chats/${chatId}/phone/life/${app}`, { method: 'POST', body: { owner, mode, q, extra } }); busy = ''; await load(); return r; } catch (err) { fail(err); return null; }
  };
  const lbtn = (mode, label, cls = '') => `<button class="ph-btn wide ${cls}" data-life="${mode}" ${busy ? 'disabled' : ''}>${busy === `life-${mode}` ? spin('불러오는 중…') : label}</button>`;
  const latest = (list, kinds) => list.find((m) => kinds.includes(m.kind));
  const stick = (key, size = 44) => `<span class="lf-st" style="background:${hashPick(PASTEL, key + '!')};width:${size}px;height:${size}px"><img src="${hashPick([...ART.pets, ...ART.hideouts], key)}" alt=""></span>`;
  // 냥지도
  function screenMap() {
    const list = cache.map || []; const route = isMe() ? latest(list, ['route']) : null; const tl = latest(list, isMe() ? ['feed'] : ['peek']);
    return `${head(isMe() ? '냥지도' : `${esc(ownerName())}의 냥지도`)}<div class="ph-body lf map">
      <div class="mp-hero"><span class="mp-pin">📍</span></div>
      ${isMe() ? `<form class="wb-bar" id="mapForm"><span>🔎</span><input id="mapQ" placeholder="어디로 갈까요?" autocomplete="off"></form>${busy === 'life-route' ? `<div class="ph-empty">${spin('길 찾는 중…')}</div>` : ''}` : ''}
      ${route ? `<div class="mp-route"><div class="mp-ft"><b>${esc(route.data.from || '현재 위치')}</b><span>→</span><b>${esc(route.data.to)}</b></div>
        <div class="mp-modes">${route.data.modes.map((m, i) => `<span class="${i ? '' : 'on'}"><b>${esc(m.mode)}</b>${esc(m.time)}<small>${esc(m.dist)}</small></span>`).join('')}</div>
        ${route.data.about ? `<p class="mp-about">${esc(route.data.about)}</p>` : ''}
        <ol class="mp-steps">${route.data.steps.map((x) => `<li><span>${esc(x.text)}</span><em>${esc(x.time)}</em></li>`).join('')}</ol></div>` : ''}
      ${lbtn('feed', isMe() ? '🧭 오늘 내 동선 보기' : '👀 위치 기록 훔쳐보기')}
      ${tl ? `<div class="ph-sub">${isMe() ? '오늘 동선' : '오늘 다닌 곳'}</div><ul class="mp-tl">${tl.data.timeline.map((x) => `<li><em>${esc(x.time)}</em><div><b>${esc(x.place)}</b>${x.stay ? `<small>${esc(x.stay)} 머묾</small>` : ''}${x.note ? `<p>${esc(x.note)}</p>` : ''}</div></li>`).join('')}</ul>
        ${tl.data.nearby?.length ? `<div class="ph-sub">근처</div><div class="mp-near">${tl.data.nearby.map((x) => `<span><b>${esc(x.name)}</b><small>${esc(x.kind)} · ${esc(x.dist)}</small></span>`).join('')}</div>` : ''}` : ''}</div>`;
  }
  // 우리사이
  function screenCouple() {
    const cur0 = (cache.couple || [])[0]; const d = cur0?.data;
    return `${head('우리사이')}<div class="ph-body lf cp">
      ${d ? `<div class="cp-hero"><div class="cp-names">${esc(d.names)}</div><div class="cp-dday">${esc(d.dday)}</div><div class="cp-hearts">💗</div></div>
        ${d.anniv.length ? `<div class="ph-sub">기념일</div><div class="cp-anniv">${d.anniv.map((a) => `<span><b>${esc(a.title)}</b><small>${esc(a.date)}</small><em>${esc(a.dday)}</em></span>`).join('')}</div>` : ''}
        ${d.question?.q ? `<div class="cp-q"><div class="cp-qt">💌 오늘의 질문</div><b>${esc(d.question.q)}</b>
          <div class="cp-a"><span>${esc(ctxName())}</span><p>${esc(d.question.theirs)}</p></div>
          ${d.question.mine ? `<div class="cp-a me"><span>나</span><p>${esc(d.question.mine)}</p></div>${d.question.reply ? `<div class="cp-a"><span>${esc(ctxName())}</span><p>${esc(d.question.reply)}</p></div>` : ''}`
            : isMe() ? `<form class="ph-compose cp-form" id="cpForm"><input id="cpIn" placeholder="내 답 적기" autocomplete="off" ${busy ? 'disabled' : ''}><button class="ph-send" aria-label="답하기">↑</button></form>${busy === 'life-answer' ? spin('보내는 중…') : ''}` : '<p class="cp-wait">아직 내 답을 안 적었어요</p>'}</div>` : ''}
        ${d.memos.length ? `<div class="ph-sub">함께 쓴 메모</div>${d.memos.map((m) => `<div class="cp-memo"><b>${esc(m.who)}</b><p>${esc(m.text)}</p><small>${ago(m.at)}</small></div>`).join('')}` : ''}
        ${d.album.length ? `<div class="ph-sub">우리 앨범</div><div class="cp-album">${d.album.map((a) => `<div>${stick(a.desc, 64)}<p>${esc(a.desc)}</p><small>${esc(a.date)}</small></div>`).join('')}</div>` : ''}`
      : '<div class="ph-empty">둘만 쓰는 커플앱이에요.<br>아직 관계가 애매하면 그에 맞게 만들어져요.</div>'}
      ${lbtn('feed', d ? '💞 새로 불러오기' : '💞 우리사이 열기')}</div>`;
  }
  const ctxName = () => (data.contacts.find((c) => c.kind === 'char')?.name || '상대');
  // 배달숨족
  function screenDelivery() {
    const list = cache.delivery || [];
    if (!isMe()) {
      const pk = latest(list, ['peek']);
      return `${head(`${esc(ownerName())}의 배달숨족`)}<div class="ph-body lf dl">${lbtn('feed', '👀 주문 내역 훔쳐보기')}
        ${pk ? pk.data.orders.map((o) => `<div class="dl-order">${stick(o.store)}<div><b>${esc(o.store)}</b><p>${esc(o.items)}</p><small>${esc(o.total)} · ${ago(o.at)} 전</small>${o.note ? `<em>요청: ${esc(o.note)}</em>` : ''}</div></div>`).join('') : '<div class="ph-empty">아직 기록을 못 봤어요.</div>'}</div>`;
    }
    const sel = list.find((m) => m.id === cur().mid) || latest(list, ['feed', 'search']); const orders = list.filter((m) => m.kind === 'order').slice(0, 4);
    return `${head('배달숨족')}<div class="ph-body lf dl">
      <form class="wb-bar" id="dlForm"><span>🔎</span><input id="dlQ" placeholder="뭐 먹지? (치킨, 딤섬, 야식…)" autocomplete="off"></form>
      ${lbtn('feed', '🍱 지금 먹기 좋은 가게')}
      ${busy === 'life-search' ? `<div class="ph-empty">${spin('찾는 중…')}</div>` : ''}
      ${orders.length ? `<div class="ph-sub">주문 중 · 최근 주문</div>${orders.map((m) => `<button class="dl-order" data-dorder="${m.id}">${stick(m.data.store)}<div><b>${esc(m.data.store)}</b><p>${esc(m.data.items.map((x) => x.name).join(', '))}</p><small>${esc(m.data.total)} · ${esc(m.data.steps.find((x) => !x.done)?.label || '배달 완료')}</small></div></button>`).join('')}` : ''}
      ${sel ? `<div class="ph-sub">${sel.kind === 'search' ? `「${esc(sel.title)}」` : '추천 가게'}</div>${sel.data.stores.map((x, i) => `<button class="dl-store" data-dstore="${sel.id}:${i}" ${busy ? 'disabled' : ''}>${stick(x.name, 56)}<div><b>${esc(x.name)}</b><small>${esc(x.cat)} · ⭐ ${esc(x.rating)} · ${esc(x.time)}</small><small>${esc(x.fee)}</small>${x.best ? `<em>대표: ${esc(x.best)}</em>` : ''}</div></button>`).join('')}` : ''}
      ${busy === 'life-order' ? `<div class="ph-empty">${spin('주문하는 중…')}</div>` : ''}</div>`;
  }
  function screenDOrder() {
    const m = cache.media; if (!m) return head('주문');
    const d = m.data;
    return `${head('주문 상세')}<div class="ph-body lf dl"><div class="dl-head">${stick(d.store, 60)}<div><b>${esc(d.store)}</b><small>${esc(d.total)}</small></div></div>
      <ol class="dl-steps">${d.steps.map((x) => `<li class="${x.done ? 'done' : ''}"><i></i><b>${esc(x.label)}</b><small>${esc(x.time)}</small></li>`).join('')}</ol>
      <div class="ph-sub">주문한 메뉴</div>${d.items.map((x) => `<div class="dl-item"><span>${esc(x.name)}${x.qty > 1 ? ` ×${x.qty}` : ''}</span><b>${esc(x.price)}</b></div>`).join('')}
      <div class="dl-item total"><span>합계</span><b>${esc(d.total)}</b></div>
      ${d.owner_note ? `<div class="dl-note">👩‍🍳 사장님: ${esc(d.owner_note)}</div>` : ''}${d.rider ? `<div class="dl-note">🛵 라이더: ${esc(d.rider)}</div>` : ''}</div>`;
  }
  // 숨숨뱅크
  function screenBank() {
    const b = (cache.bank || [])[0]?.data;
    return `${head(isMe() ? '숨숨뱅크' : `${esc(ownerName())}의 숨숨뱅크`)}<div class="ph-body lf bk">
      ${b ? `<div class="bk-card"><small>${esc(b.account || '입출금 통장')}</small><b>${esc(b.balance)}<span>${/[0-9]$/.test(b.balance) ? esc(b.currency) : ''}</span></b><em>${esc(b.bank)} · ****</em></div>
        <div class="ph-sub">거래 내역</div>${b.tx.map((t) => `<div class="bk-tx"><div><b>${esc(t.title)}</b><small>${ago(t.at)} 전${t.memo ? ` · ${esc(t.memo)}` : ''}</small></div><em class="${String(t.amount).trim().startsWith('+') ? 'in' : 'out'}">${esc(t.amount)}</em></div>`).join('')}` : `<div class="ph-empty">${isMe() ? '통장을 열어 볼까요?' : '아직 못 봤어요.'}</div>`}
      ${lbtn('feed', isMe() ? (b ? '🔄 새로고침' : '🏦 통장 열기') : '👀 통장 훔쳐보기')}</div>`;
  }
  // 냥팡
  const SHOP_CATS = [['fashion', '패션'], ['beauty', '뷰티'], ['food', '식품·식사'], ['grocery', '식재료'], ['living', '생활·리빙'], ['digital', '디지털·가전'], ['interior', '인테리어'], ['pet', '반려동물'], ['hobby', '취미·굿즈'], ['books', '도서·문구'], ['kids', '유아·키즈'], ['health', '건강·헬스'], ['travel', '여행·레저'], ['camping', '아웃도어·캠핑'], ['car', '자동차·모빌리티'], ['diy', 'DIY·수리'], ['fast', '빠른배송'], ['sale', '할인·특가']];
  const catIco = (name) => SHOP_CATS.find(([, l]) => l === name)?.[0];
  function screenShop() {
    const list = cache.shop || [];
    const sel = isMe() ? (list.find((m) => m.id === cur().mid) || latest(list, ['feed', 'search'])) : latest(list, ['peek']);
    const card = (x) => `<div class="sp-item">${catIco(x.cat) ? `<span class="sp-thumb"><img src="/art/shop/${catIco(x.cat)}.webp" alt="${esc(x.cat)}"></span>` : stick(x.name, 74)}<div><b>${esc(x.name)}</b><em>${esc(x.price)}</em><small>⭐ ${esc(x.rating)}${!isMe() && x.kind ? ` · ${esc(x.kind)}` : ''}</small>${x.desc ? `<p>${esc(x.desc)}</p>` : ''}</div></div>`;
    const groups = !isMe() && sel ? ['장바구니', '찜', '주문'].map((k) => [k, sel.data.items.filter((x) => x.kind.includes(k))]).filter(([, a]) => a.length) : [];
    return `${head(isMe() ? '냥팡' : `${esc(ownerName())}의 냥팡`)}<div class="ph-body lf sp">
      ${isMe() ? `<form class="wb-bar" id="spForm"><span>🔎</span><input id="spQ" placeholder="냥팡에서 검색" autocomplete="off"></form><div class="sp-cats">${SHOP_CATS.map(([k, l]) => `<button type="button" data-spcat="${l}" class="${sel?.title === l ? 'on' : ''}" ${busy ? 'disabled' : ''}><img src="/art/shop/${k}.webp" alt=""><span>${l}</span></button>`).join('')}</div>${lbtn('feed', '🛍️ 오늘의 추천')}${busy === 'life-search' ? `<div class="ph-empty">${spin('찾는 중…')}</div>` : ''}` : lbtn('feed', '👀 장바구니 훔쳐보기')}
      ${sel ? (isMe() ? `<div class="ph-sub">${sel.kind === 'search' ? (catIco(sel.title) ? `<img class="sp-subico" src="/art/shop/${catIco(sel.title)}.webp" alt="">${esc(sel.title)}` : `「${esc(sel.title)}」`) : '추천'}</div>${sel.data.items.map(card).join('')}` : groups.map(([k, a]) => `<div class="ph-sub">${k}</div>${a.map(card).join('')}`).join('')) : ''}</div>`;
  }
  // 취미 앱
  function screenHobby() {
    const m = (cache.hobby || [])[0]; const d = m?.data;
    if (!d) return `${head(isMe() ? '취미 앱' : `${esc(ownerName())}의 취미 앱`)}<div class="ph-body lf hb"><div class="ph-empty">${isMe() ? '내 취미에 맞는 앱을 하나 깔아 볼까요?' : `${esc(ownerName())}이 쓰는 취미 앱을 찾아볼까요?`}</div>${lbtn('feed', isMe() ? '⬇️ 취미 앱 설치' : '👀 취미 앱 찾아보기')}</div>`;
    return `${head(esc(d.name))}<div class="ph-body lf hb"><div class="hb-hero" style="background:${esc(d.color)}"><span>${esc(d.icon)}</span><div><b>${esc(d.name)}</b><small>${esc(d.tagline)}</small></div></div>
      ${d.sections.map((x) => `<div class="ph-sub">${esc(x.title)}</div>${x.items.map((y) => `<div class="hb-item"><b>${esc(y.title)}</b>${y.sub ? `<small>${esc(y.sub)}</small>` : ''}${y.note ? `<p>${esc(y.note)}</p>` : ''}</div>`).join('')}`).join('')}
      ${lbtn('feed', '🔄 새 소식 불러오기')}</div>`;
  }

  function screenBrowser() {
    const list = cache.browse || [];
    return `${head(isMe() ? '브라우저' : `${esc(ownerName())}의 브라우저`, list.length && isMe() ? '<button data-wbclear aria-label="기록 지우기">🗑</button>' : '')}
      <div class="ph-body wb">${searchBar()}
      ${!isMe() ? `<button class="ph-btn wide" data-wbpeek ${busy ? 'disabled' : ''}>${busy === 'wbpeek' ? spin('몰래 보는 중…') : '👀 검색 기록 훔쳐보기'}</button>` : ''}
      ${busy === 'search' ? `<div class="ph-empty">${spin('검색하는 중…')}</div>` : ''}
      ${list.length ? `<div class="ph-sub">${isMe() ? '최근 기록' : '검색 기록'}</div><ul class="wb-hist">${list.map((b) => `<li><button data-web="${b.id}"><span>${b.kind === 'search' ? (b.secret ? '🕶️' : '🔍') : '📄'}</span><div><b>${esc(b.title)}</b>${b.kind === 'page' ? `<small>${esc(b.data.site || b.url)}</small>` : b.secret ? '<small>시크릿 모드</small>' : ''}</div><em>${ago(b.created_at)}</em></button></li>`).join('')}</ul>`
        : `<div class="ph-empty">${isMe() ? '세계관 속 인터넷을 검색해 보세요.<br>뉴스·위키·커뮤니티·쇼핑몰이 나와요.' : '아직 기록을 못 봤어요.'}</div>`}</div>`;
  }
  function screenWeb() {
    const b = cache.web;
    if (!b) return head('브라우저');
    if (b.kind === 'search') {
      const rs = b.data.results || [];
      return `${head(esc(b.query))}<div class="ph-body wb">${searchBar(b.query)}
        ${busy === 'fill' || busy === 'open' ? `<div class="ph-empty">${spin(busy === 'open' ? '페이지 여는 중…' : '검색하는 중…')}</div>` : ''}
        ${busy !== 'fill' ? rs.map((x, i) => `<button class="wb-res" data-wbopen="${i}" ${busy ? 'disabled' : ''}><small>${KIND[x.kind] || '🔗'} ${esc(x.site || '')}${x.url ? ` · ${esc(x.url)}` : ''}</small><b>${esc(x.title)}</b><span>${esc(x.snippet || '')}</span>${x.date ? `<em>${esc(x.date)}</em>` : ''}</button>`).join('') : ''}</div>`;
    }
    const d = b.data;
    const blk = (x) => ({
      h: `<h3>${esc(x.text)}</h3>`, li: `<li>${esc(x.text)}</li>`, quote: `<blockquote>${esc(x.text)}</blockquote>`,
      img: `<div class="wb-img">🖼️<span>${esc(x.text)}</span></div>`, price: `<div class="wb-price">${esc(x.text)}</div>`, info: `<div class="wb-info">${esc(x.text)}</div>`,
      comment: `<div class="wb-cmt"><b>${esc(x.author || '익명')}</b> ${esc(x.text)}</div>`
    }[x.type] || `<p>${esc(x.text)}</p>`);
    return `${head(esc(d.site || '웹페이지'))}<div class="ph-body wb wb-page">
      <div class="wb-url">🔒 ${esc(b.url || d.site || '')}</div>
      <h2>${esc(b.title)}</h2>${d.byline ? `<div class="wb-by">${esc(d.byline)}</div>` : ''}
      <div class="wb-doc">${(d.blocks || []).map(blk).join('').replace(/<\/li><li>/g, '</li><li>')}</div>
      ${d.links?.length ? `<div class="ph-sub">관련 글</div>${d.links.map((x, i) => `<button class="wb-res" data-wblink="${i}" ${busy ? 'disabled' : ''}><small>${esc(x.site || '')}</small><b>${esc(x.title)}</b><span>${esc(x.snippet || '')}</span></button>`).join('')}` : ''}
      ${busy === 'open' ? `<div class="ph-empty">${spin('페이지 여는 중…')}</div>` : ''}</div>`;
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
      <div class="ph-sub">X · 인스타그램</div>
      <div class="ph-set"><div><b>글 언어</b><small>세계관 언어로 쓰고 한국어 번역을 아래에 같이 보여 주거나, 처음부터 한국어로만 써요.</small></div></div>
      <div class="ph-wps">${[['world', '세계관 언어 + 번역'], ['ko', '한국어로만']].map(([k, l]) => `<button data-snslang="${k}" class="${(c.sns_lang || 'world') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="ph-set"><div><b>게시물 사진을 NAI로 그리기</b><small>${data.nai ? '사진이 있는 게시물마다 NAI로 한 장씩 그려요 (Anlas·구독 사용).' : 'NAI 토큰이 없어서 지금은 사진 설명으로만 보여요. 「설정 → 연결 → 장면 이미지」에 넣어 주세요.'}</small></div><button class="ph-sw" data-snsphoto aria-pressed="${c.sns_photo !== false}" aria-label="게시물 사진 그리기"></button></div>
      <div class="ph-sub">배경</div><div class="ph-wps">${WP.map(([k, l]) => `<button data-wp="${k}" class="wp-${k} ${c.wallpaper === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="ph-hint">숨숨폰의 문자·SNS·일기를 쓰는 비용은 영수증에 「숨숨폰」으로 남아요. 「설정 → 연결 → 보조 작업 연결」에서 싼 모델로 정할 수 있어요.</p></div>`;
  }

  // ---------- 그리기 ----------
  function draw() {
    if (!alive || !data) return;
    const c = cur();
    const sc = { home: screenHome, msgs: screenMsgs, thread: screenThread, contacts: screenContacts, contact: screenContact, pick: screenPick, notes: screenNotes, note: screenNote, sns: screenSns, events: screenEvents, gallery: screenGallery, browser: screenBrowser, web: screenWeb, map: screenMap, couple: screenCouple, delivery: screenDelivery, dorder: screenDOrder, bank: screenBank, shop: screenShop, hobby: screenHobby, tube: screenTube, video: screenVideo, music: screenMusic, song: screenSong, claude: screenClaude, cthread: screenCThread, weather: screenWeather, settings: screenSettings }[c.s] || screenHome;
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
    if (d.spcat) { const r = await lifeGo('shop', 'search', '', { cat: d.spcat }); if (r) { cur().mid = r.id; draw(); } return; }
    if ('home' in d) { stack.length = 1; await load(); return; }
    if ('swap' in d) { const chars = data.contacts.filter((c) => c.kind === 'char'); owner = isMe() ? chars[0].id : 'me'; stack.length = 1; await load(); return; }
    if (d.spy) { owner = d.spy; stack.length = 1; await load(); return; }
    if (d.open) { const [s, app] = d.open.split(':'); go(s, app ? { app } : {}); return; }
    if (d.thread) { go('thread', { id: d.thread }); return; }
    // 생활 앱
    if (d.life) {
      const app = cur().s === 'dorder' ? 'delivery' : cur().s;
      const extra = app === 'hobby' ? ((cache.hobby || [])[0]?.data || null) : null;
      const r = await lifeGo(app, 'feed', '', extra);
      if (r && (app === 'delivery' || app === 'shop')) { cur().mid = r.id; draw(); }
      return;
    }
    if (d.dstore) { const [mid, i] = d.dstore.split(':'); const st = cache.delivery.find((m) => m.id === mid).data.stores[Number(i)]; const r = await lifeGo('delivery', 'order', '', st); if (r) go('dorder', { id: r.id }); return; }
    if (d.dorder) { go('dorder', { id: d.dorder }); return; }
    // 너튜브 · 뮤직 · 클롸드
    const app = cur().s === 'video' ? 'tube' : cur().s === 'song' ? 'music' : cur().s;
    if ('mfeed' in d) { busy = 'mfeed'; draw(); try { const r = await api(`/api/chats/${chatId}/phone/media/${app}/feed`, { method: 'POST', body: { owner } }); busy = ''; cur().mid = r.id; await load(); } catch (err) { fail(err); } return; }
    if ('mpeek' in d) { busy = 'mpeek'; draw(); try { await api(`/api/chats/${chatId}/phone/media/${app}/peek`, { method: 'POST', body: { owner } }); busy = ''; await load(); } catch (err) { fail(err); } return; }
    if ('mclear' in d) { if (!confirm('기록을 모두 지울까요?')) return; await api(`/api/chats/${chatId}/phone/media/${app}?owner=${encodeURIComponent(owner)}`, { method: 'DELETE' }); cur().mid = null; await load(); return; }
    if (d.vpick || d.vnext) {
      const v = d.vpick ? (() => { const [mid, i] = d.vpick.split(':'); return cache.tube.find((m) => m.id === mid).data.videos[Number(i)]; })() : cache.media.data.next[Number(d.vnext)];
      busy = 'vopen'; draw();
      try { const r = await api(`/api/chats/${chatId}/phone/media/tube/open`, { method: 'POST', body: { owner, item: v } }); busy = ''; if (cur().s === 'video') stack.pop(); go('video', { id: r.id }); } catch (err) { fail(err); }
      return;
    }
    if (d.vopen) { go('video', { id: d.vopen }); return; }
    if ('vload' in d) { const v = cache.media.data.video; busy = 'vopen'; draw(); try { const r = await api(`/api/chats/${chatId}/phone/media/tube/open`, { method: 'POST', body: { owner, item: v } }); busy = ''; stack.pop(); go('video', { id: r.id }); } catch (err) { fail(err); } return; }
    if (d.mlist) { cur().mid = d.mlist; draw(); return; }
    if (d.tpick) {
      const [a, b2] = d.tpick.split(':');
      const t = a === 'p' ? cache.music.find((m) => m.id === b2).data.track : cache.music.find((m) => m.id === a).data.tracks[Number(b2)];
      busy = 'topen'; draw(); toast('곡을 불러오는 중이에요…');
      try { const r = await api(`/api/chats/${chatId}/phone/media/music/open`, { method: 'POST', body: { owner, item: t } }); busy = ''; go('song', { id: r.id }); } catch (err) { fail(err); }
      return;
    }
    if (d.sopen) { go('song', { id: d.sopen }); return; }
    if ('cnew' in d) { go('cthread', { id: '' }); return; }
    if (d.copen) { go('cthread', { id: d.copen }); return; }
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
    if ('snsrefresh' in d) { busy = 'sns'; draw(); try { cache.sns = await api(`/api/chats/${chatId}/phone/sns/${cur().app}/refresh`, { method: 'POST' }); busy = ''; draw(); watchImages(); } catch (err) { fail(err); } return; }
    if (d.like) { await api(`/api/phone/posts/${d.like}/like`, { method: 'POST' }); const p = cache.sns.find((x) => x.id === d.like); p.likes += p.liked ? -1 : 1; p.liked = !p.liked; draw(); return; }
    if (d.savepost) { await api(`/api/phone/posts/${d.savepost}/save`, { method: 'POST' }); const p = cache.sns.find((x) => x.id === d.savepost); p.saved = !p.saved; draw(); return; }
    if (d.imgretry) { await api(`/api/phone/posts/${d.imgretry}/image/retry`, { method: 'POST' }); const p = cache.sns.find((x) => x.id === d.imgretry); p.image_status = 'pending'; draw(); watchImages(); return; }
    if (d.charpost) { busy = `cp${d.charpost}`; draw(); try { cache.sns = await api(`/api/chats/${chatId}/phone/sns/${cur().app}/charpost`, { method: 'POST', body: { owner: d.charpost } }); busy = ''; draw(); watchImages(); } catch (err) { fail(err); } return; }
    if (d.openpost) { cur().openPost = cur().openPost === d.openpost ? null : d.openpost; draw(); return; }
    if (d.delpost) { if (!confirm('이 게시물을 지울까요?')) return; await api(`/api/phone/posts/${d.delpost}`, { method: 'DELETE' }); cache.sns = cache.sns.filter((x) => x.id !== d.delpost); draw(); return; }
    if ('addevent' in d) { cur().adding = !cur().adding; draw(); document.getElementById('evT')?.focus(); return; }
    if ('findevents' in d) { busy = 'events'; draw(); try { const before = (cache.events || []).length; cache.events = await api(`/api/chats/${chatId}/phone/events/discover`, { method: 'POST' }); busy = ''; toast(cache.events.length > before ? `일정 ${cache.events.length - before}개를 찾았어요.` : '새로 찾은 약속이 없어요.'); draw(); } catch (err) { fail(err); } return; }
    if (d.evdone) { const ev = cache.events.find((x) => x.id === d.evdone); cache.events = await api(`/api/phone/events/${ev.id}`, { method: 'PUT', body: { ...ev, done: !ev.done } }); draw(); return; }
    if (d.delevent) { await api(`/api/phone/events/${d.delevent}`, { method: 'DELETE' }); cache.events = cache.events.filter((x) => x.id !== d.delevent); draw(); return; }
    if ('weather' in d) { busy = 'weather'; draw(); try { data.weather = await api(`/api/chats/${chatId}/phone/weather`, { method: 'POST' }); busy = ''; draw(); } catch (err) { fail(err); } return; }
    if ('reflect' in d) { data.config = await api(`/api/chats/${chatId}/phone/config`, { method: 'PUT', body: { ...data.config, reflect: !data.config.reflect } }); toast(data.config.reflect ? '폰 일이 이야기에 반영돼요.' : '반영을 껐어요.'); draw(); return; }
    if (d.snslang) { data.config = await api(`/api/chats/${chatId}/phone/config`, { method: 'PUT', body: { ...data.config, sns_lang: d.snslang } }); draw(); return; }
    if ('snsphoto' in d) { data.config = await api(`/api/chats/${chatId}/phone/config`, { method: 'PUT', body: { ...data.config, sns_photo: data.config.sns_photo === false } }); draw(); return; }
    if (d.web) { go('web', { id: d.web }); return; }
    if ('wbpeek' in d) { busy = 'wbpeek'; draw(); try { await api(`/api/chats/${chatId}/phone/browser/peek`, { method: 'POST', body: { owner } }); busy = ''; await load(); } catch (err) { fail(err); } return; }
    if ('wbclear' in d) { if (!confirm('브라우저 기록을 모두 지울까요?')) return; await api(`/api/chats/${chatId}/phone/browser?owner=me`, { method: 'DELETE' }); await load(); return; }
    if (d.wbopen || d.wblink) {
      const b = cache.web; const link = d.wbopen != null ? b.data.results[Number(d.wbopen)] : b.data.links[Number(d.wblink)];
      busy = 'open'; draw();
      try { const pg = await api(`/api/chats/${chatId}/phone/browser/open`, { method: 'POST', body: { owner, link } }); busy = ''; go('web', { id: pg.id }); } catch (err) { fail(err); }
      return;
    }
    if (d.wp) { data.config = await api(`/api/chats/${chatId}/phone/config`, { method: 'PUT', body: { ...data.config, wallpaper: d.wp } }); draw(); }
  };
  let imgTimer = null;
  function watchImages() {
    clearTimeout(imgTimer);
    if (!alive || cur().s !== 'sns' || !(cache.sns || []).some((p) => p.image_status === 'pending')) return;
    imgTimer = setTimeout(async () => {
      if (!alive || cur().s !== 'sns') return;
      try { const fresh = await api(`/api/chats/${chatId}/phone/sns/${cur().app}`); if (JSON.stringify(fresh.map((p) => p.image_status)) !== JSON.stringify((cache.sns || []).map((p) => p.image_status))) { cache.sns = fresh; draw(); } } catch { /* 다음에 */ }
      watchImages();
    }, 3000);
  }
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
    if (e.target.id === 'snsForm') { const t = document.getElementById('snsIn').value.trim(); const ph = document.getElementById('snsPh').value.trim(); if (!t) { toast('문구를 적어 주세요.'); return; } busy = 'post'; draw(); try { cache.sns = await api(`/api/chats/${chatId}/phone/sns/${cur().app}/post`, { method: 'POST', body: { text: t, photo: ph } }); busy = ''; draw(); watchImages(); } catch (err) { fail(err); } return; }
    if (e.target.dataset.cform) { const pid = e.target.dataset.cform; const t = e.target.querySelector('input').value.trim(); if (!t) return; busy = `c${pid}`; draw(); try { const p = await api(`/api/phone/posts/${pid}/comment`, { method: 'POST', body: { text: t } }); cache.sns = cache.sns.map((x) => (x.id === pid ? p : x)); busy = ''; draw(); } catch (err) { fail(err); } return; }
    if (['mapForm', 'dlForm', 'spForm', 'cpForm'].includes(e.target.id)) {
      const id = e.target.id; const inp = e.target.querySelector('input'); const q = inp.value.trim(); if (!q) return;
      if (id === 'mapForm') { await lifeGo('map', 'route', q); return; }
      if (id === 'cpForm') { await lifeGo('couple', 'answer', q); return; }
      const r = await lifeGo(id === 'dlForm' ? 'delivery' : 'shop', 'search', q);
      if (r) { cur().mid = r.id; draw(); }
      return;
    }
    if (e.target.id === 'ytForm' || e.target.id === 'ymForm') {
      const q = document.getElementById(e.target.id === 'ytForm' ? 'ytQ' : 'ymQ').value.trim(); if (!q) return;
      busy = 'msearch'; draw();
      try { const r = await api(`/api/chats/${chatId}/phone/media/${e.target.id === 'ytForm' ? 'tube' : 'music'}/feed`, { method: 'POST', body: { owner, q } }); busy = ''; cur().mid = r.id; await load(); } catch (err) { fail(err); }
      return;
    }
    if (e.target.id === 'clForm') {
      const t = document.getElementById('clIn').value.trim(); if (!t) return;
      const c = cur(); cache.media = cache.media || { title: t.slice(0, 40), data: { msgs: [] } }; cache.media.data.msgs = [...(cache.media.data.msgs || []), { role: 'user', text: t }];
      busy = 'csend'; draw();
      try { const r = await api(`/api/chats/${chatId}/phone/claude/send`, { method: 'POST', body: { text: t, thread_id: c.id || null } }); busy = ''; c.id = r.id; cache.media = r; draw(); } catch (err) { fail(err); }
      const ch = document.getElementById('phChat'); if (ch) ch.scrollTop = ch.scrollHeight;
      return;
    }
    if (e.target.id === 'wbForm') {
      const q = document.getElementById('wbQ').value.trim(); if (!q) return;
      busy = 'search'; draw();
      try { const b = await api(`/api/chats/${chatId}/phone/browser/search`, { method: 'POST', body: { owner, q } }); busy = ''; go('web', { id: b.id }); } catch (err) { fail(err); }
      return;
    }
    if (e.target.id === 'evForm') { cache.events = await api(`/api/chats/${chatId}/phone/events`, { method: 'POST', body: { title: document.getElementById('evT').value, when_text: document.getElementById('evW').value } }); cur().adding = false; draw(); }
  };
  // 시계는 30초마다
  const clock = setInterval(() => { if (cur().s === 'home' && !document.activeElement?.closest?.('.ph-dev input,.ph-dev textarea')) draw(); }, 30000);
  load();
  return () => { alive = false; clearInterval(clock); clearTimeout(replyTimer); clearTimeout(imgTimer); root.onclick = null; root.onsubmit = null; };
}
