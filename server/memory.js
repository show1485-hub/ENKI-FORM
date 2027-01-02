// 기억: 단기 기억(몇 턴마다 한 개)과 장기 기억(단기 기억 몇 개마다 한 개), 그리고 직접 쓰는 기억 노트.
//
// "턴" = 내 메시지 하나 + 그 뒤 캐릭터 답변 하나. 첫 인사말은 1턴 앞에 붙여서 정리한다.
// 1~5턴 → 단기 #1, 6~10턴 → 단기 #2, 단기 #1·#2 → 장기 #1 (기본값 기준)
import { db, now, newId, getSettings, settingsFor } from './db.js';
import { complete } from './openrouter.js';
import { resolveAux } from './connections.js';
import { fillMacros } from './prompt.js';

const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

// 채팅 메시지를 턴 단위로 묶는다.
export function turnsOf(chatId) {
  const rows = db.prepare('SELECT role, swipes, swipe_idx FROM messages WHERE chat_id = ? ORDER BY seq').all(chatId)
    .map((r) => ({ role: r.role, content: parse(r.swipes, [''])[r.swipe_idx] ?? '' }));
  const turns = [];
  let pre = []; // 아직 턴이 되지 않은 메시지들 (인사말 등)
  for (let i = 0; i < rows.length; i++) {
    const m = rows[i];
    if (m.role === 'user' && rows[i + 1]?.role === 'assistant' && rows[i + 1].content.trim()) {
      turns.push({ no: turns.length + 1, parts: [...pre, m, rows[i + 1]] });
      pre = [];
      i += 1;
    } else {
      pre.push(m);
    }
  }
  return turns;
}

// 기록 메시지 배열에서 잘려 나간 메시지 수 → 그 안에 완전히 들어간 턴 수
export function turnsInPrefix(history, dropped) {
  let n = 0;
  for (let i = 0; i + 1 < dropped; i++) {
    if (history[i].role === 'user' && history[i + 1].role === 'assistant') { n += 1; i += 1; }
  }
  return n;
}

export function listMemories(chatId) {
  return db.prepare('SELECT * FROM memories WHERE chat_id = ? ORDER BY kind, no').all(chatId);
}

export function listNotes(characterId) {
  return db.prepare('SELECT * FROM notes WHERE character_id = ? ORDER BY created_at').all(characterId).map((n) => ({ ...n, enabled: !!n.enabled }));
}

const estTokens = (s) => Math.ceil(String(s || '').length / 1.6); // 한국어는 대략 글자 1.5~2개에 토큰 1개

// 대화가 되감겨서 없어진 턴의 기억을 지운다.
export function pruneMemories(chatId) {
  const total = turnsOf(chatId).length;
  const gone = db.prepare('SELECT id FROM memories WHERE chat_id = ? AND end_turn > ?').all(chatId, total).map((r) => r.id);
  if (!gone.length) return 0;
  const tx = db.transaction(() => {
    for (const id of gone) {
      db.prepare('UPDATE memories SET merged_into = NULL WHERE merged_into = ?').run(id);
      db.prepare('DELETE FROM memories WHERE id = ?').run(id);
    }
  });
  tx();
  return gone.length;
}

function transcript(parts, { char, user }) {
  return parts.map((m) => `${m.role === 'user' ? user : char}: ${m.content.trim()}`).join('\n\n');
}

async function summarize({ apiKey, settings, guide, len, input, charName, chatId }) {
  const userName = settings.user_name || '나';
  const sys = `${fillMacros(guide, { char: charName, user: userName })}\n\n분량: 한국어 ${len}자 안팎. 제목·머리말·목록 없이 문단 하나로만 써.\n등장인물 이름: ${charName}, ${userName}`;
  const conn = resolveAux(settings.mem_model, db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId));
  // 생각하는 모델은 생각에 토큰을 다 써서 요약이 중간에 잘릴 수 있다 → 생각은 낮게, 칸은 넉넉히.
  // 그래도 잘려서 오면(길이 한도) 칸을 더 키워 한 번 더 부른다.
  const ask = (maxTokens) => complete({
    apiKey: conn.apiKey, base: conn.base, kind: conn.kind,
    receipt: { chatId, kind: 'memory' },
    body: {
      model: conn.model,
      temperature: 0.3,
      max_tokens: maxTokens,
      ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
      messages: [{ role: 'system', content: sys }, { role: 'user', content: input }]
    }
  });
  let { text, finish } = await ask(Math.max(1500, Math.ceil(len * 5)));
  if (finish === 'length' || finish === 'MAX_TOKENS' || (text && text.length < len * 0.35 && !/[.!?。…다요]$/.test(text))) {
    const r2 = await ask(Math.max(4000, Math.ceil(len * 12)));
    if (r2.text && r2.text.length > (text || '').length) text = r2.text;
  }
  if (!text) throw new Error('요약이 비어서 왔어요.');
  return text;
}

