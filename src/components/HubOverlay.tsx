import React, { useEffect, useState } from 'react';
import {
  Award,
  Bot,
  Calendar,
  Check,
  Coins,
  Crown,
  Gift,
  Send,
  ShoppingBag,
  Snowflake,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  DAILY_REWARDS,
  SEASONAL_EVENT,
  SHARED_BOT_GAMES,
  SHOP_ITEMS,
} from '../game/catalog';
import { getAchievementProgress } from '../game/economyEngine';
import type {
  LeaderboardEntry,
  PlayerProfile,
  SharedBotGameId,
  ShopCategory,
  ShopItem,
} from '../game/types';
import {
  buyShopItemApi,
  claimAchievementApi,
  claimDailyApi,
  claimSeasonalMilestoneApi,
  equipShopItemApi,
  fetchBotStatusApi,
  fetchLeaderboardApi,
  sendLocalBotCommandApi,
  syncSharedBotGameApi,
  updateDisplayName,
  type BotCommandReplyInfo,
  type BotReplyButtonInfo,
  type BotStatusInfo,
} from '../utils/api';
import { soundFX } from '../utils/sound';
import {
  AvatarWithFrame,
  ChatEmojiSticker,
  getArenaBackgroundClass,
} from './IconsAndSprites';
import { ShopDice3DPreview, ShopScene3DPreview, ShopToken3DPreview } from './ShopToken3DPreview';

export type HubTab = 'shop' | 'leaderboard' | 'quests' | 'season' | 'bot';

const SHOP_CATEGORIES: Array<{ id: ShopCategory; label: string }> = [
  { id: 'theme', label: 'Стили' },
  { id: 'board', label: 'Доски' },
  { id: 'token', label: 'Фигурки' },
  { id: 'dice', label: 'Кубики' },
  { id: 'frame', label: 'Рамки' },
  { id: 'background', label: 'Фоны' },
  { id: 'emoji', label: 'Смайлы' },
];

const RARITY_LABELS: Record<ShopItem['rarity'], { label: string; color: string; hex: string }> = {
  standard: { label: 'Базовый', color: 'text-slate-300', hex: '#94A3B8' },
  rare: { label: 'Редкий', color: 'text-sky-300', hex: '#38BDF8' },
  epic: { label: 'Эпический', color: 'text-amber-300', hex: '#F59E0B' },
  seasonal: { label: 'Сезонный', color: 'text-cyan-300', hex: '#22D3EE' },
};

function ShopItemPreview({
  item,
  userName,
  avatarUrl,
  equippedBoard,
  equippedBackground,
}: {
  item: ShopItem;
  userName: string;
  avatarUrl?: string;
  equippedBoard: string;
  equippedBackground: string;
}) {
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [item.id, item.previewImage]);

  if (item.category === 'theme') {
    return (
      <div
        className="w-full aspect-[36/22] rounded-xl overflow-hidden border border-white/10 relative flex items-center justify-center"
        style={{ background: '#0B0B0F' }}
      >
        {item.previewImage && !imgErr ? (
          <>
            <img
              src={item.previewImage}
              alt={item.name}
              referrerPolicy="no-referrer"
              onError={() => setImgErr(true)}
              className="w-full h-full object-cover object-right"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
            <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between">
              <span className="text-[10px] font-bold text-white/95 bg-black/70 border border-white/15 px-2 py-0.5 rounded">
                Всё меню + HUD + кнопки
              </span>
              <div className="flex items-center gap-1">
                <span
                  className="w-3 h-3 rounded-full border border-white/40"
                  style={{ backgroundColor: item.accentHex }}
                />
                <span
                  className="w-3 h-3 rounded-full border border-white/40"
                  style={{ backgroundColor: item.secondaryHex }}
                />
              </div>
            </div>
          </>
        ) : (
          <div
            className="w-full h-full flex items-center justify-center"
            style={{
              background: `linear-gradient(135deg, ${item.accentHex}33, ${item.secondaryHex}33)`,
            }}
          >
            <span className="text-xs font-semibold text-white">{item.name}</span>
          </div>
        )}
      </div>
    );
  }

  if (item.category === 'board') {
    return (
      <ShopScene3DPreview
        boardSkinId={item.id}
        backgroundId={equippedBackground}
        name={item.name}
        badge="3D доска"
      />
    );
  }

  if (item.category === 'token') {
    return (
      <ShopToken3DPreview
        tokenId={item.id}
        accentHex={item.accentHex}
        secondaryHex={item.secondaryHex}
        name={item.name}
      />
    );
  }

  if (item.category === 'dice') {
    return (
      <ShopDice3DPreview
        diceSkinId={item.id}
        accentHex={item.accentHex}
        secondaryHex={item.secondaryHex}
        name={item.name}
      />
    );
  }

  if (item.category === 'frame') {
    return (
      <div
        className="w-full aspect-[36/22] rounded-xl border border-white/10 relative overflow-hidden flex items-center justify-center"
        style={{
          background: `radial-gradient(circle at 50% 48%, ${item.accentHex}2A 0%, ${item.secondaryHex}14 48%, #070B14 90%)`,
        }}
      >
        <AvatarWithFrame
          name={userName}
          avatarUrl={avatarUrl}
          frameId={item.id}
          tokenId="token_crystal"
          color={item.accentHex}
          size="xl"
        />
      </div>
    );
  }

  if (item.category === 'background') {
    return (
      <ShopScene3DPreview
        boardSkinId={equippedBoard}
        backgroundId={item.id}
        name={item.name}
        badge="3D сцена"
      />
    );
  }

  return (
    <div
      className="w-full aspect-[36/22] rounded-xl border border-white/10 relative overflow-hidden flex items-center justify-center"
      style={{
        background: `radial-gradient(circle at 50% 45%, ${item.accentHex}26 0%, #070B14 82%)`,
      }}
    >
      <ChatEmojiSticker emojiId={item.id} size={76} />
    </div>
  );
}

