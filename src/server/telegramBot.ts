import type {
  ActiveRoomSummary,
  LeaderboardEntry,
  PlayerProfile,
} from '../game/types.ts';
import { getShopItemById } from '../game/catalog.ts';
import { getUiTheme } from '../game/themes.ts';

export interface BotReplyButton {
  label: string;
  action: 'open_mini_app' | 'open_friends' | 'open_shop' | 'share_room' | 'command';
  url?: string;
  command?: string;
  row?: number;
}

export interface BotCommandReply {
  /** Clean plain text without HTML tags (for in-app preview & logs) */
  text: string;
  /** Visually formatted Telegram HTML message (sent with parse_mode: 'HTML') */
  htmlText: string;
  buttons: BotReplyButton[];
}

export type DailyClaimOutcome =
  | {
      ok: true;
      dayClaimed: number;
      coinsAwarded: number;
      profile: PlayerProfile;
    }
  | {
      ok: false;
      error: string;
    };

export interface BotCommandContext {
  profile: PlayerProfile;
  leaderboard: LeaderboardEntry[];
  miniAppUrl: string;
  botUsername?: string | null;
  activeRoom?: ActiveRoomSummary | null;
  createQuickRoomCode?: (profile: PlayerProfile) => string;
  claimDaily?: (profile: PlayerProfile) => DailyClaimOutcome;
}

export interface BotRuntimeStatus {
  mode: 'live' | 'local';
  botUsername: string | null;
  miniAppUrl: string;
  hasWebhookSecret: boolean;
}

const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
const DIVIDER = '━━━━━━━━━━━━━━━━━━━━';

export function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function stripHtml(input: string): string {
  return input
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function formatCoins(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function sanitizeRoomCode(raw?: string): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase();
  return ROOM_CODE_RE.test(cleaned) ? cleaned : null;
}

export function resolveMiniAppUrl(
  rawUrl?: string,
  roomCode?: string,
  extraParams?: Record<string, string>
): string {
  let base = 'http://localhost:3000';
  if (rawUrl && rawUrl.trim()) {
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        base = parsed.toString().replace(/\/+$/, '');
      }
    } catch {
      // Keep default localhost fallback for local mode
    }
  }
  const u = new URL(base);
  const safeRoom = sanitizeRoomCode(roomCode);
  if (safeRoom) {
    u.searchParams.set('startapp', `room_${safeRoom}`);
  }
  if (extraParams) {
    for (const [k, v] of Object.entries(extraParams)) {
      if (v) u.searchParams.set(k, v);
    }
  }
  const out = u.toString();
  return u.search ? out : out.replace(/\/+$/, '');
}

export const DEFAULT_SERVER_BOT_USERNAME =
  process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, '') ||
  'Testmonopolyfortwojokerbot';

export function buildBotRoomInviteLink(
  roomCode: string,
  miniAppUrl: string,
  botUsername?: string | null
): string {
  const safeCode = sanitizeRoomCode(roomCode) || 'DEMO40';
  const cleanBot = (botUsername || DEFAULT_SERVER_BOT_USERNAME).trim().replace(/^@/, '');
  if (cleanBot && /^[A-Za-z0-9_]{3,64}$/.test(cleanBot)) {
    return `https://t.me/${cleanBot}?startapp=room_${encodeURIComponent(safeCode)}`;
  }
  return resolveMiniAppUrl(miniAppUrl, safeCode);
}

export function buildBotTelegramShareUrl(
  roomCode: string,
  miniAppUrl: string,
  botUsername?: string | null
): string {
  const safeCode = sanitizeRoomCode(roomCode) || 'DEMO40';
  const joinUrl = buildBotRoomInviteLink(safeCode, miniAppUrl, botUsername);
  const shareText = `🎲 Го в 3D Монополию! Заходи сразу в мою комнату #${safeCode} — играем за очки рейтинга!`;
  return `https://t.me/share/url?url=${encodeURIComponent(joinUrl)}&text=${encodeURIComponent(shareText)}`;
}

export function isPrivateAiStudioDevUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return /^ais-dev-[a-z0-9.-]+\.run\.app$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function isTelegramWebAppUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' && !isPrivateAiStudioDevUrl(url);
  } catch {
    return false;
  }
}

export function pickPublicMiniAppUrl(
  candidates: Array<string | undefined>,
  fallbackPort = 3000
): string {
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    if (isTelegramWebAppUrl(trimmed)) {
      return resolveMiniAppUrl(trimmed);
    }
  }
  return `http://localhost:${fallbackPort}`;
}

function normalizeCommandToken(rawText: string): { cmd: string; args: string[] } {
  const input = rawText.trim().slice(0, 120);
  const [rawCmd = '/start', ...args] = input.split(/\s+/);
  const cleaned = rawCmd.toLowerCase().split('@')[0];

  const aliases: Record<string, string> = {
    старт: '/start',
    начать: '/start',
    меню: '/start',
    играть: '/play',
    монополия: '/play',
    профиль: '/profile',
    баланс: '/profile',
    кошелёк: '/profile',
    кошелек: '/profile',
    топ: '/top',
    лидеры: '/top',
    рейтинг: '/top',
    комната: '/room',
    друзья: '/room',
    бонус: '/daily',
    награда: '/daily',
    игры: '/games',
    помощь: '/help',
  };

  return { cmd: aliases[cleaned] ?? cleaned, args };
}

function makeReply(htmlLines: string[], buttons: BotReplyButton[]): BotCommandReply {
  const htmlText = htmlLines.join('\n');
  return {
    text: stripHtml(htmlText),
    htmlText,
    buttons,
  };
}

