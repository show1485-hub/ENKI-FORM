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
// 성체 크기: 어항 너비 대비 % (cqw)
const BASE = { guppy: 10, platy: 8, molly: 8.6, sword: 11, neon: 7.4, tetra: 7, ram: 8.4, cory: 8.6, ancistrus: 10.5, oto: 7, shrimp: 6.6, snail: 5.4, betta: 12, goldfish: 13 };
// 그림 크기 (꾸밈 너비 계산용)
const DW = { 'back-0': 168, 'back-1': 199, 'back-2': 99, 'back-3': 72, 'back-4': 89, 'midp-0': 156, 'midp-1': 69, 'midp-2': 88, 'decor-0': 200, 'decor-1': 79, 'decor-2': 211, 'decor-3': 160, 'decor-4': 134, 'decor-5': 120, 'decor-6': 152, 'front-0': 147, 'front-1': 79, 'front-2': 86, 'fx-0': 37 };
const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const isFry = (f, sp) => f.size < 40 && (sp?.live || sp?.eggs);
const frySrc = (f, sp) => sp?.fry ? sp.fry[Math.min(sp.fry.length - 1, Math.floor(f.size / (40 / sp.fry.length)))] : `fry-${hash(f.id) % 3}`;
// 물고기 그림: 스프라이트(왼쪽을 본다) 또는 예전 SVG(오른쪽을 본다)
export function fishPic(f, sp, px) {
  const w = px ? `width:${px}px` : 'width:100%';
  if (isFry(f, sp)) return `<img class="aq-sprite" src="/art/fish/${frySrc(f, sp)}.webp" alt="" draggable="false" style="${w}">`;
  if (f.look) return `<img class="aq-sprite" src="/art/fish/${f.look}.webp" alt="" draggable="false" style="${w}">`;
  return fishSvg(f, px || 40).replace('<svg ', `<svg class="aq-svg" style="${w};height:auto" `);
}
const faceLeft = (f, sp) => !!(f.look || isFry(f, sp));
const lookName = (f, sp) => { const n = sp?.looks?.find((l) => l.k === f.look)?.n || ''; return n === sp?.name ? '' : n; };

