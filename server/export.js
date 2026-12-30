// 대화 검색과 내보내기 (txt · 마크다운 · html · epub · json)
import { db } from './db.js';

const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function rowsOf(chatId) {
  return db.prepare('SELECT id, seq, role, swipes, swipe_idx, thinking, speaker_id, created_at FROM messages WHERE chat_id = ? ORDER BY seq').all(chatId)
    .map((r) => { const sw = parse(r.swipes, ['']); return { id: r.id, seq: r.seq, role: r.role, content: sw[r.swipe_idx] ?? '', thinking: parse(r.thinking, [])[r.swipe_idx] || '', speaker_id: r.speaker_id, at: r.created_at }; });
}
function namesFor(chat) {
  const mem = db.prepare('SELECT c.id, c.name FROM chat_members m JOIN characters c ON c.id = m.character_id WHERE m.chat_id = ? ORDER BY m.pos').all(chat.id);
  const main = db.prepare('SELECT id, name FROM characters WHERE id = ?').get(chat.character_id);
  const map = new Map([[main?.id, main?.name || '캐릭터'], ...mem.map((m) => [m.id, m.name])]);
  return { map, group: mem.length >= 2, title: mem.length >= 2 ? mem.map((m) => m.name).join(' · ') : main?.name || '캐릭터' };
}
const who = (m, chat, N, userName) => (m.role === 'user' ? userName : N.map.get(m.speaker_id || chat.character_id) || '캐릭터');

// ---------- 검색 ----------
function snippet(text, q) {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  const a = Math.max(0, i - 40); const b = Math.min(text.length, i + q.length + 60);
  return { text: (a ? '…' : '') + text.slice(a, b).replace(/\s+/g, ' ') + (b < text.length ? '…' : ''), at: i };
}
export function searchMessages({ q, chatId = null, userName = '나', limit = 100 }) {
  q = String(q || '').trim();
  if (q.length < 1) return [];
  // 1차: SQL로 후보만 (답변 후보 전체 JSON에서), 2차: 지금 보이는 답에서 다시 확인
  const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const rows = db.prepare(`SELECT m.id, m.chat_id, m.seq, m.role, m.swipes, m.swipe_idx, m.speaker_id, m.created_at FROM messages m
    WHERE m.swipes LIKE ? ESCAPE '\\' ${chatId ? 'AND m.chat_id = ?' : ''} ORDER BY m.created_at DESC LIMIT 2000`).all(...(chatId ? [like, chatId] : [like]));
  const chats = new Map();
  const out = [];
  for (const r of rows) {
    const content = parse(r.swipes, [''])[r.swipe_idx] ?? '';
    if (!content.toLowerCase().includes(q.toLowerCase())) continue;
    if (!chats.has(r.chat_id)) { const c = db.prepare('SELECT * FROM chats WHERE id = ?').get(r.chat_id); chats.set(r.chat_id, c ? { c, N: namesFor(c) } : null); }
    const ch = chats.get(r.chat_id); if (!ch) continue;
    out.push({ id: r.id, chat_id: r.chat_id, chat_title: ch.c.title, chat_name: ch.N.title, seq: r.seq, role: r.role, who: who(r, ch.c, ch.N, userName), at: r.created_at, snippet: snippet(content, q).text });
    if (out.length >= limit) break;
  }
  return out;
}

