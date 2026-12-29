// 캐시 친화 프롬프트 조립기
//
// Gemini 같은 암시적 캐싱은 "앞부분이 바이트 단위로 똑같을 때"만 적중한다.
// 그래서 이 조립기는 세 가지를 지킨다.
//   1) 맨 앞 시스템 블록은 캐릭터·설정이 바뀌지 않는 한 매번 똑같은 글자로 만든다. (시간, 랜덤 값 없음)
//   2) 바뀌는 내용(기록 뒤 지침, 앞으로 넣을 기억 요약 등)은 마지막 사용자 메시지 안에만 붙인다.
//      시스템 메시지를 중간에 끼우면 일부 공급자가 맨 앞 시스템 지시문에 합쳐 버려서 캐시가 깨진다.
//   3) 기록이 길어져 잘라야 할 때는 한 개씩이 아니라 trim_chunk 개씩 묶어서 자른다.
//      한 개씩 자르면 매 턴 앞부분이 밀려서 캐시가 매번 깨지기 때문이다.

export function fillMacros(text, { char, user }) {
  return String(text || '')
    .replace(/\{\{\s*char\s*\}\}/gi, char)
    .replace(/\{\{\s*user\s*\}\}/gi, user)
    .replace(/<BOT>/g, char)
    .replace(/<USER>/g, user);
}

const DEFAULT_BLOCKS = ['system', 'style', 'char', 'user_role', 'lore', 'persona', 'examples'].map((id) => ({ id, on: true }));

// 문체 설정 → 지시문. 고른 것만 문장으로 바꾼다 (매번 같은 글자라 캐시 안전)
export function styleText(st, m) {
  if (!st || !st.on) return '';
  const L = [];
  const pov = { third: `3인칭 시점으로 쓴다. ${m.char}을(를) 이름이나 그/그녀로 부른다.`, first: `${m.char}의 1인칭 시점("나")으로 쓴다.`, second: `${m.user}을(를) "너/당신"으로 부르는 2인칭 시점으로 쓴다.` }[st.pov];
  if (pov) L.push(pov);
  const tense = { past: '지문은 과거형으로 쓴다.', present: '지문은 현재형으로 쓴다.' }[st.tense];
  if (tense) L.push(tense);
  const quote = { double: '대사는 큰따옴표("…")로 감싼다.', corner: '대사는 낫표(「…」)로 감싼다.', dash: '대사는 줄표(―)로 시작한다.' }[st.quote];
  if (quote) L.push(quote);
  const action = { star: '행동·속마음 묘사는 *별표*로 감싼다.', plain: '행동 묘사는 별표 없이 일반 문장으로 쓴다.' }[st.action];
  if (action) L.push(action);
  const len = { short: '한 번에 1~2문단으로 짧게 쓴다.', medium: '한 번에 3~5문단 정도로 쓴다.', long: '한 번에 6문단 이상, 장면을 충분히 풀어서 쓴다.' }[st.length];
  if (len) L.push(len);
  const bal = { dialogue: '대사 위주로, 묘사는 꼭 필요한 만큼만.', balanced: '대사와 묘사를 고르게 섞는다.', prose: '묘사와 분위기 위주로, 대사는 아껴 쓴다.' }[st.balance];
  if (bal) L.push(bal);
  if (Array.isArray(st.tones) && st.tones.length) L.push(`분위기: ${st.tones.join(', ')}.`);
  if (st.avoid) L.push(`피할 표현: ${fillMacros(st.avoid, m)}`);
  if (st.extra) L.push(fillMacros(st.extra, m));
  let out = L.length ? `# 문체\n${L.map((x) => `- ${x}`).join('\n')}` : '';
  if (st.sample) out += `${out ? '\n' : '# 문체\n'}아래 문단의 문체를 따른다 (내용은 따라 하지 않는다):\n---\n${fillMacros(st.sample, m)}\n---`;
  return out;
}

