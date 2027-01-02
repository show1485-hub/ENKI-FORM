// 🐶🐱 멍냥 Q&A — 커플 문답.
// 매일 질문이 하나씩 바뀐다. 캐릭터와 유저가 각자 답하고, 유저가 답해야 둘의 답이 같이 열린다.
// 캐릭터 답은 유저 답을 보지 않고 쓴다. 열린 뒤엔 댓글로 주고받는다.
// 대화방마다 「본편에 반영」을 켜면 최근 문답이 이야기 프롬프트 끝에 짧게 붙는다.
import { db, now, newId } from './db.js';
import { complete } from './openrouter.js';
import { pickJson } from './places.js';

db.exec(`
CREATE TABLE IF NOT EXISTS qna (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  day TEXT NOT NULL,
  qno INTEGER NOT NULL,
  pick INTEGER NOT NULL DEFAULT -1,
  question TEXT NOT NULL,
  custom INTEGER NOT NULL DEFAULT 0,
  user_answer TEXT NOT NULL DEFAULT '',
  char_answer TEXT NOT NULL DEFAULT '',
  user_at INTEGER,
  char_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS qna_day ON qna(chat_id, day);
CREATE TABLE IF NOT EXISTS qna_comments (
  id TEXT PRIMARY KEY,
  qna_id TEXT NOT NULL REFERENCES qna(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`);
if (!db.prepare('PRAGMA table_info(chats)').all().some((x) => x.name === 'qna_story')) db.exec('ALTER TABLE chats ADD COLUMN qna_story INTEGER NOT NULL DEFAULT 1');

// 질문 목록 (가볍게 → 깊게 섞여 있다)
export const QUESTIONS = [
  '가장 좋아하는 색이 뭐예요?', '그 사람에게 반한 이유가 뭔가요?', '처음 만났을 때 첫인상은 어땠어요?', '요즘 가장 자주 생각나는 건 뭐예요?',
  '둘이 꼭 같이 가 보고 싶은 곳이 있다면?', '상대의 가장 귀여운 버릇은?', '비 오는 날 하고 싶은 일은?', '가장 좋아하는 계절과 그 이유는?',
  '상대에게 들었던 말 중 가장 기억에 남는 말은?', '하루 동안 서로 몸이 바뀐다면 제일 먼저 뭘 할래요?', '어릴 적 꿈은 뭐였어요?', '스트레스 받을 때 어떻게 풀어요?',
  '상대가 해 주는 것 중 가장 좋아하는 건?', '지금 당장 먹고 싶은 음식은?', '서로에게 별명을 지어 준다면?', '둘의 관계를 날씨로 표현하면?',
  '가장 행복했던 순간은 언제였어요?', '상대에게 고마웠지만 말 못 한 일이 있나요?', '무인도에 하나만 가져갈 수 있다면?', '상대를 동물에 비유하면?',
  '가장 좋아하는 노래 한 곡은?', '서로 처음 손잡았던 (혹은 손잡고 싶었던) 순간은?', '상대에게 꼭 고쳐 줬으면 하는 점 하나는?', '아침형이에요, 밤형이에요?',
  '둘이 함께 배워 보고 싶은 건?', '상대가 가장 멋있어 보일 때는?', '싸웠을 때 먼저 화해하는 쪽은?', '10년 뒤 우리는 뭘 하고 있을까요?',
  '상대에게 선물하고 싶은 것 하나는?', '혼자만의 시간엔 주로 뭘 해요?', '가장 무서워하는 건?', '질투가 났던 적이 있나요?',
  '상대의 목소리를 한마디로 표현하면?', '함께 보고 싶은 영화나 책은?', '가장 좋아하는 냄새는?', '오늘 하루를 한 단어로 표현하면?',
  '상대에게 듣고 싶은 말 한마디는?', '연애에서 가장 중요하다고 생각하는 건?', '둘만의 기념일을 만든다면 무슨 날로?', '상대와 닮은 점은?',
  '상대와 다른 점 중 가장 마음에 드는 건?', '요즘 빠져 있는 건?', '최고의 데이트 코스를 짠다면?', '가장 잘하는 요리(혹은 해 주고 싶은 요리)는?',
  '상대가 아플 때 해 주고 싶은 것은?', '꼭 지키고 싶은 약속이 있다면?', '마지막으로 울었던 때는?', '상대의 어떤 표정을 가장 좋아해요?',
  '둘이 함께 찍고 싶은 사진은?', '상대에게 편지를 쓴다면 첫 문장은?', '가장 소중한 물건은?', '하루가 48시간이라면 남는 시간에 뭘 할래요?',
  '상대를 색으로 표현하면?', '지금 상대에게 가장 하고 싶은 말은?', '어떤 순간에 사랑받는다고 느껴요?', '상대의 단점까지 좋아 보였던 적이 있나요?',
  '가장 기억에 남는 생일은?', '상대가 나를 어떻게 생각할 것 같아요?', '둘이 함께 살 집을 고른다면 어떤 집?', '상대에게 바라는 작은 소원 하나는?',
  '가장 좋아하는 간식은?', '쉬는 날 이상적인 하루는?', '둘만 아는 비밀이 있다면?', '상대를 처음 “좋다”고 느낀 순간은?',
  '외로울 때 가장 먼저 떠오르는 사람은?', '상대에게 배운 것이 있다면?', '둘의 관계에 제목을 붙인다면?', '가장 자신 있는 것은?',
  '상대와 함께 맞고 싶은 날씨는?', '지금 기분을 이모티콘 하나로 표현하면?', '상대의 손을 잡으면 어떤 기분이에요?', '언젠가 꼭 같이 해 보고 싶은 버킷리스트는?',
  '상대가 좋아하는 것 중 나도 좋아하게 된 것은?', '상대에게 꼭 보여 주고 싶은 풍경은?', '서로를 한 줄로 소개한다면?', '가장 힘이 되었던 상대의 행동은?',
  '상대 앞에서만 보여 주는 모습이 있나요?', '하루 동안 투명 인간이 된다면?', '둘이 함께 키우고 싶은 동물은?', '상대에게 반성하는 일이 있다면?',
  '가장 좋아하는 시간대는?', '상대의 어떤 냄새가 좋아요?', '미래의 상대에게 한마디 남긴다면?', '우리 사이 점수를 매긴다면 몇 점? 이유는?',
  '상대가 없던 시절의 나는 어땠어요?', '가장 좋아하는 꽃은?', '상대에게 가장 설렜던 순간은?', '오늘 상대에게 칭찬 하나 해 준다면?'
];

