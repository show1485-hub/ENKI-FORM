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
CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('short','long')),
  no INTEGER NOT NULL,          -- 단기 #1, #2… / 장기 #1, #2…
  start_turn INTEGER NOT NULL,
  end_turn INTEGER NOT NULL,
  text TEXT NOT NULL,
  merged_into TEXT,             -- 단기 기억이 합쳐진 장기 기억 id
  edited INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (chat_id, kind, no)
);
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS jsx_vars (
  scope TEXT NOT NULL,          -- 'chat:<채팅 id>' 또는 'global'
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (scope, key)
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);

// 예전 데이터베이스에 없는 칸 채우기
const cols = (t) => db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
if (!cols('chats').includes('model')) db.exec('ALTER TABLE chats ADD COLUMN model TEXT'); // 이 대화만 쓰는 모델 (비우면 기본 모델)

export const now = () => Date.now();
export const newId = () => crypto.randomUUID();

const DEFAULT_SETTINGS = {
  model: 'google/gemini-2.5-flash',
  models: [{ id: 'google/gemini-2.5-flash', label: '' }], // 바로 고를 수 있게 등록해 둔 모델들
  temperature: 1.0,
  krw_rate: 1400,            // 영수증에 원화로 어림해 보여 줄 때 쓰는 환율
  max_tokens: 1200,
  context_chars: 60000,      // 기록에 쓸 최대 글자 수 (대략 토큰 x 2~3)
  trim_chunk: 20,            // 기록을 자를 때 이 개수만큼 한 번에 잘라서 앞부분을 오래 고정한다
  user_name: '나',
  user_persona: '',
  // 로어북
  lore_scan_depth: 4,        // 최근 몇 개 메시지에서 키워드를 찾을지
  lore_budget: 6000,         // 키워드로 켜진 항목에 쓸 최대 글자 수
  // 기억
  mem_enabled: true,
  mem_short_every: 5,        // 몇 턴마다 단기 기억 1개
  mem_short_len: 150,        // 단기 기억 글자 수
  mem_long_every: 2,         // 단기 기억 몇 개마다 장기 기억 1개
  mem_long_len: 300,         // 장기 기억 글자 수
  mem_inject: 'dropped',     // 'dropped' = 기록에서 잘려 나간 부분의 기억만 / 'always' = 언제나 전부
  mem_model: '',             // 비우면 대화 모델을 그대로 쓴다
  community_model: '',       // 익명 커뮤니티용 모델 (비우면 대화 모델)
  mem_short_guide: '최근 대화를 3인칭 과거형으로 정리해. 일어난 일, 감정 변화, 새로 알게 된 사실만 남기고 대사는 꼭 필요할 때만 짧게 인용해. 추측은 쓰지 마.',
  mem_long_guide: '단기 기억 여러 개를 하나로 합쳐 정리해. 관계 변화와 앞으로 이어질 약속·떡밥을 먼저 남기고, 겹치는 내용은 한 번만 써.',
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
