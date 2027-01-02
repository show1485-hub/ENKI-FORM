import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { complete, streamChat } from '../server/openrouter.js';

// 구글 AI 스튜디오처럼 모르는 칸이 있으면 400으로 거절하는 가짜 서버
function fakeGoogle() {
  const seen = [];
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
      const j = JSON.parse(b); seen.push(Object.keys(j));
      const bad = Object.keys(j).filter((k) => !['model', 'messages', 'stream', 'stream_options', 'max_tokens', 'temperature', 'top_p'].includes(k));
      if (bad.length) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify([{ error: { code: 400, message: bad.map((k) => `Invalid JSON payload received. Unknown name "${k}": Cannot find field.`).join('\n'), status: 'INVALID_ARGUMENT' } }])); }
      if (j.stream) { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); res.write('data: {"choices":[{"delta":{"content":"안녕"}}]}\n\n'); res.end('data: [DONE]\n\n'); }
      else { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: '좋아' } }] })); }
    });
  });
  return new Promise((ok) => srv.listen(0, () => ok({ srv, seen, base: `http://127.0.0.1:${srv.address().port}` })));
}

test('OpenAI 호환: 오픈라우터 전용 칸은 안 보내고, 모르는 칸이라 거절되면 빼고 다시 보낸다', async () => {
  const { srv, seen, base } = await fakeGoogle();
  try {
    const body = { model: 'gemini-2.5-pro', messages: [{ role: 'user', content: '하이' }], temperature: 1, repetition_penalty: 1.1, frequency_penalty: 0.3, presence_penalty: 0, top_k: 40 };
    const r = await complete({ apiKey: 'k', body, base, kind: 'openai' });
    assert.equal(r.text, '좋아');
    assert.ok(!seen[0].includes('repetition_penalty') && !seen[0].includes('presence_penalty'));
    assert.ok(!seen.at(-1).includes('frequency_penalty') && !seen.at(-1).includes('top_k'));
    let got = '';
    const s = await streamChat({ apiKey: 'k', body, base, kind: 'openai', onDelta: (d) => (got += d) });
    assert.equal(s.text, '안녕'); assert.equal(got, '안녕');
  } finally { srv.close(); }
});

test('이어서 쓰기: 마지막이 답변이면 차례 표시와 이어 쓰라는 말이 붙는다', async () => {
  const { buildMessages } = await import('../server/prompt.js');
  const { messages } = buildMessages({ settings: { user_name: '희' }, card: { name: '시우' }, history: [{ role: 'user', content: '안녕' }, { role: 'assistant', content: '응, 왔어?' }], cont: true });
  const last = messages.at(-1);
  assert.equal(last.role, 'user');
  assert.match(last.content, /^\(이어서\)/);
  assert.match(last.content, /이어지는 다음 답변/);
  assert.match(last.content, /희의 말과 행동은 대신 쓰지 않는다/);
});

test('보조 작업 키: .env 키가 없어도 오픈라우터 연결에 든 키를 쓴다, 지운 연결 id는 대화 연결로', async () => {
  const { saveConnection, resolve, resolveAux } = await import('../server/connections.js');
  const old = process.env.OPENROUTER_API_KEY; delete process.env.OPENROUTER_API_KEY;
  try {
    saveConnection(null, { name: '오라', provider: 'openrouter', api_key: 'sk-or-test-1234', model: 'google/gemini-3.5-flash' });
    assert.equal(resolve('google/gemini-3.5-flash').apiKey, 'sk-or-test-1234', '모델 이름만 적힌 예전 설정도 키를 찾는다');
    const gone = resolveAux('deleted-connection-id', { connection_id: null, model: '' });
    assert.ok(gone.apiKey, '지운 연결이면 대화 연결(기본 연결)로');
  } finally { if (old) process.env.OPENROUTER_API_KEY = old; }
});
