import test from 'node:test';
import assert from 'node:assert/strict';
const { cutImpersonation, impersonateRule } = await import('../server/imperson.js');
test('사칭 OFF: 유저 이름 대사 줄부터 잘라 낸다', () => {
  const t = '제르델이 고개를 돌렸다.\n"뭘 봐."\n\n하루: "그냥 봤어."\n제르델은 웃었다.';
  assert.equal(cutImpersonation(t, '하루'), '제르델이 고개를 돌렸다.\n"뭘 봐."');
  assert.equal(cutImpersonation('**【하루】**: 안녕', '하루'), '**【하루】**: 안녕'); // 맨 처음이면 통째로 지우지 않는다
  assert.equal(cutImpersonation('하루는 그를 봤다.', '하루'), '하루는 그를 봤다.');
});
test('사칭 규칙 문구', () => {
  assert.match(impersonateRule(0, '하루'), /사칭 OFF/);
  assert.match(impersonateRule(1, '하루'), /사칭 ON/);
});
