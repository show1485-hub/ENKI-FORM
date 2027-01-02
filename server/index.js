import fs from 'node:fs';
import zlib from 'node:zlib';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, now, newId, getSettings, saveSettings, settingsFor, listPersonas, ensurePersona, syncDefaultPersona, listPresets, savePreset, PRESET_KEYS } from './db.js';
import { parseCardFile, normalizeCard, writeCardPng, toCardV2, isPng } from './cards.js';
import { scanVars, promptTexts, buildMessages, fillMacros, applyRegex, samplerBody } from './prompt.js';
import { streamChat, cacheRatio, setReceiptHook } from './openrouter.js';
import { STYLES as COMMUNITY_STYLES, getMeta as communityMeta, saveMeta as saveCommunityMeta, listPosts, getPost, refreshFeed, moreComments, addMyPost, toggleLike } from './community.js';
import { orderConnections, migrateConnections, listConnections, publicConn, getConnection, saveConnection, resolve as resolveConn, resolveChat, resolveAux, fetchModels, openKey, PROVIDERS, providerList, modelEndpoints } from './connections.js';
import { loadStats as hamStats, record as hamRecord, resetStats as hamReset, setInject as hamInject, hamdokuTail, makeLine as hamLine } from './hamdoku.js';
import { drawPlace, listPlaces, getPlace, pinPlace, updatePeople, placeTail, placeArt, savePlaceArt } from './places.js';
import { askHelper, HELPER_SETTING_KEYS, HELPER_CARD_KEYS } from './helper.js';
import { semanticPick, vectorsFor, embedStats } from './embed.js';
import { recordReceipt, receiptForMessage, listReceipts, hashText } from './receipts.js';
import { catalog as priceCatalog, fx as fxRate, priceReceipt } from './pricing.js';
import { authEnabled, loginRoute, logoutRoute, requireAuth } from './auth.js';
import { loadPet, savePet, createPet, doCare, addDiary, applyEvent, petTail, ageDays, stage } from './pet.js';
import { directiveFor, cleanComponents, componentsOf, EXT } from './commands.js';
import { selectLore, importBook, exportBook, createBook, insertEntry, updateEntry, entryRow, booksFor } from './lore.js';
import { generateComponent } from './jsxgen.js';
import { catchUp, memoryTail, memoryOverview, pruneMemories, redoMemory, turnsInPrefix, listMemories } from './memory.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const ENV_KEY = process.env.OPENROUTER_API_KEY || '';
// 오픈라우터 키: .env 에 없으면 오픈라우터 연결 프로필에 넣은 키를 쓴다 (임베딩·기억 정리 같은 보조 작업용)
const orKey = () => ENV_KEY || listConnections().map((c) => (c.provider === 'openrouter' ? openKey(c.api_key) : '')).find(Boolean) || '';

const app = express();
app.set('trust proxy', process.env.TRUST_PROXY === '1');
app.disable('x-powered-by');
const jsonSmall = express.json({ limit: '4mb' });
app.use((req, res, next) => (req.path === '/api/restore' || req.path === '/api/bundle/import' || req.path === '/api/ext/bearpocket' || req.path === '/api/bp/kv' || /^\/api\/(chats\/[^/]+\/salon|salon\/[^/]+\/say)$/.test(req.path) || req.path.startsWith('/api/migrate/chat/') ? next() : jsonSmall(req, res, next))); // 백업 되살리기만 큰 파일 허용

// ---------- 로그인 ----------
app.post('/api/login', loginRoute);
app.post('/api/logout', logoutRoute);
app.get('/api/me', (req, res, next) => requireAuth(req, res, () => res.json({ ok: true, auth: authEnabled, hasKey: !!orKey() || listConnections().some((c) => c.provider === 'openai'), version: APP_SHA.slice(0, 7) })));
app.use('/api', requireAuth);
app.use('/ext', requireAuth);

// ---------- 도우미 ----------
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const getChar = (id) => {
  const r = db.prepare('SELECT id, name, card, avatar_type, created_at, updated_at FROM characters WHERE id = ?').get(id);
  return r ? { ...r, card: parse(r.card, {}) } : null;
};
import { searchMessages, exportChat } from './export.js';
import { dumpAll, restoreAll, readBundle, listBackups, makeBackup, backupPath, deleteBackup, startAutoBackup, bundleInfo, exportBundle, importBundle } from './backup.js';
import { getWorld, saveWorld, applyWorld, draftWorld, createWorldCharacter, worldTail, makeWorldState, latestState, saveState, startState, cleanState } from './world.js';
import { makeOoc } from './ooc.js';
import { SPECIES, DECOR, loadTank, createTank, act as aquaAct, compat, visit as aquaVisit, aquaTail } from './aqua.js';
import { bpStatus, bpInstall, bpRemove, bpFile, bpGet, bpSet, bpDel, bpAll } from './ext.js';
import { todayQna, getQna, qnaChat, listQna, changeQuestion, saveUserAnswer, addComment, deleteComment, writeCharAnswer, writeCharComment, qnaTail, okDay } from './qna.js';
import { PAPERS, getMail, listMail, saveMail, writeLetter, shouldDeliver, mailTail } from './mail.js';
import { startSession, getSession, liveSession, listSessions, listMsgs, sessionRow, setPos, addMsg, react as salonReact, finish as salonFinish, salonTail } from './salon.js';
import { EVENT_MOODS, makeEvents, checkCard, cardStats, compareCards } from './review.js';
import { getChronicle, buildChronicle, resetChronicle } from './chronicle.js';
import { PLATFORMS, migrateCard, saveMigratedCard, parseChatLog, splitChatAI, storySoFar, saveMigratedChat } from './migrate.js';
import { PUSH_PUBLIC, subscribe, unsubscribe, pushAll, pushCount } from './push.js';
import { getConfig as proConfig, saveConfig as proSave, dueChats, markTry, agoText, localNow } from './proactive.js';
import { hasNaiToken, NAI_MODELS, naiTokenInfo, setNaiToken, getArt, setArt, scenePrompt, placeArtPrompt, PLACE_ART_STYLE, countTags, stripCounts, naiGenerate, saveScene, listScenes, sceneImage, deleteScene } from './scene.js';
import * as Ph from './phone.js';
import { makeBranch, branchTree, branchPoints } from './branch.js';
import { updateStatus, updateApply, APP_SHA } from './update.js';
import { impersonateRule, cutImpersonation, lengthRule, userNoteRule } from './imperson.js';
if (!db.prepare('PRAGMA table_info(chats)').all().some((x) => x.name === 'user_note')) db.exec("ALTER TABLE chats ADD COLUMN user_note TEXT NOT NULL DEFAULT ''");
if (!db.prepare('PRAGMA table_info(chats)').all().some((x) => x.name === 'user_note_on')) db.exec('ALTER TABLE chats ADD COLUMN user_note_on INTEGER NOT NULL DEFAULT 1');
import { translateLines, translateOutgoing, getTranslations, TRANS_MODES } from './translate.js';
import { makeStatus, listStatus, saveStatus, deleteStatus, latestStatus, statusTail, cleanStatus, getStatus } from './status.js';
import { listMembers, isGroup, setMembers, setMuted, pickFirst, pickNext, stripName } from './group.js';
const msgRow = (r) => {
  const swipes = parse(r.swipes, ['']);
  const th = parse(r.thinking, []);
  return { id: r.id, seq: r.seq, role: r.role, content: swipes[r.swipe_idx] ?? '', orig: r.role === 'user' && r.orig ? r.orig : undefined, thinking: th[r.swipe_idx] || '', swipe_idx: r.swipe_idx, swipe_count: swipes.length, usage: parse(r.usage, null), created_at: r.created_at, speaker_id: r.speaker_id || null, proactive: !!r.proactive, bookmark: !!r.bookmark, bookmark_note: r.bookmark_note || '' };
};
const listMessages = (chatId) => db.prepare('SELECT * FROM messages WHERE chat_id = ? ORDER BY seq').all(chatId).map(msgRow);
// 모델에 보낼 대화 기록. 그룹이면 답변 앞에 【이름】을 붙여 누가 말했는지 알려 준다.
function historyFor(chatId, msgs = listMessages(chatId)) {
  const mem = listMembers(chatId);
  if (mem.length < 2) return msgs.map((m) => ({ role: m.role, content: m.content }));
  const chat = db.prepare('SELECT character_id FROM chats WHERE id = ?').get(chatId);
  const nameOf = new Map(mem.map((x) => [x.id, x.name]));
  return msgs.map((m) => {
    if (m.role !== 'assistant') return { role: m.role, content: m.content };
    const sid = m.speaker_id || chat.character_id;
    return { role: 'assistant', content: `【${nameOf.get(sid) || '?'}】\n${m.content}`, speaker_id: sid };
  });
}
const nextSeq = (chatId) => (db.prepare('SELECT MAX(seq) AS m FROM messages WHERE chat_id = ?').get(chatId).m ?? -1) + 1;
const touchChat = (id) => db.prepare('UPDATE chats SET updated_at = ? WHERE id = ?').run(now(), id);

// ---------- 설정 ----------
app.get('/api/settings', (req, res) => res.json({ ...getSettings(), connections: listConnections().map(publicConn) }));
app.put('/api/settings', (req, res) => res.json(saveSettings(req.body || {})));

