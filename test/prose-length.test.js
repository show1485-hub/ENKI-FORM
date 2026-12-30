import test from 'node:test';
import assert from 'node:assert/strict';
const { proseLength } = await import('../public/story.js');
const { lengthRule } = await import('../server/imperson.js');
test('출력량: 코드·HTML·마크다운 기호는 세지 않는다', () => {
  assert.equal(proseLength('**귀 끝이** 붉어진다.'), 10);
  assert.equal(proseLength('# 제목\n> 인용\n- 목록'), 6);
  assert.equal(proseLength('가나\n```jsx\n<Box>안 세요</Box>\n```\n다라'), 5);
  assert.equal(proseLength('<span style="color:red">빨강</span> 글'), 4);
  assert.equal(proseLength('귀 끝이 붉다', { spaces: false }), 5);
});
test('출력량 규칙 문구', () => {
  assert.equal(lengthRule({ out_len_on: false }), '');
  assert.match(lengthRule({ out_len_on: true, out_len_min: 1500, out_len_max: 2000 }), /공백 포함 1,500~2,000자/);
});