const running = new Map(); // chatId → Promise

// 밀린 기억을 차례대로 만든다. 같은 채팅에 대해 동시에 두 번 돌지 않는다.
export function catchUp(chatId, apiKey) {
  if (running.has(chatId)) return running.get(chatId);
  const p = (async () => {
    const made = [];
    await null; // running.set 이 먼저 끝나도록 한 박자 쉰다 (바로 끝나는 경우에도 잠금이 남지 않게)
    try {
      const s = settingsFor(chatId);
      if (!s.mem_enabled) return made;
      const chat = db.prepare('SELECT character_id FROM chats WHERE id = ?').get(chatId);
      if (!chat) return made;
      const charRow = db.prepare('SELECT name FROM characters WHERE id = ?').get(chat.character_id);
      const charName = charRow?.name || '캐릭터';
      const every = Math.max(1, Number(s.mem_short_every) || 5);
      const longEvery = Math.max(2, Number(s.mem_long_every) || 2);
      pruneMemories(chatId);

      // 단기 기억
      for (let guard = 0; guard < 50; guard++) {
        const turns = turnsOf(chatId);
        const last = db.prepare("SELECT MAX(no) AS no, MAX(end_turn) AS e FROM memories WHERE chat_id = ? AND kind = 'short'").get(chatId);
        const nextNo = (last.no || 0) + 1;
        const start = (last.e || 0) + 1;
        const end = start + every - 1;
        if (turns.length < end) break;
        const parts = turns.slice(start - 1, end).flatMap((t) => t.parts);
        const text = await summarize({ apiKey, settings: s, guide: s.mem_short_guide, len: Number(s.mem_short_len) || 150, input: transcript(parts, { char: charName, user: s.user_name || '나' }), charName, chatId });
        db.prepare('INSERT INTO memories(id, chat_id, kind, no, start_turn, end_turn, text, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?)')
          .run(newId(), chatId, 'short', nextNo, start, end, text, now(), now());
        made.push(`단기 #${nextNo}`);
      }

      // 장기 기억: 아직 합쳐지지 않은 단기 기억이 longEvery개 모이면 하나로
      for (let guard = 0; guard < 50; guard++) {
        const free = db.prepare("SELECT * FROM memories WHERE chat_id = ? AND kind = 'short' AND merged_into IS NULL ORDER BY no").all(chatId);
        if (free.length < longEvery) break;
        const group = free.slice(0, longEvery);
        const lastL = db.prepare("SELECT MAX(no) AS no FROM memories WHERE chat_id = ? AND kind = 'long'").get(chatId);
        const no = (lastL.no || 0) + 1;
        const input = group.map((g) => `[단기 기억 #${g.no} · ${g.start_turn}~${g.end_turn}턴]\n${g.text}`).join('\n\n');
        const text = await summarize({ apiKey, settings: s, guide: s.mem_long_guide, len: Number(s.mem_long_len) || 300, input, charName, chatId });
        const id = newId();
        const tx = db.transaction(() => {
          db.prepare('INSERT INTO memories(id, chat_id, kind, no, start_turn, end_turn, text, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?)')
            .run(id, chatId, 'long', no, group[0].start_turn, group[group.length - 1].end_turn, text, now(), now());
          for (const g of group) db.prepare('UPDATE memories SET merged_into = ? WHERE id = ?').run(id, g.id);
        });
        tx();
        made.push(`장기 #${no}`);
      }
    } finally {
      running.delete(chatId);
    }
    return made;
  })();
  running.set(chatId, p);
  return p;
}

export const isRunning = (chatId) => running.has(chatId);

