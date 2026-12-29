// 오픈라우터 스트리밍 호출. 글자가 올 때마다 onDelta(text)를 부르고,
// 끝나면 { text, usage } 를 돌려준다. usage.prompt_tokens_details.cached_tokens 가 캐시 적중량이다.

const BASE = (process.env.OPENROUTER_BASE || 'https://openrouter.ai/api/v1').replace(/\/$/, '');

export async function streamChat({ apiKey, body, onDelta, signal }) {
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
  return { text, usage: usage ? { ...usage, model, provider } : null };
}

// 스트리밍 없이 한 번에 받는 호출 (기억 요약용)
export async function complete({ apiKey, body, signal }) {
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
  return { text: String(data.choices?.[0]?.message?.content || '').trim(), usage: data.usage || null };
}

export function cacheRatio(usage) {
  const p = usage?.prompt_tokens || 0;
  const c = usage?.prompt_tokens_details?.cached_tokens || 0;
  return p > 0 ? c / p : 0;
}
