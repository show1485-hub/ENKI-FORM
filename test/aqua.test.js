import test from 'node:test';
import assert from 'node:assert/strict';
import { db, now, newId } from '../server/db.js';
import { createTank, getTank, tick, compat, act, aquaTail } from '../server/aqua.js';

const mkChat = () => { const cid = newId(), chat = newId(); db.prepare('INSERT INTO characters(id, name, card, created_at, updated_at) VALUES(?,?,?,?,?)').run(cid, '시우', '{}', now(), now()); db.prepare('INSERT INTO chats(id, character_id, title, created_at, updated_at) VALUES(?,?,?,?,?)').run(chat, cid, '제 1 장', now(), now()); return chat; };

test('어항: 시간이 흐르면 배고프고 물이 탁해지고, 구피는 새끼를 낳을 수 있다', () => {
  const chat = mkChat();
  const t = createTank(chat, { liters: 60 });
  assert.equal(t.fish.length, 5);
  t.lastTick = now() - 10 * 24 * 3600 * 1000; // 열흘 전
  const orig = Math.random; Math.random = () => 0.001; // 번식 확률을 확실하게
  try { tick(t); } finally { Math.random = orig; }
  assert.ok(t.fish.every((f) => f.hunger === 100));
  assert.ok(t.water < 95);
  assert.ok(t.fish.length > 5, '새끼가 태어나야 해요');
  assert.ok(t.fish.every((f) => f.health >= 5), '물고기는 죽지 않아요');
});
test('합사 경고와 돌보기', () => {
  const chat = mkChat();
  createTank(chat, {});
  const t = getTank(chat);
  assert.ok(compat(t, 'betta').some((w) => /구피/.test(w)));
  assert.ok(compat(t, 'goldfish').some((w) => /온도/.test(w)));
  const r = act(chat, 'feed');
  assert.match(r.msg, /먹이/);
  assert.match(aquaTail(chat), /구피 2, 코리도라스 3/);
});
