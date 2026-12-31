import {
  ACHIEVEMENTS,
  DAILY_REWARDS,
  SEASONAL_EVENT,
  SHARED_BOT_GAMES,
  getShopItemById,
} from './catalog.ts';
import type {
  AchievementDef,
  GameMode,
  PlayerProfile,
  SharedBotGameId,
  ShopCategory,
} from './types.ts';

/** «Квартал»: the look every player starts with. */
export const HOUSE_STYLE = {
  theme: 'theme_kvartal',
  board: 'board_kvartal',
  dice: 'dice_ivory',
  background: 'bg_walnut',
} as const;

/**
 * Hands the house style to a profile made before it existed and puts it on once.
 * What the player owned stays theirs. Returns whether anything changed.
 */
export function grantHouseStyle(profile: PlayerProfile): boolean {
  if (profile.ownedItems.includes(HOUSE_STYLE.theme)) return false;
  for (const id of Object.values(HOUSE_STYLE).reverse()) {
    if (!profile.ownedItems.includes(id)) profile.ownedItems.unshift(id);
  }
  profile.equipped = { ...profile.equipped, ...HOUSE_STYLE };
  return true;
}

export function createDefaultProfile(
  userId: string,
  displayName: string,
  username: string,
  telegramId?: string
): PlayerProfile {
  return {
    userId,
    displayName,
    username,
    telegramId,
    coins: 1200, // Enough to immediately explore and buy themes, boards, and cosmetics in the shop
    seasonalPoints: 75,
    rankedPoints: 0,
    friendsWins: 0,
    friendsGames: 0,
    botWins: 0,
    botGames: 0,
    ownedItems: [
      'theme_kvartal',
      'theme_dynasty',
      'board_kvartal',
      'token_crystal',
      'dice_ivory',
      'frame_basic',
      'bg_walnut',
      'emoji_stonks',
    ],
    equipped: {
      token: 'token_crystal',
      frame: 'frame_basic',
      ...HOUSE_STYLE,
    },
    claimedAchievements: [],
    stats: {
      propertiesBought: 0,
      doublesRolled: 0,
      housesBuilt: 0,
      totalCoinsEarned: 1200,
    },
    sharedBotStats: {
      monopoly: { games: 0, wins: 0, coinsEarned: 0 },
      mafia: { games: 2, wins: 1, coinsEarned: 195 },
      crocodile: { games: 1, wins: 1, coinsEarned: 110 },
      durak: { games: 1, wins: 0, coinsEarned: 40 },
    },
    dailyStreak: 0,
    lastDailyClaimDate: null,
    claimedSeasonalMilestones: [],
  };
}

export function getAchievementProgress(
  profile: PlayerProfile,
  ach: AchievementDef
): number {
  switch (ach.metric) {
    case 'propertiesBought':
      return profile.stats.propertiesBought;
    case 'doublesRolled':
      return profile.stats.doublesRolled;
    case 'housesBuilt':
      return profile.stats.housesBuilt;
    case 'friendsWins':
      return profile.friendsWins;
    case 'botWins':
      return profile.botWins;
    case 'itemsOwned':
      return profile.ownedItems.length;
    case 'totalCoinsEarned':
      return profile.stats.totalCoinsEarned;
    case 'sharedBotGames':
      return (
        profile.sharedBotStats.monopoly.games +
        profile.sharedBotStats.mafia.games +
        profile.sharedBotStats.crocodile.games +
        profile.sharedBotStats.durak.games
      );
  }
}

export function purchaseShopItem(
  profile: PlayerProfile,
  itemId: string,
  currency: 'coins' | 'seasonal' = 'coins'
): { ok: true; profile: PlayerProfile } | { ok: false; error: string } {
  const item = getShopItemById(itemId);
  if (!item) return { ok: false, error: 'Предмет не найден' };
  if (profile.ownedItems.includes(itemId)) {
    return { ok: false, error: 'Этот предмет уже в вашей коллекции' };
  }

  let nextCoins = profile.coins;
  let nextSeasonal = profile.seasonalPoints;

  if (currency === 'seasonal') {
    if (!item.isSeasonal || !item.seasonalCost) {
      return { ok: false, error: 'Этот предмет нельзя купить за сезонные очки' };
    }
    if (profile.seasonalPoints < item.seasonalCost) {
      return { ok: false, error: 'Недостаточно сезонных очков' };
    }
    nextSeasonal -= item.seasonalCost;
  } else {
    if (profile.coins < item.price) {
      return { ok: false, error: 'Недостаточно коинов' };
    }
    nextCoins -= item.price;
  }

  const nextEquipped = { ...profile.equipped };
  if (item.category !== 'emoji') {
    nextEquipped[item.category as Exclude<ShopCategory, 'emoji'>] = item.id;
  }

  return {
    ok: true,
    profile: {
      ...profile,
      coins: nextCoins,
      seasonalPoints: nextSeasonal,
      ownedItems: [...profile.ownedItems, item.id],
      equipped: nextEquipped,
    },
  };
}

export function equipShopItem(
  profile: PlayerProfile,
  itemId: string
): { ok: true; profile: PlayerProfile } | { ok: false; error: string } {
  const item = getShopItemById(itemId);
  if (!item) return { ok: false, error: 'Предмет не найден' };
  if (!profile.ownedItems.includes(itemId)) {
    return { ok: false, error: 'Сначала приобретите этот предмет в магазине' };
  }
  if (item.category === 'emoji') {
    return { ok: false, error: 'Смайлы доступны в чате сразу после покупки' };
  }

  return {
    ok: true,
    profile: {
      ...profile,
      equipped: {
        ...profile.equipped,
        [item.category]: item.id,
      },
    },
  };
}

