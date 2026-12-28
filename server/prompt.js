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

export function buildSystemBlock({ settings, card, loreFront = '' }) {
  const m = { char: card.name, user: settings.user_name || '나' };
  const parts = [];
  parts.push(fillMacros(card.system_prompt || settings.system_prompt, m));
  const charLines = [];
  if (card.description) charLines.push(fillMacros(card.description, m));
  if (card.personality) charLines.push(`성격: ${fillMacros(card.personality, m)}`);
  if (card.scenario) charLines.push(`상황: ${fillMacros(card.scenario, m)}`);
  if (charLines.length) parts.push(`# ${card.name}\n${charLines.join('\n\n')}`);
  if (card.user_role) parts.push(`# ${m.user}의 역할\n${fillMacros(card.user_role, m)}`);
  if (loreFront) parts.push(`# 세계관\n${fillMacros(loreFront, m)}`); // 항상 켜진 앞쪽 로어북 (매 턴 같음)
  if (settings.user_persona) parts.push(`# ${m.user}\n${fillMacros(settings.user_persona, m)}`);
  if (card.mes_example) parts.push(`# 대화 예시\n${fillMacros(card.mes_example, m).replace(/<START>/gi, '---')}`);
  return parts.filter(Boolean).join('\n\n').trim();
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
