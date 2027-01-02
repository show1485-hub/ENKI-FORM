// 영수증: 오픈라우터를 부를 때마다 모델·토큰·캐시·비용을 한 줄씩 남긴다.
// 캐시가 안 맞았을 때 이유를 짐작할 수 있도록 앞부분(시스템 블록) 지문과 잘라낸 개수도 같이 적는다.
import crypto from 'node:crypto';
import { db, now, newId } from './db.js';

db.exec(`
CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY,
  chat_id TEXT,
  message_id TEXT,
  kind TEXT NOT NULL,            -- chat | memory | jsx | community
  model TEXT,
  provider TEXT,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  cached_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  cost REAL,                     -- 달러. 오픈라우터가 알려 준 값
  ms INTEGER,
  prefix_hash TEXT,
  dropped INTEGER,
  notes TEXT,                    -- 캐시 진단 JSON 배열
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS receipts_chat ON receipts(chat_id, created_at);
CREATE INDEX IF NOT EXISTS receipts_time ON receipts(created_at);
`);
{
  const have = db.prepare('PRAGMA table_info(receipts)').all().map((c) => c.name);
  if (!have.includes('reasoning_tokens')) db.exec('ALTER TABLE receipts ADD COLUMN reasoning_tokens INTEGER NOT NULL DEFAULT 0');
  if (!have.includes('tier')) db.exec('ALTER TABLE receipts ADD COLUMN tier TEXT');
}

export const KIND_LABEL = { chat: '대화', memory: '기억 정리', jsx: '컴포넌트 만들기', community: '커뮤니티', embed: '임베딩', helper: '도우미', hamdoku: '햄도쿠', place: '장소 도안', proactive: '먼저 말 걸기', scene: '장면 태그', phone: '숨숨폰', status: '상태창', translate: '번역', ghost: '고스트', migrate: '이사센터', world: '세계 상태', ooc: 'OOC 제작소', chronicle: '관계도·연표', events: '이벤트 카드', check: '캐릭터 점검', compare: '캐릭터 비교', salon: '숨숨살롱', mail: '우편함', aqua: '수족관', qna: '멍냥 Q&A' };
export const CACHE_MIN = 4096; // Gemini 암시적 캐시가 붙기 시작하는 대략적인 입력 크기

export const hashText = (t) => crypto.createHash('sha256').update(String(t || '')).digest('hex').slice(0, 16);

// 바로 앞 대화 영수증과 비교해서 캐시가 덜 맞은 이유를 짐작한다
function diagnose(r, prev) {
  const notes = [];
  const ratio = r.prompt_tokens ? r.cached_tokens / r.prompt_tokens : 0;
  if (r.kind !== 'chat') return notes;
  if (r.prompt_tokens && r.prompt_tokens < CACHE_MIN) notes.push(`입력이 ${r.prompt_tokens.toLocaleString()}토큰이라 아직 짧아요. Gemini는 대략 ${CACHE_MIN.toLocaleString()}토큰부터 캐시가 붙어요.`);
  if (!prev) { notes.push('이 대화의 첫 요청이라 캐시가 아직 없어요.'); return notes; }
  if (prev.model !== r.model) notes.push(`모델이 바뀌었어요 (${prev.model} → ${r.model}). 캐시는 모델마다 따로 쌓여요.`);
  if (prev.prefix_hash && r.prefix_hash && prev.prefix_hash !== r.prefix_hash) notes.push('시스템 프롬프트·캐릭터 설정·항상 켜진 로어 중 무언가가 바뀌어서 앞부분이 달라졌어요.');
  if (prev.dropped != null && r.dropped != null && prev.dropped !== r.dropped) notes.push('기록이 길어져서 오래된 대화를 한 묶음 잘라냈어요. 다음 답변부터 다시 캐시가 쌓여요.');
  if (r.created_at - prev.created_at > 60 * 60 * 1000) notes.push('앞 요청과 1시간 넘게 떨어져 있어서 캐시가 사라졌을 수 있어요.');
  if (prev.provider && r.provider && prev.provider !== r.provider) notes.push(`공급자가 바뀌었어요 (${prev.provider} → ${r.provider}).`);
  if (!notes.length && ratio < 0.5 && r.prompt_tokens >= CACHE_MIN) notes.push('앞부분은 그대로인데 캐시가 덜 맞았어요. 암시적 캐시는 보장되지 않아서 가끔 이래요. 다음 답변에서 다시 확인해 보세요.');
  return notes;
}