export function claimDailyReward(
  profile: PlayerProfile,
  todayKey: string
):
  | { ok: true; profile: PlayerProfile; dayClaimed: number; coinsAwarded: number }
  | { ok: false; error: string } {
  if (profile.lastDailyClaimDate === todayKey) {
    return { ok: false, error: 'Сегодняшняя награда уже получена' };
  }

  const nextDayIndex = profile.dailyStreak % DAILY_REWARDS.length;
  const reward = DAILY_REWARDS[nextDayIndex];
  const nextOwned =
    reward.bonusItemId && !profile.ownedItems.includes(reward.bonusItemId)
      ? [...profile.ownedItems, reward.bonusItemId]
      : profile.ownedItems;

  return {
    ok: true,
    dayClaimed: reward.day,
    coinsAwarded: reward.coins,
    profile: {
      ...profile,
      coins: profile.coins + reward.coins,
      seasonalPoints: profile.seasonalPoints + reward.seasonalPoints,
      ownedItems: nextOwned,
      dailyStreak: profile.dailyStreak + 1,
      lastDailyClaimDate: todayKey,
      stats: {
        ...profile.stats,
        totalCoinsEarned: profile.stats.totalCoinsEarned + reward.coins,
      },
    },
  };
}

export function claimAchievement(
  profile: PlayerProfile,
  achievementId: string
):
  | { ok: true; profile: PlayerProfile; coinsAwarded: number }
  | { ok: false; error: string } {
  const ach = ACHIEVEMENTS.find((a) => a.id === achievementId);
  if (!ach) return { ok: false, error: 'Достижение не найдено' };
  if (profile.claimedAchievements.includes(achievementId)) {
    return { ok: false, error: 'Награда за достижение уже получена' };
  }
  const progress = getAchievementProgress(profile, ach);
  if (progress < ach.target) {
    return { ok: false, error: 'Условие достижения ещё не выполнено' };
  }

  return {
    ok: true,
    coinsAwarded: ach.rewardCoins,
    profile: {
      ...profile,
      coins: profile.coins + ach.rewardCoins,
      claimedAchievements: [...profile.claimedAchievements, achievementId],
      stats: {
        ...profile.stats,
        totalCoinsEarned: profile.stats.totalCoinsEarned + ach.rewardCoins,
      },
    },
  };
}

export function claimSeasonalMilestone(
  profile: PlayerProfile,
  milestoneId: string
):
  | { ok: true; profile: PlayerProfile; coinsAwarded: number }
  | { ok: false; error: string } {
  const ms = SEASONAL_EVENT.milestones.find((m) => m.id === milestoneId);
  if (!ms) return { ok: false, error: 'Этап сезона не найден' };
  if (profile.claimedSeasonalMilestones.includes(milestoneId)) {
    return { ok: false, error: 'Эта награда уже забрана' };
  }
  if (profile.seasonalPoints < ms.points) {
    return { ok: false, error: 'Недостаточно сезонных очков' };
  }

  return {
    ok: true,
    coinsAwarded: ms.coins,
    profile: {
      ...profile,
      coins: profile.coins + ms.coins,
      claimedSeasonalMilestones: [...profile.claimedSeasonalMilestones, milestoneId],
      stats: {
        ...profile.stats,
        totalCoinsEarned: profile.stats.totalCoinsEarned + ms.coins,
      },
    },
  };
}

export function applySharedBotMatchReward(
  profile: PlayerProfile,
  game: SharedBotGameId,
  won: boolean,
  mode: GameMode,
  extras?: {
    coinsOverride?: number;
    seasonalPointsOverride?: number;
    rankedPointsOverride?: number;
    propertiesBought?: number;
    doublesRolled?: number;
    housesBuilt?: number;
  }
): { profile: PlayerProfile; coinsAdded: number; rankedAdded: number } {
  const gameDef = SHARED_BOT_GAMES.find((g) => g.id === game);
  const coinsAdded =
    extras?.coinsOverride ?? (won ? gameDef?.winReward ?? 140 : gameDef?.playReward ?? 45);
  const seasonalAdded = extras?.seasonalPointsOverride ?? (won ? 40 : 15);
  // Global leaderboard points strictly from friends matches only!
  const rankedAdded =
    mode === 'friends' ? (extras?.rankedPointsOverride ?? (won ? 100 : 30)) : 0;

  const prevGameStat = profile.sharedBotStats[game];

  const updated: PlayerProfile = {
    ...profile,
    coins: profile.coins + coinsAdded,
    seasonalPoints: profile.seasonalPoints + seasonalAdded,
    rankedPoints: profile.rankedPoints + rankedAdded,
    friendsWins: profile.friendsWins + (mode === 'friends' && won ? 1 : 0),
    friendsGames: profile.friendsGames + (mode === 'friends' ? 1 : 0),
    botWins: profile.botWins + (mode === 'bots' && won ? 1 : 0),
    botGames: profile.botGames + (mode === 'bots' ? 1 : 0),
    stats: {
      propertiesBought:
        profile.stats.propertiesBought + (extras?.propertiesBought ?? 0),
      doublesRolled:
        profile.stats.doublesRolled + (extras?.doublesRolled ?? 0),
      housesBuilt: profile.stats.housesBuilt + (extras?.housesBuilt ?? 0),
      totalCoinsEarned: profile.stats.totalCoinsEarned + coinsAdded,
    },
    sharedBotStats: {
      ...profile.sharedBotStats,
      [game]: {
        games: prevGameStat.games + 1,
        wins: prevGameStat.wins + (won ? 1 : 0),
        coinsEarned: prevGameStat.coinsEarned + coinsAdded,
      },
    },
  };

  return { profile: updated, coinsAdded, rankedAdded };
}
