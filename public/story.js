// 소설형 본문 그리기: 줄마다 문단을 만들고 "대사"와 *묘사*에 색을 입힌다.
// ```jsx / ```kakao 같은 코드 블록은 JSX 러너가 그릴 자리(.jsx-slot)로 바꾼다.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 한 줄 안에서 "…", “…”, 「…」 는 대사(d), *…* 는 묘사(s)로 감싼다. 나머지는 일반 텍스트.
export function renderLine(line) {
  const re = /(\*[^*\n]+\*)|("[^"\n]*"|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』)/g;
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(line))) {
    out += esc(line.slice(last, m.index));
    if (m[1]) out += `<span class="s">${esc(m[1].slice(1, -1))}</span>`;
    else out += `<span class="d">${esc(m[2])}</span>`;
    last = m.index + m[0].length;
  }
  out += esc(line.slice(last));
  return out;
}

// <!-- 메모 --> 는 화면에서만 숨긴다 (AI에게는 그대로 간다). 폰 자판이 --> 를 → 나 —> 로 바꿔도 닫힌 걸로 본다.
// 닫지 않은 <!-- 는 끝까지 숨긴다 (HTML과 같음).
const HIDE_RE = /<!--[\s\S]*?(?:-{0,2}→|[-—–]{1,2}>|$)/g;
export function hideNotes(text) {
  const src = String(text || '');
  if (!src.includes('<!--')) return { text: src, hid: false };
  return { text: src.replace(HIDE_RE, ''), hid: true };
}

function renderText(text) {
  const h = hideNotes(text);
  const html = renderPlain(h.text);
  return html || (h.hid ? '<p class="hidnote" title="&lt;!-- --&gt; 안의 글은 화면에서만 숨겨요">🙈 숨긴 글</p>' : '');
}
function renderPlain(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.map((l) => (l[0] === '\u2063' ? `<p class="tr">${renderLine(l.slice(1).trim())}</p>` : /^\*[^*]+\*$/.test(l) ? `<p class="s">${esc(l.slice(1, -1))}</p>` : `<p>${renderLine(l)}</p>`)).join('');
}

// 본문을 글 조각과 코드 블록 조각으로 나눈다. 아직 닫히지 않은 블록(스트리밍 중)도 블록으로 본다.
export function parseSegments(text) {
  const src = String(text || '').replace(/\r\n?/g, '\n');
  const segs = [];
  const re = /(^|\n)[ \t]*```[ \t]*([A-Za-z0-9_+-]*)[^\n]*\n/g;
  let pos = 0;
  let m;
  while ((m = re.exec(src))) {
    const start = m.index + m[1].length;
    if (start > pos) segs.push({ type: 'text', text: src.slice(pos, start) });
    const bodyStart = re.lastIndex;
    const close = src.slice(bodyStart).search(/(^|\n)[ \t]*```[ \t]*(\n|$)/);
    if (close < 0) {
      segs.push({ type: 'code', lang: m[2].toLowerCase(), code: src.slice(bodyStart), closed: false });
      pos = src.length;
      break;
    }
    const bodyEnd = bodyStart + close + (src[bodyStart + close] === '\n' ? 1 : 0);
    segs.push({ type: 'code', lang: m[2].toLowerCase(), code: src.slice(bodyStart, bodyEnd).replace(/\n$/, ''), closed: true });
    const after = src.indexOf('```', bodyEnd);
    pos = after + 3;
    re.lastIndex = pos;
  }
  if (pos < src.length) segs.push({ type: 'text', text: src.slice(pos) });
  return segs;
}

function codeHtml(seg) {
  return `<pre class="code"><code>${esc(seg.code)}</code></pre>`;
}

// 문자열 HTML이 필요할 때 (JSX 블록은 그냥 코드로 보여 준다)
export function renderStory(text) {
  const html = parseSegments(text).map((s) => (s.type === 'text' ? renderText(s.text) : codeHtml(s))).join('');
  return html || '<p>&nbsp;</p>';
}

