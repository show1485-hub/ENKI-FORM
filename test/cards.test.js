import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { parseCardFile } from '../server/cards.js';

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (const b of buf) { c = (crc ^ b) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function makePng(text) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2;
  const idat = zlib.deflateSync(Buffer.from([0, 255, 255, 255]));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr),
    chunk('tEXt', Buffer.concat([Buffer.from('chara\0', 'latin1'), Buffer.from(Buffer.from(JSON.stringify(text)).toString('base64'), 'latin1')])),
    chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

test('V2 PNG 카드를 읽는다 (한글 포함)', () => {
  const png = makePng({ spec: 'chara_card_v2', data: { name: '제르델', description: '드래곤', first_mes: '또 왔냐.', tags: ['드래곤'] } });
  const { card, avatar } = parseCardFile(png);
  assert.equal(card.name, '제르델');
  assert.equal(card.first_mes, '또 왔냐.');
  assert.deepEqual(card.tags, ['드래곤']);
  assert.ok(avatar);
});

test('V1 JSON 카드를 읽는다', () => {
  const { card } = parseCardFile(Buffer.from(JSON.stringify({ name: 'A', char_persona: 'p', char_greeting: 'hi' })));
  assert.equal(card.description, 'p');
  assert.equal(card.first_mes, 'hi');
});

test('카드가 아니면 알아듣기 쉬운 오류를 낸다', () => {
  assert.throws(() => parseCardFile(Buffer.from('hello')), /PNG 카드나 JSON 카드/);
});

test('내보낸 PNG 카드를 다시 읽으면 같은 내용이다', async () => {
  const { writeCardPng, toCardV2 } = await import('../server/cards.js');
  const png = makePng({ spec: 'chara_card_v2', data: { name: '옛 이름' } });
  const card = { name: '제르델', description: '드래곤', tagline: '츤데레 용', user_role: '길 잃은 여행자', tags: ['드래곤'], extensions: { jsx_runner_lv: { components: [] } } };
  const out = writeCardPng(png, toCardV2(card, { book: { entries: [{ keys: ['동굴'], content: 'C' }] } }));
  const back = parseCardFile(out);
  assert.equal(back.card.name, '제르델');
  assert.equal(back.card.tagline, '츤데레 용');
  assert.equal(back.card.user_role, '길 잃은 여행자');
  assert.equal(back.book.entries.length, 1);
});
