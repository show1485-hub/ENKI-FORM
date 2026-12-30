import test from 'node:test';
import assert from 'node:assert/strict';
process.env.DATA_DIR ||= '/tmp/enki-unit';
const { pickJson } = await import('../server/places.js');
test('도안 JSON: 코드 울타리·생각·잘린 끝도 읽는다', () => {
  assert.deepEqual(pickJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(pickJson('<think>음 {x}</think>여기요 {"a":[1,2,],}'), { a: [1, 2] });
  const cut = pickJson('{"name":"집","rooms":[{"id":"r1","w":3},{"id":"r2","na');
  assert.equal(cut.name, "집"); assert.equal(cut.rooms[0].id, "r1");
  assert.equal(pickJson('도안을 그릴 수 없어요'), null);
});
