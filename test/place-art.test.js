import test from 'node:test';
import assert from 'node:assert/strict';
process.env.DATA_DIR ||= '/tmp/enki-unit';
const { countTags, stripCounts } = await import('../server/scene.js');
test('방 그림: 인원수 태그는 직접 센다', () => {
  assert.equal(countTags([{ sex: 'boy' }, { sex: 'girl' }]), '1girl, 1boy');
  assert.equal(countTags([{ sex: 'boy' }, { sex: 'boy' }]), '2boys');
  assert.equal(countTags([]), 'no humans');
  assert.equal(stripCounts('3boys, solo, indoors, 1girl, sofa'), 'indoors, sofa');
});
