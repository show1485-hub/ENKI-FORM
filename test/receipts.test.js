import test from 'node:test';
import assert from 'node:assert/strict';
import { recordReceipt } from '../server/receipts.js';

test('영수증: 캐시 진단', () => {
  const chatId = 'r-' + Date.now();
  const a = recordReceipt({ meta: { chatId, kind: 'chat', prefixHash: 'h1', dropped: 0 }, model: 'm/a', usage: { prompt_tokens: 3000, completion_tokens: 10, cost: 0.001 } });
  assert.ok(a.notes.some((t) => t.includes('첫 요청')));
  assert.ok(a.notes.some((t) => t.includes('짧아요')));
  const b = recordReceipt({ meta: { chatId, kind: 'chat', prefixHash: 'h2', dropped: 20 }, model: 'm/b', usage: { prompt_tokens: 8000, completion_tokens: 10, prompt_tokens_details: { cached_tokens: 0 } } });
  assert.ok(b.notes.some((t) => t.includes('모델이 바뀌었어요')));
  assert.ok(b.notes.some((t) => t.includes('앞부분이 달라졌어요')));
  assert.ok(b.notes.some((t) => t.includes('잘라냈어요')));
  const c = recordReceipt({ meta: { chatId, kind: 'chat', prefixHash: 'h2', dropped: 20 }, model: 'm/b', usage: { prompt_tokens: 8000, completion_tokens: 10, prompt_tokens_details: { cached_tokens: 7600 } } });
  assert.equal(c.notes.length, 0);
  assert.equal(Math.round(c.cache_ratio * 100), 95);
});
