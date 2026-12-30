// 숨숨집 업데이트 도우미 (의존성 없음)
// - 저장소 폴더를 /repo 로, 도커 소켓을 받아서 돌아간다. 바깥으로는 포트를 열지 않는다 (compose 내부망에서 앱만 부른다).
// - 앱과 같은 비밀 토큰(data/update.token)을 가진 요청만 받는다.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';

const REPO = process.env.REPO_DIR || '/repo';
const SERVICE = process.env.APP_SERVICE || 'sumsum-house';
const PORT = Number(process.env.UPDATER_PORT) || 9000;
const run = (cmd, args, opts = {}) => new Promise((ok, no) => execFile(cmd, args, { cwd: REPO, maxBuffer: 8 << 20, ...opts }, (e, out, err) => (e ? no(new Error((err || e.message).toString().trim().slice(-600))) : ok(String(out).trim()))));
const token = () => { try { return fs.readFileSync(path.join(REPO, 'data', 'update.token'), 'utf8').trim(); } catch { return ''; } };

// 호스트에서 저장소가 있는 실제 경로를 알아내서 같은 경로로 링크해 둔다.
// docker compose 는 그 경로를 도커에 그대로 넘기므로(./data 같은 볼륨), 호스트 경로와 같아야 한다.
let hostDir = '';
async function findHostDir() {
  try {
    const mounts = JSON.parse(await run('docker', ['inspect', '-f', '{{json .Mounts}}', os.hostname()]));
    hostDir = mounts.find((m) => m.Destination === REPO)?.Source || '';
    if (hostDir && hostDir !== REPO && !fs.existsSync(hostDir)) {
      fs.mkdirSync(path.dirname(hostDir), { recursive: true });
      fs.symlinkSync(REPO, hostDir);
    }
  } catch (e) { console.warn('저장소 경로 찾기 실패:', e.message); }
}

const state = { running: false, ok: null, log: '', started: 0, finished: 0, from: '', to: '' };
const log = (t) => { state.log = (state.log + t).slice(-12000); };
let lastFetch = 0;

async function status() {
  if (Date.now() - lastFetch > 60_000) { lastFetch = Date.now(); await run('git', ['fetch', '--quiet', 'origin']).catch((e) => log(`\n[fetch 실패] ${e.message}`)); }
  const branch = await run('git', ['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => 'main');
  const head = await run('git', ['rev-parse', 'HEAD']).catch(() => '');
  const remote = await run('git', ['rev-parse', `origin/${branch}`]).catch(() => '');
  const lines = remote ? (await run('git', ['log', '--format=%H%x09%ct%x09%s', `HEAD..origin/${branch}`]).catch(() => '')).split('\n').filter(Boolean) : [];
  const dirty = (await run('git', ['status', '--porcelain', '--untracked-files=no']).catch(() => '')).length > 0;
  return { ok: true, branch, head, remote, behind: lines.length, commits: lines.slice(0, 50).map((l) => { const [sha, t, ...s] = l.split('\t'); return { sha, time: Number(t) * 1000, subject: s.join('\t') }; }), dirty, host_dir: hostDir, state };
}

function step(cmd, args, env) {
  return new Promise((ok, no) => {
    log(`\n$ ${cmd} ${args.join(' ')}\n`);
    const p = spawn(cmd, args, { cwd: hostDir || REPO, env: { ...process.env, ...env } });
    p.stdout.on('data', (d) => log(d.toString()));
    p.stderr.on('data', (d) => log(d.toString()));
    p.on('close', (code) => (code === 0 ? ok() : no(new Error(`${cmd} 실패 (코드 ${code})`))));
    p.on('error', no);
  });
}

async function apply() {
  if (state.running) throw new Error('이미 업데이트 중이에요.');
  Object.assign(state, { running: true, ok: null, log: '', started: Date.now(), finished: 0 });
  state.from = await run('git', ['rev-parse', 'HEAD']).catch(() => '');
  (async () => {
    try {
      await step('git', ['pull', '--ff-only']);
      state.to = await run('git', ['rev-parse', 'HEAD']);
      const dir = hostDir || REPO;
      // 앱 컨테이너만 다시 만든다 (도우미 자신은 그대로)
      await step('docker', ['compose', '--project-directory', dir, '-f', path.join(dir, 'docker-compose.yml'), 'up', '-d', '--build', SERVICE], { GIT_SHA: state.to });
      state.ok = true; log('\n✔ 업데이트 끝!\n');
    } catch (e) { state.ok = false; log(`\n✘ ${e.message}\n`); }
    state.running = false; state.finished = Date.now();
  })();
  return state;
}

http.createServer(async (req, res) => {
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
  const t = token();
  if (!t || req.headers['x-update-token'] !== t) return send(401, { error: '토큰이 맞지 않아요.' });
  try {
    if (req.method === 'GET' && req.url.startsWith('/status')) return send(200, await status());
    if (req.method === 'POST' && req.url === '/apply') return send(200, await apply());
    send(404, { error: '없는 주소' });
  } catch (e) { send(500, { error: e.message }); }
}).listen(PORT, async () => { await findHostDir(); console.log(`업데이트 도우미: ${PORT} (저장소 ${hostDir || REPO})`); });
