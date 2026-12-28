import { test } from 'node:test';
import assert from 'node:assert/strict';
import { turnsInPrefix } from '../server/memory.js';

test('잘린 메시지 안에 완전히 들어간 턴만 센다', () => {
  const h = [{ role: 'assistant' }, { role: 'user' }, { role: 'assistant' }, { role: 'user' }, { role: 'assistant' }];
  assert.equal(turnsInPrefix(h, 0), 0);
  assert.equal(turnsInPrefix(h, 2), 0); // 인사말 + 내 메시지까지만 잘림
  assert.equal(turnsInPrefix(h, 3), 1);
  assert.equal(turnsInPrefix(h, 5), 2);
});