export function handleBotCommand(
  rawText: string,
  ctx: BotCommandContext
): BotCommandReply {
  const { cmd, args } = normalizeCommandToken(rawText);
  const safeName = escapeHtml(ctx.profile.displayName);
  const coinsStr = formatCoins(ctx.profile.coins);
  const theme = getUiTheme(ctx.profile.equipped.theme);
  const baseAppUrl = resolveMiniAppUrl(ctx.miniAppUrl);
  const shopAppUrl = resolveMiniAppUrl(ctx.miniAppUrl, undefined, { tab: 'shop' });

  if (cmd === '/start' || cmd === '/play' || cmd === '/monopoly') {
    const startArg = args[0] || '';
    const roomMatch = /^room_([A-Za-z0-9]{4,8})$/i.exec(startArg);
    const roomCode = roomMatch ? sanitizeRoomCode(roomMatch[1]) : null;

    if (roomCode) {
      const launchUrl = resolveMiniAppUrl(ctx.miniAppUrl, roomCode);
      return makeReply(
        [
          `🎟 <b>ПРИГЛАШЕНИЕ В КОМНАТУ #${roomCode}</b>`,
          DIVIDER,
          '',
          `Привет, <b>${safeName}</b>! Вас ждут за столом <b>3D Монополии</b>.`,
          'Нажмите кнопку ниже — Mini App сразу откроет нужную комнату, а ваш прогресс сохранится автоматически.',
          '',
          `💰 <b>Ваш баланс:</b> <code>${coinsStr}</code> коинов`,
          '🏅 <i>Матч с друзьями приносит очки в глобальный рейтинг</i>',
        ],
        [
          {
            label: `🚀 Войти в комнату #${roomCode}`,
            action: 'open_mini_app',
            url: launchUrl,
            row: 0,
          },
          { label: '👤 Профиль', action: 'command', command: '/profile', row: 1 },
          { label: '🏠 Главное меню', action: 'command', command: '/start', row: 1 },
        ]
      );
    }

    const activeRoomLines = ctx.activeRoom
      ? [
          '',
          `🟢 <b>Активная партия:</b> <code>#${escapeHtml(ctx.activeRoom.code)}</code> · Ход ${ctx.activeRoom.turnNumber}${
            ctx.activeRoom.isMyTurn ? ' · <b>Ваш ход!</b>' : ''
          }`,
        ]
      : [];

    const startButtons: BotReplyButton[] = [];
    if (ctx.activeRoom) {
      startButtons.push({
        label: `🔄 Вернуться в партию #${ctx.activeRoom.code}`,
        action: 'open_mini_app',
        url: resolveMiniAppUrl(ctx.miniAppUrl, ctx.activeRoom.code),
        row: 0,
      });
    }
    startButtons.push(
      {
        label: '🎮 Играть в 3D Монополию',
        action: 'open_mini_app',
        url: baseAppUrl,
        row: ctx.activeRoom ? 1 : 0,
      },
      {
        label: '👥 Комната с друзьями',
        action: 'command',
        command: '/room',
        row: ctx.activeRoom ? 2 : 1,
      },
      {
        label: '🎁 Бонус дня',
        action: 'command',
        command: '/daily',
        row: ctx.activeRoom ? 2 : 1,
      },
      {
        label: '👤 Профиль',
        action: 'command',
        command: '/profile',
        row: ctx.activeRoom ? 3 : 2,
      },
      {
        label: '🏆 Топ друзей',
        action: 'command',
        command: '/top',
        row: ctx.activeRoom ? 3 : 2,
      },
      {
        label: '🛍 Магазин и стили',
        action: 'open_shop',
        url: shopAppUrl,
        row: ctx.activeRoom ? 4 : 3,
      }
    );

    return makeReply(
      [
        '🎲 <b>3D МОНОПОЛИЯ · TELEGRAM MINI APP</b>',
        DIVIDER,
        '',
        `Привет, <b>${safeName}</b>! Добро пожаловать за стол.`,
        '',
        `💰 <b>Баланс:</b> <code>${coinsStr}</code> коинов`,
        `🏆 <b>Рейтинг друзей:</b> <code>${ctx.profile.rankedPoints}</code> очк. (${ctx.profile.friendsWins} побед)`,
        `🎨 <b>Стиль:</b> ${escapeHtml(theme.name)}`,
        ...activeRoomLines,
        '',
        '<i>40 клеток · 4 официальных издания · 3D-доска и общий кошелёк с Мафией, Крокодилом и Дураком</i>',
      ],
      startButtons
    );
  }

  if (cmd === '/daily') {
    const outcome = ctx.claimDaily?.(ctx.profile);
    if (outcome?.ok) {
      return makeReply(
        [
          '🎁 <b>ЕЖЕДНЕВНАЯ НАГРАДА ПОЛУЧЕНА!</b>',
          DIVIDER,
          '',
          `✨ <b>Начислено:</b> <code>+${formatCoins(outcome.coinsAwarded)}</code> коинов`,
          `🔥 <b>Серия входов:</b> День <code>${outcome.dayClaimed}/7</code>`,
          `💰 <b>Новый баланс:</b> <code>${formatCoins(outcome.profile.coins)}</code> коинов`,
          '',
          '<i>Заходите каждый день, чтобы собрать максимальный бонус недели!</i>',
        ],
        [
          { label: '🎮 Открыть игру', action: 'open_mini_app', url: baseAppUrl, row: 0 },
          { label: '👤 Профиль', action: 'command', command: '/profile', row: 1 },
          { label: '◀️ Меню', action: 'command', command: '/start', row: 1 },
        ]
      );
    }

    return makeReply(
      [
        '🎁 <b>ЕЖЕДНЕВНЫЙ БОНУС</b>',
        DIVIDER,
        '',
        `✅ ${escapeHtml(outcome?.error || 'Сегодняшняя награда уже получена! Загляните завтра.')}`,
        '',
        `🔥 <b>Текущая серия:</b> День <code>${ctx.profile.dailyStreak}/7</code>`,
        `💰 <b>Ваш баланс:</b> <code>${coinsStr}</code> коинов`,
      ],
      [
        { label: '🎮 В игру', action: 'open_mini_app', url: baseAppUrl, row: 0 },
        { label: '👤 Профиль', action: 'command', command: '/profile', row: 1 },
        { label: '◀️ Меню', action: 'command', command: '/start', row: 1 },
      ]
    );
  }

  if (cmd === '/profile') {
    const board = getShopItemById(ctx.profile.equipped.board);
    const token = getShopItemById(ctx.profile.equipped.token);
    const dice = getShopItemById(ctx.profile.equipped.dice);
    const sb = ctx.profile.sharedBotStats;
    const totalGames =
      sb.monopoly.games + sb.mafia.games + sb.crocodile.games + sb.durak.games;

    return makeReply(
      [
        '👤 <b>ПРОФИЛЬ ИГРОКА</b>',
        DIVIDER,
        '',
        `🏷 <b>Игрок:</b> ${safeName}`,
        `💰 <b>Общий баланс:</b> <code>${coinsStr}</code> коинов`,
        `🏆 <b>Рейтинг друзей:</b> <code>${ctx.profile.rankedPoints}</code> очк. (${ctx.profile.friendsWins} поб.)`,
        `🔥 <b>Серия бонусов:</b> <code>${ctx.profile.dailyStreak}/7</code>`,
        '',
        '<b>Экипировка в 3D Монополии:</b>',
        `• 🎨 Стиль: ${escapeHtml(theme.name)}`,
        `• 🗺 Доска: ${escapeHtml(board?.name ?? 'Базовая')}`,
        `• ♟ Фигурка: ${escapeHtml(token?.name ?? 'Кристалл')}`,
        `• 🎲 Кубики: ${escapeHtml(dice?.name ?? 'Плазма Циан')}`,
        '',
        `🕹 <b>Всего игр в боте:</b> <code>${totalGames}</code> (Монополия: ${sb.monopoly.wins} · Мафия: ${sb.mafia.wins} · Крокодил: ${sb.crocodile.wins} · Дурак: ${sb.durak.wins} побед)`,
      ],
      [
        { label: '🛍 Магазин и стили', action: 'open_shop', url: shopAppUrl, row: 0 },
        { label: '🎁 Бонус дня', action: 'command', command: '/daily', row: 1 },
        { label: '🏆 Топ друзей', action: 'command', command: '/top', row: 1 },
        { label: '◀️ Главное меню', action: 'command', command: '/start', row: 2 },
      ]
    );
  }

  if (cmd === '/top' || cmd === '/leaders') {
    const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
    const top5 = ctx.leaderboard.slice(0, 5);
    const lines = top5.map(
      (entry, i) =>
        `${medals[i] ?? `${i + 1}.`} <b>${escapeHtml(entry.displayName)}</b> — <code>${formatCoins(entry.rankedPoints)}</code> очк. (${entry.friendsWins} поб.)`
    );

    return makeReply(
      [
        '🏆 <b>ТАБЛИЦА ЛИДЕРОВ · ДРУЗЬЯ</b>',
        DIVIDER,
        '',
        ...lines,
        '',
        `📍 <b>Ваш результат:</b> <code>${formatCoins(ctx.profile.rankedPoints)}</code> очк. (${ctx.profile.friendsWins} поб.)`,
        '<i>Рейтинговые очки начисляются только в партиях с реальными друзьями</i>',
      ],
      [
        { label: '👥 Создать комнату', action: 'command', command: '/room', row: 0 },
        { label: '🎮 Открыть игру', action: 'open_mini_app', url: baseAppUrl, row: 1 },
        { label: '◀️ Меню', action: 'command', command: '/start', row: 1 },
      ]
    );
  }

  if (cmd === '/room') {
    const code = sanitizeRoomCode(ctx.createQuickRoomCode?.(ctx.profile)) || 'DEMO40';
    const inviteAppUrl = resolveMiniAppUrl(ctx.miniAppUrl, code);
    const directLink = buildBotRoomInviteLink(code, ctx.miniAppUrl, ctx.botUsername);
    const shareUrl = buildBotTelegramShareUrl(code, ctx.miniAppUrl, ctx.botUsername);

    return makeReply(
      [
        `👥 <b>КОМНАТА МОНОПОЛИИ #${code}</b>`,
        DIVIDER,
        '',
        `🔑 <b>Код стола:</b> <code>${code}</code> <i>(нажмите, чтобы скопировать)</i>`,
        `🔗 <b>Прямой вход:</b> <code>${escapeHtml(directLink.replace(/^https?:\/\//, ''))}</code>`,
        '',
        'Отправьте приглашение друзьям кнопкой ниже — ссылка сразу откроет вашу комнату, а прогресс сохранится даже при выходе из Telegram.',
      ],
      [
        {
          label: `🚀 Открыть комнату #${code}`,
          action: 'open_friends',
          url: inviteAppUrl,
          row: 0,
        },
        {
          label: '📨 Пригласить друга в Telegram',
          action: 'share_room',
          url: shareUrl,
          row: 1,
        },
        { label: '◀️ Главное меню', action: 'command', command: '/start', row: 2 },
      ]
    );
  }

  if (cmd === '/games') {
    const sb = ctx.profile.sharedBotStats;
    return makeReply(
      [
        '🕹 <b>ИГРЫ ЕДИНОГО КОШЕЛЬКА БОТА</b>',
        DIVIDER,
        '',
        `💰 <b>Общий баланс:</b> <code>${coinsStr}</code> коинов`,
        '',
        `• 🎲 <b>Монополия 3D:</b> ${sb.monopoly.games} игр / ${sb.monopoly.wins} побед`,
        `• 🕵️ <b>Мафия:</b> ${sb.mafia.games} игр / ${sb.mafia.wins} побед`,
        `• 🐊 <b>Крокодил:</b> ${sb.crocodile.games} игр / ${sb.crocodile.wins} побед`,
        `• 🃏 <b>Дурак:</b> ${sb.durak.games} игр / ${sb.durak.wins} побед`,
      ],
      [
        { label: '🎮 Играть в Монополию 3D', action: 'open_mini_app', url: baseAppUrl, row: 0 },
        { label: '👤 Профиль', action: 'command', command: '/profile', row: 1 },
        { label: '◀️ Меню', action: 'command', command: '/start', row: 1 },
      ]
    );
  }

  return makeReply(
    [
      '📖 <b>КОМАНДЫ БОТА 3D МОНОПОЛИИ</b>',
      DIVIDER,
      '',
      '• /start — Главное меню и баланс',
      '• /play — Запустить 3D-доску',
      '• /room — Создать комнату с друзьями',
      '• /daily — Забрать ежедневный бонус',
      '• /profile — Кошелёк, стиль и экипировка',
      '• /top — Таблица лидеров среди друзей',
      '• /games — Статистика всех игр бота',
    ],
    [
      { label: '🎮 Открыть Монополию 3D', action: 'open_mini_app', url: baseAppUrl, row: 0 },
      { label: '👥 Комната', action: 'command', command: '/room', row: 1 },
      { label: '👤 Профиль', action: 'command', command: '/profile', row: 1 },
    ]
  );
}

