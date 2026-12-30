import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLogic, scanVars } from '../server/prompt.js';

test('조건 매크로: if/else/주석/trim/값 넣기', () => {
  const t = '{{// 주석 }}{{trim}}\nA{{#if .mode == 다크}}다크{{else}}밝음{{/if}}{{#if .sub != 좀비}}-비좀비{{/if}}{{#if !.x}}-x없음{{/if}} {{.mode}}';
  assert.equal(applyLogic(t, { mode: '다크', sub: '뉴클리어' }), 'A다크-비좀비-x없음 다크');
  assert.equal(applyLogic(t, { mode: '현대', sub: '좀비', x: '1' }), 'A밝음 현대');
});
test('조건 매크로: 겹친 if', () => {
  const t = '{{#if .a == 1}}[a{{#if .b == 2}}b{{/if}}]{{/if}}';
  assert.equal(applyLogic(t, { a: '1', b: '2' }), '[ab]');
  assert.equal(applyLogic(t, { a: '1', b: '3' }), '[a]');
  assert.equal(applyLogic(t, { a: '0', b: '2' }), '');
});
test('모드 변수 찾기', () => {
  assert.deepEqual(scanVars(['{{#if .cfg_m == 다크 판타지}}{{/if}}{{#if .cfg_m == 현대 일상}}{{/if}}{{#if .flag}}{{/if}}']), { cfg_m: ['다크 판타지', '현대 일상'], flag: [] });
});
