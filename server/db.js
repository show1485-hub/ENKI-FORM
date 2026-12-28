// SQLite 저장소. 데이터는 DATA_DIR(기본 ./data) 아래 enki.db 하나에 모두 들어간다.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new Database(path.join(DATA_DIR, 'enki.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  card TEXT NOT NULL,          -- 정규화한 카드 JSON (name, description, personality, scenario, first_mes, mes_example, system_prompt, post_history_instructions, tags, creator_notes)
  avatar BLOB,
  avatar_type TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS chats (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user','assistant')),
  swipes TEXT NOT NULL,        -- JSON 배열: 답변 후보들
  swipe_idx INTEGER NOT NULL DEFAULT 0,
  usage TEXT,                  -- 마지막 생성의 usage JSON (cached_tokens 등)
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id, seq);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);

export const now = () => Date.now();
export const newId = () => crypto.randomUUID();

const DEFAULT_SETTINGS = {
  model: 'google/gemini-2.5-flash',
  temperature: 1.0,
  max_tokens: 1200,
  context_chars: 60000,      // 기록에 쓸 최대 글자 수 (대략 토큰 x 2~3)
  trim_chunk: 20,            // 기록을 자를 때 이 개수만큼 한 번에 잘라서 앞부분을 오래 고정한다
  user_name: '나',
  user_persona: '',
  system_prompt: '너는 {{char}}이(가) 되어 {{user}}와 함께 소설을 이어 쓴다. 지문은 3인칭 과거형으로 쓰고, 대사는 큰따옴표로, 행동 묘사는 *별표*로 감싼다. {{user}}의 말과 행동은 대신 쓰지 않는다.'
};

export function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const out = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    try { out[r.key] = JSON.parse(r.value); } catch { out[r.key] = r.value; }
  }
  return out;
}

export function saveSettings(patch) {
  const allowed = Object.keys(DEFAULT_SETTINGS);
  const stmt = db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  const tx = db.transaction((p) => {
    for (const [k, v] of Object.entries(p)) if (allowed.includes(k)) stmt.run(k, JSON.stringify(v));
  });
  tx(patch);
  return getSettings();
}
