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
