// 숨숨집 이사센터: 다른 플랫폼에서 쓰던 캐릭터 설정과 대화를 숨숨집으로 옮긴다.
// 1) 설정 글 → 카드 칸 + 로어북 항목 (AI가 칸만 나눈다. 글은 고치지 않는다)
// 2) 대화 기록 → 새 대화방 메시지 + 지금까지 줄거리 (기억 또는 유저노트)
import { db, now, newId, getSettings } from './db.js';
import { complete } from './openrouter.js';
import { resolveAux } from './connections.js';
import { pickJson } from './places.js';
import { normalizeCard } from './cards.js';
import { createBook, insertEntry, fromExternal } from './lore.js';

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const arr = (v) => (Array.isArray(v) ? v : []);
const MAX_IN = 60000;

export const PLATFORMS = ['유니챗', '제타', '크랙', '케이브덕', '티팟', '루덴서', '루모', '리루', '팅글챗', '로판AI', '이세계 트럭', '우마이', '블루 페어리', '실리태번', '기타'];

function auxConn() {
  const s = getSettings();
  return resolveAux(s.migrate_model || s.helper_model || '', null);
}

async function ask({ sys, user, maxTokens = 16000, temperature = 0.2 }) {
  const conn = auxConn();
  let j = null, last = '';
  for (let i = 0; i < 2 && !j; i++) {
    const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { kind: 'migrate' },
      body: { model: conn.model, temperature, max_tokens: maxTokens, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
        messages: [{ role: 'system', content: sys }, { role: 'user', content: i ? `${user}\n\n(JSON 하나만, 설명 없이.)` : user }] } });
    last = r.text;
    j = pickJson(r.text);
  }
  if (!j) throw new Error(`AI 답을 읽지 못했어요. 다시 해 주세요.${last ? '' : ' (빈 답)'}`);
  return j;
}

// 플랫폼마다 다른 자리 표시를 숨숨집 매크로로
export function fixMacros(t) {
  return str(t)
    .replace(/\{\{\s*(user|유저)\s*\}\}|\{\s*(user|유저)\s*\}|<\s*(user|유저)\s*>|\[\[\s*(user|유저)\s*\]\]|〈\s*유저\s*〉|《\s*유저\s*》/gi, '{{user}}')
    .replace(/\{\{\s*(char|캐릭터|봇)\s*\}\}|\{\s*(char|캐릭터)\s*\}|<\s*(char|bot)\s*>|\[\[\s*(char|캐릭터)\s*\]\]/gi, '{{char}}');
}

// ---------- 1) 설정 옮기기 ----------
const CARD_SYS = (platform) => `너는 AI 캐릭터 챗 플랫폼 사이의 "이사 도우미"다. 사용자가 ${platform || '다른 플랫폼'}에서 쓰던 캐릭터 설정 글을 통째로 붙여 넣었다.
이 글을 숨숨집(실리태번 카드와 같은 구조)의 칸으로 나눠 JSON 하나로 낸다.
아주 중요한 규칙:
- 글을 고치거나 요약하거나 번역하지 않는다. 원문 문장을 그대로 옮겨 담는다. 칸에 맞게 나누기만 한다. 띄어쓰기·줄바꿈·말투·기호도 그대로.
- 한 문장은 한 칸에만 넣는다. 지어내서 채우지 않는다. 없는 칸은 빈 문자열.
- 유저를 가리키는 자리 표시({user}, <user>, 유저 등)는 {{user}}, 캐릭터 자리는 {{char}}로 바꿔도 된다. 실제 이름은 그대로 둔다.
칸 안내:
- name: 캐릭터 이름 (짧게)
- tagline: 한 줄 소개가 따로 있으면 (120자 이내)
- description: 외형·배경·기본 설정 (캐릭터 본인에 대한 것)
- personality: 성격·말투·습관이 따로 묶여 있으면
- scenario: 지금 상황·시작 배경·유저와의 관계 설정
- user_role: 유저가 맡는 역할 설명이 있으면
- first_mes: 첫 메시지(첫 대사·시작 장면). 여러 개면 첫째만 여기, 나머지는 alternate_greetings
- mes_example: 예시 대화
- system_prompt: 출력 규칙·진행 지침·OOC 지시(문체, 분량, 금지 사항 등 AI에게 주는 명령)
- post_history_instructions: "매 답변 끝에 ~" 처럼 답변 직전에 붙여야 하는 지시가 따로 있으면
- creator_notes: 제작자 메모·소개글·이용 안내 (AI에게 주는 글이 아닌 사람용)
- tags: 태그가 적혀 있으면 배열로
- lore: 세계관·지역·조직·조연 인물·아이템 등 "필요할 때만 꺼내 볼" 설정 덩어리. 각 항목 {"title":"","keys":["떠올릴 낱말",...],"content":"원문 그대로","constant":false}. 세계의 기본 규칙처럼 늘 알아야 하는 것은 constant:true. keys는 그 항목이 나오는 대화에 쓰일 낱말 2~5개 (원문에 나오는 이름·용어).
- leftover: 어느 칸인지 도무지 모르겠는 원문 조각 (그대로)
- notes: 사람이 확인하면 좋을 점 0~4개 (짧게, 한국어). 예: "상태창 양식은 시스템 프롬프트에 넣었어요", "원문에 첫 메시지가 없어요"
JSON 모양:
{"name":"","tagline":"","description":"","personality":"","scenario":"","user_role":"","first_mes":"","alternate_greetings":[],"mes_example":"","system_prompt":"","post_history_instructions":"","creator_notes":"","tags":[],"lore":[],"leftover":"","notes":[]}`;

