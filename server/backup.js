// 백업: 전체 백업(자동·수동)과 캐릭터 묶음(골라서 내보내기·가져오기)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { db, now, newId, getSettings } from './db.js';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
export const BACKUP_DIR = path.join(DATA_DIR, 'backups');

const tables = () => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((t) => t.name);
const cols = (t) => db.prepare(`PRAGMA table_info("${t}")`).all().map((c) => c.name);
const enc = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Buffer.isBuffer(v) ? { __b64: v.toString('base64') } : v]));
const dec = (v) => (v && typeof v === 'object' && '__b64' in v ? Buffer.from(v.__b64, 'base64') : v);
const stamp = (d = new Date()) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;

// gzip이면 풀고 JSON으로
export function readBundle(buf) {
  const raw = buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf) : buf;
  try { return JSON.parse(raw.toString('utf8')); } catch { throw new Error('백업 파일을 읽지 못했어요.'); }
}

// ---------- 전체 ----------
export function dumpAll() {
  const out = { app: 'sumsum-house', version: 1, at: Date.now(), tables: {} };
  for (const t of tables()) out.tables[t] = db.prepare(`SELECT * FROM "${t}"`).all().map(enc);
  return out;
}

export function restoreAll(b) {
  if (b?.app !== 'sumsum-house' || !b.tables) throw new Error('숨숨집 백업 파일이 아니에요.');
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      for (const t of tables()) {
        if (!Array.isArray(b.tables[t])) continue;
        const cs = cols(t);
        db.prepare(`DELETE FROM "${t}"`).run();
        for (const row of b.tables[t]) insertRow(t, cs, row);
      }
    })();
  } finally { db.pragma('foreign_keys = ON'); }
}

function insertRow(t, cs, row, mode = 'INSERT') {
  const keys = Object.keys(row).filter((k) => cs.includes(k));
  if (!keys.length) return;
  db.prepare(`${mode} INTO "${t}"(${keys.map((k) => `"${k}"`).join(',')}) VALUES(${keys.map(() => '?').join(',')})`).run(...keys.map((k) => dec(row[k])));
}

// ---------- 자동 백업 파일 ----------
export function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR).filter((f) => /^sumsum-\d{8}-\d{4}(-auto)?\.json\.gz$/.test(f))
    .map((f) => { const st = fs.statSync(path.join(BACKUP_DIR, f)); return { name: f, size: st.size, at: st.mtimeMs, auto: f.includes('-auto') }; })
    .sort((a, b) => b.at - a.at);
}
export function backupPath(name) {
  if (!/^sumsum-\d{8}-\d{4}(-auto)?\.json\.gz$/.test(String(name))) throw new Error('백업 이름이 이상해요.');
  const p = path.join(BACKUP_DIR, name);
  if (!fs.existsSync(p)) throw new Error('그 백업이 없어요.');
  return p;
}
export function makeBackup({ auto = false } = {}) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const name = `sumsum-${stamp()}${auto ? '-auto' : ''}.json.gz`;
  const tmp = path.join(BACKUP_DIR, `.${name}.tmp`);
  fs.writeFileSync(tmp, zlib.gzipSync(JSON.stringify(dumpAll()), { level: 6 }));
  fs.renameSync(tmp, path.join(BACKUP_DIR, name));
  pruneBackups();
  return listBackups().find((b) => b.name === name);
}
// 자동 백업은 정해진 개수만 남긴다 (손으로 만든 건 안 지운다)
export function pruneBackups() {
  const keep = Math.max(1, Math.min(60, Number(getSettings().backup_keep) || 7));
  for (const b of listBackups().filter((x) => x.auto).slice(keep)) { try { fs.unlinkSync(path.join(BACKUP_DIR, b.name)); } catch { /* 무시 */ } }
}
export function deleteBackup(name) { fs.unlinkSync(backupPath(name)); }

let timer = null;
export function startAutoBackup() {
  if (timer) return;
  const tick = () => {
    try {
      const s = getSettings();
      if (!s.backup_auto) return;
      const lastAuto = listBackups().find((b) => b.auto);
      const every = Math.max(1, Number(s.backup_every_h) || 24) * 3600_000;
      if (!lastAuto || Date.now() - lastAuto.at >= every) makeBackup({ auto: true });
    } catch (e) { console.error('[자동 백업]', e.message); }
  };
  setTimeout(tick, 60_000);
  timer = setInterval(tick, 30 * 60_000);
  timer.unref?.();
}

// ---------- 캐릭터 묶음 ----------
const inList = (ids) => ids.map(() => '?').join(',') || "''";
const rowsWhere = (t, col, ids) => (ids.length && tables().includes(t) ? db.prepare(`SELECT * FROM "${t}" WHERE "${col}" IN (${inList(ids)})`).all(...ids) : []);
const CHAT_TABLES = () => tables().filter((t) => t !== 'chats' && t !== 'receipts' && cols(t).includes('chat_id'));

export function bundleInfo() {
  return db.prepare('SELECT id, name, avatar_type IS NOT NULL AS has_avatar FROM characters ORDER BY updated_at DESC').all().map((c) => ({
    ...c, has_avatar: !!c.has_avatar,
    chats: db.prepare('SELECT COUNT(*) AS n FROM chats WHERE character_id = ?').get(c.id).n
  }));
}

