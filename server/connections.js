// 연결 프로필: 「제미니 4」「클로드 오푸스」처럼 공급자·키·모델을 묶어 이름 붙여 저장한다.
// 키는 서버의 session.secret 으로 암호화해서 저장하고, 화면에는 끝 4자리만 보여 준다.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, now, newId, getSettings, saveSettings } from './db.js';

db.exec(`
CREATE TABLE IF NOT EXISTS connections (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  folder TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT 'openrouter',  -- openrouter | openai (OpenAI 호환 주소)
  base_url TEXT NOT NULL DEFAULT '',
  api_key TEXT NOT NULL DEFAULT '',             -- 암호화된 키 (비우면 서버 .env 의 OPENROUTER_API_KEY)
  model TEXT NOT NULL DEFAULT '',
  reasoning_effort TEXT NOT NULL DEFAULT '',    -- 비우면 설정의 값
  sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
`);
const cols = db.prepare('PRAGMA table_info(chats)').all().map((c) => c.name);
if (!cols.includes('connection_id')) db.exec('ALTER TABLE chats ADD COLUMN connection_id TEXT');

export const PROVIDERS = {
  openrouter: { label: 'OpenRouter', base: () => (process.env.OPENROUTER_BASE || 'https://openrouter.ai/api/v1').replace(/\/$/, '') },
  openai: { label: 'OpenAI 호환 (주소 직접 입력)', base: (c) => String(c.base_url || '').replace(/\/$/, '') }
};