export function cleanDraft(j) {
  const card = {
    name: str(j.name).trim().slice(0, 80),
    tagline: str(j.tagline).slice(0, 120),
    description: fixMacros(j.description), personality: fixMacros(j.personality), scenario: fixMacros(j.scenario),
    user_role: fixMacros(j.user_role), first_mes: fixMacros(j.first_mes),
    alternate_greetings: arr(j.alternate_greetings).map(fixMacros).filter((x) => x.trim()).slice(0, 20),
    mes_example: fixMacros(j.mes_example), system_prompt: fixMacros(j.system_prompt),
    post_history_instructions: fixMacros(j.post_history_instructions), creator_notes: str(j.creator_notes),
    tags: arr(j.tags).map((t) => str(t).replace(/^#/, '').trim()).filter(Boolean).slice(0, 30)
  };
  const lore = arr(j.lore).map((e) => ({
    title: str(e?.title).slice(0, 120),
    keys: arr(e?.keys).map((k) => str(k).trim()).filter(Boolean).slice(0, 12),
    content: fixMacros(e?.content),
    constant: !!e?.constant
  })).filter((e) => e.content.trim()).slice(0, 200);
  return { card, lore, leftover: str(j.leftover), notes: arr(j.notes).map((n) => str(n).slice(0, 200)).filter(Boolean).slice(0, 6) };
}

// 이미 카드 JSON이면 AI 없이 바로
function tryCardJson(text) {
  try {
    const raw = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const card = normalizeCard(raw);
    const b = raw.data?.character_book || raw.character_book;
    const ents = b ? (Array.isArray(b.entries) ? b.entries : Object.values(b.entries || {})) : [];
    const lore = ents.map(fromExternal).map((e) => ({ title: e.title, keys: e.keys, content: e.content, constant: e.constant })).filter((e) => e.content.trim());
    return { card, lore, leftover: '', notes: ['이미 카드 파일이라서 AI 없이 그대로 읽었어요.'] };
  } catch { return null; }
}

export async function migrateCard({ text, platform }) {
  const t = str(text).trim();
  if (!t) throw new Error('옮길 설정 글을 넣어 주세요.');
  const direct = tryCardJson(t);
  if (direct) return direct;
  if (t.length > MAX_IN) throw new Error(`글이 너무 길어요 (${t.length.toLocaleString()}자). ${MAX_IN.toLocaleString()}자 이하로 나눠서 넣어 주세요.`);
  const j = await ask({ sys: CARD_SYS(platform), user: `# ${platform || '다른 플랫폼'}에서 쓰던 설정\n\n${t}`, maxTokens: Math.min(48000, Math.max(8000, Math.ceil(t.length * 1.6))) });
  const d = cleanDraft(j);
  if (!d.card.name) d.card.name = '이사 온 캐릭터';
  return d;
}

export function saveMigratedCard({ card, lore = [] }) {
  const c = normalizeCard(card || {});
  const id = newId();
  db.prepare('INSERT INTO characters(id, name, card, created_at, updated_at) VALUES(?,?,?,?,?)').run(id, c.name, JSON.stringify(c), now(), now());
  const ents = arr(lore).filter((e) => str(e?.content).trim());
  let book = null;
  if (ents.length) {
    const bid = createBook({ name: `${c.name}의 로어북`, description: '숨숨집 이사센터에서 옮겨 왔어요.' });
    for (const e of ents) insertEntry(bid, { title: e.title, keys: e.keys, content: e.content, constant: !!e.constant, position: 'tail' });
    db.prepare('INSERT OR IGNORE INTO character_lorebooks(character_id, book_id) VALUES(?,?)').run(id, bid);
    book = { id: bid, count: ents.length };
  }
  return { id, name: c.name, lorebook: book };
}

// ---------- 2) 대화 옮기기 ----------
// 파일·붙여 넣은 글을 [{role:'user'|'assistant', content}] 로. 못 나누면 null
export function parseChatLog(text, { userName = '', charName = '' } = {}) {
  const t = str(text).replace(/\r\n?/g, '\n').trim();
  if (!t) return null;
  // 실리태번 .jsonl
  const lines = t.split('\n');
  if (lines.length > 1 && lines[0].trim().startsWith('{')) {
    const objs = [];
    let ok = true;
    for (const l of lines) { if (!l.trim()) continue; try { objs.push(JSON.parse(l)); } catch { ok = false; break; } }
    if (ok && objs.some((o) => 'mes' in o)) {
      return objs.filter((o) => 'mes' in o && !o.is_system && str(o.mes).trim())
        .map((o) => ({ role: o.is_user ? 'user' : 'assistant', content: str(Array.isArray(o.swipes) && o.swipes[o.swipe_id] != null ? o.swipes[o.swipe_id] : o.mes).trim() }));
    }
  }
  // JSON (숨숨집 내보내기, OpenAI 모양 등)
  if (/^[[{]/.test(t)) {
    try {
      const j = JSON.parse(t);
      const list = Array.isArray(j) ? j : arr(j.messages || j.chat || j.history);
      const out = list.map((m) => {
        const content = str(m?.content ?? m?.mes ?? m?.text ?? m?.message).trim();
        const isUser = m?.is_user === true || /^(user|human|유저|나)$/i.test(str(m?.role || m?.who || m?.sender)) || (userName && str(m?.who || m?.name) === userName);
        if (m?.role === 'system') return null;
        return content ? { role: isUser ? 'user' : 'assistant', content } : null;
      }).filter(Boolean);
      if (out.length) return out;
    } catch { /* 글로 읽는다 */ }
  }
  // 글: 말한 사람 표시가 있는 줄로 나눈다
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const uNames = ['{{user}}', 'user', 'User', 'USER', '유저', '나', userName].filter(Boolean);
  const cNames = ['{{char}}', 'char', 'Char', '캐릭터', '봇', charName, ...charName.split(/\s+/).filter((x) => x.length >= 2)].filter(Boolean);
  // 【이름】 / ### 이름 처럼 줄 전체가 이름표인 글(숨숨집 txt·md 내보내기 등)은 적힌 이름을 다 받는다
  const tagged = [...t.matchAll(/^(?:【([^】\n]{1,30})】|###\s+([^·\n]{1,30}?))(?:\s*·.*)?\s*$/gm)].map((m) => (m[1] || m[2]).trim());
  if (tagged.length >= 2) for (const nm of new Set(tagged)) if (!uNames.includes(nm)) cNames.push(nm);
  const all = [...new Set([...uNames, ...cNames])].sort((a, b) => b.length - a.length).map(esc).join('|');
  const head = new RegExp(`^\\s*(?:【(${all})】|###\\s*(${all})(?:\\s*·.*)?$|\\[(${all})\\]\\s*:?|(${all})\\s*[:：])\\s*`);
  const out = [];
  let cur = null;
  for (const l of lines) {
    const m = l.match(head);
    if (m) {
      const who = m[1] || m[2] || m[3] || m[4];
      if (cur) out.push(cur);
      cur = { role: uNames.includes(who) && !cNames.includes(who) ? 'user' : 'assistant', content: l.slice(m[0].length) };
    } else if (cur) cur.content += `\n${l}`;
    else if (l.trim() && !/숨숨집에서 내보냄|^#\s/.test(l) && !(out.length === 0 && tagged.length >= 2)) cur = { role: 'assistant', content: l }; // 표시 전 글(첫 장면)
  }
  if (cur) out.push(cur);
  const clean = out.map((m) => ({ ...m, content: m.content.replace(/\n{3,}/g, '\n\n').trim() })).filter((m) => m.content);
  return clean.some((m) => m.role === 'user') && clean.length >= 2 ? mergeRuns(clean) : null;
}

// 같은 사람이 연달아 말한 건 한 메시지로
function mergeRuns(list) {
  const out = [];
  for (const m of list) {
    const p = out[out.length - 1];
    if (p && p.role === m.role) p.content += `\n\n${m.content}`;
    else out.push({ ...m });
  }
  return out;
}

// 나눠서 자르기 (문단 경계)
function chunks(text, size) {
  const out = [];
  let cur = '';
  for (const p of text.split(/\n{2,}/)) {
    if (cur && cur.length + p.length > size) { out.push(cur); cur = ''; }
    cur += (cur ? '\n\n' : '') + p;
    while (cur.length > size * 1.5) { out.push(cur.slice(0, size)); cur = cur.slice(size); }
  }
  if (cur.trim()) out.push(cur);
  return out;
}

// 표시 없는 글: AI가 누가 한 말인지 나눈다 (글은 그대로)
export async function splitChatAI(text, { userName = '', charName = '' } = {}) {
  const t = str(text).trim();
  if (t.length > 200000) throw new Error('대화가 너무 길어요. 20만 자 이하로 나눠서 넣어 주세요.');
  const sys = `너는 롤플레이 대화 기록을 정리한다. 붙여 넣은 글은 유저(${userName || '유저'})와 캐릭터(${charName || '캐릭터'})가 번갈아 쓴 대화를 복사한 것인데, 누가 쓴 건지 표시가 없다.
원문을 한 글자도 고치지 않고 메시지 단위로 나눈다. 유저 메시지는 보통 짧고 유저 시점, 캐릭터 메시지는 보통 길고 소설처럼 묘사가 많다. 플랫폼 버튼 글자(재생성, 복사, 좋아요 등)나 광고 문구는 버린다.
JSON 하나만: {"m":[{"r":"u","t":"원문"},{"r":"c","t":"원문"}]}  (r: u=유저, c=캐릭터)`;
  const out = [];
  for (const part of chunks(t, 9000)) {
    const j = await ask({ sys, user: part, maxTokens: Math.min(32000, Math.ceil(part.length * 1.7) + 1000), temperature: 0 });
    for (const m of arr(j.m || j.messages)) { const c = str(m?.t ?? m?.content).trim(); if (c) out.push({ role: m?.r === 'u' || m?.role === 'user' ? 'user' : 'assistant', content: c }); }
  }
  if (!out.length) throw new Error('대화를 나누지 못했어요.');
  return mergeRuns(out);
}

// 지금까지 줄거리: 조각마다 요약 → 하나로
export async function storySoFar(messages, { userName = '나', charName = '캐릭터' } = {}) {
  const tx = messages.map((m) => `${m.role === 'user' ? userName : charName}: ${m.content}`).join('\n\n');
  const parts = chunks(tx, 24000);
  const notes = [];
  for (let i = 0; i < parts.length; i++) {
    const j = await ask({ sys: `롤플레이 대화 일부(${i + 1}/${parts.length})를 읽고 일어난 일을 시간 순서대로 요약한다. 인물 이름, 관계 변화, 약속·비밀·복선, 장소 이동을 빠짐없이. 한국어 400~700자. JSON: {"s":"요약"}`, user: parts[i], maxTokens: 4000 });
    notes.push(str(j.s || j.summary));
  }
  const j = await ask({
    sys: `롤플레이를 다른 앱으로 옮겨 이어 쓰려고 한다. 조각 요약들을 합쳐 이어 쓸 사람에게 줄 정리를 만든다. 한국어. JSON 하나만:
{"story":"지금까지의 줄거리, 시간 순서, 800~1400자","now":"맨 마지막 장면의 상황: 장소, 시간대, 누가 무엇을 하던 중인지, 2~3문장","relation":"${charName}와 ${userName}의 지금 관계와 감정 한두 문장","threads":["아직 안 풀린 떡밥·약속 0~5개"]}`,
    user: notes.map((n, i) => `[조각 ${i + 1}]\n${n}`).join('\n\n'), maxTokens: 6000
  });
  return { story: str(j.story).trim(), now: str(j.now).trim(), relation: str(j.relation).trim(), threads: arr(j.threads).map(str).filter(Boolean).slice(0, 6) };
}

export function storyText(st) {
  if (!st) return '';
  return [st.story && `줄거리: ${st.story}`, st.relation && `관계: ${st.relation}`, st.threads?.length && `남은 떡밥: ${st.threads.join(' / ')}`, st.now && `마지막 장면: ${st.now}`].filter(Boolean).join('\n');
}

// 새 대화방에 넣기. story가 있으면 기억(켜져 있으면) 또는 유저노트에 넣는다.
export function saveMigratedChat({ characterId, messages, title = '', personaId = null, story = null, keepGreeting = false }) {
  const c = db.prepare('SELECT id, name, card FROM characters WHERE id = ?').get(characterId);
  if (!c) throw new Error('캐릭터가 없어요.');
  const list = arr(messages).map((m) => ({ role: m?.role === 'user' ? 'user' : 'assistant', content: str(m?.content).trim() })).filter((m) => m.content);
  if (!list.length) throw new Error('넣을 메시지가 없어요.');
  const id = newId();
  const s = getSettings();
  const pid = personaId && db.prepare('SELECT id FROM personas WHERE id = ?').get(personaId) ? personaId : null;
  const tx = db.transaction(() => {
    db.prepare('INSERT INTO chats(id, character_id, title, created_at, updated_at, persona_id) VALUES(?,?,?,?,?,?)').run(id, c.id, str(title).trim().slice(0, 100) || `${c.name} · 이사 온 이야기`, now(), now(), pid);
    let seq = 0;
    const t0 = now() - list.length * 1000;
    if (keepGreeting) {
      const card = JSON.parse(c.card || '{}');
      if (str(card.first_mes).trim()) db.prepare('INSERT INTO messages(id, chat_id, seq, role, swipes, swipe_idx, created_at) VALUES(?,?,?,?,?,?,?)').run(newId(), id, seq++, 'assistant', JSON.stringify([card.first_mes]), 0, t0 - 1000);
    }
    list.forEach((m, i) => db.prepare('INSERT INTO messages(id, chat_id, seq, role, swipes, swipe_idx, created_at) VALUES(?,?,?,?,?,?,?)').run(newId(), id, seq++, m.role, JSON.stringify([m.content]), 0, t0 + i * 1000));
  });
  tx();
  let storyIn = '';
  const text = storyText(story);
  if (text) {
    // 턴 수 (memory.js의 turnsOf와 같은 규칙)
    let turns = 0;
    for (let i = 0; i + 1 < list.length; i++) if (list[i].role === 'user' && list[i + 1].role === 'assistant') { turns++; i++; }
    if (s.mem_enabled && turns >= 2) {
      // 장기 기억 #1로 넣고, 그 아래에 단기 기억 자리를 하나 둬서 옛 대화를 다시 요약하지 않게 한다
      const lid = newId();
      db.transaction(() => {
        db.prepare('INSERT INTO memories(id, chat_id, kind, no, start_turn, end_turn, text, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?)').run(lid, id, 'long', 1, 1, turns, `[이사 온 이야기] ${text}`, now(), now());
        db.prepare('INSERT INTO memories(id, chat_id, kind, no, start_turn, end_turn, text, created_at, updated_at, merged_into) VALUES(?,?,?,?,?,?,?,?,?,?)').run(newId(), id, 'short', 1, 1, turns, `[이사 온 이야기] ${story.now || text.slice(0, 300)}`, now(), now(), lid);
      })();
      storyIn = 'memory';
    } else {
      db.prepare('UPDATE chats SET user_note = ?, user_note_on = 1 WHERE id = ?').run(`[이사 온 이야기 — 다른 곳에서 이어 온 지난 줄거리]\n${text}`.slice(0, 4000), id);
      storyIn = 'note';
    }
  }
  return { id, count: list.length, storyIn };
}