export function exportBundle(characterIds, { chats: withChats = true } = {}) {
  const C = [...new Set(characterIds)].filter((id) => db.prepare('SELECT 1 FROM characters WHERE id = ?').get(id));
  if (!C.length) throw new Error('고른 캐릭터가 없어요.');
  const T = {};
  const add = (t, rows) => { if (rows.length) (T[t] = T[t] || []).push(...rows); };
  add('characters', rowsWhere('characters', 'id', C));
  for (const t of ['notes', 'char_art', 'character_lorebooks']) add(t, rowsWhere(t, 'character_id', C));
  const bookIds = [...new Set((T.character_lorebooks || []).map((r) => r.book_id))];
  add('lorebooks', rowsWhere('lorebooks', 'id', bookIds));
  add('lore_entries', rowsWhere('lore_entries', 'book_id', bookIds));
  if (withChats) {
    // 그룹 대화는 멤버가 모두 묶음 안에 있을 때만
    const hasMembers = tables().includes('chat_members');
    const chats = rowsWhere('chats', 'character_id', C).filter((ch) => !hasMembers || db.prepare('SELECT character_id FROM chat_members WHERE chat_id = ?').all(ch.id).every((m) => C.includes(m.character_id)));
    const chatIds = chats.map((c) => c.id);
    add('chats', chats);
    for (const t of CHAT_TABLES()) add(t, rowsWhere(t, 'chat_id', chatIds));
    add('phone_msgs', rowsWhere('phone_msgs', 'thread_id', (T.phone_threads || []).map((r) => r.id)));
    add('phone_comments', rowsWhere('phone_comments', 'post_id', (T.phone_posts || []).map((r) => r.id)));
    const msgIds = (T.messages || []).map((m) => m.id);
    add('translations', rowsWhere('translations', 'message_id', msgIds));
    const refIds = [...msgIds, ...(T.memories || []).map((m) => m.id), ...C];
    add('embeddings', rowsWhere('embeddings', 'ref_id', refIds));
    const scopes = [...C, ...chatIds];
    if (tables().includes('jsx_vars')) add('jsx_vars', db.prepare('SELECT * FROM jsx_vars').all().filter((r) => scopes.some((id) => String(r.scope).includes(id))));
  }
  for (const t of Object.keys(T)) T[t] = T[t].map(enc);
  const names = (T.characters || []).map((c) => c.name);
  return { app: 'sumsum-house-bundle', version: 1, at: Date.now(), names, chats: (T.chats || []).length, tables: T };
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

// 묶음 넣기: 덮어쓰지 않고 더한다. 이미 있는 id가 하나라도 있으면 모두 새 id로 바꿔 사본으로 넣는다.
export function importBundle(b) {
  if (b?.app !== 'sumsum-house-bundle' || !b.tables) throw new Error('숨숨집 캐릭터 묶음 파일이 아니에요. (전체 백업은 「백업 되살리기」로 넣어 주세요)');
  const have = new Set(tables());
  const T = Object.fromEntries(Object.entries(b.tables).filter(([t, rows]) => have.has(t) && Array.isArray(rows)));
  // 겹치는지: 고유 id 열이 있는 테이블만 본다
  const clash = Object.entries(T).some(([t, rows]) => cols(t).includes('id') && rows.some((r) => r.id && db.prepare(`SELECT 1 FROM "${t}" WHERE id = ?`).get(r.id)));
  const map = new Map();
  if (clash) {
    for (const rows of Object.values(T)) for (const r of rows) if (typeof r.id === 'string' && /^[0-9a-f-]{36}$/i.test(r.id)) map.set(r.id.toLowerCase(), newId());
  }
  const swap = (v) => (typeof v === 'string' && map.size ? v.replace(UUID, (m) => map.get(m.toLowerCase()) || m) : v);
  const ids = (t) => new Set(have.has(t) ? db.prepare(`SELECT id FROM "${t}"`).all().map((r) => r.id) : []);
  const personas = ids('personas');
  const conns = ids('connections');
  const order = ['characters', 'lorebooks', 'lore_entries', 'character_lorebooks', 'notes', 'char_art', 'chats', 'messages'];
  const names = Object.keys(T).sort((a, b2) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b2) + 1 || 99));
  let chars = 0, chats = 0;
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      const chatIds = new Set();
      for (const t of names) {
        const cs = cols(t);
        for (const r0 of T[t]) {
          const r = Object.fromEntries(Object.entries(r0).map(([k, v]) => [k, swap(v)]));
          if (t === 'chats') {
            if (r.persona_id && !personas.has(r.persona_id)) r.persona_id = null;
            if (r.connection_id && !conns.has(r.connection_id)) r.connection_id = null;
            chatIds.add(r.id);
          }
          if (t === 'characters') { r.updated_at = now(); chars++; }
          insertRow(t, cs, r, 'INSERT OR IGNORE');
          if (t === 'chats') chats++;
        }
      }
      // 묶음에 없는 갈래 부모는 끊는다
      if (cols('chats').includes('parent_id')) for (const id of chatIds) {
        const c = db.prepare('SELECT parent_id FROM chats WHERE id = ?').get(id);
        if (c?.parent_id && !db.prepare('SELECT 1 FROM chats WHERE id = ?').get(c.parent_id)) db.prepare('UPDATE chats SET parent_id = NULL, branch_msg = NULL WHERE id = ?').run(id);
      }
    })();
  } finally { db.pragma('foreign_keys = ON'); }
  return { characters: chars, chats, copied: clash, names: b.names || [] };
}
