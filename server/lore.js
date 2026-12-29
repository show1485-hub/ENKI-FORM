// 로어북 (실리태번 월드 인포와 호환)
//
// 캐시를 지키는 배치:
//   - "항상 켜기 + 앞쪽" 항목 → 맨 앞 시스템 블록 (매 턴 같으니 캐시에 함께 들어간다)
//   - 키워드로 켜지는 항목 → 마지막 사용자 메시지의 <지침> (턴마다 바뀌어도 앞부분은 그대로)
import { db, now, newId } from './db.js';

db.exec(`
CREATE TABLE IF NOT EXISTS lorebooks (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  global INTEGER NOT NULL DEFAULT 0,     -- 1이면 모든 채팅에 적용
  scan_depth INTEGER,                    -- 비우면 설정의 기본값
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS lore_entries (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES lorebooks(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  keys TEXT NOT NULL DEFAULT '[]',
  secondary TEXT NOT NULL DEFAULT '[]',
  logic TEXT NOT NULL DEFAULT 'and_any',  -- 보조 키워드 조건: and_any | and_all | not_any | not_all
  content TEXT NOT NULL DEFAULT '',
  constant INTEGER NOT NULL DEFAULT 0,    -- 키워드 없이 항상 켜기
  enabled INTEGER NOT NULL DEFAULT 1,
  position TEXT NOT NULL DEFAULT 'tail',  -- front(앞쪽, 항상 켜기 항목만) | tail(뒤쪽)
  priority INTEGER NOT NULL DEFAULT 100,  -- 클수록 먼저 고르고, 넣을 때는 작은 것부터
  case_sensitive INTEGER NOT NULL DEFAULT 0,
  whole_word INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lore_entries_book ON lore_entries(book_id);
CREATE TABLE IF NOT EXISTS character_lorebooks (
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  book_id TEXT NOT NULL REFERENCES lorebooks(id) ON DELETE CASCADE,
  PRIMARY KEY (character_id, book_id)
);
`);

const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const LOGICS = ['and_any', 'and_all', 'not_any', 'not_all'];
const list = (v) => (Array.isArray(v) ? v : String(v || '').split(','))
  .map((x) => String(x).trim()).filter(Boolean).slice(0, 60).map((x) => x.slice(0, 200));

export function entryRow(r) {
  return { ...r, keys: parse(r.keys, []), secondary: parse(r.secondary, []), constant: !!r.constant, enabled: !!r.enabled, case_sensitive: !!r.case_sensitive, whole_word: !!r.whole_word };
}

export function cleanEntry(e = {}, base = {}) {
  const v = { ...base, ...e };
  const constant = !!v.constant;
  return {
    title: String(v.title ?? '').slice(0, 120),
    keys: list(v.keys),
    secondary: list(v.secondary),
    logic: LOGICS.includes(v.logic) ? v.logic : 'and_any',
    content: String(v.content ?? '').slice(0, 20000),
    constant,
    enabled: v.enabled !== false,
    position: constant && v.position === 'front' ? 'front' : 'tail', // 키워드 항목은 캐시를 위해 늘 뒤쪽
    priority: Math.max(-9999, Math.min(9999, Math.round(Number(v.priority ?? 100)) || 0)),
    case_sensitive: !!v.case_sensitive,
    whole_word: !!v.whole_word
  };
}

