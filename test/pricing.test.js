import test from 'node:test';
import assert from 'node:assert/strict';
import { rateFor, priceReceipt } from '../server/pricing.js';

const list = [
  { id: 'google/gemini-2.5-flash', prompt: 0.3e-6, completion: 2.5e-6, cache_read: 0.075e-6, reasoning: null },
  { id: 'anthropic/claude-opus-4.6', prompt: 15e-6, completion: 75e-6, cache_read: 1.5e-6, reasoning: null }
];
const cat = { list, map: new Map(list.map((m) => [m.id, m])) };

test('모델 이름 맞추기', () => {
  assert.equal(rateFor('google/gemini-2.5-flash:flex', cat).id, 'google/gemini-2.5-flash');
  assert.equal(rateFor('anthropic/claude-opus-4-6', cat).id, 'anthropic/claude-opus-4.6');
  assert.equal(rateFor('nobody/none', cat), null);
});

test('단가 계산과 flex 할인', () => {
  const r = { model: 'google/gemini-2.5-flash', prompt_tokens: 10000, cached_tokens: 8000, completion_tokens: 1000, reasoning_tokens: 200, cost: null };
  const p = priceReceipt(r, { flex_pct: 50, flex_models: {} }, cat);
  const expect = 2000 * 0.3e-6 + 8000 * 0.075e-6 + 800 * 2.5e-6 + 200 * 2.5e-6;
  assert.ok(Math.abs(p.standard - expect) < 1e-12);
  assert.equal(p.flexed, false);
  const f = priceReceipt(r, { flex_pct: 50, flex_models: { 'google/gemini-2.5-flash': true } }, cat);
  assert.equal(f.flexed, true); assert.equal(f.discount_pct, 50);
  assert.ok(Math.abs(f.final - expect / 2) < 1e-12);
  const auto = priceReceipt({ ...r, model: 'google/gemini-2.5-flash:flex' }, { flex_pct: 40 }, cat);
  assert.equal(auto.flex_auto, true); assert.equal(auto.discount_pct, 40);
});

test('단가표에 없으면 청구액 그대로, 청구액이 확실히 싸면 할인 줄', () => {
  const none = priceReceipt({ model: 'x/y', prompt_tokens: 1, cached_tokens: 0, completion_tokens: 1, cost: 0.002 }, {}, cat);
  assert.equal(none.priced, false); assert.equal(none.final, 0.002);
  const r = { model: 'google/gemini-2.5-flash', prompt_tokens: 100000, cached_tokens: 0, completion_tokens: 0, cost: 0.015 };
  const promo = priceReceipt(r, {}, cat);
  assert.equal(promo.promo, true); assert.equal(promo.discount_pct, 50); assert.equal(promo.final, 0.015);
});
