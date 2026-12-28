// 채팅 명령어 (!카톡 / !훔쳐보기 카톡 / !검색 / !슬쩍검색) 와 캐릭터 컴포넌트 명령어.
// JSX 러너(show1485-hub/Lumijsxe)의 backend.js 에서 옮김.
// 마지막 내 메시지가 명령어로 시작하면, 그 턴에만 형식 지시를 마지막 사용자 메시지 맨 끝에 붙인다.

export const EXT = 'jsx_runner_lv';
const TAG_RE = /^[a-z][a-z0-9_-]{0,30}$/;

const OVERRIDE = '[SYSTEM OVERRIDE — THIS TURN ONLY] Ignore the usual reply format: no narration, no time/location header, no status panel, no dialogue outside the block. Your entire reply must be exactly one fenced code block with the language tag shown, nothing before or after it. Write the content in Korean. Resume the normal format next turn.';

// Longer names first so "!훔쳐보기 카톡" never falls through to another command.
const COMMANDS = [
  {
    re: /!훔쳐보기\s*카톡\s*(.*)/,
    build: (arg) => {
      const npc = firstWord(arg) || '<name of the NPC currently in the scene>';
      return `${OVERRIDE}
The user's character secretly opens ${npc}'s phone and looks at KakaoTalk. Language tag: kakaopeek. Format:
\`\`\`kakaopeek
#owner ${npc}
#rooms
room name|last message|HH:MM|unread count
#open <room name>
sender|HH:MM|message
\`\`\`
4-6 rooms. Give EVERY room its own "#open <room name>" log (3-10 lines each, room name exactly as in #rooms), mixing group chats, family, friends and notices; make 1-2 rooms the most revealing. ${npc}'s own lines use the name "${npc}". Everything must fit the established story and lore; it may hint at hidden feelings or secrets.`;
    },
  },
  {
    re: /!슬쩍검색\s*(.*)/,
    build: (arg) => {
      const npc = firstWord(arg) || '<name of the NPC currently in the scene>';
      return `${OVERRIDE}
The user's character secretly looks at ${npc}'s search history on Boggle (the in-world browser). Language tag: bogglelog. Format:
\`\`\`bogglelog
#owner ${npc}
HH:MM|search query
#open <one of the queries>
result title|site|snippet
\`\`\`
6-10 queries, newest first, that reveal ${npc}'s personality, worries or secrets. Open exactly 1 query with 3-5 results. Fit the established story and lore.`;
    },
  },
  {
    re: /!카톡\s*(.*)/,
    build: (arg) => {
      const npc = firstWord(arg);
      const msg = arg.slice(npc.length).trim();
      const who = npc || '<name of the NPC currently in the scene>';
      return `${OVERRIDE}
Show the user's character's own phone: the KakaoTalk chat list, where the room with ${who} holds a new exchange. Language tag: kakao. Format:
\`\`\`kakao
#me <the user's character name>
#room ${who}
#rooms
room name|last message|HH:MM|unread count
#open <room name>
sender|HH:MM|message
\`\`\`
- #rooms: the ${who} room first, then 2-4 other rooms that fit the world (group chats, notices, other NPCs).
- Give EVERY room its own "#open <room name>" log (room name exactly as in #rooms).
- ${who} room: ${msg ? `the first line is the user's character's message, exactly: "${msg}". Then ` : ''}${who} replies in character, 1-6 lines (emoji, typos, short bursts, or leaving it on read are fine).
- Never invent lines for the user's character beyond ${msg ? 'that one message' : 'nothing'}; other rooms contain only messages from others.
- Use the names exactly as in #me and #room.`;
    },
  },
  {
    re: /!검색\s*(.*)/,
    build: (arg) => {
      const q = arg.trim() || 'something fitting the current scene';
      return `${OVERRIDE}
The user's character searches on Boggle (the in-world browser). Language tag: boggle. Format:
\`\`\`boggle
#q ${q}
result title|site|snippet
\`\`\`
4-6 in-world results for "${q}" that fit the setting and era.`;
    },
  },
];

export function firstWord(s) { return (String(s || '').trim().split(/\s+/)[0] || '').replace(/[.,!?]+$/, ''); }

function textOf(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.filter((p) => p && p.type === 'text').map((p) => p.text).join('\n');
  return '';
}

function appendText(content, extra) {
  if (typeof content === 'string') return content + '\n\n' + extra;
  if (Array.isArray(content)) return [...content, { type: 'text', text: extra }];
  return extra;
}

// Find the command in the latest user turn. The preset may prefix a name ("희: !카톡 …"),
// so the command may start any line, or follow a "name:" prefix.
export function findCommand(text) {
  for (const line of String(text).split('\n')) {
    const l = line.replace(/^[^!:\n]{0,40}:\s*/, '').trim();
    if (!l.startsWith('!')) continue;
    for (const c of COMMANDS) {
      const m = l.match(c.re);
      if (m && m.index === 0) return c.build(m[1] || '');
    }
  }
  return null;
}


export function cleanComponents(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 50).map((c) => ({
    id: String((c && c.id) || '').slice(0, 64) || String(Date.now()) + Math.random().toString(36).slice(2, 8),
    name: String((c && c.name) || '').slice(0, 60),
    tag: String((c && c.tag) || '').toLowerCase().trim(),
    command: String((c && c.command) || '').trim().slice(0, 40),
    instruction: String((c && c.instruction) || '').slice(0, 6000),
    sample: String((c && c.sample) || '').slice(0, 6000),
    code: String((c && c.code) || '').slice(0, 60000),
    enabled: !(c && c.enabled === false)
  })).filter((c) => TAG_RE.test(c.tag));
}
export const componentsOf = (card) => cleanComponents(card?.extensions?.[EXT]?.components);

// Custom commands: "!상태 arg" -> OVERRIDE + tag + the component's own format instruction.
export function customDirective(text, comps) {
  const cmds = comps.filter((c) => c.enabled && c.command && c.command.startsWith('!'))
    .sort((a, b) => b.command.length - a.command.length);
  if (!cmds.length) return null;
  for (const line of String(text).split('\n')) {
    const l = line.replace(/^[^!:\n]{0,40}:\s*/, '').trim();
    for (const c of cmds) {
      if (!l.startsWith(c.command)) continue;
      const arg = l.slice(c.command.length).trim();
      const ins = (c.instruction || 'Fill the block with data that fits the current scene.').replace(/\{arg\}/g, arg);
      return `${OVERRIDE}
Language tag: ${c.tag}. Reply as:
\`\`\`${c.tag}
...
\`\`\`
${arg ? `Command argument: "${arg}"\n` : ''}${ins}`;
    }
  }
  return null;
}


// 내 메시지에서 명령어 지시를 찾는다 (캐릭터 컴포넌트 명령어가 먼저)
export function directiveFor(text, card) {
  return customDirective(text, componentsOf(card)) || findCommand(text);
}
