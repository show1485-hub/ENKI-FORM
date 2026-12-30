// 번역·병기: 답변의 글 줄(코드 블록 제외)을 줄 수 그대로 번역해 저장한다.
// 화면은 원문 줄 아래에 번역 줄을 끼워 보여 주거나(병기) 번역만 보여 준다.
import { db, now } from './db.js';
import { complete } from './openrouter.js';
import { pickJson } from './places.js';

db.exec(`
CREATE TABLE IF NOT EXISTS translations (
  message_id TEXT NOT NULL,
  lang TEXT NOT NULL,
  hash TEXT NOT NULL,
  lines TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (message_id, lang)
);
`);
if (!db.prepare('PRAGMA table_info(chats)').all().some((x) => x.name === 'char_lang')) db.exec("ALTER TABLE chats ADD COLUMN char_lang TEXT NOT NULL DEFAULT ''"); // 캐릭터가 쓰는 언어 (내 메시지를 이 언어로 바꿔 보냄)
if (!db.prepare('PRAGMA table_info(chats)').all().some((x) => x.name === 'lang_scope')) db.exec("ALTER TABLE chats ADD COLUMN lang_scope TEXT NOT NULL DEFAULT 'all'"); // all = 전부, speech = 대사만
if (!db.prepare('PRAGMA table_info(messages)').all().some((x) => x.name === 'orig')) db.exec('ALTER TABLE messages ADD COLUMN orig TEXT'); // 번역해서 보낸 내 메시지의 원문
if (!db.prepare('PRAGMA table_info(chats)').all().some((x) => x.name === 'trans_mode')) db.exec("ALTER TABLE chats ADD COLUMN trans_mode TEXT NOT NULL DEFAULT 'off'");

export const TRANS_MODES = ['off', 'both', 'only'];
// 한글이 있고 한자·가나가 없으며 로마자가 적은 줄 = 이미 한국어
const HANGUL_LINE = (l) => /[\uac00-\ud7a3]/.test(l) && !/[\u3040-\u30ff\u3400-\u9fff]/.test(l) && (l.match(/[A-Za-z]/g) || []).length < (l.match(/[\uac00-\ud7a3]/g) || []).length;

export function getTranslations(chatId, lang) {
  // 키는 「메시지id|해시」: 다시 쓰기로 생긴 답변마다 번역을 따로 둔다 (옛 키는 메시지id만)
  return db.prepare("SELECT t.message_id, t.hash, t.lines FROM translations t JOIN messages m ON m.id = (CASE WHEN instr(t.message_id, '|') > 0 THEN substr(t.message_id, 1, instr(t.message_id, '|') - 1) ELSE t.message_id END) WHERE m.chat_id = ? AND t.lang = ?").all(chatId, lang)
    .map((r) => ({ message_id: r.message_id.split('|')[0], hash: r.hash, lines: JSON.parse(r.lines) }));
}

