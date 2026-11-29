import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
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
  buildHouse,
  buyCurrentProperty,
  chooseBotAction,
  computeMatchRewards,
  createInitialGameState,
  declareEarlyFinishByNetWorth,
  declineCurrentProperty,
  endTurn,
  payJailBail,
  rollDiceAndMove,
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
  ChatMessage,
  GameMode,
  LeaderboardEntry,
  MonopolyEditionId,
  MultiplayerRoom,
  PlayerProfile,
  SharedBotGameId,
} from './src/game/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD =
  process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

interface PersistedStore {
  profiles: Record<string, PlayerProfile>;
  seedLeaderboard: LeaderboardEntry[];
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
      const profiles = parsed.profiles ?? {};
      for (const p of Object.values(profiles)) {
        if (!p.ownedItems.includes('theme_dynasty')) {
          p.ownedItems.unshift('theme_dynasty');
        }
        if (!p.equipped.theme) {
          p.equipped.theme = 'theme_dynasty';
        }
      }
      return {
        profiles,
        seedLeaderboard: parsed.seedLeaderboard ?? DEFAULT_SEED_LEADERBOARD,
      };
    }
  } catch (err) {
    console.warn('Could not load persisted store, initializing fresh store:', err);
  }
  return {
    profiles: {},
    seedLeaderboard: DEFAULT_SEED_LEADERBOARD,
  };
}

let store: PersistedStore = loadStore();

function saveStore() {
  try {
    if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.warn('Store save warning:', err);
  }
}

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
    ) as { uid?: string };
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
    const userJson = params.get('user');
    if (!userJson) return null;
    const user = JSON.parse(userJson) as {
      id: number | string;
      first_name?: string;
      username?: string;
      photo_url?: string;
    };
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
  if (existing) return existing;
  const created = createDefaultProfile(userId, displayName, username, telegramId);
  if (!IS_PROD) {
    created.coins = 100000;
  }
  store.profiles[userId] = created;
  saveStore();
  return created;
}

function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

// Live Multiplayer Rooms
const rooms = new Map<string, MultiplayerRoom>();
const roomSockets = new Map<string, Set<WebSocket>>();
const socketMeta = new Map<WebSocket, { userId: string; roomCode: string | null }>();
const roomBotTimers = new Map<string, NodeJS.Timeout>();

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
  const msg = JSON.stringify(payload);
  for (const ws of clients) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