/**
 * Converts BotReplyButton[] into a real Telegram Bot API inline_keyboard matrix.
 * Supports WebApp launch buttons (in private chats), t.me startapp links (in group chats),
 * native Telegram share links, and interactive callback_data command buttons.
 */
export function buildTelegramInlineKeyboard(
  buttons: BotReplyButton[],
  options: {
    isGroupChat: boolean;
    botUsername?: string | null;
  }
): Array<Array<Record<string, unknown>>> {
  const rowMap = new Map<number, Array<Record<string, unknown>>>();

  buttons.forEach((btn, idx) => {
    const rowIdx = btn.row ?? idx;
    let tgBtn: Record<string, unknown> | null = null;

    if (btn.action === 'command' && btn.command) {
      tgBtn = {
        text: btn.label,
        callback_data: btn.command.slice(0, 64),
      };
    } else if (btn.action === 'share_room' && btn.url && isTelegramWebAppUrl(btn.url)) {
      tgBtn = {
        text: btn.label,
        url: btn.url,
      };
    } else if (
      (btn.action === 'open_mini_app' ||
        btn.action === 'open_friends' ||
        btn.action === 'open_shop') &&
      btn.url &&
      isTelegramWebAppUrl(btn.url)
    ) {
      if (options.isGroupChat && options.botUsername) {
        let startAppParam = '';
        try {
          const parsed = new URL(btn.url);
          startAppParam = parsed.searchParams.get('startapp') || '';
        } catch {
          startAppParam = '';
        }
        const groupUrl = startAppParam
          ? `https://t.me/${options.botUsername}?startapp=${encodeURIComponent(startAppParam)}`
          : `https://t.me/${options.botUsername}?startapp`;
        tgBtn = { text: btn.label, url: groupUrl };
      } else {
        tgBtn = { text: btn.label, web_app: { url: btn.url } };
      }
    }

    if (tgBtn) {
      const existing = rowMap.get(rowIdx) ?? [];
      existing.push(tgBtn);
      rowMap.set(rowIdx, existing);
    }
  });

  return Array.from(rowMap.entries())
    .sort(([a], [b]) => a - b)
    .map(([, row]) => row);
}