// ---------- 내보내기 ----------
const TZ = process.env.TZ || 'Asia/Seoul'; // 도커 안은 보통 UTC라서 한국 시간으로
const stamp = (t) => new Date(t).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: TZ });
export function exportChat(chatId, { format = 'txt', thinking = false, times = false, userName = '나' } = {}) {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
  if (!chat) throw new Error('채팅이 없어요.');
  const N = namesFor(chat);
  const msgs = rowsOf(chatId).filter((m) => m.content.trim());
  const head = `${N.title} — ${chat.title}`;
  const base = `${N.title}-${chat.title}`.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'sumsum';

  if (format === 'json') {
    return { name: `${base}.json`, type: 'application/json', body: JSON.stringify({ app: 'sumsum-house', kind: 'chat', title: chat.title, characters: [...N.map.values()], user: userName, messages: msgs.map((m) => ({ who: who(m, chat, N, userName), role: m.role, content: m.content, thinking: m.thinking || undefined, at: m.at })) }, null, 2) };
  }
  if (format === 'txt' || format === 'md') {
    const md = format === 'md';
    const lines = [md ? `# ${head}` : head, md ? `_${stamp(chat.created_at)} 시작 · 숨숨집에서 내보냄_` : `${stamp(chat.created_at)} 시작 · 숨숨집에서 내보냄`, ''];
    for (const m of msgs) {
      const name = who(m, chat, N, userName);
      lines.push(md ? `### ${name}${times ? ` · ${stamp(m.at)}` : ''}` : `【${name}】${times ? ` ${stamp(m.at)}` : ''}`);
      if (thinking && m.thinking) lines.push(md ? `> 💭 ${m.thinking.replace(/\n/g, '\n> ')}` : `(생각) ${m.thinking}`);
      lines.push(m.content, '');
    }
    return { name: `${base}.${format}`, type: md ? 'text/markdown; charset=utf-8' : 'text/plain; charset=utf-8', body: lines.join('\n') };
  }
  // 문단: *행동*은 기울임, 줄바꿈은 문단
  const para = (t) => esc(t).replace(/\*([^*\n]+)\*/g, '<em>$1</em>').split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br/>')}</p>`).join('');
  const turn = (m) => `<section class="t ${m.role === 'user' ? 'u' : 'c'}"><h3>${esc(who(m, chat, N, userName))}${times ? ` <small>${esc(stamp(m.at))}</small>` : ''}</h3>${thinking && m.thinking ? `<blockquote>💭 ${esc(m.thinking)}</blockquote>` : ''}${para(m.content)}</section>`;
  const css = 'body{font-family:serif;line-height:1.8;max-width:42em;margin:2em auto;padding:0 1em;color:#3a2c23;background:#fcf6ee}h1{font-size:1.5em}h3{font-size:.95em;margin:1.6em 0 .3em;color:#c8663e}.u h3{color:#5b8bd6}.u p{color:#5a4a3f}small{color:#999;font-weight:normal}blockquote{margin:.4em 0;padding:.4em .8em;border-left:3px solid #e8d6c4;color:#8a7565;font-size:.9em;white-space:pre-wrap}em{color:#8a7565}';
  if (format === 'html') {
    return { name: `${base}.html`, type: 'text/html; charset=utf-8', body: `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(head)}</title><style>${css}</style></head><body><h1>${esc(head)}</h1><p><small>${esc(stamp(chat.created_at))} 시작 · 숨숨집에서 내보냄</small></p>${msgs.map(turn).join('')}</body></html>` };
  }
  if (format === 'epub') {
    // 100턴씩 한 장(챕터)
    const chapters = [];
    for (let i = 0; i < msgs.length; i += 100) chapters.push(msgs.slice(i, i + 100));
    if (!chapters.length) chapters.push([]);
    const xhtml = (title, body) => `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="ko" lang="ko"><head><meta charset="utf-8"/><title>${esc(title)}</title><link rel="stylesheet" href="style.css"/></head><body>${body}</body></html>`;
    const uid = `urn:uuid:${chat.id}`;
    const files = [
      ['mimetype', 'application/epub+zip'],
      ['META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'],
      ['OEBPS/style.css', css.replace('max-width:42em;margin:2em auto;padding:0 1em;', '').replace('background:#fcf6ee', '')],
      ['OEBPS/nav.xhtml', xhtml('차례', `<nav epub:type="toc" xmlns:epub="http://www.idpf.org/2007/ops"><h1>${esc(head)}</h1><ol>${chapters.map((_, i) => `<li><a href="c${i + 1}.xhtml">${chapters.length > 1 ? `${i + 1}장` : esc(chat.title)}</a></li>`).join('')}</ol></nav>`)],
      ...chapters.map((ch, i) => [`OEBPS/c${i + 1}.xhtml`, xhtml(`${i + 1}장`, `${i === 0 ? `<h1>${esc(head)}</h1>` : `<h2>${i + 1}장</h2>`}${ch.map(turn).join('')}`)]),
      ['OEBPS/content.opf', `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="ko"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">${uid}</dc:identifier><dc:title>${esc(head)}</dc:title><dc:language>ko</dc:language><dc:creator>${esc(userName)} &amp; ${esc(N.title)}</dc:creator><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="style.css" media-type="text/css"/>${chapters.map((_, i) => `<item id="c${i + 1}" href="c${i + 1}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${chapters.map((_, i) => `<itemref idref="c${i + 1}"/>`).join('')}</spine></package>`]
    ];
    return { name: `${base}.epub`, type: 'application/epub+zip', body: zipStore(files) };
  }
  throw new Error('모르는 형식이에요.');
}

// 압축 없는 zip (epub용, 의존성 없이)
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xFFFFFFFF; for (const b of buf) c = CRC[(c ^ b) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
export function zipStore(files) {
  const parts = []; const central = []; let off = 0;
  for (const [name, data] of files) {
    const nb = Buffer.from(name, 'utf8'); const db_ = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8'); const crc = crc32(db_);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(0, 8); lh.writeUInt32LE(0, 10);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(db_.length, 18); lh.writeUInt32LE(db_.length, 22); lh.writeUInt16LE(nb.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, nb, db_);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(0, 10); ch.writeUInt32LE(0, 12);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(db_.length, 20); ch.writeUInt32LE(db_.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    central.push(ch, nb);
    off += 30 + nb.length + db_.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}
