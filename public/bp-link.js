// 🐻 베어포켓 연결 코드 (숨숨집 쪽)
// 원 제작자의 bearpocket.js는 고치지 않고 그대로 불러온다. 여기는 「AI용 설명서」 3~5번대로 잇는 부분만.
let pocket = null; let loading = null; let info = null;

export const BEAR_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M137 290V266Q137 250 153 250H178M296 250H315Q332 250 332 267V290M332 398V422Q332 439 315 439H296M178 439H152Q137 439 137 423V398" transform="translate(-13.044 -24.791) scale(0.10680)" stroke-width="14.05"/><g transform="translate(-3.142 -4.850) scale(0.02476)" stroke-width="60.6"><path d="M416 628C366 590 364 506 424 474C476 448 530 470 548 520C590 508 634 508 676 520C694 470 748 448 800 474C860 506 858 590 808 628C852 664 874 710 874 765C874 880 770 943 614 943C450 943 349 875 349 770C349 712 372 666 416 628Z"/><g fill="currentColor" stroke="none"><circle cx="513" cy="739" r="31"/><circle cx="722" cy="739" r="31"/><circle cx="616" cy="779" r="19"/></g></g></svg>';

export async function bpInfo(api, fresh = false) { if (!info || fresh) info = await api('/api/ext/bearpocket'); return info; }

// 저장소: 서버 DB (폰·PC가 같이 보고, 숨숨집 백업에 들어감)
function storage(api) {
  return {
    get: async (key) => (await api(`/api/bp/kv?key=${encodeURIComponent(key)}`)).value ?? undefined,
    set: async (key, value) => { await api('/api/bp/kv', { method: 'PUT', body: { key, value } }); },
    del: async (key) => { await api(`/api/bp/kv?key=${encodeURIComponent(key)}`, { method: 'DELETE' }); },
    all: async (prefix) => (await api(`/api/bp/all?prefix=${encodeURIComponent(prefix)}`)).items
  };
}

function loadScript(v) {
  return new Promise((ok, no) => {
    if (window.BearPocket) return ok();
    const s = document.createElement('script'); s.src = `/ext/bearpocket.js?v=${v}`;
    s.onload = () => (window.BearPocket ? ok() : no(new Error('베어포켓을 불러오지 못했어요.')));
    s.onerror = () => no(new Error('베어포켓 파일을 받지 못했어요.'));
    document.head.appendChild(s);
  });
}

// 폰 뒤로가기로 한 단계씩 닫기 (미리보기.html의 방식). 숨숨집 주소(#)는 건드리지 않는다.
let backWired = false;
function wireBack() {
  if (backWired) return; backWired = true;
  addEventListener('popstate', (e) => {
    if (!pocket?.isOpen) return;
    e.stopImmediatePropagation?.();
    pocket.back();
    if (pocket.isOpen) history.pushState({ bear: 1 }, '', location.href);
  }, true);
}

export async function getPocket(api) {
  if (pocket) return pocket;
  if (!loading) loading = (async () => {
    const st = await bpInfo(api);
    if (!st.installed) throw Object.assign(new Error('베어포켓 파일을 먼저 올려 주세요.'), { code: 'none' });
    await loadScript(st.at);
    window.__bearPocket ||= window.BearPocket.create({
      getCharacters: async () => (await api('/api/characters')).map((c) => ({ id: c.id, name: c.name, avatar: c.has_avatar === false ? undefined : `/api/characters/${c.id}/avatar` })),
      getCurrentCharacterId: async () => window.__sumsumChar || null,
      storage: storage(api)
    });
    pocket = window.__bearPocket; wireBack();
    return pocket;
  })().catch((e) => { loading = null; throw e; });
  return loading;
}

export async function openPocket(api) {
  const p = await getPocket(api);
  if (!p.isOpen) history.pushState({ bear: 1 }, '', location.href);
  p.open();
}
export async function keepToPocket(api, { text, characterId, characterName }) {
  const p = await getPocket(api);
  return p.keep({ text, characterId, characterName });
}
