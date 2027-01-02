// 🐻 베어포켓 연결 (서버 쪽)
// - 원 제작자가 배포한 bearpocket.js는 사용자가 「캣타워 → 베어포켓」에서 직접 올린다.
//   저장소(GitHub)에는 넣지 않는다. 파일은 DATA_DIR/ext/bearpocket.js 에 그대로 둔다 (고치지 않음).
// - .zip(배포 압축파일)을 올려도 안에서 bearpocket.js를 찾아 꺼낸다.
// - 베어포켓의 저장소(get/set/del/all)를 서버 DB에 둔다. AI에게 보내는 곳과는 전혀 이어지지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { db, now } from './db.js';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const EXT_DIR = path.join(DATA_DIR, 'ext');
const FILE = path.join(EXT_DIR, 'bearpocket.js');

db.exec(`CREATE TABLE IF NOT EXISTS bp_kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)`);

// 아주 작은 zip 읽기: 중앙 디렉터리에서 이름이 bearpocket.js 로 끝나는 항목을 찾는다
function fromZip(buf) {
  let e = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('압축파일을 읽지 못했어요.');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16);
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nlen).toString('utf8');
    if (/(^|\/)bearpocket\.js$/i.test(name)) {
      const ln = buf.readUInt16LE(off + 26), lx = buf.readUInt16LE(off + 28);
      const data = buf.slice(off + 30 + ln + lx, off + 30 + ln + lx + csize);
      if (method === 0) return data;
      if (method === 8) return zlib.inflateRawSync(data);
      throw new Error('이 압축 방식은 못 읽어요. 압축을 풀어 bearpocket.js 파일만 올려 주세요.');
    }
    p += 46 + nlen + xlen + clen;
  }
  throw new Error('압축파일 안에 bearpocket.js가 없어요.');
}

export function bpStatus() {
  try { const st = fs.statSync(FILE); return { installed: true, size: st.size, at: Math.round(st.mtimeMs) }; } catch { return { installed: false }; }
}
export function bpInstall(body, name = '') {
  let buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body || ''));
  if (!buf.length) throw new Error('파일이 비어 있어요.');
  if (buf.readUInt32LE(0) === 0x04034b50 || /\.zip$/i.test(name)) buf = fromZip(buf);
  const head = buf.slice(0, 4000).toString('utf8');
  if (!/BearPocket\s*=/.test(head)) throw new Error('베어포켓 파일(bearpocket.js)이 아닌 것 같아요.');
  fs.mkdirSync(EXT_DIR, { recursive: true });
  fs.writeFileSync(`${FILE}.tmp`, buf); fs.renameSync(`${FILE}.tmp`, FILE);
  return bpStatus();
}
export function bpRemove() { try { fs.unlinkSync(FILE); } catch {} return bpStatus(); }
export const bpFile = () => (fs.existsSync(FILE) ? FILE : null);

const okKey = (k) => typeof k === 'string' && k.length > 0 && k.length <= 200;
export function bpGet(key) {
  if (!okKey(key)) return undefined;
  const r = db.prepare('SELECT value FROM bp_kv WHERE key = ?').get(key);
  if (!r) return undefined;
  try { return JSON.parse(r.value); } catch { return undefined; }
}
export function bpSet(key, value) {
  if (!okKey(key)) throw new Error('키가 잘못됐어요.');
  db.prepare('INSERT INTO bp_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at').run(key, JSON.stringify(value ?? null), now());
}
export function bpDel(key) { if (okKey(key)) db.prepare('DELETE FROM bp_kv WHERE key = ?').run(key); }
export function bpAll(prefix = '') {
  const rows = db.prepare("SELECT key, value FROM bp_kv WHERE substr(key, 1, ?) = ? ORDER BY key").all(prefix.length, prefix);
  return rows.map((r) => { try { return [r.key, JSON.parse(r.value)]; } catch { return [r.key, null]; } });
}
