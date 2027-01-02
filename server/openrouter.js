// 오픈라우터 스트리밍 호출. 글자가 올 때마다 onDelta(text)를 부르고,
// 끝나면 { text, usage } 를 돌려준다. usage.prompt_tokens_details.cached_tokens 가 캐시 적중량이다.

const BASE = (process.env.OPENROUTER_BASE || 'https://openrouter.ai/api/v1').replace(/\/$/, '');

// 호출이 끝날 때마다 영수증을 남기는 고리 (index.js가 채운다)
let onReceipt = null;
export function setReceiptHook(fn) { onReceipt = fn; }
export function noteReceipt(meta, model, usage, t0) { return receiptOf(meta, model, usage, t0); }
function receiptOf(receipt, model, usage, t0) {
  if (!onReceipt || !receipt) return null;
  try { return onReceipt({ meta: receipt, model, usage, ms: Date.now() - t0 }); } catch (e) { console.warn('영수증 기록 실패:', e.message); return null; }
}

// OpenAI 호환(오픈라우터가 아닌) 곳에는 오픈라우터 전용 칸을 빼고 보낸다
function shapeBody(body, kind, stream) {
  if (kind !== 'openai') return { ...body, stream, usage: { include: true } };
  // repetition_penalty·min_p 등은 오픈라우터 전용. 0인 벌점은 보내지 않는다 (구글처럼 모르는 칸이면 거절하는 곳이 있음)
  const { provider, session_id, usage, reasoning, top_a, repetition_penalty, min_p, transforms, ...rest } = body;
  const out = { ...rest, stream };
  for (const k of ['frequency_penalty', 'presence_penalty']) if (!Number(out[k])) delete out[k];
  if (reasoning?.effort) out.reasoning_effort = reasoning.effort;
  if (stream) out.stream_options = { include_usage: true };
  return out;
}
const label = (kind) => (kind === 'openai' ? '연결한 서버' : '오픈라우터');

// 보내기: OpenAI 호환 서버가 「모르는 칸」이라고 거절하면 그 칸을 빼고 한 번 더 보낸다
const KEEP = new Set(['model', 'messages', 'stream', 'max_tokens']);
function unknownFields(text) {
  const out = new Set();
  for (const m of String(text).matchAll(/Unknown name \\?"([a-z_]+)\\?"|Unrecognized request arguments? supplied:\s*([a-z_, ]+)|[Uu]nsupported (?:parameter|argument)s?:?\s*'?"?([a-z_]+)|'([a-z_]+)' is not (?:supported|permitted)|Extra inputs are not permitted.*?"loc":\s*\[[^\]]*"([a-z_]+)"/g)) {
    for (const g of m.slice(1)) if (g) g.split(/[ ,]+/).filter(Boolean).forEach((x) => out.add(x));
  }
  return [...out].filter((k) => !KEEP.has(k));
}
async function post(base, apiKey, payload, signal, kind) {
  const send = (p) => fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.PUBLIC_URL || 'https://github.com/show1485-hub/SUMSUMHOUSE',
      'X-Title': 'SUMSUM HOUSE'
    },
    body: JSON.stringify(p),
    signal
  });
  let res = await send(payload);
  if (kind === 'openai' && res.status === 400) {
    const text = await res.text().catch(() => '');
    const drop = unknownFields(text).filter((k) => k in payload);
    if (!drop.length) return { res, text };
    const p2 = { ...payload }; drop.forEach((k) => delete p2[k]);
    res = await send(p2);
  }
  return { res, text: null };
}
export const _unknownFields = unknownFields;

export async function streamChat({ apiKey, body, onDelta, onThink, signal, receipt, base = BASE, kind = 'openrouter' }) {
  const t0 = Date.now();
  if (!apiKey && kind !== 'openai') throw new Error('API 키가 없어요. 연결 설정에 키를 넣거나 서버 .env에 OPENROUTER_API_KEY를 넣어 주세요.');
  const { res, text: early } = await post(base, apiKey, shapeBody(body, kind, true), signal, kind);
  if (!res.ok || !res.body || early != null) {
    let detail = early || '';
    if (early == null) { try { detail = await res.text(); } catch { /* 무시 */ } }
    throw new Error(`${label(kind)} 오류 ${res.status}: ${detail.slice(0, 400)}`);
  }

  const decoder = new TextDecoder();
  let buf = '';
  let text = '';
  let usage = null;
  let model = null;
  let provider = null;
  let tier = null;
  let thinking = '';

  for await (const chunk of res.body) {
    buf += decoder.decode(chunk, { stream: true });
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith('data:')) continue; // ": OPENROUTER PROCESSING" 같은 주석 줄은 건너뜀
      const data = line.slice(5).trim();
      if (data === '[DONE]') continue;
      let json;
      try { json = JSON.parse(data); } catch { continue; }
      if (json.error) throw new Error(`${label(kind)} 오류: ${json.error.message || JSON.stringify(json.error)}`);
      if (json.model) model = json.model;
      if (json.provider) provider = json.provider;
      if (json.service_tier) tier = json.service_tier;
      // 생각 과정 (추론 모델): 오픈라우터는 delta.reasoning, 다른 곳은 reasoning_content
      const th = json.choices?.[0]?.delta?.reasoning ?? json.choices?.[0]?.delta?.reasoning_content;
      if (th) { thinking += th; onThink?.(th); }
      const delta = json.choices?.[0]?.delta?.content;
      if (delta) {
        text += delta;
        onDelta?.(delta);
      }
      if (json.usage) usage = json.usage;
    }
  }
  const u = usage ? { ...usage, model, provider, service_tier: usage.service_tier || tier } : null;
  return { text, thinking, usage: u, receipt: receiptOf(receipt, body.model, u, t0) };
}

// 스트리밍 없이 한 번에 받는 호출 (기억 요약용)
export async function complete({ apiKey, body, signal, receipt, base = BASE, kind = 'openrouter' }) {
  const t0 = Date.now();
  if (!apiKey && kind !== 'openai') throw new Error('API 키가 없어요. 연결 설정에 키를 넣거나 서버 .env에 OPENROUTER_API_KEY를 넣어 주세요.');
  const { res, text: early } = await post(base, apiKey, shapeBody(body, kind, false), signal, kind);
  const data = early != null ? (() => { try { return JSON.parse(early); } catch { return { error: { message: early.slice(0, 300) } }; } })() : await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(`${label(kind)} 오류 ${res.status}: ${data.error?.message || JSON.stringify(data).slice(0, 300)}`);
  const u = data.usage ? { ...data.usage, model: data.model || body.model, provider: data.provider || null, service_tier: data.service_tier || null } : null;
  const ch = data.choices?.[0] || {};
  return { text: String(ch.message?.content || '').trim(), finish: ch.finish_reason || ch.native_finish_reason || '', thought: !!ch.message?.reasoning, usage: u, receipt: receiptOf(receipt, body.model, u, t0) };
}

export function cacheRatio(usage) {
  const p = usage?.prompt_tokens || 0;
  const c = usage?.prompt_tokens_details?.cached_tokens || 0;
  return p > 0 ? c / p : 0;
}
