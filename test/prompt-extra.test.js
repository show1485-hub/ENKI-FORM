import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemBlock, buildMessages, samplerBody, applyRegex, styleText } from '../server/prompt.js';

const card = { name: '제르델', description: '드래곤', mes_example: '<START>\n{{char}}: 흥', system_prompt: '' };
const base = { system_prompt: '시스템', user_name: '나', user_persona: '약초꾼', context_chars: 60000, trim_chunk: 20 };

test('프롬프트 블록 순서와 끄기', () => {
  const s = { ...base, prompt_blocks: [{ id: 'examples', on: true }, { id: 'system', on: true }, { id: 'char', on: false }, { id: 'persona', on: true }] };
  const t = buildSystemBlock({ settings: s, card });
  assert.ok(t.indexOf('# 대화 예시') < t.indexOf('시스템'));
  assert.ok(!t.includes('드래곤'));
});

test('내 블록: 앞쪽은 고정 블록에, 뒤쪽은 마지막 메시지에', () => {
  const s = { ...base, custom_blocks: [{ id: 'a', name: 'A', content: '앞쪽 {{char}}', where: 'front' }, { id: 'b', name: 'B', content: '뒤쪽 리마인더', where: 'tail' }],
    prompt_blocks: [{ id: 'system', on: true }, { id: 'custom:a', on: true }] };
  const { messages } = buildMessages({ settings: s, card, history: [{ role: 'user', content: '안녕' }] });
  assert.ok(messages[0].content.includes('앞쪽 제르델'));
  assert.ok(messages.at(-1).content.includes('뒤쪽 리마인더'));
  assert.ok(!messages[0].content.includes('뒤쪽 리마인더'));
});

test('문체 지시문', () => {
  assert.equal(styleText({ on: false, pov: 'first' }, { char: 'A', user: 'B' }), '');
  const t = styleText({ on: true, pov: 'first', quote: 'corner', tones: ['담백한'], sample: '예시' }, { char: 'A', user: 'B' });
  assert.ok(t.includes('1인칭') && t.includes('낫표') && t.includes('담백한') && t.includes('예시'));
  const s = { ...base, style: { on: true, tense: 'present' } };
  const sys = buildSystemBlock({ settings: s, card });
  assert.ok(sys.indexOf('시스템') < sys.indexOf('현재형') && sys.indexOf('현재형') < sys.indexOf('드래곤'));
});

test('샘플러: 기본값은 빼고 바뀐 것만', () => {
  assert.deepEqual(samplerBody({ top_p: 1, top_k: 0, min_p: 0, repetition_penalty: 1, seed: '', stop: [] }), {});
  const b = samplerBody({ top_p: 0.9, min_p: 0.05, seed: '42', stop: ['나:'], reasoning_effort: 'low', provider_order: ['google-vertex'], provider_fallbacks: false });
  assert.equal(b.top_p, 0.9); assert.equal(b.seed, 42); assert.deepEqual(b.stop, ['나:']);
  assert.deepEqual(b.reasoning, { effort: 'low', exclude: true });
  assert.deepEqual(b.provider, { order: ['google-vertex'], allow_fallbacks: false });
});

test('정규식 스크립트', () => {
  const sc = [{ find: '\\(([A-Za-z ]+)\\)', flags: 'g', replace: '', on: true, targets: ['output'] }, { find: '나쁜', replace: '좋은', targets: ['input'] }];
  assert.equal(applyRegex('안녕(hello) 친구', sc, 'output'), '안녕 친구');
  assert.equal(applyRegex('나쁜 말', sc, 'output'), '나쁜 말');
  assert.equal(applyRegex('나쁜 말', sc, 'input'), '좋은 말');
  assert.equal(applyRegex('그대로', [{ find: '(', targets: ['output'] }], 'output'), '그대로');
});