// 앞쪽 시스템 블록. settings.prompt_blocks 순서대로, 꺼진 블록은 빼고 이어 붙인다.
// 내가 만든 블록(custom_blocks, where='front')은 prompt_blocks 안에 'custom:<id>' 로 자리를 잡는다.
export function buildSystemBlock({ settings, card, loreFront = '' }) {
  const m = { char: card.name, user: settings.user_name || '나' };
  const custom = new Map((settings.custom_blocks || []).map((b) => [`custom:${b.id}`, b]));
  const make = {
    system: () => fillMacros(card.system_prompt || settings.system_prompt, m),
    style: () => styleText(settings.style, m),
    nsfw: () => (settings.nsfw_prompt ? fillMacros(settings.nsfw_prompt, m) : ''),
    char: () => {
      const lines = [];
      if (card.description) lines.push(fillMacros(card.description, m));
      if (card.personality) lines.push(`성격: ${fillMacros(card.personality, m)}`);
      if (card.scenario) lines.push(`상황: ${fillMacros(card.scenario, m)}`);
      return lines.length ? `# ${card.name}\n${lines.join('\n\n')}` : '';
    },
    user_role: () => (card.user_role ? `# ${m.user}의 역할\n${fillMacros(card.user_role, m)}` : ''),
    lore: () => (loreFront ? `# 세계관\n${fillMacros(loreFront, m)}` : ''), // 항상 켜진 앞쪽 로어북 (매 턴 같음)
    persona: () => (settings.user_persona ? `# ${m.user}\n${fillMacros(settings.user_persona, m)}` : ''),
    examples: () => (card.mes_example ? `# 대화 예시\n${fillMacros(card.mes_example, m).replace(/<START>/gi, '---')}` : '')
  };
  let order = Array.isArray(settings.prompt_blocks) && settings.prompt_blocks.length ? settings.prompt_blocks : DEFAULT_BLOCKS;
  if (!order.some((b) => b.id === 'nsfw')) { const i = order.findIndex((b) => b.id === 'system'); order = [...order.slice(0, i + 1), { id: 'nsfw', on: true }, ...order.slice(i + 1)]; }
  if (!order.some((b) => b.id === 'style')) { const i = order.findIndex((b) => b.id === 'system'); order = [...order.slice(0, i + 1), { id: 'style', on: true }, ...order.slice(i + 1)]; }
  const parts = [];
  for (const b of order) {
    if (b.on === false) continue;
    if (make[b.id]) parts.push(make[b.id]());
    else if (custom.has(b.id)) {
      const c = custom.get(b.id);
      if (c.on !== false && (c.where || 'front') === 'front' && c.content) parts.push(fillMacros(c.content, m));
    }
  }
  return parts.filter(Boolean).join('\n\n').trim();
}

// 뒤쪽(마지막 내 메시지 안)에 붙일 내가 만든 블록
export function customTail(settings, m) {
  return (settings.custom_blocks || []).filter((b) => b.on !== false && b.where === 'tail' && b.content).map((b) => fillMacros(b.content, m));
}

// 정규식 스크립트: target = 'input' | 'output' | 'display'
export function applyRegex(text, scripts, target) {
  let out = String(text ?? '');
  for (const sc of scripts || []) {
    if (sc.on === false || !sc.find || !(sc.targets || []).includes(target)) continue;
    try { out = out.replace(new RegExp(sc.find, (sc.flags || 'g').replace(/[^gimsuy]/g, '')), sc.replace ?? ''); } catch { /* 잘못된 식은 건너뛴다 */ }
  }
  return out;
}

