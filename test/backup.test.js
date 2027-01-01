import test from 'node:test';
import assert from 'node:assert/strict';
import { db, now, newId } from '../server/db.js';
import { exportBundle, importBundle } from '../server/backup.js';
import '../server/lore.js';

test('캐릭터 묶음: 겹치면 새 id로 사본, 안의 연결은 유지', () => {
  const cid = newId(), chat = newId(), m1 = newId(), m2 = newId();
  db.prepare('INSERT INTO characters(id, name, card, created_at, updated_at) VALUES(?,?,?,?,?)').run(cid, '묶음이', '{"name":"묶음이"}', now(), now());
  db.prepare('INSERT INTO chats(id, character_id, title, created_at, updated_at, persona_id) VALUES(?,?,?,?,?,?)').run(chat, cid, '제 1 장', now(), now(), 'no-such-persona');
  db.prepare('INSERT INTO messages(id, chat_id, seq, role, swipes, swipe_idx, created_at) VALUES(?,?,?,?,?,?,?)').run(m1, chat, 0, 'assistant', '["안녕"]', 0, now());
  db.prepare('INSERT INTO messages(id, chat_id, seq, role, swipes, swipe_idx, created_at) VALUES(?,?,?,?,?,?,?)').run(m2, chat, 1, 'user', '["응"]', 0, now());
  const b = JSON.parse(JSON.stringify(exportBundle([cid])));
  assert.equal(b.tables.messages.length, 2);
  const r = importBundle(b);
  assert.equal(r.copied, true); assert.equal(r.chats, 1);
  const copies = db.prepare("SELECT id FROM characters WHERE name = '묶음이'").all();
  assert.equal(copies.length, 2);
  const nc = copies.find((c) => c.id !== cid).id;
  const nchat = db.prepare('SELECT * FROM chats WHERE character_id = ?').get(nc);
  assert.notEqual(nchat.id, chat); assert.equal(nchat.persona_id, null);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM messages WHERE chat_id = ?').get(nchat.id).n, 2);
});
test('다른 파일은 거절', () => assert.throws(() => importBundle({ app: 'sumsum-house', tables: {} }), /묶음 파일이 아니/));