const str = (v, n) => String(v ?? '').slice(0, n);
const h32 = (s) => [...String(s)].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 2166136261);
export const okDay = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? String(d) : new Date().toISOString().slice(0, 10));

const commentsOf = (qid) => db.prepare('SELECT id, role, content, created_at FROM qna_comments WHERE qna_id = ? ORDER BY created_at').all(qid);
function row(r, reveal = true) {
  if (!r) return null;
  const open = !!r.user_at;
  return { id: r.id, day: r.day, qno: r.qno, question: r.question, custom: !!r.custom, user_answer: r.user_answer, user_at: r.user_at,
    // 캐릭터 답은 유저가 답해야 보인다
    char_answer: open && reveal ? r.char_answer : '', char_ready: !!r.char_at, char_at: open ? r.char_at : null,
    open, comments: open ? commentsOf(r.id) : [] };
}

// 오늘의 질문: 그날 처음 열 때 정해진다. 이 방에서 안 나온 질문 중에서 고른다.
export function todayQna(chatId, day) {
  day = okDay(day);
  let r = db.prepare('SELECT * FROM qna WHERE chat_id = ? AND day = ?').get(chatId, day);
  if (!r) {
    const used = new Set(db.prepare('SELECT pick FROM qna WHERE chat_id = ? AND pick >= 0').all(chatId).map((x) => x.pick));
    let pool = QUESTIONS.map((_, i) => i).filter((i) => !used.has(i));
    if (!pool.length) pool = QUESTIONS.map((_, i) => i);
    const pick = pool[h32(`${chatId}:${day}`) % pool.length];
    const qno = (db.prepare('SELECT MAX(qno) AS m FROM qna WHERE chat_id = ?').get(chatId).m || 0) + 1;
    const id = newId();
    db.prepare('INSERT INTO qna(id, chat_id, day, qno, pick, question, created_at) VALUES(?,?,?,?,?,?,?)').run(id, chatId, day, qno, pick, QUESTIONS[pick], now());
    r = db.prepare('SELECT * FROM qna WHERE id = ?').get(id);
  }
  return row(r);
}
export const getQna = (id) => row(db.prepare('SELECT * FROM qna WHERE id = ?').get(id));
export const qnaChat = (id) => db.prepare('SELECT chat_id FROM qna WHERE id = ?').get(id)?.chat_id || null;
export function listQna(chatId) {
  return db.prepare('SELECT * FROM qna WHERE chat_id = ? ORDER BY day DESC LIMIT 400').all(chatId).map((r) => {
    const o = row(r); return { ...o, comments: undefined, comment_count: o.comments.length };
  });
}

