// 🐟 수족관 화면: 헤엄치는 어항, 돌보기, 물고기 도감, 기록
const SEX = { m: '♂', f: '♀', '?': '' };
const days = (t) => Math.max(0, Math.floor((Date.now() - t) / 86400000));
const bar = (v, cls = '') => `<span class="aq-bar ${cls}"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></span>`;

// 종류별 물고기 그림 (SVG, 오른쪽을 본다)
export function fishSvg(f, px = 40) {
  const c = f.color; const female = f.sex === 'f';
  const body = { guppy: female ? '#c9b49a' : '#d8d0c0', platy: c, neon: '#5aa0c8', cory: c, betta: c, shrimp: c, oto: c, goldfish: c }[f.species] || c;
  const s = {
    guppy: female ? `<path d="M14 20 L5 14 L6 20 L5 26Z" fill="${c}" opacity=".6"/><ellipse cx="24" cy="20.5" rx="11" ry="6" fill="#cdb89e"/><path d="M19 15 Q23 12 27 15" fill="${c}" opacity=".5"/>` : `<path d="M15 20 C7 5 0 5 1 12 C3 17 3 23 1 28 C0 35 7 35 15 20Z" fill="${c}"/><path d="M4 11 L9 15 M3 20 L9 20 M4 29 L9 25" stroke="#fff" stroke-width=".8" opacity=".5"/><ellipse cx="25" cy="20" rx="10" ry="4.6" fill="#dcd4c4"/><path d="M18 16 Q24 7 31 15 Z" fill="${c}" opacity=".9"/><circle cx="21" cy="20" r="1.6" fill="${c}"/>`,
    platy: `<path d="M10 20 L1 12 L1 28Z" fill="${c}"/><ellipse cx="22" cy="20" rx="13" ry="8" fill="${body}"/><path d="M16 12 Q22 8 27 13" fill="${c}"/>`,
    neon: `<path d="M9 20 L2 14 L2 26Z" fill="#9fc7e0"/><ellipse cx="22" cy="20" rx="13" ry="5" fill="#d9e6ee"/><path d="M11 18.5 L34 18.5" stroke="#35d0ff" stroke-width="2.6"/><path d="M12 21.5 L26 21.5" stroke="#ff3b4f" stroke-width="2.4"/>`,
    cory: `<path d="M10 21 L2 15 L2 27Z" fill="${body}"/><path d="M8 24 Q20 10 36 21 Q22 30 8 24Z" fill="${body}"/><circle cx="18" cy="20" r="1.2" fill="#5a4a3a"/><circle cx="23" cy="18" r="1.2" fill="#5a4a3a"/><circle cx="27" cy="22" r="1.2" fill="#5a4a3a"/><path d="M22 13 L25 9 L27 14" fill="${body}"/>`,
    betta: `<path d="M12 20 Q-2 2 0 20 Q-2 38 12 20Z" fill="${c}" opacity=".9"/><path d="M16 15 Q20 2 28 14" fill="${c}" opacity=".8"/><path d="M16 25 Q20 38 28 26" fill="${c}" opacity=".8"/><ellipse cx="24" cy="20" rx="11" ry="6" fill="${c}"/>`,
    shrimp: `<path d="M10 24 Q14 12 28 16 Q34 18 32 24 Q22 30 10 24Z" fill="${c}"/><path d="M31 17 L38 12 M31 18 L38 16" stroke="${c}" stroke-width="1"/><path d="M14 25 L12 29 M18 26 L17 30 M22 26 L22 30" stroke="${c}" stroke-width="1"/>`,
    oto: `<path d="M9 20 L2 15 L2 25Z" fill="${c}"/><ellipse cx="22" cy="20" rx="13" ry="4.5" fill="${c}"/><path d="M10 20 L34 20" stroke="#4d5a3a" stroke-width="1.5"/>`,
    goldfish: `<path d="M12 20 Q0 6 2 16 Q4 20 2 24 Q0 34 12 20Z" fill="${c}" opacity=".85"/><ellipse cx="23" cy="20" rx="12" ry="10" fill="${c}"/><path d="M20 10 Q24 4 28 11" fill="${c}"/>`
  }[f.species] || `<ellipse cx="22" cy="20" rx="12" ry="6" fill="${c}"/>`;
  const eye = f.species === 'shrimp' ? '<circle cx="31" cy="18" r="1.3" fill="#111"/>' : `<circle cx="${f.species === 'goldfish' ? 30 : 31}" cy="${f.species === 'cory' ? 19 : 19}" r="1.8" fill="#fff"/><circle cx="${f.species === 'goldfish' ? 30.5 : 31.5}" cy="19" r="1" fill="#111"/>`;
  return `<svg viewBox="0 0 40 40" width="${px}" height="${px}" aria-hidden="true">${s}${eye}</svg>`;
}
const BASE = { guppy: 40, platy: 42, neon: 32, cory: 40, betta: 54, shrimp: 22, oto: 30, goldfish: 60 };

