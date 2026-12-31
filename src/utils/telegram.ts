interface TelegramWebApp {
  ready?: () => void;
  expand?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  initData?: string;
  initDataUnsafe?: {
    user?: {
      id: number;
      first_name?: string;
      last_name?: string;
      username?: string;
      photo_url?: string;
    };
    start_param?: string;
  };
  isVersionAtLeast?: (version: string) => boolean;
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy') => void;
    notificationOccurred?: (type: 'success' | 'warning' | 'error') => void;
  };
  openTelegramLink?: (url: string) => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

const ROOM_CODE_STRICT_RE = /^[A-Z0-9]{4,8}$/;

/**
 * Normalizes any Telegram start_param or URL query value into a clean room code.
 * Accepts: "room_ABC123", "ROOM_abc123", "ABC123". Returns null for invalid strings.
 */
export function parseRoomInviteCode(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withoutPrefix = /^room_/i.test(trimmed) ? trimmed.slice(5) : trimmed;
  const normalized = withoutPrefix.trim().toUpperCase();
  return ROOM_CODE_STRICT_RE.test(normalized) ? normalized : null;
}

/**
 * Extracts an invited room code from Telegram start_param, URL search params, or URL hash.
 */
export function extractInviteRoomCode(options?: {
  startParam?: string | null;
  search?: string;
  hash?: string;
}): string | null {
  const tg = getTelegramWebApp();
  const startParam =
    options?.startParam !== undefined
      ? options.startParam
      : tg?.initDataUnsafe?.start_param ?? null;

  const fromStartParam = parseRoomInviteCode(startParam);
  if (fromStartParam) return fromStartParam;

  const search =
    options?.search !== undefined
      ? options.search
      : typeof window !== 'undefined'
      ? window.location.search
      : '';
  if (search) {
    const params = new URLSearchParams(search);
    const candidates = [
      params.get('startapp'),
      params.get('tgWebAppStartParam'),
      params.get('room'),
    ];
    for (const c of candidates) {
      const code = parseRoomInviteCode(c);
      if (code) return code;
    }
  }

  const hash =
    options?.hash !== undefined
      ? options.hash
      : typeof window !== 'undefined'
      ? window.location.hash
      : '';
  if (hash && hash.length > 1) {
    const hashParams = new URLSearchParams(hash.replace(/^#/, ''));
    const hashCandidates = [
      hashParams.get('tgWebAppStartParam'),
      hashParams.get('startapp'),
      hashParams.get('room'),
    ];
    for (const c of hashCandidates) {
      const code = parseRoomInviteCode(c);
      if (code) return code;
    }
  }

  return null;
}

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

export function initTelegramMiniApp() {
  const tg = getTelegramWebApp();
  if (!tg || !tg.initData) return;
  try {
    tg.ready?.();
    tg.expand?.();
  } catch {
    // Safe fallback outside Telegram
  }
}

/** Paints what surrounds the game (Telegram's header, the browser bar) in the colour of the style. */
export function paintAppChrome(hex: string) {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hex);
  const tg = getTelegramWebApp();
  if (!tg?.initData) return;
  try {
    tg.setHeaderColor?.(hex);
    tg.setBackgroundColor?.(hex);
  } catch {
    // Old Telegram clients take only named colours
  }
}

export function getTelegramAuthSeed() {
  const tg = getTelegramWebApp();
  const user = tg?.initDataUnsafe?.user;
  return {
    initData: tg?.initData || '',
    displayName: user
      ? [user.first_name, user.last_name].filter(Boolean).join(' ')
      : undefined,
    username: user?.username,
    avatarUrl: user?.photo_url,
    isTelegramEnv: Boolean(tg?.initData || user),
    startRoomCode: extractInviteRoomCode(),
  };
}

export function hapticImpact(style: 'light' | 'medium' | 'heavy' = 'light') {
  try {
    const tg = getTelegramWebApp();
    if (!tg?.initData) return;
    if (tg.isVersionAtLeast && !tg.isVersionAtLeast('6.1')) return;
    tg.HapticFeedback?.impactOccurred?.(style);
  } catch {
    // Ignore outside Telegram
  }
}

export const DEFAULT_TELEGRAM_BOT_USERNAME =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string | undefined> }).env
      ?.VITE_TELEGRAM_BOT_USERNAME) ||
  'Testmonopolyfortwojokerbot';

/**
 * Builds the direct room invite URL.
 * Always produces a true Telegram Mini App deep link (https://t.me/<bot>?startapp=room_<CODE>)
 * using the configured bot username (or default bot username) so tapping the link in Telegram
 * immediately opens the Mini App directly inside that room instead of opening a web browser.
 */
export function buildDirectInviteUrl(
  roomCode: string,
  botUsername?: string | null,
  fallbackOrigin?: string
): string {
  const cleanCode = parseRoomInviteCode(roomCode) || roomCode.trim().toUpperCase();
  const resolvedBot =
    botUsername === ''
      ? ''
      : (botUsername ?? DEFAULT_TELEGRAM_BOT_USERNAME).trim().replace(/^@/, '');
  if (resolvedBot && /^[A-Za-z0-9_]{3,64}$/.test(resolvedBot)) {
    return `https://t.me/${resolvedBot}?startapp=room_${encodeURIComponent(cleanCode)}`;
  }
  const origin =
    fallbackOrigin ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://t.me');
  return `${origin.replace(/\/+$/, '')}/?startapp=room_${encodeURIComponent(cleanCode)}`;
}

export function buildTelegramShareUrl(
  roomCode: string,
  botUsername?: string | null,
  fallbackOrigin?: string
): string {
  const cleanCode = parseRoomInviteCode(roomCode) || roomCode.trim().toUpperCase();
  const joinUrl = buildDirectInviteUrl(cleanCode, botUsername, fallbackOrigin);
  const text = `Го играть в «Квартал»! Заходи сразу в комнату #${cleanCode} — очки идут в рейтинг друзей!`;
  return `https://t.me/share/url?url=${encodeURIComponent(joinUrl)}&text=${encodeURIComponent(text)}`;
}

/**
 * Opens Telegram's native chat-picker share sheet when running inside Telegram Mini App,
 * or falls back to navigating safely outside Telegram.
 */
export function openTelegramRoomShare(
  roomCode: string,
  botUsername?: string | null
): string {
  const shareUrl = buildTelegramShareUrl(roomCode, botUsername);
  const tg = getTelegramWebApp();
  if (tg?.openTelegramLink) {
    try {
      tg.openTelegramLink(shareUrl);
      return shareUrl;
    } catch {
      // Fallback below
    }
  }
  if (typeof window !== 'undefined') {
    window.location.assign(shareUrl);
  }
  return shareUrl;
}