// ---------- 연결 프로필 ----------
migrateConnections();
app.get('/api/connections', (req, res) => res.json({ list: listConnections().map(publicConn), default: getSettings().default_connection, providers: Object.fromEntries(Object.entries(PROVIDERS).map(([k, v]) => [k, v.label])), env_key: !!ENV_KEY }));
app.post('/api/connections', (req, res) => { try { res.json({ id: saveConnection(null, req.body) }); } catch (e) { res.status(400).json({ error: e.message }); } });
app.put('/api/connections/:id', (req, res) => {
  if (!getConnection(req.params.id)) return res.status(404).json({ error: '연결이 없어요.' });
  try {
    saveConnection(req.params.id, req.body);
    if (req.body?.make_default) saveSettings({ default_connection: req.params.id });
    res.json(publicConn(getConnection(req.params.id)));
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/connections/order', (req, res) => { orderConnections(req.body?.ids); res.json({ ok: true }); });
app.post('/api/connections/:id/duplicate', (req, res) => {
  const c = getConnection(req.params.id); if (!c) return res.status(404).json({ error: '연결이 없어요.' });
  const id = saveConnection(null, { ...c, api_key: openKey(c.api_key), name: `${c.name} 복사본`.slice(0, 40) });
  res.json({ id });
});
app.delete('/api/connections/:id', (req, res) => {
  if (listConnections().length < 2) return res.status(400).json({ error: '연결은 하나는 있어야 해요.' });
  db.prepare('DELETE FROM connections WHERE id = ?').run(req.params.id);
  db.prepare('UPDATE chats SET connection_id = NULL WHERE connection_id = ?').run(req.params.id);
  if (getSettings().default_connection === req.params.id) saveSettings({ default_connection: listConnections()[0]?.id || '' });
  res.json({ ok: true });
});
app.get('/api/providers', async (req, res) => res.json(await providerList(orKey())));
app.get('/api/providers/endpoints', async (req, res) => {
  const c = getConnection(req.query.conn);
  const model = req.query.model || c?.model;
  if (!model) return res.status(400).json({ error: '모델을 먼저 골라 주세요.' });
  const key = (c && c.provider === 'openrouter' ? openKey(c.api_key) : '') || orKey();
  try { res.json(await modelEndpoints(model, key)); } catch (e) { res.status(400).json({ error: e.message }); }
});
// 모델 목록: 저장된 연결이면 그 키로, 아니면 화면에서 보낸 값으로
app.post('/api/connections/models', async (req, res) => {
  const b = req.body || {};
  const c = getConnection(b.id);
  const provider = b.provider || c?.provider || 'openrouter';
  const apiKey = b.api_key || (c ? openKey(c.api_key) : '') || (provider === 'openrouter' ? ENV_KEY : '');
  try { res.json(await fetchModels({ provider, base_url: b.base_url ?? c?.base_url, apiKey })); } catch (e) { res.status(400).json({ error: e.message }); }
});

// ---------- 페르소나 ----------
ensurePersona();
app.get('/api/personas', (req, res) => res.json({ list: listPersonas(), default: getSettings().default_persona }));
app.post('/api/personas', (req, res) => {
  const id = newId();
  const sort = (db.prepare('SELECT MAX(sort) AS m FROM personas').get().m ?? -1) + 1; // 새 페르소나는 맨 아래
  db.prepare('INSERT INTO personas(id, name, description, folder, sort, created_at) VALUES(?,?,?,?,?,?)').run(id, String(req.body?.name || '새 페르소나').slice(0, 40), String(req.body?.description || '').slice(0, 8000), String(req.body?.folder || '').trim().slice(0, 40), sort, now());
  res.json({ id });
});
app.post('/api/personas/order', (req, res) => {
  const set = db.prepare('UPDATE personas SET sort = ? WHERE id = ?');
  db.transaction(() => (req.body?.ids || []).forEach((id, i) => set.run(i, String(id))))();
  res.json({ ok: true });
});
app.post('/api/personas/:id/duplicate', (req, res) => {
  const p = db.prepare('SELECT * FROM personas WHERE id = ?').get(req.params.id); if (!p) return res.status(404).json({ error: '페르소나가 없어요.' });
  const id = newId();
  db.prepare('INSERT INTO personas(id, name, description, folder, sort, created_at) VALUES(?,?,?,?,?,?)').run(id, `${p.name} 복사본`.slice(0, 40), p.description, p.folder, p.sort, now());
  res.json({ id });
});
app.put('/api/personas/:id', (req, res) => {
  const prev = db.prepare('SELECT * FROM personas WHERE id = ?').get(req.params.id); if (!prev) return res.status(404).json({ error: '페르소나가 없어요.' });
  db.prepare('UPDATE personas SET name = ?, description = ?, folder = ? WHERE id = ?').run(String(req.body?.name ?? prev.name).slice(0, 40) || '나', String(req.body?.description ?? prev.description).slice(0, 8000), String(req.body?.folder ?? prev.folder).trim().slice(0, 40), req.params.id);
  if (req.body?.make_default) saveSettings({ default_persona: req.params.id });
  syncDefaultPersona();
  res.json({ ok: true });
});
app.delete('/api/personas/:id', (req, res) => {
  if (listPersonas().length < 2) return res.status(400).json({ error: '페르소나는 하나는 있어야 해요.' });
  db.prepare('DELETE FROM personas WHERE id = ?').run(req.params.id);
  db.prepare('UPDATE chats SET persona_id = NULL WHERE persona_id = ?').run(req.params.id);
  syncDefaultPersona();
  res.json({ ok: true });
});

// ---------- 생성 프리셋 ----------
app.get('/api/presets', (req, res) => res.json(listPresets()));
app.post('/api/presets', (req, res) => {
  const s = getSettings();
  const data = req.body?.data || Object.fromEntries(PRESET_KEYS.map((k) => [k, s[k]]));
  res.json({ id: savePreset(req.body?.name, data) });
});
app.put('/api/presets/:id', (req, res) => {
  const s = getSettings();
  const data = Object.fromEntries(PRESET_KEYS.map((k) => [k, s[k]]));
  db.prepare('UPDATE presets SET data = ?, name = COALESCE(?, name) WHERE id = ?').run(JSON.stringify(data), req.body?.name ? String(req.body.name).slice(0, 60) : null, req.params.id);
  res.json({ ok: true });
});
app.post('/api/presets/:id/apply', (req, res) => {
  const p = listPresets().find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: '프리셋이 없어요.' });
  res.json(saveSettings(p.data));
});
app.delete('/api/presets/:id', (req, res) => { db.prepare('DELETE FROM presets WHERE id = ?').run(req.params.id); res.json({ ok: true }); });

// ---------- 백업 ----------
// 전체 데이터: 모든 표를 JSON으로. 그림(BLOB)은 base64로 바꿔 담는다.
app.get('/api/backup', (req, res) => {
  res.setHeader('Content-Disposition', `attachment; filename="sumsum-backup-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.json"`);
  res.json(dumpAll());
});
app.post('/api/restore', express.raw({ type: '*/*', limit: '300mb' }), (req, res) => {
  try {
    const b = readBundle(req.body);
    if (b?.app !== 'sumsum-house' || !b.tables) throw new Error('숨숨집 백업 파일이 아니에요.');
    makeBackup(); // 덮어쓰기 전에 지금 상태를 한 번 남겨 둔다
    restoreAll(b);
  } catch (e) { return res.status(400).json({ error: `되살리지 못했어요: ${e.message}` }); }
  ensurePersona();
  res.json({ ok: true });
});
// 서버 안 백업 파일 (자동·수동)
app.get('/api/backups', (req, res) => res.json(listBackups()));
app.post('/api/backups', (req, res) => { try { res.json(makeBackup()); } catch (e) { res.status(500).json({ error: `백업하지 못했어요: ${e.message}` }); } });
app.get('/api/backups/:name', (req, res) => { try { res.download(backupPath(req.params.name)); } catch (e) { res.status(404).json({ error: e.message }); } });
app.post('/api/backups/:name/restore', (req, res) => {
  try { const b = readBundle(fs.readFileSync(backupPath(req.params.name))); makeBackup(); restoreAll(b); ensurePersona(); res.json({ ok: true }); }
  catch (e) { res.status(400).json({ error: `되살리지 못했어요: ${e.message}` }); }
});
app.delete('/api/backups/:name', (req, res) => { try { deleteBackup(req.params.name); res.json({ ok: true }); } catch (e) { res.status(404).json({ error: e.message }); } });
// 캐릭터 묶음: 골라서 내보내기·가져오기
app.get('/api/bundle/info', (req, res) => res.json(bundleInfo()));
app.get('/api/bundle', (req, res) => {
  try {
    const b = exportBundle(String(req.query.ids || '').split(',').filter(Boolean), { chats: req.query.chats !== '0' });
    const label = (b.names.length === 1 ? b.names[0] : `${b.names[0]} 외 ${b.names.length - 1}명`).replace(/[\\/:*?"<>|]+/g, '').slice(0, 40);
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(`숨숨집 묶음 ${label}.sumsum.gz`)}`);
    res.end(zlib.gzipSync(JSON.stringify(b)));
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/bundle/import', express.raw({ type: '*/*', limit: '300mb' }), (req, res) => {
  try { res.json(importBundle(readBundle(req.body))); } catch (e) { res.status(400).json({ error: e.message }); }
});
// ---------- 숨숨집 이사센터 ----------
app.get('/api/migrate/platforms', (req, res) => res.json(PLATFORMS));
// AI 작업은 오래 걸려서(몇 분) 연결이 끊기지 않게 뒤에서 돌리고, 화면은 작업 상태를 물어본다
const MV_JOBS = new Map(); // id → { status: 'run'|'done'|'error', result, error, at }
function mvJob(res, fn) {
  const id = newId();
  MV_JOBS.set(id, { status: 'run', at: Date.now() });
  for (const [k, v] of MV_JOBS) if (Date.now() - v.at > 3600_000) MV_JOBS.delete(k);
  Promise.resolve().then(fn).then((result) => MV_JOBS.set(id, { status: 'done', result, at: Date.now() }))
    .catch((e) => MV_JOBS.set(id, { status: 'error', error: e.message, at: Date.now() }));
  res.json({ job: id });
}
app.get('/api/migrate/job/:id', (req, res) => {
  const j = MV_JOBS.get(req.params.id);
  if (!j) return res.status(404).json({ error: '작업을 찾지 못했어요. 서버가 다시 켜졌을 수 있어요. 한 번 더 해 주세요.' });
  res.json(j);
});
app.post('/api/migrate/card', express.json({ limit: '5mb' }), (req, res) => mvJob(res, () => migrateCard({ text: req.body?.text, platform: String(req.body?.platform || '') })));
app.post('/api/migrate/card/save', express.json({ limit: '5mb' }), (req, res) => {
  try { res.json(saveMigratedCard(req.body || {})); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/migrate/chat/parse', express.json({ limit: '60mb' }), (req, res) => {
  const b = req.body || {};
  const opt = { userName: String(b.user_name || ''), charName: String(b.char_name || '') };
  if (!b.ai) { try { const messages = parseChatLog(b.text, opt); return res.json({ messages, how: 'marks' }); } catch (e) { return res.status(400).json({ error: e.message }); } }
  mvJob(res, async () => ({ messages: await splitChatAI(b.text, opt), how: 'ai' }));
});
app.post('/api/migrate/chat/save', express.json({ limit: '60mb' }), (req, res) => {
  const b = req.body || {};
  const c = getChar(b.character_id);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  mvJob(res, async () => {
    let story = null;
    if (b.story && Array.isArray(b.messages) && b.messages.length >= 4) {
      const s = getSettings();
      const pname = b.persona_id ? db.prepare('SELECT name FROM personas WHERE id = ?').get(b.persona_id)?.name : '';
      story = await storySoFar(b.messages, { userName: pname || s.user_name || '나', charName: c.name });
    }
    const r = saveMigratedChat({ characterId: c.id, messages: b.messages, title: b.title, personaId: b.persona_id || null, story, keepGreeting: !!b.keep_greeting });
    return { ...r, story };
  });
});
// 설정만 (프리셋·페르소나 포함)
app.get('/api/settings/export', (req, res) => {
  res.setHeader('Content-Disposition', 'attachment; filename="sumsum-settings.json"');
  res.json({ app: 'sumsum-house-settings', settings: getSettings(), presets: listPresets(), personas: listPersonas() });
});
app.post('/api/settings/import', (req, res) => {
  const b = req.body;
  if (b?.app !== 'sumsum-house-settings') return res.status(400).json({ error: '숨숨집 설정 파일이 아니에요.' });
  saveSettings(b.settings || {});
  for (const p of b.presets || []) if (!db.prepare('SELECT 1 FROM presets WHERE id = ?').get(p.id)) db.prepare('INSERT INTO presets(id, name, data, created_at) VALUES(?,?,?,?)').run(p.id, p.name, JSON.stringify(p.data || {}), p.created_at || now());
  for (const p of b.personas || []) if (!db.prepare('SELECT 1 FROM personas WHERE id = ?').get(p.id)) db.prepare('INSERT INTO personas(id, name, description, created_at) VALUES(?,?,?,?)').run(p.id, p.name, p.description || '', p.created_at || now());
  syncDefaultPersona();
  res.json({ ok: true });
});

// ---------- 캐릭터 ----------
app.get('/api/characters', (req, res) => {
  const rows = db.prepare(`
    SELECT c.id, c.name, c.card, c.avatar_type, c.updated_at,
      (SELECT id FROM chats WHERE character_id = c.id ORDER BY updated_at DESC LIMIT 1) AS last_chat_id,
      (SELECT updated_at FROM chats WHERE character_id = c.id ORDER BY updated_at DESC LIMIT 1) AS last_chat_at
    FROM characters c ORDER BY COALESCE(last_chat_at, c.updated_at) DESC`).all();
  res.json(rows.map((r) => {
    const card = parse(r.card, {});
    return { id: r.id, name: r.name, tags: card.tags || [], intro: (card.tagline || card.creator_notes || card.description || '').slice(0, 80), tagline: card.tagline || '', frame_ears: card.frame_ears || '', has_avatar: !!r.avatar_type, last_chat_id: r.last_chat_id, last_chat_at: r.last_chat_at };
  }));
});

app.post('/api/characters/import', express.raw({ type: '*/*', limit: '25mb' }), (req, res) => {
  try {
    if (!req.body?.length) throw new Error('파일이 비어 있어요.');
    const { card, avatar, avatarType, book } = parseCardFile(req.body);
    const id = newId();
    db.prepare('INSERT INTO characters(id, name, card, avatar, avatar_type, created_at, updated_at) VALUES(?,?,?,?,?,?,?)')
      .run(id, card.name, JSON.stringify(card), avatar, avatarType, now(), now());
    let lorebook = null;
    if (book) {
      // 카드에 들어 있던 로어북은 따로 만들어서 이 캐릭터에 연결한다
      const r = importBook(book, `${card.name}의 로어북`);
      db.prepare('INSERT OR IGNORE INTO character_lorebooks(character_id, book_id) VALUES(?,?)').run(id, r.id);
      lorebook = { id: r.id, count: r.count };
    }
    res.json({ id, name: card.name, lorebook });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/characters', (req, res) => {
  try {
    const card = normalizeCard(req.body || {});
    const id = newId();
    db.prepare('INSERT INTO characters(id, name, card, created_at, updated_at) VALUES(?,?,?,?,?)').run(id, card.name, JSON.stringify(card), now(), now());
    res.json({ id, name: card.name });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.get('/api/characters/:id', (req, res) => {
  const c = getChar(req.params.id);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  res.json({ id: c.id, name: c.name, card: c.card, has_avatar: !!c.avatar_type });
});

app.put('/api/characters/:id', (req, res) => {
  const c = getChar(req.params.id);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  try {
    const card = normalizeCard({ ...c.card, ...(req.body || {}) });
    if (c.card.extensions?.sumsum_world) card.extensions = { ...card.extensions, sumsum_world: c.card.extensions.sumsum_world }; // 세계 정의는 세계관 공방에서만 바뀐다
    db.prepare('UPDATE characters SET name = ?, card = ?, updated_at = ? WHERE id = ?').run(card.name, JSON.stringify(card), now(), c.id);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// 프로필 이미지 올리기 (화면에서 PNG로 바꿔서 보낸다)
app.put('/api/characters/:id/avatar', express.raw({ type: '*/*', limit: '10mb' }), (req, res) => {
  const c = getChar(req.params.id);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  const buf = req.body;
  if (!buf?.length || !isPng(buf)) return res.status(400).json({ error: 'PNG 이미지만 올릴 수 있어요.' });
  db.prepare('UPDATE characters SET avatar = ?, avatar_type = ?, updated_at = ? WHERE id = ?').run(buf, 'image/png', now(), c.id);
  res.json({ ok: true });
});
app.delete('/api/characters/:id/avatar', (req, res) => {
  db.prepare('UPDATE characters SET avatar = NULL, avatar_type = NULL, updated_at = ? WHERE id = ?').run(now(), req.params.id);
  res.json({ ok: true });
});

// 카드 내보내기: 연결된(전체 적용이 아닌) 로어북 하나를 카드 속 로어북으로 넣는다. 컴포넌트는 extensions 에 이미 있다.
function cardFor(c) {
  const books = db.prepare('SELECT b.id FROM character_lorebooks cl JOIN lorebooks b ON b.id = cl.book_id WHERE cl.character_id = ? ORDER BY b.created_at').all(c.id);
  let book = null;
  if (books.length) {
    const entries = [];
    for (const b of books) {
      const ex = exportBook(b.id);
      for (const e of Object.values(ex.entries)) entries.push({
        keys: e.key, secondary_keys: e.keysecondary, comment: e.comment, content: e.content, constant: e.constant,
        selective: e.selective, insertion_order: e.order, enabled: !e.disable, position: e.position === 0 ? 'before_char' : 'after_char',
        extensions: { selectiveLogic: e.selectiveLogic, case_sensitive: e.caseSensitive, match_whole_words: e.matchWholeWords, enki_position: e.position === 0 ? 'front' : 'tail' }
      });
    }
    book = { name: `${c.name}의 로어북`, entries };
  }
  return toCardV2(c.card, { book });
}
const fileName = (s) => encodeURIComponent(String(s).replace(/[\\/:*?"<>|]/g, '_'));
app.get('/api/characters/:id/export.json', (req, res) => {
  const c = getChar(req.params.id);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${fileName(c.name)}.json`);
  res.json(cardFor(c));
});
app.get('/api/characters/:id/export.png', (req, res) => {
  const c = getChar(req.params.id);
  const r = c && db.prepare('SELECT avatar FROM characters WHERE id = ?').get(c.id);
  if (!r?.avatar || !isPng(r.avatar)) return res.status(400).json({ error: 'PNG로 내보내려면 프로필 이미지가 있어야 해요. JSON으로 내보내 주세요.' });
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${fileName(c.name)}.png`);
  res.end(writeCardPng(r.avatar, cardFor(c)));
});

app.get('/api/characters/:id/avatar', (req, res) => {
  const r = db.prepare('SELECT avatar, avatar_type FROM characters WHERE id = ?').get(req.params.id);
  if (!r?.avatar) return res.status(404).end();
  res.setHeader('Content-Type', r.avatar_type || 'image/png');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.end(r.avatar);
});

app.delete('/api/characters/:id', (req, res) => {
  db.prepare('DELETE FROM characters WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- 채팅 ----------
app.get('/api/chats', (req, res) => {
  const where = req.query.character_id ? 'WHERE ch.character_id = ?' : '';
  const args = req.query.character_id ? [req.query.character_id] : [];
  const rows = db.prepare(`SELECT ch.id, ch.title, ch.character_id, ch.updated_at, c.name AS character_name FROM chats ch JOIN characters c ON c.id = ch.character_id ${where} ORDER BY ch.updated_at DESC LIMIT 200`).all(...args);
  const unreadQ = db.prepare('SELECT COUNT(*) AS n FROM messages m JOIN chats c ON c.id = m.chat_id WHERE m.chat_id = ? AND m.proactive = 1 AND m.created_at > c.seen_at');
  res.json(rows.map((r0) => { const r = { ...r0, unread: unreadQ.get(r0.id).n }; const mem = listMembers(r.id); return mem.length >= 2 ? { ...r, members: mem.map((m) => ({ id: m.id, name: m.name, has_avatar: m.has_avatar })) } : r; }));
});

app.post('/api/chats', (req, res) => {
  const ids = Array.isArray(req.body?.members) ? req.body.members.filter((x) => getChar(x)) : [];
  if (ids.length >= 2) return res.json({ id: makeGroupChat(ids, req.body) });
  const c = getChar(req.body?.character_id || ids[0]);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  const id = newId();
  const count = db.prepare('SELECT COUNT(*) AS n FROM chats WHERE character_id = ?').get(c.id).n;
  const personaId = req.body?.persona_id && db.prepare('SELECT id FROM personas WHERE id = ?').get(req.body.persona_id) ? req.body.persona_id : null;
  db.prepare('INSERT INTO chats(id, character_id, title, created_at, updated_at, persona_id) VALUES(?,?,?,?,?,?)').run(id, c.id, `제 ${count + 1} 장`, now(), now(), personaId);
  const s = settingsFor(id);
  const greetings = [c.card.first_mes, ...(c.card.alternate_greetings || [])].map((g) => fillMacros(g, { char: c.name, user: s.user_name })).filter((g) => g.trim());
  if (greetings.length) {
    db.prepare('INSERT INTO messages(id, chat_id, seq, role, swipes, swipe_idx, created_at) VALUES(?,?,?,?,?,?,?)').run(newId(), id, 0, 'assistant', JSON.stringify(greetings), 0, now());
  }
  res.json({ id });
});

// 그룹 대화방: 멤버마다 첫 인사 하나씩(있으면) 차례로
function makeGroupChat(ids, body) {
  const id = newId();
  const cs = ids.map(getChar);
  const personaId = body?.persona_id && db.prepare('SELECT id FROM personas WHERE id = ?').get(body.persona_id) ? body.persona_id : null;
  const title = String(body?.title || '').trim().slice(0, 100) || `${cs.map((c) => c.name).join('·')}`.slice(0, 60);
  db.prepare('INSERT INTO chats(id, character_id, title, created_at, updated_at, persona_id) VALUES(?,?,?,?,?,?)').run(id, cs[0].id, title, now(), now(), personaId);
  setMembers(id, ids);
  if (body?.greetings !== false) {
    const s = settingsFor(id);
    cs.forEach((c) => {
      const g = fillMacros(c.card.first_mes || '', { char: c.name, user: s.user_name });
      if (g.trim()) db.prepare('INSERT INTO messages(id, chat_id, seq, role, swipes, swipe_idx, created_at, speaker_id) VALUES(?,?,?,?,?,?,?,?)').run(newId(), id, nextSeq(id), 'assistant', JSON.stringify([g]), 0, now(), c.id);
    });
  }
  return id;
}

app.get('/api/chats/:id', async (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  if (req.query.seen === '1') db.prepare('UPDATE chats SET seen_at = ? WHERE id = ?').run(now(), chat.id); // 채팅 화면을 열었을 때만 읽음
  const c = getChar(chat.character_id);
  const msgs = listMessages(chat.id);
  // 답변마다 영수증 요약을 붙여 준다 (토큰·캐시·비용)
  const rec = db.prepare("SELECT message_id, model, tier, prompt_tokens, cached_tokens, completion_tokens, reasoning_tokens, cost FROM receipts WHERE chat_id = ? AND kind IN ('chat', 'proactive') AND message_id IS NOT NULL ORDER BY created_at").all(chat.id);
  const st = getSettings(); const cat = await priceCatalog();
  const byMsg = new Map(rec.map((x) => [x.message_id, { ...x, final: priceReceipt(x, st, cat).final }]));
  res.json({ chat, character: { id: c.id, name: c.name, has_avatar: !!c.avatar_type, tags: c.card.tags || [] }, members: listMembers(chat.id), scenes: listScenes(chat.id).map((x) => ({ id: x.id, message_id: x.message_id, caption: x.prompt.caption || '' })), branch_points: branchPoints(chat.id), branched: !!chat.parent_id || Object.keys(branchPoints(chat.id)).length > 0, status: listStatus(chat.id), translations: getTranslations(chat.id, settingsFor(chat.id).translate_lang || '한국어'), messages: msgs.map((m) => (byMsg.has(m.id) ? { ...m, receipt: byMsg.get(m.id) } : m)) });
});

app.patch('/api/chats/:id', (req, res) => {
  if ('persona_id' in (req.body || {})) db.prepare('UPDATE chats SET persona_id = ? WHERE id = ?').run(req.body.persona_id || null, req.params.id);
  if ('connection_id' in (req.body || {})) db.prepare('UPDATE chats SET connection_id = ?, model = NULL WHERE id = ?').run(req.body.connection_id && getConnection(req.body.connection_id) ? req.body.connection_id : null, req.params.id);
  if ('model' in (req.body || {})) db.prepare('UPDATE chats SET model = ? WHERE id = ?').run(String(req.body.model || '').trim().slice(0, 120) || null, req.params.id);
  if (typeof req.body?.user_note === 'string') db.prepare('UPDATE chats SET user_note = ? WHERE id = ?').run(req.body.user_note.slice(0, 4000), req.params.id);
  if ('user_note_on' in (req.body || {})) db.prepare('UPDATE chats SET user_note_on = ? WHERE id = ?').run(req.body.user_note_on ? 1 : 0, req.params.id);
  if (['all', 'speech'].includes(req.body?.lang_scope)) db.prepare('UPDATE chats SET lang_scope = ? WHERE id = ?').run(req.body.lang_scope, req.params.id);
  if (typeof req.body?.char_lang === 'string') db.prepare('UPDATE chats SET char_lang = ? WHERE id = ?').run(req.body.char_lang.trim().slice(0, 30), req.params.id);
  if (TRANS_MODES.includes(req.body?.trans_mode)) db.prepare('UPDATE chats SET trans_mode = ? WHERE id = ?').run(req.body.trans_mode, req.params.id);
  if ('status_on' in (req.body || {})) db.prepare('UPDATE chats SET status_on = ? WHERE id = ?').run(req.body.status_on ? 1 : 0, req.params.id);
  if ('impersonate' in (req.body || {})) db.prepare('UPDATE chats SET impersonate = ? WHERE id = ?').run(req.body.impersonate ? 1 : 0, req.params.id);
  if (typeof req.body?.title === 'string') db.prepare('UPDATE chats SET title = ? WHERE id = ?').run(req.body.title.slice(0, 100), req.params.id);
  if (['', 'game'].includes(req.body?.hud_theme)) db.prepare('UPDATE chats SET hud_theme = ? WHERE id = ?').run(req.body.hud_theme, req.params.id);
  if (typeof req.body?.hud_color === 'string' && /^[a-z]{2,12}$/.test(req.body.hud_color)) db.prepare('UPDATE chats SET hud_color = ? WHERE id = ?').run(req.body.hud_color, req.params.id);
  res.json({ ok: true });
});

app.delete('/api/chats/:id', (req, res) => {
  db.prepare('DELETE FROM chats WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// 메시지 수정 / 답변 넘기기
app.patch('/api/messages/:id', (req, res) => {
  const r = db.prepare('SELECT * FROM messages WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: '메시지가 없어요.' });
  const swipes = parse(r.swipes, ['']);
  let idx = r.swipe_idx;
  if (Number.isInteger(req.body?.swipe_idx)) idx = Math.max(0, Math.min(swipes.length - 1, req.body.swipe_idx));
  if (typeof req.body?.content === 'string') swipes[idx] = req.body.content;
  if (typeof req.body?.bookmark_note === 'string') { const n = req.body.bookmark_note.trim().slice(0, 100); db.prepare('UPDATE messages SET bookmark_note = ?, bookmark = 1 WHERE id = ?').run(n, r.id); r.bookmark_note = n; r.bookmark = 1; }
  if (typeof req.body?.bookmark === 'boolean') { db.prepare('UPDATE messages SET bookmark = ? WHERE id = ?').run(req.body.bookmark ? 1 : 0, r.id); r.bookmark = req.body.bookmark ? 1 : 0; }
  const orig = typeof req.body?.content === 'string' && r.role === 'user' ? null : r.orig; // 직접 고치면 원문 짝은 버린다
  db.prepare('UPDATE messages SET swipes = ?, swipe_idx = ?, orig = ? WHERE id = ?').run(JSON.stringify(swipes), idx, orig, r.id);
  res.json(msgRow({ ...r, swipes: JSON.stringify(swipes), swipe_idx: idx, orig }));
});

// 이 메시지와 그 뒤를 모두 지운다 (되감기)
app.delete('/api/messages/:id', (req, res) => {
  const r = db.prepare('SELECT chat_id, seq FROM messages WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: '메시지가 없어요.' });
  if (req.query.only) db.prepare('DELETE FROM messages WHERE id = ?').run(req.params.id); // 이 메시지만
  else db.prepare('DELETE FROM messages WHERE chat_id = ? AND seq >= ?').run(r.chat_id, r.seq);
  pruneMemories(r.chat_id); // 없어진 턴의 기억도 정리
  res.json({ ok: true });
});

// 캐시 통계
app.get('/api/chats/:id/stats', (req, res) => {
  const rows = db.prepare("SELECT usage FROM messages WHERE chat_id = ? AND role = 'assistant' AND usage IS NOT NULL ORDER BY seq DESC LIMIT 20").all(req.params.id);
  const us = rows.map((r) => parse(r.usage, null)).filter(Boolean);
  const prompt = us.reduce((a, u) => a + (u.prompt_tokens || 0), 0);
  const cached = us.reduce((a, u) => a + (u.prompt_tokens_details?.cached_tokens || 0), 0);
  res.json({ turns: us.length, prompt_tokens: prompt, cached_tokens: cached, ratio: prompt ? cached / prompt : 0, last: us[0] || null });
});

// ---------- 기억 ----------
app.get('/api/chats/:id/memory', (req, res) => {
  if (!db.prepare('SELECT 1 FROM chats WHERE id = ?').get(req.params.id)) return res.status(404).json({ error: '채팅이 없어요.' });
  res.json(memoryOverview(req.params.id));
});

// 밀린 기억을 지금 만든다 (끝날 때까지 기다린다)
app.post('/api/chats/:id/memory/run', async (req, res) => {
  try {
    const made = await catchUp(req.params.id, orKey());
    res.json({ made, ...memoryOverview(req.params.id) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/memories/:id', (req, res) => {
  const text = String(req.body?.text ?? '').trim();
  if (!text) return res.status(400).json({ error: '내용이 비었어요.' });
  db.prepare('UPDATE memories SET text = ?, edited = 1, updated_at = ? WHERE id = ?').run(text, now(), req.params.id);
  res.json(db.prepare('SELECT * FROM memories WHERE id = ?').get(req.params.id));
});

app.post('/api/memories/:id/redo', async (req, res) => {
  try { res.json(await redoMemory(req.params.id, orKey())); } catch (e) { res.status(500).json({ error: e.message }); }
});

// 지우면 다음 정리 때 그 구간을 다시 만든다. 장기 기억을 지우면 합쳐졌던 단기 기억이 다시 풀린다.
app.delete('/api/memories/:id', (req, res) => {
  const m = db.prepare('SELECT * FROM memories WHERE id = ?').get(req.params.id);
  if (!m) return res.json({ ok: true });
  const tx = db.transaction(() => {
    if (m.kind === 'short') {
      // 단기 기억은 번호가 이어져야 해서 이것과 그 뒤 단기 기억을 함께 지우고,
      // 이 구간을 품은 장기 기억도 지운다.
      db.prepare("DELETE FROM memories WHERE chat_id = ? AND kind = 'short' AND no >= ?").run(m.chat_id, m.no);
      db.prepare("DELETE FROM memories WHERE chat_id = ? AND kind = 'long' AND end_turn >= ?").run(m.chat_id, m.start_turn);
    } else {
      db.prepare("DELETE FROM memories WHERE chat_id = ? AND kind = 'long' AND no >= ?").run(m.chat_id, m.no);
    }
    // 합쳐졌던 장기 기억이 사라진 단기 기억은 다시 풀어 둔다.
    db.prepare("UPDATE memories SET merged_into = NULL WHERE chat_id = ? AND merged_into IS NOT NULL AND merged_into NOT IN (SELECT id FROM memories WHERE chat_id = ? AND kind = 'long')").run(m.chat_id, m.chat_id);
  });
  tx();
  res.json({ ok: true });
});

// 기억 노트 (캐릭터별)
app.post('/api/characters/:id/notes', (req, res) => {
  if (!getChar(req.params.id)) return res.status(404).json({ error: '캐릭터가 없어요.' });
  const title = String(req.body?.title || '').trim().slice(0, 60) || '새 노트';
  const body = String(req.body?.body || '').trim().slice(0, 2000);
  const id = newId();
  db.prepare('INSERT INTO notes(id, character_id, title, body, enabled, created_at, updated_at) VALUES(?,?,?,?,1,?,?)').run(id, req.params.id, title, body, now(), now());
  res.json(db.prepare('SELECT * FROM notes WHERE id = ?').get(id));
});

app.patch('/api/notes/:id', (req, res) => {
  const n = db.prepare('SELECT * FROM notes WHERE id = ?').get(req.params.id);
  if (!n) return res.status(404).json({ error: '노트가 없어요.' });
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 60) || n.title : n.title;
  const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 2000) : n.body;
  const enabled = typeof req.body?.enabled === 'boolean' ? (req.body.enabled ? 1 : 0) : n.enabled;
  db.prepare('UPDATE notes SET title = ?, body = ?, enabled = ?, updated_at = ? WHERE id = ?').run(title, body, enabled, now(), n.id);
  res.json({ ...db.prepare('SELECT * FROM notes WHERE id = ?').get(n.id), enabled: !!enabled });
});

app.delete('/api/notes/:id', (req, res) => {
  db.prepare('DELETE FROM notes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- 로어북 ----------
const bookRow = (b) => ({ ...b, global: !!b.global });
app.get('/api/lorebooks', (req, res) => {
  const books = db.prepare('SELECT * FROM lorebooks ORDER BY updated_at DESC').all().map(bookRow);
  for (const b of books) {
    b.entry_count = db.prepare('SELECT COUNT(*) AS n FROM lore_entries WHERE book_id = ?').get(b.id).n;
    b.characters = db.prepare('SELECT c.id, c.name FROM character_lorebooks cl JOIN characters c ON c.id = cl.character_id WHERE cl.book_id = ?').all(b.id);
  }
  res.json(books);
});
app.post('/api/lorebooks', (req, res) => res.json({ id: createBook(req.body || {}) }));
app.post('/api/lorebooks/import', express.raw({ type: '*/*', limit: '20mb' }), (req, res) => {
  try {
    const json = JSON.parse(Buffer.from(req.body || '').toString('utf8'));
    res.json(importBook(json.data?.character_book || json.character_book || json, String(req.query.name || '').slice(0, 80) || undefined));
  } catch (e) { res.status(400).json({ error: e instanceof SyntaxError ? 'JSON 파일이 아니에요.' : e.message }); }
});
app.get('/api/lorebooks/:id', (req, res) => {
  const b = db.prepare('SELECT * FROM lorebooks WHERE id = ?').get(req.params.id);
  if (!b) return res.status(404).json({ error: '로어북이 없어요.' });
  const entries = db.prepare('SELECT * FROM lore_entries WHERE book_id = ? ORDER BY priority DESC, created_at').all(b.id).map(entryRow);
  const characters = db.prepare('SELECT c.id, c.name FROM character_lorebooks cl JOIN characters c ON c.id = cl.character_id WHERE cl.book_id = ?').all(b.id);
  res.json({ ...bookRow(b), entries, characters });
});
app.patch('/api/lorebooks/:id', (req, res) => {
  const b = db.prepare('SELECT * FROM lorebooks WHERE id = ?').get(req.params.id);
  if (!b) return res.status(404).json({ error: '로어북이 없어요.' });
  const v = req.body || {};
  const depth = v.scan_depth === null || v.scan_depth === '' ? null : v.scan_depth !== undefined ? Math.max(1, Math.min(100, Number(v.scan_depth) || 4)) : b.scan_depth;
  db.prepare('UPDATE lorebooks SET name = ?, description = ?, global = ?, scan_depth = ?, updated_at = ? WHERE id = ?').run(
    typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 80) : b.name,
    typeof v.description === 'string' ? v.description.slice(0, 2000) : b.description,
    typeof v.global === 'boolean' ? (v.global ? 1 : 0) : b.global, depth, now(), b.id);
  res.json(bookRow(db.prepare('SELECT * FROM lorebooks WHERE id = ?').get(b.id)));
});
app.delete('/api/lorebooks/:id', (req, res) => { db.prepare('DELETE FROM lorebooks WHERE id = ?').run(req.params.id); res.json({ ok: true }); });
app.get('/api/lorebooks/:id/export', (req, res) => {
  try {
    const out = exportBook(req.params.id);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(out.name)}.json`);
    res.json(out);
  } catch (e) { res.status(404).json({ error: e.message }); }
});
app.post('/api/lorebooks/:id/entries', (req, res) => {
  if (!db.prepare('SELECT 1 FROM lorebooks WHERE id = ?').get(req.params.id)) return res.status(404).json({ error: '로어북이 없어요.' });
  const id = insertEntry(req.params.id, req.body || {});
  db.prepare('UPDATE lorebooks SET updated_at = ? WHERE id = ?').run(now(), req.params.id);
  res.json(entryRow(db.prepare('SELECT * FROM lore_entries WHERE id = ?').get(id)));
});
app.patch('/api/lore-entries/:id', (req, res) => { try { res.json(updateEntry(req.params.id, req.body || {})); } catch (e) { res.status(404).json({ error: e.message }); } });
app.delete('/api/lore-entries/:id', (req, res) => { db.prepare('DELETE FROM lore_entries WHERE id = ?').run(req.params.id); res.json({ ok: true }); });
// 캐릭터 ↔ 로어북 연결
app.get('/api/characters/:id/lorebooks', (req, res) => res.json(booksFor(req.params.id).map(bookRow)));
app.put('/api/characters/:id/lorebooks', (req, res) => {
  if (!getChar(req.params.id)) return res.status(404).json({ error: '캐릭터가 없어요.' });
  const ids = Array.isArray(req.body) ? req.body.map(String) : [];
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM character_lorebooks WHERE character_id = ?').run(req.params.id);
    for (const b of ids) if (db.prepare('SELECT 1 FROM lorebooks WHERE id = ?').get(b)) db.prepare('INSERT OR IGNORE INTO character_lorebooks(character_id, book_id) VALUES(?,?)').run(req.params.id, b);
  });
  tx();
  res.json({ ok: true });
});

