import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMessages, trimHistory } from '../server/prompt.js';

const settings = { user_name: '나', system_prompt: '너는 {{char}}다.', context_chars: 400, trim_chunk: 4 };
const card = { name: '제르델', description: '드래곤', post_history_instructions: '짧게 써.' };
const hist = (n) => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? 'user' : 'assistant', content: `메시지 ${i} `.repeat(3) }));

test('앞부분(시스템 블록)은 턴이 늘어도 똑같다', () => {
  const a = buildMessages({ settings, card, history: hist(3) }).messages;
  const b = buildMessages({ settings, card, history: hist(5) }).messages;
  assert.equal(a[0].content, b[0].content);
  assert.equal(a[0].content.includes('{{char}}'), false);
});

test('가변 지침은 마지막 사용자 메시지에만 붙는다', () => {
  const { messages } = buildMessages({ settings, card, history: hist(4) });
  const users = messages.filter((m) => m.role === 'user');
  assert.ok(users.at(-1).content.includes('짧게 써.'));
  assert.equal(users.slice(0, -1).some((m) => m.content.includes('짧게 써.')), false);
  assert.equal(messages.filter((m) => m.role === 'system').length, 1);
});

test('기록은 묶음 단위로 잘려서 여러 턴 동안 시작점이 같다', () => {
  const starts = [];
  for (let n = 10; n <= 16; n++) starts.push(trimHistory(hist(n), { budgetChars: 400, chunk: 4 }).dropped);
  assert.ok(starts.every((d) => d % 4 === 0 || d === 15), `잘린 개수: ${starts}`);
  assert.ok(new Set(starts).size < starts.length, '매 턴 시작점이 바뀌면 안 된다');
});

test('첫 대화 메시지가 캐릭터면 고정 문구로 사용자 메시지를 앞에 둔다', () => {
  const { messages } = buildMessages({ settings: { ...settings, context_chars: 99999 }, card, history: hist(2) });
  assert.equal(messages[1].role, 'user');
  assert.equal(messages[1].content, '(이야기 시작)');
});
