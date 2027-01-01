import test from 'node:test';
import assert from 'node:assert/strict';
import { cardStats, cardText } from '../server/review.js';

test('칸별 분량: 매번 들어가는 양엔 첫 메시지·메모·키워드 로어북을 빼고 센다', () => {
  const s = cardStats({ description: '가나다라마', first_mes: '첫 메시지입니다', creator_notes: 'memo', personality: 'abcdefgh' }, [{ constant: true, content: '늘' }, { constant: false, content: '가끔가끔' }]);
  assert.equal(s.rows.find((r) => r.key === 'description').tokens, 5);
  assert.equal(s.rows.find((r) => r.key === 'personality').tokens, 2);
  assert.equal(s.base, 5 + 2 + 1);
});
test('카드 글: 빈 칸은 빼고 로어북 키를 적는다', () => {
  const t = cardText({ name: '제르델', description: '드래곤', scenario: '' }, [{ title: '동굴', keys: ['동굴'], content: '어두움' }]);
  assert.match(t, /## 설명 \(description\)\n드래곤/); assert.doesNotMatch(t, /상황/); assert.match(t, /\[동굴\] 키: 동굴/);
});