export async function translateLines({ conn, chatId, messageId, lines, hash, lang, names = [] }) {
  const src = (Array.isArray(lines) ? lines : []).map((l) => String(l ?? '').slice(0, 2000)).slice(0, 300);
  if (!src.length) return { message_id: messageId, hash, lines: [] };
  const key = messageId ? `${messageId}|${hash}` : null;
  const cached = key ? db.prepare('SELECT hash, lines FROM translations WHERE message_id = ? AND lang = ?').get(key, lang) : null;
  if (cached && cached.hash === hash) return { message_id: messageId, hash, lines: JSON.parse(cached.lines) };
  // 한국어로 옮길 때 이미 한국어인 줄(한자·가나가 없는 줄)은 모델에 안 보낸다: 대사만 외국어인 답변이면 훨씬 짧아진다
  if (/한국어|korean/i.test(lang)) {
    const need = src.map((l, i) => (HANGUL_LINE(l) ? -1 : i)).filter((i) => i >= 0);
    if (need.length < src.length) {
      const sub = need.length ? (await translateLines({ conn, chatId, messageId: null, lines: need.map((i) => src[i]), hash: '', lang: `${lang} `, names })).lines : [];
      const out = src.slice(); need.forEach((i, k) => { out[i] = sub[k] || src[i]; });
      if (key) db.prepare('INSERT INTO translations(message_id, lang, hash, lines, created_at) VALUES(?,?,?,?,?) ON CONFLICT(message_id, lang) DO UPDATE SET hash = excluded.hash, lines = excluded.lines, created_at = excluded.created_at').run(key, lang, hash, JSON.stringify(out), now());
      return { message_id: messageId, hash, lines: out };
    }
  }
  const sys = `너는 롤플레이 소설 번역가다. 주어진 줄들을 ${lang}로 자연스럽게 번역한다.
- 줄 수와 순서를 정확히 지킨다. 줄 하나에 번역 하나. 합치거나 나누지 않는다.
- 소설 문체·말투·감정·존댓말/반말을 살린다. 대사의 따옴표, *행동* 같은 기호는 그대로 둔다.
- 사람 이름과 고유명사는 원래 이름을 그 언어 표기로 옮긴다${names.length ? ` (${names.join(', ')})` : ''}.
- 이미 ${lang}인 줄은 그대로 돌려준다. 성적인 내용도 뜻을 바꾸지 않고 번역한다.
JSON만 출력: {"t":["1번째 줄 번역","2번째 줄 번역", ...]}`;
  const user = JSON.stringify({ lines: src });
  let out = null;
  for (let i = 0; i < 2 && !out; i++) {
    const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId, messageId, kind: 'translate' },
      body: { model: conn.model, temperature: 0.3, max_tokens: 16000, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
        messages: [{ role: 'system', content: sys }, { role: 'user', content: i ? `${user}\n\n(줄 수 ${src.length}개를 꼭 맞춰서 JSON 하나만.)` : user }] } });
    const j = pickJson(r.text);
    const t = Array.isArray(j?.t) ? j.t.map((x) => String(x ?? '')) : null;
    if (t && t.length) out = t;
  }
  if (!out) throw new Error('번역을 못 받았어요. 다시 해 주세요.');
  // 줄 수가 어긋나면 모자란 건 빈칸, 남는 건 마지막 줄에 붙인다
  if (out.length > src.length) out = [...out.slice(0, src.length - 1), out.slice(src.length - 1).join(' ')];
  while (out.length < src.length) out.push('');
  if (messageId) db.prepare('INSERT INTO translations(message_id, lang, hash, lines, created_at) VALUES(?,?,?,?,?) ON CONFLICT(message_id, lang) DO UPDATE SET hash = excluded.hash, lines = excluded.lines, created_at = excluded.created_at')
    .run(key, lang, hash, JSON.stringify(out), now());
  return { message_id: messageId, hash, lines: out };
}

// 내 메시지를 캐릭터 언어로: 줄 구조는 그대로, 맨 앞 「!명령」은 번역하지 않는다
const HANGUL = /[\u3131-\u318e\uac00-\ud7a3]/;
// 큰따옴표·「」 안의 대사만 바꾼다
const QUOTE = /(["\u201c\u300c\u300e])([^"\u201d\u300d\u300f\n]+)(["\u201d\u300d\u300f])/g;
export async function translateOutgoing({ conn, chatId, text, lang, names, scope = 'all' }) {
  if (scope === 'speech') {
    const parts = [...String(text).matchAll(QUOTE)].filter((m) => HANGUL.test(m[2]));
    if (!parts.length) return null;
    const r = await translateLines({ conn, chatId, messageId: null, lines: parts.map((m) => m[2].trim()), hash: '', lang, names });
    let k = 0;
    return String(text).replace(QUOTE, (all, a, body, b) => (HANGUL.test(body) ? `${a}${r.lines[k++] || body}${b}` : all));
  }
  const m = String(text).match(/^(\s*![^\s]+\s*)?([\s\S]*)$/);
  const head = m[1] || ''; const body = m[2] || '';
  if (!HANGUL.test(body)) return null; // 이미 다른 언어로 썼으면 그대로 보낸다
  const rows = body.split('\n'); const idx = []; const lines = [];
  rows.forEach((l, i) => { if (l.trim()) { idx.push(i); lines.push(l.trim()); } });
  const r = await translateLines({ conn, chatId, messageId: null, lines, hash: '', lang, names });
  idx.forEach((i, k) => { rows[i] = r.lines[k] || rows[i]; });
  return head + rows.join('\n');
}
