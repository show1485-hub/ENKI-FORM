// 캐릭터가 먼저 말 걸기: 대화방마다 켜고, 한동안 답이 없으면 캐릭터가 먼저 메시지를 보낸다.
import { db } from './db.js';

db.exec(`CREATE TABLE IF NOT EXISTS proactive (
  chat_id TEXT PRIMARY KEY REFERENCES chats(id) ON DELETE CASCADE,
  config TEXT NOT NULL,
  last_try INTEGER NOT NULL DEFAULT 0
)`);
if (!db.prepare('PRAGMA table_info(messages)').all().some((c) => c.name === 'proactive')) db.exec('ALTER TABLE messages ADD COLUMN proactive INTEGER NOT NULL DEFAULT 0');
if (!db.prepare('PRAGMA table_info(chats)').all().some((c) => c.name === 'seen_at')) db.exec('ALTER TABLE chats ADD COLUMN seen_at INTEGER NOT NULL DEFAULT 0');

export const PRO_DEFAULT = { on: false, idle_h: 3, quiet_from: 23, quiet_to: 8, max_n: 1, notify: true, hint: '' };
const clamp = (v, a, b, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
export function cleanConfig(c = {}) {
  return {
    on: !!c.on,
    idle_h: clamp(c.idle_h, 0.5, 168, 3),
    quiet_from: Math.round(clamp(c.quiet_from, 0, 23, 23)),
    quiet_to: Math.round(clamp(c.quiet_to, 0, 23, 8)),
    max_n: Math.round(clamp(c.max_n, 1, 5, 1)),
    notify: c.notify !== false,
    hint: String(c.hint || '').slice(0, 500)
  };
}
export function getConfig(chatId) {
  const r = db.prepare('SELECT config FROM proactive WHERE chat_id = ?').get(chatId);
  try { return { ...PRO_DEFAULT, ...(r ? JSON.parse(r.config) : {}) }; } catch { return { ...PRO_DEFAULT }; }
}
export function saveConfig(chatId, c) {
  const v = cleanConfig(c);
  db.prepare('INSERT INTO proactive(chat_id, config) VALUES(?,?) ON CONFLICT(chat_id) DO UPDATE SET config = excluded.config').run(chatId, JSON.stringify(v));
  return v;
}
export const markTry = (chatId, t) => db.prepare('UPDATE proactive SET last_try = ? WHERE chat_id = ?').run(t, chatId);

const TZ = process.env.TZ || 'Asia/Seoul';
export const localHour = (t = Date.now()) => Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: TZ }).format(t));
export const localNow = (t = Date.now()) => new Date(t).toLocaleString('ko-KR', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: TZ });
export function inQuiet(h, from, to) { return from === to ? false : from < to ? h >= from && h < to : h >= from || h < to; }

// 지금 말 걸 대화방들
export function dueChats(t = Date.now()) {
  const out = [];
  for (const r of db.prepare('SELECT chat_id, config, last_try FROM proactive').all()) {
    let c; try { c = { ...PRO_DEFAULT, ...JSON.parse(r.config) }; } catch { continue; }
    if (!c.on) continue;
    if (inQuiet(localHour(t), c.quiet_from, c.quiet_to)) continue;
    if (t - r.last_try < 30 * 60_000) continue; // 실패해도 30분은 쉰다
    const msgs = db.prepare('SELECT role, proactive, created_at FROM messages WHERE chat_id = ? ORDER BY seq DESC LIMIT 12').all(r.chat_id);
    if (!msgs.length) continue;
    const last = msgs[0];
    if (t - last.created_at < c.idle_h * 3600_000) continue;
    // 내 답 없이 이미 보낸 먼저-말걸기 수
    let n = 0; for (const m of msgs) { if (m.role === 'user') break; if (m.proactive) n++; }
    if (n >= c.max_n) continue;
    out.push({ chatId: r.chat_id, config: c, idleMs: t - last.created_at, sent: n });
  }
  return out;
}
export function agoText(ms) {
  const h = ms / 3600_000;
  if (h < 1) return `${Math.max(1, Math.round(ms / 60_000))}분`;
  if (h < 48) return `${Math.round(h)}시간`;
  return `${Math.round(h / 24)}일`;
}
