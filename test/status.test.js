import test from 'node:test';
import assert from 'node:assert/strict';
process.env.DATA_DIR ||= '/tmp/enki-unit';
const { cleanStatus, statusTail } = await import('../server/status.js');
test('상태창 정리와 프롬프트 한 줄', () => {
  const st = cleanStatus({ time: '2026/12/14 (월) 오후 09:30', chars: [{ name: '제르델', location: '소파', thought: '귀가 왜 이래', met: 'D+1', extra: [{ label: '사귄 지', value: 'D+3' }, { label: '', value: 'x' }] }], user: { name: '현재', pose: '서 있음' }, rumors: ['a', 'b', 'c'] });
  assert.equal(st.rumors.length, 2); assert.equal(st.chars[0].extra.length, 1);
  const t = statusTail(st, '현재');
  assert.match(t, /시간: 2026\/12\/14 \(월\) 오후 09:30/);
  assert.match(t, /제르델 ↔ 현재: 만난 지 D\+1, 사귄 지 D\+3/);
  assert.match(t, /현재: 자세 서 있음/);
});
