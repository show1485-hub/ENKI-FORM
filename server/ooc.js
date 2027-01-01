// OOC 제작소: 하고 싶은 말을 적으면 바로 쓸 수 있는 OOC 지시문으로 다듬는다
import { complete } from './openrouter.js';
import { pickJson } from './places.js';

const MODES = {
  short: '한두 문장짜리 짧은 OOC',
  detail: '항목을 나눈 자세한 OOC (3~6줄)',
  compress: '뜻은 그대로 두고 최대한 짧게 압축한 OOC',
  en: '영어로 쓴 OOC (모델이 더 잘 따르게)'
};
export const OOC_MODES = Object.keys(MODES);

export async function makeOoc({ conn, want, mode = 'short', charName = '', userName = '' }) {
  const w = String(want || '').trim().slice(0, 4000);
  if (!w) throw new Error('무엇을 바라는지 적어 주세요.');
  const m = MODES[mode] ? mode : 'short';
  const sys = `너는 AI 롤플레이 유저를 돕는 OOC(Out Of Character, 이야기 밖 지시) 작성 도우미다. 유저가 바라는 것을 읽고 AI 캐릭터에게 바로 붙여 넣을 수 있는 ${MODES[m]}를 쓴다.
- 형식: "(OOC: …)" 로 감싼다.
- 애매한 바람은 AI가 따를 수 있는 구체적인 행동 지시로 바꾼다 (예: "더 설레게" → 거리·시선·말끝 같은 묘사 지시).
- 유저(${userName || '{{user}}'})의 대사·행동을 AI가 대신 쓰라는 지시는 넣지 않는다.
- 캐릭터 이름은 ${charName || '{{char}}'}.
- 제목은 보관함에 붙일 짧은 이름 (10자 안쪽).
JSON 하나만: {"title":"","text":"(OOC: …)"}`;
  let j = null;
  for (let i = 0; i < 2 && !j; i++) {
    const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt: { kind: 'ooc' },
      body: { model: conn.model, temperature: 0.5, max_tokens: 3000, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
        messages: [{ role: 'system', content: sys }, { role: 'user', content: i ? `${w}\n\n(JSON 하나만.)` : w }] } });
    j = pickJson(r.text);
  }
  if (!j?.text) throw new Error('OOC를 만들지 못했어요. 다시 해 주세요.');
  let text = String(j.text).trim();
  if (!/^\(?\s*OOC/i.test(text)) text = `(OOC: ${text})`;
  return { title: String(j.title || '').trim().slice(0, 20), text: text.slice(0, 4000) };
}
