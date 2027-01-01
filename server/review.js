// 이벤트 카드 · 캐릭터 점검 · 캐릭터 비교
import { complete } from './openrouter.js';
import { pickJson } from './places.js';

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);

async function askJson({ conn, sys, user, maxTokens = 8000, temperature = 0.4, receipt }) {
  let j = null;
  for (let i = 0; i < 2 && !j; i++) {
    const r = await complete({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, receipt,
      body: { model: conn.model, temperature, max_tokens: maxTokens, ...(conn.kind === 'openai' ? {} : { reasoning: { effort: 'low', exclude: true } }),
        messages: [{ role: 'system', content: sys }, { role: 'user', content: i ? `${user}\n\n(JSON 하나만, 설명 없이.)` : user }] } });
    j = pickJson(r.text);
  }
  if (!j) throw new Error('AI 답을 읽지 못했어요. 다시 해 주세요.');
  return j;
}

// 카드를 읽기 좋은 글로 (칸 이름과 함께)
export const CARD_FIELDS = [['name', '이름'], ['tagline', '한 줄 소개'], ['description', '설명'], ['personality', '성격'], ['scenario', '상황'], ['user_role', '유저 역할'],
  ['first_mes', '첫 메시지'], ['mes_example', '예시 대화'], ['system_prompt', '시스템 프롬프트'], ['post_history_instructions', '답변 직전 지시'], ['creator_notes', '제작자 메모']];
export function cardText(card, lore = [], limit = 40000) {
  const parts = CARD_FIELDS.filter(([k]) => String(card[k] || '').trim()).map(([k, l]) => `## ${l} (${k})\n${card[k]}`);
  (card.alternate_greetings || []).forEach((g, i) => String(g).trim() && parts.push(`## 다른 첫 메시지 ${i + 1}\n${g}`));
  if (lore.length) parts.push(`## 로어북 (${lore.length}개)\n${lore.map((e) => `- [${e.title || '제목 없음'}] 키: ${(e.keys || []).join(', ') || '(늘 넣기)'}\n  ${String(e.content).slice(0, 1200)}`).join('\n')}`);
  return parts.join('\n\n').slice(0, limit);
}

