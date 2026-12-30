// 휴대폰 알림 (웹 푸시). 서버 처음 켤 때 VAPID 열쇠를 만들어 data 폴더에 둔다.
import fs from 'node:fs';
import path from 'node:path';
import webpush from 'web-push';
import { db, now } from './db.js';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const KEY_FILE = path.join(DATA_DIR, 'vapid.json');
let keys;
try { keys = JSON.parse(fs.readFileSync(KEY_FILE, 'utf8')); } catch { keys = webpush.generateVAPIDKeys(); try { fs.writeFileSync(KEY_FILE, JSON.stringify(keys), { mode: 0o600 }); } catch { /* 읽기 전용 */ } }
webpush.setVapidDetails(process.env.PUSH_CONTACT || 'mailto:sumsum@localhost', keys.publicKey, keys.privateKey);
export const PUSH_PUBLIC = keys.publicKey;

db.exec(`CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY,
  sub TEXT NOT NULL,
  label TEXT,
  created_at INTEGER NOT NULL
)`);

export function subscribe(sub, label = '') {
  if (!sub?.endpoint || !sub?.keys?.p256dh) throw new Error('알림 정보가 올바르지 않아요.');
  db.prepare('INSERT INTO push_subs(endpoint, sub, label, created_at) VALUES(?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET sub = excluded.sub, label = excluded.label').run(sub.endpoint, JSON.stringify(sub), String(label).slice(0, 80), now());
}
export const unsubscribe = (endpoint) => db.prepare('DELETE FROM push_subs WHERE endpoint = ?').run(endpoint);
export const pushCount = () => db.prepare('SELECT COUNT(*) AS n FROM push_subs').get().n;

// 등록된 기기 모두에 보낸다. 사라진 기기(404·410)는 지운다.
export async function pushAll(payload) {
  const subs = db.prepare('SELECT endpoint, sub FROM push_subs').all();
  let sent = 0;
  await Promise.all(subs.map(async (r) => {
    try { await webpush.sendNotification(JSON.parse(r.sub), JSON.stringify(payload), { TTL: 6 * 3600 }); sent++; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) unsubscribe(r.endpoint); else console.warn('알림 실패:', e.statusCode || e.message); }
  }));
  return { sent, total: subs.length };
}
