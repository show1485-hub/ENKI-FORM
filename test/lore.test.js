import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyHits, entryMatches, cleanEntry, fromExternal } from '../server/lore.js';

const e = (over) => ({ ...cleanEntry({ keys: ['드래곤'], content: 'x', ...over }), created_at: 0 });

test('키워드 포함·대소문자·통단어·정규식', () => {
  assert.ok(keyHits('드래곤', '저 드래곤은?'));
  assert.ok(keyHits('Dragon', 'a DRAGON appears'));
  assert.ok(!keyHits('Dragon', 'a DRAGON appears', { caseSensitive: true }));
  assert.ok(!keyHits('cat', 'category', { wholeWord: true }));
  assert.ok(keyHits('cat', 'a cat!', { wholeWord: true }));
  assert.ok(keyHits('/금화|보물/', '보물 상자'));
  assert.ok(!keyHits('/[잘못/', '아무거나'));
});

test('보조 키워드 조건', () => {
  assert.ok(entryMatches(e({ secondary: ['동굴'], logic: 'and_any' }), '드래곤의 동굴'));
  assert.ok(!entryMatches(e({ secondary: ['동굴'], logic: 'and_any' }), '드래곤만'));
  assert.ok(entryMatches(e({ secondary: ['동굴'], logic: 'not_any' }), '드래곤만'));
  assert.ok(!entryMatches(e({ secondary: ['동굴', '금화'], logic: 'and_all' }), '드래곤의 동굴'));
  assert.ok(entryMatches(e({ constant: true, keys: [] }), '아무 말'));
});

test('키워드 항목은 앞쪽에 둘 수 없다 (캐시 보호)', () => {
  assert.equal(cleanEntry({ position: 'front', constant: false }).position, 'tail');
  assert.equal(cleanEntry({ position: 'front', constant: true }).position, 'front');
});

test('실리태번 월드 인포 항목을 읽는다', () => {
  const x = fromExternal({ key: ['A'], keysecondary: ['B'], comment: '제목', content: 'C', constant: false, selectiveLogic: 3, order: 50, disable: true, position: 4 });
  assert.deepEqual([x.title, x.keys[0], x.secondary[0], x.logic, x.priority, x.enabled, x.position], ['제목', 'A', 'B', 'and_all', 50, false, 'tail']);
  const y = fromExternal({ keys: ['K'], content: 'C', enabled: true, insertion_order: 10, position: 'before_char', constant: true });
  assert.equal(y.position, 'front');
});
