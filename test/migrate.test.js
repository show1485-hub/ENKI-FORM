import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChatLog, fixMacros, cleanDraft } from '../server/migrate.js';

test('이름: 대사 글을 나눈다', () => {
  const m = parseChatLog('서하: "닫았어요."\n희: 나야\n이어지는 줄\n서하: "들어와."', { userName: '희', charName: '서하' });
  assert.deepEqual(m.map((x) => x.role), ['assistant', 'user', 'assistant']);
  assert.equal(m[1].content, '나야\n이어지는 줄');
});
test('실리태번 jsonl: 고른 스와이프, 시스템 메시지 빼기', () => {
  const t = [{ user_name: '희' }, { name: '서하', is_user: false, mes: 'a', swipes: ['a', 'b'], swipe_id: 1 }, { name: '희', is_user: true, mes: 'c' }, { is_system: true, mes: 'x' }].map((o) => JSON.stringify(o)).join('\n');
  assert.deepEqual(parseChatLog(t), [{ role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }]);
});
test('숨숨집 txt 내보내기를 다시 읽는다', () => {
  const t = '제르델 — 제 1 장\n2026. 12. 28. 시작 · 숨숨집에서 내보냄\n\n【제르델】\n"또 왔냐."\n\n【나】\n사과 가져왔어.\n';
  assert.deepEqual(parseChatLog(t).map((x) => [x.role, x.content]), [['assistant', '"또 왔냐."'], ['user', '사과 가져왔어.']]);
});
test('표시 없는 글은 null', () => assert.equal(parseChatLog('그냥 글\n\n또 글'), null));
test('자리 표시를 매크로로', () => assert.equal(fixMacros('{user}와 <char>, {{유저}}'), '{{user}}와 {{char}}, {{user}}'));
test('초안 정리: 빈 로어북 항목 버리기', () => {
  const d = cleanDraft({ name: ' 서하 ', tags: ['#비'], lore: [{ title: 'a', content: '' }, { title: 'b', keys: ['x'], content: 'y' }] });
  assert.equal(d.card.name, '서하'); assert.deepEqual(d.card.tags, ['비']); assert.equal(d.lore.length, 1);
});
