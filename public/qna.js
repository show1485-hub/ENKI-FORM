// 🐶🐱 멍냥 Q&A — 매일 하나씩 바뀌는 커플 문답.
// 캐릭터와 내가 각자 답하고, 내가 답해야 둘의 답이 같이 열린다. 열린 뒤엔 댓글로 주고받는다.
const FACES = `<svg class="qa-faces" viewBox="0 0 120 60" aria-hidden="true">
  <g transform="translate(34 32)"><path d="M-24 -6c-6-14 2-22 10-18l4 8M24 -6c6-14-2-22-10-18l-4 8" fill="#c98a4b"/><circle r="24" fill="#f3c48c"/><ellipse cx="0" cy="9" rx="12" ry="9" fill="#fff4e3"/>
    <circle cx="-9" cy="-3" r="3" fill="#4a3322"/><circle cx="9" cy="-3" r="3" fill="#4a3322"/><ellipse cx="0" cy="5" rx="4" ry="3" fill="#4a3322"/><path d="M-4 11q4 4 8 0" stroke="#4a3322" stroke-width="2" fill="none" stroke-linecap="round"/>
    <circle cx="-16" cy="6" r="4" fill="#f2a9bb" opacity=".7"/><circle cx="16" cy="6" r="4" fill="#f2a9bb" opacity=".7"/></g>
  <g transform="translate(86 32)"><path d="M-21 -10l-3-19 14 10M21 -10l3-19-14 10" fill="#e6e0ea"/><path d="M-19 -13l-2-11 8 6M19 -13l2-11-8 6" fill="#f2b5c0"/><circle r="24" fill="#f1ecf3"/>
    <path d="M-12 -2q3-3 6 0M6 -2q3-3 6 0" stroke="#4a3322" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M-2 4h4l-2 2z" fill="#f08aa0"/><path d="M-5 9q2.5 3 5 0q2.5 3 5 0" stroke="#4a3322" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <circle cx="-15" cy="6" r="4" fill="#f2a9bb" opacity=".7"/><circle cx="15" cy="6" r="4" fill="#f2a9bb" opacity=".7"/></g>
</svg>`;

const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dayLabel = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric', weekday: 'short' }); };