// 아직 아무도 답하지 않았으면 질문을 바꿀 수 있다 (다른 질문으로, 또는 직접 쓴 질문으로)
export function changeQuestion(id, { custom = '' } = {}) {
  const r = db.prepare('SELECT * FROM qna WHERE id = ?').get(id);
  if (!r) throw new Error('질문을 찾지 못했어요.');
  if (r.user_at) throw new Error('이미 답한 질문은 바꿀 수 없어요.');
  // 캐릭터가 미리 써 둔 답은 버린다 (아직 아무도 못 봤으니)
  db.prepare("UPDATE qna SET char_answer = '', char_at = NULL WHERE id = ?").run(id);
  const c = str(custom, 200).trim();
  if (c) { db.prepare('UPDATE qna SET question = ?, custom = 1, pick = -1 WHERE id = ?').run(c, id); return getQna(id); }
  const used = new Set(db.prepare('SELECT pick FROM qna WHERE chat_id = ? AND pick >= 0').all(r.chat_id).map((x) => x.pick));
  let pool = QUESTIONS.map((_, i) => i).filter((i) => !used.has(i));
  if (!pool.length) pool = QUESTIONS.map((_, i) => i).filter((i) => i !== r.pick);
  const pick = pool[Math.floor(Math.random() * pool.length)];
  db.prepare('UPDATE qna SET question = ?, custom = 0, pick = ? WHERE id = ?').run(QUESTIONS[pick], pick, id);
  return getQna(id);
}

export function saveUserAnswer(id, text) {
  const t = str(text, 2000).trim();
  if (!t) throw new Error('답을 적어 주세요.');
  const r = db.prepare('SELECT * FROM qna WHERE id = ?').get(id);
  if (!r) throw new Error('질문을 찾지 못했어요.');
  db.prepare('UPDATE qna SET user_answer = ?, user_at = COALESCE(user_at, ?) WHERE id = ?').run(t, now(), id);
  return getQna(id);
}
export function addComment(id, role, text) {
  const t = str(text, 1000).trim();
  if (!t) throw new Error('댓글을 적어 주세요.');
  db.prepare('INSERT INTO qna_comments(id, qna_id, role, content, created_at) VALUES(?,?,?,?,?)').run(newId(), id, role === 'assistant' ? 'assistant' : 'user', t, now());
  return getQna(id);
}
export function deleteComment(cid) { db.prepare('DELETE FROM qna_comments WHERE id = ?').run(cid); }

function ctxText(ctx, charName) {
  return [
    `# ${charName}\n${(ctx.cast.find((c) => c.name === charName) || ctx.cast[0])?.brief || ''}`,
    ctx.persona ? `# ${ctx.userName}\n${ctx.persona}` : '',
    ctx.memories ? `# 지난 이야기 (요약)\n${ctx.memories.slice(0, 2000)}` : '',
    `# 최근 장면\n${ctx.recent.slice(-3500)}`
  ].filter(Boolean).join('\n\n');
}
function pastQna(chatId, exceptId, charName, userName) {
  const rows = db.prepare('SELECT * FROM qna WHERE chat_id = ? AND id != ? AND user_at IS NOT NULL ORDER BY day DESC LIMIT 5').all(chatId, exceptId).reverse();
  return rows.map((q) => `- Q. ${q.question}\n  ${charName}: ${q.char_answer.replace(/\s+/g, ' ').slice(0, 120)}\n  ${userName}: ${q.user_answer.replace(/\s+/g, ' ').slice(0, 120)}`).join('\n');
}
async function ask({ conn, chatId, sys, user, maxTokens = 1200 }) {
  let j = null;
  for (let i = 0; i < 2 && !j; i++) {
    const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { chatId, kind: 'qna' },
      body: { model: conn.model, temperature: 0.9, max_tokens: maxTokens, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
        messages: [{ role: 'system', content: sys }, { role: 'user', content: i ? `${user}\n\n(JSON 하나만.)` : user }] } });
    j = pickJson(r.text);
  }
  return j;
}
const RULE = (charName, userName) => `- 이야기 밖, 둘이 같이 쓰는 커플 문답 앱이다. ${charName}의 성격·말투 그대로, 휴대폰으로 짧게 적는 느낌.
- 지금까지의 이야기와 관계에 맞춘다. 이야기에 없는 큰 사건을 지어내지 않는다. ${userName}의 마음이나 대답을 대신 정하지 않는다.`;

