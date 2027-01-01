// 사칭 토글: OFF면 {{user}}의 말·행동을 쓰지 말라고, ON이면 함께 써도 된다고 마지막에 알려 준다
export function impersonateRule(on, user) {
  return on
    ? `[사칭 ON] 이번 대화에서는 ${user}의 대사·행동·생각도 이야기 흐름에 맞게 함께 써도 된다. ${user}의 말투와 성격은 지금까지 보여 준 모습에 맞춘다.`
    : `[사칭 OFF] ${user}의 대사·행동·생각·감정은 쓰지 않는다. ${user}가 무엇을 할지는 ${user}에게 맡기고, ${user}의 반응을 기다리는 지점에서 답을 멈춘다.`;
}
// 사칭 OFF인데 답이 「유저 이름:」 줄로 유저 대사를 쓰기 시작하면 그 줄부터 잘라 낸다
export function cutImpersonation(text, user) {
  if (!user || !text) return text;
  const n = user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^[ \\t]*(?:\\*\\*)?(?:【${n}】|\\[${n}\\]|${n})(?:\\*\\*)?[ \\t]*[:：]`, 'm');
  const m = re.exec(text);
  return m && m.index > 0 ? text.slice(0, m.index).trimEnd() : text;
}

// 유저노트: 이 대화방에서 유저가 직접 적어 두는 설정·진행 상황. 답변 바로 앞에 붙여 꼭 지키게 한다
export function userNoteRule(chat, user, char) {
  const t = String(chat?.user_note || '').trim();
  if (!t || chat.user_note_on === 0) return '';
  const body = t.replace(/\{\{user\}\}/gi, user).replace(/\{\{char\}\}/gi, char || '');
  return `[유저노트 — 유저(${user})가 이 대화를 위해 직접 적은 설정·진행 상황이다. 이야기와 어긋나지 않게 꼭 지킨다. 본문에 그대로 옮겨 쓰지 않는다]\n${body}`;
}

// 출력량: 정한 글자 수 범위를 맨 끝에 알려 준다. 코드·HTML·마크다운 기호는 세지 않는다
export function lengthRule(s) {
  if (!s?.out_len_on) return '';
  const lo = Math.max(0, Number(s.out_len_min) || 0); const hi = Math.max(lo, Number(s.out_len_max) || 0);
  if (!hi) return '';
  const fmt = (n) => n.toLocaleString('en-US');
  const range = lo && lo !== hi ? `${fmt(lo)}~${fmt(hi)}자` : `약 ${fmt(hi)}자`;
  return `[출력량] 이번 답변의 본문은 ${s.out_len_spaces === false ? '공백 제외' : '공백 포함'} ${range}로 쓴다. JSX·HTML 코드와 마크다운 기호(*, #, > 등)는 글자 수에 넣지 않고, 서술과 대사만 센다. 범위를 채우려고 같은 내용을 되풀이하지 않는다.`;
}
