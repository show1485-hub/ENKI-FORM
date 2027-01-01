// JSX 러너 — 본문 속 ```jsx 블록과 카톡·Boggle 템플릿 블록을 샌드박스 iframe 안에서 React로 그린다.
// 루미버스 확장 JSX 러너(show1485-hub/Lumijsxe)를 숨숨집에 옮긴 것.
//
// - JSX 변환(Babel)은 이 페이지에서 한 번만 하고, iframe에는 변환된 코드와 React만 보낸다.
//   (iframe마다 3MB짜리 Babel을 읽지 않아도 돼서 휴대폰에서도 가볍다)
// - iframe은 sandbox="allow-scripts" 라서 이 앱의 로그인·데이터에 직접 손댈 수 없다.
//   필요한 것은 lumi 다리(postMessage)로만 묻는다.
import { TEMPLATES, buildTemplate } from './templates.js';

const ORIGIN = location.origin;
let babelReady = null;
function loadBabel() {
  if (window.Babel) return Promise.resolve();
  if (!babelReady) {
    babelReady = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '/vendor/babel.min.js';
      s.onload = resolve; s.onerror = () => reject(new Error('Babel을 불러오지 못했어요.'));
      document.head.appendChild(s);
    });
  }
  return babelReady;
}
const transpiled = new Map(); // 원본 → 변환 결과
async function transpile(src) {
  if (transpiled.has(src)) return transpiled.get(src);
  await loadBabel();
  const out = window.Babel.transform(src, { presets: [['react', { runtime: 'classic' }]] }).code;
  if (transpiled.size > 200) transpiled.clear();
  transpiled.set(src, out);
  return out;
}