// el 안의 내용을 바꾸되, 이미 있는 JSX 자리(iframe)는 지우지 않고 그대로 둔다.
// isBlock(lang): JSX 러너가 그릴 블록인지, onBlock(slot, seg): 자리 하나를 그리거나 갱신
export function renderInto(el, text, { isBlock = () => false, onBlock = () => {} } = {}) {
  const segs = parseSegments(text);
  if (!segs.length) segs.push({ type: 'text', text: '' });
  const kids = [...el.children].filter((c) => c.classList.contains('piece'));
  // 조각 수나 종류가 달라진 곳부터 뒤를 새로 만든다.
  let i = 0;
  for (; i < segs.length; i++) {
    const s = segs[i];
    const kind = s.type === 'code' && isBlock(s.lang) ? `block:${s.lang}` : s.type;
    let node = kids[i];
    if (!node || node.dataset.kind !== kind) {
      for (let k = i; k < kids.length; k++) kids[k].remove();
      kids.length = i;
      node = document.createElement('div');
      node.className = 'piece';
      node.dataset.kind = kind;
      el.appendChild(node);
      kids.push(node);
      if (kind.startsWith('block:')) node.classList.add('jsx-slot');
    }
    if (kind === 'text') {
      const html = renderText(s.text) || (segs.length === 1 ? '<p>&nbsp;</p>' : '');
      if (node.__html !== html) { node.innerHTML = html; node.__html = html; }
    } else if (kind === 'code') {
      const html = codeHtml(s);
      if (node.__html !== html) { node.innerHTML = html; node.__html = html; }
    } else {
      onBlock(node, s);
    }
  }
  for (let k = i; k < kids.length; k++) kids[k].remove();
}

// 출력량 세기: 코드 블록(JSX 포함)·HTML 태그·마크다운 기호를 빼고 서술과 대사만 센다
export function proseLength(text, { spaces = true } = {}) {
  let t = String(text || '');
  t = t.replace(/```[\s\S]*?(```|$)/g, ' ')            // 코드 블록 (JSX·HTML 블록)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/?[A-Za-z][^>]*>/g, ' ')                 // HTML 태그
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')              // 그림
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')            // 링크는 글자만
    .replace(/^[ \t]*(#{1,6}|>+|[-*+]|\d+\.)[ \t]+/gm, '') // 제목·인용·목록 표시
    .replace(/^[ \t]*([-*_][ \t]*){3,}$/gm, '')           // 가로줄
    .replace(/[*_~`|]/g, '')                              // 강조·표 기호
    .replace(/\r?\n/g, '');
  if (!spaces) t = t.replace(/\s/g, '');
  else t = t.replace(/[ \t]+/g, ' ').trim();
  return [...t].length;
}

// 번역·병기용: 코드 블록을 뺀 글 줄들 (화면에 <p>로 그려지는 줄과 같은 단위)
export function textLines(text) {
  return parseSegments(text).filter((s) => s.type === 'text').flatMap((s) => s.text.split('\n').map((l) => l.trim()).filter(Boolean));
}
export function linesHash(lines) {
  let h = 5381; const t = lines.join('\n');
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return `${(h >>> 0).toString(36)}-${lines.length}`;
}
// mode: both = 원문 줄 아래 번역 줄, only = 번역만
export function withTranslation(text, tl, mode = 'both') {
  let k = 0;
  return parseSegments(text).map((s) => {
    if (s.type !== 'text') return `\n\`\`\`${s.lang}\n${s.code}\n\`\`\`\n`;
    return s.text.split('\n').map((l) => {
      const t = l.trim(); if (!t) return l;
      const tr = (tl[k++] || '').trim();
      if (mode === 'only') return tr || t;
      return tr && tr !== t ? `${t}\n\u2063${tr}` : t;
    }).join('\n');
  }).join('');
}
