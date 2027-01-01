import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanChronicle } from '../server/chronicle.js';

test('관계도 정리: 겹친 인물·관계 하나로, 관계에만 나온 인물도 더하기, 연표는 순서대로', () => {
  const c = cleanChronicle({
    people: [{ name: '제르델' }, { name: '제르델', role: '중복' }, { name: '나', me: true }],
    links: [{ a: '제르델', b: '나', label: '동거', mood: 5 }, { a: '나', b: '제르델', label: '겹침' }, { a: '루카', b: '제르델', mood: -2 }, { a: '혼자', b: '혼자' }],
    timeline: [{ n: 9, title: '늦은 일' }, { n: 2, title: '이른 일' }, { n: 3 }]
  });
  assert.deepEqual(c.people.map((p) => p.name), ['제르델', '나', '루카']);
  assert.equal(c.links.length, 2); assert.equal(c.links[0].mood, 2);
  assert.deepEqual(c.timeline.map((t) => t.title), ['이른 일', '늦은 일']);
});
