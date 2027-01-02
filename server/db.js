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

if (!cols('messages').includes('thinking')) db.exec("ALTER TABLE messages ADD COLUMN thinking TEXT NOT NULL DEFAULT '[]'"); // 답변마다(스와이프마다) 생각 과정
if (!cols('chats').includes('persona_id')) db.exec('ALTER TABLE chats ADD COLUMN persona_id TEXT'); // 이 대화에서 쓰는 페르소나
db.exec(`
CREATE TABLE IF NOT EXISTS personas (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS presets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`);

export const now = () => Date.now();
export const newId = () => crypto.randomUUID();

const DEFAULT_SETTINGS = {
  model: 'google/gemini-3.5-flash',
  models: [{ id: 'google/gemini-3.5-flash', label: '' }],
  default_connection: '',    // 기본 연결 프로필 id // 바로 고를 수 있게 등록해 둔 모델들
  temperature: 1.0,
  krw_rate: 1400,            // 환율을 못 받아올 때·직접 입력할 때 쓰는 값
  fx_auto: true,             // 실시간 환율 쓰기
  flex_pct: 50,              // flex 할인율 (%)
  flex_models: {},           // { '모델 이름': true } 이 모델은 flex로 계산
  max_tokens: 1200,
  conn_folder_order: [],     // 연결 폴더 순서
  ooc_box: [],               // OOC 보관함 [{ id, title, text, folder }]
  stream_show: true,         // 답변을 쓰는 동안 실시간으로 보여주기
  out_len_on: false,         // 출력량(글자 수) 지시
  out_len_min: 1500,
  out_len_max: 2000,
  out_len_spaces: true,      // 공백 포함해서 세기

  // 생성 (샘플러). 기본값이면 요청에 넣지 않는다 (지원 안 하는 모델에서 오류가 나지 않게)
  top_p: 1,
  top_k: 0,
  min_p: 0,
  top_a: 0,
  frequency_penalty: 0,
  presence_penalty: 0,
  repetition_penalty: 1,
  seed: '',
  stop: [],                  // 정지 문자열
  reasoning_effort: '',      // '' | 'minimal' | 'low' | 'medium' | 'high' (추론 모델)
  reasoning_exclude: true,   // 추론 과정을 받지 않기 (false 면 받아서 접힌 상자로 보여 줌)
  reasoning_max_tokens: 0,   // 생각에 쓸 최대 토큰 (0 = 세기 설정 따름)
  reasoning_collapsed: true, // 생각 상자를 접어서 보여 주기
  // 오픈라우터 공급자 지정
  provider_order: [],        // 예: ['google-vertex', 'google-ai-studio']
  provider_fallbacks: true,
  provider_ignore: [],       // 절대 보내지 않을 공급자
  provider_quantizations: [], // 이 양자화로 돌리는 공급자만
  provider_sort: '',         // '' | 'price' | 'throughput' | 'latency'
  provider_data_collection: '', // '' | 'deny'
  // 프롬프트 관리자: 앞쪽 시스템 블록의 순서와 켜기/끄기, 내가 만든 블록
  prompt_blocks: [
    { id: 'system', on: true }, { id: 'style', on: true }, { id: 'char', on: true }, { id: 'user_role', on: true },
    { id: 'lore', on: true }, { id: 'persona', on: true }, { id: 'examples', on: true }
  ],
  // 문체 (on 일 때만 지시문이 들어간다)
  style: { on: false, pov: '', tense: '', quote: '', action: '', length: '', balance: '', tones: [], avoid: '', sample: '', extra: '' },
  nsfw_prompt: '',           // 성인 콘텐츠 지침 칸 (앞쪽 고정)
  jailbreak_prompt: '',      // 마지막 지침 칸 (매 턴 마지막 메시지 끝)
  jailbreak_on: true,
  custom_blocks: [],         // [{ id, name, content, on, where: 'front' | 'tail' }]
  default_persona: '',
  regex_scripts: [],         // [{ id, name, find, flags, replace, on, targets: ['input'|'output'|'display'] }]
  // 임베딩
  embed_on: false,
  embed_model: 'openai/text-embedding-3-small',
  embed_lore: true,          // 키워드가 안 걸린 로어 항목도 뜻으로 찾기
  embed_memory: true,        // 기억 넣기 방식이 '관련 있는 것만'일 때 기억 고르기
  embed_top_k: 4,
  embed_threshold: 0.35,
  embed_query_depth: 3,      // 최근 몇 개 메시지로 찾을지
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
  community_model: '',
  helper_model: '',
  group_chain: 2, // 그룹에서 한 번에 이어 말하는 최대 캐릭터 수
  prompt_vars: {}, // 모드 변수 ({{#if .이름 == 값}})
  phone_model: '', // 숨숨폰 (문자·SNS·일기) 보조 모델
  scene_model: '', // 장면 → NAI 태그로 바꿀 보조 모델 (비우면 대화 연결)
  nai_model: 'nai-diffusion-5-full', nai_size: 'portrait', nai_steps: 28, nai_scale: 5, nai_sampler: 'k_euler_ancestral',
  nai_quality: true, nai_quality_tags: 'very aesthetic, masterpiece, no text',
  nai_negative: 'lowres, bad anatomy, bad hands, text, error, missing fingers, extra digit, fewer digits, cropped, worst quality, low quality, jpeg artifacts, signature, watermark, username, blurry',
  nai_style: '', nai_user_tags: '',
  translate_model: '',       // 번역 모델 (비우면 대화 연결)
  translate_lang: '한국어',   // 번역할 언어
  backup_auto: true,         // 자동 백업
  backup_every_h: 24,        // 몇 시간마다
  backup_keep: 7,            // 자동 백업 몇 개 남길지
  migrate_model: '',
  world_model: '',           // 세계 상태·세계관 공방 (비우면 상태창 모델 → 대화 연결)         // 이사센터 모델 (비우면 도우미 → 기본 연결)
  status_model: '',          // 상태창 모델 (비우면 대화 연결)
  place_model: '',           // 장소 도안 모델 (비우면 대화 연결)          // 도우미 봇 모델 (비우면 대화 모델)       // 익명 커뮤니티용 모델 (비우면 대화 모델)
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


// ---------- 페르소나 ----------
// 페르소나 폴더·순서
for (const [c, def] of [['folder', "TEXT NOT NULL DEFAULT ''"], ['sort', 'INTEGER NOT NULL DEFAULT 0']]) {
  if (!db.prepare('PRAGMA table_info(personas)').all().some((x) => x.name === c)) db.exec(`ALTER TABLE personas ADD COLUMN ${c} ${def}`);
}
export const listPersonas = () => db.prepare('SELECT * FROM personas ORDER BY folder, sort, created_at').all();
// 처음 켜질 때 기존 내 이름·페르소나로 기본 페르소나를 하나 만든다
export function ensurePersona() {
  if (listPersonas().length) return;
  const s = getSettings();
  const id = newId();
  db.prepare('INSERT INTO personas(id, name, description, created_at) VALUES(?,?,?,?)').run(id, s.user_name || '나', s.user_persona || '', now());
  saveSettings({ default_persona: id });
}
// 기본 페르소나가 바뀌면 설정의 user_name / user_persona 도 맞춰 둔다 (기억 요약 등 옛 코드가 읽는 값)
export function syncDefaultPersona() {
  const s = getSettings();
  const p = db.prepare('SELECT * FROM personas WHERE id = ?').get(s.default_persona) || listPersonas()[0];
  if (p) saveSettings({ default_persona: p.id, user_name: p.name, user_persona: p.description });
}
// 대화마다 쓸 설정: 그 대화의 페르소나가 있으면 내 이름·페르소나를 바꿔 끼운다
if (!db.prepare('PRAGMA table_info(chats)').all().some((c) => c.name === 'impersonate')) db.exec('ALTER TABLE chats ADD COLUMN impersonate INTEGER NOT NULL DEFAULT 0'); // 사칭: 0 금지(OFF), 1 허용(ON)
if (!db.prepare('PRAGMA table_info(chats)').all().some((c) => c.name === 'prompt_vars')) db.exec("ALTER TABLE chats ADD COLUMN prompt_vars TEXT NOT NULL DEFAULT '{}'");
export function settingsFor(chatId) {
  const s = getSettings();
  const chat = chatId ? db.prepare('SELECT persona_id FROM chats WHERE id = ?').get(chatId) : null;
  const p = chat?.persona_id && db.prepare('SELECT * FROM personas WHERE id = ?').get(chat.persona_id);
  // 대화방에서 따로 고른 모드 변수가 있으면 덮어쓴다
  let cv = {};
  if (chatId) { try { cv = JSON.parse(db.prepare('SELECT prompt_vars FROM chats WHERE id = ?').get(chatId)?.prompt_vars || '{}'); } catch { cv = {}; } }
  const vars = { ...(s.prompt_vars || {}), ...cv };
  for (const k of Object.keys(vars)) if (vars[k] === '__off') vars[k] = '';
  return p ? { ...s, prompt_vars: vars, user_name: p.name, user_persona: p.description, persona_id: p.id } : { ...s, prompt_vars: vars, persona_id: s.default_persona };
}

// ---------- 생성 프리셋 ----------
export const PRESET_KEYS = ['prompt_vars', 'out_len_on', 'out_len_min', 'out_len_max', 'out_len_spaces', 'reasoning_max_tokens', 'nsfw_prompt', 'jailbreak_prompt', 'jailbreak_on', 'style', 'temperature', 'max_tokens', 'top_p', 'top_k', 'min_p', 'top_a', 'frequency_penalty', 'presence_penalty', 'repetition_penalty',
  'seed', 'stop', 'reasoning_effort', 'reasoning_exclude', 'system_prompt', 'prompt_blocks', 'custom_blocks'];
export const listPresets = () => db.prepare('SELECT * FROM presets ORDER BY created_at').all().map((p) => ({ ...p, data: JSON.parse(p.data) }));
export function savePreset(name, data) {
  const id = newId();
  const clean = Object.fromEntries(Object.entries(data || {}).filter(([k]) => PRESET_KEYS.includes(k)));
  db.prepare('INSERT INTO presets(id, name, data, created_at) VALUES(?,?,?,?)').run(id, String(name || '프리셋').slice(0, 60), JSON.stringify(clean), now());
  return id;
}