export interface TurnPushParams {
  displayName: string;
  roomCode: string;
  roomName: string;
  turnNumber: number;
  kind: 'turn' | 'auction' | 'trade';
  timerSec?: number;
  miniAppUrl: string;
  botUsername?: string | null;
}

export function buildTurnPushNotification(params: TurnPushParams): BotCommandReply {
  const code = sanitizeRoomCode(params.roomCode) || 'ROOM';
  const safeName = escapeHtml(params.displayName);
  const safeRoom = escapeHtml(params.roomName || `Комната #${code}`);
  const roomAppUrl = resolveMiniAppUrl(params.miniAppUrl, code);

  const headline =
    params.kind === 'auction'
      ? '🔨 <b>АУКЦИОН · ВАША СТАВКА!</b>'
      : params.kind === 'trade'
      ? '🤝 <b>НОВОЕ ПРЕДЛОЖЕНИЕ ОБМЕНА!</b>'
      : '🎲 <b>ВАШ ХОД В 3D МОНОПОЛИИ!</b>';

  const body =
    params.kind === 'auction'
      ? `${safeName}, в комнате <b>${safeRoom}</b> (<code>#${code}</code>) идёт аукцион — пора сделать ставку или спасовать.`
      : params.kind === 'trade'
      ? `${safeName}, в комнате <b>${safeRoom}</b> (<code>#${code}</code>) вам поступило предложение обмена улицами.`
      : `${safeName}, очередь дошла до вас в комнате <b>${safeRoom}</b> (<code>#${code}</code> · Ход ${params.turnNumber}).`;

  const timerLine =
    params.timerSec && params.timerSec > 0
      ? `\n⏱ <i>На действие осталось ${params.timerSec} сек., затем сработает авто-ход.</i>`
      : '';

  return makeReply(
    [headline, DIVIDER, '', body + timerLine],
    [
      {
        label:
          params.kind === 'trade'
            ? `🤝 Посмотреть сделку #${code}`
            : `🚀 Сделать ход в #${code}`,
        action: 'open_friends',
        url: roomAppUrl,
        row: 0,
      },
    ]
  );
}