// ---------- 키 암호화 ----------
let KEY = null;
function secretKey() {
  if (KEY) return KEY;
  const file = path.join(process.env.DATA_DIR || path.resolve('data'), 'session.secret');
  let s = '';
  try { s = fs.readFileSync(file, 'utf8').trim(); } catch { s = 'sumsum-house'; }
  KEY = crypto.createHash('sha256').update(`conn:${s}`).digest();
  return KEY;
}
export function sealKey(plain) {
  if (!plain) return '';
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', secretKey(), iv);
  const enc = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return `v1:${iv.toString('base64')}:${c.getAuthTag().toString('base64')}:${enc.toString('base64')}`;
}
export function openKey(sealed) {
  if (!sealed) return '';
  try {
    const [, iv, tag, enc] = sealed.split(':');
    const d = crypto.createDecipheriv('aes-256-gcm', secretKey(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
  } catch { return ''; }
}

// 화면에 보낼 모양 (키는 절대 그대로 보내지 않는다)
export function publicConn(r) {
  if (!r) return null;
  const k = openKey(r.api_key);
  return { id: r.id, name: r.name, folder: r.folder, provider: r.provider, base_url: r.base_url, model: r.model, reasoning_effort: r.reasoning_effort,
    key_set: !!k, key_hint: k ? `••••${k.slice(-4)}` : '', sort: r.sort, created_at: r.created_at };
}
export const listConnections = () => db.prepare('SELECT * FROM connections ORDER BY folder, sort, created_at').all();
export const getConnection = (id) => (id ? db.prepare('SELECT * FROM connections WHERE id = ?').get(id) : null);

export function saveConnection(id, body) {
  const b = body || {};
  const prev = getConnection(id);
  const provider = PROVIDERS[b.provider] ? b.provider : prev?.provider || 'openrouter';
  const row = {
    id: prev?.id || newId(),
    name: String(b.name ?? prev?.name ?? '새 연결').trim().slice(0, 40) || '새 연결',
    folder: String(b.folder ?? prev?.folder ?? '').trim().slice(0, 30),
    provider,
    base_url: String(b.base_url ?? prev?.base_url ?? '').trim().slice(0, 300),
    // api_key: 새 값이 오면 바꾸고, clear_key 면 지우고, 아니면 그대로
    api_key: b.clear_key ? '' : b.api_key ? sealKey(String(b.api_key).trim()) : prev?.api_key || '',
    model: String(b.model ?? prev?.model ?? '').trim().slice(0, 160),
    reasoning_effort: ['', 'minimal', 'low', 'medium', 'high'].includes(b.reasoning_effort) ? b.reasoning_effort : prev?.reasoning_effort || '',
    sort: Number(b.sort ?? prev?.sort ?? 0) || 0,
    created_at: prev?.created_at || now(),
    updated_at: now()
  };
  if (provider === 'openai' && !/^https?:\/\//.test(row.base_url)) throw new Error('OpenAI 호환 연결은 주소(http로 시작)가 필요해요. 예: https://api.deepseek.com/v1');
  db.prepare(`INSERT INTO connections(id, name, folder, provider, base_url, api_key, model, reasoning_effort, sort, created_at, updated_at)
    VALUES(@id, @name, @folder, @provider, @base_url, @api_key, @model, @reasoning_effort, @sort, @created_at, @updated_at)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, folder = excluded.folder, provider = excluded.provider, base_url = excluded.base_url, api_key = excluded.api_key,
      model = excluded.model, reasoning_effort = excluded.reasoning_effort, sort = excluded.sort, updated_at = excluded.updated_at`).run(row);
  if (!getSettings().default_connection) saveSettings({ default_connection: row.id });
  return row.id;
}

// 처음 켜질 때: 예전 「모델 목록」을 연결 프로필로 옮긴다
export function migrateConnections() {
  if (listConnections().length) return;
  const s = getSettings();
  const models = s.models?.length ? s.models : [{ id: s.model, label: '' }];
  let def = '';
  models.forEach((m, i) => {
    if (!m?.id) return;
    const id = saveConnection(null, { name: m.label || m.id.split('/').pop(), provider: 'openrouter', model: m.id, sort: i });
    if (m.id === s.model && !def) def = id;
  });
  if (def) saveSettings({ default_connection: def });
}

// 실제로 부를 곳: { kind, base, apiKey, model, reasoning, connId, name }
// spec: 연결 id 또는 모델 이름(예전 방식, 오픈라우터 + .env 키)
export function resolve(spec) {
  const envKey = process.env.OPENROUTER_API_KEY || '';
  const c = getConnection(spec);
  if (c) {
    const key = openKey(c.api_key) || (c.provider === 'openrouter' ? envKey : '');
    return { kind: c.provider, base: PROVIDERS[c.provider].base(c), apiKey: key, model: c.model, reasoning: c.reasoning_effort, connId: c.id, name: c.name };
  }
  return { kind: 'openrouter', base: PROVIDERS.openrouter.base(), apiKey: envKey, model: String(spec || ''), reasoning: '', connId: null, name: '' };
}
// 대화에 쓸 연결: 대화에 정한 연결 → (예전) 대화 모델 → 기본 연결 → 기본 모델
export function resolveChat(chat) {
  const s = getSettings();
  if (chat?.connection_id && getConnection(chat.connection_id)) return resolve(chat.connection_id);
  if (chat?.model) return resolve(chat.model);
  if (s.default_connection && getConnection(s.default_connection)) return resolve(s.default_connection);
  return resolve(s.model);
}
// 보조 작업(기억·커뮤니티·도우미): 설정값이 비어 있으면 그 대화의 연결을 따른다
export function resolveAux(spec, chat) {
  return spec ? resolve(spec) : resolveChat(chat);
}

// 연결의 모델 목록 불러오기
export async function fetchModels({ provider, base_url, apiKey }) {
  const base = PROVIDERS[provider]?.base({ base_url }) || PROVIDERS.openrouter.base();
  const headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
  const r = await fetch(`${base}/models`, { headers, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`모델 목록을 못 받았어요 (${r.status}) ${j.error?.message || ''}`);
  return (j.data || j.models || []).map((m) => ({ id: m.id || m.name, name: m.name && m.name !== m.id ? m.name : '', context: m.context_length || m.context_window || 0,
    prompt: Number(m.pricing?.prompt) || 0, completion: Number(m.pricing?.completion) || 0 })).filter((m) => m.id).sort((a, b) => a.id.localeCompare(b.id));
}
