import dotenv from 'dotenv';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';

// Load local gitignored .env (not present in production deploys like Render)
dotenv.config({ path: path.resolve(process.cwd(), '.env'), override: true });
import {
  applySharedBotMatchReward,
  claimAchievement,
  claimDailyReward,
  claimSeasonalMilestone,
  createDefaultProfile,
  equipShopItem,
  purchaseShopItem,
} from './src/game/economyEngine.ts';
import {
  DEFAULT_BOT_PROFILES,
  acceptTrade,
  applyAfkTimeoutAction,
  buildHouse,
  buildHouseRound,
  buyCurrentProperty,
  canManageAssetsNow,
  cancelCreditPurchase,
  botActionDelayMs,
  botProposeTrade,
  chooseBotAction,
  computeMatchRewards,
  createInitialGameState,
  declareBankruptcy,
  declareEarlyFinishByNetWorth,
  declineCurrentProperty,
  declineTrade,
  endTurn,
  passAuction,
  payJailBail,
  placeAuctionBid,
  proposeTrade,
  rollDiceAndMove,
  sellHouse,
  toggleMortgage,
  useJailFreeCard,
} from './src/game/monopolyEngine.ts';
import { getEdition } from './src/game/catalog.ts';
import {
  handleBotCommand,
  pickPublicMiniAppUrl,
  startTelegramBotRunner,
} from './src/server/telegramBot.ts';
import type {
  ActiveRoomSummary,
  ChatMessage,
  GameMode,
  LeaderboardEntry,
  MonopolyEditionId,
  MultiplayerRoom,
  PlayerProfile,
  SharedBotGameId,
} from './src/game/types.ts';
import { sanitizeMatchRules } from './src/game/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD =
  process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);
const SESSION_SECRET_FROM_ENV = process.env.SESSION_SECRET?.trim();
if (!SESSION_SECRET_FROM_ENV && IS_PROD) {
  console.warn(
    '[Security] SESSION_SECRET is not set: sessions will be invalidated on every restart. Set it in the environment.'
  );
}
const SESSION_SECRET =
  SESSION_SECRET_FROM_ENV || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const INIT_DATA_MAX_AGE_SEC = 24 * 60 * 60;
// Server-issued guest ids only: tg_/bot_/seed_ ids and prototype keys can never match
const GUEST_ID_RE = /^g_[A-Za-z0-9_-]{12,32}$/;
const SOLO_REWARDS_PER_DAY = 10;
const PLAYING_ROOM_TTL_MS = 3 * 24 * 60 * 60 * 1000;
const WS_MAX_PAYLOAD_BYTES = 16 * 1024;
const WS_MAX_SOCKETS_PER_USER = 5;

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

interface SoloRewardDay {
  day: string;
  count: number;
}

interface PersistedStore {
  profiles: Record<string, PlayerProfile>;
  seedLeaderboard: LeaderboardEntry[];
  rooms: Record<string, MultiplayerRoom>;
  /** sha256(guestSecret) per guest userId; never sent to clients */
  guestSecrets: Record<string, string>;
  soloRewardDays: Record<string, SoloRewardDay>;
}

/** Dictionary without a prototype so ids like "__proto__" or "constructor" can't hit Object.prototype */
function nullProtoRecord<T>(src: unknown): Record<string, T> {
  const out = Object.create(null) as Record<string, T>;
  if (src && typeof src === 'object') {
    for (const [k, v] of Object.entries(src as Record<string, T>)) {
      if (k === '__proto__' || v === null || v === undefined) continue;
      out[k] = v;
    }
  }
  return out;
}

function isValidStoredProfile(p: unknown): p is PlayerProfile {
  if (!p || typeof p !== 'object') return false;
  const prof = p as Partial<PlayerProfile>;
  return (
    typeof prof.userId === 'string' &&
    Array.isArray(prof.ownedItems) &&
    Boolean(prof.equipped) &&
    typeof prof.equipped === 'object' &&
    Boolean(prof.stats) &&
    Boolean(prof.sharedBotStats)
  );
}

const DEFAULT_SEED_LEADERBOARD: LeaderboardEntry[] = [
  {
    userId: 'seed_1',
    displayName: 'Артём Неон',
    username: 'artem_neon',
    frameId: 'frame_gold_aura',
    tokenId: 'token_crown',
    rankedPoints: 1840,
    friendsWins: 14,
    friendsGames: 19,
    sharedBotGames: 62,
  },
  {
    userId: 'seed_2',
    displayName: 'София Кибер',
    username: 'sofia_cyber',
    frameId: 'frame_comet',
    tokenId: 'token_wolf',
    rankedPoints: 1590,
    friendsWins: 12,
    friendsGames: 17,
    sharedBotGames: 51,
  },
  {
    userId: 'seed_3',
    displayName: 'Максим Вольт',
    username: 'max_volt',
    frameId: 'frame_frost_crown',
    tokenId: 'token_phoenix',
    rankedPoints: 1320,
    friendsWins: 10,
    friendsGames: 15,
    sharedBotGames: 44,
  },
  {
    userId: 'seed_4',
    displayName: 'Кира Плазма',
    username: 'kira_plasma',
    frameId: 'frame_cyber',
    tokenId: 'token_drone',
    rankedPoints: 980,
    friendsWins: 7,
    friendsGames: 12,
    sharedBotGames: 38,
  },
  {
    userId: 'seed_5',
    displayName: 'Денис Магнат',
    username: 'denis_tycoon',
    frameId: 'frame_basic',
    tokenId: 'token_crystal',
    rankedPoints: 740,
    friendsWins: 5,
    friendsGames: 9,
    sharedBotGames: 29,
  },
];

function loadStore(): PersistedStore {
  try {
    if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid store path');
    }
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedStore>;
      const profiles = nullProtoRecord<PlayerProfile>(parsed.profiles);
      for (const [id, p] of Object.entries(profiles)) {
        if (!isValidStoredProfile(p) || p.userId !== id) {
          console.warn(`[Store] Skipping malformed profile "${id}"`);
          delete profiles[id];
          continue;
        }
        if (!p.ownedItems.includes('theme_dynasty')) {
          p.ownedItems.unshift('theme_dynasty');
        }
        if (!p.equipped.theme) {
          p.equipped.theme = 'theme_cyberpunk';
        }
      }
      const rawRooms = parsed.rooms ?? {};
      const now = Date.now();
      const restoredRooms: Record<string, MultiplayerRoom> = {};
      for (const [code, room] of Object.entries(rawRooms)) {
        if (!room || !room.code || room.status === 'finished') continue;
        const lastActive = room.updatedAt ?? room.createdAt ?? 0;
        const ttl = room.status === 'playing' ? PLAYING_ROOM_TTL_MS : ROOM_TTL_MS;
        if (now - lastActive <= ttl) {
          restoredRooms[code] = {
            ...room,
            connectedUserIds: undefined,
          };
        }
      }
      return {
        profiles,
        seedLeaderboard: Array.isArray(parsed.seedLeaderboard)
          ? parsed.seedLeaderboard
          : DEFAULT_SEED_LEADERBOARD,
        rooms: restoredRooms,
        guestSecrets: nullProtoRecord<string>(parsed.guestSecrets),
        soloRewardDays: nullProtoRecord<SoloRewardDay>(parsed.soloRewardDays),
      };
    }
  } catch (err) {
    console.warn('Could not load persisted store, initializing fresh store:', err);
    // Keep the unreadable file instead of overwriting it with an empty store on the next save
    try {
      if (fs.existsSync(STORE_PATH)) {
        const backup = `${STORE_PATH}.corrupt-${Date.now()}`;
        fs.renameSync(STORE_PATH, backup);
        console.warn(`[Store] Unreadable store moved to ${backup}`);
      }
    } catch (backupErr) {
      console.warn('[Store] Could not back up unreadable store:', backupErr);
    }
  }
  return {
    profiles: nullProtoRecord<PlayerProfile>({}),
    seedLeaderboard: DEFAULT_SEED_LEADERBOARD,
    rooms: {},
    guestSecrets: nullProtoRecord<string>({}),
    soloRewardDays: nullProtoRecord<SoloRewardDay>({}),
  };
}

let store: PersistedStore = loadStore();

let saveTimer: NodeJS.Timeout | null = null;

/** Writes the store atomically (temp file + rename) so a crash mid-write can't corrupt it. */
function flushStore() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  try {
    if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.warn('Store save warning:', err);
  }
}

/** Coalesces bursts of changes (chat, moves) into one disk write. */
function saveStore() {
  if (saveTimer) return;
  saveTimer = setTimeout(flushStore, 400);
}

function hashSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

function safeEqualStrings(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  return aBuf.length === bBuf.length && crypto.timingSafeEqual(aBuf, bBuf);
}