export function recordReceipt({ meta = {}, model, usage, ms }) {
  const u = usage || {};
  const r = {
    id: newId(),
    chat_id: meta.chatId || null,
    message_id: meta.messageId || null,
    kind: meta.kind || 'chat',
    model: u.model || model || null,
    provider: u.provider || null,
    prompt_tokens: Number(u.prompt_tokens) || 0,
    cached_tokens: Number(u.prompt_tokens_details?.cached_tokens) || 0,
    completion_tokens: Number(u.completion_tokens) || 0,
    reasoning_tokens: Number(u.completion_tokens_details?.reasoning_tokens ?? u.reasoning_tokens) || 0,
    tier: meta.tier || u.service_tier || null, // 공급자 순서 맨 앞이 …/flex 면 flex 로 기록
    cost: typeof u.cost === 'number' ? u.cost : null,
    ms: ms ?? null,
    prefix_hash: meta.prefixHash || null,
    dropped: meta.dropped ?? null,
    created_at: now()
  };
  const prev = r.chat_id && r.kind === 'chat'
    ? db.prepare("SELECT * FROM receipts WHERE chat_id = ? AND kind IN ('chat', 'proactive') ORDER BY created_at DESC LIMIT 1").get(r.chat_id)
    : null;
  r.notes = JSON.stringify(diagnose(r, prev));
  db.prepare(`INSERT INTO receipts(id, chat_id, message_id, kind, model, provider, prompt_tokens, cached_tokens, completion_tokens, reasoning_tokens, tier, cost, ms, prefix_hash, dropped, notes, created_at)
    VALUES(@id, @chat_id, @message_id, @kind, @model, @provider, @prompt_tokens, @cached_tokens, @completion_tokens, @reasoning_tokens, @tier, @cost, @ms, @prefix_hash, @dropped, @notes, @created_at)`).run(r);
  return shape(r);
}

export function shape(r) {
  if (!r) return null;
  let notes = [];
  try { notes = JSON.parse(r.notes || '[]'); } catch { /* 무시 */ }
  return { ...r, notes, kind_label: KIND_LABEL[r.kind] || r.kind, cache_ratio: r.prompt_tokens ? r.cached_tokens / r.prompt_tokens : 0 };
}

export function receiptForMessage(messageId) {
  return shape(db.prepare('SELECT * FROM receipts WHERE message_id = ? ORDER BY created_at DESC LIMIT 1').get(messageId));
}

const sumSql = `SELECT COUNT(*) AS calls, COALESCE(SUM(prompt_tokens),0) AS prompt_tokens, COALESCE(SUM(cached_tokens),0) AS cached_tokens,
  COALESCE(SUM(completion_tokens),0) AS completion_tokens, SUM(cost) AS cost FROM receipts`;

export function listReceipts({ chatId, from, to, limit = 100, before } = {}) {
  const where = []; const args = [];
  if (chatId) { where.push('r.chat_id = ?'); args.push(chatId); }
  if (from) { where.push('r.created_at >= ?'); args.push(from); }
  if (to) { where.push('r.created_at < ?'); args.push(to); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const items = db.prepare(`SELECT r.*, c.title AS chat_title, ch.name AS character_name FROM receipts r
    LEFT JOIN chats c ON c.id = r.chat_id LEFT JOIN characters ch ON ch.id = c.character_id
    ${w}${before ? `${w ? ' AND' : 'WHERE'} r.created_at < ${Number(before)}` : ''} ORDER BY r.created_at DESC LIMIT ?`).all(...args, Math.min(500, limit)).map(shape);
  const total = db.prepare(`${sumSql} r ${w}`).get(...args);
  const byModel = db.prepare(`SELECT model, COUNT(*) AS calls, COALESCE(SUM(prompt_tokens),0) AS prompt_tokens, COALESCE(SUM(cached_tokens),0) AS cached_tokens,
    COALESCE(SUM(completion_tokens),0) AS completion_tokens, SUM(cost) AS cost FROM receipts r ${w} GROUP BY model ORDER BY cost DESC, calls DESC`).all(...args);
  return { items, total, byModel };
}