function srcdoc(code, color) {
  const safe = JSON.stringify(code).replace(/</g, '\\u003c');
  // 루미버스 JSX 러너식 「// @background 색」 지시문: 미리보기·채팅의 바탕색
  const bgm = String(code).match(/\/\/\s*@background\s+([#\w(),.% -]{1,40})/);
  const bg = bgm ? bgm[1].trim().replace(/[;<>"']/g, '') : 'transparent';
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:${bg};color:${color};font:14px/1.5 'Pretendard Variable',Pretendard,system-ui,sans-serif}#s{padding:6px 8px;font:12px/1.4 ui-monospace,monospace;opacity:.7;white-space:pre-wrap}</style>
<script src="${ORIGIN}/vendor/react.production.min.js"><\/script><script src="${ORIGIN}/vendor/react-dom.production.min.js"><\/script></head><body><div id="root"></div><div id="s"></div><script>
var S=document.getElementById('s');
window.lumi=(function(){var q=0,p={},L=[];addEventListener('message',function(e){var d=e.data;if(!d)return;if(d.__jsxRes===1&&p[d.id]){(d.ok?p[d.id].r:p[d.id].j)(d.ok?d.data:new Error(d.error));delete p[d.id];return}if(d.__jsxEvent){L.forEach(function(f){try{f(d.__jsxEvent,d.payload)}catch(_){}})}});function c(m,a){return new Promise(function(r,j){var i=++q;p[i]={r:r,j:j};parent.postMessage({__jsxReq:1,id:i,method:m,args:a||[]},'*');setTimeout(function(){if(p[i]){p[i].j(new Error('bridge timeout'));delete p[i]}},8000)})}return{messages:function(n){return c('messages',[n])},lastMessage:function(){return c('lastMessage')},chat:function(){return c('chat')},character:function(){return c('character')},get:function(k){return c('get',[k])},set:function(k,v){return c('set',[k,v])},vars:function(){return c('vars')},getGlobal:function(k){return c('getGlobal',[k])},setGlobal:function(k,v){return c('setGlobal',[k,v])},onChange:function(cb){L.push(cb);return function(){var i=L.indexOf(cb);if(i>=0)L.splice(i,1)}}}})();
function ping(){var r=document.getElementById('root');var h=r?Math.ceil(r.getBoundingClientRect().height):0;if(S)h+=Math.ceil(S.getBoundingClientRect().height);try{parent.postMessage({__jsxRunner:1,h:(h||40)+2},'*')}catch(e){}}
try{
  if(!window.React||!window.ReactDOM) throw new Error('React를 불러오지 못했어요.');
  var run=new Function('React','ReactDOM','root','lumi',${safe}+'\\n;return typeof App!=="undefined"?App:null;');
  var App=run(React,ReactDOM,document.getElementById('root'),window.lumi);
  if(App){ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(App));S.textContent='';}
  else S.textContent='⚠️ App 컴포넌트가 없어요 (function App(){...} 필요)';
  try{new ResizeObserver(ping).observe(document.getElementById('root'))}catch(e){}
}catch(e){S.textContent='⚠️ 렌더 오류: '+(e&&e.message||e);}
ping();setTimeout(ping,300);setTimeout(ping,1200);
<\/script></body></html>`;
}

// 캐릭터 프로필 이미지를 작은 data URL로 (iframe은 로그인 쿠키가 없어 직접 못 불러온다)
async function avatarData(url) {
  try {
    const res = await fetch(url);
    if (!res.ok || !(res.headers.get('content-type') || '').startsWith('image/')) return '';
    const bmp = await createImageBitmap(await res.blob());
    const S = 96, c = document.createElement('canvas');
    c.width = S; c.height = S;
    const r = Math.max(S / bmp.width, S / bmp.height), w = bmp.width * r, h = bmp.height * r;
    c.getContext('2d').drawImage(bmp, (S - w) / 2, (S - h) / 3, w, h); // 얼굴 쪽으로 살짝 위
    return c.toDataURL('image/jpeg', 0.85);
  } catch { return ''; }
}

// 채팅 화면 하나에 러너 하나. ctx: { chatId, character: {id,name,has_avatar}, chatTitle, getMessages: () => [...] }
export function createRunner(ctx) {
  const frames = new Set();
  let custom = {}; // 태그 → JSX 본문 (이 캐릭터의 켜진 컴포넌트)
  let avatars = [];
  const timers = new WeakMap();

  const ready = (async () => {
    try {
      const comps = await fetch(`/api/characters/${ctx.character.id}/components`).then((r) => (r.ok ? r.json() : []));
      for (const c of comps) if (c.enabled !== false && c.tag && c.code) custom[c.tag] = c.code;
    } catch { /* 컴포넌트가 없어도 된다 */ }
    if (ctx.character.has_avatar) {
      const src = await avatarData(`/api/characters/${ctx.character.id}/avatar`);
      if (src) avatars = [{ name: ctx.character.name, src }];
    }
  })();

  const isBlock = (lang) => lang === 'jsx' || lang === 'tsx' || lang === 'react' || !!TEMPLATES[lang] || !!custom[lang];
  const color = () => getComputedStyle(document.documentElement).getPropertyValue('--ui').trim() || '#26232B';

  function sourceFor(seg) {
    const t = buildTemplate(seg.lang, seg.code, custom);
    return t ? `var AVATARS=${JSON.stringify(avatars).replace(/</g, '\\u003c')};\n${t}` : seg.code;
  }

  async function paint(slot, seg) {
    const src = sourceFor(seg);
    if (slot.__src === src) return;
    slot.__src = src;
    let code;
    try { code = await transpile(src); }
    catch (e) {
      // 스트리밍 중엔 아직 다 안 쓴 코드라 변환이 실패하는 게 보통이다. 마지막으로 성공한 화면을 둔다.
      if (!slot.querySelector('iframe')) slot.innerHTML = `<div class="jsx-note">${seg.closed ? '⚠️ JSX 오류: ' + String(e.message || e).split('\n')[0].replace(/[<>&]/g, '') : 'UI를 그리는 중…'}</div>`;
      return;
    }
    if (slot.__src !== src) return; // 그사이 더 새 내용이 왔다
    let iframe = slot.querySelector('iframe');
    if (!iframe) {
      slot.innerHTML = '';
      iframe = document.createElement('iframe');
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.setAttribute('title', seg.lang === 'jsx' ? 'JSX 화면' : `${seg.lang} 화면`);
      iframe.className = 'jsx-frame';
      slot.appendChild(iframe);
      frames.add(iframe);
    }
    iframe.srcdoc = srcdoc(code, color());
  }

  // 본문 renderInto 의 onBlock 으로 쓴다. 스트리밍 중엔 너무 자주 다시 그리지 않게 0.4초씩 모은다.
  function onBlock(slot, seg) {
    clearTimeout(timers.get(slot));
    const go = () => ready.then(() => paint(slot, seg));
    if (seg.closed) go(); else timers.set(slot, setTimeout(go, 400));
  }

  // ---- lumi 다리 ----
  const varsUrl = (scope) => `/api/jsx/vars/${encodeURIComponent(scope)}`;
  const chatScope = `chat:${ctx.chatId}`;
  async function getVars(scope) { const r = await fetch(varsUrl(scope)); if (!r.ok) throw new Error('변수를 읽지 못했어요.'); return r.json(); }
  async function setVar(scope, key, value) {
    const r = await fetch(`${varsUrl(scope)}/${encodeURIComponent(String(key))}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || '저장하지 못했어요.');
    return true;
  }
  const plain = (m) => ({ role: m.role, content: m.content, name: m.role === 'user' ? (ctx.userName || '나') : ctx.character.name, id: m.id });

  async function handle(e, d) {
    let ok = true, data = null, error = '';
    const a = d.args || [];
    try {
      const msgs = ctx.getMessages();
      if (d.method === 'messages') data = msgs.slice(-Math.max(1, Math.min(200, Number(a[0]) || 30))).map(plain);
      else if (d.method === 'lastMessage') data = msgs.length ? plain(msgs[msgs.length - 1]) : null;
      else if (d.method === 'chat' || d.method === 'character') data = { id: ctx.chatId, chatId: ctx.chatId, title: ctx.chatTitle, character_id: ctx.character.id, name: ctx.character.name, user: ctx.userName || '나' };
      else if (d.method === 'get') data = (await getVars(chatScope))[a[0]] ?? null;
      else if (d.method === 'vars') data = await getVars(chatScope);
      else if (d.method === 'set') data = await setVar(chatScope, a[0], a[1]);
      else if (d.method === 'getGlobal') data = (await getVars('global'))[a[0]] ?? null;
      else if (d.method === 'setGlobal') data = await setVar('global', a[0], a[1]);
      else { ok = false; error = '알 수 없는 기능: ' + d.method; }
    } catch (err) { ok = false; error = String(err?.message || err); }
    try { e.source.postMessage({ __jsxRes: 1, id: d.id, ok, data, error }, '*'); } catch { /* iframe이 사라짐 */ }
  }

  function onMessage(e) {
    const d = e.data;
    if (!d) return;
    const iframe = [...frames].find((f) => f.contentWindow === e.source);
    if (!iframe) return; // 이 화면의 JSX가 아닌 곳에서 온 메시지는 무시
    if (d.__jsxReq === 1) { handle(e, d); return; }
    if (d.__jsxRunner === 1 && d.h) iframe.style.height = Math.min(d.h, 4000) + 'px';
  }
  window.addEventListener('message', onMessage);

  // 새 메시지·답변 넘기기 등이 있을 때 lumi.onChange 로 알려 준다.
  function changed() {
    for (const f of frames) {
      if (!f.isConnected) { frames.delete(f); continue; }
      try { f.contentWindow?.postMessage({ __jsxEvent: 'change' }, '*'); } catch { /* 무시 */ }
    }
  }

  function destroy() { window.removeEventListener('message', onMessage); frames.clear(); }

  return { isBlock, onBlock, changed, destroy, ready };
}

// 컴포넌트 미리보기처럼 iframe 하나만 그릴 때
function previewMsgs(sample, name) {
  const text = String(sample || '').trim() || `"…왔어?"\n${name}이(가) 고개를 들었다.`;
  return [{ role: 'user', name: '나', content: '안녕!' }, { role: 'assistant', name, content: text }];
}
export async function previewInto(el, { lang, code, sample, avatars = [], charName = '캐릭터' }) {
  const isTemplate = lang && lang !== 'jsx';
  const src = isTemplate ? `var AVATARS=${JSON.stringify(avatars)};\n${buildTemplate(lang, sample || '', { [lang]: code })}` : code;
  el.innerHTML = '<div class="jsx-note">미리보기를 그리는 중…</div>';
  let out;
  try { out = await transpile(src); } catch (e) { el.innerHTML = `<div class="jsx-note">⚠️ JSX 오류: ${String(e.message || e).split('\n')[0].replace(/[<>&]/g, '')}</div>`; return; }
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-scripts');
  f.className = 'jsx-frame';
  f.setAttribute('title', '미리보기');
  // 미리보기용 lumi: 값은 이 화면 안에서만 기억한다 (실제 대화 변수는 건드리지 않음)
  const mem = { chat: {}, global: {} };
  const onMsg = (e) => {
    if (e.source !== f.contentWindow) return;
    const d = e.data || {};
    if (d.__jsxRunner === 1 && d.h) { f.style.height = Math.min(d.h, 4000) + 'px'; return; }
    if (d.__jsxReq !== 1) return;
    const a = d.args || [];
    let data = null;
    if (d.method === 'get') data = mem.chat[a[0]] ?? null;
    else if (d.method === 'set') { mem.chat[a[0]] = a[1]; data = true; }
    else if (d.method === 'vars') data = { ...mem.chat };
    else if (d.method === 'getGlobal') data = mem.global[a[0]] ?? null;
    else if (d.method === 'setGlobal') { mem.global[a[0]] = a[1]; data = true; }
    // 미리보기에서도 그럴듯한 대화가 보이게: 예시 데이터를 마지막 메시지로 쓴다
    else if (d.method === 'messages') data = previewMsgs(sample, charName).slice(-(Number(a[0]) || 20));
    else if (d.method === 'lastMessage') data = previewMsgs(sample, charName).at(-1);
    else if (d.method === 'chat') data = { id: 'preview', title: '미리보기', character: charName };
    else if (d.method === 'character') data = { id: 'preview', name: charName };
    try { e.source.postMessage({ __jsxRes: 1, id: d.id, ok: true, data, error: '' }, '*'); } catch { /* 무시 */ }
  };
  window.addEventListener('message', onMsg);
  el.innerHTML = '';
  el.appendChild(f);
  f.srcdoc = srcdoc(out, getComputedStyle(document.documentElement).getPropertyValue('--ui').trim() || '#26232B');
  return () => window.removeEventListener('message', onMsg);
}
