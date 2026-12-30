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
