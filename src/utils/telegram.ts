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
    tg.setHeaderColor?.('#07090F');
    tg.setBackgroundColor?.('#07090F');
  } catch {
    // Safe fallback outside Telegram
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
    startRoomCode: tg?.initDataUnsafe?.start_param || null,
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

export function buildTelegramShareUrl(roomCode: string): string {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://t.me';
  const joinUrl = `${origin}/?room=${encodeURIComponent(roomCode)}`;
  const text = `Го играть в Неон Монополию! Код комнаты: ${roomCode} (очки идут в глобальный рейтинг Общего Бота)`;
  return `https://t.me/share/url?url=${encodeURIComponent(joinUrl)}&text=${encodeURIComponent(text)}`;
}
