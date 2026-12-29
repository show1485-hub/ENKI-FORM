import test from 'node:test';
import assert from 'node:assert/strict';
import { sealKey, openKey, saveConnection, getConnection, publicConn, resolve } from '../server/connections.js';

test('연결 키는 암호화해서 저장하고 끝 4자리만 보여 준다', () => {
  const sealed = sealKey('sk-or-abcdef123456');
  assert.ok(!sealed.includes('abcdef'));
  assert.equal(openKey(sealed), 'sk-or-abcdef123456');
  const id = saveConnection(null, { name: '제미니 4', provider: 'openrouter', model: 'google/gemini-4', api_key: 'sk-or-abcdef123456' });
  const pub = publicConn(getConnection(id));
  assert.equal(pub.key_hint, '••••3456');
  assert.ok(!JSON.stringify(pub).includes('abcdef'));
  const r = resolve(id);
  assert.equal(r.model, 'google/gemini-4'); assert.equal(r.apiKey, 'sk-or-abcdef123456'); assert.equal(r.kind, 'openrouter');
  // 키를 비워서 저장하면 그대로 남고, clear_key 면 지워진다
  saveConnection(id, { name: '제미니 4!' });
  assert.equal(resolve(id).apiKey, 'sk-or-abcdef123456');
  saveConnection(id, { clear_key: true });
  assert.equal(openKey(getConnection(id).api_key), '');
});

test('OpenAI 호환 연결은 주소가 필요하다', () => {
  assert.throws(() => saveConnection(null, { name: 'x', provider: 'openai', model: 'm' }));
  const id = saveConnection(null, { name: '로컬', provider: 'openai', base_url: 'http://localhost:11434/v1/', model: 'llama3' });
  const r = resolve(id);
  assert.equal(r.base, 'http://localhost:11434/v1'); assert.equal(r.kind, 'openai');
});