interface TelegramApiUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id?: number;
    chat: { id: number; type?: string };
    from?: TelegramApiUser;
    text?: string;
  };
  callback_query?: {
    id: string;
    from: TelegramApiUser;
    data?: string;
    message?: {
      message_id: number;
      chat: { id: number; type?: string };
    };
  };
}

export interface LiveBotOptions {
  botToken?: string;
  miniAppUrl: string;
  hasWebhookSecret: boolean;
  getProfileForTelegramUser: (user: {
    telegramId: string;
    displayName: string;
    username: string;
  }) => PlayerProfile;
  getLeaderboard: () => LeaderboardEntry[];
  getActiveRoomForUser?: (userId: string) => ActiveRoomSummary | null;
  createQuickRoomCode: (profile: PlayerProfile) => string;
  claimDailyForProfile?: (profile: PlayerProfile) => DailyClaimOutcome;
}

export function startTelegramBotRunner(options: LiveBotOptions): {
  getStatus: () => BotRuntimeStatus;
  sendTurnNotification: (
    telegramId: string,
    params: Omit<TurnPushParams, 'miniAppUrl' | 'botUsername'>
  ) => Promise<boolean>;
  stop: () => void;
} {
  const miniAppUrl = resolveMiniAppUrl(options.miniAppUrl);
  const status: BotRuntimeStatus = {
    mode: 'local',
    botUsername: null,
    miniAppUrl,
    hasWebhookSecret: options.hasWebhookSecret,
  };

  const token = options.botToken?.trim();
  if (!token || !isTelegramWebAppUrl(miniAppUrl)) {
    const reason = !token
      ? 'Set TELEGRAM_BOT_TOKEN in Secrets to enable live Telegram polling.'
      : 'Skipping live Telegram polling in private dev preview so Telegram WebApp never opens a Google email login URL (deploy on Render or set a public HTTPS MINI_APP_URL).';
    console.log(
      `[Telegram Bot] Running in LOCAL test mode (Mini App URL: ${miniAppUrl}). ${reason}`
    );
    return {
      getStatus: () => ({ ...status }),
      sendTurnNotification: async () => false,
      stop: () => {},
    };
  }

  let stopped = false;
  let offset = 0;
  const lastPushSent = new Map<string, number>();

  async function tgCall<T>(method: string, payload?: Record<string, unknown>): Promise<T | null> {
    const endpoint = `https://api.telegram.org/bot${encodeURIComponent(token!)}/${method}`;
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload ? JSON.stringify(payload) : '{}',
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as { ok: boolean; result?: T };
      return data.ok ? (data.result ?? null) : null;
    } catch {
      return null;
    }
  }

  function resolveUserProfile(from: TelegramApiUser): PlayerProfile {
    const fullName = [from.first_name, from.last_name].filter(Boolean).join(' ').trim();
    return options.getProfileForTelegramUser({
      telegramId: String(from.id),
      displayName: fullName || 'Игрок Telegram',
      username: from.username || `tg_${from.id}`,
    });
  }

  async function bootAndPoll() {
    const me = await tgCall<{ username?: string }>('getMe');
    if (!me) {
      console.warn(
        '[Telegram Bot] Could not authenticate with Telegram API; staying in local fallback mode.'
      );
      return;
    }
    status.mode = 'live';
    status.botUsername = me.username ?? null;
    console.log(
      `[Telegram Bot] Connected live as @${me.username ?? 'bot'} -> Mini App: ${miniAppUrl}`
    );

    await tgCall('setMyCommands', {
      commands: [
        { command: 'start', description: 'Главное меню и 3D Монополия' },
        { command: 'play', description: 'Запустить 3D-доску' },
        { command: 'room', description: 'Создать комнату с друзьями' },
        { command: 'daily', description: 'Забрать ежедневный бонус' },
        { command: 'profile', description: 'Баланс коинов и стиль' },
        { command: 'top', description: 'Таблица лидеров друзей' },
        { command: 'games', description: 'Игры общего бота' },
      ],
    });

    if (isTelegramWebAppUrl(miniAppUrl)) {
      await tgCall('setChatMenuButton', {
        menu_button: {
          type: 'web_app',
          text: 'Монополия 3D',
          web_app: { url: miniAppUrl },
        },
      });
    }

    await tgCall('deleteWebhook', { drop_pending_updates: false });

    while (!stopped) {
      const updates = await tgCall<TelegramUpdate[]>('getUpdates', {
        offset,
        timeout: 25,
        allowed_updates: ['message', 'callback_query'],
      });
      if (stopped) break;

      if (!updates) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }

      for (const upd of updates) {
        offset = Math.max(offset, upd.update_id + 1);

        // 1. Handle inline keyboard button taps cleanly via callback_query
        if (upd.callback_query) {
          const cq = upd.callback_query;
          await tgCall('answerCallbackQuery', { callback_query_id: cq.id });
          const chat = cq.message?.chat;
          if (!chat || !cq.data) continue;

          const profile = resolveUserProfile(cq.from);
          const reply = handleBotCommand(cq.data, {
            profile,
            leaderboard: options.getLeaderboard(),
            miniAppUrl,
            botUsername: status.botUsername,
            activeRoom: options.getActiveRoomForUser?.(profile.userId) ?? null,
            createQuickRoomCode: options.createQuickRoomCode,
            claimDaily: options.claimDailyForProfile,
          });

          const isGroupChat = Boolean(chat.type && chat.type !== 'private');
          const inlineKeyboard = buildTelegramInlineKeyboard(reply.buttons, {
            isGroupChat,
            botUsername: status.botUsername,
          });

          const edited = cq.message?.message_id
            ? await tgCall('editMessageText', {
                chat_id: chat.id,
                message_id: cq.message.message_id,
                text: reply.htmlText,
                parse_mode: 'HTML',
                disable_web_page_preview: true,
                reply_markup:
                  inlineKeyboard.length > 0
                    ? { inline_keyboard: inlineKeyboard }
                    : undefined,
              })
            : null;

          if (!edited) {
            await tgCall('sendMessage', {
              chat_id: chat.id,
              text: reply.htmlText,
              parse_mode: 'HTML',
              disable_web_page_preview: true,
              reply_markup:
                inlineKeyboard.length > 0
                  ? { inline_keyboard: inlineKeyboard }
                  : undefined,
            });
          }
          continue;
        }

        // 2. Handle regular chat messages & slash commands
        const msg = upd.message;
        if (!msg?.text || !msg.from) continue;

        const profile = resolveUserProfile(msg.from);
        const reply = handleBotCommand(msg.text, {
          profile,
          leaderboard: options.getLeaderboard(),
          miniAppUrl,
          botUsername: status.botUsername,
          activeRoom: options.getActiveRoomForUser?.(profile.userId) ?? null,
          createQuickRoomCode: options.createQuickRoomCode,
          claimDaily: options.claimDailyForProfile,
        });

        const isGroupChat = Boolean(msg.chat.type && msg.chat.type !== 'private');
        const inlineKeyboard = buildTelegramInlineKeyboard(reply.buttons, {
          isGroupChat,
          botUsername: status.botUsername,
        });

        await tgCall('sendMessage', {
          chat_id: msg.chat.id,
          text: reply.htmlText,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
          reply_markup:
            inlineKeyboard.length > 0
              ? { inline_keyboard: inlineKeyboard }
              : undefined,
        });
      }
    }
  }

  async function sendTurnNotification(
    telegramId: string,
    params: Omit<TurnPushParams, 'miniAppUrl' | 'botUsername'>
  ): Promise<boolean> {
    if (stopped || status.mode !== 'live' || !telegramId) return false;
    const dedupKey = `${telegramId}:${params.roomCode}:${params.kind}:${params.turnNumber}`;
    const now = Date.now();
    const prev = lastPushSent.get(dedupKey) ?? 0;
    // Avoid duplicate pushes within 20 seconds for the exact same turn/event
    if (now - prev < 20_000) return false;
    lastPushSent.set(dedupKey, now);
    if (lastPushSent.size > 400) {
      for (const [k, ts] of lastPushSent.entries()) {
        if (now - ts > 120_000) lastPushSent.delete(k);
      }
    }

    const reply = buildTurnPushNotification({
      ...params,
      miniAppUrl,
      botUsername: status.botUsername,
    });
    const inlineKeyboard = buildTelegramInlineKeyboard(reply.buttons, {
      isGroupChat: false,
      botUsername: status.botUsername,
    });

    const sent = await tgCall('sendMessage', {
      chat_id: telegramId,
      text: reply.htmlText,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      reply_markup:
        inlineKeyboard.length > 0 ? { inline_keyboard: inlineKeyboard } : undefined,
    });
    return Boolean(sent);
  }

  void bootAndPoll();

  return {
    getStatus: () => ({ ...status }),
    sendTurnNotification,
    stop: () => {
      stopped = true;
    },
  };
}
