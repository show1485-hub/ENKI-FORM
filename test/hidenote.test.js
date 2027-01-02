import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hideNotes, renderStory } from '../public/story.js';

test('<!-- 메모 --> 는 화면에서만 숨긴다 (폰 자판이 바꾼 닫는 기호도)', () => {
  assert.equal(hideNotes('<!-- ㅇㅇ -->').text, '');
  assert.equal(hideNotes('앞 <!--테스트--→ 뒤').text, '앞  뒤');
  assert.equal(hideNotes('<!--테스트→').text, '');
  assert.equal(hideNotes('<!--a—>b').text, 'b');
  assert.equal(hideNotes('보임 <!-- 안 닫음').text, '보임 ');
  assert.equal(hideNotes('그냥 글').hid, false);
  assert.match(renderStory('<!-- 비밀 -->'), /숨긴 글/);
  assert.doesNotMatch(renderStory('"안녕" <!-- 비밀 -->'), /비밀/);
  assert.match(renderStory('```html\n<!-- 코드 안은 그대로 -->\n```'), /코드 안은 그대로/);
});
