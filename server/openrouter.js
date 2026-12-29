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

export async function streamChat({ apiKey, body, onDelta, signal, receipt }) {
  const t0 = Date.now();
  if (!apiKey) throw new Error('OPENROUTER_API_KEY가 설정되지 않았어요. 서버의 .env 파일에 넣어 주세요.');
  const res = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.PUBLIC_URL || 'https://github.com/show1485-hub/ENKI-FORM',
      'X-Title': 'SUMSUM HOUSE'
    },
    body: JSON.stringify({ ...body, stream: true, usage: { include: true } }),
    signal
  });
  if (!res.ok || !res.body) {
    let detail = '';
    try { detail = await res.text(); } catch { /* 무시 */ }
    throw new Error(`오픈라우터 오류 ${res.status}: ${detail.slice(0, 400)}`);
  }

  const decoder = new TextDecoder();
  let buf = '';
  let text = '';
  let usage = null;
  let model = null;
  let provider = null;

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
      if (json.error) throw new Error(`오픈라우터 오류: ${json.error.message || JSON.stringify(json.error)}`);
      if (json.model) model = json.model;
      if (json.provider) provider = json.provider;
      const delta = json.choices?.[0]?.delta?.content;
      if (delta) {
        text += delta;
        onDelta?.(delta);
      }
      if (json.usage) usage = json.usage;
    }
  }
  const u = usage ? { ...usage, model, provider } : null;
  return { text, usage: u, receipt: receiptOf(receipt, body.model, u, t0) };
}

// 스트리밍 없이 한 번에 받는 호출 (기억 요약용)
export async function complete({ apiKey, body, signal, receipt }) {
  const t0 = Date.now();
  if (!apiKey) throw new Error('OPENROUTER_API_KEY가 설정되지 않았어요.');
  const res = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.PUBLIC_URL || 'https://github.com/show1485-hub/ENKI-FORM',
      'X-Title': 'SUMSUM HOUSE'
    },
    body: JSON.stringify({ ...body, stream: false, usage: { include: true } }),
    signal
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(`오픈라우터 오류 ${res.status}: ${data.error?.message || JSON.stringify(data).slice(0, 300)}`);
  const u = data.usage ? { ...data.usage, model: data.model || body.model, provider: data.provider || null } : null;
  return { text: String(data.choices?.[0]?.message?.content || '').trim(), usage: u, receipt: receiptOf(receipt, body.model, u, t0) };
}

export function cacheRatio(usage) {
  const p = usage?.prompt_tokens || 0;
  const c = usage?.prompt_tokens_details?.cached_tokens || 0;
  return p > 0 ? c / p : 0;
}