// ---------- JSX 러너 ----------
// 캐릭터 UI 컴포넌트: 카드의 extensions.jsx_runner_lv.components 에 저장 (루미버스·엔키폼과 같은 자리)
app.get('/api/characters/:id/components', (req, res) => {
  const c = getChar(req.params.id);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  res.json(componentsOf(c.card));
});
app.put('/api/characters/:id/components', express.json({ limit: '4mb' }), (req, res) => {
  const c = getChar(req.params.id);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  const list = cleanComponents(req.body);
  const tags = list.map((x) => x.tag);
  if (new Set(tags).size !== tags.length) return res.status(400).json({ error: '블록 이름(태그)이 겹치는 컴포넌트가 있어요.' });
  const card = { ...c.card, extensions: { ...(c.card.extensions || {}), [EXT]: { ...(c.card.extensions?.[EXT] || {}), components: list } } };
  db.prepare('UPDATE characters SET card = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(card), now(), c.id);
  res.json(list);
});

// AI로 컴포넌트 만들기 / 고치기
app.post('/api/jsx/generate', async (req, res) => {
  const description = String(req.body?.description || '').trim();
  if (!description) return res.status(400).json({ error: '만들고 싶은 화면을 적어 주세요.' });
  const c = req.body?.character_id ? getChar(req.body.character_id) : null;
  const s = getSettings();
  try {
    res.json(await generateComponent({ conn: req.body?.model ? resolveConn(req.body.model) : resolveAux('', req.body?.chatId ? db.prepare('SELECT * FROM chats WHERE id = ?').get(req.body.chatId) : null), chatId: req.body?.chatId || null, description: description.slice(0, 4000), base: req.body?.base || null, characterName: c?.name }));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// lumi.get/set (대화별) 과 lumi.getGlobal/setGlobal (공용) 이 쓰는 저장소
const okScope = (s) => s === 'global' || /^chat:[0-9a-f-]{36}$/.test(s);
app.get('/api/jsx/vars/:scope', (req, res) => {
  if (!okScope(req.params.scope)) return res.status(400).json({ error: '잘못된 범위예요.' });
  const out = {};
  for (const r of db.prepare('SELECT key, value FROM jsx_vars WHERE scope = ?').all(req.params.scope)) out[r.key] = parse(r.value, null);
  res.json(out);
});
app.put('/api/jsx/vars/:scope/:key', (req, res) => {
  if (!okScope(req.params.scope)) return res.status(400).json({ error: '잘못된 범위예요.' });
  const key = String(req.params.key).slice(0, 100);
  const value = JSON.stringify(req.body?.value ?? null);
  if (value.length > 200_000) return res.status(400).json({ error: '값이 너무 커요.' });
  db.prepare('INSERT INTO jsx_vars(scope, key, value, updated_at) VALUES(?,?,?,?) ON CONFLICT(scope, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
    .run(req.params.scope, key, value, now());
  res.json({ ok: true });
});

// ---------- 펫 (My Little Family) ----------
function petResponse(chatId) {
  const st = loadPet(chatId);
  const days = st.pet ? ageDays(st.pet.birthDate) : 0;
  return { state: st, age_days: days, stage: st.pet ? stage(days) : null };
}
function petNames(chatId) {
  const chat = db.prepare('SELECT character_id FROM chats WHERE id = ?').get(chatId);
  const c = chat && getChar(chat.character_id);
  return { char: c?.name || '캐릭터', user: settingsFor(chatId).user_name || '나' };
}
const petChat = (req, res, next) => (db.prepare('SELECT 1 FROM chats WHERE id = ?').get(req.params.id) ? next() : res.status(404).json({ error: '채팅이 없어요.' }));

app.get('/api/chats/:id/pet', petChat, (req, res) => res.json({ ...petResponse(req.params.id), names: petNames(req.params.id) }));

app.post('/api/chats/:id/pet/:action', petChat, (req, res) => {
  const id = req.params.id;
  const st = loadPet(id);
  try {
    const a = req.params.action;
    if (a === 'create') createPet(st, req.body?.pet || req.body);
    else {
      if (!st.pet) throw new Error('먼저 이 대화방의 반려동물을 맞이해 주세요.');
      if (a === 'care') doCare(st, req.body?.care, req.body?.actor, petNames(id));
      else if (a === 'diary') addDiary(st, req.body?.text, req.body?.category);
      else if (a === 'event') applyEvent(st);
      else return res.status(404).json({ error: '알 수 없는 동작이에요.' });
    }
    savePet(id, st);
    res.json({ ...petResponse(id), names: petNames(id) });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// 작별: 이 대화방의 펫과 기록을 모두 지운다
app.delete('/api/chats/:id/pet', petChat, (req, res) => {
  db.prepare('DELETE FROM pets WHERE chat_id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- 생성 (SSE) ----------
function sse(res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  // 화면이 떠나도(앱 전환 등) 쓰기 오류로 죽지 않게
  return (event, data) => { if (res.destroyed || res.writableEnded) return; try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch { /* 연결 끊김 */ } };
}

// 👻 고스트 모드: 이야기 밖에서 캐릭터(또는 AI)와 나누는 말. 아무것도 저장하지 않는다.
const GHOST_HEAD = '[👻 고스트 모드 — 이야기 밖에서 하는 말이다. 이 대화는 기록되지 않고, 이야기도 이어지지 않는다. 이야기를 진행하지 말고 아래 말에만 답한다. 묻는 게 캐릭터의 속마음·생각이면 캐릭터로서 솔직하게, 연출·설정에 대한 질문이면 작가로서 답한다.]';
app.post('/api/chats/:id/ghost', async (req, res) => {
  const chatId = req.params.id;
  const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(chatId);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  const text = String(req.body?.text || '').trim().slice(0, 4000);
  if (!text) return res.status(400).json({ error: '할 말을 적어 주세요.' });
  const prev = (Array.isArray(req.body?.ghost) ? req.body.ghost : []).slice(-12)
    .map((g) => ({ role: g.role === 'assistant' ? 'assistant' : 'user', content: String(g.content || '').slice(0, 4000) })).filter((g) => g.content)
    .map((g) => (g.role === 'user' ? { ...g, content: `${GHOST_HEAD}\n${g.content}` } : g));
  const send = sse(res);
  const ctrl = new AbortController(); res.on('close', () => { if (!res.writableEnded) ctrl.abort(); });
  try {
    const history = [...historyFor(chatId), ...prev, { role: 'user', content: `${GHOST_HEAD}\n${text}` }];
    const { s, conn, model, messages } = assemble(chatId, history, null, null);
    const sp = { ...s, ...(conn.reasoning ? { reasoning_effort: conn.reasoning } : {}), ...(conn.providerOrder?.length ? { provider_order: conn.providerOrder } : {}) };
    let out = '';
    send('start', {});
    const r = await streamChat({ apiKey: conn.apiKey, base: conn.base, kind: conn.kind, signal: ctrl.signal,
      body: { model, messages, temperature: Number(s.temperature), max_tokens: Number(s.max_tokens), ...samplerBody(conn.kind === 'openrouter' ? sp : { ...sp, provider_order: [], provider_sort: '', provider_data_collection: '', provider_fallbacks: true }), ...(conn.kind === 'openrouter' ? { session_id: chatId } : {}) },
      onDelta: (d) => { out += d; send('delta', { t: d }); }, onThink: () => {},
      receipt: { chatId, kind: 'ghost', prefixHash: hashText(messages[0]?.content) } });
    send('done', { text: applyRegex(r.text || out, s.regex_scripts, 'output') });
  } catch (e) { if (!ctrl.signal.aborted) send('error', { error: e.message }); }
  res.end();
});

// 지금 쓰고 있는 답변 (대화방마다 하나). 화면이 끊겨도 서버는 끝까지 써서 저장한다.
const LIVE = new Map();
app.get('/api/chats/:id/live', (req, res) => {
  const l = LIVE.get(req.params.id);
  res.json(l ? { busy: true, id: l.id, text: l.text, think: l.think } : { busy: false });
});
app.post('/api/chats/:id/stop', (req, res) => {
  const l = LIVE.get(req.params.id);
  if (l) l.ctrl.abort();
  res.json({ ok: true, stopped: !!l });
});

// 한 번의 요청에 보낼 메시지를 조립한다 (실제 생성과 미리보기가 같이 쓴다)
function assemble(chatId, history, sem = null, speakerId = null, note = '', cont = false) {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
  const c = getChar(chat.character_id);
  const s = settingsFor(chatId);
  const conn = resolveChat(chat);
  const model = conn.model;
  // 그룹: 멤버 전원의 카드·로어북을 쓰고, 말할 캐릭터만 마지막에 지정
  const mem = listMembers(chatId);
  const cards = mem.length >= 2 ? mem.map((x) => getChar(x.id)).filter(Boolean) : null;
  const speaker = cards ? (cards.find((x) => x.id === speakerId) || c) : null;
  let lore = selectLore({ characterId: c.id, history, settings: s });
  if (cards) {
    const all = cards.map((x) => selectLore({ characterId: x.id, history, settings: s }));
    const seenUsed = new Set();
    lore = { front: [...new Set(all.map((l) => l.front).filter(Boolean))].join('\n\n'), tail: [...new Set(all.flatMap((l) => l.tail))], used: all.flatMap((l) => l.used).filter((u) => !seenUsed.has(u.id) && seenUsed.add(u.id)) };
  }
  const group = cards ? { cards: cards.map((x) => ({ name: x.name, card: x.card })), speaker: { name: speaker.name, card: speaker.card } } : null;
  const W0 = getWorld(chat.character_id);
  const { messages, dropped } = buildMessages({
    settings: s, card: c.card, history, loreFront: lore.front, group, cont,
    tail: (dropped) => [
      ...lore.tail,
      ...(sem?.loreText ? [sem.loreText] : []),
      ...memoryTail({ chatId, characterId: c.id, droppedTurns: turnsInPrefix(history, dropped), settings: s, pickIds: sem?.memIds || null }),
      ...petTail(chatId, { char: c.name, user: s.user_name || '나' }),
      ...hamdokuTail(chatId, c.name),
      ...placeTail(chatId),
      ...Ph.phoneTail(chatId, s.user_name || '나'),
      impersonateRule(chat.impersonate, s.user_name || '나'),
      ...(userNoteRule(chat, s.user_name || '나', c.name) ? [userNoteRule(chat, s.user_name || '나', c.name)] : []),
      ...(chat.char_lang ? [chat.lang_scope === 'speech'
        ? `[언어] 서술은 한국어로 쓴다. 큰따옴표 안의 대사만 ${chat.char_lang}로 쓴다. ${s.user_name || '나'}의 대사도 ${chat.char_lang}로 오간 것이다.`
        : `[언어] 이 이야기의 대사와 서술은 ${chat.char_lang}로 쓴다. ${s.user_name || '나'}의 말도 ${chat.char_lang}로 오간 것이다.`] : []),
      ...(salonTail(chatId) ? [salonTail(chatId)] : []),
      ...(aquaTail(chatId) ? [aquaTail(chatId)] : []),
      ...(mailTail(chatId, c.name, s.user_name || '나') ? [mailTail(chatId, c.name, s.user_name || '나')] : []),
      ...(qnaTail(chatId, c.name, s.user_name || '나') ? [qnaTail(chatId, c.name, s.user_name || '나')] : []),
      ...(chat.world_on && W0?.on ? [worldTail(W0, latestState(chatId, listMessages(chatId).slice(0, history.length).map((m) => m.id)) || startState(chatId, W0), s.user_name || '나')] : []),
      ...(chat.status_on ? [statusTail(latestStatus(chatId, listMessages(chatId).slice(0, history.length).map((m) => m.id)), s.user_name || '나')].filter(Boolean) : []),
      ...(lengthRule(s) ? [lengthRule(s)] : [])
    ],
    // !카톡 같은 명령어로 시작하는 내 메시지면 그 턴에만 형식 지시를 맨 끝에 붙인다
    finalText: (() => { const u = [...history].reverse().find((h) => h.role === 'user'); const d = (u && directiveFor(u.content, c.card)) || ''; return [d, note ? `(이번 답변은 이렇게 다시 써 줘: ${note})` : ''].filter(Boolean).join('\n\n'); })()
  });
  return { chat, c, s, conn, model, lore, messages, dropped, speaker };
}

app.get('/api/chats/:id/prompt', (req, res) => {
  const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  let history = historyFor(chat.id);
  if (!history.length || history[history.length - 1].role !== 'user') history = [...history, { role: 'user', content: '(다음에 보낼 메시지 자리)' }];
  const mem = listMembers(chat.id);
  const { model, messages, dropped, s } = assemble(chat.id, history, null, mem.length >= 2 ? pickFirst({ members: mem, history, userText: history[history.length - 1].content }) : null);
  res.json({ model, dropped, messages, sampler: { temperature: Number(s.temperature), max_tokens: Number(s.max_tokens), ...samplerBody(s) }, system_chars: messages[0]?.content.length || 0 });
});

// 임베딩이 켜져 있으면 뜻으로 찾은 로어·기억을 미리 고른다 (실패해도 대화는 계속)
async function semanticFor(chatId, history) {
  const s = settingsFor(chatId);
  if (!s.embed_on) return null;
  const chat = db.prepare('SELECT character_id FROM chats WHERE id = ?').get(chatId);
  const used = new Set(selectLore({ characterId: chat.character_id, history, settings: s }).used.map((u) => u.id));
  try { return await semanticPick({ apiKey: orKey(), s, chatId, characterId: chat.character_id, history, usedLoreIds: used, booksFor, listMemories }); }
  catch (e) { console.warn('임베딩 실패:', e.message); return { loreText: '', memIds: null, found: [], error: e.message }; }
}

// 답변 하나를 써서 저장한다. 그룹이면 speakerId 캐릭터로.
async function writeOne({ chatId, targetId, history, speakerId, send, ctrl, live, kind = 'chat', note = '', cont = false }) {
  const sem = await semanticFor(chatId, history);
  const { chat, s, conn, model, lore, messages, dropped, speaker } = assemble(chatId, history, sem, speakerId, note, cont);
  // 연결마다 정한 추론 세기·공급자 순서가 있으면 그걸 쓴다
  const sp = { ...s, ...(conn.reasoning ? { reasoning_effort: conn.reasoning } : {}), ...(conn.providerOrder?.length ? { provider_order: conn.providerOrder } : {}) };
  const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(targetId);
  const swipes = parse(row.swipes, []);
  const idx = swipes.length && swipes[swipes.length - 1] === '' ? swipes.length - 1 : swipes.push('') - 1;
  let text = '';
  let think = '';
  const thinks = parse(row.thinking, []);
  const save = (usage) => {
    swipes[idx] = text;
    thinks[idx] = think;
    db.prepare('UPDATE messages SET swipes = ?, swipe_idx = ?, thinking = ?, usage = COALESCE(?, usage) WHERE id = ?').run(JSON.stringify(swipes), idx, JSON.stringify(thinks), usage ? JSON.stringify(usage) : null, targetId);
    touchChat(chatId);
  };
  live.id = targetId; live.text = ''; live.think = '';
  let lastSave = Date.now();
  save(null);
  send('start', { id: targetId, swipe_idx: idx, swipe_count: swipes.length, dropped, lore: lore.used, semantic: sem?.found || [], speaker: speaker ? { id: speaker.id, name: speaker.name } : null });
  try {
    const out = await streamChat({
      apiKey: conn.apiKey, base: conn.base, kind: conn.kind,
      signal: ctrl.signal,
      body: {
        model,
        messages,
        temperature: Number(s.temperature),
        max_tokens: Number(s.max_tokens),
        ...samplerBody(conn.kind === 'openrouter' ? sp : { ...sp, provider_order: [], provider_sort: '', provider_data_collection: '', provider_fallbacks: true }),
        ...(conn.kind === 'openrouter' ? { session_id: chatId } : {}) // 같은 채팅은 같은 공급자로 보내 캐시를 살린다
      },
      onDelta: (d) => { text += d; live.text = text; send('delta', { t: d }); if (Date.now() - lastSave > 2000) { lastSave = Date.now(); save(null); } },
      onThink: (d) => { think += d; live.think = think; send('think', { t: d }); },
      receipt: { chatId, messageId: targetId, kind, prefixHash: hashText(messages[0]?.content), dropped, tier: conn.kind === 'openrouter' && /\/flex$/i.test(String((sp.provider_order || [])[0] || '')) ? 'flex' : null }
    });
    text = applyRegex(out.text || text, s.regex_scripts, 'output');
    if (speaker) text = stripName(text, speaker.name);
    if (!chat.impersonate) text = cutImpersonation(text, s.user_name || '나');
    save(out.usage);
    send('done', { id: targetId, content: text, usage: out.usage, cache_ratio: cacheRatio(out.usage), receipt: out.receipt });
    return text;
  } catch (e) {
    if (speaker) text = stripName(text, speaker.name);
    save(null);
    throw e;
  }
}

// 한 번의 요청: 보통은 답 하나, 그룹이면 어울리는 캐릭터가 차례로 이어서 (최대 group_chain 명)
async function generate(req, res, { chatId, targetId, history, speakerId = null, userText = '', chain = false, note = '', cont = false }) {
  const send = sse(res);
  const ctrl = new AbortController(); // 멈추기 버튼(/stop)으로만 끊는다
  const live = { ctrl, id: targetId, text: '', think: '' };
  LIVE.set(chatId, live);
  try {
    let reply = await writeOne({ chatId, targetId, history, speakerId, send, ctrl, live, note, cont });
    const mem = listMembers(chatId);
    if (chain && mem.length >= 2) {
      const spoken = [speakerId];
      const max = Number(settingsFor(chatId).group_chain) || 2;
      for (;;) {
        if (ctrl.signal.aborted) break;
        const next = pickNext({ members: mem, spoken, userText, lastReply: reply, max });
        if (!next) break;
        spoken.push(next);
        const tid = newId();
        db.prepare('INSERT INTO messages(id, chat_id, seq, role, swipes, swipe_idx, created_at, speaker_id) VALUES(?,?,?,?,?,?,?,?)')
          .run(tid, chatId, nextSeq(chatId), 'assistant', JSON.stringify(['']), 0, now(), next);
        reply = await writeOne({ chatId, targetId: tid, history: historyFor(chatId).slice(0, -1), speakerId: next, send, ctrl, live });
      }
    }
    // 상태창이 켜진 방이면 마지막 답변의 상태를 뒤에서 만든다
    if (!ctrl.signal.aborted) { kickStatus(chatId); kickWorld(chatId); }
    // 답변이 끝나면 밀린 기억을 뒤에서 만든다 (화면은 기다리지 않음)
    catchUp(chatId, orKey()).then((made) => { if (made.length) console.log(`기억 생성 ${chatId}: ${made.join(', ')}`); })
      .catch((e) => console.warn(`기억 생성 실패 ${chatId}: ${e.message}`));
  } catch (e) {
    if (!ctrl.signal.aborted) send('error', { error: e.message });
  } finally {
    if (LIVE.get(chatId) === live) LIVE.delete(chatId);
  }
  if (!res.destroyed && !res.writableEnded) res.end();
}

// ---------- 인물 관계도·연표 ----------
const CHRON_BUSY = new Map(); // chatId → { step, of }
app.get('/api/chats/:id/chronicle', (req, res) => {
  const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  res.json({ ...getChronicle(chat.id), total: db.prepare('SELECT COUNT(*) AS n FROM messages WHERE chat_id = ?').get(chat.id).n, busy: CHRON_BUSY.get(chat.id) || null });
});
app.post('/api/chats/:id/chronicle', (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  if (CHRON_BUSY.has(chat.id)) return res.status(409).json({ error: '정리하는 중이에요.' });
  if (req.body?.reset) resetChronicle(chat.id);
  const s = getSettings();
  const c = getChar(chat.character_id);
  const pname = chat.persona_id ? db.prepare('SELECT name FROM personas WHERE id = ?').get(chat.persona_id)?.name : '';
  const userName = pname || s.user_name || '나';
  const names = new Map(listMembers(chat.id).map((x) => [x.id, x.name]));
  const lines = listMessages(chat.id).map((m, i) => ({ n: i + 1, who: m.role === 'user' ? userName : names.get(m.speaker_id) || c?.name || '캐릭터', text: String(m.content || '').trim() })).filter((l) => l.text);
  CHRON_BUSY.set(chat.id, { step: 0, of: 0 });
  mvJob(res, () => buildChronicle({ conn: resolveAux(s.mem_model || s.helper_model || '', chat), chatId: chat.id, lines, userName, charName: c?.name || '', onStep: (step, of) => CHRON_BUSY.set(chat.id, { step, of }) })
    .finally(() => CHRON_BUSY.delete(chat.id)));
});

// ---------- 🎲 이벤트 카드 · 🔍 캐릭터 점검 · ⚖️ 비교 ----------
app.post('/api/chats/:id/events', async (req, res) => {
  try {
    const P = phoneCtx(req.params.id);
    const mood = EVENT_MOODS.includes(req.body?.mood) ? req.body.mood : '아무거나';
    res.json(await makeEvents({ conn: resolveAux(P.s.helper_model || '', P.chat), chatId: P.chat.id, ctx: P.ctx, mood, wish: String(req.body?.wish || '').slice(0, 300) }));
  } catch (e) { res.status(400).json({ error: e.message }); }
});
const loreOf = (cid) => { const ids = booksFor(cid).filter((b) => !b.global).map((b) => b.id); return ids.length ? db.prepare(`SELECT * FROM lore_entries WHERE book_id IN (${ids.map(() => '?').join(',')}) AND enabled = 1`).all(...ids).map(entryRow) : []; };
app.get('/api/characters/:id/stats', (req, res) => {
  const c = getChar(req.params.id);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  res.json(cardStats(c.card, loreOf(c.id)));
});
app.post('/api/characters/:id/check', (req, res) => {
  const c = getChar(req.params.id);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  const s = getSettings();
  mvJob(res, () => checkCard({ conn: resolveAux(s.helper_model || '', null), card: c.card, lore: loreOf(c.id) }));
});
app.post('/api/characters/compare', (req, res) => {
  const a = getChar(req.body?.a), b = getChar(req.body?.b);
  if (!a || !b) return res.status(404).json({ error: '비교할 캐릭터 둘을 골라 주세요.' });
  if (a.id === b.id) return res.status(400).json({ error: '서로 다른 캐릭터를 골라 주세요.' });
  const s = getSettings();
  mvJob(res, () => compareCards({ conn: resolveAux(s.helper_model || '', null), a: { card: a.card, lore: loreOf(a.id) }, b: { card: b.card, lore: loreOf(b.id) } }));
});

// ---------- 💌 우편함 ----------
const MAIL_BUSY = new Set();
function storyDateOf(chatId) {
  const ids = listMessages(chatId).map((m) => m.id);
  return latestState(chatId, ids)?.time || latestStatus(chatId, ids)?.time || '';
}
function mailCtx(chatId) {
  const P = phoneCtx(chatId);
  const c = getChar(P.chat.character_id);
  return { P, charName: c?.name || P.cast[0]?.name || '캐릭터', conn: resolveChat(P.chat) };
}
function deliver(chatId, opt = {}) {
  if (MAIL_BUSY.has(chatId)) return false;
  MAIL_BUSY.add(chatId);
  const { P, charName, conn } = mailCtx(chatId);
  writeLetter({ conn, chatId, ctx: P.ctx, charName, storyDate: storyDateOf(chatId), ...opt })
    .catch((e) => console.warn(`편지 실패 ${chatId}: ${e.message}`)).finally(() => MAIL_BUSY.delete(chatId));
  return true;
}
// 🐶🐱 멍냥 Q&A
const QNA_BUSY = new Set();
function qnaCharReady(qid) {
  // 캐릭터 답을 미리 써 둔다 (유저가 답하기 전엔 안 보임)
  if (QNA_BUSY.has(qid)) return;
  QNA_BUSY.add(qid);
  const chatId = qnaChat(qid); const { P, charName, conn } = mailCtx(chatId);
  writeCharAnswer({ conn, qid, ctx: P.ctx, charName }).catch((e) => console.warn(`문답 답 실패 ${qid}: ${e.message}`)).finally(() => QNA_BUSY.delete(qid));
}
app.get('/api/chats/:id/qna', (req, res) => {
  const chat = db.prepare('SELECT id, qna_story FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  const today = todayQna(chat.id, okDay(req.query.day));
  if (!today.char_ready && req.query.warm !== '0') { try { qnaCharReady(today.id); } catch { /* 연결이 없으면 나중에 */ } }
  const { charName } = mailCtx(chat.id);
  res.json({ today, list: listQna(chat.id), story: !!chat.qna_story, charName, userName: settingsFor(chat.id).user_name || '나', busy: QNA_BUSY.has(today.id) });
});
app.put('/api/chats/:id/qna', (req, res) => {
  if ('story' in (req.body || {})) db.prepare('UPDATE chats SET qna_story = ? WHERE id = ?').run(req.body.story ? 1 : 0, req.params.id);
  res.json({ ok: true });
});
app.get('/api/qna/:qid', (req, res) => { const q = getQna(req.params.qid); q ? res.json({ qna: q, busy: QNA_BUSY.has(q.id) }) : res.status(404).json({ error: '질문을 찾지 못했어요.' }); });
app.post('/api/qna/:qid/change', (req, res) => { try { res.json(changeQuestion(req.params.qid, { custom: req.body?.custom })); } catch (e) { res.status(400).json({ error: e.message }); } });
// 내 답 저장 → (캐릭터 답이 아직이면 쓰고) 캐릭터가 첫 댓글을 단다
app.post('/api/qna/:qid/answer', (req, res) => {
  let first;
  try { first = !getQna(req.params.qid)?.open; saveUserAnswer(req.params.qid, req.body?.text); } catch (e) { return res.status(400).json({ error: e.message }); }
  const qid = req.params.qid;
  mvJob(res, async () => {
    const { P, charName, conn } = mailCtx(qnaChat(qid));
    for (let i = 0; i < 60 && QNA_BUSY.has(qid); i++) await new Promise((r) => setTimeout(r, 1000)); // 미리 쓰는 중이면 기다린다
    await writeCharAnswer({ conn, qid, ctx: P.ctx, charName });
    if (first && req.body?.react !== false) { try { await writeCharComment({ conn, qid, ctx: P.ctx, charName }); } catch (e) { console.warn(`문답 댓글 실패: ${e.message}`); } }
    return getQna(qid);
  });
});
app.post('/api/qna/:qid/comment', (req, res) => {
  const qid = req.params.qid;
  try { addComment(qid, 'user', req.body?.text); } catch (e) { return res.status(400).json({ error: e.message }); }
  if (req.body?.reply === false) return res.json({ qna: getQna(qid) });
  mvJob(res, async () => { const { P, charName, conn } = mailCtx(qnaChat(qid)); return writeCharComment({ conn, qid, ctx: P.ctx, charName }); });
});
app.post('/api/qna/:qid/reply', (req, res) => {
  const qid = req.params.qid;
  mvJob(res, async () => { const { P, charName, conn } = mailCtx(qnaChat(qid)); return writeCharComment({ conn, qid, ctx: P.ctx, charName }); });
});
app.delete('/api/qna/comment/:cid', (req, res) => { deleteComment(req.params.cid); res.json({ ok: true }); });

app.get('/api/chats/:id/mail', (req, res) => {
  const chat = db.prepare('SELECT id, mail_auto, mail_story FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  if (!MAIL_BUSY.has(chat.id) && shouldDeliver(chat.id)) deliver(chat.id);
  res.json({ list: listMail(chat.id), pending: MAIL_BUSY.has(chat.id), auto: !!chat.mail_auto, story: !!chat.mail_story, papers: PAPERS });
});
app.put('/api/chats/:id/mail', (req, res) => {
  if ('auto' in (req.body || {})) db.prepare('UPDATE chats SET mail_auto = ? WHERE id = ?').run(req.body.auto ? 1 : 0, req.params.id);
  if ('story' in (req.body || {})) db.prepare('UPDATE chats SET mail_story = ? WHERE id = ?').run(req.body.story ? 1 : 0, req.params.id);
  res.json({ ok: true });
});
// 지금 받기 (기다리기)
app.post('/api/chats/:id/mail/wait', async (req, res) => {
  const chatId = req.params.id;
  if (MAIL_BUSY.has(chatId)) return res.status(409).json({ error: '우체부가 오고 있어요.' });
  MAIL_BUSY.add(chatId);
  try {
    const { P, charName, conn } = mailCtx(chatId);
    res.json(await writeLetter({ conn, chatId, ctx: P.ctx, charName, storyDate: storyDateOf(chatId), want: ['letter', 'parcel'].includes(req.body?.want) ? req.body.want : 'any' }));
  } catch (e) { res.status(400).json({ error: e.message }); } finally { MAIL_BUSY.delete(chatId); }
});
// 보내기: 답장을 바라면 캐릭터 답장이 뒤에서 온다
app.post('/api/chats/:id/mail', (req, res) => {
  const b = req.body || {};
  if (!String(b.body || '').trim() && !(b.kind === 'parcel' && String(b.item || '').trim())) return res.status(400).json({ error: '편지 내용이나 보낼 선물을 적어 주세요.' });
  const out = saveMail(req.params.id, { dir: 'out', kind: b.kind, paper: b.paper, title: b.title || (b.kind === 'parcel' ? `${b.item} 보내요` : '편지'), body: b.body, item: b.item, item_desc: b.item_desc, story_date: storyDateOf(req.params.id), reply_to: b.reply_to || null });
  const waiting = b.want_reply !== false && deliver(req.params.id, { replyTo: out });
  res.json({ out, pending: waiting });
});
app.patch('/api/mail/:mid', (req, res) => {
  if (req.body?.read) db.prepare("UPDATE mail SET status = 'read', read_at = COALESCE(read_at, ?) WHERE id = ?").run(now(), req.params.mid);
  res.json(getMail(req.params.mid));
});
app.delete('/api/mail/:mid', (req, res) => { db.prepare('DELETE FROM mail WHERE id = ?').run(req.params.mid); res.json({ ok: true }); });

// ---------- 🐟 수족관 ----------
// 🐻 베어포켓: 원 제작자의 bearpocket.js를 사용자가 직접 올려서 쓴다 (저장소에는 넣지 않음).
// 간직한 글은 서버 DB(bp_kv)에 저장 — 폰·PC가 같이 보고, 숨숨집 백업에도 들어간다. AI에게는 보내지 않는다.
app.get('/api/ext/bearpocket', (req, res) => res.json(bpStatus()));
app.post('/api/ext/bearpocket', express.raw({ type: () => true, limit: '40mb' }), (req, res) => { try { res.json(bpInstall(req.body, String(req.query.name || ''))); } catch (e) { res.status(400).json({ error: e.message }); } });
app.delete('/api/ext/bearpocket', (req, res) => res.json(bpRemove()));
app.get('/ext/bearpocket.js', (req, res) => { const f = bpFile(); if (!f) return res.status(404).type('text/plain').send('// 베어포켓 파일이 아직 없어요'); res.setHeader('Cache-Control', 'no-cache'); res.type('application/javascript').sendFile(f); });
app.get('/api/bp/kv', (req, res) => res.json({ value: bpGet(String(req.query.key || '')) }));
app.put('/api/bp/kv', express.json({ limit: '40mb' }), (req, res) => { try { bpSet(String(req.body?.key || ''), req.body?.value); res.json({ ok: true }); } catch (e) { res.status(400).json({ error: e.message }); } });
app.delete('/api/bp/kv', (req, res) => { bpDel(String(req.query.key || '')); res.json({ ok: true }); });
app.get('/api/bp/all', (req, res) => res.json({ items: bpAll(String(req.query.prefix || '')) }));

app.get('/api/chats/:id/aqua', (req, res) => {
  const chat = db.prepare('SELECT id, aqua_story FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  res.json({ tank: loadTank(chat.id), species: SPECIES, decor: DECOR, story: !!chat.aqua_story });
});
app.post('/api/chats/:id/aqua', (req, res) => res.json({ tank: createTank(req.params.id, req.body || {}) }));
app.put('/api/chats/:id/aqua', (req, res) => { if ('story' in (req.body || {})) db.prepare('UPDATE chats SET aqua_story = ? WHERE id = ?').run(req.body.story ? 1 : 0, req.params.id); res.json({ ok: true }); });
app.get('/api/chats/:id/aqua/compat/:sp', (req, res) => { const t = loadTank(req.params.id); res.json({ warn: t ? compat(t, req.params.sp) : [] }); });
app.post('/api/chats/:id/aqua/:act', async (req, res) => {
  try {
    if (req.params.act === 'visit') {
      const { P, charName, conn } = mailCtx(req.params.id);
      return res.json(await aquaVisit({ conn, chatId: req.params.id, ctx: P.ctx, charName }));
    }
    res.json(aquaAct(req.params.id, req.params.act, req.body || {}));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ---------- 🍿 숨숨살롱 (동반 감상) ----------
function salonCtx(chatId) {
  const P = phoneCtx(chatId);
  const c = getChar(P.chat.character_id);
  return { P, charName: c?.name || P.cast[0]?.name || '캐릭터', conn: resolveChat(P.chat) };
}
app.get('/api/chats/:id/salon', (req, res) => {
  const chat = db.prepare('SELECT id FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  const live = liveSession(chat.id);
  res.json({ live: live ? sessionRow(live, true) : null, msgs: live ? listMsgs(live.id) : [], history: listSessions(chat.id).filter((x) => x.status === 'done') });
});
app.post('/api/chats/:id/salon', express.json({ limit: '30mb' }), (req, res) => {
  try { res.json(startSession(req.params.id, req.body || {})); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.put('/api/salon/:sid/pos', (req, res) => { setPos(req.params.sid, req.body?.pos); res.json({ ok: true }); });
app.patch('/api/salon/:sid', (req, res) => {
  if ('remember' in (req.body || {})) db.prepare('UPDATE salon_sessions SET remember = ? WHERE id = ?').run(req.body.remember ? 1 : 0, req.params.sid);
  res.json(sessionRow(getSession(req.params.sid)));
});
app.delete('/api/salon/:sid', (req, res) => {
  db.prepare('DELETE FROM salon_msgs WHERE session_id = ?').run(req.params.sid);
  db.prepare('DELETE FROM salon_sessions WHERE id = ?').run(req.params.sid);
  res.json({ ok: true });
});
app.post('/api/salon/:sid/say', express.json({ limit: '12mb' }), async (req, res) => {
  try {
    const ses = getSession(req.params.sid);
    if (!ses || ses.status !== 'live') return res.status(404).json({ error: '진행 중인 감상이 없어요.' });
    const b = req.body || {};
    const mode = ['talk', 'scene', 'note', 'page', 'pause', 'start'].includes(b.mode) ? b.mode : 'talk';
    if (b.pos != null) setPos(ses.id, b.pos);
    const image = typeof b.image === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,/.test(b.image) && b.image.length < 11_000_000 ? b.image : null;
    let user = null;
    if (['talk', 'scene', 'note'].includes(mode)) {
      const text = String(b.text || '').trim();
      if (!text && !image) return res.status(400).json({ error: '할 말을 적어 주세요.' });
      user = addMsg(ses.id, mode === 'talk' ? 'user' : mode, text || '(장면 캡처)', getSession(ses.id).pos, image);
    }
    if (mode === 'note' || b.silent) return res.json({ user, reply: null });
    const { P, charName, conn } = salonCtx(ses.chat_id);
    const text = await salonReact({ conn, ctx: P.ctx, charName, ses: getSession(ses.id), mode, image });
    res.json({ user, reply: addMsg(ses.id, 'char', text, getSession(ses.id).pos) });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/salon/:sid/end', async (req, res) => {
  try {
    const ses = getSession(req.params.sid);
    if (!ses) return res.status(404).json({ error: '감상이 없어요.' });
    const { P, charName, conn } = salonCtx(ses.chat_id);
    res.json(await salonFinish({ conn, ctx: P.ctx, charName, ses }));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ---------- OOC 제작소 ----------
app.post('/api/ooc/make', async (req, res) => {
  try {
    const b = req.body || {}; const s = getSettings();
    const chat = b.chat_id ? db.prepare('SELECT * FROM chats WHERE id = ?').get(b.chat_id) : null;
    const c = chat ? getChar(chat.character_id) : null;
    const pname = chat?.persona_id ? db.prepare('SELECT name FROM personas WHERE id = ?').get(chat.persona_id)?.name : '';
    res.json(await makeOoc({ conn: resolveAux(s.helper_model || '', chat), want: b.want, mode: b.mode, charName: c?.name || '', userName: pname || s.user_name || '' }));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ---------- 세계관 (다인물·시뮬레이터) ----------
app.post('/api/worlds', (req, res) => res.json({ id: createWorldCharacter(req.body?.title) }));
app.get('/api/characters/:id/world', (req, res) => {
  const c = getChar(req.params.id);
  if (!c) return res.status(404).json({ error: '캐릭터가 없어요.' });
  res.json({ name: c.name, world: getWorld(c.id) });
});
app.put('/api/characters/:id/world', (req, res) => { try { res.json(saveWorld(req.params.id, req.body || {})); } catch (e) { res.status(400).json({ error: e.message }); } });
app.post('/api/characters/:id/world/apply', (req, res) => { try { res.json(applyWorld(req.params.id)); } catch (e) { res.status(400).json({ error: e.message }); } });
app.post('/api/characters/:id/world/draft', (req, res) => {
  if (!getChar(req.params.id)) return res.status(404).json({ error: '캐릭터가 없어요.' });
  const s = getSettings();
  mvJob(res, () => draftWorld({ conn: resolveAux(s.world_model || s.helper_model || '', null), idea: req.body?.idea, section: req.body?.section, world: req.body?.world || getWorld(req.params.id) || {} }));
});
const WORLD_BUSY = new Set();
const WORLD_ERR = new Map();
async function runWorld(chatId, messageId) {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
  const w = getWorld(chat.character_id);
  if (!w?.on) throw new Error('이 캐릭터엔 세계관이 없어요.');
  const msgs = listMessages(chatId);
  const idx = msgs.findIndex((m) => m.id === messageId);
  if (idx < 0) throw new Error('메시지가 없어요.');
  const P = phoneCtx(chatId);
  const hist = historyFor(chatId, msgs.slice(0, idx + 1));
  const recent = hist.slice(-6).map((h) => `${h.role === 'user' ? P.ctx.userName : '진행'}: ${h.content.trim().slice(0, 3000)}`).join('\n\n');
  const prev = latestState(chatId, msgs.slice(0, idx).map((m) => m.id)) || startState(chatId, w);
  const st = await makeWorldState({ conn: resolveAux(P.s.world_model || P.s.status_model, P.chat), chatId, w, ctx: { ...P.ctx, recent }, prev });
  return saveState(chatId, messageId, st);
}
function kickWorld(chatId, messageId = null) {
  const chat = db.prepare('SELECT world_on, character_id FROM chats WHERE id = ?').get(chatId);
  if (!chat?.world_on || WORLD_BUSY.has(chatId) || !getWorld(chat.character_id)?.on) return false;
  const mid = messageId || lastAssistantId(chatId); if (!mid) return false;
  WORLD_BUSY.add(chatId); WORLD_ERR.delete(chatId);
  runWorld(chatId, mid).catch((e) => { WORLD_ERR.set(chatId, { message_id: mid, error: e.message }); console.warn(`세계 상태 실패 ${chatId}: ${e.message}`); }).finally(() => WORLD_BUSY.delete(chatId));
  return true;
}
app.get('/api/chats/:id/world', (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  const w = getWorld(chat.character_id);
  if (!w?.on) return res.json({ world: null });
  const ids = listMessages(chat.id).map((m) => m.id);
  const st = latestState(chat.id, ids);
  res.json({ world: w, on: !!chat.world_on, busy: WORLD_BUSY.has(chat.id), error: WORLD_ERR.get(chat.id) || null, state: st || startState(chat.id, w), start: !st });
});
app.put('/api/chats/:id/world', (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  if ('on' in (req.body || {})) db.prepare('UPDATE chats SET world_on = ? WHERE id = ?').run(req.body.on ? 1 : 0, chat.id);
  if (req.body?.state) {
    const w = getWorld(chat.character_id);
    const st = cleanState(req.body.state, w);
    const cur = latestState(chat.id, listMessages(chat.id).map((m) => m.id));
    if (cur) saveState(chat.id, cur.message_id, st, true);
    else db.prepare('UPDATE chats SET world_start = ? WHERE id = ?').run(JSON.stringify(st), chat.id);
  }
  res.json({ ok: true });
});
app.post('/api/chats/:id/world/refresh', async (req, res) => {
  const chatId = req.params.id;
  if (WORLD_BUSY.has(chatId)) return res.status(409).json({ error: '세계 상태를 정리하는 중이에요.' });
  const mid = lastAssistantId(chatId);
  if (!mid) return res.status(400).json({ error: '아직 답변이 없어요.' });
  WORLD_BUSY.add(chatId); WORLD_ERR.delete(chatId);
  try { res.json(await runWorld(chatId, mid)); } catch (e) { WORLD_ERR.set(chatId, { message_id: mid, error: e.message }); res.status(400).json({ error: e.message }); } finally { WORLD_BUSY.delete(chatId); }
});

// ---------- 상태창 ----------
if (!db.prepare('PRAGMA table_info(messages)').all().some((x) => x.name === 'bookmark')) db.exec('ALTER TABLE messages ADD COLUMN bookmark INTEGER NOT NULL DEFAULT 0');
if (!db.prepare('PRAGMA table_info(messages)').all().some((x) => x.name === 'bookmark_note')) db.exec("ALTER TABLE messages ADD COLUMN bookmark_note TEXT NOT NULL DEFAULT ''");
const STATUS_BUSY = new Set();
const STATUS_ERR = new Map(); // chatId → { message_id, error }
function lastAssistantId(chatId) { return [...listMessages(chatId)].reverse().find((m) => m.role === 'assistant' && m.content.trim())?.id || null; }
async function runStatus(chatId, messageId) {
  const msgs = listMessages(chatId);
  const idx = msgs.findIndex((m) => m.id === messageId);
  if (idx < 0) throw new Error('메시지가 없어요.');
  const P = phoneCtx(chatId);
  const hist = historyFor(chatId, msgs.slice(0, idx + 1));
  const one = P.cast.length === 1 ? P.cast[0].name : null;
  const recent = hist.slice(-8).map((h) => `${h.role === 'user' ? P.ctx.userName : one || ''}${h.role === 'user' || one ? ': ' : ''}${h.content.trim().slice(0, 2500)}`).join('\n\n');
  const prev = latestStatus(chatId, msgs.slice(0, idx).map((m) => m.id));
  const st = await makeStatus({ conn: resolveAux(P.s.status_model, P.chat), chatId, ctx: { ...P.ctx, recent }, prev });
  return saveStatus(chatId, messageId, st);
}
function kickStatus(chatId, messageId = null) {
  const chat = db.prepare('SELECT status_on FROM chats WHERE id = ?').get(chatId);
  if (!chat?.status_on || STATUS_BUSY.has(chatId)) return false;
  const mid = messageId || lastAssistantId(chatId); if (!mid) return false;
  STATUS_BUSY.add(chatId);
  STATUS_ERR.delete(chatId);
  runStatus(chatId, mid).catch((e) => { STATUS_ERR.set(chatId, { message_id: mid, error: e.message }); console.warn(`상태창 실패 ${chatId}: ${e.message}`); }).finally(() => STATUS_BUSY.delete(chatId));
  return true;
}
app.get('/api/chats/:id/status', (req, res) => {
  const chat = db.prepare('SELECT status_on FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  res.json({ on: !!chat.status_on, busy: STATUS_BUSY.has(req.params.id), error: STATUS_ERR.get(req.params.id) || null, list: listStatus(req.params.id) });
});
app.post('/api/chats/:id/status/refresh', async (req, res) => {
  const chatId = req.params.id;
  if (STATUS_BUSY.has(chatId)) return res.status(409).json({ error: '상태창을 만드는 중이에요.' });
  const mid = req.body?.message_id || lastAssistantId(chatId);
  if (!mid) return res.status(400).json({ error: '아직 캐릭터의 답이 없어요.' });
  STATUS_BUSY.add(chatId); STATUS_ERR.delete(chatId);
  try { res.json(await runStatus(chatId, mid)); } catch (e) { STATUS_ERR.set(chatId, { message_id: mid, error: e.message }); res.status(400).json({ error: e.message }); } finally { STATUS_BUSY.delete(chatId); }
});
// 번역·병기
app.post('/api/messages/:id/translate', async (req, res) => {
  const m = db.prepare('SELECT id, chat_id FROM messages WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: '메시지가 없어요.' });
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(m.chat_id);
  const s = settingsFor(chat.id);
  const mem = listMembers(chat.id);
  const names = [...(mem.length >= 2 ? mem.map((x) => x.name) : [getChar(chat.character_id)?.name]), s.user_name].filter(Boolean);
  try { res.json(await translateLines({ conn: resolveAux(s.translate_model, chat), chatId: chat.id, messageId: m.id, lines: req.body?.lines, hash: String(req.body?.hash || ''), lang: s.translate_lang || '한국어', names })); }
  catch (e) { res.status(400).json({ error: e.message }); }
});
app.put('/api/status/:mid', (req, res) => {
  const cur = getStatus(req.params.mid); if (!cur) return res.status(404).json({ error: '상태창이 없어요.' });
  const row = db.prepare('SELECT chat_id FROM status WHERE message_id = ?').get(req.params.mid);
  res.json(saveStatus(row.chat_id, req.params.mid, cleanStatus(req.body || {}), true));
});
app.delete('/api/status/:mid', (req, res) => { deleteStatus(req.params.mid); res.json({ ok: true }); });

function newAnswer(chatId, speakerId) {
  const id = newId();
  db.prepare('INSERT INTO messages(id, chat_id, seq, role, swipes, swipe_idx, created_at, speaker_id) VALUES(?,?,?,?,?,?,?,?)')
    .run(id, chatId, nextSeq(chatId), 'assistant', JSON.stringify(['']), 0, now(), speakerId || null);
  return id;
}

app.post('/api/chats/:id/send', async (req, res) => {
  if (LIVE.has(req.params.id)) return res.status(409).json({ error: '아직 답을 쓰는 중이에요.' });
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  let userText = applyRegex(String(req.body?.text || '').trim(), settingsFor(req.params.id).regex_scripts, 'input').trim();
  let orig = null;
  // 캐릭터 언어가 정해진 방: 내 한국어를 그 언어로 바꿔 보내고, 원문은 따로 남긴다
  if (userText && chat.char_lang) {
    try {
      const s = settingsFor(chat.id); const mem = listMembers(chat.id);
      const names = [...(mem.length >= 2 ? mem.map((x) => x.name) : [getChar(chat.character_id)?.name]), s.user_name].filter(Boolean);
      const t = await translateOutgoing({ conn: resolveAux(s.translate_model, chat), chatId: chat.id, text: userText, lang: chat.char_lang, names, scope: chat.lang_scope });
      if (t) { orig = userText; userText = t; }
    } catch (e) { return res.status(400).json({ error: `내 메시지를 ${chat.char_lang}로 못 바꿨어요: ${e.message}` }); }
  }
  if (userText) {
    db.prepare('INSERT INTO messages(id, chat_id, seq, role, swipes, swipe_idx, created_at, orig) VALUES(?,?,?,?,?,?,?,?)')
      .run(newId(), chat.id, nextSeq(chat.id), 'user', JSON.stringify([userText]), 0, now(), orig);
  }
  const history = historyFor(chat.id);
  if (!history.length || history[history.length - 1].role !== 'user') return res.status(400).json({ error: '보낼 내용이 없어요.' });
  const mem = listMembers(chat.id);
  const group = mem.length >= 2;
  const lastUser = userText || history[history.length - 1].content;
  const speakerId = group ? (mem.some((m) => m.id === req.body?.speaker_id) ? req.body.speaker_id : pickFirst({ members: mem, history, userText: lastUser })) : null;
  if (group && !speakerId) return res.status(400).json({ error: '말할 수 있는 캐릭터가 없어요. 멤버의 쉬기를 풀어 주세요.' });
  const targetId = newAnswer(chat.id, speakerId);
  await generate(req, res, { chatId: chat.id, targetId, history, speakerId, userText: lastUser, chain: group && !req.body?.speaker_id });
});

// 이어서 쓰기: 내 메시지 없이 답변을 한 번 더 (마지막이 답변일 때)
app.post('/api/chats/:id/continue', async (req, res) => {
  if (LIVE.has(req.params.id)) return res.status(409).json({ error: '아직 답을 쓰는 중이에요.' });
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  const history = historyFor(chat.id);
  if (!history.length) return res.status(400).json({ error: '먼저 이야기를 시작해 주세요.' });
  const mem = listMembers(chat.id);
  const group = mem.length >= 2;
  const speakerId = group ? pickFirst({ members: mem, history, userText: '' }) : null;
  if (group && !speakerId) return res.status(400).json({ error: '말할 수 있는 캐릭터가 없어요. 멤버의 쉬기를 풀어 주세요.' });
  const targetId = newAnswer(chat.id, speakerId);
  await generate(req, res, { chatId: chat.id, targetId, history, speakerId, cont: true });
});

// 그룹: 이 캐릭터가 지금 말하게 (내 메시지 없이)
app.post('/api/chats/:id/speak', async (req, res) => {
  if (LIVE.has(req.params.id)) return res.status(409).json({ error: '아직 답을 쓰는 중이에요.' });
  const mem = listMembers(req.params.id);
  const who = mem.find((m) => m.id === req.body?.speaker_id);
  if (!who) return res.status(400).json({ error: '이 대화방의 멤버가 아니에요.' });
  const history = historyFor(req.params.id);
  if (!history.length) return res.status(400).json({ error: '먼저 이야기를 시작해 주세요.' });
  const targetId = newAnswer(req.params.id, who.id);
  await generate(req, res, { chatId: req.params.id, targetId, history, speakerId: who.id });
});

app.post('/api/chats/:id/regenerate', async (req, res) => {
  if (LIVE.has(req.params.id)) return res.status(409).json({ error: '아직 답을 쓰는 중이에요.' });
  const msgs = listMessages(req.params.id);
  const last = msgs[msgs.length - 1];
  if (!last || last.role !== 'assistant' || msgs.length < 2) return res.status(400).json({ error: '다시 쓸 답변이 없어요.' });
  const history = historyFor(req.params.id, msgs.slice(0, -1));
  const note = String(req.body?.note || '').trim().slice(0, 1000);
  await generate(req, res, { chatId: req.params.id, targetId: last.id, history, speakerId: last.speaker_id || null, note });
});

// ---------- 모드 변수 ({{#if .이름 == 값}}) ----------
app.get('/api/prompt-vars', (req, res) => {
  const g = getSettings();
  const chat = req.query.chat ? db.prepare('SELECT prompt_vars FROM chats WHERE id = ?').get(req.query.chat) : null;
  let cv = {}; try { cv = JSON.parse(chat?.prompt_vars || '{}'); } catch { /* */ }
  res.json({ vars: scanVars(promptTexts(g)), global: g.prompt_vars || {}, chat: cv });
});
app.put('/api/chats/:id/prompt-vars', (req, res) => {
  const v = Object.fromEntries(Object.entries(req.body?.vars || {}).filter(([k, x]) => k && x != null && String(x) !== '').map(([k, x]) => [String(k).slice(0, 60), String(x).slice(0, 200)]));
  db.prepare('UPDATE chats SET prompt_vars = ? WHERE id = ?').run(JSON.stringify(v), req.params.id);
  res.json({ chat: v });
});

// ---------- 숨숨폰 ----------
function phoneCtx(chatId) {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
  if (!chat) throw new Error('채팅이 없어요.');
  const s = settingsFor(chatId);
  const userName = s.user_name || '나';
  const mem = listMembers(chatId);
  const castChars = (mem.length >= 2 ? mem.map((m) => getChar(m.id)) : [getChar(chat.character_id)]).filter(Boolean);
  const fill = (t, name) => fillMacros(t || '', { char: name, user: userName });
  const history = historyFor(chatId);
  const lore = selectLore({ characterId: chat.character_id, history, settings: s });
  const mems = db.prepare("SELECT kind, no, text FROM memories WHERE chat_id = ? AND (kind = 'long' OR merged_into IS NULL) ORDER BY start_turn").all(chatId);
  const one = castChars.length === 1 ? castChars[0].name : null;
  const recent = history.slice(-10).map((h) => `${h.role === 'user' ? userName : one || ''}${h.role === 'user' || one ? ': ' : ''}${h.content.trim().slice(0, 1200)}`).join('\n\n');
  return {
    chat, s,
    conn: resolveAux(s.phone_model, chat),
    cast: castChars.map((c) => ({ id: c.id, name: c.name })),
    ctx: {
      userName, persona: fill(s.user_persona, castChars[0]?.name).slice(0, 1200),
      cast: castChars.map((c) => ({ name: c.name, brief: [fill(c.card.description, c.name), c.card.personality ? `성격: ${fill(c.card.personality, c.name)}` : ''].filter(Boolean).join('\n').slice(0, 1800) })),
      lore: [lore.front, ...lore.tail].filter(Boolean).join('\n\n').slice(0, 3000),
      memories: mems.map((m) => m.text).join('\n').slice(0, 2500),
      recent: recent || '(아직 이야기가 시작되지 않았어요)'
    }
  };
}
const phoneTry = (fn) => async (req, res) => { try { res.json(await fn(req)); } catch (e) { res.status(400).json({ error: e.message }); } };
const pc = (req) => { const x = phoneCtx(req.params.id); Ph.ensureCast(req.params.id, x.cast); return x; };
app.get('/api/chats/:id/phone', phoneTry((req) => {
  const x = pc(req); const owner = String(req.query.owner || 'me');
  return { config: Ph.phoneConfig(req.params.id), nai: hasNaiToken(), user_name: x.ctx.userName, contacts: Ph.listContacts(req.params.id), threads: Ph.listThreads(req.params.id, owner),
    unread: { me: Ph.listThreads(req.params.id, 'me').reduce((a, t) => a + t.unread, 0) }, weather: Ph.getWeather(req.params.id), events: Ph.listEvents(req.params.id).filter((e) => !e.done).length };
}));
app.put('/api/chats/:id/phone/config', phoneTry((req) => Ph.savePhoneConfig(req.params.id, req.body || {})));
// 연락처
app.post('/api/chats/:id/phone/contacts', phoneTry((req) => Ph.addContact(req.params.id, req.body || {})));
app.post('/api/chats/:id/phone/contacts/discover', phoneTry(async (req) => { const x = pc(req); return Ph.discoverContacts({ conn: x.conn, chatId: req.params.id, ctx: x.ctx }); }));
app.put('/api/phone/contacts/:cid', phoneTry((req) => Ph.updateContact(req.params.cid, req.body || {})));
app.delete('/api/phone/contacts/:cid', phoneTry((req) => (Ph.deleteContact(req.params.cid), { ok: true })));
// 메시지
app.post('/api/chats/:id/phone/threads', phoneTry((req) => Ph.openThread(req.params.id, 'me', ['me', ...(req.body?.members || [])], req.body?.title)));
app.get('/api/phone/threads/:tid', phoneTry((req) => { const t = Ph.getThread(req.params.tid); if (!t) throw new Error('대화방이 없어요.'); if (req.query.read === '1') Ph.readThread(t.id); return { thread: t, messages: Ph.threadMsgs(t.id) }; }));
app.delete('/api/phone/threads/:tid', phoneTry((req) => (Ph.deleteThread(req.params.tid), { ok: true })));
app.delete('/api/phone/msgs/:mid', phoneTry((req) => (Ph.deleteMsg(req.params.mid), { ok: true })));
app.post('/api/phone/threads/:tid/send', phoneTry((req) => {
  const t = Ph.getThread(req.params.tid); if (!t || t.owner !== 'me') throw new Error('내 폰 대화방에서만 보낼 수 있어요.');
  const text = String(req.body?.text || '').trim(); if (!text) throw new Error('보낼 내용이 없어요.');
  return Ph.addMsg(t.id, 'me', text, req.body?.kind || 'text');
}));
app.post('/api/phone/threads/:tid/reply', phoneTry(async (req) => {
  const t = Ph.getThread(req.params.tid); if (!t || t.owner !== 'me') throw new Error('내 폰 대화방에서만 답장을 받을 수 있어요.');
  const x = phoneCtx(t.chat_id); const made = await Ph.replyThread({ conn: x.conn, chatId: t.chat_id, ctx: x.ctx, threadId: t.id }); Ph.readThread(t.id); return made;
}));
app.post('/api/chats/:id/phone/peek', phoneTry(async (req) => { const x = pc(req); return Ph.peekPhone({ conn: x.conn, chatId: req.params.id, ctx: x.ctx, ownerId: req.body?.owner }); }));
// 메모
app.get('/api/chats/:id/phone/notes', phoneTry((req) => Ph.listNotes(req.params.id, String(req.query.owner || 'me'))));
app.post('/api/chats/:id/phone/notes', phoneTry((req) => Ph.saveNote(req.params.id, null, { ...req.body, owner: 'me' })));
app.put('/api/phone/notes/:nid', phoneTry((req) => Ph.saveNote(null, req.params.nid, req.body || {})));
app.delete('/api/phone/notes/:nid', phoneTry((req) => (Ph.deleteNote(req.params.nid), { ok: true })));
app.post('/api/chats/:id/phone/diary', phoneTry(async (req) => { const x = pc(req); return Ph.writeDiary({ conn: x.conn, chatId: req.params.id, ctx: x.ctx, ownerId: req.body?.owner }); }));
// SNS
app.get('/api/chats/:id/phone/sns/:app', phoneTry((req) => Ph.listPosts(req.params.id, req.params.app)));
app.post('/api/chats/:id/phone/sns/:app/refresh', phoneTry(async (req) => { const x = pc(req); await Ph.refreshSns({ conn: x.conn, chatId: req.params.id, ctx: x.ctx, app: req.params.app }); kickSnsImages(); return Ph.listPosts(req.params.id, req.params.app); }));
app.post('/api/chats/:id/phone/sns/:app/charpost', phoneTry(async (req) => { const x = pc(req); await Ph.charPost({ conn: x.conn, chatId: req.params.id, ctx: x.ctx, app: req.params.app, ownerId: req.body?.owner }); kickSnsImages(); return Ph.listPosts(req.params.id, req.params.app); }));
app.post('/api/chats/:id/phone/sns/:app/post', phoneTry(async (req) => {
  const text = String(req.body?.text || '').trim(); if (!text) throw new Error('올릴 글을 적어 주세요.');
  const x = pc(req); const desc = String(req.body?.photo || '').trim().slice(0, 300);
  const cfg = Ph.phoneConfig(req.params.id);
  const prompt = desc && cfg.sns_photo && hasNaiToken() ? await Ph.photoTags({ conn: x.conn, chatId: req.params.id, ctx: x.ctx, desc }).catch(() => null) : null;
  const pid = Ph.addPost(req.params.id, req.params.app, { author: x.ctx.userName, handle: 'me', location: req.body?.location || '', text, mine: true, image_desc: desc, image_prompt: prompt, photo: !!prompt });
  kickSnsImages();
  await Ph.snsReact({ conn: x.conn, chatId: req.params.id, ctx: x.ctx, postId: pid }).catch((e) => console.warn('SNS 반응 실패:', e.message));
  return Ph.listPosts(req.params.id, req.params.app);
}));
app.post('/api/phone/posts/:pid/comment', phoneTry(async (req) => {
  const p = db.prepare('SELECT * FROM phone_posts WHERE id = ?').get(req.params.pid); if (!p) throw new Error('게시물이 없어요.');
  const x = phoneCtx(p.chat_id); const text = String(req.body?.text || '').trim(); if (!text) throw new Error('댓글을 적어 주세요.');
  Ph.addComment(p.id, { author: x.ctx.userName, text, mine: true });
  await Ph.snsReact({ conn: x.conn, chatId: p.chat_id, ctx: x.ctx, postId: p.id }).catch((e) => console.warn('SNS 반응 실패:', e.message));
  return Ph.listPosts(p.chat_id, p.app).find((q) => q.id === p.id);
}));
app.post('/api/phone/posts/:pid/like', phoneTry((req) => (Ph.likePost(req.params.pid), { ok: true })));
app.post('/api/phone/posts/:pid/save', phoneTry((req) => (Ph.savePost(req.params.pid), { ok: true })));
app.post('/api/phone/posts/:pid/image/retry', phoneTry((req) => (Ph.retryPostImage(req.params.pid), kickSnsImages(), { ok: true })));
app.get('/api/phone/posts/:pid/image', (req, res) => {
  const img = Ph.postImage(req.params.pid); if (!img) return res.status(404).end();
  res.setHeader('Content-Type', 'image/png'); res.setHeader('Cache-Control', 'private, max-age=31536000, immutable'); res.send(img);
});
// SNS 사진: 한 장씩 차례로 NAI에 그린다 (NAI는 동시 생성 제한이 있어서)
let snsImgBusy = false;
async function kickSnsImages() {
  if (snsImgBusy) return; snsImgBusy = true;
  try {
    for (let k = 0; k < 30; k++) {
      const p = Ph.nextPendingImage(); if (!p) break;
      try {
        if (!hasNaiToken()) throw new Error('NAI 토큰이 없어요');
        const s = settingsFor(p.chat_id); const pr = JSON.parse(p.image_prompt || '{}');
        const contacts = Ph.listContacts(p.chat_id);
        const chars = (pr.chars || []).map((c, i, arr) => {
          const ct = contacts.find((x) => x.name === c.name);
          const art = ct?.character_id ? getArt(ct.character_id) : null;
          const look = art?.tags || (c.name === (s.user_name || '나') ? s.nai_user_tags : '');
          return { name: c.name, prompt: [look, c.tags].filter(Boolean).join(', '), uc: art?.negative || '', x: arr.length > 1 ? 0.2 + (0.6 * i) / (arr.length - 1) : 0.5, y: 0.5 };
        });
        const { png } = await naiGenerate({ s, base: pr.scene || '', chars, size: p.app === 'chirp' ? 'landscape' : 'portrait' });
        Ph.setPostImage(p.id, png);
      } catch (e) { Ph.failPostImage(p.id, e.message); console.warn('SNS 사진 실패:', e.message); }
    }
  } finally { snsImgBusy = false; }
}
setTimeout(kickSnsImages, 5000).unref();
app.delete('/api/phone/posts/:pid', phoneTry((req) => (Ph.deletePost(req.params.pid), { ok: true })));
// 일정 · 날씨
app.get('/api/chats/:id/phone/events', phoneTry((req) => Ph.listEvents(req.params.id)));
app.post('/api/chats/:id/phone/events', phoneTry((req) => (Ph.saveEvent(req.params.id, null, req.body || {}), Ph.listEvents(req.params.id))));
app.put('/api/phone/events/:eid', phoneTry((req) => { const e = db.prepare('SELECT chat_id FROM phone_events WHERE id = ?').get(req.params.eid); Ph.saveEvent(e.chat_id, req.params.eid, req.body || {}); return Ph.listEvents(e.chat_id); }));
app.delete('/api/phone/events/:eid', phoneTry((req) => (Ph.deleteEvent(req.params.eid), { ok: true })));
app.post('/api/chats/:id/phone/events/discover', phoneTry(async (req) => { const x = pc(req); await Ph.discoverEvents({ conn: x.conn, chatId: req.params.id, ctx: x.ctx }); return Ph.listEvents(req.params.id); }));
app.post('/api/chats/:id/phone/weather', phoneTry(async (req) => { const x = pc(req); return Ph.makeWeather({ conn: x.conn, chatId: req.params.id, ctx: x.ctx }); }));
// 브라우저
app.get('/api/chats/:id/phone/browser', phoneTry((req) => Ph.listBrowse(req.params.id, String(req.query.owner || 'me'))));
app.post('/api/chats/:id/phone/browser/search', phoneTry(async (req) => { const q = String(req.body?.q || '').trim(); if (!q) throw new Error('검색어를 적어 주세요.'); const x = pc(req); return Ph.webSearch({ conn: x.conn, chatId: req.params.id, ctx: x.ctx, owner: String(req.body?.owner || 'me'), q }); }));
app.post('/api/chats/:id/phone/browser/open', phoneTry(async (req) => { const x = pc(req); return Ph.webOpen({ conn: x.conn, chatId: req.params.id, ctx: x.ctx, owner: String(req.body?.owner || 'me'), link: req.body?.link || {} }); }));
app.post('/api/chats/:id/phone/browser/peek', phoneTry(async (req) => { const x = pc(req); return Ph.peekBrowser({ conn: x.conn, chatId: req.params.id, ctx: x.ctx, owner: req.body?.owner }); }));
app.get('/api/phone/browse/:bid', phoneTry((req) => Ph.getBrowse(req.params.bid)));
app.post('/api/phone/browse/:bid/fill', phoneTry(async (req) => { const b = Ph.getBrowse(req.params.bid); const x = phoneCtx(b.chat_id); return Ph.fillSearch({ conn: x.conn, chatId: b.chat_id, ctx: x.ctx, id: b.id }); }));
app.delete('/api/phone/browse/:bid', phoneTry((req) => (Ph.deleteBrowse(req.params.bid), { ok: true })));
// 너튜브 · 너튜브 뮤직 · 클롸드
const mApp = (req) => { const a = req.params.app; if (!Ph.MEDIA_APPS.includes(a)) throw new Error('없는 앱이에요.'); return a; };
const mOwner = (req) => String(req.body?.owner || req.query.owner || 'me');
app.get('/api/chats/:id/phone/media/:app', phoneTry((req) => Ph.listMedia(req.params.id, mOwner(req), mApp(req))));
app.get('/api/phone/media/:mid', phoneTry((req) => Ph.getMedia(req.params.mid) || (() => { throw new Error('기록이 없어요.'); })()));
app.post('/api/chats/:id/phone/media/:app/feed', phoneTry(async (req) => { const a = mApp(req); const x = pc(req); const args = { conn: x.conn, chatId: req.params.id, ctx: x.ctx, owner: mOwner(req), q: String(req.body?.q || '').trim().slice(0, 100) }; return a === 'music' ? Ph.musicFeed(args) : Ph.tubeFeed(args); }));
app.post('/api/chats/:id/phone/media/:app/open', phoneTry(async (req) => { const a = mApp(req); const x = pc(req); const args = { conn: x.conn, chatId: req.params.id, ctx: x.ctx, owner: mOwner(req) }; return a === 'music' ? Ph.musicOpen({ ...args, track: req.body?.item }) : Ph.tubeOpen({ ...args, video: req.body?.item }); }));
app.post('/api/chats/:id/phone/media/:app/peek', phoneTry(async (req) => { const a = mApp(req); const x = pc(req); const args = { conn: x.conn, chatId: req.params.id, ctx: x.ctx, owner: mOwner(req) }; return a === 'music' ? Ph.musicPeek(args) : a === 'claude' ? Ph.claudePeek(args) : Ph.tubePeek(args); }));
app.post('/api/chats/:id/phone/claude/send', phoneTry(async (req) => { const t = String(req.body?.text || '').trim(); if (!t) throw new Error('물어볼 말을 적어 주세요.'); const x = pc(req); return Ph.claudeSend({ conn: x.conn, chatId: req.params.id, ctx: x.ctx, threadId: req.body?.thread_id || null, text: t }); }));
app.post('/api/chats/:id/phone/life/:app', phoneTry(async (req) => { const a = req.params.app; if (!Ph.LIFE_APPS.includes(a)) throw new Error('없는 앱이에요.'); const x = pc(req); return Ph.lifeApp({ conn: x.conn, chatId: req.params.id, ctx: x.ctx, owner: a === 'couple' ? 'shared' : mOwner(req), app: a, mode: String(req.body?.mode || 'feed'), q: String(req.body?.q || '').trim().slice(0, 300), extra: req.body?.extra || null }); }));
app.delete('/api/chats/:id/phone/media/:app', phoneTry((req) => (Ph.clearMedia(req.params.id, mOwner(req), mApp(req)), { ok: true })));
app.delete('/api/chats/:id/phone/browser', phoneTry((req) => (Ph.clearBrowse(req.params.id, String(req.query.owner || 'me')), { ok: true })));

// 갤러리: 장면 그림 + 메시지로 주고받은 사진(설명)
app.get('/api/chats/:id/phone/gallery', phoneTry((req) => ({
  scenes: listScenes(req.params.id).map((x) => ({ id: x.id, caption: x.prompt.caption || '', created_at: x.created_at })),
  photos: db.prepare(`SELECT m.id, m.sender, m.text, m.created_at FROM phone_msgs m JOIN phone_threads t ON t.id = m.thread_id WHERE t.chat_id = ? AND m.kind = 'photo' ORDER BY m.created_at DESC LIMIT 100`).all(req.params.id)
})));

// ---------- 장면 이미지 (NAI) ----------
app.get('/api/nai', (req, res) => res.json({ token: naiTokenInfo(), models: NAI_MODELS }));
app.put('/api/nai/token', (req, res) => res.json({ token: setNaiToken(req.body?.token) }));
app.get('/api/characters/:id/art', (req, res) => res.json(getArt(req.params.id)));
app.put('/api/characters/:id/art', (req, res) => res.json(setArt(req.params.id, req.body || {})));
app.get('/api/chats/:id/scenes', (req, res) => res.json(listScenes(req.params.id)));
app.get('/api/scenes/:sid/image', (req, res) => {
  const img = sceneImage(req.params.sid);
  if (!img) return res.status(404).end();
  res.setHeader('Content-Type', 'image/png'); res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.send(img);
});
app.delete('/api/scenes/:sid', (req, res) => { deleteScene(req.params.sid); res.json({ ok: true }); });
app.post('/api/chats/:id/scenes', async (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  try {
    const s = settingsFor(chat.id);
    const userName = s.user_name || '나';
    const mem = listMembers(chat.id);
    const people = (mem.length >= 2 ? mem : [{ id: chat.character_id, name: getChar(chat.character_id).name }]).map((m) => ({ id: m.id, name: m.name, ...getArt(m.id) }));
    // 그릴 메시지까지의 최근 이야기 (그룹이면 이름표 붙여서)
    const msgs = listMessages(chat.id);
    const upto = req.body?.message_id ? msgs.findIndex((m) => m.id === req.body.message_id) : msgs.length - 1;
    const hist = historyFor(chat.id, msgs.slice(0, upto < 0 ? msgs.length : upto + 1));
    const one = mem.length < 2 ? people[0].name : null;
    const recent = hist.slice(-8).map((h) => `${h.role === 'user' ? userName : one || ''}${h.role === 'user' || one ? ': ' : ''}${h.content.trim()}`).join('\n\n');
    // 고친 프롬프트로 다시 그릴 때는 태그 만들기를 건너뛴다
    const tp = req.body?.prompt?.scene != null ? req.body.prompt : await scenePrompt({ conn: resolveAux(s.scene_model, chat), chatId: chat.id, people, userName, userTags: s.nai_user_tags, recent, focus: String(req.body?.focus || '').slice(0, 500) });
    const chars = (tp.chars || []).map((c) => {
      const p = people.find((x) => x.name === c.name || (c.name && x.name.includes(c.name)));
      const look = p ? p.tags : c.name === userName ? s.nai_user_tags : '';
      return { name: c.name, x: c.x, y: c.y, tags: c.tags, prompt: [look, c.tags].filter(Boolean).join(', '), uc: p?.negative || '' };
    });
    const { png, used } = await naiGenerate({ s, base: tp.scene, chars });
    res.json(saveScene({ chatId: chat.id, messageId: req.body?.message_id || msgs[msgs.length - 1]?.id, png, prompt: { ...used, scene: tp.scene, caption: tp.caption || '', tagChars: tp.chars } }));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ---------- 갈림길 ----------
app.post('/api/messages/:id/branch', (req, res) => {
  try { res.json(makeBranch(req.params.id, { title: req.body?.title })); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/chats/:id/branches', (req, res) => res.json(branchTree(req.params.id) || []));

// ---------- 검색 · 내보내기 ----------
app.get('/api/search', (req, res) => res.json(searchMessages({ q: req.query.q, chatId: req.query.chat || null, userName: getSettings().user_name || '나' })));
app.get('/api/chats/:id/export', (req, res) => {
  try {
    const f = exportChat(req.params.id, { format: String(req.query.format || 'txt'), thinking: req.query.thinking === '1', times: req.query.times === '1', userName: settingsFor(req.params.id).user_name || '나' });
    res.setHeader('Content-Type', f.type);
    res.setHeader('Content-Disposition', `attachment; filename="sumsum.${f.name.split('.').pop()}"; filename*=UTF-8''${encodeURIComponent(f.name)}`);
    res.send(f.body);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ---------- 숨숨집 업데이트 ----------
let updCache = null;
app.get('/api/update', async (req, res) => {
  if (req.query.fresh !== '1' && updCache && Date.now() - updCache.at < 10 * 60_000 && !updCache.data.state?.running) return res.json(updCache.data);
  const data = await updateStatus();
  updCache = { at: Date.now(), data };
  res.json(data);
});
app.post('/api/update/apply', async (req, res) => {
  try { updCache = null; res.json(await updateApply()); } catch (e) { res.status(400).json({ error: e.message }); }
});

// ---------- 캐릭터가 먼저 말 걸기 · 휴대폰 알림 ----------
const plain = (t) => String(t || '').replace(/\*[^*\n]*\*/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
async function speakFirst(chatId, { idleMs = null, sent = 0 } = {}) {
  if (LIVE.has(chatId)) throw new Error('지금 답을 쓰는 중이에요.');
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
  if (!chat) throw new Error('채팅이 없어요.');
  const cfg = proConfig(chatId);
  const msgs = listMessages(chatId);
  if (!msgs.length) throw new Error('먼저 이야기를 시작해 주세요.');
  const idle = idleMs ?? Date.now() - msgs[msgs.length - 1].created_at;
  const mem = listMembers(chatId);
  let history = historyFor(chatId, msgs);
  const speakerId = mem.length >= 2 ? pickFirst({ members: mem, history, userText: '' }) : null;
  const name = speakerId ? mem.find((m) => m.id === speakerId).name : getChar(chat.character_id).name;
  const user = settingsFor(chatId).user_name || '나';
  const note = `(시스템 안내: ${user}에게서 ${agoText(idle)} 동안 답이 없다. 지금은 ${localNow()}. ${sent ? '이미 먼저 연락했지만 아직 답이 없다. ' : ''}이번에는 ${name}가 먼저 ${user}에게 말을 건다. 지금까지의 이야기·관계·지금 시간대에 어울리게, 먼저 보내는 메시지처럼 자연스럽고 너무 길지 않게 쓴다.${cfg.hint ? ` 참고: ${cfg.hint}` : ''})`;
  const last = history[history.length - 1];
  history = last.role === 'user' ? [...history.slice(0, -1), { role: 'user', content: `${last.content}\n\n${note}` }] : [...history, { role: 'user', content: note }];
  const targetId = newAnswer(chatId, speakerId);
  db.prepare('UPDATE messages SET proactive = 1 WHERE id = ?').run(targetId);
  const live = { ctrl: new AbortController(), id: targetId, text: '', think: '' };
  LIVE.set(chatId, live);
  let text = '';
  try { text = await writeOne({ chatId, targetId, history, speakerId, send: () => {}, ctrl: live.ctrl, live, kind: 'proactive' }); }
  catch (e) { if (!live.text.trim()) db.prepare('DELETE FROM messages WHERE id = ?').run(targetId); throw e; } // 실패하면 빈 메시지는 지운다
  finally { if (LIVE.get(chatId) === live) LIVE.delete(chatId); }
  if (cfg.notify && text) pushAll({ title: name, body: plain(text).slice(0, 140) || '새 메시지가 왔어요', url: `/#/chat/${chatId}`, tag: `chat-${chatId}` }).catch(() => {});
  return { id: targetId, name, text };
}
// 5분마다 살펴본다
let proBusy = false;
setInterval(async () => {
  if (proBusy) return; proBusy = true;
  try {
    for (const d of dueChats()) {
      markTry(d.chatId, Date.now());
      try { const r = await speakFirst(d.chatId, { idleMs: d.idleMs, sent: d.sent }); console.log(`먼저 말 걸기 ${d.chatId}: ${r.name}`); }
      catch (e) { console.warn(`먼저 말 걸기 실패 ${d.chatId}: ${e.message}`); }
    }
  } finally { proBusy = false; }
}, Number(process.env.PROACTIVE_TICK_MS) || 5 * 60_000).unref();

app.get('/api/chats/:id/proactive', (req, res) => res.json({ config: proConfig(req.params.id), devices: pushCount() }));
app.put('/api/chats/:id/proactive', (req, res) => res.json({ config: proSave(req.params.id, req.body || {}) }));
app.post('/api/chats/:id/proactive/test', async (req, res) => {
  try { res.json(await speakFirst(req.params.id)); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/push/key', (req, res) => res.json({ key: PUSH_PUBLIC, devices: pushCount() }));
app.post('/api/push/subscribe', (req, res) => { try { subscribe(req.body?.sub, req.get('user-agent') || ''); res.json({ ok: true, devices: pushCount() }); } catch (e) { res.status(400).json({ error: e.message }); } });
app.post('/api/push/unsubscribe', (req, res) => { unsubscribe(String(req.body?.endpoint || '')); res.json({ ok: true, devices: pushCount() }); });
app.post('/api/push/test', async (req, res) => res.json(await pushAll({ title: '숨숨집', body: '알림이 잘 와요! 🐾', url: '/#/chats', tag: 'test' })));

// ---------- 그룹 멤버 ----------
app.get('/api/chats/:id/members', (req, res) => res.json(listMembers(req.params.id)));
app.put('/api/chats/:id/members', (req, res) => {
  try { res.json(setMembers(req.params.id, req.body?.members)); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/chats/:id/members/:cid/mute', (req, res) => res.json(setMuted(req.params.id, req.params.cid, !!req.body?.on)));

// ---------- 익명 커뮤니티 ----------
function communityCtx(chatId) {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
  const c = getChar(chat.character_id);
  const s = settingsFor(chatId);
  const history = listMessages(chatId).map((m) => ({ role: m.role, content: m.content }));
  const userName = s.user_name || '나';
  const lore = selectLore({ characterId: c.id, history, settings: s });
  const mems = db.prepare("SELECT kind, no, text FROM memories WHERE chat_id = ? AND (kind = 'long' OR merged_into IS NULL) ORDER BY start_turn").all(chatId);
  const fill = (t) => fillMacros(t, { char: c.name, user: userName });
  const recent = history.slice(-14).map((h) => `${h.role === 'user' ? userName : c.name}: ${h.content.trim()}`).join('\n\n');
  return {
    conn: resolveAux(s.community_model, chat),
    ctx: {
      charName: c.name, userName, persona: fill(s.user_persona || ''),
      card: { description: fill(c.card.description || ''), scenario: fill(c.card.scenario || ''), user_role: fill(c.card.user_role || '') },
      lore: [lore.front, ...lore.tail].filter(Boolean).join('\n\n'),
      memories: mems.map((m) => `${m.kind === 'long' ? '장기' : '단기'} #${m.no}: ${m.text}`).join('\n'),
      recent: fill(recent) || '(아직 이야기가 시작되지 않았어요)'
    }
  };
}
app.get('/api/chats/:id/community', (req, res) => {
  const chat = db.prepare('SELECT id, title, character_id FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '채팅이 없어요.' });
  const c = getChar(chat.character_id);
  res.json({ chat, character: { id: c.id, name: c.name }, meta: communityMeta(chat.id), styles: Object.keys(COMMUNITY_STYLES), posts: listPosts(chat.id), user_name: getSettings().user_name || '나' });
});
app.put('/api/chats/:id/community/meta', (req, res) => res.json(saveCommunityMeta(req.params.id, req.body || {})));
app.post('/api/chats/:id/community/refresh', async (req, res) => {
  try {
    const { conn, ctx } = communityCtx(req.params.id);
    res.json({ posts: await refreshFeed({ conn, chatId: req.params.id, ctx, count: Math.max(1, Math.min(8, Number(req.body?.count) || 5)) }), meta: communityMeta(req.params.id) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post('/api/chats/:id/community/posts', async (req, res) => {
  const title = String(req.body?.title || '').trim(); const body = String(req.body?.body || '').trim();
  if (!title || !body) return res.status(400).json({ error: '제목과 내용을 써 주세요.' });
  const post = addMyPost(req.params.id, { nick: req.body?.nick, title, body });
  try {
    const { conn, ctx } = communityCtx(req.params.id);
    res.json(await moreComments({ conn, post, ctx, count: 6 }));
  } catch (e) { res.json({ ...post, error: e.message }); }
});
app.post('/api/community/posts/:pid/comments', async (req, res) => {
  const post = getPost(req.params.pid);
  if (!post) return res.status(404).json({ error: '글이 없어요.' });
  try {
    const { conn, ctx } = communityCtx(post.chat_id);
    res.json(await moreComments({ conn, post, ctx, count: 4 }));
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post('/api/community/posts/:pid/like', (req, res) => res.json(toggleLike(req.params.pid)));
app.post('/api/community/posts/:pid/view', (req, res) => { db.prepare('UPDATE community_posts SET views = views + 1 WHERE id = ?').run(req.params.pid); res.json({ ok: true }); });
app.delete('/api/community/posts/:pid', (req, res) => { db.prepare('DELETE FROM community_posts WHERE id = ?').run(req.params.pid); res.json({ ok: true }); });
app.delete('/api/chats/:id/community', (req, res) => { db.prepare('DELETE FROM community_posts WHERE chat_id = ?').run(req.params.id); res.json({ ok: true }); });

// ---------- 임베딩 ----------
app.get('/api/embed/stats', (req, res) => res.json(embedStats()));
// 오픈라우터 임베딩 모델 목록 (6시간 보관)
let EMBED_MODELS = { at: 0, list: [] };
app.get('/api/embed/models', async (req, res) => {
  if (Date.now() - EMBED_MODELS.at < 6 * 3600 * 1000 && EMBED_MODELS.list.length) return res.json(EMBED_MODELS.list);
  const base = (process.env.OPENROUTER_BASE || 'https://openrouter.ai/api/v1').replace(/\/$/, '');
  const headers = orKey() ? { Authorization: `Bearer ${orKey()}` } : {};
  for (const url of [`${base}/embeddings/models`, `${base}/models?output_modalities=embeddings`]) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
      const j = await r.json();
      const list = (j.data || []).filter((m) => !m.architecture?.output_modalities || m.architecture.output_modalities.includes('embeddings') || url.includes('/embeddings/'))
        .map((m) => ({ id: m.id, name: m.name && m.name !== m.id ? m.name : '', context: m.context_length || 0, prompt: Number(m.pricing?.prompt) || 0 }));
      if (r.ok && list.length) { EMBED_MODELS = { at: Date.now(), list }; return res.json(list); }
    } catch { /* 다음 주소 */ }
  }
  res.json(EMBED_MODELS.list);
});
// 로어북 항목을 미리 전부 임베딩해 둔다 (첫 답변이 느려지지 않게)
app.post('/api/embed/rebuild', async (req, res) => {
  const s = getSettings();
  if (!orKey()) return res.status(400).json({ error: '오픈라우터 키가 없어요. 오픈라우터 연결에 키를 넣거나 서버 .env에 넣어 주세요.' });
  const items = db.prepare("SELECT id, title, content FROM lore_entries WHERE enabled = 1 AND constant = 0 AND content != ''").all().map((e) => ({ id: e.id, text: `${e.title || ''}\n${e.content}`.trim() }));
  try {
    await vectorsFor({ apiKey: orKey(), model: s.embed_model || 'openai/text-embedding-3-small', kind: 'lore', items });
    res.json({ ok: true, count: items.length, stats: embedStats() });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---------- 장소 도안 ----------
app.get('/api/chats/:id/places', (req, res) => res.json(listPlaces(req.params.id)));
app.post('/api/chats/:id/places', async (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(req.params.id);
  if (!chat) return res.status(404).json({ error: '대화방이 없어요.' });
  const { ctx } = communityCtx(chat.id);
  const s = getSettings();
  try { res.json(await drawPlace({ conn: resolveAux(s.place_model, chat), chatId: chat.id, ctx, focus: req.body?.focus, text: req.body?.text })); }
  catch (e) { res.status(500).json({ error: e.message }); }
});
// 도안 → NAI 방 일러스트
app.post('/api/places/:pid/art', async (req, res) => {
  const place = getPlace(req.params.pid); if (!place) return res.status(404).json({ error: '도안이 없어요.' });
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(place.chat_id);
  try {
    const s = settingsFor(chat.id); const userName = s.user_name || '나';
    const mem = listMembers(chat.id);
    const people = [...(mem.length >= 2 ? mem : [{ id: chat.character_id, name: getChar(chat.character_id).name }]).map((m) => ({ id: m.id, name: m.name, desc: getChar(m.id)?.card?.description || '', ...getArt(m.id) })),
      { id: 'user', name: userName, desc: s.user_persona || '', tags: s.nai_user_tags || '' }];
    // 도면의 NPC도 이름·하는 일만으로 구별되게 설명을 넘긴다
    for (const o of place.people) if (o.role === 'npc' && !people.some((p) => p.name === o.name)) people.push({ id: '', name: o.name, desc: [o.note, o.doing].filter(Boolean).join(' / '), tags: '' });
    const tp = await placeArtPrompt({ conn: resolveAux(s.scene_model, chat), chatId: chat.id, place, people, userName });
    const chars = tp.chars.map((c) => {
      const p = people.find((x) => x.name === c.name || (c.name && x.name.includes(c.name)));
      const look = p?.tags || c.look;
      const sexTag = c.sex === 'girl' ? '1girl' : c.sex === 'boy' ? '1boy' : '';
      return { name: c.name, x: c.x, y: c.y, look, prompt: [sexTag, stripCounts(look), 'chibi', stripCounts(c.tags)].filter(Boolean).join(', '), uc: p?.negative || '' };
    });
    tp.scene = [countTags(tp.chars), stripCounts(tp.scene)].filter(Boolean).join(', ');
    const size = place.width >= place.height * 1.2 ? 'landscape' : place.height >= place.width * 1.2 ? 'portrait' : 'square';
    const { png, used } = await naiGenerate({ s: { ...s, nai_style: s.place_art_style || PLACE_ART_STYLE }, base: tp.scene, chars, size, negative: 'clone, duplicate, extra people, multiple views, same face' });
    res.json(savePlaceArt(place.id, png, { ...used, caption: tp.caption, who: chars.map((c) => ({ name: c.name, look: c.look })) }));
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/places/:pid/art', (req, res) => { const b = placeArt(req.params.pid); if (!b) return res.status(404).end(); res.type('png').set('Cache-Control', 'private, max-age=86400').send(b); });
app.post('/api/places/:pid/pin', (req, res) => res.json(pinPlace(req.params.pid, !!req.body?.on)));
app.put('/api/places/:pid/people', (req, res) => res.json(updatePeople(req.params.pid, req.body?.people || [])));
app.delete('/api/places/:pid', (req, res) => { db.prepare('DELETE FROM places WHERE id = ?').run(req.params.pid); res.json({ ok: true }); });

// ---------- 캣타워: 햄도쿠 ----------
const hamChat = (req, res, next) => { const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(req.params.id); if (!chat) return res.status(404).json({ error: '대화방이 없어요.' }); req.chat = chat; next(); };
app.get('/api/chats/:id/hamdoku', hamChat, (req, res) => res.json({ stats: hamStats(req.chat.id), charName: getChar(req.chat.character_id)?.name || '' }));
app.post('/api/chats/:id/hamdoku/record', hamChat, (req, res) => res.json({ stats: hamRecord(req.chat.id, req.body?.result) }));
app.post('/api/chats/:id/hamdoku/inject', hamChat, (req, res) => res.json({ stats: hamInject(req.chat.id, req.body?.value) }));
app.post('/api/chats/:id/hamdoku/reset', hamChat, (req, res) => res.json({ stats: hamReset(req.chat.id) }));
app.post('/api/chats/:id/hamdoku/line', hamChat, async (req, res) => {
  const c = getChar(req.chat.character_id);
  const s = settingsFor(req.chat.id);
  const conn = req.body?.connectionId && getConnection(req.body.connectionId) ? resolveConn(req.body.connectionId) : resolveChat(req.chat);
  try { res.json({ text: await hamLine({ conn, chatId: req.chat.id, card: c.card, name: c.name, userName: s.user_name || '나', frame: req.body || {} }), charName: c.name }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// ---------- 숨숨집 도우미 ----------
function helperContext({ route, characterId, chatId }) {
  const s = getSettings();
  const L = [`화면: ${String(route || '#/').slice(0, 100)}`];
  const brief = Object.fromEntries(['model', 'temperature', 'top_p', 'min_p', 'max_tokens', 'context_chars', 'trim_chunk', 'mem_inject', 'embed_on', 'reasoning_effort', 'provider_order'].map((k) => [k, s[k]]));
  L.push(`설정 요약: ${JSON.stringify(brief)}`);
  L.push(`문체: ${JSON.stringify(s.style)}`);
  const chars = db.prepare('SELECT id, name FROM characters ORDER BY updated_at DESC LIMIT 30').all();
  L.push(`캐릭터 목록: ${chars.map((c) => `${c.name}(${c.id})`).join(', ') || '없음'}`);
  if (chatId) {
    const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
    if (chat) {
      characterId = characterId || chat.character_id;
      const msgs = listMessages(chatId).slice(-8).map((m) => `${m.role === 'user' ? '사용자' : '캐릭터'}: ${m.content.slice(0, 600)}`).join('\n');
      L.push(`# 지금 대화 (${chat.title}, id ${chat.id}) 최근 장면\n${msgs || '(비어 있음)'}`);
      const rec = db.prepare("SELECT model, prompt_tokens, cached_tokens, notes FROM receipts WHERE chat_id = ? AND kind = 'chat' ORDER BY created_at DESC LIMIT 5").all(chatId);
      if (rec.length) L.push(`# 최근 영수증 (캐시)\n${rec.map((r) => `${r.model} 입력 ${r.prompt_tokens} 캐시 ${r.cached_tokens} ${r.notes}`).join('\n')}`);
    }
  }
  if (characterId) {
    const c = getChar(characterId);
    if (c) {
      const card = Object.fromEntries(['name', 'tagline', 'tags', 'description', 'personality', 'scenario', 'user_role', 'first_mes', 'mes_example', 'creator_notes'].map((k) => [k, typeof c.card[k] === 'string' ? c.card[k].slice(0, 3000) : c.card[k]]));
      L.push(`# 지금 캐릭터 (id ${c.id})\n${JSON.stringify(card, null, 1)}`);
      const books = booksFor(c.id).map((b) => b.name);
      L.push(`연결된 로어북: ${books.join(', ') || '없음'}`);
    }
  }
  return L.join('\n\n');
}
app.post('/api/helper', async (req, res) => {
  const s = getSettings();
  try {
    const out = await askHelper({ conn: resolveAux(s.helper_model, req.body?.context?.chatId ? db.prepare('SELECT * FROM chats WHERE id = ?').get(req.body.context.chatId) : null), context: helperContext(req.body?.context || {}), messages: Array.isArray(req.body?.messages) ? req.body.messages : [] });
    res.json(out);
  } catch (e) { res.status(500).json({ error: e.message }); }
});
// 사용자가 「적용」을 누른 제안만 실행한다
app.post('/api/helper/apply', (req, res) => {
  const a = req.body?.action || {};
  try {
    if (a.type === 'update_character') {
      const c = getChar(a.character_id); if (!c) throw new Error('캐릭터를 찾지 못했어요.');
      const fields = Object.fromEntries(Object.entries(a.fields || {}).filter(([k]) => HELPER_CARD_KEYS.includes(k)));
      const card = normalizeCard({ ...c.card, ...fields });
      db.prepare('UPDATE characters SET name = ?, card = ?, updated_at = ? WHERE id = ?').run(card.name, JSON.stringify(card), now(), c.id);
      return res.json({ ok: true, message: `${c.name}의 설정을 고쳤어요.`, go: `#/char/${c.id}` });
    }
    if (a.type === 'add_lore_entry') {
      const c = getChar(a.character_id); if (!c) throw new Error('캐릭터를 찾지 못했어요.');
      let book = db.prepare('SELECT b.id FROM lorebooks b JOIN character_lorebooks cl ON cl.book_id = b.id WHERE cl.character_id = ? AND b.global = 0 ORDER BY b.created_at LIMIT 1').get(c.id);
      if (!book) { const id = createBook({ name: `${c.name}의 로어북` }); db.prepare('INSERT INTO character_lorebooks(character_id, book_id) VALUES(?,?)').run(c.id, id); book = { id }; }
      const e = a.entry || {};
      insertEntry(book.id, { title: e.title, keys: Array.isArray(e.keys) ? e.keys : [], content: e.content, constant: !!e.constant });
      return res.json({ ok: true, message: '로어북에 항목을 넣었어요.', go: `#/lore/${book.id}` });
    }
    if (a.type === 'add_memory_note') {
      const c = getChar(a.character_id); if (!c) throw new Error('캐릭터를 찾지 못했어요.');
      db.prepare('INSERT INTO notes(id, character_id, title, body, enabled, created_at, updated_at) VALUES(?,?,?,?,1,?,?)').run(newId(), c.id, String(a.title || '노트').slice(0, 80), String(a.body || '').slice(0, 4000), now(), now());
      return res.json({ ok: true, message: '기억 노트를 넣었어요.' });
    }
    if (a.type === 'update_settings') {
      const patch = Object.fromEntries(Object.entries(a.patch || {}).filter(([k]) => HELPER_SETTING_KEYS.includes(k)));
      if (!Object.keys(patch).length) throw new Error('바꿀 수 있는 설정이 없어요.');
      saveSettings(patch);
      return res.json({ ok: true, message: `설정을 바꿨어요 (${Object.keys(patch).join(', ')}).` });
    }
    if (a.type === 'navigate') return res.json({ ok: true, go: String(a.hash || '#/').startsWith('#/') ? a.hash : '#/' });
    throw new Error('모르는 제안이에요.');
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ---------- 영수증 ----------
setReceiptHook(recordReceipt);
// 글자 수: 전체 / 순수(코드블록·HTML 태그 뺀 본문)
function charCounts(messageId) {
  const m = messageId && db.prepare('SELECT swipes, swipe_idx FROM messages WHERE id = ?').get(messageId);
  if (!m) return null;
  let t = '';
  try { t = JSON.parse(m.swipes)[m.swipe_idx] || ''; } catch { /* 무시 */ }
  const pure = t.replace(/```[\s\S]*?```/g, '').replace(/<[^>]+>/g, '');
  return { total: t.length, pure: pure.trim().length };
}
async function enrich(items) {
  const s = getSettings();
  const [cat, rate] = await Promise.all([priceCatalog(), fxRate(s)]);
  return { fx: rate, items: items.map((r) => ({ ...r, price: priceReceipt(r, s, cat) })) };
}
app.get('/api/receipts', async (req, res) => {
  const range = String(req.query.range || 'month');
  const d = new Date(); let from = 0;
  if (range === 'today') from = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  else if (range === 'month') from = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const base = listReceipts({ chatId: req.query.chat || null, from, limit: Number(req.query.limit) || 100, before: Number(req.query.before) || 0 });
  const { fx, items } = await enrich(base.items);
  // 합계는 기간 전체를 다시 계산 (단가·flex 반영)
  const all = (await enrich(listReceipts({ chatId: req.query.chat || null, from, limit: 5000 }).items)).items;
  const sum = (f) => all.reduce((a, r) => a + (f(r) || 0), 0);
  const byModel = {};
  for (const r of all) { const k = r.model || '?'; (byModel[k] ||= { model: k, calls: 0, prompt_tokens: 0, cached_tokens: 0, completion_tokens: 0, final: 0, flexed: r.price.flexed }); const b = byModel[k]; b.calls++; b.prompt_tokens += r.prompt_tokens; b.cached_tokens += r.cached_tokens; b.completion_tokens += r.completion_tokens; b.final += r.price.final || 0; }
  res.json({ fx, items, total: { ...base.total, final: sum((r) => r.price.final), standard: sum((r) => r.price.standard ?? r.price.final), reasoning_tokens: sum((r) => r.reasoning_tokens) }, byModel: Object.values(byModel).sort((a, b) => b.final - a.final) });
});
app.get('/api/messages/:id/receipt', async (req, res) => {
  const r = receiptForMessage(req.params.id);
  if (!r) return res.json(null);
  const { fx, items } = await enrich([r]);
  res.json({ ...items[0], fx, chars: charCounts(req.params.id) });
});
app.get('/api/fx', async (req, res) => res.json(await fxRate(getSettings())));

// ---------- 모델 목록 (오픈라우터 카탈로그, 6시간 보관) ----------
app.get('/api/models/catalog', async (req, res) => res.json((await priceCatalog()).list));

// ---------- 화면 ----------
app.get('/sw.js', (req, res, next) => { res.setHeader('Cache-Control', 'no-cache'); res.setHeader('Service-Worker-Allowed', '/'); next(); });
app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

startAutoBackup();
app.listen(PORT, () => {
  console.log(`SUMSUM HOUSE: http://localhost:${PORT}`);
  if (!authEnabled) console.warn('경고: SUMSUM_PASSWORD가 비어 있어서 로그인 없이 열려 있어요. 서버에 올릴 땐 꼭 정해 주세요.');
  if (!orKey()) console.warn('알림: 오픈라우터 키가 없어요. 연결 설정에서 키를 넣어도 돼요.');
});
