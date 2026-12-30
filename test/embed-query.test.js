import test from 'node:test';
import assert from 'node:assert/strict';
const { queryText } = await import('../server/embed.js');
test('Qwen 임베딩만 검색 문장에 지시문을 붙인다', () => {
  assert.match(queryText('qwen/qwen3-embedding-8b', '눈보라'), /^Instruct: .+\nQuery:눈보라$/s);
  assert.equal(queryText('openai/text-embedding-3-small', '눈보라'), '눈보라');
});
