import test from 'node:test';
import assert from 'node:assert/strict';
import { paginate, parseSubs, fmtPos } from '../server/salon.js';

test('책 쪽 나누기: 문단을 지키며 나눈다', () => {
  const pages = paginate(['가'.repeat(700), '나'.repeat(700), '다'.repeat(300)].join('\n\n'), 1200);
  assert.equal(pages.length, 2); assert.ok(pages[0].startsWith('가')); assert.ok(pages[1].startsWith('나'));
});
test('자막 읽기 (.srt)', () => {
  const c = parseSubs('1\n00:00:01,500 --> 00:00:03,000\n<i>안녕</i>\n\n2\n00:01:02,000 --> 00:01:04,000\n잘 가\n두 줄');
  assert.deepEqual(c, [{ s: 1.5, e: 3, t: '안녕' }, { s: 62, e: 64, t: '잘 가 두 줄' }]);
});
test('위치 표기', () => assert.equal(fmtPos(3725), '01:02:05'));
