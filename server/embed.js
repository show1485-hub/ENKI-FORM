// 임베딩: 뜻이 비슷한 로어북 항목·기억을 찾아 준다.
// 찾은 내용은 마지막 내 메시지 쪽(<지침>)에만 붙이므로 앞쪽 캐시는 그대로다.
import crypto from 'node:crypto';
import { db, now } from './db.js';
import { noteReceipt } from './openrouter.js';

db.exec(`
CREATE TABLE IF NOT EXISTS embeddings (
  kind TEXT NOT NULL,       -- lore | memory
  ref_id TEXT NOT NULL,
  model TEXT NOT NULL,
  hash TEXT NOT NULL,
  vec BLOB NOT NULL,        -- Float32Array
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (kind, ref_id)
);
`);

const BASE = () => (process.env.OPENROUTER_BASE || 'https://openrouter.ai/api/v1').replace(/\/$/, '');
const hash = (t) => crypto.createHash('sha256').update(t).digest('hex').slice(0, 16);
const toBlob = (arr) => Buffer.from(new Float32Array(arr).buffer);
const fromBlob = (b) => new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);

export async function embedTexts({ apiKey, model, texts, chatId }) {
  if (!texts.length) return [];
  const t0 = Date.now();
  const res = await fetch(`${BASE()}/embeddings`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'X-Title': 'SUMSUM HOUSE' },
    body: JSON.stringify({ model, input: texts }),
    signal: AbortSignal.timeout(30000)
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) throw new Error(`임베딩 오류 ${res.status}: ${j.error?.message || ''}`);
  noteReceipt({ chatId: chatId || null, kind: 'embed' }, model, j.usage ? { ...j.usage, model, provider: j.provider || null } : { model }, t0);
  return (j.data || []).sort((a, b) => a.index - b.index).map((d) => d.embedding);
}

// items: [{ id, text }] → Map(id → Float32Array). 바뀐 것만 새로 만든다.
export async function vectorsFor({ apiKey, model, kind, items, chatId }) {
  const out = new Map();
  const missing = [];
  const get = db.prepare('SELECT * FROM embeddings WHERE kind = ? AND ref_id = ?');
  for (const it of items) {
    const h = hash(it.text);
    const row = get.get(kind, it.id);
    if (row && row.model === model && row.hash === h) out.set(it.id, fromBlob(row.vec));
    else missing.push({ ...it, h });
  }
  const put = db.prepare('INSERT INTO embeddings(kind, ref_id, model, hash, vec, updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(kind, ref_id) DO UPDATE SET model = excluded.model, hash = excluded.hash, vec = excluded.vec, updated_at = excluded.updated_at');
  for (let i = 0; i < missing.length; i += 64) {
    const part = missing.slice(i, i + 64);
    const vecs = await embedTexts({ apiKey, model, texts: part.map((p) => p.text.slice(0, 8000)), chatId });
    part.forEach((p, k) => { if (vecs[k]) { put.run(kind, p.id, model, p.h, toBlob(vecs[k]), now()); out.set(p.id, new Float32Array(vecs[k])); } });
  }
  return out;
}

// Qwen 임베딩은 검색하는 쪽 문장에만 지시문을 붙이면 더 정확하다 (저장된 기억·로어 쪽은 그대로).
export function queryText(model, q) {
  if (!/qwen.*embed/i.test(String(model || ''))) return q;
  return `Instruct: Given recent lines from a roleplay story, retrieve the memories and world lore entries that are relevant to them\nQuery:${q}`;
}

export function cosine(a, b) {
  let d = 0; let na = 0; let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? d / Math.sqrt(na * nb) : 0;
}

// 이번 요청에 더할 것: 키워드로 안 걸린 로어 항목 중 비슷한 것, 그리고 (semantic 모드일 때) 고를 기억 id
export async function semanticPick({ apiKey, s, chatId, characterId, history, usedLoreIds, booksFor, listMemories }) {
  const out = { loreText: '', memIds: null, found: [] };
  if (!s.embed_on || !apiKey) return out;
  const model = s.embed_model || 'openai/text-embedding-3-small';
  const depth = Math.max(1, Math.min(10, Number(s.embed_query_depth) || 3));
  const query = history.slice(-depth).map((h) => h.content).join('\n').slice(-4000);
  if (!query.trim()) return out;
  const topK = Math.max(1, Math.min(20, Number(s.embed_top_k) || 4));
  const th = Math.max(0, Math.min(1, Number(s.embed_threshold) || 0.35));
  const [qv] = await embedTexts({ apiKey, model, texts: [queryText(model, query)], chatId });
  if (!qv) return out;
  const q = new Float32Array(qv);

  if (s.embed_lore !== false) {
    const cand = [];
    for (const b of booksFor(characterId)) {
      for (const e of db.prepare("SELECT id, title, content, constant, position FROM lore_entries WHERE book_id = ? AND enabled = 1").all(b.id)) {
        if (e.constant || e.position === 'front' || usedLoreIds.has(e.id) || !e.content.trim()) continue;
        cand.push({ id: e.id, text: `${e.title || ''}\n${e.content}`.trim(), content: e.content.trim(), title: e.title || '' });
      }
    }
    if (cand.length) {
      const vecs = await vectorsFor({ apiKey, model, kind: 'lore', items: cand, chatId });
      const budget = Math.max(500, Number(s.lore_budget) || 6000);
      let used = 0;
      const ranked = cand.map((c) => ({ ...c, score: vecs.has(c.id) ? cosine(q, vecs.get(c.id)) : 0 })).filter((c) => c.score >= th).sort((a, b) => b.score - a.score).slice(0, topK);
      const keep = [];
      for (const c of ranked) { if (used + c.content.length > budget) continue; keep.push(c); used += c.content.length; }
      if (keep.length) out.loreText = `[관련 로어 (뜻으로 찾음)]\n${keep.map((c) => c.content).join('\n\n')}`;
      out.found.push(...keep.map((c) => ({ kind: 'lore', title: c.title || c.content.slice(0, 20), score: Math.round(c.score * 100) / 100 })));
    }
  }

  if (s.embed_memory !== false && s.mem_inject === 'semantic') {
    const mems = listMemories(chatId).filter((m) => m.kind === 'long' || !m.merged_into);
    if (mems.length) {
      const vecs = await vectorsFor({ apiKey, model, kind: 'memory', items: mems.map((m) => ({ id: m.id, text: m.text })), chatId });
      const ranked = mems.map((m) => ({ m, score: vecs.has(m.id) ? cosine(q, vecs.get(m.id)) : 0 })).sort((a, b) => b.score - a.score);
      const ids = new Set(ranked.filter((r) => r.score >= th).slice(0, topK).map((r) => r.m.id));
      const lastLong = mems.filter((m) => m.kind === 'long').sort((a, b) => b.no - a.no)[0];
      if (lastLong) ids.add(lastLong.id); // 가장 최근 장기 기억은 늘 넣는다 (큰 흐름)
      out.memIds = ids;
      out.found.push(...ranked.filter((r) => ids.has(r.m.id)).map((r) => ({ kind: 'memory', title: `${r.m.kind === 'long' ? '장기' : '단기'} #${r.m.no}`, score: Math.round(r.score * 100) / 100 })));
    }
  }
  return out;
}

export function embedStats() {
  return db.prepare('SELECT kind, model, COUNT(*) AS n FROM embeddings GROUP BY kind, model').all();
}
