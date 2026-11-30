import type { LeaderboardEntry, PlayerProfile } from '../game/types.ts';
import { getShopItemById } from '../game/catalog.ts';
import { getUiTheme } from '../game/themes.ts';

export interface BotReplyButton {
  label: string;
  action: 'open_mini_app' | 'open_friends' | 'open_shop' | 'command';
  url?: string;
  command?: string;
}

export interface BotCommandReply {
  text: string;
  buttons: BotReplyButton[];
}

export interface BotCommandContext {
  profile: PlayerProfile;
  leaderboard: LeaderboardEntry[];
  miniAppUrl: string;
  createQuickRoomCode?: (profile: PlayerProfile) => string;
}

export interface BotRuntimeStatus {
  mode: 'live' | 'local';
  botUsername: string | null;
  miniAppUrl: string;
  hasWebhookSecret: boolean;
}

const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;

export function sanitizeRoomCode(raw?: string): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase();
  return ROOM_CODE_RE.test(cleaned) ? cleaned : null;
}

export function resolveMiniAppUrl(rawUrl?: string, roomCode?: string): string {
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
  const safeRoom = sanitizeRoomCode(roomCode);
  if (safeRoom) {
    const u = new URL(base);
    u.searchParams.set('startapp', `room_${safeRoom}`);
    return u.toString();
  }
  return base;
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

export function handleBotCommand(
  rawText: string,
  ctx: BotCommandContext
): BotCommandReply {
  const input = rawText.trim().slice(0, 120);
  const [rawCmd = '/start', ...args] = input.split(/\s+/);
  const cmd = rawCmd.toLowerCase().split('@')[0];

  if (cmd === '/start' || cmd === '/play' || cmd === '/monopoly') {
    const startArg = args[0] || '';
    const roomMatch = /^room_([A-Za-z0-9]{4,8})$/i.exec(startArg);
    const roomCode = roomMatch ? sanitizeRoomCode(roomMatch[1]) : null;
    const launchUrl = resolveMiniAppUrl(ctx.miniAppUrl, roomCode ?? undefined);

    if (roomCode) {
      return {
        text: [
          `Вас пригласили в комнату Монополии #${roomCode}!`,
          'Нажмите кнопку ниже, чтобы сразу зайти в 3D-партию с друзьями и заработать рейтинговые очки.',
        ].join('\n'),
        buttons: [
          {
            label: `Войти в комнату #${roomCode}`,
            action: 'open_mini_app',
            url: launchUrl,
          },
          { label: 'Мой профиль', action: 'command', command: '/profile' },
        ],
      };
    }

    return {
      text: [
        `Добро пожаловать в 3D Монополию, ${ctx.profile.displayName}!`,
        'Официальная доска на 40 клеток, 4 издания, 6 тем оформления, 3D-фигурки и общий кошелёк с Мафией, Крокодилом и Дураком.',
        `Ваш баланс: ${ctx.profile.coins.toLocaleString('ru-RU')} коинов.`,
      ].join('\n'),
      buttons: [
        {
          label: 'Открыть Монополию (3D Mini App)',
          action: 'open_mini_app',
          url: launchUrl,
        },
        { label: 'Комната с друзьями', action: 'open_friends' },
        { label: 'Магазин и Стили', action: 'open_shop' },
      ],
    };
  }

  if (cmd === '/profile') {
    const theme = getUiTheme(ctx.profile.equipped.theme);
    const board = getShopItemById(ctx.profile.equipped.board);
    const token = getShopItemById(ctx.profile.equipped.token);
    const sb = ctx.profile.sharedBotStats;
    const totalGames =
      sb.monopoly.games + sb.mafia.games + sb.crocodile.games + sb.durak.games;

    return {
      text: [
        `Профиль: ${ctx.profile.displayName}`,
        `Общий баланс: ${ctx.profile.coins.toLocaleString('ru-RU')} коинов`,
        `Рейтинг друзей: ${ctx.profile.rankedPoints} очк. (${ctx.profile.friendsWins} побед)`,
        `Стиль: ${theme.name}`,
        `Доска: ${board?.name ?? 'Базовая'} · Фигурка: ${token?.name ?? 'Кристалл'}`,
        `Игр в экосистеме бота: ${totalGames} (Мафия: ${sb.mafia.wins} поб., Крокодил: ${sb.crocodile.wins} поб., Дурак: ${sb.durak.wins} поб.)`,
      ].join('\n'),
      buttons: [
        { label: 'Открыть Магазин', action: 'open_shop' },
        { label: 'Таблица лидеров', action: 'command', command: '/top' },
      ],
    };
  }

  if (cmd === '/top' || cmd === '/leaders') {
    const top5 = ctx.leaderboard.slice(0, 5);
    const lines = top5.map(
      (entry, i) =>
        `${i + 1}. ${entry.displayName} — ${entry.rankedPoints} очк. (${entry.friendsWins} поб.)`
    );
    return {
      text: [
        'Глобальная таблица лидеров (партии с друзьями):',
        ...lines,
        'Очки начисляются только в матчах с друзьями.',
      ].join('\n'),
      buttons: [
        { label: 'Создать комнату с друзьями', action: 'command', command: '/room' },
        {
          label: 'Открыть Mini App',
          action: 'open_mini_app',
          url: resolveMiniAppUrl(ctx.miniAppUrl),
        },
      ],
    };
  }

  if (cmd === '/room') {
    const code = sanitizeRoomCode(ctx.createQuickRoomCode?.(ctx.profile)) || 'DEMO40';
    const inviteUrl = resolveMiniAppUrl(ctx.miniAppUrl, code);
    return {
      text: [
        `Комната Монополии #${code} создана!`,
        'Перешлите это сообщение друзьям или нажмите кнопку ниже — ссылка сразу откроет комнату в Mini App.',
      ].join('\n'),
      buttons: [
        {
          label: `Открыть лобби #${code}`,
          action: 'open_friends',
          url: inviteUrl,
        },
        {
          label: 'Запустить Mini App',
          action: 'open_mini_app',
          url: inviteUrl,
        },
      ],
    };
  }

  if (cmd === '/games') {
    const sb = ctx.profile.sharedBotStats;
    return {
      text: [
        'Игры вашего Telegram-бота (единый кошелёк коинов):',
        `• Монополия 3D: ${sb.monopoly.games} игр / ${sb.monopoly.wins} побед`,
        `• Мафия: ${sb.mafia.games} игр / ${sb.mafia.wins} побед`,
        `• Крокодил: ${sb.crocodile.games} игр / ${sb.crocodile.wins} побед`,
        `• Дурак: ${sb.durak.games} игр / ${sb.durak.wins} побед`,
      ].join('\n'),
      buttons: [
        {
          label: 'Играть в Монополию 3D',
          action: 'open_mini_app',
          url: resolveMiniAppUrl(ctx.miniAppUrl),
        },
      ],
    };
  }

  return {
    text: [
      'Доступные команды Telegram-бота Монополии:',
      '/start — Запустить 3D Mini App',
      '/play — Открыть игровое поле',
      '/profile — Баланс коинов, стиль и доска',
      '/top — Таблица лидеров среди друзей',
      '/room — Собрать комнату с друзьями',
      '/games — Статистика Мафии, Крокодила, Дурака и Монополии',
    ].join('\n'),
    buttons: [
      {
        label: 'Открыть Монополию 3D',
        action: 'open_mini_app',
        url: resolveMiniAppUrl(ctx.miniAppUrl),
      },
    ],
  };
}

interface TelegramApiUser {
  id: number;
  first_name?: string;
  username?: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: {
    chat: { id: number; type?: string };
    from?: TelegramApiUser;
    text?: string;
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
  createQuickRoomCode: (profile: PlayerProfile) => string;
}

export function startTelegramBotRunner(options: LiveBotOptions): {
  getStatus: () => BotRuntimeStatus;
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
      stop: () => {},
    };
  }

  let stopped = false;
  let offset = 0;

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
        { command: 'start', description: 'Открыть 3D Монополию Mini App' },
        { command: 'play', description: 'Играть в Монополию' },
        { command: 'profile', description: 'Баланс коинов и стиль' },
        { command: 'top', description: 'Таблица лидеров друзей' },
        { command: 'room', description: 'Пригласить друзей в комнату' },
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
        allowed_updates: ['message'],
      });
      if (stopped) break;

      if (!updates) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }

      for (const upd of updates) {
        offset = Math.max(offset, upd.update_id + 1);
        const msg = upd.message;
        if (!msg?.text || !msg.from) continue;

        const profile = options.getProfileForTelegramUser({
          telegramId: String(msg.from.id),
          displayName: msg.from.first_name || 'Игрок Telegram',
          username: msg.from.username || `tg_${msg.from.id}`,
        });

        const reply = handleBotCommand(msg.text, {
          profile,
          leaderboard: options.getLeaderboard(),
          miniAppUrl,
          createQuickRoomCode: options.createQuickRoomCode,
        });

        const isGroupChat = msg.chat.type && msg.chat.type !== 'private';
        const inlineRows: Array<Array<Record<string, unknown>>> = [];
        for (const btn of reply.buttons) {
          if (
            (btn.action === 'open_mini_app' || btn.action === 'open_friends') &&
            btn.url &&
            isTelegramWebAppUrl(btn.url)
          ) {
            if (isGroupChat && status.botUsername) {
              // Telegram forbids web_app buttons inside group chats; use direct t.me startapp link
              let startAppParam = '';
              try {
                const parsed = new URL(btn.url);
                startAppParam = parsed.searchParams.get('startapp') || '';
              } catch {
                startAppParam = '';
              }
              const groupUrl = startAppParam
                ? `https://t.me/${status.botUsername}?startapp=${encodeURIComponent(startAppParam)}`
                : `https://t.me/${status.botUsername}?startapp`;
              inlineRows.push([{ text: btn.label, url: groupUrl }]);
            } else {
              inlineRows.push([{ text: btn.label, web_app: { url: btn.url } }]);
            }
          }
        }

        await tgCall('sendMessage', {
          chat_id: msg.chat.id,
          text: reply.text,
          reply_markup: inlineRows.length > 0 ? { inline_keyboard: inlineRows } : undefined,
        });
      }
    }
  }

  void bootAndPoll();

  return {
    getStatus: () => ({ ...status }),
    stop: () => {
      stopped = true;
    },
  };
}