export function insertEntry(bookId, e) {
  const c = cleanEntry(e);
  const id = newId();
  db.prepare(`INSERT INTO lore_entries(id, book_id, title, keys, secondary, logic, content, constant, enabled, position, priority, case_sensitive, whole_word, created_at, updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, bookId, c.title, JSON.stringify(c.keys), JSON.stringify(c.secondary), c.logic, c.content,
    c.constant ? 1 : 0, c.enabled ? 1 : 0, c.position, c.priority, c.case_sensitive ? 1 : 0, c.whole_word ? 1 : 0, now(), now());
  return id;
}

export function updateEntry(id, patch) {
  const r = db.prepare('SELECT * FROM lore_entries WHERE id = ?').get(id);
  if (!r) throw new Error('항목이 없어요.');
  const c = cleanEntry(patch, entryRow(r));
  db.prepare(`UPDATE lore_entries SET title=?, keys=?, secondary=?, logic=?, content=?, constant=?, enabled=?, position=?, priority=?, case_sensitive=?, whole_word=?, updated_at=? WHERE id=?`)
    .run(c.title, JSON.stringify(c.keys), JSON.stringify(c.secondary), c.logic, c.content, c.constant ? 1 : 0, c.enabled ? 1 : 0, c.position, c.priority, c.case_sensitive ? 1 : 0, c.whole_word ? 1 : 0, now(), id);
  db.prepare('UPDATE lorebooks SET updated_at = ? WHERE id = ?').run(now(), r.book_id);
  return entryRow(db.prepare('SELECT * FROM lore_entries WHERE id = ?').get(id));
}

export function createBook({ name, description = '', global = false } = {}) {
  const id = newId();
  db.prepare('INSERT INTO lorebooks(id, name, description, global, created_at, updated_at) VALUES(?,?,?,?,?,?)')
    .run(id, String(name || '새 로어북').trim().slice(0, 80) || '새 로어북', String(description).slice(0, 2000), global ? 1 : 0, now(), now());
  return id;
}

// ---------- 가져오기 / 내보내기 ----------
// 실리태번 월드 인포 { entries: { "0": {...}, ... } } 와 카드 내장 character_book { entries: [...] } 를 모두 받는다.
const ST_LOGIC = { 0: 'and_any', 1: 'not_all', 2: 'not_any', 3: 'and_all' };
const TO_ST_LOGIC = { and_any: 0, not_all: 1, not_any: 2, and_all: 3 };

export function fromExternal(e) {
  const ext = e.extensions || {};
  const pos = e.position;
  // ST 숫자 위치 0 = 캐릭터 정보 앞, 1 = 뒤 / 카드 before_char·after_char → 둘 다 "앞쪽"에 가까운 자리
  const front = ext.enki_position ? ext.enki_position === 'front' : (pos === 0 || pos === 1 || pos === 'before_char' || pos === 'after_char');
  return {
    title: e.comment || e.name || '',
    keys: e.key || e.keys || [],
    secondary: e.keysecondary || e.secondary_keys || [],
    logic: ST_LOGIC[e.selectiveLogic ?? ext.selectiveLogic] || 'and_any',
    content: e.content || '',
    constant: !!e.constant,
    enabled: !(e.disable === true || e.enabled === false),
    position: front ? 'front' : 'tail',
    priority: Number(e.order ?? e.insertion_order ?? e.priority ?? 100),
    case_sensitive: !!(e.caseSensitive ?? e.case_sensitive ?? ext.case_sensitive),
    whole_word: !!(e.matchWholeWords ?? ext.match_whole_words)
  };
}

export function importBook(json, fallbackName) {
  if (!json || typeof json !== 'object') throw new Error('로어북 JSON이 아니에요.');
  const raw = json.entries;
  const entries = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? Object.values(raw) : null;
  if (!entries) throw new Error('로어북 항목(entries)을 찾지 못했어요.');
  const id = createBook({ name: json.name || fallbackName || '가져온 로어북', description: json.description || '' });
  const tx = db.transaction(() => { for (const e of entries.slice(0, 2000)) insertEntry(id, fromExternal(e || {})); });
  tx();
  return { id, count: Math.min(entries.length, 2000) };
}

export function exportBook(bookId) {
  const b = db.prepare('SELECT * FROM lorebooks WHERE id = ?').get(bookId);
  if (!b) throw new Error('로어북이 없어요.');
  const entries = {};
  db.prepare('SELECT * FROM lore_entries WHERE book_id = ? ORDER BY priority, created_at').all(bookId).map(entryRow).forEach((e, i) => {
    entries[i] = {
      uid: i, key: e.keys, keysecondary: e.secondary, comment: e.title, content: e.content,
      constant: e.constant, selective: e.secondary.length > 0, selectiveLogic: TO_ST_LOGIC[e.logic] ?? 0,
      order: e.priority, position: e.position === 'front' ? 0 : 4, depth: 0, disable: !e.enabled,
      caseSensitive: e.case_sensitive, matchWholeWords: e.whole_word, probability: 100, useProbability: false
    };
  });
  return { name: b.name, description: b.description, entries };
}

// ---------- 고르기 ----------
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

// "/정규식/플래그" 꼴이면 정규식, 아니면 글자 포함 여부로 본다.
export function keyHits(key, text, { caseSensitive = false, wholeWord = false } = {}) {
  const m = /^\/(.+)\/([gimsuy]*)$/.exec(key);
  if (m) {
    try { return new RegExp(m[1], m[2].replace('g', '')).test(text); } catch { return false; }
  }
  if (wholeWord && /^[\w-]+$/.test(key)) return new RegExp(`(^|[^\\w])${escapeRe(key)}([^\\w]|$)`, caseSensitive ? '' : 'i').test(text);
  return caseSensitive ? text.includes(key) : text.toLowerCase().includes(key.toLowerCase());
}

export function entryMatches(e, text) {
  if (e.constant) return true;
  const opt = { caseSensitive: e.case_sensitive, wholeWord: e.whole_word };
  if (!e.keys.some((k) => keyHits(k, text, opt))) return false;
  if (!e.secondary.length) return true;
  const hits = e.secondary.map((k) => keyHits(k, text, opt));
  switch (e.logic) {
    case 'and_all': return hits.every(Boolean);
    case 'not_any': return !hits.some(Boolean);
    case 'not_all': return !hits.every(Boolean);
    default: return hits.some(Boolean);
  }
}

// 이 캐릭터에 걸린 책 (연결된 책 + 전체 적용 책)
export function booksFor(characterId) {
  return db.prepare(`SELECT DISTINCT b.* FROM lorebooks b LEFT JOIN character_lorebooks cl ON cl.book_id = b.id
    WHERE b.global = 1 OR cl.character_id = ? ORDER BY b.name`).all(characterId);
}

// history: [{role, content}], 마지막이 이번에 보낼 내 메시지. 반환: { front: 글, tail: [글], used: [{book, title}] }
export function selectLore({ characterId, history, settings }) {
  const books = booksFor(characterId);
  if (!books.length) return { front: '', tail: [], used: [] };
  const budget = Math.max(500, Number(settings.lore_budget) || 6000);
  const picked = [];
  for (const b of books) {
    const depth = Math.max(1, Math.min(100, Number(b.scan_depth || settings.lore_scan_depth) || 4));
    const text = history.slice(-depth).map((h) => h.content).join('\n');
    const entries = db.prepare('SELECT * FROM lore_entries WHERE book_id = ? AND enabled = 1').all(b.id).map(entryRow);
    for (const e of entries) if (e.content.trim() && entryMatches(e, text)) picked.push({ ...e, book: b.name });
  }
  // 우선순위가 높은 것부터 예산 안에서 고른다. 앞쪽 고정 항목은 예산과 따로 센다(캐시에 들어가므로).
  const frontList = picked.filter((e) => e.position === 'front').sort((a, b) => a.priority - b.priority || a.created_at - b.created_at);
  const tailCand = picked.filter((e) => e.position !== 'front').sort((a, b) => b.priority - a.priority || a.created_at - b.created_at);
  const tailList = [];
  let used = 0;
  for (const e of tailCand) {
    if (used + e.content.length > budget) continue;
    tailList.push(e); used += e.content.length;
  }
  tailList.sort((a, b) => a.priority - b.priority || a.created_at - b.created_at);
  return {
    front: frontList.map((e) => e.content.trim()).join('\n\n'),
    tail: tailList.length ? [`[로어북]\n${tailList.map((e) => e.content.trim()).join('\n\n')}`] : [],
    used: [...frontList, ...tailList].map((e) => ({ id: e.id, book: e.book, title: e.title || e.keys[0] || '(제목 없음)', front: e.position === 'front' }))
  };
}