// 캐릭터의 답: 유저 답은 보지 않고 쓴다
export async function writeCharAnswer({ conn, qid, ctx, charName }) {
  const q = db.prepare('SELECT * FROM qna WHERE id = ?').get(qid);
  if (!q) throw new Error('질문을 찾지 못했어요.');
  if (q.char_at) return getQna(qid);
  const sys = `너는 ${charName}다. ${ctx.userName}와 같이 쓰는 문답 앱에 오늘의 질문이 왔다. ${ctx.userName}가 뭐라고 답했는지는 모른다. 네 답만 쓴다.
${RULE(charName, ctx.userName)}
- 한두 문장에서 길어야 다섯 문장. 행동 묘사(*…*)나 따옴표 없이, 본인이 직접 적은 글로.
JSON 하나만: {"answer":""}`;
  const past = pastQna(q.chat_id, qid, charName, ctx.userName);
  const user = `${ctxText(ctx, charName)}${past ? `\n\n# 지난 문답\n${past}` : ''}\n\n# 오늘의 질문\n${q.question}`;
  const j = await ask({ conn, chatId: q.chat_id, sys, user });
  const a = str(j?.answer, 1500).trim();
  if (!a) throw new Error('답을 쓰지 못했어요. 다시 해 주세요.');
  db.prepare('UPDATE qna SET char_answer = ?, char_at = ? WHERE id = ? AND char_at IS NULL').run(a, now(), qid);
  return getQna(qid);
}

// 캐릭터의 댓글: 둘의 답과 지금까지의 댓글을 보고 한마디
export async function writeCharComment({ conn, qid, ctx, charName }) {
  const q = db.prepare('SELECT * FROM qna WHERE id = ?').get(qid);
  if (!q?.user_at) throw new Error('먼저 답해야 댓글을 달 수 있어요.');
  const cm = commentsOf(qid);
  const sys = `너는 ${charName}다. 커플 문답 앱에서 둘의 답이 열렸다. 댓글을 하나 단다.
${RULE(charName, ctx.userName)}
- ${cm.length ? `마지막 댓글에 답한다.` : `${ctx.userName}의 답을 보고 반응한다 (놀림·설렘·삐침 등 ${charName}답게).`} 한두 문장.
JSON 하나만: {"comment":""}`;
  const user = `${ctxText(ctx, charName)}\n\n# 오늘의 질문\n${q.question}\n${charName}의 답: ${q.char_answer}\n${ctx.userName}의 답: ${q.user_answer}${cm.length ? `\n\n# 댓글\n${cm.map((c) => `${c.role === 'user' ? ctx.userName : charName}: ${c.content}`).join('\n')}` : ''}`;
  const j = await ask({ conn, chatId: q.chat_id, sys, user, maxTokens: 800 });
  const c = str(j?.comment, 600).trim();
  if (!c) throw new Error('댓글을 쓰지 못했어요. 다시 해 주세요.');
  return addComment(qid, 'assistant', c);
}

// 본편 프롬프트 꼬리: 최근 문답 3개
export function qnaTail(chatId, charName, userName) {
  const c = db.prepare('SELECT qna_story FROM chats WHERE id = ?').get(chatId);
  if (!c?.qna_story) return '';
  const rows = db.prepare('SELECT * FROM qna WHERE chat_id = ? AND user_at IS NOT NULL AND char_at IS NOT NULL ORDER BY day DESC LIMIT 3').all(chatId).reverse();
  if (!rows.length) return '';
  return `[멍냥 Q&A — 둘이 문답 앱에 남긴 답. 서로 알고 있는 사실로, 자연스러울 때만 떠올린다]\n${rows.map((q) => `- ${q.day.slice(5).replace('-', '/')} Q. ${q.question} / ${charName}: ${q.char_answer.replace(/\s+/g, ' ').slice(0, 80)} / ${userName}: ${q.user_answer.replace(/\s+/g, ' ').slice(0, 80)}`).join('\n')}`;
}
