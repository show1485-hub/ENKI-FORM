// 익명 커뮤니티: 지금까지의 서사와 세계관을 본 "그 세계 사람들"이 익명 게시판에 올리는 글과 댓글을 만든다.
// 실제 사람은 없고, 모두 AI가 연기하는 가상의 반응이다.
import { db, now, newId } from './db.js';
import { complete } from './openrouter.js';

db.exec(`
CREATE TABLE IF NOT EXISTS community_posts (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  nick TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  comments TEXT NOT NULL DEFAULT '[]',
  mine INTEGER NOT NULL DEFAULT 0,
  liked INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS community_chat ON community_posts(chat_id, created_at);
CREATE TABLE IF NOT EXISTS community_meta (
  chat_id TEXT PRIMARY KEY REFERENCES chats(id) ON DELETE CASCADE,
  board TEXT NOT NULL DEFAULT '',
  style TEXT NOT NULL DEFAULT 'auto',
  guide TEXT NOT NULL DEFAULT ''
);
`);

export const STYLES = {
  auto: '세계관에 어울리는 말투로. 그 세계에 있을 법한 게시판 문화를 상상해서.',
  dc: '디시인사이드 갤러리 느낌. 반말, 짧은 드립, ㅋㅋ, ㄹㅇ, 개추 같은 커뮤 말투. 고닉/ㅇㅇ 닉네임.',
  everytime: '대학 익명 커뮤니티(에브리타임) 느낌. 음슴체·해요체 섞임, 익명1·익명2 닉네임, 정보글과 하소연.',
  sns: 'SNS 타임라인 느낌. 짧은 글, 해시태그, 목격담, 팬 계정 같은 닉네임.',
  news: '그 세계의 소식 게시판 느낌. 목격 제보, 소문 정리, 진지한 분석글과 반박 댓글.'
};

const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const clip = (s, n) => String(s || '').slice(0, n);

export function getMeta(chatId) {
  return db.prepare('SELECT * FROM community_meta WHERE chat_id = ?').get(chatId) || { chat_id: chatId, board: '', style: 'auto', guide: '' };
}
export function saveMeta(chatId, patch) {
  const m = { ...getMeta(chatId), ...patch };
  m.style = STYLES[m.style] ? m.style : 'auto';
  db.prepare('INSERT INTO community_meta(chat_id, board, style, guide) VALUES(@chat_id, @board, @style, @guide) ON CONFLICT(chat_id) DO UPDATE SET board = excluded.board, style = excluded.style, guide = excluded.guide')
    .run({ chat_id: chatId, board: clip(m.board, 40), style: m.style, guide: clip(m.guide, 1000) });
  return getMeta(chatId);
}

const shape = (r) => ({ ...r, comments: parse(r.comments, []), mine: !!r.mine, liked: !!r.liked });
export const listPosts = (chatId) => db.prepare('SELECT * FROM community_posts WHERE chat_id = ? ORDER BY created_at DESC LIMIT 200').all(chatId).map(shape);
export const getPost = (id) => { const r = db.prepare('SELECT * FROM community_posts WHERE id = ?').get(id); return r ? shape(r) : null; };

function pickJson(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = t.indexOf('{'); const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('AI가 게시판 JSON을 돌려주지 않았어요. 다시 해 주세요.');
  return JSON.parse(t.slice(a, b + 1));
}

// 세계 사람들이 알 수 있는 것만 담은 자료
function worldBrief(ctx, meta) {
  return [
    `# 이야기의 주인공`,
    `- ${ctx.charName}: ${clip(ctx.card.description, 1800)}`,
    ctx.card.scenario ? `- 상황: ${clip(ctx.card.scenario, 800)}` : '',
    `- ${ctx.userName}: ${clip(ctx.card.user_role || ctx.persona || '(이야기 속 상대)', 500)}`,
    ctx.lore ? `# 세계관\n${clip(ctx.lore, 4000)}` : '',
    ctx.memories ? `# 지금까지 있었던 일 (요약)\n${clip(ctx.memories, 3000)}` : '',
    `# 최근 장면\n${clip(ctx.recent, 6000)}`,
    meta.guide ? `# 게시판 지침 (사용자가 정함)\n${meta.guide}` : ''
  ].filter(Boolean).join('\n\n');
}

const RULES = (ctx, meta) => `너는 소설 속 세계에 있는 가상의 익명 커뮤니티를 연기한다. 실제 사람이 아니라 그 세계에 사는 여러 익명 이용자들이다.
- 이용자들은 ${ctx.charName}와(과) ${ctx.userName}의 이야기를 바깥에서 보거나 소문으로 들은 사람들이다. 둘의 속마음, 둘만 있던 장면의 세부, 비밀 설정은 모른다. 목격담·소문·추측·오해·드립으로 반응한다.
- 세계관의 지명, 직업, 종족, 물건, 말투를 살려서 그 세계 사람처럼 쓴다. 현실 세계의 실존 인물·브랜드·사건은 꺼내지 않는다.
- 이용자마다 성격이 다르게: 팬, 의심하는 사람, 아무 관심 없는 사람, 엉뚱한 사람, 정보통.
- 말투: ${STYLES[meta.style] || STYLES.auto}
- 한국어로 쓴다. 혐오·실명 비방·성적 묘사는 쓰지 않는다.
- 반드시 JSON 하나만 출력한다. 설명이나 코드블록 바깥 글은 쓰지 않는다.`;