export function mountQna(root, { chatId, api, esc, toast, ICON, backHref = '#/tower', mvRun }) {
  let alive = true; let D = null; let cur = null; let busy = ''; let showAll = false; let pollT = 0;
  const who = (role) => (role === 'user' ? D.userName : D.charName);
  const nl = (t) => esc(t).replace(/\n/g, '<br>');

  async function load() {
    D = await api(`/api/chats/${chatId}/qna?day=${localDay()}`);
    if (!cur || cur.id === D.today.id) cur = D.today;
    else { const r = await api(`/api/qna/${cur.id}`); cur = r.qna; }
    schedulePoll();
  }
  // 캐릭터가 답을 고민 중이면 가끔 다시 본다
  function schedulePoll() {
    clearTimeout(pollT);
    if (!alive || !cur || cur.char_ready || cur.open) return;
    pollT = setTimeout(async () => { try { const r = await api(`/api/qna/${cur.id}`); cur = r.qna; if (cur.char_ready) draw(); schedulePoll(); } catch { /* 다음에 */ } }, 5000);
  }

  function card(q) {
    const isToday = q.id === D.today.id;
    const charBox = q.open
      ? `<div class="qa-ans qa-char"><b>${esc(D.charName)}</b><p>${q.char_answer ? nl(q.char_answer) : '<span class="qa-wait">답을 쓰는 중이에요…</span>'}</p></div>`
      : `<div class="qa-ans qa-char locked"><b>${esc(D.charName)}</b><p>${q.char_ready ? `🔒 ${esc(D.charName)}는 벌써 답했어요. 내가 답하면 같이 열려요.` : `<span class="qa-wait">${esc(D.charName)}가 답을 고민하고 있어요…</span>`}</p></div>`;
    const meBox = q.open
      ? `<div class="qa-ans qa-me"><b>${esc(D.userName)}</b><p>${nl(q.user_answer)}</p></div>`
      : `<div class="qa-ans qa-me"><b>${esc(D.userName)}</b><textarea class="field qa-input" id="qaA" rows="3" maxlength="2000" placeholder="내 답을 적어요. 답하면 ${esc(D.charName)}의 답도 열려요."></textarea>
          <div class="qa-row"><button class="btn primary" data-a="answer" ${busy ? 'disabled' : ''}>${busy === 'answer' ? '여는 중…' : '답하기'}</button></div></div>`;
    const comments = q.open ? `<section class="qa-cm"><h3>코멘트</h3>
        ${q.comments.map((c) => `<div class="qa-c ${c.role === 'user' ? 'me' : 'char'}"><b>${esc(who(c.role))}</b><span>${nl(c.content)}</span>${c.role === 'user' ? `<button class="qa-cdel" data-cdel="${c.id}" aria-label="댓글 지우기">×</button>` : ''}</div>`).join('') || `<p class="qa-muted">${busy === 'answer' ? `${esc(D.charName)}가 답을 보고 있어요…` : '아직 코멘트가 없어요.'}</p>`}
        ${busy === 'reply' ? `<p class="qa-muted">${esc(D.charName)}가 댓글을 쓰는 중…</p>` : ''}
        <div class="qa-row qa-cform"><input class="field" id="qaC" maxlength="1000" placeholder="코멘트 달기" autocomplete="off"><button class="btn" data-a="comment" ${busy ? 'disabled' : ''}>달기</button></div>
        <button class="qa-link" data-a="reply" ${busy ? 'disabled' : ''}>💬 ${esc(D.charName)}에게 한마디 더 듣기</button></section>` : '';
    return `<article class="qa-card">
      <div class="qa-brand">멍냥 Q&amp;A</div><div class="qa-sub">우리의 하루 질문</div>${FACES}
      <h2 class="qa-q">${esc(q.question)}</h2>
      <div class="qa-meta">#${q.qno}번째 질문 · ${dayLabel(q.day)}${isToday ? ' · 오늘' : ''}${q.custom ? ' · 직접 쓴 질문' : ''}</div>
      ${!q.open ? `<div class="qa-tools"><button class="qa-link" data-a="change" ${busy ? 'disabled' : ''}>🎲 다른 질문</button><button class="qa-link" data-a="custom" ${busy ? 'disabled' : ''}>✏️ 질문 직접 쓰기</button></div>` : ''}
      ${charBox}${meBox}${comments}
    </article>`;
  }

  function draw() {
    if (!alive || !D) return;
    const past = D.list.filter((x) => x.id !== cur.id);
    const shown = showAll ? past : past.slice(0, 8);
    root.innerHTML = `<div class="page qa" style="max-width:720px"><div class="page-head"><a class="icon-btn" href="${esc(backHref)}" aria-label="뒤로">${ICON.back}</a><div style="flex:1;min-width:0"><h1 style="margin:0">멍냥 Q&amp;A</h1><div class="muted" style="font-size:13px">${esc(D.charName)}와 매일 하나씩 묻고 답해요</div></div>
        <label class="qa-story" title="켜면 최근 문답을 ${esc(D.charName)}가 본편에서도 기억해요"><input type="checkbox" id="qaStory" ${D.story ? 'checked' : ''}><span>본편에 반영</span></label></div>
      ${cur.id !== D.today.id ? `<button class="qa-link qa-today" data-a="today">← 오늘의 질문으로</button>` : ''}
      ${card(cur)}
      ${past.length ? `<section class="qa-past"><h3>지난 질문 <small>${past.length}</small></h3>${shown.map((x) => `<button class="qa-pi" data-open="${x.id}"><span class="qa-pn">#${x.qno}</span><span class="qa-pq">${esc(x.question)}</span><span class="qa-ps">${x.open ? `💬${x.comment_count}` : '답 안 함'}</span></button>`).join('')}
        ${past.length > shown.length ? `<button class="qa-link" data-a="more">더 보기 (${past.length - shown.length})</button>` : ''}</section>` : ''}</div>`;
    const a = root.querySelector('#qaA'); if (a && sessionStorage.getItem(`qaDraft:${cur.id}`)) a.value = sessionStorage.getItem(`qaDraft:${cur.id}`);
    if (a) a.oninput = () => sessionStorage.setItem(`qaDraft:${cur.id}`, a.value);
    const c = root.querySelector('#qaC'); if (c) c.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); root.querySelector('[data-a="comment"]').click(); } };
    root.querySelector('#qaStory').onchange = async (e) => { D.story = e.target.checked; await api(`/api/chats/${chatId}/qna`, { method: 'PUT', body: { story: D.story } }); toast(D.story ? `최근 문답을 ${D.charName}가 본편에서도 기억해요.` : '본편에는 넣지 않아요.'); };
  }

  const job = async (path, body) => { const r = await mvRun(path, body); return r?.qna ? r.qna : r; };
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    try {
      if (d.open) { cur = (await api(`/api/qna/${d.open}`)).qna; draw(); root.querySelector('.qa-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); schedulePoll(); return; }
      if (d.cdel) { if (!confirm('이 댓글을 지울까요?')) return; await api(`/api/qna/comment/${d.cdel}`, { method: 'DELETE' }); cur = (await api(`/api/qna/${cur.id}`)).qna; draw(); return; }
      const a = d.a;
      if (a === 'today') { cur = D.today; await load(); draw(); return; }
      if (a === 'more') { showAll = true; draw(); return; }
      if (a === 'change') { cur = await api(`/api/qna/${cur.id}/change`, { method: 'POST', body: {} }); await load(); draw(); return; }
      if (a === 'custom') {
        const t = prompt('어떤 질문을 해 볼까요?', ''); if (!t || !t.trim()) return;
        cur = await api(`/api/qna/${cur.id}/change`, { method: 'POST', body: { custom: t.trim() } }); await load(); draw(); return;
      }
      if (a === 'answer') {
        const t = root.querySelector('#qaA').value.trim(); if (!t) { toast('답을 적어 주세요.'); return; }
        busy = 'answer'; cur = { ...cur, open: true, user_answer: t, char_answer: cur.char_answer, comments: [] }; draw();
        cur = await job(`/api/qna/${cur.id}/answer`, { text: t });
        sessionStorage.removeItem(`qaDraft:${cur.id}`);
        busy = ''; await load(); draw();
        root.querySelector('.qa-char')?.classList.add('reveal');
        return;
      }
      if (a === 'comment') {
        const inp = root.querySelector('#qaC'); const t = inp.value.trim(); if (!t) return;
        busy = 'reply'; cur = { ...cur, comments: [...cur.comments, { id: 'tmp', role: 'user', content: t }] }; draw();
        cur = await job(`/api/qna/${cur.id}/comment`, { text: t }); busy = ''; draw(); return;
      }
      if (a === 'reply') { busy = 'reply'; draw(); cur = await job(`/api/qna/${cur.id}/reply`, {}); busy = ''; draw(); }
    } catch (err) { busy = ''; toast(err.message || '잘 안 됐어요.'); try { await load(); } catch { /* 무시 */ } draw(); }
  });

  load().then(draw).catch((e) => { root.innerHTML = `<p class="ml-empty">${esc(e.message)}</p>`; });
  return () => { alive = false; clearTimeout(pollT); };
}
