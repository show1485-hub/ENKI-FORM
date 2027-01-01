import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanWorld, initialState, cleanState, worldTail } from '../server/world.js';

const W = cleanWorld({ on: true, title: '찻집', cast: [{ name: '홍련', affinity: 5 }, { name: '' }], places: [{ name: '찻집' }], stats: [{ label: '체력', start: 100, min: 0, max: 100 }], money: { label: '원', unit: '원', start: 500 }, items: ['열쇠'], time: { start: '1925/04/01 (수) 오전 09:00' }, stages: [{ title: '시작', goal: '적응', clear: '손님 셋' }, { title: '편지' }] });

test('세계 정의 정리: 이름 없는 인물은 버린다', () => assert.equal(W.cast.length, 1));
test('시작 상태', () => {
  const s = initialState(W);
  assert.equal(s.location, '찻집'); assert.equal(s.stats.체력, 100); assert.equal(s.money, 500);
  assert.equal(s.affinity.홍련.value, 5); assert.equal(s.stage.index, 0);
});
test('상태 정리: 수치는 범위 안으로, 단계는 목록 안으로', () => {
  const s = cleanState({ stats: { 체력: 180, 모르는수치: 3 }, stage: { index: 9 }, affinity: { 홍련: 500 } }, W);
  assert.equal(s.stats.체력, 100); assert.equal('모르는수치' in s.stats, false);
  assert.equal(s.stage.index, 1); assert.equal(s.affinity.홍련.value, 100);
});
test('꼬리에 지금 상태와 단계 목표가 들어간다', () => {
  const t = worldTail(W, initialState(W), '희');
  assert.match(t, /진행자/); assert.match(t, /장소 찻집/); assert.match(t, /체력 100/); assert.match(t, /「시작」 목표: 적응/);
});
test('꺼진 세계는 꼬리 없음', () => assert.equal(worldTail({ ...W, on: false }, null, '희'), ''));