export function mountAqua(root, { chatId, api, esc, toast, ICON, backHref }) {
  let view = (() => { try { return localStorage.getItem('aqView') || 'scene'; } catch { return 'scene'; } })(); let D = null; let sel = null; let tab = 'fish'; let shop = false; let deco = null; const shopLook = {}; let visit = null; let busy = ''; let alive = true; let raf = 0;
  const swim = new Map(); // id → {x,y,tx,ty,v,dir}
  const label = (f) => f.name || `이름 없는 ${D.species[f.species]?.name || '물고기'}`;
  const fishes = () => (D?.tank?.fish || []).filter((f) => !f.gone);
  const wq = (w) => (w >= 75 ? '맑음' : w >= 50 ? '보통' : w >= 30 ? '탁함' : '나쁨');

  function zoneY(sp) { return { top: [6, 28], bottom: [86, 94], glass: [14, 88], mid: [12, 80] }[D.species[sp]?.zone || 'mid']; }
  // 헤엄 성격: 최고 속도, 방향 바뀜(흔들림), 쉬는 버릇
  const GAIT = {
    mid: { v: 0.10, turn: 0.10, rest: 0.004 }, top: { v: 0.05, turn: 0.06, rest: 0.008 },
    bottom: { v: 0.09, turn: 0.18, rest: 0.02 }, glass: { v: 0.022, turn: 0.07, rest: 0.02 }
  };
  const gaitOf = (f) => {
    const sp = D.species[f.species] || {}; const g = { ...GAIT[sp.zone || 'mid'] };
    if (f.species === 'betta') g.v = 0.045;
    if (f.species === 'goldfish') g.v = 0.06;
    if (sp.school) g.v *= 1.15;
    if (f.species === 'snail') { g.v = 0.008; g.rest = 0.01; }
    if (f.personality === '장난꾸러기') g.v *= 1.35;
    if (f.health < 30) g.v *= 0.45;
    return g;
  };
  function seed(f) {
    if (swim.has(f.id)) return swim.get(f.id);
    const [a, b] = zoneY(f.species);
    const p = { x: 6 + Math.random() * 88, y: a + Math.random() * (b - a), vx: 0, vy: 0, h: Math.random() * Math.PI * 2, dir: Math.random() < 0.5 ? 1 : -1, rest: 0, ph: Math.random() * 6.28, tilt: 0 };
    p.ox = (Math.random() - 0.5) * 16; p.oy = (Math.random() - 0.5) * 14;
    swim.set(f.id, p); return p;
  }
  let lastT = 0;
  function loop(ts) {
    const tankEl = root.querySelector('.aq-fishes');
    if (!alive) return;
    const k = Math.min(3, lastT ? (ts - lastT) / 16.7 : 1); lastT = ts;
    const list = fishes();
    if (tankEl && k > 0) {
      const ps = list.map((f) => [f, seed(f), D.species[f.species] || {}]);
      for (const [f, p, sp] of ps) {
        const g = gaitOf(f); const [a, b] = zoneY(f.species); const zone = sp.zone || 'mid';
        // 쉬기: 가끔 멈춰 둥실 떠 있다
        if (p.rest > 0) p.rest -= k; else if (Math.random() < g.rest * k) p.rest = 60 + Math.random() * 200;
        const go = p.rest > 0 ? 0.12 : 1;
        // 방향은 조금씩만 틀어진다 (떠돌기)
        p.h += (Math.random() - 0.5) * g.turn * 2 * k;
        let ax = 0, ay = 0;
        ax = Math.cos(p.h) * g.v * go; ay = Math.sin(p.h) * g.v * (zone === 'glass' ? 0.8 : 0.45) * go;
        // 무리: 같은 종끼리 가까이 붙고 같은 쪽으로
        if (sp.school) {
          let cx = 0, cy = 0, avx = 0, avy = 0, n = 0;
          for (const [f2, p2] of ps) if (f2 !== f && f2.species === f.species) { const d = Math.hypot(p2.x - p.x, (p2.y - p.y) * 1.6); if (d < 26) { cx += p2.x; cy += p2.y; avx += p2.vx; avy += p2.vy; n++; } }
          if (n) { ax += ((cx / n + p.ox - p.x) * 0.0014 + (avx / n - p.vx) * 0.02); ay += ((cy / n + p.oy - p.y) * 0.0018 + (avy / n - p.vy) * 0.015); }
        }
        // 서로 부딪히지 않게 (베타 곁은 넓게)
        for (const [f2, p2, sp2] of ps) {
          if (f2 === f || (zone === 'bottom') !== (sp2.zone === 'bottom')) continue;
          const bet = f.species === 'betta' || f2.species === 'betta' || sp.territory || sp2.territory;
          const r = bet ? (f.species === f2.species ? 34 : 18) : f.species === f2.species && sp.school ? 5 : 8;
          const dx = p.x - p2.x, dy = (p.y - p2.y) * 1.6, d = Math.hypot(dx, dy) || 0.01;
          if (d < r) { const s2 = (r - d) / r * 0.02; ax += dx / d * s2; ay += dy / d * s2; }
        }
        // 벽: 가까워지면 부드럽게 돌아선다
        const m = 7;
        if (p.x < m) { ax += (m - p.x) * 0.006; p.h = p.h * 0.9; } if (p.x > 100 - m) { ax -= (p.x - (100 - m)) * 0.006; p.h = Math.PI + (p.h - Math.PI) * 0.9; }
        const mid = (a + b) / 2, half = (b - a) / 2;
        if (Math.abs(p.y - mid) > half * 0.8) ay += (mid - p.y) * 0.002;
        // 속도: 관성 있게 바뀐다
        p.vx += (ax - p.vx * 0.04) * k * 0.9; p.vy += (ay - p.vy * 0.04) * k * 0.9;
        const sp2 = Math.hypot(p.vx, p.vy), max = g.v * 1.6;
        if (sp2 > max) { p.vx *= max / sp2; p.vy *= max / sp2; }
        p.vx *= Math.pow(0.96, k); p.vy *= Math.pow(0.96, k);
        p.x += p.vx * k; p.y += p.vy * k;
        p.x = Math.max(2, Math.min(98, p.x)); p.y = Math.max(a, Math.min(b, p.y));
        if (p.x <= 2 || p.x >= 98) p.h = Math.atan2(Math.sin(p.h), -Math.cos(p.h));
        // 머리 방향은 확실히 바뀔 때만
        if (p.vx > 0.012) p.dir = 1; else if (p.vx < -0.012) p.dir = -1;
        if (Math.random() < 0.002 * k) { p.ox = (Math.random() - 0.5) * 16; p.oy = (Math.random() - 0.5) * 14; }
        p.ph += 0.05 * k;
        p.tilt += (Math.max(-14, Math.min(14, (p.vy / (Math.abs(p.vx) + 0.02)) * 10)) - p.tilt) * 0.08 * k;
      }
      for (const [f, p, sp] of ps) {
        const el = tankEl.querySelector(`[data-fid="${f.id}"]`); if (!el) continue;
        const bob = sp.zone === 'bottom' || sp.zone === 'glass' ? 0 : Math.sin(p.ph) * (p.rest > 0 ? 0.6 : 0.3);
        el.style.left = `${p.x}%`; el.style.top = `${p.y + bob}%`;
        const flip = faceLeft(f, sp) ? -p.dir : p.dir;
        const rot = p.tilt * p.dir * (sp.zone === 'glass' ? 1.8 : 1);
        el.firstElementChild.style.transform = `rotate(${rot.toFixed(1)}deg) scaleX(${flip})`;
      }
    }
    raf = requestAnimationFrame(loop);
  }
  function decorLayer(items, layer) {
    return items.filter((d) => (D.decor[d.k]?.[1] || 'mid') === layer).map((d) => {
      const w = ((DW[d.k] || 120) * 0.13).toFixed(1);
      const bub = d.k === 'fx-0' ? `<span class="aq-bubbles" style="left:${d.x}%">${[0, 1, 2].map((i) => `<img src="/art/fish/fx-1.webp" alt="" style="animation-delay:${i * 1.3}s">`).join('')}</span>` : '';
      return `${bub}<img class="aq-dec ${deco?.pick === d.id ? 'on' : ''}" data-did="${d.id}" src="/art/fish/${d.k}.webp" alt="" draggable="false" style="left:${d.x}%;width:${w}%;${d.flip ? 'transform:translateX(-50%) scaleX(-1)' : ''}">`;
    }).join('');
  }
  function sceneView() {
    const t = D.tank;
    return `<section class="aq-stage scene"><img class="aq-room" src="/art/aqua-scene.webp" srcset="/art/aqua-scene-s.webp 836w, /art/aqua-scene.webp 1672w" sizes="(max-width:820px) 100vw, 820px" alt="${esc(t.name)} 어항" draggable="false">
      <div class="aq-scene-water" style="--murk:${(100 - t.water) / 100}"></div>
      <div class="aq-name"><b>${esc(t.name)}</b><small>${t.liters}L · ${t.temp}℃</small></div>
      <button class="aq-viewbtn" data-a="view" aria-label="물고기 헤엄 보기">🐟 헤엄 보기</button></section>`;
  }
  function tankView() {
    if (view === 'scene' && !deco) return sceneView();
    const t = D.tank;
    const items = deco ? deco.items : (t.decor || []);
    const sparkle = t.water >= 88 && !deco ? `<span class="aq-spark" style="left:18%;top:20%"><img src="/art/fish/fx-3.webp" alt=""></span><span class="aq-spark" style="left:66%;top:12%;animation-delay:1.6s"><img src="/art/fish/fx-2.webp" alt=""></span>` : '';
    return `<section class="aq-stage ${deco ? 'deco' : ''}"><img class="aq-room" src="/art/aqua-room.webp" alt="" draggable="false">
      <div class="aq-tank"><div class="aq-water" style="--murk:${(100 - t.water) / 100}"></div>
      <div class="aq-layer back">${decorLayer(items, 'back')}</div><div class="aq-layer mid">${decorLayer(items, 'mid')}</div>
      <div class="aq-fishes">${fishes().map((f) => {
        const sp = D.species[f.species];
        const cq = ((BASE[f.species] || 9) * (isFry(f, sp) ? (sp.fry ? 1 : 0.8) : f.look === 'topaz-1' ? 1.2 : 1) * (0.4 + (f.size / 100) * 0.6)).toFixed(2);
        return `<button class="aq-fish ${sel === f.id ? 'on' : ''} ${f.health < 30 ? 'sick' : ''}" data-fid="${f.id}" style="left:${seed(f).x}%;top:${seed(f).y}%;width:max(${cq}cqw,${(cq * 2.6).toFixed(1)}px)" aria-label="${esc(label(f))}"><span>${fishPic(f, sp)}</span></button>`;
      }).join('')}</div>
      <div class="aq-layer front">${decorLayer(items, 'front')}</div>${sparkle}</div>
      <div class="aq-name"><b>${esc(t.name)}</b><small>${t.liters}L · ${t.temp}℃</small></div>${deco ? '' : '<button class="aq-viewbtn" data-a="view" aria-label="그림으로 보기">🖼 그림으로</button>'}${deco ? '<div class="aq-deco-hint">꾸미는 중 · 끌어서 옮기고 눌러서 골라요</div>' : ''}</section>`;
  }
  const LAYERS = [['back', '뒤쪽 수초'], ['mid', '가운데 수초·장식물'], ['front', '앞쪽 수초']];
  function decoView() {
    const cur = deco.items.find((d) => d.id === deco.pick);
    return `<section class="aq-deco"><div class="aq-row aq-deco-foot"><button class="btn" data-a="dclear">모두 빼기</button><button class="btn" data-a="dcancel">취소</button><button class="btn primary" data-a="dsave">저장</button></div>
      ${cur ? `<div class="aq-deco-sel"><img src="/art/fish/${cur.k}.webp" alt=""><b>${esc(D.decor[cur.k][0])}</b><div class="aq-row"><button class="btn" data-a="dleft" aria-label="왼쪽으로">◀</button><button class="btn" data-a="dright" aria-label="오른쪽으로">▶</button><button class="btn" data-a="dflip">뒤집기</button><button class="btn" data-a="ddel">빼기</button></div></div>` : '<p class="muted aq-deco-tip">아래에서 골라 넣고, 어항 속 수초·장식물을 끌어서 옮겨요.</p>'}
      ${LAYERS.map(([L, name]) => `<h3>${name}</h3><div class="aq-deco-grid">${Object.entries(D.decor).filter(([, v]) => v[1] === L).map(([k, v]) => `<button data-dadd="${k}"><img src="/art/fish/${k}.webp" alt=""><span>${esc(v[0])}</span></button>`).join('')}</div>`).join('')}</section>`;
  }
  function statusView() {
    const t = D.tank; const f = fishes();
    const hunger = f.length ? f.reduce((a, x) => a + x.hunger, 0) / f.length : 0;
    const health = f.length ? f.reduce((a, x) => a + x.health, 0) / f.length : 100;
    return `<section class="aq-stats">
      <div><span>💧 수질</span>${bar(t.water, t.water < 40 ? 'warn' : '')}<b>${wq(t.water)}</b></div>
      <div><span>🍤 배부름</span>${bar(100 - hunger, hunger > 70 ? 'warn' : '')}<b>${hunger > 70 ? '배고파요' : hunger > 40 ? '출출' : '든든'}</b></div>
      <div><span>💚 건강</span>${bar(health, health < 40 ? 'warn' : '')}<b>${Math.round(health)}</b></div></section>
      <div class="aq-acts"><button data-a="feed">🍤 먹이</button><button data-a="water">💧 물갈이</button><button data-a="clean">🧽 청소</button><button data-a="temp">🌡️ 온도</button><button data-a="shop">🐟 데려오기</button><button data-a="deco">🌿 꾸미기</button><button data-a="visit" ${busy ? 'disabled' : ''}>💬 부르기</button></div>
      ${visit ? `<div class="aq-visit"><p>${esc(visit.text).replace(/\*([^*]+)\*/g, '<i>$1</i>')}</p>${Object.keys(visit.names || {}).length ? `<div class="aq-names">${Object.entries(visit.names).map(([id, n]) => { const x = fishes().find((y) => y.id === id); return x ? `<button data-nameok="${id}" data-n="${esc(n)}">「${esc(n)}」 → ${esc(label(x))}에게</button>` : ''; }).join('')}</div>` : ''}<button class="txt-btn" data-a="closevisit">닫기</button></div>` : ''}`;
  }
  function fishCard(f) {
    const sp = D.species[f.species];
    const parents = f.parents.map((id) => D.tank.fish.find((x) => x.id === id)).filter(Boolean);
    const kids = D.tank.fish.filter((x) => x.parents.includes(f.id) && !x.gone);
    return `<section class="aq-card"><div class="aq-card-h"><span class="aq-pic">${fishPic(f, sp, 56)}</span><div><b>${esc(label(f))} <small>${SEX[f.sex]}</small></b><small>${sp.name}${lookName(f, sp) ? ` · ${esc(lookName(f, sp))}` : ""} · ${esc(f.personality)} · ${days(f.born)}일째</small></div><button class="icon-btn" data-a="unsel" aria-label="닫기">${ICON.close}</button></div>
      <div class="aq-fstats"><div><span>크기</span>${bar(f.size)}<b>${f.size < 40 ? '새끼' : f.size < 75 ? '자라는 중' : '다 자람'}</b></div><div><span>배부름</span>${bar(100 - f.hunger, f.hunger > 70 ? 'warn' : '')}</div><div><span>건강</span>${bar(f.health, f.health < 40 ? 'warn' : '')}</div>${f.stress > 30 ? `<div><span>스트레스</span>${bar(f.stress, 'warn')}</div>` : ''}</div>
      ${parents.length ? `<p class="aq-fam">👪 부모: ${parents.map((p) => esc(label(p))).join(' · ')}</p>` : ''}${kids.length ? `<p class="aq-fam">🍼 새끼 ${kids.length}마리</p>` : ''}
      <p class="aq-tip">${esc(sp.tip)}</p>
      <textarea class="field" id="aqNote" rows="2" placeholder="관찰 메모 (예: 꼬리 색이 진해졌다)">${esc(f.notes || '')}</textarea>
      <div class="aq-row"><button class="btn" data-a="rename">✏️ 이름 짓기</button><button class="btn" data-a="note">메모 저장</button><button class="btn" data-a="rehome">👋 분양</button></div></section>`;
  }
  const CATS = [
    ['territory', '⚔️ 영역 고기', '베타·라미레지는 자기 자리를 지켜요. 같은 종끼리나 서로 같이 두면 싸워요. 따로 키우는 게 좋아요.'],
    ['school', '🐟 무리 고기', '여럿이 모여 다녀야 마음이 편해요.'],
    ['swim', '🐠 헤엄 고기', ''],
    ['bottom', '🦐 바닥·청소 친구', '바닥과 유리를 돌며 남은 먹이와 이끼를 치워요.']
  ];
  const catOf = (sp) => sp.territory ? 'territory' : sp.school && sp.zone !== 'bottom' ? 'school' : (sp.zone === 'bottom' || sp.zone === 'glass') ? 'bottom' : 'swim';
  function listView() {
    const f = fishes();
    const groups = {};
    for (const x of f) (groups[x.species] = groups[x.species] || []).push(x);
    const chips = (xs) => xs.map((x) => `<button class="aq-chip ${sel === x.id ? 'on' : ''} ${x.health < 30 ? 'sick' : ''}" data-sel="${x.id}">${fishPic(x, D.species[x.species], 44)}<span>${esc(x.name || '이름 없음')}${SEX[x.sex] ? ` ${SEX[x.sex]}` : ''}</span>${x.size < 40 ? '<em>새끼</em>' : ''}</button>`).join('');
    const body = CATS.map(([c, title, note]) => {
      const ks = Object.keys(groups).filter((k) => catOf(D.species[k]) === c); if (!ks.length) return '';
      const n = ks.reduce((a, k) => a + groups[k].length, 0);
      return `<section class="aq-cat aq-cat-${c}"><h2>${title} <small>${n}</small></h2>${note ? `<p class="aq-cat-note">${note}</p>` : ''}${ks.map((k) => `<section class="aq-group"><h3>${D.species[k].name} ${groups[k].length}</h3><div class="aq-grid">${chips(groups[k])}</div></section>`).join('')}</section>`;
    }).join('');
    return `<div class="ml-tabs"><button data-tab="fish" class="${tab === 'fish' ? 'on' : ''}">물고기 ${f.length}</button><button data-tab="log" class="${tab === 'log' ? 'on' : ''}">기록</button></div>
      ${tab === 'fish' ? body || '<p class="ml-empty">어항이 비었어요. 🐟 데려오기로 친구를 들여 보세요.</p>'
      : `<ol class="aq-log">${D.tank.log.slice().reverse().map((l) => `<li><small>${new Date(l.t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small>${esc(l.text)}</li>`).join('')}</ol>`}
      <label class="mv-check aq-opt"><input type="checkbox" data-story ${D.story ? 'checked' : ''}><span><b>어항을 이야기에 남기기</b><small>어항 한 줄과 최근 큰일(새끼·합사 등)이 본 이야기에 짧게 붙어요.</small></span></label>`;
  }
  function shopView() {
    return `<div class="sheet-bg aq-shop-bg"><div class="model-sheet aq-shop" role="dialog" aria-label="물고기 데려오기"><div class="vhead"><b>🐟 데려오기</b><button class="icon-btn close" data-a="closeshop" aria-label="닫기">${ICON.close}</button></div>
      <div class="aq-shop-list">${Object.entries(D.species).map(([k, sp]) => {
        const lk = shopLook[k] || sp.looks?.[0]?.k;
        const show = { species: k, look: lk, color: sp.colors?.[0], sex: sp.looks?.find((l) => l.k === lk)?.sex || 'm', size: 90, id: k };
        return `<div class="aq-sp"><span class="aq-pic">${fishPic(show, sp, 56)}</span><div><b>${sp.name}${lookName(show, sp) ? ` <small class="aq-lookname">${esc(lookName(show, sp))}</small>` : ''}</b><small>${sp.temp[0]}~${sp.temp[1]}℃ · ${sp.tip}</small>${sp.looks?.length > 1 ? `<div class="aq-looks">${sp.looks.map((l) => `<button class="${l.k === lk ? 'on' : ''}" data-look="${k}" data-k="${l.k}" title="${esc(l.n)}${l.sex ? (l.sex === 'm' ? ' ♂' : ' ♀') : ''}"><img src="/art/fish/${l.k}.webp" alt="${esc(l.n)}"></button>`).join('')}</div>` : ''}<div class="aq-warn" data-warn="${k}"></div></div><div class="aq-buy"><button class="btn" data-buy="${k}" data-n="1">1</button>${k !== 'betta' ? `<button class="btn" data-buy="${k}" data-n="${sp.school || 2}">${sp.school || 2}</button>` : ''}</div></div>`;
      }).join('')}</div></div></div>`;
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
      ${!D ? '<p class="muted">물 채우는 중…</p>' : !D.tank ? setupView() : deco ? `${tankView()}${decoView()}` : `${tankView()}${statusView()}${f ? fishCard(f) : ''}${listView()}${shop ? shopView() : ''}`}</div>`;
    if (shop) Object.keys(D.species).forEach((k) => api(`/api/chats/${chatId}/aqua/compat/${k}`).then((r) => { const el = root.querySelector(`[data-warn="${k}"]`); if (el && r.warn.length) el.textContent = `⚠️ ${r.warn.join(' ')}`; }).catch(() => {}));
  }
  const apply = (r) => { if (r.tank) D.tank = r.tank; if (r.msg) toast(r.msg); };
  const doAct = async (a, body = {}) => { try { apply(await api(`/api/chats/${chatId}/aqua/${a}`, { method: 'POST', body })); } catch (e) { toast(e.message); } draw(); };
  root.addEventListener('change', async (e) => { if ('story' in e.target.dataset) { D.story = e.target.checked; await api(`/api/chats/${chatId}/aqua`, { method: 'PUT', body: { story: D.story } }); } });
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.fid || d.sel) { sel = d.fid || d.sel; draw(); root.querySelector('.aq-card')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
    if (d.tab) { tab = d.tab; draw(); return; }
    if (d.look) { shopLook[d.look] = d.k; const y = root.querySelector('.aq-shop-list')?.scrollTop; draw(); const el = root.querySelector('.aq-shop-list'); if (el) el.scrollTop = y; return; }
    if (d.buy) { shop = false; const sp = D.species[d.buy]; const lk = shopLook[d.buy]; const sex = lk && Number(d.n) === 1 ? sp.looks.find((l) => l.k === lk)?.sex : undefined; await doAct('add', { species: d.buy, count: Number(d.n), look: lk, sex }); return; }
    if (d.dadd) { if (deco.items.length >= 30) { toast('꾸밈은 30개까지예요.'); return; } const it = { id: `n${Date.now()}`, k: d.dadd, x: 25 + Math.random() * 50, flip: false }; deco.items.push(it); deco.pick = it.id; draw(); return; }
    if (d.nameok) { await doAct('rename', { fish: d.nameok, name: d.n }); delete visit.names[d.nameok]; draw(); return; }
    const a = d.a;
    if (a === 'create') { const r = await api(`/api/chats/${chatId}/aqua`, { method: 'POST', body: { name: root.querySelector('#aqName').value, liters: root.querySelector('#aqL').value, starter: root.querySelector('#aqStarter').checked } }); D.tank = r.tank; draw(); return; }
    if (['feed', 'water', 'clean'].includes(a)) return doAct(a);
    if (a === 'temp') { const v = prompt('몇 도로 맞출까요? (16~32℃)', D.tank.temp); if (v != null) doAct('temp', { temp: v }); return; }
    if (a === 'shop') { shop = true; draw(); return; }
    if (a === 'view') { view = view === 'scene' ? 'swim' : 'scene'; try { localStorage.setItem('aqView', view); } catch {} draw(); return; }
    if (a === 'deco') { sel = null; deco = { items: (D.tank.decor || []).map((x) => ({ ...x })), pick: null }; draw(); root.querySelector('.aq-stage')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    if (deco) {
      const cur = deco.items.find((x) => x.id === deco.pick);
      if (a === 'dcancel') { deco = null; draw(); return; }
      if (a === 'dclear') { if (confirm('수초와 장식물을 모두 뺄까요? (저장해야 바뀌어요)')) { deco.items = []; deco.pick = null; draw(); } return; }
      if (a === 'dsave') { const items = deco.items; deco = null; await doAct('decor', { items }); return; }
      if (cur && a === 'dleft') { cur.x = Math.max(0, cur.x - 4); draw(); return; }
      if (cur && a === 'dright') { cur.x = Math.min(100, cur.x + 4); draw(); return; }
      if (cur && a === 'dflip') { cur.flip = !cur.flip; draw(); return; }
      if (cur && a === 'ddel') { deco.items = deco.items.filter((x) => x !== cur); deco.pick = null; draw(); return; }
    }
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
  // 꾸미기: 어항 속 수초·장식물을 끌어서 옮긴다 (움직임 없이 떼면 고르기)
  root.addEventListener('pointerdown', (e) => {
    const img = deco && e.target.closest('.aq-dec'); if (!img) return;
    e.preventDefault();
    const it = deco.items.find((x) => x.id === img.dataset.did); if (!it) return;
    const box = root.querySelector('.aq-tank').getBoundingClientRect();
    const x0 = e.clientX, start = it.x; let moved = false;
    deco.pick = it.id; root.querySelectorAll('.aq-dec.on').forEach((el) => el.classList.remove('on')); img.classList.add('on');
    const mv = (ev) => { const dx = (ev.clientX - x0) / box.width * 100; if (Math.abs(ev.clientX - x0) > 3) moved = true; it.x = Math.max(0, Math.min(100, start + dx)); img.style.left = `${it.x}%`; const bub = it.k === 'fx-0' ? img.previousElementSibling : null; if (bub?.classList.contains('aq-bubbles')) bub.style.left = `${it.x}%`; };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); draw(); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  });
  Promise.all([api(`/api/chats/${chatId}/aqua`), api(`/api/chats/${chatId}`)]).then(([a, c]) => { D = { ...a, character: c.character }; draw(); raf = requestAnimationFrame(loop); })
    .catch((e) => { root.innerHTML = `<div class="page"><p class="err">${esc(e.message)}</p></div>`; });
  draw();
  // 오래 켜 두면 시간이 흐른 걸 가끔 다시 받아 온다
  const refresh = setInterval(async () => { if (!D?.tank || busy || deco) return; const a = await api(`/api/chats/${chatId}/aqua`).catch(() => null); if (a?.tank) { D.tank = a.tank; if (!root.querySelector('.aq-card textarea:focus')) draw(); } }, 120000);
  return () => { alive = false; cancelAnimationFrame(raf); clearInterval(refresh); };
}
