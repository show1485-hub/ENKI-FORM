import test from 'node:test';
import assert from 'node:assert/strict';
import { db, now, newId } from '../server/db.js';
import { QUESTIONS, todayQna, changeQuestion, saveUserAnswer, addComment, getQna, listQna, qnaTail } from '../server/qna.js';

function mk() {
  const cid = newId(), chat = newId();
  db.prepare('INSERT INTO characters(id, name, card, created_at, updated_at) VALUES(?,?,?,?,?)').run(cid, '시우', '{}', now(), now());
  db.prepare('INSERT INTO chats(id, character_id, title, created_at, updated_at) VALUES(?,?,?,?,?)').run(chat, cid, '제 1 장', now(), now());
  return chat;
}

test('멍냥 Q&A: 하루 한 질문, 겹치지 않고, 같은 날엔 같은 질문', () => {
  const chat = mk();
  const a = todayQna(chat, '2027-01-02');
  assert.equal(todayQna(chat, '2027-01-02').id, a.id);
  assert.equal(a.qno, 1);
  const seen = new Set([a.question]);
  for (let d = 3; d <= 30; d++) { const q = todayQna(chat, `2027-01-${String(d).padStart(2, '0')}`); assert.ok(!seen.has(q.question), '질문이 겹쳤어요'); seen.add(q.question); }
  assert.ok(QUESTIONS.length >= 80);
});

test('멍냥 Q&A: 캐릭터 답은 내가 답해야 열리고, 답한 뒤엔 질문을 못 바꾼다', () => {
  const chat = mk();
  const q = todayQna(chat, '2027-01-02');
  const c = changeQuestion(q.id, { custom: '가장 좋아하는 색이 뭐예요?' });
  assert.equal(c.question, '가장 좋아하는 색이 뭐예요?'); assert.equal(c.custom, true);
  db.prepare('UPDATE qna SET char_answer = ?, char_at = ? WHERE id = ?').run('검은색?', now(), q.id);
  assert.equal(getQna(q.id).char_answer, '', '아직 내가 안 답했으니 안 보여요');
  assert.equal(getQna(q.id).char_ready, true);
  assert.equal(changeQuestion(q.id, { custom: '가장 좋아하는 색이 뭐예요?' }).char_ready, false, '바꾸면 미리 쓴 답은 버려요');
  db.prepare('UPDATE qna SET char_answer = ?, char_at = ? WHERE id = ?').run('검은색?', now(), q.id);
  const o = saveUserAnswer(q.id, '보라색. 검은색은 좀 칙칙한데.');
  assert.equal(o.open, true); assert.equal(o.char_answer, '검은색?');
  addComment(q.id, 'assistant', '너무한걸. 하지만 뭐, 아무래도 좋아.');
  assert.equal(getQna(q.id).comments.length, 1);
  assert.throws(() => changeQuestion(q.id), /이미 답한/);
  assert.equal(listQna(chat)[0].comment_count, 1);
  const t = qnaTail(chat, '시우', '희');
  assert.match(t, /Q\. 가장 좋아하는 색이 뭐예요\? \/ 시우: 검은색\? \/ 희: 보라색/);
  db.prepare('UPDATE chats SET qna_story = 0 WHERE id = ?').run(chat);
  assert.equal(qnaTail(chat, '시우', '희'), '');
});
