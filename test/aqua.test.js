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
test('모습(품종)과 꾸미기', () => {
  const chat = mkChat();
  const t = createTank(chat, {});
  const guppies = t.fish.filter((f) => f.species === 'guppy');
  const female = ['banana-0', 'banana-1', 'topaz-0'];
  for (const g of guppies) assert.equal(female.includes(g.look), g.sex === 'f', '구피 암수는 모습이 달라요');
  assert.ok(t.decor.length > 3, '처음부터 수초가 있어요');
  const r = act(chat, 'decor', { items: [{ k: 'decor-2', x: 140 }, { k: '없는것', x: 5 }, { k: 'back-1', x: 30, flip: 1 }] });
  assert.equal(r.tank.decor.length, 2);
  assert.equal(r.tank.decor[0].x, 100);
  assert.equal(r.tank.decor[1].flip, true);
  const a = act(chat, 'add', { species: 'shrimp', count: 3 });
  assert.ok(a.tank.fish.filter((f) => f.species === 'shrimp').every((f) => f.look?.startsWith('shrimp-') && f.sex === '?'));
  // 예전 어항(모습·꾸밈 없음)도 채워진다
  const old = getTank(chat); delete old.decor; old.fish.forEach((f) => delete f.look);
  db.prepare('UPDATE aquarium SET data = ? WHERE chat_id = ?').run(JSON.stringify(old), chat);
  const up = act(chat, 'clean').tank;
  assert.ok(up.decor.length && up.fish.every((f) => f.look));
});
test('금붕어: 품종 그림이 있고, 암수가 건강하면 알을 낳아 새끼가 깬다', () => {
  const chat = mkChat();
  createTank(chat, { starter: false, liters: 180 });
  act(chat, 'temp', { temp: 20 });
  act(chat, 'add', { species: 'goldfish', sex: 'm', count: 1 });
  const t0 = act(chat, 'add', { species: 'goldfish', sex: 'f', count: 1 }).tank;
  assert.ok(t0.fish.every((f) => f.look.startsWith('gold-')));
  t0.lastTick = now() - 5 * 24 * 3600 * 1000;
  const orig = Math.random; Math.random = () => 0.001;
  try { tick(t0); } finally { Math.random = orig; }
  assert.ok(t0.fish.length > 2);
  assert.ok(t0.log.some((l) => l.text.includes('🥚')));
});
