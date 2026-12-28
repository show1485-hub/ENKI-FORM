// 소설형 본문 그리기: 줄마다 문단을 만들고 "대사"와 *묘사*에 색을 입힌다.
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

export function renderStory(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return '<p>&nbsp;</p>';
  return lines.map((l) => {
    // 줄 전체가 *묘사* 하나뿐이면 문단 자체를 묘사로 칠한다.
    const whole = /^\*[^*]+\*$/.test(l);
    return whole ? `<p class="s">${esc(l.slice(1, -1))}</p>` : `<p>${renderLine(l)}</p>`;
  }).join('');
}