export function HubOverlay({
  open,
  initialTab,
  initialShopCategory = 'theme',
  profile,
  onProfileUpdate,
  onLaunchMiniApp,
  onOpenFriendsLobby,
  onClose,
}: {
  open: boolean;
  initialTab: HubTab;
  initialShopCategory?: ShopCategory;
  profile: PlayerProfile | null;
  onProfileUpdate: (p: PlayerProfile) => void;
  onLaunchMiniApp?: () => void;
  onOpenFriendsLobby?: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [shopCategory, setShopCategory] = useState<ShopCategory>(initialShopCategory);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingLb, setLoadingLb] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(
    null
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState(profile?.displayName || '');
  const [seasonImgErr, setSeasonImgErr] = useState(false);
  const [botStatus, setBotStatus] = useState<BotStatusInfo | null>(null);
  const [botCmdInput, setBotCmdInput] = useState('');
  const [botHistory, setBotHistory] = useState<
    Array<{ id: string; command: string; reply: BotCommandReplyInfo }>
  >([]);

  useEffect(() => {
    setTab(initialTab);
    if (open && initialTab === 'shop' && initialShopCategory) {
      setShopCategory(initialShopCategory);
    }
  }, [initialTab, initialShopCategory, open]);

  useEffect(() => {
    if (profile) setNameInput(profile.displayName);
  }, [profile?.displayName]);

  useEffect(() => {
    if (!open || tab !== 'leaderboard') return;
    setLoadingLb(true);
    fetchLeaderboardApi()
      .then(setLeaderboard)
      .catch(() => {})
      .finally(() => setLoadingLb(false));
  }, [open, tab]);

  useEffect(() => {
    if (!open || tab !== 'bot') return;
    fetchBotStatusApi()
      .then(setBotStatus)
      .catch(() => {});
    if (botHistory.length === 0) {
      sendLocalBotCommandApi('/start')
        .then((res) => {
          setBotStatus(res.status);
          setBotHistory([{ id: `b_${Date.now()}`, command: res.command, reply: res.reply }]);
        })
        .catch(() => {});
    }
  }, [open, tab]);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 3200);
    return () => clearTimeout(t);
  }, [feedback]);

  if (!open || !profile) return null;

  const showToast = (text: string, isError = false) => {
    setFeedback({ text, isError });
  };

  const handleBuy = async (item: ShopItem, currency: 'coins' | 'seasonal' = 'coins') => {
    setBusyId(item.id);
    try {
      const updated = await buyShopItemApi(item.id, currency);
      onProfileUpdate(updated);
      soundFX.buyProperty();
      showToast(`Куплено и применено: ${item.name}`);
    } catch (err) {
      soundFX.alertSting();
      showToast(err instanceof Error ? err.message : 'Ошибка покупки', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleEquip = async (item: ShopItem) => {
    setBusyId(item.id);
    try {
      const updated = await equipShopItemApi(item.id);
      onProfileUpdate(updated);
      soundFX.click();
      showToast(`Выбрано: ${item.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimDaily = async () => {
    setBusyId('daily');
    try {
      const res = await claimDailyApi();
      onProfileUpdate(res.profile);
      soundFX.cashGain();
      showToast(`День ${res.dayClaimed}: получено +${res.coinsAwarded} коинов!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Уже получено сегодня', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimAchievement = async (id: string) => {
    setBusyId(id);
    try {
      const res = await claimAchievementApi(id);
      onProfileUpdate(res.profile);
      soundFX.cashGain();
      showToast(`Достижение забрано: +${res.coinsAwarded} коинов!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Недоступно', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimMilestone = async (id: string) => {
    setBusyId(id);
    try {
      const res = await claimSeasonalMilestoneApi(id);
      onProfileUpdate(res.profile);
      soundFX.cashGain();
      showToast(`Этап сезона выполнен: +${res.coinsAwarded} коинов!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Недоступно', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncOtherGame = async (
    game: Exclude<SharedBotGameId, 'monopoly'>,
    won: boolean,
    withFriends: boolean
  ) => {
    setBusyId(`sync_${game}`);
    try {
      const res = await syncSharedBotGameApi(game, won, withFriends);
      onProfileUpdate(res.profile);
      soundFX.cashGain();
      showToast(
        `Общий бот: +${res.coinsAdded} коинов${
          res.rankedAdded > 0 ? ` и +${res.rankedAdded} очк. рейтинга` : ''
        }!`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка синхронизации', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    setBusyId('save_name');
    try {
      const updated = await updateDisplayName(nameInput.trim());
      onProfileUpdate(updated);
      soundFX.click();
      showToast('Никнейм обновлён');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка', true);
    } finally {
      setBusyId(null);
    }
  };

  const todayKey = new Date().toISOString().slice(0, 10);
  const dailyClaimedToday = profile.lastDailyClaimDate === todayKey;
  const currentDailyIdx = profile.dailyStreak % DAILY_REWARDS.length;
  const filteredShop = SHOP_ITEMS.filter((i) => i.category === shopCategory);
  const seasonalItems = SHOP_ITEMS.filter((i) => i.isSeasonal);

  const isEquipped = (item: ShopItem) => {
    if (item.category === 'emoji') return false;
    if (item.category === 'theme') {
      return (profile.equipped.theme || 'theme_cyberpunk') === item.id;
    }
    return profile.equipped[item.category] === item.id;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Магазин и Хаб Монополии"
    >
      <div className="w-full max-w-5xl h-dvh sm:h-[86vh] theme-surface flex flex-col overflow-hidden shadow-2xl">
        {/* Top Modal Header */}
        <div
          className="flex items-center justify-between gap-4 px-5 py-4 shrink-0"
          style={{ borderBottom: '1px solid var(--t-border)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <AvatarWithFrame
              name={profile.displayName}
              avatarUrl={profile.avatarUrl}
              frameId={profile.equipped.frame}
              tokenId={profile.equipped.token}
              size="sm"
            />
            <div className="min-w-0">
              <div className="font-display text-base sm:text-lg font-bold truncate">
                {profile.displayName}
              </div>
              <div className="flex items-center gap-3 text-xs theme-muted">
                <span className="inline-flex items-center gap-1 theme-accent-text font-mono-num font-semibold">
                  <Coins className="w-3.5 h-3.5" />
                  {profile.coins.toLocaleString('ru-RU')}
                </span>
                {/* Where coins come from: games, quests, the daily bonus (never real money) */}
                <button
                  type="button"
                  onClick={() => setTab('quests')}
                  title="Монеты дают за партии, задания и ежедневный бонус. За реальные деньги они не продаются."
                  aria-label="Как получить монеты"
                  data-testid="get-coins"
                  className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-[var(--t-accent)]/60 theme-accent-text font-bold leading-none"
                >
                  +
                </button>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-sky-300 font-mono-num font-semibold">
                  <Snowflake className="w-3.5 h-3.5" />
                  {profile.seasonalPoints} очк.
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть хаб"
            className="w-11 h-11 btn-theme-surface flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          className="flex items-center gap-1.5 px-4 sm:px-5 py-2.5 overflow-x-auto shrink-0"
          style={{ borderBottom: '1px solid var(--t-border)' }}
          role="tablist"
        >
          {(
            [
              { id: 'shop', label: 'Магазин', icon: ShoppingBag },
              { id: 'leaderboard', label: 'Лидеры', icon: Trophy },
              { id: 'quests', label: 'Награды и Задания', icon: Award },
              { id: 'season', label: 'Сезон', icon: Snowflake },
              { id: 'bot', label: 'Общий Бот', icon: Bot },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => {
                soundFX.click();
                setTab(id);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-md text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'tab-theme-active'
                  : 'theme-muted hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {/* Feedback Toast */}
        {feedback && (
          <div
            role="status"
            className={`mx-5 mt-3 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium border shrink-0 ${
              feedback.isError
                ? 'bg-rose-950/70 border-rose-500/50 text-rose-200'
                : 'bg-cyan-950/70 border-cyan-400/50 text-cyan-100'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Scrollable Tab Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* TAB 1: SHOP */}
          {tab === 'shop' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold">
                    Магазин стилей и косметики
                  </h2>
                  <p className="text-xs sm:text-sm theme-muted mt-0.5">
                    Всё покупается за монеты: их дают за партии, задания и ежедневный бонус.{' '}
                    <button type="button" onClick={() => setTab('quests')} className="theme-accent-text underline underline-offset-2">
                      Получить монеты
                    </button>
                  </p>
                </div>

                {/* Category Filter Buttons */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 w-full sm:w-auto sm:flex-wrap">
                  {SHOP_CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setShopCategory(c.id)}
                      className={`px-3 py-2 min-h-[44px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        shopCategory === c.id
                          ? 'tab-theme-active'
                          : 'btn-theme-surface theme-muted hover:text-white'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
                {filteredShop.map((item) => {
                  const owned = profile.ownedItems.includes(item.id);
                  const equipped = isEquipped(item);
                  const rarity = RARITY_LABELS[item.rarity];
                  const canAfford = profile.coins >= item.price;

                  return (
                    <div
                      key={item.id}
                      data-item-id={item.id}
                      className="relative rounded-2xl p-2 sm:p-3 flex flex-col gap-2 border transition-all"
                      style={{
                        // Rarity shows: rare items tinted, epic and seasonal ones glow
                        background: `linear-gradient(180deg, ${rarity.hex}${item.rarity === 'standard' ? '10' : item.rarity === 'rare' ? '22' : '34'} 0%, rgba(8,12,23,0.92) 52%)`,
                        borderColor: equipped ? 'var(--t-accent)' : `${rarity.hex}${item.rarity === 'standard' ? '33' : '88'}`,
                        boxShadow: equipped
                          ? '0 0 0 1px var(--t-accent), 0 8px 28px rgba(0,0,0,0.45)'
                          : item.rarity === 'epic' || item.rarity === 'seasonal'
                            ? `0 0 22px ${rarity.hex}40, 0 6px 22px rgba(0,0,0,0.35)`
                            : '0 6px 22px rgba(0,0,0,0.35)',
                      }}
                    >
                      <div className="relative">
                        <ShopItemPreview
                          item={item}
                          userName={profile.displayName}
                          avatarUrl={profile.avatarUrl}
                          equippedBoard={profile.equipped.board}
                          equippedBackground={profile.equipped.background}
                        />
                        <span
                          className="absolute top-1.5 left-1.5 text-[9px] sm:text-[10px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded-md bg-black/70 border"
                          style={{ color: rarity.hex, borderColor: `${rarity.hex}66` }}
                        >
                          {rarity.label}
                        </span>
                        {equipped && (
                          <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-black px-1.5 py-0.5 rounded-md btn-theme-primary">
                            <Check className="w-3 h-3" /> Надето
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 px-0.5">
                        <h3 className="font-display text-[13px] sm:text-base font-bold leading-tight line-clamp-2">
                          {item.name}
                        </h3>
                        <p className="text-[10.5px] sm:text-xs theme-muted mt-0.5 leading-snug line-clamp-4 sm:line-clamp-3" title={item.description}>
                          {item.description}
                        </p>
                        {item.effectLabel && (
                          <div className="text-[10.5px] sm:text-xs theme-accent-text mt-1 truncate">
                            ✨ {item.effectLabel}
                          </div>
                        )}
                      </div>

                      <div>
                        {owned ? (
                          item.category === 'emoji' ? (
                            <div className="w-full py-2 min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-lime-300 rounded-lg bg-lime-400/10 border border-lime-400/30">
                              <Check className="w-4 h-4" /> В чате
                            </div>
                          ) : equipped ? (
                            <div className="w-full py-2 min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold theme-accent-text rounded-lg border border-[var(--t-accent)]/40 bg-black/30">
                              <Check className="w-4 h-4" /> Активно
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleEquip(item)}
                              className="w-full py-2 min-h-[44px] btn-theme-secondary text-xs font-bold whitespace-nowrap"
                            >
                              Применить
                            </button>
                          )
                        ) : (
                          <div className="w-full flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === item.id || !canAfford}
                              onClick={() => handleBuy(item, 'coins')}
                              title={canAfford ? 'Купить' : 'Не хватает коинов'}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2 min-h-[44px] btn-theme-primary text-xs font-bold whitespace-nowrap disabled:opacity-45"
                            >
                              <Coins className="w-3.5 h-3.5" />
                              <span className="font-mono-num">{item.price}</span>
                            </button>
                            {item.isSeasonal && item.seasonalCost && (
                              <button
                                type="button"
                                disabled={
                                  busyId === item.id ||
                                  profile.seasonalPoints < item.seasonalCost
                                }
                                onClick={() => handleBuy(item, 'seasonal')}
                                className="inline-flex items-center justify-center gap-1 py-2 px-2 min-h-[44px] rounded-md bg-sky-400/20 border border-sky-400/50 hover:bg-sky-400/30 disabled:opacity-40 text-sky-200 text-xs font-bold transition-colors whitespace-nowrap"
                              >
                                <Snowflake className="w-3.5 h-3.5" />
                                <span className="font-mono-num">{item.seasonalCost}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: GLOBAL LEADERBOARD (FRIENDS ONLY POINTS) */}
          {tab === 'leaderboard' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                    Глобальная таблица лидеров
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-400 mt-1">
                    Рейтинговые очки начисляются строго за партии с друзьями в Telegram. Матчи против ботов приносят коины и достижения, но не влияют на рейтинг.
                  </p>
                </div>
                <div className="text-xs text-cyan-300 font-mono-num shrink-0">
                  Ваш рейтинг: <strong>{profile.rankedPoints}</strong> очк. · Побед с друзьями:{' '}
                  <strong>{profile.friendsWins}</strong>
                </div>
              </div>

              {loadingLb ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  Загрузка таблицы лидеров...
                </div>
              ) : (
                <div className="rounded-2xl bg-[#11182A] border border-slate-800 overflow-hidden">
                  <div className="divide-y divide-slate-800/80">
                    {leaderboard.map((entry, idx) => {
                      const isMe = entry.userId === profile.userId;
                      return (
                        <div
                          key={entry.userId}
                          className={`flex items-center justify-between gap-3 px-4 py-3.5 ${
                            isMe ? 'bg-cyan-400/10' : ''
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`font-mono-num text-sm font-bold w-7 text-center shrink-0 ${
                                idx === 0
                                  ? 'text-amber-400'
                                  : idx === 1
                                  ? 'text-slate-200'
                                  : idx === 2
                                  ? 'text-amber-600'
                                  : 'text-slate-500'
                              }`}
                            >
                              #{idx + 1}
                            </span>
                            <AvatarWithFrame
                              name={entry.displayName}
                              avatarUrl={entry.avatarUrl}
                              frameId={entry.frameId}
                              tokenId={entry.tokenId}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-white truncate flex items-center gap-1.5">
                                {entry.displayName}
                                {idx === 0 && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                {isMe && <span className="text-xs text-cyan-300">(Вы)</span>}
                              </div>
                              <div className="text-xs text-slate-400">
                                Побед с друзьями: {entry.friendsWins}/{entry.friendsGames} · Игр в боте:{' '}
                                {entry.sharedBotGames}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-mono-num text-base font-bold text-cyan-300">
                              {entry.rankedPoints.toLocaleString('ru-RU')}
                            </div>
                            <div className="text-[11px] text-slate-500">очков</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: DAILY REWARDS & ACHIEVEMENTS */}
          {tab === 'quests' && (
            <div className="space-y-6">
              {/* Daily Rewards Calendar */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-amber-400" />
                      Ежедневные награды
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Текущая серия: <span className="font-mono-num text-white">{profile.dailyStreak}</span> дн. · На 7-й день эксклюзивный стикер «Джекпот 6-6».
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={dailyClaimedToday || busyId === 'daily'}
                    onClick={handleClaimDaily}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    <Gift className="w-4 h-4" />
                    {dailyClaimedToday ? 'Награда на сегодня забрана' : 'Забрать награду'}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  {DAILY_REWARDS.map((d, idx) => {
                    const isDone = idx < currentDailyIdx || (dailyClaimedToday && idx === (currentDailyIdx - 1 + 7) % 7);
                    const isCurrent = !dailyClaimedToday && idx === currentDailyIdx;
                    return (
                      <div
                        key={d.day}
                        className={`rounded-xl p-3 border text-center flex flex-col justify-between gap-1.5 ${
                          isCurrent
                            ? 'bg-amber-400/15 border-amber-400'
                            : isDone
                            ? 'bg-[#0E1729] border-emerald-500/40 opacity-75'
                            : 'bg-[#11182A] border-slate-800'
                        }`}
                      >
                        <div className="text-[11px] font-medium text-slate-400">{d.label}</div>
                        <div className="font-mono-num text-base font-bold text-amber-300">
                          +{d.coins}
                        </div>
                        <div className="text-[11px] text-sky-300 font-mono-num">
                          +{d.seasonalPoints} сез.
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Achievements */}
              <section className="space-y-3">
                <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-cyan-400" />
                  Достижения
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {ACHIEVEMENTS.map((ach) => {
                    const progress = Math.min(ach.target, getAchievementProgress(profile, ach));
                    const claimed = profile.claimedAchievements.includes(ach.id);
                    const ready = progress >= ach.target && !claimed;
                    const pct = Math.round((progress / ach.target) * 100);

                    return (
                      <div
                        key={ach.id}
                        className={`rounded-2xl bg-[#11182A] border p-4 flex flex-col justify-between gap-3 ${
                          ready ? 'border-cyan-400/70' : 'border-slate-800'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-sm font-bold text-white">{ach.title}</h3>
                              <p className="text-xs text-slate-400 mt-0.5">{ach.description}</p>
                            </div>
                            <span className="font-mono-num text-xs font-bold text-amber-300 shrink-0">
                              +{ach.rewardCoins} к.
                            </span>
                          </div>

                          <div className="mt-3 space-y-1">
                            <div className="flex justify-between text-[11px] text-slate-400 font-mono-num">
                              <span>Прогресс</span>
                              <span>
                                {progress} / {ach.target}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-cyan-400 transition-transform duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex justify-end">
                          {claimed ? (
                            <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" /> Выполнено
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!ready || busyId === ach.id}
                              onClick={() => handleClaimAchievement(ach.id)}
                              className="px-4 py-2 min-h-[44px] rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap"
                            >
                              {ready ? 'Забрать монеты' : 'В процессе'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* TAB 4: SEASONAL EVENT */}
          {tab === 'season' && (
            <div className="space-y-6">
              {/* Hero Seasonal Banner */}
              <div className="relative rounded-2xl overflow-hidden border border-sky-400/40 min-h-[190px] flex items-end p-5">
                {!seasonImgErr ? (
                  <img
                    src={SEASONAL_EVENT.bannerImage}
                    alt={SEASONAL_EVENT.title}
                    referrerPolicy="no-referrer"
                    onError={() => setSeasonImgErr(true)}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className="absolute inset-0"
                    style={getArenaBackgroundClass('bg_aurora')}
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-r from-[#060D1A]/95 via-[#060D1A]/75 to-transparent" />
                <div className="relative z-10 max-w-xl space-y-2">
                  <div className="text-xs font-semibold text-sky-300">
                    Сезонное событие · {SEASONAL_EVENT.endsInLabel}
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                    {SEASONAL_EVENT.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    {SEASONAL_EVENT.subtitle}
                  </p>
                  <div className="pt-1 text-sm font-mono-num text-sky-300">
                    Ваши сезонные очки: <strong>{profile.seasonalPoints}</strong>
                  </div>
                </div>
              </div>

              {/* Seasonal Milestones */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {SEASONAL_EVENT.milestones.map((ms) => {
                  const claimed = profile.claimedSeasonalMilestones.includes(ms.id);
                  const ready = profile.seasonalPoints >= ms.points && !claimed;
                  return (
                    <div
                      key={ms.id}
                      className={`rounded-2xl p-4 bg-[#11182A] border flex flex-col justify-between gap-3 ${
                        ready ? 'border-sky-400' : 'border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="text-xs text-slate-400">Этап сезона</div>
                        <div className="font-display text-sm font-bold text-white mt-1">
                          {ms.label}
                        </div>
                      </div>
                      {claimed ? (
                        <span className="text-xs font-semibold text-emerald-400">
                          Забрано
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!ready || busyId === ms.id}
                          onClick={() => handleClaimMilestone(ms.id)}
                          className="w-full py-2 min-h-[40px] rounded-xl bg-sky-400 hover:bg-sky-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold transition-colors"
                        >
                          {ready ? 'Получить награду' : `Нужно ${ms.points} очк.`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Limited Seasonal Items */}
              <div className="space-y-3">
                <h3 className="font-display text-base font-bold text-white">
                  Лимитированные предметы сезона
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {seasonalItems.map((item) => {
                    const owned = profile.ownedItems.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-[#11182A] border border-sky-500/30 p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2.5">
                          <ShopItemPreview
                            item={item}
                            userName={profile.displayName}
                            equippedBoard={profile.equipped.board}
                            equippedBackground={profile.equipped.background}
                          />
                          <div className="font-display text-sm font-bold text-white">
                            {item.name}
                          </div>
                          <p className="text-xs text-slate-400">{item.description}</p>
                        </div>
                        {owned ? (
                          <span className="text-xs font-semibold text-sky-300 inline-flex items-center gap-1">
                            <Check className="w-4 h-4" /> В коллекции
                          </span>
                        ) : (
                          <div className="flex gap-2">
                            {item.seasonalCost && (
                              <button
                                type="button"
                                disabled={
                                  busyId === item.id ||
                                  profile.seasonalPoints < item.seasonalCost
                                }
                                onClick={() => handleBuy(item, 'seasonal')}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 min-h-[40px] rounded-xl bg-sky-400 hover:bg-sky-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold"
                              >
                                <Snowflake className="w-3.5 h-3.5" />
                                <span className="font-mono-num">{item.seasonalCost}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyId === item.id || profile.coins < item.price}
                              onClick={() => handleBuy(item, 'coins')}
                              className="inline-flex items-center justify-center gap-1 py-2.5 px-3 min-h-[40px] rounded-xl bg-amber-400/20 border border-amber-400/50 hover:bg-amber-400/30 disabled:opacity-40 text-amber-200 text-xs font-bold"
                            >
                              <Coins className="w-3.5 h-3.5" />
                              <span className="font-mono-num">{item.price}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: SHARED TELEGRAM BOT ECOSYSTEM */}
          {tab === 'bot' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                  Общий Telegram Бот · Единый кошелёк
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Все победы в Мафии, Крокодиле, Дураке и Монополии пополняют ваш общий баланс коинов и единую таблицу лидеров.
                </p>
              </div>

              {/* Profile Name Editor */}
              <form
                onSubmit={handleSaveName}
                className="rounded-2xl bg-[#11182A] border border-slate-800 p-4 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
              >
                <div className="flex-1">
                  <label
                    htmlFor="profile-display-name"
                    className="block text-xs font-medium text-slate-400 mb-1.5"
                  >
                    Имя игрока в боте и таблице лидеров
                  </label>
                  <input
                    id="profile-display-name"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    maxLength={24}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#070B14] border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyId === 'save_name' || !nameInput.trim()}
                  className="px-5 h-11 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  Сохранить имя
                </button>
              </form>

              {/* 4 Connected Games Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {SHARED_BOT_GAMES.map((game) => {
                  const st = profile.sharedBotStats[game.id];
                  return (
                    <div
                      key={game.id}
                      className="rounded-2xl bg-[#11182A] border border-slate-800 p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3
                            className="font-display text-base font-bold"
                            style={{ color: game.accent }}
                          >
                            {game.name}
                          </h3>
                          <span className="text-xs text-slate-400">{game.tagline}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                          <div className="p-2 rounded-xl bg-[#080C17]">
                            <div className="font-mono-num text-sm font-bold text-white">
                              {st.games}
                            </div>
                            <div className="text-[11px] text-slate-500">Партий</div>
                          </div>
                          <div className="p-2 rounded-xl bg-[#080C17]">
                            <div className="font-mono-num text-sm font-bold text-emerald-400">
                              {st.wins}
                            </div>
                            <div className="text-[11px] text-slate-500">Побед</div>
                          </div>
                          <div className="p-2 rounded-xl bg-[#080C17]">
                            <div className="font-mono-num text-sm font-bold text-amber-300">
                              +{st.coinsEarned}
                            </div>
                            <div className="text-[11px] text-slate-500">Коинов</div>
                          </div>
                        </div>
                      </div>

                      {game.id !== 'monopoly' && import.meta.env.DEV ? (
                        <button
                          type="button"
                          disabled={busyId === `sync_${game.id}`}
                          onClick={() => handleSyncOtherGame(game.id, true, true)}
                          className="w-full py-2.5 min-h-[42px] rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors"
                        >
                          [dev] Синхронизировать победу в «{game.name}» (+{game.winReward} к.)
                        </button>
                      ) : game.id !== 'monopoly' ? (
                        <div className="text-xs text-slate-400 text-center py-2">
                          Коины начисляет общий Telegram-бот после партии
                        </div>
                      ) : (
                        <div className="text-xs text-cyan-300 text-center py-2">
                          Активный Mini App · Автосинхронизация включена
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Interactive Local Telegram Bot + Mini App Runner */}
              <div className="theme-surface p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bot className="w-4 h-4 theme-accent-text" />
                    <span className="text-sm font-bold text-white">
                      {botStatus?.mode === 'live' && botStatus.botUsername
                        ? `Telegram Бот @${botStatus.botUsername}`
                        : 'Локальный Telegram-бот · Тест Mini App'}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md theme-surface-deep theme-accent-text">
                    {botStatus?.mode === 'live' ? 'Live Telegram Polling' : 'Локальный режим'}
                  </span>
                </div>

                {/* Quick Bot Commands */}
                <div className="flex flex-wrap gap-1.5">
                  {['/start', '/profile', '/top', '/room', '/games'].map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      disabled={busyId === 'bot_cmd'}
                      onClick={async () => {
                        setBusyId('bot_cmd');
                        soundFX.click();
                        try {
                          const res = await sendLocalBotCommandApi(cmd);
                          setBotStatus(res.status);
                          setBotHistory((prev) => [
                            ...prev.slice(-4),
                            { id: `b_${Date.now()}`, command: res.command, reply: res.reply },
                          ]);
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : 'Ошибка команды бота', true);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold btn-theme-surface hover:text-white"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>

                {/* Simulated Telegram Chat Feed */}
                <div className="theme-surface-deep p-3 space-y-3 max-h-64 overflow-y-auto">
                  {botHistory.map((item) => (
                    <div key={item.id} className="space-y-2">
                      <div className="flex justify-end">
                        <span className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-mono text-white">
                          {item.command}
                        </span>
                      </div>
                      <div className="rounded-xl bg-black/35 border border-white/10 p-3 space-y-2.5">
                        <p className="text-xs text-slate-100 whitespace-pre-line leading-relaxed">
                          {item.reply.text}
                        </p>
                        {item.reply.buttons.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {item.reply.buttons.map((btn: BotReplyButtonInfo, idx: number) => (
                              <button
                                key={`${item.id}_${idx}`}
                                type="button"
                                onClick={async () => {
                                  soundFX.click();
                                  if (btn.action === 'open_mini_app') {
                                    onLaunchMiniApp?.();
                                  } else if (btn.action === 'open_friends') {
                                    onOpenFriendsLobby?.();
                                  } else if (btn.action === 'open_shop') {
                                    setTab('shop');
                                    setShopCategory('theme');
                                  } else if (btn.action === 'command' && btn.command) {
                                    const res = await sendLocalBotCommandApi(btn.command);
                                    setBotHistory((prev) => [
                                      ...prev.slice(-4),
                                      {
                                        id: `b_${Date.now()}`,
                                        command: res.command,
                                        reply: res.reply,
                                      },
                                    ]);
                                  }
                                }}
                                className={`px-3 py-1.5 text-xs font-semibold ${
                                  btn.action === 'open_mini_app'
                                    ? 'btn-theme-primary'
                                    : 'btn-theme-secondary'
                                }`}
                              >
                                {btn.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Custom Command Input */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const trimmed = botCmdInput.trim();
                    if (!trimmed) return;
                    setBusyId('bot_cmd');
                    try {
                      const res = await sendLocalBotCommandApi(trimmed);
                      setBotStatus(res.status);
                      setBotHistory((prev) => [
                        ...prev.slice(-4),
                        { id: `b_${Date.now()}`, command: res.command, reply: res.reply },
                      ]);
                      setBotCmdInput('');
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Ошибка команды бота', true);
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={botCmdInput}
                    onChange={(e) => setBotCmdInput(e.target.value)}
                    placeholder="Введите команду, например /start room_DEMO1 или /help"
                    maxLength={120}
                    className="flex-1 h-10 px-3 rounded-xl bg-black/40 border border-white/15 text-xs text-white focus:outline-none focus:border-white/40"
                  />
                  <button
                    type="submit"
                    disabled={busyId === 'bot_cmd' || !botCmdInput.trim()}
                    className="px-4 h-10 btn-theme-primary inline-flex items-center gap-1.5 text-xs font-semibold disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Отправить
                  </button>
                </form>

                <p className="text-[11px] theme-muted leading-relaxed">
                  {botStatus?.mode === 'live' && botStatus.botUsername ? (
                    <>
                      Бот <span className="font-mono text-white/90">@{botStatus.botUsername}</span>{' '}
                      уже запущен и отвечает в Telegram на команды <code className="font-mono text-white/90">/start</code>,{' '}
                      <code className="font-mono text-white/90">/play</code>,{' '}
                      <code className="font-mono text-white/90">/profile</code>,{' '}
                      <code className="font-mono text-white/90">/top</code> и{' '}
                      <code className="font-mono text-white/90">/room</code> с кнопкой запуска 3D Mini App.
                    </>
                  ) : (
                    <>
                      Сейчас бот работает локально вместе с Mini App. Чтобы подключить реального бота в Telegram, добавьте{' '}
                      <code className="font-mono text-white/90">TELEGRAM_BOT_TOKEN</code> в Secrets — сервер сам запустит опрос Telegram и привяжет кнопку Mini App.
                    </>
                  )}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