// ---------- 🎲 이벤트 카드 ----------
export const EVENT_MOODS = ['아무거나', '설렘', '위기', '미스터리', '일상', '반전', '코믹', '감동'];
export async function makeEvents({ conn, chatId, ctx, mood = '아무거나', wish = '' }) {
  const sys = `너는 롤플레이를 흥미롭게 굴리는 이벤트 작가다. 지금 이야기의 세계관과 흐름에 맞는 "다음 장면에 일어날 수 있는 사건" 카드 3장을 만든다.
- 분위기: ${mood}${wish ? ` / 유저 바람: ${wish}` : ''}
- 세 장은 서로 다른 방향이어야 한다 (하나는 조용하고, 하나는 크고, 하나는 뜻밖이게).
- 세계관과 인물 설정을 깨지 않는다. 유저(${ctx.userName})의 행동·감정은 정하지 않고, 유저가 반응할 거리를 남긴다.
- kind: 설렘|위기|미스터리|일상|반전|코믹|감동 중 하나. size: 1(작은 일)~3(큰 일).
- ooc: 이 사건을 일으키도록 AI에게 줄 지시 한두 문장 ("(OOC: …)" 형식).
- 한국어. JSON 하나만: {"cards":[{"title":"15자 안쪽","kind":"","size":1,"desc":"무슨 일이 일어나는지 2~3문장","hook":"유저가 고를 수 있는 반응 한 줄","ooc":"(OOC: …)"}]}`;
  const user = `# 등장인물\n${ctx.cast.map((c) => `- ${c.name}: ${c.brief.slice(0, 900)}`).join('\n')}\n${ctx.lore ? `# 세계관\n${ctx.lore.slice(0, 2500)}\n` : ''}${ctx.memories ? `# 지난 줄거리\n${ctx.memories.slice(0, 2000)}\n` : ''}# 최근 장면\n${ctx.recent.slice(-6000)}`;
  const j = await askJson({ conn, sys, user, maxTokens: 5000, temperature: 0.95, receipt: { chatId, kind: 'events' } });
  const cards = arr(j.cards, 4).map((c) => ({
    title: clip(c?.title, 40), kind: clip(c?.kind, 10) || '일상', size: Math.max(1, Math.min(3, Math.round(Number(c?.size) || 1))),
    desc: clip(c?.desc, 400), hook: clip(c?.hook, 150), ooc: clip(c?.ooc, 500)
  })).filter((c) => c.title && c.desc);
  for (const c of cards) if (!/^\(?\s*OOC/i.test(c.ooc)) c.ooc = `(OOC: 다음 장면에서 이런 일이 일어난다 — ${c.title}: ${c.desc})`;
  if (!cards.length) throw new Error('이벤트 카드를 만들지 못했어요. 다시 해 주세요.');
  return cards;
}

// ---------- 🔍 캐릭터 점검 ----------
export async function checkCard({ conn, card, lore }) {
  const sys = `너는 AI 캐릭터 챗봇 카드를 검수하는 베테랑 제작자다. 카드를 읽고 실제 플레이에서 문제가 될 곳을 찾아 고칠 방향을 준다. 칭찬으로 채우지 말고 실질적인 문제를 짚는다.
살펴볼 것:
- conflict 설정 충돌: 칸끼리 서로 어긋나는 나이·관계·성격·사실
- ooc 캐붕 위험: 성격과 말투 예시가 안 맞음, 모호해서 AI가 제멋대로 해석할 곳, 너무 극단적이라 한 가지 반응만 반복할 곳
- impersonate 유저 사칭 유발: 첫 메시지·예시 대화·지시에서 유저의 대사·행동·감정을 대신 쓰는 부분, 유저 반응을 정해 버리는 문장
- waste 토큰 낭비: 같은 말 되풀이, 프롬프트에 필요 없는 사람용 설명, 로어북으로 빼면 좋을 긴 설정
- missing 빠진 것: 있으면 플레이가 훨씬 나아질 정보 (말투 예시, 관계 설정, 첫 장면 등)
- format 형식: 매크로({{user}}/{{char}}) 잘못 씀, 시점·인칭이 칸마다 다름
각 문제: {"kind":"conflict|ooc|impersonate|waste|missing|format","level":1~3 (3이 심각),"field":"칸 이름(영문 키, 로어북이면 lore)","quote":"문제 되는 원문 그대로 80자 안쪽 (없으면 빈칸)","problem":"무엇이 왜 문제인지 한두 문장","fix":"고칠 방향 또는 바꿔 넣을 문장"}
그리고 score(0~100, 바로 플레이할 만한 정도), summary(전체 총평 2~3문장), good(잘된 점 1~3개, 짧게).
문제는 중요한 것부터 최대 12개. 한국어. JSON 하나만:
{"score":0,"summary":"","good":[],"issues":[]}`;
  const j = await askJson({ conn, sys, user: cardText(card, lore), maxTokens: 10000, temperature: 0.2, receipt: { kind: 'check' } });
  const KINDS = ['conflict', 'ooc', 'impersonate', 'waste', 'missing', 'format'];
  return {
    score: Math.max(0, Math.min(100, Math.round(Number(j.score) || 0))),
    summary: clip(j.summary, 600),
    good: arr(j.good, 4).map((x) => clip(x, 150)).filter(Boolean),
    issues: arr(j.issues, 15).map((x) => ({
      kind: KINDS.includes(x?.kind) ? x.kind : 'missing', level: Math.max(1, Math.min(3, Math.round(Number(x?.level) || 1))),
      field: clip(x?.field, 40), quote: clip(x?.quote, 160), problem: clip(x?.problem, 500), fix: String(x?.fix || '').trim().slice(0, 1500)
    })).filter((x) => x.problem).sort((a, b) => b.level - a.level)
  };
}

// 칸별 분량 (대략 토큰: 한글 1자 ≈ 1토큰, 영어는 4자 ≈ 1토큰)
export function cardStats(card, lore = []) {
  const tok = (s) => { const t = String(s || ''); const ko = (t.match(/[가-힣ㄱ-ㅎㅏ-ㅣ一-龥ぁ-んァ-ン]/g) || []).length; return Math.round(ko + (t.length - ko) / 4); };
  const rows = CARD_FIELDS.map(([k, l]) => ({ key: k, label: l, chars: String(card[k] || '').length, tokens: tok(card[k]) })).filter((r) => r.chars);
  const alts = (card.alternate_greetings || []).join('\n');
  if (alts) rows.push({ key: 'alternate_greetings', label: '다른 첫 메시지', chars: alts.length, tokens: tok(alts) });
  const always = lore.filter((e) => e.constant).map((e) => e.content).join('\n');
  const sometimes = lore.filter((e) => !e.constant).map((e) => e.content).join('\n');
  if (always) rows.push({ key: 'lore_const', label: '로어북 (늘 넣기)', chars: always.length, tokens: tok(always) });
  if (sometimes) rows.push({ key: 'lore_keys', label: '로어북 (키워드)', chars: sometimes.length, tokens: tok(sometimes) });
  const base = rows.filter((r) => !['creator_notes', 'alternate_greetings', 'lore_keys', 'first_mes'].includes(r.key)).reduce((a, r) => a + r.tokens, 0);
  return { rows, base };
}

// ---------- ⚖️ 캐릭터 비교 ----------
export async function compareCards({ conn, a, b }) {
  const sys = `너는 AI 캐릭터 챗봇 카드 두 개를 나란히 비교하는 분석가다. 제작자가 "둘이 뭐가 다르지? 겹치지 않나?"를 알고 싶어 한다.
- aspects: 비교 항목 6~9개. 꼭 넣을 것: 성격, 말투, 유저와의 관계, 세계관·배경, 분위기·장르, 감정선(어떻게 마음이 움직이는지), 플레이 느낌(유저가 할 일). 필요하면 외모, 갈등 요소 등을 더한다. 각 항목 {"label","a":"A 쪽 한두 문장","b":"B 쪽 한두 문장","same":둘이 거의 같으면 true}
- overlap: 겹치는 점 0~4개 (캐릭터가 비슷하게 느껴질 위험)
- diff: 가장 큰 차이 2~4개
- pick: {"a":"A가 더 맞는 플레이·기분","b":"B가 더 맞는 플레이·기분"}
- advice: 둘을 더 또렷하게 나누려면 어떻게 손보면 좋을지 1~3개
- summary: 한두 문장 총평
카드에 없는 건 지어내지 말고 "카드에 없음"이라고 적는다. 한국어. JSON 하나만:
{"summary":"","aspects":[],"overlap":[],"diff":[],"pick":{"a":"","b":""},"advice":[]}`;
  const user = `# A: ${a.card.name}\n${cardText(a.card, a.lore, 18000)}\n\n# B: ${b.card.name}\n${cardText(b.card, b.lore, 18000)}`;
  const j = await askJson({ conn, sys, user, maxTokens: 8000, temperature: 0.3, receipt: { kind: 'compare' } });
  return {
    a: a.card.name, b: b.card.name,
    summary: clip(j.summary, 500),
    aspects: arr(j.aspects, 12).map((x) => ({ label: clip(x?.label, 30), a: clip(x?.a, 400), b: clip(x?.b, 400), same: !!x?.same })).filter((x) => x.label),
    overlap: arr(j.overlap, 5).map((x) => clip(x, 200)).filter(Boolean),
    diff: arr(j.diff, 5).map((x) => clip(x, 200)).filter(Boolean),
    pick: { a: clip(j.pick?.a, 300), b: clip(j.pick?.b, 300) },
    advice: arr(j.advice, 4).map((x) => clip(x, 300)).filter(Boolean)
  };
}
