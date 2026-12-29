// JSX 컴포넌트 AI 제작: 설명을 받아 컴포넌트(이름·블록 이름·명령어·형식 지시·예시·코드)를 만든다.
import { complete } from './openrouter.js';

const RULES = `You build UI components for SUMSUM HOUSE's JSX runner (an AI roleplay chat app).
How a component works:
- The chat model writes a fenced block \`\`\`<tag> ... \`\`\` in its reply. The block text is given to your code as the global string RAW.
- Your code runs in a sandboxed iframe. Define \`function App() { ... }\` and return JSX. React is a global (React.useState, React.useEffect...). No imports, no external URLs, no fetch.
- Helpers already defined for you: parse(RAW) -> { meta, secs } where "#key value" lines go to meta, "#rooms"/"#open name" start sections, other lines are rows split by "|"; Avatar({name,size}); Phone({children}) (a 560px phone frame); Scroll({bottom,style,children}); hue(name) -> pastel color. You may ignore them and parse RAW yourself.
- Optional async host API (use inside useEffect/handlers only): lumi.get(key)/lumi.set(key,val) per chat, lumi.getGlobal/setGlobal shared, lumi.messages(n), lumi.chat(), lumi.onChange(cb) returns unsubscribe.
- Background is transparent: draw your own card. Use inline styles only. Keep it readable on light and dark pages (give the card its own background and text color). Font: inherit. Mobile width ~360px: fluid widths, no fixed width over 380px.
- Never crash on partial RAW (the reply streams in): guard every field.
- Korean UI text.
Output ONLY one JSON object, no markdown fence, with keys:
"name" (Korean, short), "tag" (lowercase a-z0-9_-, starts with a letter, max 30, not one of: jsx, tsx, react, kakao, kakaopeek, boggle, bogglelog unless replacing it was asked),
"command" (optional chat command starting with "!", Korean is fine, or ""),
"instruction" (English instruction telling the chat model exactly how to fill the block for this command; may use {arg} for the command argument; describe the exact line format),
"sample" (example block text in that format, Korean),
"code" (the JSX source).`;

function pickJson(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = t.indexOf('{'); const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('AI가 컴포넌트 JSON을 돌려주지 않았어요. 다시 해 주세요.');
  return JSON.parse(t.slice(a, b + 1));
}

export async function generateComponent({ conn, description, base, characterName, chatId }) {
  const user = base
    ? `Modify this existing component as requested. Keep the same tag unless asked. Return the full updated component.\nRequest (Korean): ${description}\n\nCurrent component JSON:\n${JSON.stringify(base)}`
    : `Character in this chat: ${characterName || '(unknown)'}\nMake a new component for this request (Korean): ${description}`;
  const { text } = await complete({
    apiKey: conn.apiKey, base: conn.base, kind: conn.kind,
    receipt: { chatId: chatId || null, kind: 'jsx' },
    body: { model: conn.model, temperature: 0.4, max_tokens: 8000, messages: [{ role: 'system', content: RULES }, { role: 'user', content: user }] }
  });
  const j = pickJson(text);
  if (!j.code || !/function\s+App\s*\(/.test(j.code)) throw new Error('만들어진 코드에 function App 이 없어요. 다시 해 주세요.');
  return {
    name: String(j.name || '').slice(0, 60),
    tag: String(j.tag || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').replace(/^[^a-z]+/, '').slice(0, 30) || 'ui',
    command: String(j.command || '').trim().slice(0, 40),
    instruction: String(j.instruction || '').slice(0, 6000),
    sample: String(j.sample || '').slice(0, 6000),
    code: String(j.code).slice(0, 60000)
  };
}
