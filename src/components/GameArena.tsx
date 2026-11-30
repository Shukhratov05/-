import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  Coins,
  Dices,
  Flag,
  Gavel,
  Home,
  MessageSquare,
  Pause,
  RotateCw,
  ScrollText,
  Send,
  ShoppingBag,
  Smartphone,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DISTRICT_COLORS,
  JAIL_BAIL,
  SHOP_ITEMS,
  getBoardTiles,
  getEdition,
  getShopItemById,
} from '../game/catalog';
import {
  calculateNetWorth,
  calculateRent,
  hasFullMonopoly,
} from '../game/monopolyEngine';
import type {
  ChatMessage,
  MonopolyGameState,
  PlayerProfile,
} from '../game/types';
import { getUiTheme } from '../game/themes';
import {
  AvatarWithFrame,
  ChatEmojiSticker,
  NeonDiceFace,
  getArenaBackgroundClass,
} from './IconsAndSprites';
import { CityPhotoTile } from './CityPhotoTile';
import type { HubTab } from './HubOverlay';
import { BoardViewMode, MonopolyBoard } from './MonopolyBoard';

export function GameArena({
  gameState,
  profile,
  localPlayerId,
  rollingAnim,
  muted,
  chatMessages,
  roomCode,
  connectedUserIds,
  onToggleMute,
  onOpenPause,
  onOpenHub,
  onRoll,
  onBuy,
  onDecline,
  onAuctionBid,
  onAuctionPass,
  onPayBail,
  onUseJailCard,
  onBuildHouse,
  onToggleMortgage,
  onEndTurn,
  onSendChat,
}: {
  gameState: MonopolyGameState;
  profile: PlayerProfile;
  localPlayerId: string;
  rollingAnim: boolean;
  muted: boolean;
  chatMessages: ChatMessage[];
  roomCode?: string | null;
  connectedUserIds?: string[];
  onToggleMute: () => void;
  onOpenPause: () => void;
  onOpenHub: (tab: HubTab) => void;
  onRoll: () => void;
  onBuy: () => void;
  onDecline: () => void;
  onAuctionBid: (amount: number) => void;
  onAuctionPass: () => void;
  onPayBail: () => void;
  onUseJailCard: () => void;
  onBuildHouse: (tileId: number) => void;
  onToggleMortgage: (tileId: number) => void;
  onEndTurn: () => void;
  onSendChat: (text?: string, emojiId?: string) => void;
}) {
  const [viewMode, setViewMode] = useState<BoardViewMode>('3d');
  const [selectedTileId, setSelectedTileId] = useState<number | null>(null);
  const [dockTab, setDockTab] = useState<'log' | 'players' | 'assets' | 'chat'>('log');
  const [assetsFilter, setAssetsFilter] = useState<'mine' | 'all'>('mine');
  const [chatInput, setChatInput] = useState('');
  const [orientationMode, setOrientationMode] = useState<'portrait' | 'landscape'>('portrait');
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  // Reset dock to Chronicle ("Хроника") by default whenever a new match starts
  useEffect(() => {
    setDockTab('log');
  }, [gameState.id]);

  // Track viewport size for smart landscape rotation on portrait phones
  useEffect(() => {
    const syncViewport = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  // Unlock native orientation cleanly on unmount
  useEffect(() => {
    return () => {
      try {
        (window.screen?.orientation as { unlock?: () => void } | undefined)?.unlock?.();
      } catch {
        // Ignore unsupported browsers
      }
    };
  }, []);

  const isLandscape = orientationMode === 'landscape';
  const landscapeRotated = isLandscape && viewport.h > viewport.w;

  // Prevent background page bounce/scroll while fixed rotated landscape mode is active
  useEffect(() => {
    if (!landscapeRotated) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [landscapeRotated]);

  const handleToggleOrientation = () => {
    setOrientationMode((prev) => {
      const next = prev === 'landscape' ? 'portrait' : 'landscape';
      try {
        const orient = window.screen?.orientation as
          | { lock?: (mode: string) => Promise<void>; unlock?: () => void }
          | undefined;
        if (next === 'landscape') {
          orient?.lock?.('landscape')?.catch?.(() => {});
          window.Telegram?.WebApp?.expand?.();
        } else {
          orient?.unlock?.();
        }
      } catch {
        // Fallback CSS landscape layout handles Telegram WebViews seamlessly
      }
      return next;
    });
  };

  const tiles = getBoardTiles(gameState.editionId);
  const edition = getEdition(gameState.editionId);
  const cur = gameState.currencySymbol || edition.currencySymbol;
  const activePlayer = gameState.players[gameState.currentPlayerIndex];
  const isMyTurn = activePlayer?.id === localPlayerId && !activePlayer.isBot;
  const activeDiceSkin = activePlayer?.equipped.dice || profile.equipped.dice;
  const activeDiceMeta = getShopItemById(activeDiceSkin);
  const pendingTile =
    gameState.pendingTileId !== null ? tiles[gameState.pendingTileId] : null;
  const auction = gameState.auction;
  const auctionTile = auction ? tiles[auction.tileId] : null;
  const auctionTurnBidderId = auction
    ? auction.activeBidderIds[auction.turnBidderIndex]
    : null;
  const auctionTurnBidder = auctionTurnBidderId
    ? gameState.players.find((p) => p.id === auctionTurnBidderId) ?? null
    : null;
  const auctionHighestBidder = auction?.highestBidderId
    ? gameState.players.find((p) => p.id === auction.highestBidderId) ?? null
    : null;
  const isMyAuctionTurn =
    gameState.phase === 'awaiting_auction' &&
    Boolean(auction) &&
    auctionTurnBidderId === localPlayerId;
  const localGamePlayer =
    gameState.players.find((p) => p.id === localPlayerId) ?? null;
  const inspectedTile =
    selectedTileId !== null ? tiles[selectedTileId] : null;
  const inspectedOwn =
    inspectedTile ? gameState.ownership[inspectedTile.id] : undefined;
  const inspectedOwner = inspectedOwn
    ? gameState.players.find((p) => p.id === inspectedOwn.ownerId)
    : null;

  const unlockedEmojis = SHOP_ITEMS.filter(
    (i) => i.category === 'emoji' && profile.ownedItems.includes(i.id)
  );

  // Owned city deeds for Portfolio tab & Player Roster chips
  const allOwnedEntries = Object.entries(gameState.ownership)
    .map(([idStr, own]) => ({
      tile: tiles[Number(idStr)],
      own,
      owner: gameState.players.find((p) => p.id === own.ownerId) || null,
    }))
    .filter((entry) => Boolean(entry.tile))
    .sort((a, b) => a.tile.id - b.tile.id);

  const myOwnedEntries = allOwnedEntries.filter(
    (entry) => entry.own.ownerId === localPlayerId
  );

  const visibleOwnedEntries =
    assetsFilter === 'mine' ? myOwnedEntries : allOwnedEntries;

  const inspectedGroupTiles = inspectedTile?.group
    ? tiles.filter((t) => t.group === inspectedTile.group)
    : [];
  const inspectedOwnerGroupCount =
    inspectedOwn && inspectedTile?.group
      ? inspectedGroupTiles.filter(
          (t) => gameState.ownership[t.id]?.ownerId === inspectedOwn.ownerId
        ).length
      : 0;
  const inspectedIsMonopoly = Boolean(
    inspectedTile &&
      inspectedOwn &&
      hasFullMonopoly(gameState, inspectedOwn.ownerId, inspectedTile)
  );
  const inspectedOwnerStationCount =
    inspectedOwn && inspectedTile?.kind === 'station'
      ? tiles.filter(
          (t) =>
            t.kind === 'station' &&
            gameState.ownership[t.id]?.ownerId === inspectedOwn.ownerId &&
            !gameState.ownership[t.id]?.mortgaged
        ).length
      : 0;
  const inspectedOwnerUtilityCount =
    inspectedOwn && inspectedTile?.kind === 'utility'
      ? tiles.filter(
          (t) =>
            t.kind === 'utility' &&
            gameState.ownership[t.id]?.ownerId === inspectedOwn.ownerId &&
            !gameState.ownership[t.id]?.mortgaged
        ).length
      : 0;

  const canBuildOnInspected = Boolean(
    isMyTurn &&
      inspectedTile &&
      inspectedTile.kind === 'property' &&
      inspectedTile.houseCost &&
      inspectedOwn &&
      inspectedOwn.ownerId === localPlayerId &&
      !inspectedOwn.mortgaged &&
      inspectedOwn.houses < 5 &&
      activePlayer.money >= inspectedTile.houseCost &&
      hasFullMonopoly(gameState, localPlayerId, inspectedTile)
  );

  const buildDisabledReason = (() => {
    if (!inspectedTile || inspectedTile.kind !== 'property' || !inspectedOwn) return null;
    if (inspectedOwn.ownerId !== localPlayerId) return null;
    if (inspectedOwn.houses >= 5) return 'Максимальный уровень (Отель построен)';
    if (inspectedOwn.mortgaged) return 'Сначала выкупите город из залога';
    if (!hasFullMonopoly(gameState, localPlayerId, inspectedTile)) {
      return `Соберите весь квартал (${inspectedOwnerGroupCount}/${inspectedGroupTiles.length}), чтобы строить дома`;
    }
    if (!isMyTurn) return 'Строительство доступно во время вашего хода';
    if (inspectedTile.houseCost && activePlayer.money < inspectedTile.houseCost) {
      return `Недостаточно средств (нужно ${inspectedTile.houseCost} ${cur})`;
    }
    return null;
  })();

  const canToggleMortgageOnInspected = Boolean(
    isMyTurn &&
      inspectedTile &&
      inspectedOwn &&
      inspectedOwn.ownerId === localPlayerId &&
      (!inspectedOwn.mortgaged
        ? inspectedOwn.houses === 0
        : activePlayer.money >= Math.floor(inspectedTile.price * 0.55))
  );

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput.trim());
    setChatInput('');
  };

  const uiTheme = getUiTheme(profile.equipped.theme);
  const arenaBgStyle: React.CSSProperties = getArenaBackgroundClass(
    profile.equipped.background
  );

  const containerClassName = landscapeRotated
    ? 'fixed top-1/2 left-1/2 z-20 flex flex-col overflow-hidden'
    : isLandscape
    ? 'h-dvh w-full flex flex-col overflow-hidden'
    : 'min-h-screen w-full flex flex-col';

  const containerStyle: React.CSSProperties = landscapeRotated
    ? {
        ...arenaBgStyle,
        color: 'var(--t-text)',
        width: '100dvh',
        height: '100vw',
        transform: 'translate(-50%, -50%) rotate(90deg)',
        transformOrigin: 'center center',
      }
    : {
        ...arenaBgStyle,
        color: 'var(--t-text)',
      };

  return (
    <div
      className={containerClassName}
      style={containerStyle}
      data-orientation-mode={orientationMode}
      data-landscape-rotated={String(landscapeRotated)}
    >
      {/* Compact Perimeter Top HUD Strip */}
      <div
        className={`sticky top-0 z-30 flex items-center justify-between gap-2 shrink-0 ${
          isLandscape ? 'px-3 h-11' : 'px-3 sm:px-5 h-14'
        }`}
        style={{
          backgroundColor: `${uiTheme.surfaceHex}F0`,
          borderBottom: '1px solid var(--t-border)',
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <AvatarWithFrame
            name={activePlayer.name}
            avatarUrl={activePlayer.avatarUrl}
            frameId={activePlayer.equipped.frame}
            tokenId={activePlayer.equipped.token}
            color={activePlayer.color}
            size="sm"
          />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold truncate">
              Ход: <span style={{ color: activePlayer.color }}>{activePlayer.name}</span>
            </div>
            <div className="text-[11px] theme-muted truncate">
              {edition.shortName}
              {roomCode ? ` · Комната #${roomCode}` : ''} · {uiTheme.shortName} ·{' '}
              {activeDiceMeta?.name || 'Плазма'}
            </div>
          </div>
        </div>

        {/* Utility Icon Buttons (Wallet, Orientation Toggle, Leaderboard, Mute, Pause) */}
        <div className={`flex items-center shrink-0 ${isLandscape ? 'gap-1.5' : 'gap-1 sm:gap-1.5'}`}>
          <button
            type="button"
            onClick={() => onOpenHub('shop')}
            aria-label={`Магазин и кошелёк ${profile.coins} коинов`}
            className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 btn-theme-surface text-[11px] sm:text-xs font-mono-num font-bold theme-accent-text whitespace-nowrap ${
              isLandscape ? 'h-8' : 'h-9 sm:h-10'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 hidden sm:inline" />
            <Coins className="w-3.5 h-3.5" />
            {profile.coins}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-orientation-toggle="true"
            onClick={(e) => {
              e.currentTarget.blur();
              handleToggleOrientation();
            }}
            aria-pressed={isLandscape}
            aria-label={
              isLandscape
                ? 'Переключить в вертикальный режим'
                : 'Переключить в альбомный режим'
            }
            title={
              isLandscape
                ? 'Вернуть вертикальный режим'
                : 'Открыть альбомный режим'
            }
            className={`inline-flex items-center justify-center gap-1.5 btn-theme-surface text-xs font-semibold whitespace-nowrap transition-colors ${
              isLandscape
                ? 'h-8 px-2.5 tab-theme-active'
                : 'w-9 h-9 sm:w-auto sm:h-10 sm:px-2.5 theme-muted hover:text-white'
            }`}
          >
            {isLandscape ? (
              <Smartphone className="w-4 h-4" />
            ) : (
              <RotateCw className="w-4 h-4" />
            )}
            <span className={isLandscape ? 'inline' : 'hidden sm:inline'}>
              {isLandscape ? 'Вертикальный' : 'Альбомный'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenHub('leaderboard');
            }}
            aria-label="Таблица лидеров"
            className={`btn-theme-surface flex items-center justify-center theme-muted hover:text-white ${
              isLandscape ? 'w-8 h-8' : 'w-9 h-9 sm:w-10 sm:h-10'
            }`}
          >
            <Trophy className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Включить звук' : 'Выключить звук'}
            className={`btn-theme-surface flex items-center justify-center theme-muted hover:text-white ${
              isLandscape ? 'w-8 h-8' : 'w-9 h-9 sm:w-10 sm:h-10'
            }`}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPause();
            }}
            aria-label="Пауза"
            className={`btn-theme-surface flex items-center justify-center theme-muted hover:text-white ${
              isLandscape ? 'w-8 h-8' : 'w-9 h-9 sm:w-10 sm:h-10'
            }`}
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Panoramic Arena: Landscape Side-by-Side vs Standard Responsive Stack */}
      <div
        className={
          isLandscape
            ? 'flex-1 min-h-0 w-full px-2.5 py-2 grid grid-cols-12 gap-2.5 overflow-hidden'
            : 'flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-5 py-3 sm:py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start'
        }
      >
        {/* LEFT / PRIMARY: Interactive 3D & 2D Monopoly Board */}
        <div
          className={
            isLandscape
              ? 'col-span-7 h-full min-h-0 flex flex-col'
              : 'lg:col-span-8 flex flex-col'
          }
        >
          <MonopolyBoard
            gameState={gameState}
            boardSkinId={profile.equipped.board}
            backgroundSkinId={profile.equipped.background}
            uiThemeId={profile.equipped.theme}
            rollingAnim={rollingAnim}
            landscapeMode={isLandscape}
            landscapeRotated={landscapeRotated}
            viewMode={viewMode}
            onChangeViewMode={setViewMode}
            onSelectTile={setSelectedTileId}
            selectedTileId={selectedTileId}
          />
        </div>

        {/* RIGHT / PERIMETER DOCK: Dice Tray, Actions, Chronicle, Players, Assets, Chat */}
        <aside
          className={
            isLandscape
              ? 'col-span-5 h-full min-h-0 overflow-y-auto flex flex-col gap-2.5 pr-0.5'
              : 'lg:col-span-4 flex flex-col gap-3.5 pb-4'
          }
        >
          {/* Active Turn & Custom Dice Tray */}
          <div className={`theme-surface ${isLandscape ? 'p-3 space-y-2.5' : 'p-4 space-y-4'}`}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs theme-muted">
                  {gameState.phase === 'awaiting_auction'
                    ? isMyAuctionTurn
                      ? 'Ваш ход на аукционе'
                      : `Ставка: ${auctionTurnBidder?.name ?? '...'}`
                    : isMyTurn
                    ? 'Ваш ход'
                    : `Ходит ${activePlayer.name}`}
                </div>
                <div className="font-display text-base font-bold mt-0.5">
                  {gameState.phase === 'awaiting_auction' && auctionTile
                    ? `Аукцион: ${auctionTile.name}`
                    : gameState.phase === 'awaiting_roll'
                    ? activePlayer.inJail
                      ? 'В Тюрьме'
                      : 'Бросок кубиков'
                    : gameState.phase === 'awaiting_buy' && pendingTile
                    ? `Сделка: ${pendingTile.name}`
                    : 'Завершение хода'}
                </div>
              </div>

              {/* Active Player's Unique Equipped 3D Engraved Dice Display */}
              <div className="flex items-center gap-1.5">
                <NeonDiceFace
                  value={gameState.lastDice?.[0] ?? 5}
                  diceSkinId={activeDiceSkin}
                  rolling={rollingAnim}
                  size={54}
                />
                <NeonDiceFace
                  value={gameState.lastDice?.[1] ?? 6}
                  diceSkinId={activeDiceSkin}
                  rolling={rollingAnim}
                  size={54}
                />
              </div>
            </div>

            {/* Contextual Primary Action Controls (Ergonomic >= 48px touch targets) */}
            {gameState.phase === 'awaiting_auction' && auction && auctionTile ? (
              <div className="space-y-2.5">
                <div className="rounded-xl bg-[#070B14] border border-amber-400/45 overflow-hidden">
                  {auctionTile.photo && (
                    <CityPhotoTile photo={auctionTile.photo} className="w-full h-20">
                      <div className="absolute inset-0 bg-gradient-to-t from-[#070B14] via-transparent to-black/35" />
                      <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/90 text-[#070B14] text-[10px] font-bold">
                        <Gavel className="w-3 h-3" />
                        Аукцион
                      </span>
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-[#070B14]/85 text-[10px] font-mono-num text-slate-200">
                        Номинал {auctionTile.price} {cur}
                      </span>
                    </CityPhotoTile>
                  )}
                  <div className="p-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">
                        {auctionTile.name}
                      </div>
                      <div className="text-slate-400 mt-0.5 truncate">
                        {auctionHighestBidder
                          ? `Лидер: ${auctionHighestBidder.name}`
                          : 'Стартовая ставка'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        {auctionHighestBidder ? 'Текущая ставка' : 'Старт от'}
                      </div>
                      <div className="font-mono-num text-base font-bold text-amber-300">
                        {auction.currentBid} {cur}
                      </div>
                    </div>
                  </div>
                </div>

                {isMyAuctionTurn ? (() => {
                  const minBid =
                    auction.highestBidderId === null
                      ? auction.currentBid
                      : auction.currentBid + auction.minIncrement;
                  const myCash = localGamePlayer?.money ?? 0;
                  const bidOptions =
                    auction.highestBidderId === null
                      ? [
                          { label: `${minBid} ${cur}`, amount: minBid },
                          { label: `${minBid + 100} ${cur}`, amount: minBid + 100 },
                          { label: `${minBid + 250} ${cur}`, amount: minBid + 250 },
                        ]
                      : [
                          { label: `+50 (${minBid})`, amount: minBid },
                          { label: `+100 (${auction.currentBid + 100})`, amount: auction.currentBid + 100 },
                          { label: `+250 (${auction.currentBid + 250})`, amount: auction.currentBid + 250 },
                        ];
                  return (
                    <div className="space-y-2">
                      <div className="grid grid-cols-3 gap-1.5">
                        {bidOptions.map((opt) => (
                          <button
                            key={opt.amount}
                            type="button"
                            disabled={myCash < opt.amount}
                            onClick={() => onAuctionBid(opt.amount)}
                            className="btn-theme-primary py-2.5 px-1.5 min-h-[44px] font-mono-num text-xs font-bold disabled:opacity-40"
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={onAuctionPass}
                        className="btn-theme-surface w-full py-2.5 min-h-[42px] text-xs font-semibold text-slate-300 hover:text-white"
                      >
                        Пас (выйти из торгов)
                      </button>
                    </div>
                  );
                })() : (
                  <div className="py-2.5 px-3 theme-surface-deep text-xs theme-muted text-center">
                    {auctionTurnBidder?.isBot
                      ? `${auctionTurnBidder.name} оценивает лот...`
                      : `Ожидаем ставку от ${auctionTurnBidder?.name ?? 'участника'}...`}
                  </div>
                )}
              </div>
            ) : isMyTurn ? (
              <div className="space-y-2.5">
                {gameState.phase === 'awaiting_roll' && (
                  <>
                    <button
                      type="button"
                      disabled={rollingAnim}
                      onClick={onRoll}
                      className="btn-theme-primary w-full inline-flex items-center justify-center gap-2 py-3.5 min-h-[50px] font-display text-base font-bold"
                    >
                      <Dices className="w-5 h-5" />
                      {rollingAnim ? 'Бросаем...' : 'Бросить кубики'}
                    </button>

                    {activePlayer.inJail && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={activePlayer.money < JAIL_BAIL}
                          onClick={onPayBail}
                          className="flex-1 py-2.5 min-h-[44px] rounded-xl bg-amber-400/20 border border-amber-400/50 hover:bg-amber-400/30 disabled:opacity-40 text-amber-200 text-xs font-bold"
                        >
                          Залог {JAIL_BAIL} {cur}
                        </button>
                        {activePlayer.jailFreeCards > 0 && (
                          <button
                            type="button"
                            onClick={onUseJailCard}
                            className="flex-1 py-2.5 min-h-[44px] rounded-xl bg-pink-500/20 border border-pink-500/50 hover:bg-pink-500/30 text-pink-200 text-xs font-bold"
                          >
                            Использовать пропуск
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}

                {gameState.phase === 'awaiting_buy' && pendingTile && (
                  <div className="space-y-2.5">
                    <div className="rounded-xl bg-[#070B14] border border-cyan-400/35 overflow-hidden">
                      {pendingTile.photo && (
                        <CityPhotoTile photo={pendingTile.photo} className="w-full h-24">
                          <div className="absolute inset-0 bg-gradient-to-t from-[#070B14] via-transparent to-black/30" />
                          {pendingTile.country && (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#070B14]/85 text-[10px] font-semibold text-cyan-200">
                              {pendingTile.country}
                            </span>
                          )}
                        </CityPhotoTile>
                      )}
                      <div className="p-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-semibold text-white">{pendingTile.name}</div>
                          <div className="text-slate-400 mt-0.5">
                            Базовая рента:{' '}
                            <span className="font-mono-num text-slate-200">
                              {Math.round((pendingTile.rents?.[0] ?? 300) * gameState.rentMultiplier)}{' '}
                              {cur}
                            </span>
                          </div>
                        </div>
                        <div className="font-mono-num text-base font-bold text-amber-300">
                          {pendingTile.price} {cur}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={onBuy}
                        className="btn-theme-primary py-3 min-h-[48px] font-display text-sm font-bold"
                      >
                        Купить
                      </button>
                      <button
                        type="button"
                        onClick={onDecline}
                        className="btn-theme-surface py-3 min-h-[48px] inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold"
                      >
                        <Gavel className="w-3.5 h-3.5" />
                        На аукцион
                      </button>
                    </div>
                  </div>
                )}

                {gameState.phase === 'awaiting_end_turn' && (
                  <button
                    type="button"
                    onClick={onEndTurn}
                    className="btn-theme-primary w-full inline-flex items-center justify-center gap-2 py-3.5 min-h-[50px] font-display text-base font-bold"
                  >
                    <Flag className="w-4 h-4" />
                    {gameState.consecutiveDoubles > 0 && !activePlayer.inJail
                      ? 'Бросить ещё раз (Дубль!)'
                      : 'Завершить ход'}
                  </button>
                )}
              </div>
            ) : (
              <div className="py-3 px-4 theme-surface-deep text-xs theme-muted text-center">
                {activePlayer.isBot
                  ? `${activePlayer.name} обдумывает следующий шаг...`
                  : `Ожидаем действия игрока ${activePlayer.name}...`}
              </div>
            )}
          </div>

          {/* Dock Switcher: Chronicle (Default) | Players | Acquired City Deeds | Live Chat */}
          <div className="theme-surface overflow-hidden">
            <div
              className="grid grid-cols-4"
              role="tablist"
              aria-label="Разделы панели партии"
              style={{ borderBottom: '1px solid var(--t-border)' }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={dockTab === 'log'}
                data-dock-tab="log"
                onClick={() => setDockTab('log')}
                className={`py-2.5 px-1 text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                  dockTab === 'log'
                    ? 'tab-theme-active'
                    : 'theme-muted hover:text-white'
                }`}
              >
                <ScrollText className="w-3.5 h-3.5 shrink-0" />
                <span>Хроника</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={dockTab === 'players'}
                data-dock-tab="players"
                onClick={() => setDockTab('players')}
                className={`py-2.5 px-1 text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                  dockTab === 'players'
                    ? 'tab-theme-active'
                    : 'theme-muted hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>Игроки</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={dockTab === 'assets'}
                data-dock-tab="assets"
                onClick={() => setDockTab('assets')}
                className={`py-2.5 px-1 text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                  dockTab === 'assets'
                    ? 'tab-theme-active'
                    : 'theme-muted hover:text-white'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Активы{myOwnedEntries.length > 0 ? ` (${myOwnedEntries.length})` : ''}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={dockTab === 'chat'}
                data-dock-tab="chat"
                onClick={() => setDockTab('chat')}
                className={`py-2.5 px-1 text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                  dockTab === 'chat'
                    ? 'tab-theme-active'
                    : 'theme-muted hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span>Чат</span>
              </button>
            </div>

            {dockTab === 'log' ? (
              /* Match Chronicle Tab (Default on match start) */
              <div className="p-3.5 space-y-2.5" data-testid="match-chronicle-panel">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-300">
                    Хроника партии · Ход {gameState.turnNumber}
                  </span>
                  {localGamePlayer && (
                    <span className="font-mono-num text-amber-300 font-bold">
                      {localGamePlayer.money.toLocaleString('ru-RU')} {cur}
                    </span>
                  )}
                </div>

                <div
                  className={`${
                    isLandscape ? 'max-h-44' : 'max-h-[340px]'
                  } overflow-y-auto space-y-1.5 pr-1`}
                >
                  {gameState.logs.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      События партии появятся здесь после первого броска
                    </div>
                  ) : (
                    gameState.logs.slice(0, 35).map((log, idx) => (
                      <div
                        key={log.id}
                        className={`px-2.5 py-2 rounded-lg border text-xs leading-snug ${
                          log.tone === 'combo'
                            ? 'bg-cyan-950/35 border-cyan-500/35 text-cyan-200 font-medium'
                            : log.tone === 'cash'
                            ? 'bg-amber-950/25 border-amber-500/30 text-amber-200'
                            : log.tone === 'alert'
                            ? 'bg-rose-950/35 border-rose-500/35 text-rose-200'
                            : idx === 0
                            ? 'bg-[#10192D] border-slate-700/80 text-slate-100'
                            : 'bg-[#080C17] border-slate-800/80 text-slate-300'
                        }`}
                      >
                        {log.text}
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : dockTab === 'players' ? (
              <div className="p-3.5 space-y-3">
                {/* Players List with Equipped Frames, Telegram Avatars & Clickable Deed Chips */}
                <div className="space-y-2">
                  {gameState.players.map((p, idx) => {
                    const isTurn = idx === gameState.currentPlayerIndex;
                    const ownedTiles = allOwnedEntries.filter(
                      (entry) => entry.own.ownerId === p.id
                    );

                    return (
                      <div
                        key={p.id}
                        className={`p-2.5 rounded-xl border space-y-2 ${
                          p.bankrupt
                            ? 'bg-slate-950/60 border-slate-900 opacity-50'
                            : isTurn
                            ? 'bg-[#121D34] border-cyan-400/50'
                            : 'bg-[#080C17] border-slate-800/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <AvatarWithFrame
                              name={p.name}
                              avatarUrl={p.avatarUrl}
                              frameId={p.equipped.frame}
                              tokenId={p.equipped.token}
                              color={p.color}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                                {!p.isBot && connectedUserIds && (
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${
                                      connectedUserIds.includes(p.id)
                                        ? 'bg-emerald-400'
                                        : 'bg-amber-400'
                                    }`}
                                    title={
                                      connectedUserIds.includes(p.id)
                                        ? 'В сети'
                                        : 'Временно отошёл (может вернуться)'
                                    }
                                  />
                                )}
                                <span className="truncate">
                                  {p.name}
                                  {p.id === localPlayerId && ' (Вы)'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {p.bankrupt
                                  ? 'Банкрот'
                                  : `${tiles[p.position].shortName} · Активов: ${ownedTiles.length}${
                                      !p.isBot &&
                                      connectedUserIds &&
                                      !connectedUserIds.includes(p.id)
                                        ? ' · Отошёл'
                                        : ''
                                    }`}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-mono-num text-sm font-bold text-amber-300">
                              {p.money.toLocaleString('ru-RU')} {cur}
                            </div>
                            <div className="font-mono-num text-[10px] text-slate-500">
                              Кап: {calculateNetWorth(gameState, p.id).toLocaleString('ru-RU')}
                            </div>
                          </div>
                        </div>

                        {/* Clickable Mini City Deed Chips -> Open full City Deed Card */}
                        {ownedTiles.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-800/70">
                            {ownedTiles.map(({ tile, own }) => {
                              const dotColor = tile.group
                                ? DISTRICT_COLORS[tile.group].hex
                                : tile.kind === 'station'
                                ? '#38BDF8'
                                : '#A3E635';
                              return (
                                <button
                                  key={tile.id}
                                  type="button"
                                  onClick={() => setSelectedTileId(tile.id)}
                                  title={`Открыть карту города «${tile.name}»`}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 hover:border-cyan-400/60 text-[10px] text-slate-200 transition-colors ${
                                    own.mortgaged ? 'opacity-55 line-through' : ''
                                  }`}
                                >
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: dotColor }}
                                  />
                                  <span className="font-medium">{tile.shortName}</span>
                                  {own.houses > 0 && (
                                    <span className="font-mono-num text-[9px] font-bold text-emerald-300">
                                      {own.houses === 5 ? 'H★' : `${own.houses}д`}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : dockTab === 'assets' ? (
              /* Acquired City Deeds Portfolio Tab */
              <div className="p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg bg-[#070B14] border border-slate-800 p-0.5">
                    <button
                      type="button"
                      onClick={() => setAssetsFilter('mine')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        assetsFilter === 'mine'
                          ? 'tab-theme-active'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Мои ({myOwnedEntries.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssetsFilter('all')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        assetsFilter === 'all'
                          ? 'tab-theme-active'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Все купленные ({allOwnedEntries.length})
                    </button>
                  </div>
                  <span className="text-[10px] text-slate-400">
                    Клик — полная карта
                  </span>
                </div>

                {visibleOwnedEntries.length === 0 ? (
                  <div className="py-8 px-4 text-center rounded-xl bg-[#070B14] border border-slate-800/80 space-y-1.5">
                    <Briefcase className="w-6 h-6 text-slate-500 mx-auto" />
                    <div className="text-xs font-semibold text-slate-300">
                      {assetsFilter === 'mine'
                        ? 'У вас пока нет приобретённых городов'
                        : 'Пока никто не купил ни одного города'}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Покупайте города на доске — здесь появятся все карточки собственности с ценой, улучшениями и таблицей ренты.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-[380px] overflow-y-auto space-y-2 pr-1">
                    {visibleOwnedEntries.map(({ tile, own, owner }) => {
                      const stripeHex = tile.group
                        ? DISTRICT_COLORS[tile.group].hex
                        : tile.kind === 'station'
                        ? '#38BDF8'
                        : '#A3E635';
                      const rentNow = calculateRent(gameState, tile.id, 7);
                      const isMono = hasFullMonopoly(gameState, own.ownerId, tile);
                      const groupTotal = tile.group
                        ? tiles.filter((t) => t.group === tile.group).length
                        : 0;
                      const groupOwned = tile.group
                        ? tiles.filter(
                            (t) =>
                              t.group === tile.group &&
                              gameState.ownership[t.id]?.ownerId === own.ownerId
                          ).length
                        : 0;

                      return (
                        <button
                          key={tile.id}
                          type="button"
                          onClick={() => setSelectedTileId(tile.id)}
                          className={`w-full text-left rounded-xl bg-[#080C17] hover:bg-[#10192D] border border-slate-800 hover:border-cyan-400/60 overflow-hidden transition-colors ${
                            own.mortgaged ? 'opacity-65' : ''
                          }`}
                        >
                          <div
                            className="h-1.5 w-full"
                            style={{ backgroundColor: stripeHex }}
                          />
                          <div className="p-2.5 flex items-center gap-2.5">
                            {tile.photo && (
                              <CityPhotoTile
                                photo={tile.photo}
                                className="w-12 h-12 rounded-lg shrink-0 border border-slate-700/70"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-white truncate">
                                  {tile.name}
                                </span>
                                <span className="font-mono-num text-xs font-bold text-cyan-300 shrink-0">
                                  Рента {rentNow} {cur}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-slate-400">
                                <span className="truncate">
                                  Цена:{' '}
                                  <strong className="font-mono-num text-amber-300">
                                    {tile.price} {cur}
                                  </strong>
                                  {tile.houseCost ? ` · Дом: ${tile.houseCost}` : ''}
                                </span>
                                <span className="shrink-0 font-semibold">
                                  {own.mortgaged ? (
                                    <span className="text-rose-400">В залоге</span>
                                  ) : own.houses === 5 ? (
                                    <span className="text-rose-300">Отель ★</span>
                                  ) : own.houses > 0 ? (
                                    <span className="text-emerald-300">{own.houses} дом(а)</span>
                                  ) : isMono ? (
                                    <span className="text-amber-300">Монополия ×2</span>
                                  ) : groupTotal > 0 ? (
                                    <span className="text-slate-400">
                                      Квартал {groupOwned}/{groupTotal}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">Актив</span>
                                  )}
                                </span>
                              </div>
                              {assetsFilter === 'all' && owner && (
                                <div className="text-[10px] mt-0.5 truncate" style={{ color: owner.color }}>
                                  Владелец: {owner.name}
                                </div>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* Live Emoji & Message Chat */
              <div className="p-3.5 space-y-3">
                <div className="h-44 overflow-y-auto space-y-2 pr-1">
                  {chatMessages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center">
                      Отправьте сообщение или неоновый стикер из вашей коллекции
                    </div>
                  ) : (
                    chatMessages.map((msg) => (
                      <div key={msg.id} className="text-xs flex items-start gap-2">
                        <span className="font-semibold text-cyan-300 shrink-0">
                          {msg.senderName}:
                        </span>
                        <div className="text-slate-200 flex items-center gap-2 flex-wrap">
                          {msg.text && <span>{msg.text}</span>}
                          {msg.emojiId && (
                            <ChatEmojiSticker emojiId={msg.emojiId} size={36} />
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Unlocked Exclusive Chat Stickers */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {unlockedEmojis.map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      onClick={() => onSendChat(undefined, em.id)}
                      aria-label={`Отправить стикер ${em.name}`}
                      className="p-1 rounded-xl bg-[#070B14] border border-slate-800 hover:border-cyan-400 shrink-0 transition-transform active:scale-95"
                    >
                      <ChatEmojiSticker emojiId={em.id} size={34} />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onOpenHub('shop')}
                    aria-label="Купить ещё стикеры в магазине"
                    className="h-10 px-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-amber-400 text-[11px] text-amber-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    Ещё
                  </button>
                </div>

                <form onSubmit={handleChatSubmit} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Написать в чат..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    maxLength={140}
                    className="flex-1 h-10 px-3 rounded-xl bg-[#070B14] border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    aria-label="Отправить сообщение в чат"
                    className="w-10 h-10 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 flex items-center justify-center shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Official City Title Deed Card Modal (Стоимость, Улучшения, Рента, Залог) */}
      {inspectedTile && (
        <div
          className={`${
            landscapeRotated ? 'absolute' : 'fixed'
          } inset-0 z-40 bg-black/75 flex items-end sm:items-center justify-center sm:p-4`}
          role="dialog"
          aria-modal="true"
          aria-label={`Карточка города ${inspectedTile.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedTileId(null);
          }}
        >
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#0D1322] border border-slate-700 shadow-2xl">
            {/* Top District Color Ribbon */}
            <div
              className="h-2 w-full"
              style={{
                backgroundColor: inspectedTile.group
                  ? DISTRICT_COLORS[inspectedTile.group].hex
                  : inspectedTile.kind === 'station'
                  ? '#38BDF8'
                  : inspectedTile.kind === 'utility'
                  ? '#A3E635'
                  : '#64748B',
              }}
            />

            {inspectedTile.photo && (
              <CityPhotoTile photo={inspectedTile.photo} className="w-full h-36">
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D1322] via-[#0D1322]/30 to-black/35" />
                <button
                  type="button"
                  onClick={() => setSelectedTileId(null)}
                  aria-label="Закрыть карточку города"
                  className="absolute top-3 right-3 w-9 h-9 rounded-lg bg-[#070B14]/85 border border-slate-600 flex items-center justify-center text-slate-200 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
                <div className="absolute top-3 left-3 px-2 py-0.5 rounded bg-[#070B14]/85 border border-white/10 text-[10px] font-semibold text-cyan-200">
                  Карточка собственности
                </div>
                {inspectedTile.photo.landmark && (
                  <div className="absolute bottom-2.5 left-4 text-[11px] font-medium text-slate-200 drop-shadow">
                    {inspectedTile.country ? `${inspectedTile.country} · ` : ''}
                    {inspectedTile.photo.landmark}
                  </div>
                )}
              </CityPhotoTile>
            )}

            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  {inspectedTile.group ? (
                    <div
                      className="text-xs font-semibold mb-0.5"
                      style={{ color: DISTRICT_COLORS[inspectedTile.group].hex }}
                    >
                      {DISTRICT_COLORS[inspectedTile.group].name}
                      {inspectedOwner &&
                        ` · Собрано ${inspectedOwnerGroupCount}/${inspectedGroupTiles.length}`}
                    </div>
                  ) : (
                    <div className="text-xs font-semibold text-sky-300 mb-0.5">
                      {inspectedTile.kind === 'station'
                        ? 'Транспортный узел'
                        : inspectedTile.kind === 'utility'
                        ? 'Инфраструктура'
                        : 'Особая клетка'}
                    </div>
                  )}
                  <h3 className="font-display text-xl font-bold text-white">
                    {inspectedTile.name}
                  </h3>
                </div>
                {!inspectedTile.photo && (
                  <button
                    type="button"
                    onClick={() => setSelectedTileId(null)}
                    aria-label="Закрыть карточку клетки"
                    className="w-9 h-9 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-300"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {inspectedTile.price > 0 ? (
                <div className="space-y-3.5 text-xs">
                  {/* Owner Banner with Telegram Avatar */}
                  <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#070B14] border border-slate-800">
                    {inspectedOwner ? (
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarWithFrame
                          name={inspectedOwner.name}
                          avatarUrl={inspectedOwner.avatarUrl}
                          frameId={inspectedOwner.equipped.frame}
                          tokenId={inspectedOwner.equipped.token}
                          color={inspectedOwner.color}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] text-slate-400">Владелец карты</div>
                          <div className="text-xs font-bold text-white truncate">
                            {inspectedOwner.name}
                            {inspectedOwner.id === localPlayerId && ' (Вы)'}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-300">
                        Владелец: <strong className="text-emerald-300">Свободно для покупки</strong>
                      </div>
                    )}

                    <div className="text-right shrink-0">
                      {inspectedOwn?.mortgaged ? (
                        <span className="px-2 py-1 rounded-md bg-rose-500/20 border border-rose-400/40 text-rose-300 font-bold text-[11px]">
                          В залоге
                        </span>
                      ) : inspectedOwn && inspectedOwn.houses === 5 ? (
                        <span className="px-2 py-1 rounded-md bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold text-[11px]">
                          Отель ★
                        </span>
                      ) : inspectedOwn && inspectedOwn.houses > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-bold text-[11px]">
                          <Home className="w-3 h-3" />
                          {inspectedOwn.houses} дом(а)
                        </span>
                      ) : inspectedIsMonopoly ? (
                        <span className="px-2 py-1 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 font-bold text-[11px]">
                          Монополия ×2
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* 3-Column Financial Summary: Cost, Active Rent, Mortgage */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2.5 rounded-xl bg-[#070B14] border border-slate-800 text-center">
                      <div className="text-[10px] text-slate-400">Стоимость</div>
                      <div className="font-mono-num text-sm font-bold text-amber-300 mt-0.5">
                        {inspectedTile.price} {cur}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#070B14] border border-slate-800 text-center">
                      <div className="text-[10px] text-slate-400">
                        {inspectedOwn ? 'Текущая рента' : 'Базовая рента'}
                      </div>
                      <div className="font-mono-num text-sm font-bold text-cyan-300 mt-0.5">
                        {inspectedOwn
                          ? `${calculateRent(gameState, inspectedTile.id, 7)} ${cur}`
                          : inspectedTile.kind === 'station'
                          ? `${Math.round(250 * gameState.rentMultiplier)} ${cur}`
                          : inspectedTile.kind === 'utility'
                          ? '×40 куб.'
                          : `${Math.round((inspectedTile.rents?.[0] ?? 0) * gameState.rentMultiplier)} ${cur}`}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#070B14] border border-slate-800 text-center">
                      <div className="text-[10px] text-slate-400">Залог / Выкуп</div>
                      <div className="font-mono-num text-xs font-bold text-slate-200 mt-1">
                        {Math.floor(inspectedTile.price * 0.5)} / {Math.floor(inspectedTile.price * 0.55)}
                      </div>
                    </div>
                  </div>

                  {/* Full Rent & Upgrades Schedule for Properties */}
                  {inspectedTile.rents && inspectedTile.kind === 'property' && (
                    <div className="rounded-xl bg-[#070B14] border border-slate-800 p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 pb-1 border-b border-slate-800/80">
                        <span>Шкала ренты и улучшений</span>
                        <span className="font-mono-num text-amber-300">
                          Улучшение: {inspectedTile.houseCost} {cur}
                        </span>
                      </div>

                      {/* Base Rent row */}
                      <div
                        className={`flex justify-between items-center px-2 py-1 rounded-md font-mono-num ${
                          inspectedOwn && !inspectedOwn.mortgaged && inspectedOwn.houses === 0 && !inspectedIsMonopoly
                            ? 'bg-cyan-400/15 text-cyan-200 font-bold'
                            : 'text-slate-300'
                        }`}
                      >
                        <span>Базовая рента (без домов)</span>
                        <span>
                          {Math.round(inspectedTile.rents[0] * gameState.rentMultiplier)} {cur}
                        </span>
                      </div>

                      {/* Full Monopoly 2x Rent row */}
                      <div
                        className={`flex justify-between items-center px-2 py-1 rounded-md font-mono-num ${
                          inspectedOwn && !inspectedOwn.mortgaged && inspectedOwn.houses === 0 && inspectedIsMonopoly
                            ? 'bg-amber-400/15 text-amber-200 font-bold'
                            : 'text-slate-300'
                        }`}
                      >
                        <span>Полный квартал (Монополия ×2)</span>
                        <span>
                          {Math.round(inspectedTile.rents[0] * 2 * gameState.rentMultiplier)} {cur}
                        </span>
                      </div>

                      {/* 1..4 Houses & Hotel rows */}
                      {inspectedTile.rents.slice(1).map((r, idx) => {
                        const lvl = idx + 1;
                        const activeLvl =
                          inspectedOwn && !inspectedOwn.mortgaged && inspectedOwn.houses === lvl;
                        return (
                          <div
                            key={lvl}
                            className={`flex justify-between items-center px-2 py-1 rounded-md font-mono-num ${
                              activeLvl
                                ? 'bg-cyan-400/15 text-cyan-200 font-bold'
                                : 'text-slate-300'
                            }`}
                          >
                            <span>
                              {lvl === 5
                                ? 'Отель (5-й уровень)'
                                : `${lvl} ${lvl === 1 ? 'дом' : 'дома'}`}
                            </span>
                            <span>
                              {Math.round(r * gameState.rentMultiplier)} {cur}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Full Rent Schedule for Stations */}
                  {inspectedTile.kind === 'station' && (
                    <div className="rounded-xl bg-[#070B14] border border-slate-800 p-3 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-300 pb-1 border-b border-slate-800/80">
                        Шкала ренты транспортных узлов
                      </div>
                      {[1, 2, 3, 4].map((count) => {
                        const rentVal = Math.round(
                          250 * Math.pow(2, count - 1) * gameState.rentMultiplier
                        );
                        const isActiveTier = inspectedOwnerStationCount === count;
                        return (
                          <div
                            key={count}
                            className={`flex justify-between items-center px-2 py-1 rounded-md font-mono-num ${
                              isActiveTier
                                ? 'bg-cyan-400/15 text-cyan-200 font-bold'
                                : 'text-slate-300'
                            }`}
                          >
                            <span>
                              Если у владельца {count} {count === 1 ? 'станция' : 'станции'}
                            </span>
                            <span>
                              {rentVal} {cur}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Full Rent Schedule for Utilities */}
                  {inspectedTile.kind === 'utility' && (
                    <div className="rounded-xl bg-[#070B14] border border-slate-800 p-3 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-300 pb-1 border-b border-slate-800/80">
                        Тариф коммунальной инфраструктуры
                      </div>
                      <div
                        className={`flex justify-between px-2 py-1 rounded-md font-mono-num ${
                          inspectedOwnerUtilityCount === 1
                            ? 'bg-cyan-400/15 text-cyan-200 font-bold'
                            : 'text-slate-300'
                        }`}
                      >
                        <span>1 предприятие у владельца</span>
                        <span>Кубики × {Math.round(40 * gameState.rentMultiplier)}</span>
                      </div>
                      <div
                        className={`flex justify-between px-2 py-1 rounded-md font-mono-num ${
                          inspectedOwnerUtilityCount >= 2
                            ? 'bg-cyan-400/15 text-cyan-200 font-bold'
                            : 'text-slate-300'
                        }`}
                      >
                        <span>Оба предприятия у владельца</span>
                        <span>Кубики × {Math.round(100 * gameState.rentMultiplier)}</span>
                      </div>
                    </div>
                  )}

                  {/* Owner Action Controls: Build House/Hotel + Mortgage/Redeem */}
                  {inspectedOwn?.ownerId === localPlayerId && (
                    <div className="space-y-2 pt-1">
                      <div className="flex gap-2">
                        {inspectedTile.kind === 'property' && inspectedTile.houseCost && (
                          <button
                            type="button"
                            disabled={!canBuildOnInspected}
                            onClick={() => onBuildHouse(inspectedTile.id)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 min-h-[44px] rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold"
                          >
                            <Building2 className="w-4 h-4 shrink-0" />
                            <span>
                              {inspectedOwn.houses === 4
                                ? `Отель (${inspectedTile.houseCost})`
                                : `Улучшить (${inspectedTile.houseCost})`}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!canToggleMortgageOnInspected}
                          onClick={() => onToggleMortgage(inspectedTile.id)}
                          className="flex-1 py-2.5 px-3 min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 font-semibold"
                        >
                          {inspectedOwn.mortgaged
                            ? `Выкупить (-${Math.floor(inspectedTile.price * 0.55)})`
                            : `Заложить (+${Math.floor(inspectedTile.price * 0.5)})`}
                        </button>
                      </div>
                      {buildDisabledReason && (
                        <div className="text-[11px] text-slate-400 text-center">
                          {buildDisabledReason}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-300 leading-relaxed">
                  {inspectedTile.kind === 'corner_go' &&
                    `Проходя Старт, вы получаете +${gameState.goSalary} ${cur}. Точная остановка даёт ещё +500 ${cur}.`}
                  {inspectedTile.kind === 'corner_parking' &&
                    `Все штрафы и налоги копятся здесь. Текущий фонд: ${gameState.parkingPool} ${cur}.`}
                  {inspectedTile.kind === 'corner_jail' &&
                    `Тюрьма. Выйдите по дублю, оплатите залог ${JAIL_BAIL} ${cur} или используйте пропуск.`}
                  {inspectedTile.kind === 'corner_goto_jail' &&
                    'Мгновенная отправка в Тюрьму без бонуса старта.'}
                  {inspectedTile.kind === 'chance' &&
                    'Вытяните неожиданную карту «Шанс» с бонусами, перелётом или испытанием.'}
                  {inspectedTile.kind === 'treasury' &&
                    'Казна Общего Бота: дивиденды, бонусы или налоги экосистемы.'}
                  {inspectedTile.kind === 'tax' &&
                    `Налог: ${inspectedTile.taxAmount} ${cur} отправляются в фонд Бонус-Зоны.`}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
