import { test } from 'node:test';
import assert from 'node:assert/strict';
import { db, now, newId } from '../server/db.js';
import { createKeep, getKeep, listKeeps, parseKeepLog, updateKeep, editKeepMsg, searchKeep, drawNote, keepChat, keepMessage, exportKeeps, importKeeps, deleteKeep } from '../server/keep.js';

test('로그 파일 읽기: [n] USER/AI 형식과 JSON', () => {
  const a = parseKeepLog('[1] USER:\n안녕\n\n[2] AI:\n*고개를 든다*\n"왔어?"\n\n둘째 문단');
  assert.equal(a.length, 2); assert.equal(a[0].role, 'user'); assert.ok(a[1].content.includes('둘째 문단'));
  const b = parseKeepLog(JSON.stringify({ messages: [{ id: 1, role: 'user', content: '하이' }, { id: 2, role: 'ai', content: '응' }] }));
  assert.deepEqual(b.map((x) => x.role), ['user', 'assistant']);
  assert.equal(parseKeepLog('그냥 글이에요'), null);
});

test('간직하기·쪽지 구간·책갈피·검색·편집', () => {
  const t = createKeep({ text: '<think>비밀</think>첫 문단이에요.\n\n둘째 문단, 제르델이 웃었다.\n\n셋째.', char_name: '제르델' });
  assert.equal(t.kind, 'text'); assert.ok(!getKeep(t.id).text.includes('비밀'));
  updateKeep(t.id, { picks: [1], marks: [{ at: 2, label: '끝' }], pinned: true });
  for (let i = 0; i < 20; i++) { const n = drawNote({ char: '제르델' }); assert.ok(n.text.includes('제르델이 웃었다')); }
  assert.equal(searchKeep(t.id, '웃었')[0].at, 1);
  const l = createKeep({ messages: [{ role: 'user', content: 'A' }, { role: 'assistant', content: 'B\n\nC' }], title: '완결 로그' });
  assert.equal(l.kind, 'log'); assert.equal(l.msg_count, 2);
  editKeepMsg(l.id, 1, '바뀐 답');
  assert.equal(getKeep(l.id).messages[1].content, '바뀐 답');
  const list = listKeeps({ q: '바뀐' }); assert.equal(list.items.length, 1);
  assert.equal(listKeeps().items[0].id, t.id, '고정한 글이 맨 위');
  const ex = exportKeeps(); const n0 = listKeeps().total;
  assert.equal(importKeeps(ex), ex.items.length); assert.equal(listKeeps().total, n0 * 2);
  assert.ok(deleteKeep(l.id));
});

test('대화방 통째로·메시지 하나 간직하기, 대화방을 지워도 남는다', () => {
  const cid = newId(), chat = newId(), m1 = newId(), m2 = newId(); const t = now();
  db.prepare("INSERT INTO characters (id, name, card, created_at, updated_at) VALUES (?, '시우', '{}', ?, ?)").run(cid, t, t);
  db.prepare("INSERT INTO chats (id, character_id, title, created_at, updated_at) VALUES (?, ?, '밤 산책', ?, ?)").run(chat, cid, t, t);
  db.prepare("INSERT INTO messages (id, chat_id, seq, role, swipes, swipe_idx, created_at) VALUES (?, ?, 0, 'assistant', ?, 0, ?)").run(m1, chat, JSON.stringify(['{{char}}가 웃는다.']), t);
  db.prepare("INSERT INTO messages (id, chat_id, seq, role, swipes, swipe_idx, created_at) VALUES (?, ?, 1, 'user', ?, 0, ?)").run(m2, chat, JSON.stringify(['같이 걷자']), t);
  const k = keepChat(chat); assert.equal(k.msg_count, 2); assert.equal(k.char_name, '시우');
  assert.equal(getKeep(k.id).messages[0].content, '시우가 웃는다.');
  const one = keepMessage(m1); assert.equal(one.char_name, '시우');
  db.prepare('DELETE FROM chats WHERE id = ?').run(chat);
  assert.ok(getKeep(k.id) && getKeep(one.id));
});
