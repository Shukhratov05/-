import type {
  ActiveRoomSummary,
  LeaderboardEntry,
  PlayerProfile,
  SharedBotGameId,
} from '../game/types';

// Keep Bearer session token strictly in memory (never in localStorage)
let sessionToken: string | null = null;

export function getSessionToken(): string | null {
  return sessionToken;
}

function getOrCreateGuestId(): string {
  const key = 'neon_monopoly_guest_uid';
  try {
    const existing = window.localStorage.getItem(key) || window.sessionStorage.getItem(key);
    if (existing) {
      window.localStorage.setItem(key, existing);
      return existing;
    }
    const next = `u_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    window.localStorage.setItem(key, next);
    return next;
  } catch {
    try {
      const existing = window.sessionStorage.getItem(key);
      if (existing) return existing;
      const next = `u_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
      window.sessionStorage.setItem(key, next);
      return next;
    } catch {
      return `u_${Math.random().toString(36).slice(2, 10)}`;
    }
  }
}

async function apiFetch<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Ошибка запроса к серверу');
  }
  return data as T;
}

export async function bootstrapSession(seed: {
  initData?: string;
  displayName?: string;
  username?: string;
  avatarUrl?: string;
}): Promise<PlayerProfile> {
  const guestId = getOrCreateGuestId();
  const data = await apiFetch<{ token: string; profile: PlayerProfile }>(
    '/api/auth/session',
    {
      method: 'POST',
      body: JSON.stringify({
        initData: seed.initData || '',
        guestId,
        displayName: seed.displayName || 'Неон Игрок',
        username: seed.username || 'neon_player',
        avatarUrl: seed.avatarUrl || '',
      }),
    }
  );
  sessionToken = data.token;
  return data.profile;
}

export async function fetchProfile(): Promise<PlayerProfile> {
  const res = await apiFetch<{ profile: PlayerProfile }>('/api/profile');
  return res.profile;
}

export async function updateDisplayName(displayName: string): Promise<PlayerProfile> {
  const res = await apiFetch<{ profile: PlayerProfile }>('/api/profile/name', {
    method: 'POST',
    body: JSON.stringify({ displayName }),
  });
  return res.profile;
}

export async function buyShopItemApi(
  itemId: string,
  currency: 'coins' | 'seasonal' = 'coins'
): Promise<PlayerProfile> {
  const res = await apiFetch<{ profile: PlayerProfile }>('/api/shop/buy', {
    method: 'POST',
    body: JSON.stringify({ itemId, currency }),
  });
  return res.profile;
}

export async function equipShopItemApi(itemId: string): Promise<PlayerProfile> {
  const res = await apiFetch<{ profile: PlayerProfile }>('/api/shop/equip', {
    method: 'POST',
    body: JSON.stringify({ itemId }),
  });
  return res.profile;
}

export async function claimDailyApi(): Promise<{
  profile: PlayerProfile;
  dayClaimed: number;
  coinsAwarded: number;
}> {
  return apiFetch('/api/daily/claim', { method: 'POST' });
}

export async function claimAchievementApi(achievementId: string): Promise<{
  profile: PlayerProfile;
  coinsAwarded: number;
}> {
  return apiFetch('/api/achievements/claim', {
    method: 'POST',
    body: JSON.stringify({ achievementId }),
  });
}

export async function claimSeasonalMilestoneApi(milestoneId: string): Promise<{
  profile: PlayerProfile;
  coinsAwarded: number;
}> {
  return apiFetch('/api/seasonal/claim', {
    method: 'POST',
    body: JSON.stringify({ milestoneId }),
  });
}

export async function completeBotMatchApi(payload: {
  won: boolean;
  propertiesBought: number;
  doublesRolled: number;
  housesBuilt: number;
}): Promise<{ profile: PlayerProfile; coinsAdded: number; rankedAdded: number }> {
  return apiFetch('/api/match/complete', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function syncSharedBotGameApi(
  game: Exclude<SharedBotGameId, 'monopoly'>,
  won: boolean,
  withFriends: boolean
): Promise<{ profile: PlayerProfile; coinsAdded: number; rankedAdded: number }> {
  return apiFetch('/api/bot/sync', {
    method: 'POST',
    body: JSON.stringify({ game, won, withFriends }),
  });
}

export async function fetchLeaderboardApi(): Promise<LeaderboardEntry[]> {
  const res = await apiFetch<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard');
  return res.leaderboard;
}

export interface BotStatusInfo {
  mode: 'live' | 'local';
  botUsername: string | null;
  miniAppUrl: string;
  hasWebhookSecret: boolean;
}

export interface BotReplyButtonInfo {
  label: string;
  action: 'open_mini_app' | 'open_friends' | 'open_shop' | 'share_room' | 'command';
  url?: string;
  command?: string;
  row?: number;
}

export interface BotCommandReplyInfo {
  text: string;
  htmlText?: string;
  buttons: BotReplyButtonInfo[];
}

export async function fetchBotStatusApi(): Promise<BotStatusInfo> {
  const res = await apiFetch<{ status: BotStatusInfo }>('/api/bot/status');
  return res.status;
}

export async function sendLocalBotCommandApi(command: string): Promise<{
  command: string;
  reply: BotCommandReplyInfo;
  status: BotStatusInfo;
}> {
  return apiFetch('/api/bot/local-command', {
    method: 'POST',
    body: JSON.stringify({ command }),
  });
}

export async function fetchMyActiveRoomApi(): Promise<ActiveRoomSummary | null> {
  const res = await apiFetch<{ activeRoom: ActiveRoomSummary | null }>('/api/rooms/my-active');
  return res.activeRoom ?? null;
}

export function buildWsUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const token = encodeURIComponent(sessionToken || '');
  return `${protocol}//${window.location.host}/ws?token=${token}`;
}
