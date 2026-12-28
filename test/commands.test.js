import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directiveFor, cleanComponents } from '../server/commands.js';
import { buildMessages } from '../server/prompt.js';

test('기본 명령어를 알아듣는다 (이름: 접두어가 있어도)', () => {
  assert.match(directiveFor('!카톡 제르델 바보', {}), /Language tag: kakao\./);
  assert.match(directiveFor('!훔쳐보기 카톡 제르델', {}), /kakaopeek/);
  assert.match(directiveFor('희: !검색 고양이 츄르', {}), /#q 고양이 츄르/);
  assert.match(directiveFor('!슬쩍검색 제르델', {}), /bogglelog/);
  assert.equal(directiveFor('그냥 대화', {}), null);
});

test('캐릭터 컴포넌트 명령어가 기본보다 먼저다', () => {
  const card = { extensions: { jsx_runner_lv: { components: [{ id: 'a', name: '상태', tag: 'status', command: '!상태', instruction: 'HP를 {arg} 기준으로', code: 'function App(){return null}' }] } } };
  const d = directiveFor('!상태 전투 후', card);
  assert.match(d, /Language tag: status\./);
  assert.match(d, /HP를 전투 후 기준으로/);
});

test('잘못된 태그의 컴포넌트는 버린다', () => {
  assert.equal(cleanComponents([{ tag: 'Bad Tag' }, { tag: 'ok' }]).length, 1);
});

test('명령어 지시는 마지막 사용자 메시지 맨 끝(<지침> 뒤)에 붙는다', () => {
  const { messages } = buildMessages({
    settings: { user_name: '나', system_prompt: 'x', context_chars: 99999, trim_chunk: 4 },
    card: { name: 'A', post_history_instructions: '짧게' },
    history: [{ role: 'user', content: '!카톡 A 안녕' }],
    finalText: 'FINAL'
  });
  const last = messages.at(-1).content;
  assert.ok(last.indexOf('</지침>') < last.indexOf('FINAL'));
  assert.ok(last.endsWith('FINAL'));
});