// 샘플러·추론·공급자 옵션. 기본값은 요청에 넣지 않는다.
export function samplerBody(s) {
  const b = {};
  const num = (k, def) => { const v = Number(s[k]); if (Number.isFinite(v) && v !== def) b[k] = v; };
  num('top_p', 1); num('top_k', 0); num('min_p', 0); num('top_a', 0);
  num('frequency_penalty', 0); num('presence_penalty', 0); num('repetition_penalty', 1);
  if (String(s.seed ?? '').trim() !== '' && Number.isFinite(Number(s.seed))) b.seed = Number(s.seed);
  const stop = (Array.isArray(s.stop) ? s.stop : []).map((x) => String(x)).filter((x) => x.length).slice(0, 4);
  if (stop.length) b.stop = stop;
  const rmax = Number(s.reasoning_max_tokens) || 0;
  if (rmax > 0) b.reasoning = { max_tokens: rmax, exclude: s.reasoning_exclude !== false };
  else if (s.reasoning_effort) b.reasoning = { effort: s.reasoning_effort, exclude: s.reasoning_exclude !== false };
  else if (s.reasoning_exclude === false) b.reasoning = { exclude: false }; // 생각 과정을 받아서 보여 주기
  const prov = {};
  const order = (Array.isArray(s.provider_order) ? s.provider_order : []).map((x) => String(x).trim()).filter(Boolean);
  if (order.length) prov.order = order;
  if (s.provider_fallbacks === false) prov.allow_fallbacks = false;
  if (s.provider_sort) prov.sort = s.provider_sort;
  if (s.provider_data_collection === 'deny') prov.data_collection = 'deny';
  const ign = (Array.isArray(s.provider_ignore) ? s.provider_ignore : []).map((x) => String(x).trim()).filter(Boolean);
  if (ign.length) prov.ignore = ign;
  const qz = (Array.isArray(s.provider_quantizations) ? s.provider_quantizations : []).filter(Boolean);
  if (qz.length) prov.quantizations = qz;
  if (Object.keys(prov).length) b.provider = prov;
  return b;
}

// 기록을 묶음 단위로 자른다. 잘라낼 개수를 trim_chunk의 배수로 올림해서
// 여러 턴 동안 같은 지점부터 시작하게 만든다.
export function trimHistory(history, { budgetChars, chunk }) {
  const size = (m) => m.content.length + 16;
  let total = history.reduce((a, m) => a + size(m), 0);
  if (total <= budgetChars) return { kept: history, dropped: 0 };
  let need = 0;
  while (need < history.length - 1 && total > budgetChars) {
    total -= size(history[need]);
    need += 1;
  }
  const step = Math.max(1, chunk | 0);
  let dropped = Math.ceil(need / step) * step;
  dropped = Math.min(dropped, history.length - 1); // 마지막 메시지는 언제나 남긴다
  return { kept: history.slice(dropped), dropped };
}

// tail: 마지막 사용자 메시지에 붙일 가변 지침 문자열 배열,
//       또는 (잘린 메시지 수) => 배열 함수 (잘린 부분에 맞춰 기억을 고를 때)
// finalText: <지침> 뒤, 마지막 사용자 메시지 맨 끝에 붙일 글 (채팅 명령어 지시처럼 모델이 마지막에 읽어야 하는 것)
export function buildMessages({ settings, card, history, tail = [], finalText = '', loreFront = '' }) {
  const m = { char: card.name, user: settings.user_name || '나' };
  const system = buildSystemBlock({ settings, card, loreFront });
  const { kept, dropped } = trimHistory(history, {
    budgetChars: Number(settings.context_chars) || 60000,
    chunk: Number(settings.trim_chunk) || 20
  });

  const msgs = [{ role: 'system', content: system }];
  // 일부 모델(Gemini 등)은 첫 대화 메시지가 사용자여야 한다. 항상 같은 글자로 넣어 캐시를 지킨다.
  if (kept.length && kept[0].role !== 'user') msgs.push({ role: 'user', content: '(이야기 시작)' });
  for (const h of kept) msgs.push({ role: h.role, content: h.content });

  const extra = [...(typeof tail === 'function' ? tail(dropped) : tail)];
  if (card.post_history_instructions) extra.push(fillMacros(card.post_history_instructions, m));
  extra.push(...customTail(settings, m));
  // 마지막 지침 칸: 언제나 맨 끝 (모델이 가장 마지막에 읽음)
  if (settings.jailbreak_on !== false && settings.jailbreak_prompt) extra.push(fillMacros(settings.jailbreak_prompt, m));
  const extraText = extra.map((s) => String(s || '').trim()).filter(Boolean).join('\n\n');

  if (extraText || finalText) {
    // 마지막 사용자 메시지를 찾아 그 안에만 붙인다.
    for (let i = msgs.length - 1; i > 0; i--) {
      if (msgs[i].role === 'user') {
        let content = msgs[i].content;
        if (extraText) content += `\n\n<지침>\n${extraText}\n</지침>`;
        if (finalText) content += `\n\n${finalText}`;
        msgs[i] = { role: 'user', content };
        break;
      }
    }
  }
  return { messages: msgs, dropped };
}