function finalizeMultiplayerMatchIfEnded(room: MultiplayerRoom) {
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

function scheduleBotStepForRoom(code: string) {
  const existingTimer = roomBotTimers.get(code);
  if (existingTimer) {
    clearTimeout(existingTimer);
    roomBotTimers.delete(code);
  }

  const room = rooms.get(code);
  if (!room || !room.gameState || room.gameState.phase === 'game_over') return;
  const current = room.gameState.players[room.gameState.currentPlayerIndex];
  if (!current || !current.isBot) return;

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
    else if (action.type === 'build') next = buildHouse(next, action.tileId);
    else if (action.type === 'end_turn') next = endTurn(next);

    liveRoom.gameState = next;
    finalizeMultiplayerMatchIfEnded(liveRoom);
    broadcastRoom(code, { type: 'room:state', room: liveRoom });
    scheduleBotStepForRoom(code);
  }, 850);

  roomBotTimers.set(code, timer);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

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
    const { initData, guestId, displayName, username, avatarUrl } = req.body ?? {};

    let resolvedUserId: string;
    let resolvedName: string;
    let resolvedUsername: string;
    let telegramId: string | undefined;
    let resolvedAvatarUrl: string | undefined;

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
      const safeGuest =
        typeof guestId === 'string' && /^[a-zA-Z0-9_-]{4,40}$/.test(guestId)
          ? guestId
          : `guest_${crypto.randomBytes(6).toString('hex')}`;
      resolvedUserId = safeGuest;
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
    res.json({ token, profile });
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

  // 4. Match completion (Solo vs Bots -> coins & achievements only, strictly 0 ranked points)
  app.post('/api/match/complete', requireAuth, (req, res) => {
    const userId = (req as express.Request & { userId: string }).userId;
    const { won, propertiesBought, doublesRolled, housesBuilt } = req.body ?? {};
    const safeProps = Math.max(0, Math.min(40, Number(propertiesBought) || 0));
    const safeDoubles = Math.max(0, Math.min(40, Number(doublesRolled) || 0));
    const safeHouses = Math.max(0, Math.min(40, Number(housesBuilt) || 0));
    const isWin = Boolean(won);

    const coinsEarned = (isWin ? 220 : 75) + safeProps * 15 + safeDoubles * 20;
    const seasonalPoints = (isWin ? 55 : 20) + safeProps * 5;

    const applied = applySharedBotMatchReward(
      store.profiles[userId],
      'monopoly',
      isWin,
      'bots',
      {
        coinsOverride: coinsEarned,
        seasonalPointsOverride: seasonalPoints,
        rankedPointsOverride: 0,
        propertiesBought: safeProps,
        doublesRolled: safeDoubles,
        housesBuilt: safeHouses,
      }
    );
    store.profiles[userId] = applied.profile;
    saveStore();
    res.json({
      profile: applied.profile,
      coinsAdded: applied.coinsAdded,
      rankedAdded: 0,
    });
  });

  // 5. Shared Bot Hub Sync (Mafia / Crocodile / Durak coins integration)
  app.post('/api/bot/sync', requireAuth, (req, res) => {
    const userId = (req as express.Request & { userId: string }).userId;
    const { game, won, withFriends } = req.body ?? {};
    const validGames: SharedBotGameId[] = ['mafia', 'crocodile', 'durak'];
    if (!validGames.includes(game)) {
      res.status(400).json({ error: 'Поддерживаются только игры: mafia, crocodile, durak' });
      return;
    }
    const mode: GameMode = withFriends ? 'friends' : 'bots';
    const applied = applySharedBotMatchReward(
      store.profiles[userId],
      game,
      Boolean(won),
      mode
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
    if (!telegramId || !validGames.includes(game)) {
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
    createQuickRoomCode: () => generateRoomCode(),
  });

  app.get('/api/bot/status', (_req, res) => {
    res.json({ status: telegramBot.getStatus() });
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
      createQuickRoomCode: () => generateRoomCode(),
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

  // 7. Public room summary list
  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .filter((r) => r.status === 'lobby')
      .map((r) => ({
        code: r.code,
        name: r.name,
        playersCount: r.members.length,
        hostId: r.hostId,
      }));
    res.json({ rooms: list });
  });

  // HTTP server + WebSocket attachment on port 3000
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const token = url.searchParams.get('token') || undefined;
    const userId = verifySessionToken(token);
    if (!userId || !store.profiles[userId]) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    socketMeta.set(ws, { userId, roomCode: null });

    ws.on('message', (raw) => {
      let msg: { type?: string; [key: string]: unknown };
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      const meta = socketMeta.get(ws);
      if (!meta) return;
      const profile = store.profiles[meta.userId];
      if (!profile) return;

      const leaveCurrentRoom = () => {
        if (!meta.roomCode) return;
        const oldCode = meta.roomCode;
        roomSockets.get(oldCode)?.delete(ws);
        meta.roomCode = null;
        const oldRoom = rooms.get(oldCode);
        if (oldRoom && oldRoom.status === 'lobby') {
          oldRoom.members = oldRoom.members.filter((m) => m.userId !== meta.userId);
          if (oldRoom.members.filter((m) => !m.isBot).length === 0) {
            rooms.delete(oldCode);
            roomSockets.delete(oldCode);
          } else {
            if (oldRoom.hostId === meta.userId) {
              const nextHost = oldRoom.members.find((m) => !m.isBot);
              if (nextHost) oldRoom.hostId = nextHost.userId;
            }
            broadcastRoom(oldCode, { type: 'room:state', room: oldRoom });
          }
        }
      };

      if (msg.type === 'room:create') {
        leaveCurrentRoom();
        const code = generateRoomCode();
        const roomName = sanitizeDisplayName(
          msg.name,
          `Комната ${profile.displayName}`
        );
        const edition = getEdition(
          typeof msg.editionId === 'string' ? msg.editionId : 'world'
        );
        const room: MultiplayerRoom = {
          code,
          hostId: profile.userId,
          name: roomName,
          editionId: edition.id,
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
              id: `sys_${Date.now()}`,
              roomId: code,
              senderId: 'system',
              senderName: 'Бот Монополии',
              frameId: 'frame_cyber',
              text: `Комната ${code} (${edition.name}) создана! Пригласите друзей в Telegram — игры с друзьями приносят очки в глобальный рейтинг.`,
              timestamp: Date.now(),
            },
          ],
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        roomSockets.set(code, new Set([ws]));
        meta.roomCode = code;
        ws.send(JSON.stringify({ type: 'room:state', room }));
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
        broadcastRoom(room.code, { type: 'room:state', room });
        return;
      }

      if (msg.type === 'room:join') {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          ws.send(JSON.stringify({ type: 'room:error', error: 'Комната с таким кодом не найдена' }));
          return;
        }
        leaveCurrentRoom();
        const alreadyMember = room.members.some((m) => m.userId === profile.userId);
        if (!alreadyMember) {
          if (room.status !== 'lobby') {
            ws.send(JSON.stringify({ type: 'room:error', error: 'Партия в этой комнате уже началась' }));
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
        if (!roomSockets.has(code)) roomSockets.set(code, new Set());
        roomSockets.get(code)!.add(ws);
        meta.roomCode = code;
        broadcastRoom(code, { type: 'room:state', room });
        return;
      }

      if (msg.type === 'room:leave') {
        leaveCurrentRoom();
        ws.send(JSON.stringify({ type: 'room:left' }));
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
        broadcastRoom(room.code, { type: 'room:state', room });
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
          room.editionId
        );
        broadcastRoom(room.code, { type: 'room:state', room });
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

        if (action === 'finish_early' && room.hostId === profile.userId) {
          room.gameState = declareEarlyFinishByNetWorth(gs);
          finalizeMultiplayerMatchIfEnded(room);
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
        else if (action === 'mortgage') next = toggleMortgage(gs, Number(msg.tileId), profile.userId);
        else if (action === 'end_turn') next = endTurn(gs);

        room.gameState = next;
        finalizeMultiplayerMatchIfEnded(room);
        broadcastRoom(room.code, { type: 'room:state', room });
        scheduleBotStepForRoom(room.code);
        return;
      }

      if (msg.type === 'chat:send') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room) return;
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
        broadcastRoom(room.code, { type: 'chat:message', message: chatMsg });
      }
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      if (meta?.roomCode) {
        roomSockets.get(meta.roomCode)?.delete(ws);
      }
      socketMeta.delete(ws);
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
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Neon Monopoly server running at http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    telegramBot.stop();
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer();