// 기억 하나를 다시 만든다.
export async function redoMemory(id, apiKey) {
  const m = db.prepare('SELECT * FROM memories WHERE id = ?').get(id);
  if (!m) throw new Error('기억이 없어요.');
  const chatId = m.chat_id;
  const s = settingsFor(chatId);
  const chat = db.prepare('SELECT character_id FROM chats WHERE id = ?').get(m.chat_id);
  const charName = db.prepare('SELECT name FROM characters WHERE id = ?').get(chat.character_id)?.name || '캐릭터';
  let text;
  if (m.kind === 'short') {
    const parts = turnsOf(m.chat_id).slice(m.start_turn - 1, m.end_turn).flatMap((t) => t.parts);
    text = await summarize({ apiKey, settings: s, guide: s.mem_short_guide, len: Number(s.mem_short_len) || 150, input: transcript(parts, { char: charName, user: s.user_name || '나' }), charName, chatId });
  } else {
    const group = db.prepare('SELECT * FROM memories WHERE merged_into = ? ORDER BY no').all(m.id);
    const input = group.map((g) => `[단기 기억 #${g.no} · ${g.start_turn}~${g.end_turn}턴]\n${g.text}`).join('\n\n');
    text = await summarize({ apiKey, settings: s, guide: s.mem_long_guide, len: Number(s.mem_long_len) || 300, input, charName, chatId });
  }
  db.prepare('UPDATE memories SET text = ?, edited = 0, updated_at = ? WHERE id = ?').run(text, now(), id);
  return db.prepare('SELECT * FROM memories WHERE id = ?').get(id);
}

// 프롬프트 뒤쪽에 넣을 기억 글. droppedTurns: 기록에서 잘려 나간 턴 수
export function memoryTail({ chatId, characterId, droppedTurns, settings, pickIds = null }) {
  const out = [];
  if (settings.mem_enabled) {
    const all = listMemories(chatId);
    const longs = all.filter((m) => m.kind === 'long');
    const shorts = all.filter((m) => m.kind === 'short' && !m.merged_into);
    // semantic: 임베딩으로 고른 기억만 (못 골랐으면 잘린 부분 기준으로 되돌아감)
    const want = (m) => (settings.mem_inject === 'semantic' && pickIds ? pickIds.has(m.id) : settings.mem_inject === 'always' || m.start_turn <= droppedTurns);
    const L = longs.filter(want);
    const S = shorts.filter(want);
    if (L.length) out.push(`[장기 기억]\n${L.map((m) => `#${m.no} (${m.start_turn}~${m.end_turn}턴) ${m.text}`).join('\n')}`);
    if (S.length) out.push(`[단기 기억]\n${S.map((m) => `#${m.no} (${m.start_turn}~${m.end_turn}턴) ${m.text}`).join('\n')}`);
  }
  const notes = listNotes(characterId).filter((n) => n.enabled);
  if (notes.length) out.push(`[기억 노트]\n${notes.map((n) => `- ${n.title}: ${n.body}`).join('\n')}`);
  return out.length ? [`아래는 지금까지의 이야기 기억이야. 이어 쓸 때 참고하되 그대로 옮겨 적지는 마.\n\n${out.join('\n\n')}`] : [];
}

export function memoryOverview(chatId) {
  const s = getSettings();
  const chat = db.prepare('SELECT character_id FROM chats WHERE id = ?').get(chatId);
  const total = turnsOf(chatId).length;
  const all = listMemories(chatId);
  const every = Math.max(1, Number(s.mem_short_every) || 5);
  const longEvery = Math.max(2, Number(s.mem_long_every) || 2);
  const shortEnd = Math.max(0, ...all.filter((m) => m.kind === 'short').map((m) => m.end_turn));
  const freeShorts = all.filter((m) => m.kind === 'short' && !m.merged_into).length;
  const nextShortNo = all.filter((m) => m.kind === 'short').length + 1;
  const nextLongNo = all.filter((m) => m.kind === 'long').length + 1;
  const doneInShort = Math.min(every, total - shortEnd);
  const notes = listNotes(chat.character_id);
  return {
    turn: total,
    running: isRunning(chatId),
    settings: Object.fromEntries(Object.entries(s).filter(([k]) => k.startsWith('mem_'))),
    next_short: { no: nextShortNo, start: shortEnd + 1, end: shortEnd + every, done: doneInShort, left: Math.max(0, every - doneInShort) },
    next_long: { no: nextLongNo, shorts_done: freeShorts, shorts_needed: longEvery, turns_left: Math.max(0, (longEvery - freeShorts) * every - doneInShort) },
    longs: all.filter((m) => m.kind === 'long').sort((a, b) => b.no - a.no),
    shorts: all.filter((m) => m.kind === 'short').sort((a, b) => b.no - a.no).map((m) => ({ ...m, merged_no: m.merged_into ? all.find((x) => x.id === m.merged_into)?.no : null })),
    notes: notes.map((n) => ({ ...n, tokens: estTokens(n.title + n.body) })),
    character_id: chat.character_id
  };
}