export function mountAqua(root, { chatId, api, esc, toast, ICON, backHref }) {
  let D = null; let sel = null; let tab = 'fish'; let shop = false; let visit = null; let busy = ''; let alive = true; let raf = 0;
  const swim = new Map(); // id → {x,y,tx,ty,v,dir}
  const label = (f) => f.name || `이름 없는 ${D.species[f.species]?.name || '물고기'}`;
  const fishes = () => (D?.tank?.fish || []).filter((f) => !f.gone);
  const wq = (w) => (w >= 75 ? '맑음' : w >= 50 ? '보통' : w >= 30 ? '탁함' : '나쁨');

  function zoneY(sp) { return { top: [4, 24], bottom: [82, 94], glass: [10, 90], mid: [12, 76] }[D.species[sp]?.zone || 'mid']; }
  function seed(f) {
    if (swim.has(f.id)) return swim.get(f.id);
    const [a, b] = zoneY(f.species);
    const p = { x: 5 + Math.random() * 85, y: a + Math.random() * (b - a), tx: 0, ty: 0, v: 0.03 + Math.random() * 0.05, dir: Math.random() < 0.5 ? 1 : -1, wait: 0 };
    p.tx = p.x; p.ty = p.y; swim.set(f.id, p); return p;
  }
  function loop() {
    const tankEl = root.querySelector('.aq-fishes');
    if (!alive) return;
    if (tankEl) for (const f of fishes()) {
      const p = seed(f); const el = tankEl.querySelector(`[data-fid="${f.id}"]`); if (!el) continue;
      if (p.wait > 0) p.wait--;
      else if (Math.hypot(p.tx - p.x, p.ty - p.y) < 1) {
        const [a, b] = zoneY(f.species);
        p.tx = D.species[f.species]?.zone === 'glass' ? (Math.random() < 0.5 ? 3 : 92) : 3 + Math.random() * 90;
        p.ty = a + Math.random() * (b - a);
        p.wait = Math.random() < 0.3 ? 40 + Math.random() * 120 : 0;
        const sick = f.health < 30; p.v = (sick ? 0.015 : 0.03) + Math.random() * (f.personality === '장난꾸러기' ? 0.09 : 0.05);
      } else {
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
        p.x += (dx / d) * p.v * 1.4; p.y += (dy / d) * p.v * 0.8;
        if (Math.abs(dx) > 0.5) p.dir = dx > 0 ? 1 : -1;
      }
      el.style.left = `${p.x}%`; el.style.top = `${p.y}%`;
      el.firstElementChild.style.transform = `scaleX(${p.dir})`;
    }
    raf = requestAnimationFrame(loop);
  }

  function tankView() {
    const t = D.tank;
    return `<section class="aq-stage"><img class="aq-room" src="/art/aqua-room.webp" alt="" draggable="false">
      <div class="aq-tank"><div class="aq-water" style="--murk:${(100 - t.water) / 100}"></div><div class="aq-fishes">${fishes().map((f) => {
        const px = Math.round(BASE[f.species] * (0.35 + (f.size / 100) * 0.65));
        return `<button class="aq-fish ${sel === f.id ? 'on' : ''} ${f.health < 30 ? 'sick' : ''}" data-fid="${f.id}" style="left:${seed(f).x}%;top:${seed(f).y}%" aria-label="${esc(label(f))}"><span>${fishSvg(f, px)}</span></button>`;
      }).join('')}</div></div>
      <div class="aq-name"><b>${esc(t.name)}</b><small>${t.liters}L · ${t.temp}℃</small></div></section>`;
  }
  function statusView() {
    const t = D.tank; const f = fishes();
    const hunger = f.length ? f.reduce((a, x) => a + x.hunger, 0) / f.length : 0;
    const health = f.length ? f.reduce((a, x) => a + x.health, 0) / f.length : 100;
    return `<section class="aq-stats">
      <div><span>💧 수질</span>${bar(t.water, t.water < 40 ? 'warn' : '')}<b>${wq(t.water)}</b></div>
      <div><span>🍤 배부름</span>${bar(100 - hunger, hunger > 70 ? 'warn' : '')}<b>${hunger > 70 ? '배고파요' : hunger > 40 ? '출출' : '든든'}</b></div>
      <div><span>💚 건강</span>${bar(health, health < 40 ? 'warn' : '')}<b>${Math.round(health)}</b></div></section>
      <div class="aq-acts"><button data-a="feed">🍤 먹이</button><button data-a="water">💧 물갈이</button><button data-a="clean">🧽 청소</button><button data-a="temp">🌡️ 온도</button><button data-a="shop">🐟 데려오기</button><button data-a="visit" ${busy ? 'disabled' : ''}>💬 부르기</button></div>
      ${visit ? `<div class="aq-visit"><p>${esc(visit.text).replace(/\*([^*]+)\*/g, '<i>$1</i>')}</p>${Object.keys(visit.names || {}).length ? `<div class="aq-names">${Object.entries(visit.names).map(([id, n]) => { const x = fishes().find((y) => y.id === id); return x ? `<button data-nameok="${id}" data-n="${esc(n)}">「${esc(n)}」 → ${esc(label(x))}에게</button>` : ''; }).join('')}</div>` : ''}<button class="txt-btn" data-a="closevisit">닫기</button></div>` : ''}`;
  }
  function fishCard(f) {
    const sp = D.species[f.species];
    const parents = f.parents.map((id) => D.tank.fish.find((x) => x.id === id)).filter(Boolean);
    const kids = D.tank.fish.filter((x) => x.parents.includes(f.id) && !x.gone);
    return `<section class="aq-card"><div class="aq-card-h"><span class="aq-pic">${fishSvg(f, 56)}</span><div><b>${esc(label(f))} <small>${SEX[f.sex]}</small></b><small>${sp.name} · ${esc(f.personality)} · ${days(f.born)}일째</small></div><button class="icon-btn" data-a="unsel" aria-label="닫기">${ICON.close}</button></div>
      <div class="aq-fstats"><div><span>크기</span>${bar(f.size)}<b>${f.size < 40 ? '새끼' : f.size < 75 ? '자라는 중' : '다 자람'}</b></div><div><span>배부름</span>${bar(100 - f.hunger, f.hunger > 70 ? 'warn' : '')}</div><div><span>건강</span>${bar(f.health, f.health < 40 ? 'warn' : '')}</div>${f.stress > 30 ? `<div><span>스트레스</span>${bar(f.stress, 'warn')}</div>` : ''}</div>
      ${parents.length ? `<p class="aq-fam">👪 부모: ${parents.map((p) => esc(label(p))).join(' · ')}</p>` : ''}${kids.length ? `<p class="aq-fam">🍼 새끼 ${kids.length}마리</p>` : ''}
      <p class="aq-tip">${esc(sp.tip)}</p>
      <textarea class="field" id="aqNote" rows="2" placeholder="관찰 메모 (예: 꼬리 색이 진해졌다)">${esc(f.notes || '')}</textarea>
      <div class="aq-row"><button class="btn" data-a="rename">✏️ 이름 짓기</button><button class="btn" data-a="note">메모 저장</button><button class="btn" data-a="rehome">👋 분양</button></div></section>`;
  }
  function listView() {
    const f = fishes();
    const groups = {};
    for (const x of f) (groups[x.species] = groups[x.species] || []).push(x);
    return `<div class="ml-tabs"><button data-tab="fish" class="${tab === 'fish' ? 'on' : ''}">물고기 ${f.length}</button><button data-tab="log" class="${tab === 'log' ? 'on' : ''}">기록</button></div>
      ${tab === 'fish' ? Object.entries(groups).map(([k, xs]) => `<section class="aq-group"><h3>${D.species[k].name} ${xs.length}</h3><div class="aq-grid">${xs.map((x) => `<button class="aq-chip ${sel === x.id ? 'on' : ''} ${x.health < 30 ? 'sick' : ''}" data-sel="${x.id}">${fishSvg(x, 30)}<span>${esc(x.name || '이름 없음')}${SEX[x.sex] ? ` ${SEX[x.sex]}` : ''}</span>${x.size < 40 ? '<em>새끼</em>' : ''}</button>`).join('')}</div></section>`).join('') || '<p class="ml-empty">어항이 비었어요. 🐟 데려오기로 친구를 들여 보세요.</p>'
      : `<ol class="aq-log">${D.tank.log.slice().reverse().map((l) => `<li><small>${new Date(l.t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small>${esc(l.text)}</li>`).join('')}</ol>`}
      <label class="mv-check aq-opt"><input type="checkbox" data-story ${D.story ? 'checked' : ''}><span><b>어항을 이야기에 남기기</b><small>어항 한 줄과 최근 큰일(새끼·합사 등)이 본 이야기에 짧게 붙어요.</small></span></label>`;
  }
  function shopView() {
    return `<div class="sheet-bg aq-shop-bg"><div class="model-sheet aq-shop" role="dialog" aria-label="물고기 데려오기"><div class="vhead"><b>🐟 데려오기</b><button class="icon-btn close" data-a="closeshop" aria-label="닫기">${ICON.close}</button></div>
      <div class="aq-shop-list">${Object.entries(D.species).map(([k, sp]) => `<div class="aq-sp"><span class="aq-pic">${fishSvg({ species: k, color: sp.colors[0], sex: 'm' }, 44)}</span><div><b>${sp.name}</b><small>${sp.temp[0]}~${sp.temp[1]}℃ · ${sp.tip}</small><div class="aq-warn" data-warn="${k}"></div></div><div class="aq-buy"><button class="btn" data-buy="${k}" data-n="1">1</button>${k !== 'betta' ? `<button class="btn" data-buy="${k}" data-n="${sp.school || 2}">${sp.school || 2}</button>` : ''}</div></div>`).join('')}</div></div></div>`;
  }
  function setupView() {
    return `<section class="aq-setup"><img src="/art/ext-aqua.webp" alt=""><h2>우리 어항 만들기</h2><p>캐릭터와 같이 키우는 작은 어항이에요. 실제 시간이 흐르면 배가 고파지고 물이 탁해지고, 구피는 새끼도 낳아요. 물고기는 죽지 않아요. 돌봄이 모자라면 기운이 없어질 뿐이에요.</p>
      <input class="field" id="aqName" placeholder="어항 이름 (예: 숨숨 수초항)"><div class="aq-row"><select class="field" id="aqL">${[20, 45, 60, 90, 120, 180].map((l) => `<option value="${l}" ${l === 60 ? 'selected' : ''}>${l}L</option>`).join('')}</select><label class="mv-check" style="flex:1"><input type="checkbox" id="aqStarter" checked><span><b>구피 한 쌍 + 코리 세 마리로 시작</b></span></label></div>
      <button class="btn primary" data-a="create">🐟 어항 꾸미기</button></section>`;
  }
  function draw() {
    if (!alive) return;
    const f = sel && fishes().find((x) => x.id === sel);
    root.innerHTML = `<div class="page aq" style="max-width:820px"><div class="page-head"><a class="icon-btn" href="${esc(backHref)}" aria-label="뒤로">${ICON.back}</a><div style="flex:1;min-width:0"><h1 style="margin:0">수족관</h1><div class="muted" style="font-size:13px">${esc(D?.character?.name || '')}와 같이 키우는 어항</div></div></div>
      ${!D ? '<p class="muted">물 채우는 중…</p>' : !D.tank ? setupView() : `${tankView()}${statusView()}${f ? fishCard(f) : ''}${listView()}${shop ? shopView() : ''}`}</div>`;
    if (shop) Object.keys(D.species).forEach((k) => api(`/api/chats/${chatId}/aqua/compat/${k}`).then((r) => { const el = root.querySelector(`[data-warn="${k}"]`); if (el && r.warn.length) el.textContent = `⚠️ ${r.warn.join(' ')}`; }).catch(() => {}));
  }
  const apply = (r) => { if (r.tank) D.tank = r.tank; if (r.msg) toast(r.msg); };
  const doAct = async (a, body = {}) => { try { apply(await api(`/api/chats/${chatId}/aqua/${a}`, { method: 'POST', body })); } catch (e) { toast(e.message); } draw(); };
  root.addEventListener('change', async (e) => { if ('story' in e.target.dataset) { D.story = e.target.checked; await api(`/api/chats/${chatId}/aqua`, { method: 'PUT', body: { story: D.story } }); } });
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.fid || d.sel) { sel = d.fid || d.sel; draw(); root.querySelector('.aq-card')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
    if (d.tab) { tab = d.tab; draw(); return; }
    if (d.buy) { shop = false; await doAct('add', { species: d.buy, count: Number(d.n) }); return; }
    if (d.nameok) { await doAct('rename', { fish: d.nameok, name: d.n }); delete visit.names[d.nameok]; draw(); return; }
    const a = d.a;
    if (a === 'create') { const r = await api(`/api/chats/${chatId}/aqua`, { method: 'POST', body: { name: root.querySelector('#aqName').value, liters: root.querySelector('#aqL').value, starter: root.querySelector('#aqStarter').checked } }); D.tank = r.tank; draw(); return; }
    if (['feed', 'water', 'clean'].includes(a)) return doAct(a);
    if (a === 'temp') { const v = prompt('몇 도로 맞출까요? (16~32℃)', D.tank.temp); if (v != null) doAct('temp', { temp: v }); return; }
    if (a === 'shop') { shop = true; draw(); return; }
    if (a === 'closeshop') { shop = false; draw(); return; }
    if (a === 'unsel') { sel = null; draw(); return; }
    if (a === 'closevisit') { visit = null; draw(); return; }
    if (a === 'visit') { busy = 'visit'; draw(); try { visit = await api(`/api/chats/${chatId}/aqua/visit`, { method: 'POST' }); D.tank = visit.tank; } catch (err) { toast(err.message); } busy = ''; draw(); return; }
    const f = fishes().find((x) => x.id === sel);
    if (a === 'rename' && f) { const n = prompt('이름을 지어 주세요', f.name || ''); if (n != null) doAct('rename', { fish: f.id, name: n }); return; }
    if (a === 'note' && f) return doAct('note', { fish: f.id, notes: root.querySelector('#aqNote').value });
    if (a === 'rehome' && f) { if (confirm(`${label(f)}를 분양 보낼까요? 어항에서 떠나요.`)) { sel = null; doAct('rehome', { fish: f.id }); } }
  });
  root.addEventListener('click', (e) => { if (e.target.classList.contains('aq-shop-bg')) { shop = false; draw(); } });
  Promise.all([api(`/api/chats/${chatId}/aqua`), api(`/api/chats/${chatId}`)]).then(([a, c]) => { D = { ...a, character: c.character }; draw(); raf = requestAnimationFrame(loop); })
    .catch((e) => { root.innerHTML = `<div class="page"><p class="err">${esc(e.message)}</p></div>`; });
  draw();
  // 오래 켜 두면 시간이 흐른 걸 가끔 다시 받아 온다
  const refresh = setInterval(async () => { if (!D?.tank || busy) return; const a = await api(`/api/chats/${chatId}/aqua`).catch(() => null); if (a?.tank) { D.tank = a.tank; if (!root.querySelector('.aq-card textarea:focus')) draw(); } }, 120000);
  return () => { alive = false; cancelAnimationFrame(raf); clearInterval(refresh); };
}