// Simple in-memory fixed-window rate limiter
const rateBuckets = new Map<string, { windowStart: number; count: number }>();
function isRateLimited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.windowStart >= windowMs) {
    rateBuckets.set(key, { windowStart: now, count: 1 });
    return false;
  }
  bucket.count += 1;
  return bucket.count > limit;
}
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets) {
    if (now - bucket.windowStart > 60 * 60 * 1000) rateBuckets.delete(key);
  }
}, 10 * 60 * 1000).unref();

// Signed Bearer token helpers (HMAC-SHA256)
function signSessionToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, iat: Date.now() })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string | undefined): string | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { uid?: string; iat?: number };
    if (typeof parsed.iat !== 'number' || Date.now() - parsed.iat > SESSION_TTL_MS) {
      return null;
    }
    return typeof parsed.uid === 'string' && parsed.uid.length > 0
      ? parsed.uid
      : null;
  } catch {
    return null;
  }
}

function verifyTelegramInitData(initData: string): {
  id: string;
  first_name?: string;
  username?: string;
  photo_url?: string;
} | null {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken || !initData) return null;
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;
    params.delete('hash');
    const dataCheckString = Array.from(params.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');
    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(botToken)
      .digest();
    const computedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');
    const a = Buffer.from(computedHash, 'hex');
    const b = Buffer.from(hash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    // Reject stale (replayed) initData
    const authDate = Number(params.get('auth_date'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(authDate) || nowSec - authDate > INIT_DATA_MAX_AGE_SEC) {
      return null;
    }
    const userJson = params.get('user');
    if (!userJson) return null;
    const user = JSON.parse(userJson) as {
      id: number | string;
      first_name?: string;
      username?: string;
      photo_url?: string;
    };
    if (!/^\d{1,20}$/.test(String(user.id))) return null;
    return {
      id: String(user.id),
      first_name: user.first_name,
      username: user.username,
      photo_url: user.photo_url,
    };
  } catch {
    return null;
  }
}

function sanitizeDisplayName(input: unknown, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const cleaned = input.replace(/[<>]/g, '').trim().slice(0, 24);
  return cleaned || fallback;
}

function sanitizeAvatarUrl(input: unknown): string | undefined {
  if (typeof input !== 'string') return undefined;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 512) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function getOrCreateProfile(
  userId: string,
  displayName: string,
  username: string,
  telegramId?: string
): PlayerProfile {
  const existing = store.profiles[userId];
  if (existing) {
    let changed = false;
    if (telegramId && !existing.telegramId) {
      existing.telegramId = telegramId;
      changed = true;
    }
    if (
      telegramId &&
      displayName &&
      displayName !== 'Игрок Telegram' &&
      existing.displayName !== displayName
    ) {
      existing.displayName = displayName;
      changed = true;
    }
    if (telegramId && username && existing.username !== username) {
      existing.username = username;
      changed = true;
    }
    if (changed) saveStore();
    return existing;
  }
  const created = createDefaultProfile(userId, displayName, username, telegramId);
  // Only grant 100,000 test coins to local browser test guests (not real Telegram bot users!)
  if (!IS_PROD && !telegramId) {
    created.coins = 100000;
  }
  store.profiles[userId] = created;
  saveStore();
  return created;
}

function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

// Live Multiplayer Rooms (rehydrated from disk so progress survives reconnects & restarts)
const rooms = new Map<string, MultiplayerRoom>(Object.entries(store.rooms ?? {}));
const roomSockets = new Map<string, Set<WebSocket>>();
const socketMeta = new Map<WebSocket, { userId: string; roomCode: string | null }>();
const roomBotTimers = new Map<string, NodeJS.Timeout>();
const roomTurnTimers = new Map<string, NodeJS.Timeout>();
/** Players the host removed from a lobby; they can't rejoin that room by code */
const roomKickedUserIds = new Map<string, Set<string>>();
let sendTelegramTurnPush:
  | ((
      telegramId: string,
      params: {
        displayName: string;
        roomCode: string;
        roomName: string;
        turnNumber: number;
        kind: 'turn' | 'auction' | 'trade';
        timerSec?: number;
      }
    ) => Promise<boolean>)
  | null = null;

function persistRooms() {
  const now = Date.now();
  const nextRooms: Record<string, MultiplayerRoom> = {};
  for (const [code, room] of rooms.entries()) {
    const lastActive = room.updatedAt ?? room.createdAt ?? now;
    const ttl = room.status === 'playing' ? PLAYING_ROOM_TTL_MS : ROOM_TTL_MS;
    if (now - lastActive > ttl) {
      dropRoom(code);
      continue;
    }
    if (room.status !== 'finished') {
      const { connectedUserIds: _transient, ...clean } = room;
      nextRooms[code] = clean;
    }
  }
  store.rooms = nextRooms;
  saveStore();
}

/** Removes a room and everything the server tracks for it */
function dropRoom(code: string) {
  rooms.delete(code);
  roomSockets.delete(code);
  roomKickedUserIds.delete(code);
  const botTimer = roomBotTimers.get(code);
  if (botTimer) clearTimeout(botTimer);
  roomBotTimers.delete(code);
  const turnTimer = roomTurnTimers.get(code);
  if (turnTimer) clearTimeout(turnTimer);
  roomTurnTimers.delete(code);
}

function getConnectedUserIdsForRoom(code: string): string[] {
  const clients = roomSockets.get(code);
  if (!clients) return [];
  const ids = new Set<string>();
  for (const ws of clients) {
    if (ws.readyState === WebSocket.OPEN) {
      const meta = socketMeta.get(ws);
      if (meta?.userId) ids.add(meta.userId);
    }
  }
  return Array.from(ids);
}

function serializeRoom(room: MultiplayerRoom): MultiplayerRoom {
  return {
    ...room,
    connectedUserIds: getConnectedUserIdsForRoom(room.code),
  };
}

function createRoomForHost(
  profile: PlayerProfile,
  rawName?: unknown,
  rawEditionId?: unknown,
  rawFastStart?: unknown,
  rawTurnTimerSec?: unknown,
  rawMatchRules?: unknown
): MultiplayerRoom {
  const code = generateRoomCode();
  const roomName = sanitizeDisplayName(
    rawName,
    `Комната ${profile.displayName}`
  );
  const edition = getEdition(
    typeof rawEditionId === 'string' ? rawEditionId : 'world'
  );
  const fastStart = Boolean(rawFastStart);
  const matchRules = sanitizeMatchRules(rawMatchRules);
  const allowedTimers = [0, 30, 45, 60, 90];
  const parsedTimer = Number(rawTurnTimerSec);
  const turnTimerSec = allowedTimers.includes(parsedTimer) ? parsedTimer : 60;
  const now = Date.now();
  const room: MultiplayerRoom = {
    code,
    hostId: profile.userId,
    name: roomName,
    editionId: edition.id,
    fastStart,
    turnTimerSec,
    matchRules,
    status: 'lobby',
    members: [
      {
        userId: profile.userId,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        isBot: false,
        ready: true,
        equipped: { ...profile.equipped },
      },
    ],
    gameState: null,
    chat: [
      {
        id: `sys_${now}`,
        roomId: code,
        senderId: 'system',
        senderName: 'Бот Монополии',
        frameId: 'frame_cyber',
        text: `Комната ${code} (${edition.name}${fastStart ? ' · Быстрый старт' : ''}) создана! Отправьте ссылку друзьям в Telegram — она откроет сразу эту комнату.`,
        timestamp: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  rooms.set(code, room);
  persistRooms();
  return room;
}

/** The user's unfinished private match against bots, if any */
function createSoloRoomForUser(
  profile: PlayerProfile,
  rawEditionId?: unknown,
  rawFastStart?: unknown,
  rawMatchRules?: unknown
): MultiplayerRoom {
  // One private bot match per player: starting a new one abandons the previous
  const previous = findUserSoloRoom(profile.userId);
  if (previous) dropRoom(previous.code);

  const code = generateRoomCode();
  const edition = getEdition(typeof rawEditionId === 'string' ? rawEditionId : 'world');
  const fastStart = Boolean(rawFastStart);
  const matchRules = sanitizeMatchRules(rawMatchRules);
  const now = Date.now();
  const members: MultiplayerRoom['members'] = [
    {
      userId: profile.userId,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      isBot: false,
      ready: true,
      equipped: { ...profile.equipped },
    },
    ...DEFAULT_BOT_PROFILES.slice(0, matchRules.botCount).map((preset, i) => ({
      userId: `bot_${code}_${i + 1}`,
      displayName: preset.name,
      isBot: true,
      ready: true,
      equipped: { ...preset.equipped },
    })),
  ];
  const firstBot = DEFAULT_BOT_PROFILES[0];
  const room: MultiplayerRoom = {
    code,
    hostId: profile.userId,
    name: 'Партия с ботами',
    editionId: edition.id,
    fastStart,
    turnTimerSec: 0,
    matchRules,
    status: 'playing',
    solo: true,
    members,
    gameState: createInitialGameState(
      members.map((m) => ({
        id: m.userId,
        name: m.displayName,
        avatarUrl: m.avatarUrl,
        isBot: m.isBot,
        equipped: m.equipped,
      })),
      'bots',
      `solo_${code}`,
      edition.id,
      { fastStart, turnTimerSec: 0, ...matchRules }
    ),
    chat: [
      {
        id: `welcome_${now}`,
        roomId: code,
        senderId: members[1].userId,
        senderName: firstBot.name,
        frameId: firstBot.equipped.frame,
        text: fastStart
          ? '⚡ Быстрый старт! У каждого уже по 2 города — можно сразу торговаться!'
          : 'Удачной 3D-партии! Скупай столицы мира и собирай монополию!',
        timestamp: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  rooms.set(code, room);
  return room;
}

function findUserSoloRoom(userId: string): MultiplayerRoom | null {
  for (const room of rooms.values()) {
    if (room.solo && room.status === 'playing' && room.hostId === userId) return room;
  }
  return null;
}

/** The user's current room with friends (solo matches are tracked separately) */
function findUserActiveRoom(userId: string): MultiplayerRoom | null {
  let best: MultiplayerRoom | null = null;
  for (const room of rooms.values()) {
    if (room.status === 'finished' || room.solo) continue;
    if (!room.members.some((m) => m.userId === userId)) continue;
    if (!best) {
      best = room;
      continue;
    }
    // Always prioritize an active 'playing' match over a 'lobby', then most recently updated
    if (room.status === 'playing' && best.status !== 'playing') {
      best = room;
    } else if (
      room.status === best.status &&
      (room.updatedAt ?? room.createdAt) > (best.updatedAt ?? best.createdAt)
    ) {
      best = room;
    }
  }
  return best;
}

function buildActiveRoomSummary(
  room: MultiplayerRoom,
  userId: string
): ActiveRoomSummary {
  const gs = room.gameState;
  const activePlayer = gs ? gs.players[gs.currentPlayerIndex] : null;
  const isMyAuction =
    gs?.phase === 'awaiting_auction' &&
    Boolean(gs.auction) &&
    gs.auction!.activeBidderIds[gs.auction!.turnBidderIndex] === userId;
  return {
    code: room.code,
    name: room.name,
    editionId: room.editionId,
    status: room.status === 'playing' ? 'playing' : 'lobby',
    playersCount: room.members.length,
    turnNumber: gs?.turnNumber ?? 0,
    isMyTurn: Boolean(isMyAuction || (gs?.phase !== 'awaiting_auction' && activePlayer?.id === userId)),
    solo: room.solo || undefined,
  };
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function broadcastRoom(code: string, payload: unknown) {
  const clients = roomSockets.get(code);
  if (!clients) return;
  let finalPayload = payload;
  if (
    payload &&
    typeof payload === 'object' &&
    (payload as { type?: string; room?: MultiplayerRoom }).type === 'room:state' &&
    (payload as { room?: MultiplayerRoom }).room
  ) {
    finalPayload = {
      ...(payload as Record<string, unknown>),
      room: serializeRoom((payload as { room: MultiplayerRoom }).room),
    };
  }
  const msg = JSON.stringify(finalPayload);
  for (const ws of clients) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

function finalizeMultiplayerMatchIfEnded(room: MultiplayerRoom) {
  // Once every human is bankrupt only bots are left: end the match by net worth
  // instead of letting bots play against each other forever on the server.
  if (
    room.gameState &&
    room.gameState.phase !== 'game_over' &&
    room.status === 'playing' &&
    room.gameState.players.every((p) => p.isBot || p.bankrupt)
  ) {
    room.gameState = declareEarlyFinishByNetWorth(room.gameState);
  }
  if (!room.gameState || room.gameState.phase !== 'game_over' || room.status === 'finished') {
    return;
  }
  room.status = 'finished';
  const gs = room.gameState;
  for (const player of gs.players) {
    if (player.isBot) continue;
    const profile = store.profiles[player.id];
    if (!profile) continue;
    const reward = computeMatchRewards(gs, player.id);
    if (gs.mode === 'bots' && reward.coinsEarned > 0) {
      const today = todayDateKey();
      const rewardDay = store.soloRewardDays[player.id];
      const rewardedToday = rewardDay?.day === today ? rewardDay.count : 0;
      if (rewardedToday >= SOLO_REWARDS_PER_DAY) continue;
      store.soloRewardDays[player.id] = { day: today, count: rewardedToday + 1 };
    }
    const applied = applySharedBotMatchReward(profile, 'monopoly', reward.won, gs.mode, {
      coinsOverride: reward.coinsEarned,
      seasonalPointsOverride: reward.seasonalPointsEarned,
      rankedPointsOverride: reward.rankedPointsEarned,
      propertiesBought: player.matchStats.propertiesBought,
      doublesRolled: player.matchStats.doublesRolled,
      housesBuilt: player.matchStats.housesBuilt,
    });
    store.profiles[player.id] = applied.profile;
  }
  saveStore();
}

function notifyOfflineTurnOwner(room: MultiplayerRoom, kindOverride?: 'trade') {
  if (!sendTelegramTurnPush || !room.gameState || room.status !== 'playing' || room.solo) return;
  const gs = room.gameState;
  if (gs.phase === 'game_over') return;

  let targetUserId: string | null = null;
  let kind: 'turn' | 'auction' | 'trade' = 'turn';
  let timerSec = gs.turnTimerSec ?? room.turnTimerSec ?? 0;

  if (kindOverride === 'trade' && gs.pendingTrade) {
    targetUserId = gs.pendingTrade.toPlayerId;
    kind = 'trade';
  } else if (gs.phase === 'awaiting_auction' && gs.auction) {
    targetUserId = gs.auction.activeBidderIds[gs.auction.turnBidderIndex] ?? null;
    kind = 'auction';
    timerSec = timerSec > 0 ? 15 : 0;
  } else if (gs.phase === 'awaiting_debt' && gs.debtorId) {
    targetUserId = gs.debtorId;
    kind = 'turn';
  } else {
    targetUserId = gs.players[gs.currentPlayerIndex]?.id ?? null;
    kind = 'turn';
  }

  if (!targetUserId) return;
  const player = gs.players.find((p) => p.id === targetUserId);
  if (!player || player.isBot || player.bankrupt) return;

  // Send Telegram push alert when player is not currently connected to this room's WebSocket
  const connectedIds = getConnectedUserIdsForRoom(room.code);
  if (connectedIds.includes(targetUserId)) return;

  const targetProfile = store.profiles[targetUserId];
  if (!targetProfile?.telegramId) return;

  void sendTelegramTurnPush(targetProfile.telegramId, {
    displayName: targetProfile.displayName,
    roomCode: room.code,
    roomName: room.name,
    turnNumber: gs.turnNumber,
    kind,
    timerSec,
  }).catch(() => {});
}

function clearTurnTimerForRoom(code: string) {
  const existing = roomTurnTimers.get(code);
  if (existing) {
    clearTimeout(existing);
    roomTurnTimers.delete(code);
  }
}

function scheduleTurnTimerForRoom(code: string) {
  clearTurnTimerForRoom(code);
  const room = rooms.get(code);
  if (!room || !room.gameState || room.status !== 'playing' || room.gameState.phase === 'game_over') {
    if (room?.gameState) room.gameState.turnDeadlineAt = null;
    return;
  }

  const gs = room.gameState;
  const baseSec = gs.turnTimerSec ?? room.turnTimerSec ?? 0;
  if (baseSec <= 0) {
    gs.turnDeadlineAt = null;
    return;
  }

  // If a bot is acting next, no need to run a human AFK timeout
  if (chooseBotAction(gs)) {
    gs.turnDeadlineAt = null;
    return;
  }

  const durationSec = gs.phase === 'awaiting_auction' ? 15 : baseSec;
  gs.turnDeadlineAt = Date.now() + durationSec * 1000;

  const timer = setTimeout(() => {
    roomTurnTimers.delete(code);
    const liveRoom = rooms.get(code);
    if (!liveRoom || !liveRoom.gameState || liveRoom.status !== 'playing') return;
    if (liveRoom.gameState.phase === 'game_over') return;

    liveRoom.gameState = applyAfkTimeoutAction(liveRoom.gameState);
    liveRoom.updatedAt = Date.now();
    finalizeMultiplayerMatchIfEnded(liveRoom);
    scheduleTurnTimerForRoom(code);
    persistRooms();
    broadcastRoom(code, { type: 'room:state', room: liveRoom });
    notifyOfflineTurnOwner(liveRoom);
    scheduleBotStepForRoom(code);
  }, durationSec * 1000 + 250);

  roomTurnTimers.set(code, timer);
}

function scheduleBotStepForRoom(code: string) {
  const existingTimer = roomBotTimers.get(code);
  if (existingTimer) {
    clearTimeout(existingTimer);
    roomBotTimers.delete(code);
  }

  const room = rooms.get(code);
  if (!room || !room.gameState || room.gameState.phase === 'game_over') return;
  const pendingAction = chooseBotAction(room.gameState);
  if (!pendingAction) {
    scheduleTurnTimerForRoom(code);
    return;
  }

  const timer = setTimeout(() => {
    roomBotTimers.delete(code);
    const liveRoom = rooms.get(code);
    if (!liveRoom || !liveRoom.gameState) return;
    const action = chooseBotAction(liveRoom.gameState);
    if (!action) return;

    let next = liveRoom.gameState;
    if (action.type === 'jail_card') next = useJailFreeCard(next);
    else if (action.type === 'jail_bail') next = payJailBail(next);
    else if (action.type === 'roll') next = rollDiceAndMove(next);
    else if (action.type === 'buy') next = buyCurrentProperty(next);
    else if (action.type === 'decline') next = declineCurrentProperty(next);
    else if (action.type === 'auction_bid')
      next = placeAuctionBid(next, action.playerId, action.amount);
    else if (action.type === 'auction_pass') next = passAuction(next, action.playerId);
    else if (action.type === 'trade_accept') next = acceptTrade(next, action.playerId);
    else if (action.type === 'trade_propose') next = botProposeTrade(next, action.playerId);
    else if (action.type === 'trade_decline') next = declineTrade(next, action.playerId);
    else if (action.type === 'build') next = buildHouse(next, action.tileId);
    else if (action.type === 'end_turn') next = endTurn(next);

    liveRoom.gameState = next;
    liveRoom.updatedAt = Date.now();
    finalizeMultiplayerMatchIfEnded(liveRoom);
    scheduleTurnTimerForRoom(code);
    persistRooms();
    broadcastRoom(code, { type: 'room:state', room: liveRoom });
    notifyOfflineTurnOwner(liveRoom);
    scheduleBotStepForRoom(code);
  }, botActionDelayMs(pendingAction, Boolean(room.botsFast)));

  roomBotTimers.set(code, timer);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  // Render (and most PaaS) put one reverse proxy in front: trust it for req.ip
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use('/api', (req, res, next) => {
    if (isRateLimited(`api:${req.ip}`, 240, 60 * 1000)) {
      res.status(429).json({ error: 'Слишком много запросов, попробуйте чуть позже' });
      return;
    }
    next();
  });

  // Auth middleware for protected routes
  function requireAuth(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) {
    const auth = req.headers.authorization;
    const token = auth?.startsWith('Bearer ') ? auth.slice(7) : undefined;
    const userId = verifySessionToken(token);
    if (!userId || !store.profiles[userId]) {
      res.status(401).json({ error: 'Требуется авторизация сессии' });
      return;
    }
    (req as express.Request & { userId: string }).userId = userId;
    next();
  }

  // 1. Session bootstrap (Telegram Mini App initData or browser guest identity)
  app.post('/api/auth/session', (req, res) => {
    const { initData, guestId, guestSecret, displayName, username, avatarUrl } =
      req.body ?? {};

    let resolvedUserId: string;
    let resolvedName: string;
    let resolvedUsername: string;
    let telegramId: string | undefined;
    let resolvedAvatarUrl: string | undefined;
    let issuedGuest: { guestId: string; guestSecret: string } | undefined;

    const verifiedTg =
      typeof initData === 'string' ? verifyTelegramInitData(initData) : null;

    if (verifiedTg) {
      resolvedUserId = `tg_${verifiedTg.id}`;
      telegramId = verifiedTg.id;
      resolvedName = sanitizeDisplayName(verifiedTg.first_name, 'Игрок Telegram');
      resolvedUsername = sanitizeDisplayName(
        verifiedTg.username,
        `tg_${verifiedTg.id}`
      );
      resolvedAvatarUrl =
        sanitizeAvatarUrl(verifiedTg.photo_url) || sanitizeAvatarUrl(avatarUrl);
    } else {
      // A guest is identified by a server-issued id + secret pair. Knowing someone's
      // userId (it's public on the leaderboard) is not enough to log in as them.
      let existingGuestId: string | null = null;
      if (
        typeof guestId === 'string' &&
        typeof guestSecret === 'string' &&
        GUEST_ID_RE.test(guestId) &&
        guestSecret.length >= 32 &&
        guestSecret.length <= 128
      ) {
        const storedHash = store.guestSecrets[guestId];
        if (
          storedHash &&
          store.profiles[guestId] &&
          safeEqualStrings(storedHash, hashSecret(guestSecret))
        ) {
          existingGuestId = guestId;
        }
      }
      if (existingGuestId) {
        resolvedUserId = existingGuestId;
      } else {
        if (isRateLimited(`guest_create:${req.ip}`, 20, 60 * 60 * 1000)) {
          res
            .status(429)
            .json({ error: 'Слишком много новых профилей с этого адреса, попробуйте позже' });
          return;
        }
        let newId: string;
        do {
          newId = `g_${crypto.randomBytes(12).toString('base64url')}`;
        } while (store.profiles[newId]);
        const newSecret = crypto.randomBytes(32).toString('base64url');
        store.guestSecrets[newId] = hashSecret(newSecret);
        issuedGuest = { guestId: newId, guestSecret: newSecret };
        resolvedUserId = newId;
      }
      resolvedName = sanitizeDisplayName(displayName, 'Неон Игрок');
      resolvedUsername = sanitizeDisplayName(username, 'neon_player');
      resolvedAvatarUrl = sanitizeAvatarUrl(avatarUrl);
    }

    const profile = getOrCreateProfile(
      resolvedUserId,
      resolvedName,
      resolvedUsername,
      telegramId
    );
    if (resolvedAvatarUrl && profile.avatarUrl !== resolvedAvatarUrl) {
      profile.avatarUrl = resolvedAvatarUrl;
      saveStore();
    }
    const token = signSessionToken(profile.userId);
    res.json({ token, profile, guest: issuedGuest });
  });

  app.get('/api/profile', requireAuth, (req, res) => {
    const userId = (req as express.Request & { userId: string }).userId;
    res.json({ profile: store.profiles[userId] });
  });

  app.post('/api/profile/name', requireAuth, (req, res) => {
    const userId = (req as express.Request & { userId: string }).userId;
    const profile = store.profiles[userId];
    const nextName = sanitizeDisplayName(req.body?.displayName, '');
    if (!nextName || nextName.length < 2) {
      res.status(400).json({ error: 'Имя должно содержать минимум 2 символа' });
      return;
    }
    profile.displayName = nextName;
    saveStore();
    res.json({ profile });
  });

  // 2. Shop endpoints
  app.post('/api/shop/buy', requireAuth, (req, res) => {
    const userId = (req as express.Request & { userId: string }).userId;
    const { itemId, currency } = req.body ?? {};
    if (typeof itemId !== 'string') {
      res.status(400).json({ error: 'Некорректный ID предмета' });
      return;
    }
    const mode = currency === 'seasonal' ? 'seasonal' : 'coins';
    const result = purchaseShopItem(store.profiles[userId], itemId, mode);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    store.profiles[userId] = result.profile;
    saveStore();
    res.json({ profile: result.profile });
  });

  app.post('/api/shop/equip', requireAuth, (req, res) => {
    const userId = (req as express.Request & { userId: string }).userId;
    const { itemId } = req.body ?? {};
    if (typeof itemId !== 'string') {
      res.status(400).json({ error: 'Некорректный ID предмета' });
      return;
    }
    const result = equipShopItem(store.profiles[userId], itemId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    store.profiles[userId] = result.profile;
    saveStore();
    res.json({ profile: result.profile });
  });

  // 3. Daily rewards, Achievements, Seasonal Milestones
  app.post('/api/daily/claim', requireAuth, (req, res) => {
    const userId = (req as express.Request & { userId: string }).userId;
    const result = claimDailyReward(store.profiles[userId], todayDateKey());
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    store.profiles[userId] = result.profile;
    saveStore();
    res.json({
      profile: result.profile,
      dayClaimed: result.dayClaimed,
      coinsAwarded: result.coinsAwarded,
    });
  });

  app.post('/api/achievements/claim', requireAuth, (req, res) => {
    const userId = (req as express.Request & { userId: string }).userId;
    const { achievementId } = req.body ?? {};
    if (typeof achievementId !== 'string') {
      res.status(400).json({ error: 'Некорректный ID достижения' });
      return;
    }
    const result = claimAchievement(store.profiles[userId], achievementId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    store.profiles[userId] = result.profile;
    saveStore();
    res.json({ profile: result.profile, coinsAwarded: result.coinsAwarded });
  });

  app.post('/api/seasonal/claim', requireAuth, (req, res) => {
    const userId = (req as express.Request & { userId: string }).userId;
    const { milestoneId } = req.body ?? {};
    if (typeof milestoneId !== 'string') {
      res.status(400).json({ error: 'Некорректный ID этапа' });
      return;
    }
    const result = claimSeasonalMilestone(store.profiles[userId], milestoneId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    store.profiles[userId] = result.profile;
    saveStore();
    res.json({ profile: result.profile, coinsAwarded: result.coinsAwarded });
  });

  // 4. Solo vs Bots matches are played on the server (WebSocket 'solo:start') and
  // rewarded in finalizeMultiplayerMatchIfEnded, like matches with friends.

  // 5. Shared Bot Hub Sync (Mafia / Crocodile / Durak coins integration)
  // The client can't be trusted to report its own wins: in production results only
  // arrive from the main bot via /api/bot/webhook. This endpoint is a local-dev demo.
  app.post('/api/bot/sync', requireAuth, (req, res) => {
    if (IS_PROD) {
      res.status(403).json({
        error: 'Результаты других игр начисляет только общий Telegram-бот',
      });
      return;
    }
    const userId = (req as express.Request & { userId: string }).userId;
    const { game, won } = req.body ?? {};
    const validGames: SharedBotGameId[] = ['mafia', 'crocodile', 'durak'];
    if (!validGames.includes(game)) {
      res.status(400).json({ error: 'Поддерживаются только игры: mafia, crocodile, durak' });
      return;
    }
    // Never grants ranked points: those come only from verified multiplayer matches
    const applied = applySharedBotMatchReward(
      store.profiles[userId],
      game,
      Boolean(won),
      'bots'
    );
    store.profiles[userId] = applied.profile;
    saveStore();
    res.json({
      profile: applied.profile,
      coinsAdded: applied.coinsAdded,
      rankedAdded: applied.rankedAdded,
    });
  });

  // Production webhook for external Telegram Bot (Mafia/Crocodile/Durak) using SHARED_BOT_SECRET
  app.post('/api/bot/webhook', (req, res) => {
    const secret = process.env.SHARED_BOT_SECRET;
    if (!secret) {
      res.status(503).json({
        error: 'SHARED_BOT_SECRET не настроен на сервере',
      });
      return;
    }
    const provided = String(req.headers['x-bot-secret'] || '');
    const a = Buffer.from(secret);
    const b = Buffer.from(provided);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ error: 'Неверный секретный ключ бота' });
      return;
    }
    const { telegramId, displayName, username, game, won, withFriends } =
      req.body ?? {};
    const validGames: SharedBotGameId[] = ['mafia', 'crocodile', 'durak', 'monopoly'];
    if (!/^\d{1,20}$/.test(String(telegramId ?? '')) || !validGames.includes(game)) {
      res.status(400).json({ error: 'Некорректные данные вебхука' });
      return;
    }
    const userId = `tg_${String(telegramId)}`;
    const profile = getOrCreateProfile(
      userId,
      sanitizeDisplayName(displayName, 'Игрок Telegram'),
      sanitizeDisplayName(username, userId),
      String(telegramId)
    );
    const mode: GameMode = withFriends ? 'friends' : 'bots';
    const applied = applySharedBotMatchReward(profile, game, Boolean(won), mode);
    store.profiles[userId] = applied.profile;
    saveStore();
    res.json({
      ok: true,
      coins: applied.profile.coins,
      rankedPoints: applied.profile.rankedPoints,
    });
  });

  const buildLeaderboardEntries = (): LeaderboardEntry[] => {
    const userEntries: LeaderboardEntry[] = Object.values(store.profiles)
      .filter((p) => p.rankedPoints > 0 || p.friendsGames > 0)
      .map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        username: p.username,
        avatarUrl: p.avatarUrl,
        frameId: p.equipped.frame,
        tokenId: p.equipped.token,
        rankedPoints: p.rankedPoints,
        friendsWins: p.friendsWins,
        friendsGames: p.friendsGames,
        sharedBotGames:
          p.sharedBotStats.monopoly.games +
          p.sharedBotStats.mafia.games +
          p.sharedBotStats.crocodile.games +
          p.sharedBotStats.durak.games,
      }));

    return [...store.seedLeaderboard, ...userEntries]
      .sort((a, b) => b.rankedPoints - a.rankedPoints || b.friendsWins - a.friendsWins)
      .slice(0, 30);
  };

  // Start built-in Telegram Bot (uses public HTTPS Mini App URL — skips private Google-auth dev URLs)
  const miniAppUrl = pickPublicMiniAppUrl(
    [
      process.env.MINI_APP_URL,
      process.env.RENDER_EXTERNAL_URL,
      process.env.APP_URL,
    ],
    PORT
  );

  app.get('/health', (_req, res) => {
    res.json({ ok: true, mode: telegramBot.getStatus().mode });
  });

  const claimDailyForBotProfile = (targetProfile: PlayerProfile) => {
    const res = claimDailyReward(targetProfile, todayDateKey());
    if (res.ok) {
      store.profiles[targetProfile.userId] = res.profile;
      saveStore();
    }
    return res;
  };

  const getActiveRoomSummaryForUser = (userId: string): ActiveRoomSummary | null => {
    const active = findUserActiveRoom(userId);
    return active ? buildActiveRoomSummary(active, userId) : null;
  };

  const telegramBot = startTelegramBotRunner({
    botToken: process.env.TELEGRAM_BOT_TOKEN,
    miniAppUrl,
    hasWebhookSecret: Boolean(process.env.SHARED_BOT_SECRET?.trim()),
    getProfileForTelegramUser: ({ telegramId, displayName, username }) =>
      getOrCreateProfile(
        `tg_${telegramId}`,
        sanitizeDisplayName(displayName, 'Игрок Telegram'),
        sanitizeDisplayName(username, `tg_${telegramId}`),
        telegramId
      ),
    getLeaderboard: buildLeaderboardEntries,
    getActiveRoomForUser: getActiveRoomSummaryForUser,
    createQuickRoomCode: (hostProfile) => {
      const existing = findUserActiveRoom(hostProfile.userId);
      if (existing && existing.status === 'lobby' && existing.hostId === hostProfile.userId) {
        return existing.code;
      }
      return createRoomForHost(hostProfile).code;
    },
    claimDailyForProfile: claimDailyForBotProfile,
  });
  sendTelegramTurnPush = telegramBot.sendTurnNotification;

  app.get('/api/bot/status', (_req, res) => {
    const st = telegramBot.getStatus();
    const fallbackBot =
      process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, '') ||
      'Testmonopolyfortwojokerbot';
    res.json({
      status: {
        ...st,
        botUsername: st.botUsername || fallbackBot,
      },
    });
  });

  app.post('/api/bot/local-command', requireAuth, (req, res) => {
    const userId = (req as express.Request & { userId: string }).userId;
    const profile = store.profiles[userId];
    if (!profile) {
      res.status(404).json({ error: 'Профиль не найден' });
      return;
    }
    const rawCommand =
      typeof req.body?.command === 'string' ? req.body.command.trim().slice(0, 120) : '/start';
    const reply = handleBotCommand(rawCommand || '/start', {
      profile,
      leaderboard: buildLeaderboardEntries(),
      miniAppUrl: telegramBot.getStatus().miniAppUrl,
      botUsername: telegramBot.getStatus().botUsername,
      activeRoom: getActiveRoomSummaryForUser(userId),
      createQuickRoomCode: (hostProfile) => {
        const existing = findUserActiveRoom(hostProfile.userId);
        if (existing && existing.status === 'lobby' && existing.hostId === hostProfile.userId) {
          return existing.code;
        }
        return createRoomForHost(hostProfile).code;
      },
      claimDaily: claimDailyForBotProfile,
    });
    res.json({
      command: rawCommand || '/start',
      reply,
      status: telegramBot.getStatus(),
    });
  });

  // 6. Global Leaderboard (strictly ranked points from Friends matches)
  app.get('/api/leaderboard', (_req, res) => {
    res.json({ leaderboard: buildLeaderboardEntries() });
  });

  // 7. Public room summary list & current player's active resumable room
  app.get('/api/rooms', requireAuth, (_req, res) => {
    const list = Array.from(rooms.values())
      .filter((r) => r.status === 'lobby')
      .map((r) => ({
        code: r.code,
        name: r.name,
        playersCount: r.members.length,
      }));
    res.json({ rooms: list });
  });

  app.get('/api/rooms/my-active', requireAuth, (req, res) => {
    const userId = (req as express.Request & { userId: string }).userId;
    const active = findUserActiveRoom(userId);
    const solo = findUserSoloRoom(userId);
    res.json({
      activeRoom: active ? buildActiveRoomSummary(active, userId) : null,
      soloRoom: solo ? buildActiveRoomSummary(solo, userId) : null,
    });
  });

  // Resume bot timers for any rehydrated active rooms on startup
  for (const room of rooms.values()) {
    if (room.status === 'playing' && room.gameState) {
      scheduleBotStepForRoom(room.code);
    }
  }

  // HTTP server + WebSocket attachment on port 3000
  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: WS_MAX_PAYLOAD_BYTES,
  });

  wss.on('connection', (ws, req) => {
    // Without an 'error' listener a single malformed/oversized frame from any client
    // throws an unhandled error and takes the whole server down.
    ws.on('error', (err) => {
      console.warn('[WS] client socket error:', (err as Error).message);
      ws.terminate();
    });
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const token = url.searchParams.get('token') || undefined;
    const userId = verifySessionToken(token);
    if (!userId || !store.profiles[userId]) {
      ws.close(4001, 'Unauthorized');
      return;
    }
    let openSocketsForUser = 0;
    for (const m of socketMeta.values()) {
      if (m.userId === userId) openSocketsForUser++;
    }
    if (openSocketsForUser >= WS_MAX_SOCKETS_PER_USER) {
      ws.close(4029, 'Too many connections');
      return;
    }

    socketMeta.set(ws, { userId, roomCode: null });
    let msgWindowStart = Date.now();
    let msgCount = 0;
    let lastChatAt = 0;

    // Immediately inform connecting client if they have a resumable active room/match
    const existingActive = findUserActiveRoom(userId);
    const existingSolo = findUserSoloRoom(userId);
    if (existingActive || existingSolo) {
      ws.send(
        JSON.stringify({
          type: 'room:active_summary',
          activeRoom: existingActive ? buildActiveRoomSummary(existingActive, userId) : null,
          soloRoom: existingSolo ? buildActiveRoomSummary(existingSolo, userId) : null,
        })
      );
    }

    ws.on('message', (raw) => {
      const now = Date.now();
      if (now - msgWindowStart >= 10_000) {
        msgWindowStart = now;
        msgCount = 0;
      }
      msgCount += 1;
      if (msgCount > 60) {
        if (msgCount === 61) {
          ws.send(JSON.stringify({ type: 'room:error', error: 'Слишком много действий, подождите немного' }));
        }
        return;
      }
      let msg: { type?: string; [key: string]: unknown };
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return;
      const meta = socketMeta.get(ws);
      if (!meta) return;
      const profile = store.profiles[meta.userId];
      if (!profile) return;

      if (msg.type === 'room:ping') {
        ws.send(JSON.stringify({ type: 'room:pong', ts: Date.now() }));
        return;
      }

      if (msg.type === 'room:sync') {
        const target =
          (meta.roomCode ? rooms.get(meta.roomCode) : null) ??
          findUserActiveRoom(profile.userId);
        if (target && target.members.some((m) => m.userId === profile.userId)) {
          if (!roomSockets.has(target.code)) roomSockets.set(target.code, new Set());
          roomSockets.get(target.code)!.add(ws);
          meta.roomCode = target.code;
          ws.send(JSON.stringify({ type: 'room:state', room: serializeRoom(target) }));
        } else {
          ws.send(JSON.stringify({ type: 'room:active_summary', activeRoom: null }));
        }
        return;
      }

      const leaveCurrentRoom = (explicitLeave = false) => {
        if (!meta.roomCode) return;
        const oldCode = meta.roomCode;
        roomSockets.get(oldCode)?.delete(ws);
        meta.roomCode = null;
        const oldRoom = rooms.get(oldCode);
        if (!oldRoom) return;
        if (oldRoom.status === 'lobby' && explicitLeave) {
          oldRoom.members = oldRoom.members.filter((m) => m.userId !== meta.userId);
          oldRoom.updatedAt = Date.now();
          if (oldRoom.members.filter((m) => !m.isBot).length === 0) {
            dropRoom(oldCode);
          } else {
            if (oldRoom.hostId === meta.userId) {
              const nextHost = oldRoom.members.find((m) => !m.isBot);
              if (nextHost) oldRoom.hostId = nextHost.userId;
            }
            broadcastRoom(oldCode, { type: 'room:state', room: oldRoom });
          }
          persistRooms();
        } else {
          // For playing matches (or non-explicit detach), preserve the player's seat & progress so they can rejoin!
          broadcastRoom(oldCode, { type: 'room:state', room: oldRoom });
        }
      };

      if (msg.type === 'solo:start') {
        leaveCurrentRoom(true);
        const room = createSoloRoomForUser(profile, msg.editionId, msg.fastStart, msg);
        room.botsFast = msg.botsFast === true;
        roomSockets.set(room.code, new Set([ws]));
        meta.roomCode = room.code;
        persistRooms();
        ws.send(JSON.stringify({ type: 'room:state', room: serializeRoom(room) }));
        scheduleBotStepForRoom(room.code);
        return;
      }

      if (msg.type === 'room:create') {
        leaveCurrentRoom(true);
        const room = createRoomForHost(
          profile,
          msg.name,
          msg.editionId,
          msg.fastStart,
          msg.turnTimerSec,
          msg
        );
        roomSockets.set(room.code, new Set([ws]));
        meta.roomCode = room.code;
        ws.send(JSON.stringify({ type: 'room:state', room: serializeRoom(room) }));
        return;
      }

      if (msg.type === 'room:set_bots_fast') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room || !room.solo || room.hostId !== profile.userId) return;
        room.botsFast = msg.fast === true;
        persistRooms();
        broadcastRoom(room.code, { type: 'room:state', room: serializeRoom(room) });
        scheduleBotStepForRoom(room.code);
        return;
      }

      if (msg.type === 'room:set_edition') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room || room.hostId !== profile.userId || room.status !== 'lobby') return;
        const nextEdition = getEdition(
          typeof msg.editionId === 'string' ? msg.editionId : 'world'
        );
        room.editionId = nextEdition.id as MonopolyEditionId;
        room.updatedAt = Date.now();
        persistRooms();
        broadcastRoom(room.code, { type: 'room:state', room });
        return;
      }

      if (msg.type === 'room:set_settings') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room || room.hostId !== profile.userId || room.status !== 'lobby') return;
        if (typeof msg.fastStart === 'boolean') {
          room.fastStart = msg.fastStart;
        }
        if (msg.turnTimerSec !== undefined) {
          const allowedTimers = [0, 30, 45, 60, 90];
          const nextTimer = Number(msg.turnTimerSec);
          if (allowedTimers.includes(nextTimer)) {
            room.turnTimerSec = nextTimer;
          }
        }
        room.updatedAt = Date.now();
        persistRooms();
        broadcastRoom(room.code, { type: 'room:state', room });
        return;
      }

      if (msg.type === 'room:join') {
        const rawCode = String(msg.code || '').trim().toUpperCase();
        const code = rawCode.startsWith('ROOM_') ? rawCode.slice(5) : rawCode;
        const room = rooms.get(code);
        if (!room) {
          ws.send(JSON.stringify({ type: 'room:error', error: 'Комната с таким кодом не найдена' }));
          return;
        }
        if (meta.roomCode && meta.roomCode !== code) {
          leaveCurrentRoom(false);
        }
        const existingMember = room.members.find((m) => m.userId === profile.userId);
        if (existingMember) {
          // Seamless rejoin: refresh latest profile avatar/cosmetics and reconnect to exact match state!
          existingMember.displayName = profile.displayName;
          existingMember.avatarUrl = profile.avatarUrl;
          existingMember.equipped = { ...profile.equipped };
          if (room.gameState) {
            const gsPlayer = room.gameState.players.find((p) => p.id === profile.userId);
            if (gsPlayer) {
              gsPlayer.name = profile.displayName;
              gsPlayer.avatarUrl = profile.avatarUrl;
              gsPlayer.equipped = { ...profile.equipped };
            }
          }
        } else {
          if (roomKickedUserIds.get(code)?.has(profile.userId)) {
            ws.send(JSON.stringify({ type: 'room:error', error: 'Хост исключил вас из этой комнаты' }));
            return;
          }
          if (room.status !== 'lobby') {
            ws.send(
              JSON.stringify({
                type: 'room:error',
                error: 'Партия в этой комнате уже идёт (присоединиться могут только участники матча)',
              })
            );
            return;
          }
          if (room.members.length >= 4) {
            ws.send(JSON.stringify({ type: 'room:error', error: 'В комнате уже максимум 4 игрока' }));
            return;
          }
          room.members.push({
            userId: profile.userId,
            displayName: profile.displayName,
            avatarUrl: profile.avatarUrl,
            isBot: false,
            ready: true,
            equipped: { ...profile.equipped },
          });
        }
        room.updatedAt = Date.now();
        if (!roomSockets.has(code)) roomSockets.set(code, new Set());
        roomSockets.get(code)!.add(ws);
        meta.roomCode = code;
        persistRooms();
        broadcastRoom(code, { type: 'room:state', room });
        if (room.status === 'playing' && room.gameState) {
          scheduleBotStepForRoom(code);
        }
        return;
      }

      if (msg.type === 'room:leave') {
        const prevRoom = meta.roomCode ? rooms.get(meta.roomCode) : null;
        const explicitLobbyLeave = prevRoom?.status === 'lobby';
        leaveCurrentRoom(explicitLobbyLeave);
        const prevSummary =
          prevRoom && prevRoom.status === 'playing'
            ? buildActiveRoomSummary(prevRoom, profile.userId)
            : null;
        ws.send(
          JSON.stringify({
            type: 'room:left',
            activeRoom: prevRoom?.solo ? null : prevSummary,
            soloRoom: prevRoom?.solo ? prevSummary : undefined,
          })
        );
        return;
      }

      if (msg.type === 'room:add_bot') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room || room.hostId !== profile.userId || room.status !== 'lobby') return;
        if (room.members.length >= 4) return;
        const botIdx = room.members.filter((m) => m.isBot).length;
        const preset = DEFAULT_BOT_PROFILES[botIdx % DEFAULT_BOT_PROFILES.length];
        room.members.push({
          userId: `bot_${room.code}_${botIdx + 1}`,
          displayName: preset.name,
          isBot: true,
          ready: true,
          equipped: { ...preset.equipped },
        });
        room.updatedAt = Date.now();
        persistRooms();
        broadcastRoom(room.code, { type: 'room:state', room });
        return;
      }

      if (msg.type === 'room:kick') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room || room.hostId !== profile.userId) {
          ws.send(
            JSON.stringify({
              type: 'room:error',
              error: 'Только хост может исключать участников из комнаты',
            })
          );
          return;
        }
        const targetUserId = typeof msg.targetUserId === 'string' ? msg.targetUserId : '';
        if (!targetUserId || targetUserId === profile.userId) return;
        const targetMember = room.members.find((m) => m.userId === targetUserId);
        if (!targetMember) return;
        // During a match the host may only remove players who have dropped out
        // (otherwise kicking becomes a way to "win" against connected opponents).
        if (
          room.solo ||
          (room.status === 'playing' &&
            (targetMember.isBot ||
              getConnectedUserIdsForRoom(room.code).includes(targetUserId)))
        ) {
          ws.send(
            JSON.stringify({
              type: 'room:error',
              error: room.solo
                ? 'В партии с ботами нельзя исключать участников'
                : 'Во время партии можно исключить только отключившегося игрока',
            })
          );
          return;
        }

        room.members = room.members.filter((m) => m.userId !== targetUserId);
        room.updatedAt = Date.now();
        if (!targetMember.isBot) {
          if (!roomKickedUserIds.has(room.code)) roomKickedUserIds.set(room.code, new Set());
          roomKickedUserIds.get(room.code)!.add(targetUserId);
        }

        // If a match is already playing, cleanly bankrupt/release the kicked player so turn order continues
        if (room.status === 'playing' && room.gameState) {
          const gs = room.gameState;
          const kickedPlayer = gs.players.find((p) => p.id === targetUserId);
          if (kickedPlayer && !kickedPlayer.bankrupt) {
            kickedPlayer.bankrupt = true;
            kickedPlayer.money = 0;
            for (const [tileIdStr, own] of Object.entries(gs.ownership)) {
              if (own.ownerId === targetUserId) {
                delete gs.ownership[Number(tileIdStr)];
              }
            }
            if (gs.auction) {
              gs.auction.activeBidderIds = gs.auction.activeBidderIds.filter(
                (id) => id !== targetUserId
              );
              if (gs.auction.activeBidderIds.length <= 1) {
                gs.auction = null;
                const currP = gs.players[gs.currentPlayerIndex];
                gs.phase =
                  gs.consecutiveDoubles > 0 &&
                  gs.consecutiveDoubles < 3 &&
                  currP &&
                  !currP.inJail &&
                  !currP.bankrupt
                    ? 'awaiting_roll'
                    : 'awaiting_end_turn';
              } else {
                gs.auction.turnBidderIndex %= gs.auction.activeBidderIds.length;
              }
            }
            if (gs.pendingTrade &&
              (gs.pendingTrade.fromPlayerId === targetUserId ||
                gs.pendingTrade.toPlayerId === targetUserId)) {
              gs.pendingTrade = null;
            }
            const kickedWasDebtor = gs.debtorId === targetUserId;
            if (kickedWasDebtor) gs.debtorId = null;
            const activeAlive = gs.players.filter((p) => !p.bankrupt);
            if (activeAlive.length <= 1) {
              gs.winnerId = activeAlive[0]?.id ?? null;
              gs.phase = 'game_over';
              // A win by kicking the last opponent doesn't count for the ranked leaderboard
              gs.endedEarly = true;
              // finalizeMultiplayerMatchIfEnded (below) marks the room finished and pays rewards
            } else if (gs.players[gs.currentPlayerIndex]?.id === targetUserId) {
              let nextIdx = (gs.currentPlayerIndex + 1) % gs.players.length;
              while (gs.players[nextIdx].bankrupt) {
                nextIdx = (nextIdx + 1) % gs.players.length;
              }
              gs.currentPlayerIndex = nextIdx;
              gs.phase = 'awaiting_roll';
              gs.pendingTileId = null;
              gs.consecutiveDoubles = 0;
            } else if (kickedWasDebtor && gs.phase === 'awaiting_debt') {
              gs.phase = 'awaiting_end_turn';
            }
          }
        }
        finalizeMultiplayerMatchIfEnded(room);
        if (room.status === 'finished') clearTurnTimerForRoom(room.code);

        const kickMsg: ChatMessage = {
          id: `sys_kick_${Date.now()}`,
          roomId: room.code,
          senderId: 'system',
          senderName: 'Бот Монополии',
          frameId: 'frame_cyber',
          text: `${targetMember.displayName} исключён хостом из комнаты.`,
          timestamp: Date.now(),
        };
        room.chat = [...room.chat, kickMsg].slice(-50);

        // Detach and notify any active WebSocket of the kicked player
        const clients = roomSockets.get(room.code);
        if (clients) {
          for (const client of Array.from(clients)) {
            const cMeta = socketMeta.get(client);
            if (cMeta?.userId === targetUserId) {
              clients.delete(client);
              cMeta.roomCode = null;
              if (client.readyState === WebSocket.OPEN) {
                client.send(
                  JSON.stringify({
                    type: 'room:kicked',
                    code: room.code,
                    message: 'Хост исключил вас из комнаты',
                  })
                );
              }
            }
          }
        }

        persistRooms();
        broadcastRoom(room.code, { type: 'room:state', room });
        if (room.status === 'playing' && room.gameState) {
          scheduleTurnTimerForRoom(room.code);
          scheduleBotStepForRoom(room.code);
        }
        return;
      }

      if (msg.type === 'room:start') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room || room.hostId !== profile.userId || room.status !== 'lobby') return;
        if (room.members.length < 2) {
          ws.send(
            JSON.stringify({
              type: 'room:error',
              error: 'Нужно минимум 2 участника (пригласите друга или добавьте бота)',
            })
          );
          return;
        }
        // Ranked 'friends' mode ONLY when there are at least 2 real human players!
        const humanCount = room.members.filter((m) => !m.isBot).length;
        const mode: GameMode = humanCount >= 2 ? 'friends' : 'bots';
        room.status = 'playing';
        room.updatedAt = Date.now();
        room.gameState = createInitialGameState(
          room.members.map((m) => ({
            id: m.userId,
            name: m.displayName,
            avatarUrl: m.avatarUrl,
            isBot: m.isBot,
            equipped: m.equipped,
          })),
          mode,
          `room_${room.code}`,
          room.editionId,
          {
            fastStart: Boolean(room.fastStart),
            turnTimerSec: room.turnTimerSec ?? 60,
            ...sanitizeMatchRules(room.matchRules),
          }
        );
        scheduleTurnTimerForRoom(room.code);
        persistRooms();
        broadcastRoom(room.code, { type: 'room:state', room });
        notifyOfflineTurnOwner(room);
        scheduleBotStepForRoom(room.code);
        return;
      }

      if (msg.type === 'game:action') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room || !room.gameState) return;
        const gs = room.gameState;
        const active = gs.players[gs.currentPlayerIndex];
        const action = String(msg.action || '');

        if (
          action === 'finish_early' &&
          room.hostId === profile.userId &&
          room.status === 'playing' &&
          gs.phase !== 'game_over'
        ) {
          clearTurnTimerForRoom(room.code);
          room.gameState = declareEarlyFinishByNetWorth(gs);
          room.updatedAt = Date.now();
          finalizeMultiplayerMatchIfEnded(room);
          persistRooms();
          broadcastRoom(room.code, { type: 'room:state', room });
          return;
        }

        // Trade proposals & responses can be initiated by any active participant in the match
        if (action === 'trade_propose' && msg.trade && typeof msg.trade === 'object') {
          const payload = msg.trade as {
            toPlayerId?: string;
            offerTileIds?: number[];
            requestTileIds?: number[];
            offerMoney?: number;
            requestMoney?: number;
            offerJailCards?: number;
            requestJailCards?: number;
          };
          room.gameState = proposeTrade(gs, {
            fromPlayerId: profile.userId,
            toPlayerId: String(payload.toPlayerId || ''),
            offerTileIds: Array.isArray(payload.offerTileIds)
              ? payload.offerTileIds.map(Number)
              : [],
            requestTileIds: Array.isArray(payload.requestTileIds)
              ? payload.requestTileIds.map(Number)
              : [],
            offerMoney: Number(payload.offerMoney || 0),
            requestMoney: Number(payload.requestMoney || 0),
            offerJailCards: Number(payload.offerJailCards || 0),
            requestJailCards: Number(payload.requestJailCards || 0),
          });
          room.updatedAt = Date.now();
          persistRooms();
          broadcastRoom(room.code, { type: 'room:state', room });
          notifyOfflineTurnOwner(room, 'trade');
          scheduleBotStepForRoom(room.code);
          return;
        }

        if (action === 'trade_accept' || action === 'trade_decline') {
          room.gameState =
            action === 'trade_accept'
              ? acceptTrade(gs, profile.userId)
              : declineTrade(gs, profile.userId);
          room.updatedAt = Date.now();
          finalizeMultiplayerMatchIfEnded(room);
          scheduleTurnTimerForRoom(room.code);
          persistRooms();
          broadcastRoom(room.code, { type: 'room:state', room });
          scheduleBotStepForRoom(room.code);
          return;
        }

        // Debt recovery actions (sell house, mortgage, surrender) allowed for the debtor
        if (
          gs.phase === 'awaiting_debt' &&
          gs.debtorId === profile.userId &&
          (action === 'sell_house' || action === 'mortgage' || action === 'bankrupt' || action === 'cancel_purchase')
        ) {
          let next = gs;
          if (action === 'cancel_purchase') next = cancelCreditPurchase(gs, profile.userId);
          else if (action === 'sell_house') next = sellHouse(gs, Number(msg.tileId), profile.userId);
          else if (action === 'mortgage') next = toggleMortgage(gs, Number(msg.tileId), profile.userId);
          else if (action === 'bankrupt') next = declareBankruptcy(gs, profile.userId);
          room.gameState = next;
          room.updatedAt = Date.now();
          finalizeMultiplayerMatchIfEnded(room);
          scheduleTurnTimerForRoom(room.code);
          persistRooms();
          broadcastRoom(room.code, { type: 'room:state', room });
          notifyOfflineTurnOwner(room);
          scheduleBotStepForRoom(room.code);
          return;
        }

        // Auction bids & passes are validated against the current auction bidder
        if (action === 'auction_bid' || action === 'auction_pass') {
          if (gs.phase !== 'awaiting_auction' || !gs.auction) return;
          const expectedBidderId =
            gs.auction.activeBidderIds[gs.auction.turnBidderIndex];
          if (expectedBidderId !== profile.userId) {
            ws.send(JSON.stringify({ type: 'room:error', error: 'Сейчас ставка другого игрока' }));
            return;
          }
          const bidAmount = Number(msg.amount);
          if (action === 'auction_bid' && (!Number.isFinite(bidAmount) || bidAmount <= 0)) {
            ws.send(JSON.stringify({ type: 'room:error', error: 'Некорректная ставка' }));
            return;
          }
          room.gameState =
            action === 'auction_bid'
              ? placeAuctionBid(gs, profile.userId, bidAmount)
              : passAuction(gs, profile.userId);
          room.updatedAt = Date.now();
          finalizeMultiplayerMatchIfEnded(room);
          scheduleTurnTimerForRoom(room.code);
          persistRooms();
          broadcastRoom(room.code, { type: 'room:state', room });
          notifyOfflineTurnOwner(room);
          scheduleBotStepForRoom(room.code);
          return;
        }

        // Managing one's own streets is allowed between turns too (board-game rule)
        if (
          (!active || active.id !== profile.userId) &&
          (action === 'build' || action === 'build_round' || action === 'sell_house' || action === 'mortgage') &&
          canManageAssetsNow(gs, profile.userId)
        ) {
          let next = gs;
          if (action === 'build') next = buildHouse(gs, Number(msg.tileId), profile.userId);
          else if (action === 'build_round') next = buildHouseRound(gs, Number(msg.tileId), profile.userId);
          else if (action === 'sell_house') next = sellHouse(gs, Number(msg.tileId), profile.userId);
          else next = toggleMortgage(gs, Number(msg.tileId), profile.userId);
          room.gameState = next;
          room.updatedAt = Date.now();
          persistRooms();
          broadcastRoom(room.code, { type: 'room:state', room });
          return;
        }

        if (!active || active.id !== profile.userId) {
          ws.send(JSON.stringify({ type: 'room:error', error: 'Сейчас ход другого игрока' }));
          return;
        }

        let next = gs;
        if (action === 'roll') next = rollDiceAndMove(gs);
        else if (action === 'buy') next = buyCurrentProperty(gs);
        else if (action === 'decline') next = declineCurrentProperty(gs);
        else if (action === 'jail_bail') next = payJailBail(gs);
        else if (action === 'jail_card') next = useJailFreeCard(gs);
        else if (action === 'build') next = buildHouse(gs, Number(msg.tileId), profile.userId);
        else if (action === 'build_round') next = buildHouseRound(gs, Number(msg.tileId), profile.userId);
        else if (action === 'sell_house') next = sellHouse(gs, Number(msg.tileId), profile.userId);
        else if (action === 'mortgage') next = toggleMortgage(gs, Number(msg.tileId), profile.userId);
        else if (action === 'bankrupt') next = declareBankruptcy(gs, profile.userId);
        else if (action === 'end_turn') next = endTurn(gs);

        room.gameState = next;
        room.updatedAt = Date.now();
        finalizeMultiplayerMatchIfEnded(room);
        scheduleTurnTimerForRoom(room.code);
        persistRooms();
        broadcastRoom(room.code, { type: 'room:state', room });
        notifyOfflineTurnOwner(room);
        scheduleBotStepForRoom(room.code);
        return;
      }

      if (msg.type === 'chat:send') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room) return;
        if (now - lastChatAt < 700) return;
        lastChatAt = now;
        const text =
          typeof msg.text === 'string'
            ? msg.text.replace(/[<>]/g, '').trim().slice(0, 160)
            : undefined;
        const emojiId =
          typeof msg.emojiId === 'string' && profile.ownedItems.includes(msg.emojiId)
            ? msg.emojiId
            : undefined;
        if (!text && !emojiId) return;

        const chatMsg: ChatMessage = {
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          roomId: room.code,
          senderId: profile.userId,
          senderName: profile.displayName,
          frameId: profile.equipped.frame,
          text,
          emojiId,
          timestamp: Date.now(),
        };
        room.chat = [...room.chat, chatMsg].slice(-50);
        room.updatedAt = Date.now();
        persistRooms();
        broadcastRoom(room.code, { type: 'chat:message', message: chatMsg });
      }
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      socketMeta.delete(ws);
      if (meta?.roomCode) {
        const oldCode = meta.roomCode;
        roomSockets.get(oldCode)?.delete(ws);
        const oldRoom = rooms.get(oldCode);
        if (oldRoom) {
          // Keep member & match state intact so player can rejoin seamlessly; only update presence list
          broadcastRoom(oldCode, { type: 'room:state', room: oldRoom });
        }
      }
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    // Telegram's in-app browser keeps pages it has seen: the page itself must never be
    // cached, so a new deploy shows at once. Built files have a hash in their name and
    // can be cached for good.
    const noStore = (res: express.Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    };
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) noStore(res);
          else if (/[\\/]assets[\\/][^\\/]+-[A-Za-z0-9_-]{8}\.(js|css)$/.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      noStore(res);
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Neon Monopoly server running at http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    telegramBot.stop();
    persistRooms();
    flushStore();
    server.close(() => process.exit(0));
    // Open WebSockets keep server.close() waiting; don't hang the deploy
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer();
