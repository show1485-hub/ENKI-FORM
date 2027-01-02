import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { bpStatus, bpInstall, bpRemove, bpGet, bpSet, bpDel, bpAll } from '../server/ext.js';

// 테스트용 zip 한 개 만들기 (deflate)
function zip(name, data) {
  const n = Buffer.from(name), c = zlib.deflateRawSync(data);
  const loc = Buffer.alloc(30); loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(8, 8); loc.writeUInt32LE(c.length, 18); loc.writeUInt32LE(data.length, 22); loc.writeUInt16LE(n.length, 26);
  const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(c.length, 20); cen.writeUInt32LE(data.length, 24); cen.writeUInt16LE(n.length, 28); cen.writeUInt32LE(0, 42);
  const body = Buffer.concat([loc, n, c]);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + n.length, 12); end.writeUInt32LE(body.length, 16);
  return Buffer.concat([body, cen, n, end]);
}

test('베어포켓 파일 올리기: js 그대로, zip 안에서 꺼내기, 다른 파일은 거절', () => {
  bpRemove();
  assert.equal(bpStatus().installed, false);
  assert.throws(() => bpInstall(Buffer.from('console.log(1)')), /베어포켓 파일/);
  const js = Buffer.from('var BearPocket=(()=>{return {create(){}}})();');
  assert.equal(bpInstall(js, 'bearpocket.js').installed, true);
  assert.equal(bpInstall(zip('베어포켓/bearpocket.js', js), '베어포켓.zip').size, js.length);
  assert.throws(() => bpInstall(zip('베어포켓/readme.txt', Buffer.from('hi')), 'x.zip'), /bearpocket.js가 없어요/);
  bpRemove(); assert.equal(bpStatus().installed, false);
});

test('베어포켓 저장소: get/set/del/all(접두어, 키 순서)', () => {
  bpSet('keep:b', { t: 2 }); bpSet('keep:a', { t: 1 }); bpSet('klog:a:0', [1, 2]); bpSet('settings', { x: 1 });
  assert.deepEqual(bpGet('keep:a'), { t: 1 });
  assert.equal(bpGet('없음'), undefined);
  assert.deepEqual(bpAll('keep:').map((x) => x[0]), ['keep:a', 'keep:b']);
  bpDel('keep:a'); assert.equal(bpGet('keep:a'), undefined);
  assert.equal(bpAll('').length, 3);
});
