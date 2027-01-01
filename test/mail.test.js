import test from 'node:test';
import assert from 'node:assert/strict';
import { db, now, newId } from '../server/db.js';
import { saveMail, mailTail, shouldDeliver } from '../server/mail.js';

test('우편함: 저장과 이야기 꼬리', () => {
  const cid = newId(), chat = newId();
  db.prepare('INSERT INTO characters(id, name, card, created_at, updated_at) VALUES(?,?,?,?,?)').run(cid, '시우', '{}', now(), now());
  db.prepare('INSERT INTO chats(id, character_id, title, created_at, updated_at) VALUES(?,?,?,?,?)').run(chat, cid, '제 1 장', now(), now());
  saveMail(chat, { dir: 'in', kind: 'letter', title: '별일 없냐', body: '본문', gist: '안부를 물음', story_date: '1996/06/15 (토) 오전 09:15', paper: 'night' });
  saveMail(chat, { dir: 'out', kind: 'parcel', title: '목도리', item: '빨간 목도리', body: '둘러.', paper: 'nope' });
  const t = mailTail(chat, '시우', '희');
  assert.match(t, /시우 → 희: 「별일 없냐」 안부를 물음 \(아직 안 읽음\)/);
  assert.match(t, /희 → 시우: 선물 「빨간 목도리」/);
  assert.match(t, /이야기 속 1996\/06\/15/);
  assert.equal(shouldDeliver(chat), false); // 방금 받았으니 아직
});
