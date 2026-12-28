import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPet, doCare, addDiary, applyEvent, petSummary, EVENTS } from '../server/pet.js';

const fresh = () => ({ pet: null, care: { hunger: 70, hydration: 75, energy: 80, mood: 80, hygiene: 85, health: 100 }, bond: { character: 0, user: 0 }, diary: [] });
const names = { char: '제르델', user: '나' };

test('펫을 맞이하고 돌보면 수치와 일지가 바뀐다', () => {
  const s = fresh();
  createPet(s, { name: '보리', species: 'cream_korat', speciesLabel: '크림 코숏' });
  assert.equal(s.diary[0].type, '첫 만남');
  doCare(s, 'feed', 'character', names);
  assert.equal(s.care.hunger, 95);
  assert.equal(s.bond.character, 2);
  assert.match(s.diary.at(-1).text, /제르델이 보리에게 밥을/);
  doCare(s, 'feed', 'user', names);
  assert.equal(s.care.hunger, 100, '100을 넘지 않는다');
});

test('이미 있으면 또 맞이할 수 없고, 빈 일지는 거절한다', () => {
  const s = fresh();
  createPet(s, { name: '보리', species: 'hamster' });
  assert.throws(() => createPet(s, { name: '콩', species: 'hamster' }), /이미/);
  assert.throws(() => addDiary(s, '  '), /내용/);
});

test('생활 이벤트는 펫 이름을 넣고 이벤트로 기록된다', () => {
  const s = fresh();
  createPet(s, { name: '보리', species: 'hamster' });
  applyEvent(s, EVENTS[0]);
  assert.equal(s.diary.at(-1).type, '이벤트');
  assert.ok(s.diary.at(-1).text.startsWith('보리가 '));
});

test('프롬프트 요약에 캐릭터와 나의 이름이 들어간다', () => {
  const s = fresh();
  createPet(s, { name: '보리', species: 'hamster', speciesLabel: '햄스터' });
  const t = petSummary(s, names);
  assert.match(t, /공동 반려동물: 보리 \(햄스터\)/);
  assert.match(t, /제르델 0\/100, 나 0\/100/);
});

test('받침에 맞춰 조사를 고른다', async () => {
  const { josa } = await import('../server/pet.js');
  assert.equal(josa('보리', '이', '가'), '보리가');
  assert.equal(josa('콩떡', '이', '가'), '콩떡이');
  assert.equal(josa('제르델', '과', '와'), '제르델과');
  assert.equal(josa('Mochi', '은', '는'), 'Mochi은(는)');
});
