// 영수증 계산: 오픈라우터 실시간 단가 + flex 할인 + 실시간 환율.
// 단가는 오픈라우터 /models 의 pricing(1토큰당 달러)을 6시간마다, 환율은 1시간마다 새로 받는다.

const OR_BASE = () => (process.env.OPENROUTER_BASE || 'https://openrouter.ai/api/v1').replace(/\/$/, '');
let CATALOG = { at: 0, list: [], map: new Map() };
let FX = { at: 0, rate: 0, source: '', date: '' };

export async function catalog(force = false) {
  if (!force && Date.now() - CATALOG.at < 6 * 3600 * 1000 && CATALOG.list.length) return CATALOG;
  try {
    const r = await fetch(`${OR_BASE()}/models`, { signal: AbortSignal.timeout(10000) });
    const j = await r.json();
    const list = (j.data || []).map((m) => ({
      id: m.id, name: m.name, context: m.context_length,
      prompt: Number(m.pricing?.prompt) || 0, completion: Number(m.pricing?.completion) || 0,
      cache_read: m.pricing?.input_cache_read != null ? Number(m.pricing.input_cache_read) : null,
      cache_write: m.pricing?.input_cache_write != null ? Number(m.pricing.input_cache_write) : null,
      reasoning: m.pricing?.internal_reasoning != null ? Number(m.pricing.internal_reasoning) : null
    }));
    if (list.length) CATALOG = { at: Date.now(), list, map: new Map(list.map((m) => [m.id, m])) };
  } catch { /* 예전 목록 그대로 */ }
  return CATALOG;
}

// 모델 이름으로 단가 찾기: 그대로 → :flex 같은 꼬리 떼고 → 날짜 꼬리 떼고 → 가장 길게 겹치는 것
const tailRe = /(?::|-)(flex|free|beta|extended|thinking|nitro|floor|online|batch|priority)$/i;
export function rateFor(model, cat = CATALOG) {
  if (!model || !cat.list.length) return null;
  const m = String(model);
  if (cat.map.has(m)) return cat.map.get(m);
  const base = m.replace(tailRe, '');
  if (cat.map.has(base)) return cat.map.get(base);
  const noDate = base.replace(/-\d{2,4}(-\d{2}){1,2}$/, '').replace(/-\d{4,8}$/, '');
  if (cat.map.has(noDate)) return cat.map.get(noDate);
  const norm = (x) => x.toLowerCase().replace(/[._]/g, '-');
  const n = norm(noDate);
  let best = null;
  for (const c of cat.list) { const cn = norm(c.id); if ((n.startsWith(cn) || cn.startsWith(n)) && (!best || c.id.length > best.id.length)) best = c; }
  return best;
}

// 실시간 환율 (USD→KRW): frankfurter → open.er-api 순서, 안 되면 설정의 값
export async function fx(settings) {
  const manual = Number(settings?.krw_rate) || 1400;
  if (settings?.fx_auto === false) return { rate: manual, source: '직접 입력', date: '', auto: false };
  if (Date.now() - FX.at < 3600 * 1000 && FX.rate) return { ...FX, auto: true };
  const tries = [
    async () => { const j = await (await fetch('https://api.frankfurter.dev/v1/latest?from=USD&to=KRW', { signal: AbortSignal.timeout(8000) })).json(); return { rate: j.rates?.KRW, source: 'frankfurter (유럽중앙은행)', date: j.date }; },
    async () => { const j = await (await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(8000) })).json(); return { rate: j.rates?.KRW, source: 'ExchangeRate-API', date: (j.time_last_update_utc || '').slice(5, 16) }; }
  ];
  for (const t of tries) {
    try { const r = await t(); if (Number(r.rate) > 100) { FX = { at: Date.now(), rate: Number(r.rate), source: r.source, date: r.date || '' }; return { ...FX, auto: true }; } } catch { /* 다음 */ }
  }
  return { rate: FX.rate || manual, source: FX.rate ? `${FX.source} (예전 값)` : '받아오지 못해 직접 입력 값', date: FX.date, auto: true };
}

export const isAutoFlex = (r) => /(?::|-)flex$/i.test(String(r.model || '')) || String(r.tier || '').toLowerCase() === 'flex';

// 영수증 한 장의 금액 계산
export function priceReceipt(r, settings, cat = CATALOG) {
  const rate = rateFor(r.model, cat);
  const flexPct = Math.max(0, Math.min(100, Number(settings?.flex_pct ?? 50)));
  const auto = isAutoFlex(r);
  const flexed = auto || !!(settings?.flex_models || {})[r.model];
  const reasoning = Number(r.reasoning_tokens) || 0;
  const fresh = Math.max(0, r.prompt_tokens - r.cached_tokens);
  const out = { rates: null, standard: null, final: r.cost, flexed, flex_auto: auto, flex_pct: flexPct, discount_pct: 0, discount_usd: 0, parts: null, priced: false };
  if (rate && (rate.prompt || rate.completion)) {
    const cacheRate = rate.cache_read ?? rate.prompt;
    const outText = Math.max(0, r.completion_tokens - reasoning);
    const reasonRate = rate.reasoning ?? rate.completion;
    const parts = { input: fresh * rate.prompt, cache: r.cached_tokens * cacheRate, output: outText * rate.completion, reasoning: reasoning * reasonRate };
    const standard = parts.input + parts.cache + parts.output + parts.reasoning;
    const final = flexed ? standard * (1 - flexPct / 100) : standard;
    Object.assign(out, { rates: { prompt: rate.prompt * 1e6, completion: rate.completion * 1e6, cache_read: cacheRate * 1e6, matched: rate.id }, standard, final, parts, priced: true });
    if (flexed && flexPct > 0) { out.discount_pct = flexPct; out.discount_usd = standard - final; }
    // 실제 청구액이 표준가보다 확실히 싸면(제조사 할인·프로모션) 그것도 할인으로 보여 준다
    // (캐시 단가를 모르는데 캐시가 있었으면 표준가가 부풀려지므로 할인으로 치지 않는다)
    else if (r.cost != null && standard > 0 && r.cost < standard * 0.97 && (rate.cache_read != null || !r.cached_tokens)) { out.discount_pct = Math.round((1 - r.cost / standard) * 100); out.discount_usd = standard - r.cost; out.final = r.cost; out.promo = true; }
  }
  return out;
}