function fixComments(list) {
  return (Array.isArray(list) ? list : []).slice(0, 20).map((c) => ({
    nick: clip(c.nick || 'ㅇㅇ', 24), body: clip(c.body || '', 600), likes: Math.max(0, Math.min(9999, Number(c.likes) || 0))
  })).filter((c) => c.body.trim());
}

export async function refreshFeed({ conn, chatId, ctx, count = 5 }) {
  const meta = getMeta(chatId);
  const prev = listPosts(chatId).slice(0, 12).map((p) => `- ${p.title}`).join('\n');
  const user = `${worldBrief(ctx, meta)}

${prev ? `# 이미 올라온 글 제목 (겹치지 않게)\n${prev}\n\n` : ''}새 글 ${count}개를 만들어. 최근 장면의 사건을 중심으로, 예전 일이나 세계관 잡담도 조금 섞어.
${meta.board ? `게시판 이름은 「${meta.board}」.` : '게시판 이름도 이 세계에 어울리게 지어.'}
JSON 형식:
{"board":"게시판 이름","posts":[{"nick":"닉네임","title":"제목","body":"본문 (1~6줄)","likes":추천수,"views":조회수,"comments":[{"nick":"닉네임","body":"댓글","likes":추천수}]}]}
글마다 댓글 2~6개.`;
  const { text } = await complete({
    apiKey: conn.apiKey, base: conn.base, kind: conn.kind,
    receipt: { chatId, kind: 'community' },
    body: { model: conn.model, temperature: 1.0, max_tokens: 4000, messages: [{ role: 'system', content: RULES(ctx, meta) }, { role: 'user', content: user }] }
  });
  const j = pickJson(text);
  if (!meta.board && j.board) saveMeta(chatId, { board: clip(j.board, 40) });
  const posts = (Array.isArray(j.posts) ? j.posts : []).slice(0, 10);
  if (!posts.length) throw new Error('새 글이 비어서 왔어요. 다시 해 주세요.');
  const t = now();
  const ins = db.prepare('INSERT INTO community_posts(id, chat_id, nick, title, body, likes, views, comments, created_at) VALUES(?,?,?,?,?,?,?,?,?)');
  db.transaction(() => {
    posts.forEach((p, i) => {
      ins.run(newId(), chatId, clip(p.nick || 'ㅇㅇ', 24), clip(p.title || '(제목 없음)', 80), clip(p.body || '', 2000),
        Math.max(0, Number(p.likes) || 0), Math.max(0, Number(p.views) || 0), JSON.stringify(fixComments(p.comments)), t - i * 1000);
    });
  })();
  return listPosts(chatId);
}

// 내 글에 댓글을 달거나, 어떤 글에 댓글을 더 단다
export async function moreComments({ conn, post, ctx, count = 5 }) {
  const meta = getMeta(post.chat_id);
  const user = `${worldBrief(ctx, meta)}

# 게시글${post.mine ? ` (작성자: ${post.nick} — 사용자가 직접 쓴 글)` : ''}
제목: ${post.title}
본문: ${post.body}
${post.comments.length ? `# 이미 달린 댓글\n${post.comments.map((c) => `- ${c.nick}: ${c.body}`).join('\n')}\n` : ''}
이 글에 새 댓글 ${count}개를 달아. 앞 댓글에 답하는 댓글도 섞어.
JSON 형식: {"comments":[{"nick":"닉네임","body":"댓글","likes":추천수}]}`;
  const { text } = await complete({
    apiKey: conn.apiKey, base: conn.base, kind: conn.kind,
    receipt: { chatId: post.chat_id, kind: 'community' },
    body: { model: conn.model, temperature: 1.0, max_tokens: 2000, messages: [{ role: 'system', content: RULES(ctx, meta) }, { role: 'user', content: user }] }
  });
  const add = fixComments(pickJson(text).comments);
  if (!add.length) throw new Error('댓글이 비어서 왔어요. 다시 해 주세요.');
  const comments = [...post.comments, ...add].slice(-80);
  db.prepare('UPDATE community_posts SET comments = ?, views = views + ? WHERE id = ?').run(JSON.stringify(comments), add.length * 7, post.id);
  return getPost(post.id);
}

export function addMyPost(chatId, { nick, title, body }) {
  const id = newId();
  db.prepare('INSERT INTO community_posts(id, chat_id, nick, title, body, mine, created_at) VALUES(?,?,?,?,?,1,?)')
    .run(id, chatId, clip(nick || '익명', 24), clip(title, 80), clip(body, 2000), now());
  return getPost(id);
}

export function toggleLike(id) {
  const p = getPost(id); if (!p) return null;
  db.prepare('UPDATE community_posts SET liked = ?, likes = likes + ? WHERE id = ?').run(p.liked ? 0 : 1, p.liked ? -1 : 1, id);
  return getPost(id);
}
