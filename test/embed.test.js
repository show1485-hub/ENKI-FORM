import test from 'node:test';
import assert from 'node:assert/strict';
import { cosine } from '../server/embed.js';

test('코사인 유사도', () => {
  assert.equal(Math.round(cosine(new Float32Array([1, 0]), new Float32Array([1, 0])) * 100), 100);
  assert.equal(cosine(new Float32Array([1, 0]), new Float32Array([0, 1])), 0);
  assert.equal(cosine(new Float32Array([0, 0]), new Float32Array([1, 1])), 0);
});
