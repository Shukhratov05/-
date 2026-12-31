import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CoachTipCard, useCoachTips, type CoachTipId } from './CoachTips';
import {
  AlertTriangle,
  ArrowLeftRight,
  Briefcase,
  Building2,
  Check,
  Coins,
  Dices,
  Flag,
  Gavel,
  Home,
  Landmark,
  List,
  Lock,
  FastForward,
  LogOut,
  MessageSquare,
  MinusCircle,
  RotateCcw,
  ScrollText,
  Send,
  ShoppingBag,
  SmilePlus,
  Sparkles,
  Timer,
  Trophy,
  UserX,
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
} from '../game/catalog';
import {
  calculateNetWorth,
  calculateRent,
  getPlayerActionHints,
  hasFullMonopoly,
  type ProposeTradeInput,
  getBuildBlockReason,
  getSellBlockReason,
  groupHasBuildings,
  canManageAssetsNow,
} from '../game/monopolyEngine';
import type {
  ChatMessage,
  EventCard,
  MonopolyGameState,
  PlayerProfile,
  RareComboInfo,
  ShellState,
  TradeOffer,
} from '../game/types';
import { getUiTheme, seatInk } from '../game/themes';
import {
  AvatarWithFrame,
  ChatEmojiSticker,
  NeonDiceFace,
  ScreenRotateIcon,
  TokenSprite,
  getArenaBackgroundClass,
} from './IconsAndSprites';
import { CityPhotoTile } from './CityPhotoTile';
import type { HubTab } from './HubOverlay';
import { BoardViewMode, MonopolyBoard } from './MonopolyBoard';
import { boardSkin2D, tileAccent } from './Board2D';
import { PhoneBoard2D } from './PhoneBoard2D';
import { PhoneStreetsSheet } from './PhoneStreetsSheet';
import {
  PropertyQuickActionModal,
  QuickPropertyActionKind,
} from './PropertyQuickActionModal';
import { RareComboOverlay } from './RareComboOverlay';
import { GameOverModal, PauseModal } from './StatusModals';
import { TradeModal } from './TradeModal';
import { CustomBid, DecisionHint, TradeOutlookHint } from './ProHints';

interface RollToastData {
  id: number;
  playerName: string;
  dice: [number, number];
  diceSkinId: string;
  tileName: string;
  card: EventCard | null;
}

/** Pause before an idle turn ends by itself. */
const AUTO_END_TURN_MS = 2600;

export function GameArena({
  gameState,
  profile,
  localPlayerId,
  rollingAnim,
  muted,
  chatMessages,
  roomCode,
  isHost = false,
  connectedUserIds,
  activeCombo,
  onDismissCombo,
  shellState,
  canFinishEarly,
  canRestart,
  onResumePause,
  onFinishEarly,
  onRestartMatch,
  onExitToTitle,
  onKickMember,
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
  onBuildRound,
  onSellHouse,
  onToggleMortgage,
  onDeclareBankruptcy,
  onCancelPurchase,
  onProposeTrade,
  onAcceptTrade,
  onDeclineTrade,
  onEndTurn,
  botsFast,
  onToggleBotsFast,
  onSendChat,
}: {
  gameState: MonopolyGameState;
  profile: PlayerProfile;
  localPlayerId: string;
  rollingAnim: boolean;
  muted: boolean;
  chatMessages: ChatMessage[];
  roomCode?: string | null;
  isHost?: boolean;
  connectedUserIds?: string[];
  activeCombo: RareComboInfo | null;
  onDismissCombo: () => void;
  shellState: ShellState;
  canFinishEarly: boolean;
  canRestart: boolean;
  onResumePause: () => void;
  onFinishEarly: () => void;
  onRestartMatch: () => void;
  onExitToTitle: () => void;
  onKickMember?: (userId: string) => void;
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
  onBuildRound?: (tileId: number) => void;
  onSellHouse: (tileId: number) => void;
  onToggleMortgage: (tileId: number) => void;
  onDeclareBankruptcy: () => void;
  /** Call off a purchase made on credit (street goes to auction). */
  onCancelPurchase?: () => void;
  onProposeTrade: (input: Omit<ProposeTradeInput, 'fromPlayerId'>) => void;
  onAcceptTrade: () => void;
  onDeclineTrade: () => void;
  onEndTurn: () => void;
  /** Bot matches only: bots act faster. */
  botsFast?: boolean;
  onToggleBotsFast?: () => void;
  onSendChat: (text?: string, emojiId?: string) => void;
}) {
  // The board view the player chose last is kept for the next match
  const [viewMode, setViewModeState] = useState<BoardViewMode>(() => {
    try {
      const saved = localStorage.getItem('neon_board_view');
      return saved === 'map' || saved === 'track' ? saved : '3d';
    } catch {
      return '3d';
    }
  });
  const setViewMode = useCallback((mode: BoardViewMode) => {
    setViewModeState(mode);
    try {
      localStorage.setItem('neon_board_view', mode);
    } catch {
      // private mode: the choice lasts for this match only
    }
  }, []);
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [streetsOpen, setStreetsOpen] = useState(false);
  const [selectedTileId, setSelectedTileId] = useState<number | null>(null);
  const [dockTab, setDockTab] = useState<'log' | 'players' | 'assets' | 'chat'>('log');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickActionModal, setQuickActionModal] = useState<QuickPropertyActionKind>(null);
  const [tradeModalOpen, setTradeModalOpen] = useState(false);
  const [ownBidOpen, setOwnBidOpen] = useState(false);
  const [counterOfferTarget, setCounterOfferTarget] = useState<TradeOffer | null>(null);
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState<
    Array<{ id: string; senderName: string; emojiId: string; slot: number }>
  >([]);
  const [cashDeltas, setCashDeltas] = useState<
    Array<{ id: string; playerId: string; amount: number }>
  >([]);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [assetsFilter, setAssetsFilter] = useState<'mine' | 'all'>('mine');
  const [chatInput, setChatInput] = useState('');
  const [orientationMode, setOrientationMode] = useState<'portrait' | 'landscape'>('portrait');
  const [rollToast, setRollToast] = useState<RollToastData | null>(null);
  // short explanation when a dimmed dock button is tapped
  const [dockHint, setDockHint] = useState<string | null>(null);
  useEffect(() => {
    if (!dockHint) return;
    const t = window.setTimeout(() => setDockHint(null), 2600);
    return () => clearTimeout(t);
  }, [dockHint]);
  const lastSeenRollSeqRef = useRef<number>(gameState.lastDiceRollSeq ?? 0);
  const prevBalancesRef = useRef<Record<string, number>>({});
  const prevMatchIdRef = useRef<string>(gameState.id);
  const seenChatIdsRef = useRef<Set<string>>(new Set(chatMessages.map((m) => m.id)));
  const reactionSlotRef = useRef<number>(0);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  // Reset dock to Chronicle ("Хроника") by default whenever a new match starts
  useEffect(() => {
    setDockTab('log');
    setDrawerOpen(false);
    setQuickActionModal(null);
    setStreetsOpen(false);
    setTradeModalOpen(false);
    setCounterOfferTarget(null);
    setReactionPickerOpen(false);
    setCashDeltas([]);
    lastSeenRollSeqRef.current = gameState.lastDiceRollSeq ?? 0;
    prevMatchIdRef.current = gameState.id;
    prevBalancesRef.current = Object.fromEntries(
      gameState.players.map((p) => [p.id, p.money])
    );
  }, [gameState.id]);

  // Live Turn Countdown synced to server turnDeadlineAt
  useEffect(() => {
    const deadline = gameState.turnDeadlineAt;
    if (!deadline || gameState.phase === 'game_over') {
      setSecondsLeft(null);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    update();
    const interval = setInterval(update, 500);
    return () => clearInterval(interval);
  }, [gameState.turnDeadlineAt, gameState.phase]);

  // Detect player cash balance changes and spawn floating +X / -X animations
  useEffect(() => {
    if (prevMatchIdRef.current !== gameState.id) {
      prevMatchIdRef.current = gameState.id;
      prevBalancesRef.current = Object.fromEntries(
        gameState.players.map((p) => [p.id, p.money])
      );
      return;
    }
    const spawned: Array<{ id: string; playerId: string; amount: number }> = [];
    for (const p of gameState.players) {
      const prevMoney = prevBalancesRef.current[p.id];
      if (prevMoney !== undefined && prevMoney !== p.money) {
        spawned.push({
          id: `cd_${p.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          playerId: p.id,
          amount: p.money - prevMoney,
        });
      }
      prevBalancesRef.current[p.id] = p.money;
    }
    if (spawned.length > 0) {
      setCashDeltas((prev) => [...prev.slice(-8), ...spawned]);
      const ids = new Set(spawned.map((s) => s.id));
      const t = setTimeout(() => {
        setCashDeltas((prev) => prev.filter((item) => !ids.has(item.id)));
      }, 1600);
      return () => clearTimeout(t);
    }
  }, [gameState.players, gameState.id]);

  // Spawn floating animated reaction stickers directly over the board when any player sends an emoji
  useEffect(() => {
    const newlyArrived: Array<{ id: string; senderName: string; emojiId: string; slot: number }> =
      [];
    for (const msg of chatMessages) {
      if (seenChatIdsRef.current.has(msg.id)) continue;
      seenChatIdsRef.current.add(msg.id);
      if (msg.emojiId) {
        const slot = reactionSlotRef.current % 3;
        reactionSlotRef.current += 1;
        newlyArrived.push({
          id: `rx_${msg.id}`,
          senderName: msg.senderName,
          emojiId: msg.emojiId,
          slot,
        });
      }
    }
    if (newlyArrived.length > 0) {
      setFloatingReactions((prev) => [...prev.slice(-4), ...newlyArrived]);
      const ids = new Set(newlyArrived.map((r) => r.id));
      setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((item) => !ids.has(item.id)));
      }, 3200);
    }
  }, [chatMessages]);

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

  // A phone held sideways (wide and short) gets the landscape layout on its own
  const isPhoneLandscape = viewport.w > viewport.h && viewport.h < 560;
  const isLandscape = orientationMode === 'landscape' || isPhoneLandscape;
  /** A phone held upright in the 2D view has a screen of its own. */
  const phone2D = !isLandscape && viewport.w < 640 && viewMode === 'map';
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

  const tiles = getBoardTiles(gameState.editionId);
  const edition = getEdition(gameState.editionId);
  const cur = gameState.currencySymbol || edition.currencySymbol;
  const activePlayer = gameState.players[gameState.currentPlayerIndex];
  const isMyTurn = activePlayer?.id === localPlayerId && !activePlayer.isBot;
  const activeDiceSkin = activePlayer?.equipped.dice || profile.equipped.dice;
  const pendingTile =
    gameState.pendingTileId !== null ? tiles[gameState.pendingTileId] : null;

  // Show an upright in-arena dice roll & Chance/Treasury card popup on each roll
  useEffect(() => {
    const seq = gameState.lastDiceRollSeq ?? 0;
    if (seq === 0 || seq === lastSeenRollSeqRef.current || !gameState.lastDice) return;
    lastSeenRollSeqRef.current = seq;
    // If a rare combo banner is already shown, let RareComboOverlay take priority unless a card was drawn
    if (gameState.lastCombo && !gameState.lastCard) return;

    const mover = gameState.players[gameState.currentPlayerIndex];
    const landedTile = mover ? tiles[mover.position] : null;
    setRollToast({
      id: seq,
      playerName: mover?.name || 'Игрок',
      dice: gameState.lastDice,
      diceSkinId: mover?.equipped.dice || profile.equipped.dice,
      tileName: landedTile?.name || '',
      card: gameState.lastCard,
    });
  }, [
    gameState.lastDiceRollSeq,
    gameState.lastDice,
    gameState.lastCard,
    gameState.lastCombo,
    gameState.currentPlayerIndex,
    gameState.players,
    profile.equipped.dice,
    tiles,
  ]);

  useEffect(() => {
    if (!rollToast) return;
    const ms = rollToast.card ? 3000 : 1500;
    const t = setTimeout(() => setRollToast(null), ms);
    return () => clearTimeout(t);
  }, [rollToast]);

  // The banner belongs to the roll: gone as soon as the turn passes on
  useEffect(() => {
    setRollToast(null);
  }, [gameState.currentPlayerIndex]);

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

  // Owned city deeds & quick action availability flags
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

  const myCash = localGamePlayer?.money ?? 0;
  const isDebtRecovery =
    gameState.phase === 'awaiting_debt' && gameState.debtorId === localPlayerId;
  const pendingTrade = gameState.pendingTrade ?? null;
  const hasIncomingTrade = Boolean(
    pendingTrade && pendingTrade.toPlayerId === localPlayerId
  );
  const hasOutgoingTrade = Boolean(
    pendingTrade && pendingTrade.fromPlayerId === localPlayerId
  );
  const canOpenTrade = Boolean(
    localGamePlayer &&
      !localGamePlayer.bankrupt &&
      gameState.phase !== 'game_over' &&
      gameState.phase !== 'awaiting_auction' &&
      gameState.players.filter((p) => !p.bankrupt && p.id !== localPlayerId).length > 0
  );

  const actionHints = getPlayerActionHints(gameState, localPlayerId);
  // Streets may be managed between turns too (board-game rule), not only on one's own turn
  const assetsOpen = canManageAssetsNow(gameState, localPlayerId);
  const canBuildAny = assetsOpen && !isDebtRecovery && actionHints.buildableTileIds.length > 0;
  const canMortgageAny = assetsOpen && actionHints.mortgageableTileIds.length > 0;
  const canRedeemAny = assetsOpen && !isDebtRecovery && actionHints.redeemableTileIds.length > 0;
  const canSellHouseAny = assetsOpen && actionHints.sellableHouseTileIds.length > 0;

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
    assetsOpen &&
      inspectedTile &&
      inspectedOwn &&
      inspectedOwn.ownerId === localPlayerId &&
      !getBuildBlockReason(gameState, inspectedTile.id, localPlayerId)
  );

  const buildDisabledReason = (() => {
    if (!inspectedTile || inspectedTile.kind !== 'property' || !inspectedOwn) return null;
    if (inspectedOwn.ownerId !== localPlayerId) return null;
    if (
      inspectedOwn.houses < 5 &&
      !inspectedOwn.mortgaged &&
      !hasFullMonopoly(gameState, localPlayerId, inspectedTile)
    ) {
      return `Соберите весь квартал (${inspectedOwnerGroupCount}/${inspectedGroupTiles.length}), чтобы строить дома`;
    }
    const reason = getBuildBlockReason(gameState, inspectedTile.id, localPlayerId);
    if (reason) return reason;
    if (!assetsOpen) return 'Сейчас строить нельзя (аукцион или чужой долг)';
    return null;
  })();

  const canToggleMortgageOnInspected = Boolean(
    assetsOpen &&
      inspectedTile &&
      inspectedOwn &&
      inspectedOwn.ownerId === localPlayerId &&
      (!inspectedOwn.mortgaged
        ? !groupHasBuildings(gameState, inspectedTile.id)
        : !isDebtRecovery && myCash >= Math.floor(inspectedTile.price * 0.55))
  );
  const canSellHouseOnInspected = Boolean(
    assetsOpen &&
      inspectedTile &&
      inspectedTile.kind === 'property' &&
      inspectedTile.houseCost &&
      inspectedOwn &&
      inspectedOwn.ownerId === localPlayerId &&
      !getSellBlockReason(gameState, inspectedTile.id, localPlayerId)
  );

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput.trim());
    setChatInput('');
  };

  const openDrawerToTab = (tab: 'log' | 'players' | 'assets' | 'chat') => {
    setDockTab(tab);
    setDrawerOpen(true);
  };

  const uiTheme = getUiTheme(profile.equipped.theme);
  const arenaBgStyle: React.CSSProperties = getArenaBackgroundClass(
    profile.equipped.background
  );

  const containerClassName = landscapeRotated
    ? 'fixed top-1/2 left-1/2 z-20 flex flex-col overflow-hidden'
    : isLandscape
    ? 'h-dvh w-full flex flex-col overflow-hidden'
    : 'min-h-dvh w-full flex flex-col';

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

  const latestLog = gameState.logs[0];
  const turnTitle =
    gameState.phase === 'awaiting_auction'
      ? 'Аукцион'
      : gameState.phase === 'awaiting_debt'
      ? 'Долг'
      : gameState.phase === 'awaiting_roll'
      ? activePlayer?.inJail
        ? 'В тюрьме'
        : gameState.consecutiveDoubles > 0
        ? 'Дубль, бросок ещё раз'
        : 'Бросок кубиков'
      : gameState.phase === 'awaiting_buy'
      ? 'Покупка'
      : gameState.phase === 'game_over'
      ? 'Игра окончена'
      : 'Завершение хода';

  // Shared 4-tab Panel Content (Chronicle [Default] | Players | Assets | Chat)
  const renderDockTabsContent = (compact = false) => (
    <div className="theme-surface overflow-hidden flex flex-col">
      <div
        className="grid grid-cols-4 shrink-0"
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
            dockTab === 'log' ? 'tab-theme-active' : 'theme-muted hover:text-white'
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
            dockTab === 'players' ? 'tab-theme-active' : 'theme-muted hover:text-white'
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
            dockTab === 'assets' ? 'tab-theme-active' : 'theme-muted hover:text-white'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5 shrink-0" />
          <span>Активы{myOwnedEntries.length > 0 ? ` (${myOwnedEntries.length})` : ''}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={dockTab === 'chat'}
          data-dock-tab="chat"
          onClick={() => setDockTab('chat')}
          className={`py-2.5 px-1 text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
            dockTab === 'chat' ? 'tab-theme-active' : 'theme-muted hover:text-white'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
          <span>Чат</span>
        </button>
      </div>

      {dockTab === 'log' ? (
        <div className="p-3 space-y-2" data-testid="match-chronicle-panel">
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
              compact ? 'max-h-[45vh]' : 'max-h-[340px]'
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
                      ? 'bg-[var(--t-surface-elev)] border-slate-700/80 text-slate-100'
                      : 'bg-[var(--t-surface-deep)] border-slate-800/80 text-slate-300'
                  }`}
                >
                  {log.text}
                </div>
              ))
            )}
          </div>
        </div>
      ) : dockTab === 'players' ? (
        <div className={`p-3 space-y-2 ${compact ? 'max-h-[52vh] overflow-y-auto' : ''}`}>
          {gameState.players.map((p, idx) => {
            const isTurn = idx === gameState.currentPlayerIndex;
            const ownedTiles = allOwnedEntries.filter((e) => e.own.ownerId === p.id);
            return (
              <div
                key={p.id}
                className={`p-2.5 rounded-xl border space-y-2 ${
                  p.bankrupt
                    ? 'bg-slate-950/60 border-slate-900 opacity-50'
                    : isTurn
                    ? 'bg-[var(--t-surface-elev)] border-[var(--t-accent)]'
                    : 'bg-[var(--t-surface-deep)] border-slate-800/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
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
                          : `${tiles[p.position].shortName} · Активов: ${ownedTiles.length}`}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="font-mono-num text-sm font-bold text-amber-300">
                        {p.money.toLocaleString('ru-RU')} {cur}
                      </div>
                      <div className="font-mono-num text-[10px] text-slate-500">
                        Кап: {calculateNetWorth(gameState, p.id).toLocaleString('ru-RU')}
                      </div>
                    </div>
                    {isHost && onKickMember && p.id !== localPlayerId && !p.bankrupt && (
                      <button
                        type="button"
                        onClick={() => onKickMember(p.id)}
                        aria-label={`Исключить ${p.name} из комнаты`}
                        title={`Кикнуть ${p.name}`}
                        className="w-8 h-8 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 flex items-center justify-center"
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {ownedTiles.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-800/70">
                    {ownedTiles.map(({ tile, own }) => {
                      const dotColor = tileAccent(tile);
                      return (
                        <button
                          key={tile.id}
                          type="button"
                          onClick={() => {
                            setDrawerOpen(false);
                            setSelectedTileId(tile.id);
                          }}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-[10px] text-slate-200 ${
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
      ) : dockTab === 'assets' ? (
        <div className="p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-[var(--t-surface-deep)] border border-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setAssetsFilter('mine')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                  assetsFilter === 'mine' ? 'tab-theme-active' : 'text-slate-400 hover:text-white'
                }`}
              >
                Мои ({myOwnedEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setAssetsFilter('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                  assetsFilter === 'all' ? 'tab-theme-active' : 'text-slate-400 hover:text-white'
                }`}
              >
                Все ({allOwnedEntries.length})
              </button>
            </div>
            <span className="text-[10px] text-slate-400">Клик — карта</span>
          </div>
          {visibleOwnedEntries.length === 0 ? (
            <div className="py-6 px-3 text-center rounded-xl bg-[var(--t-surface-deep)] border border-slate-800/80 text-xs text-slate-400">
              {assetsFilter === 'mine'
                ? 'У вас пока нет приобретённых городов'
                : 'Пока никто не купил ни одного города'}
            </div>
          ) : (
            <div className={`${compact ? 'max-h-[42vh]' : 'max-h-[360px]'} overflow-y-auto space-y-2 pr-1`}>
              {visibleOwnedEntries.map(({ tile, own, owner }) => {
                const stripeHex = tileAccent(tile);
                const rentNow = calculateRent(gameState, tile.id, 7);
                return (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      setSelectedTileId(tile.id);
                    }}
                    className={`w-full text-left rounded-xl bg-[var(--t-surface-deep)] hover:bg-[var(--t-surface-elev)] border border-slate-800 hover:border-cyan-400/60 overflow-hidden ${
                      own.mortgaged ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="h-1.5 w-full" style={{ backgroundColor: stripeHex }} />
                    <div className="p-2.5 flex items-center gap-2.5">
                      {tile.photo && (
                        <CityPhotoTile
                          photo={tile.photo}
                          className="w-10 h-10 rounded-lg shrink-0 border border-slate-700/70"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                            <span className="truncate">{tile.name}</span>
                            {tile.group && (() => {
                              const prog = actionHints.colorGroupProgress[tile.group];
                              if (!prog || own.ownerId !== localPlayerId) return null;
                              return (
                                <span
                                  className={`text-[9px] font-mono-num font-bold px-1 rounded shrink-0 ${
                                    prog.isMonopoly
                                      ? 'bg-amber-400/20 text-amber-300'
                                      : 'bg-white/5 text-slate-400'
                                  }`}
                                >
                                  {prog.isMonopoly ? `★ ${prog.owned}/${prog.total}` : `${prog.owned}/${prog.total}`}
                                </span>
                              );
                            })()}
                          </span>
                          <span className="font-mono-num text-xs font-bold text-cyan-300 shrink-0">
                            {rentNow} {cur}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center justify-between mt-0.5">
                          <span>
                            Цена <strong className="font-mono-num text-amber-300">{tile.price}</strong>
                          </span>
                          <span>
                            {own.mortgaged
                              ? 'В залоге'
                              : own.houses === 5
                              ? 'Отель ★'
                              : own.houses > 0
                              ? `${own.houses}д`
                              : owner && assetsFilter === 'all'
                              ? owner.name
                              : 'Актив'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="p-3 space-y-2.5">
          <div className={`${compact ? 'h-36' : 'h-44'} overflow-y-auto space-y-2 pr-1`}>
            {chatMessages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center">
                Отправьте сообщение или стикер из вашей коллекции
              </div>
            ) : (
              chatMessages.map((msg) => (
                <div key={msg.id} className="text-xs flex items-start gap-2">
                  <span className="font-semibold text-cyan-300 shrink-0">{msg.senderName}:</span>
                  <div className="text-slate-200 flex items-center gap-2 flex-wrap">
                    {msg.text && <span>{msg.text}</span>}
                    {msg.emojiId && <ChatEmojiSticker emojiId={msg.emojiId} size={32} />}
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {unlockedEmojis.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => onSendChat(undefined, em.id)}
                aria-label={`Отправить стикер ${em.name}`}
                className="p-1 rounded-xl bg-[var(--t-surface-deep)] border border-slate-800 hover:border-cyan-400 shrink-0"
              >
                <ChatEmojiSticker emojiId={em.id} size={30} />
              </button>
            ))}
          </div>
          <form onSubmit={handleChatSubmit} className="flex gap-2">
            <input
              type="text"
              placeholder="Написать в чат..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              maxLength={140}
              className="flex-1 h-9 px-3 rounded-xl bg-[var(--t-surface-deep)] border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              aria-label="Отправить сообщение в чат"
              className="w-9 h-9 rounded-xl btn-theme-primary flex items-center justify-center shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );

  // Compact live AFK countdown badge shown alongside turn CTA when timer is enabled
  const renderTimerBadge = () => {
    if (secondsLeft === null || gameState.phase === 'game_over') return null;
    const isUrgent = secondsLeft <= 10;
    const isWarn = secondsLeft <= 20;
    return (
      <span
        data-testid="turn-timer-badge"
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-mono-num text-[11px] font-bold border shrink-0 whitespace-nowrap ${
          isUrgent
            ? 'bg-rose-500/25 border-rose-400 text-rose-200 animate-pulse'
            : isWarn
            ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
            : 'theme-surface-deep border-white/15 theme-muted'
        }`}
      >
        <Timer className="w-3 h-3" />
        {secondsLeft}с
      </span>
    );
  };

  // Contextual Turn Action CTA Block (used cleanly in portrait, desktop sidebar, and landscape center dock)
  // Auto end of turn: when the player has nothing left to decide (no build
  // possible, no trade or card open), the turn ends by itself after a short
  // pause, as in mobile Monopoly. "Готово" still ends it at once.
  const canBuildSomewhere =
    isMyTurn &&
    gameState.phase === 'awaiting_end_turn' &&
    Object.keys(gameState.ownership).some((id) => !getBuildBlockReason(gameState, Number(id), localPlayerId));
  const autoEndTurn =
    isMyTurn &&
    gameState.phase === 'awaiting_end_turn' &&
    !rollingAnim &&
    !gameState.pendingTrade &&
    !tradeModalOpen &&
    !quickActionModal &&
    !phoneBusy &&
    !streetsOpen &&
    !drawerOpen &&
    selectedTileId === null &&
    !canBuildSomewhere;
  const onEndTurnRef = useRef(onEndTurn);
  onEndTurnRef.current = onEndTurn;
  useEffect(() => {
    if (!autoEndTurn) return;
    const t = setTimeout(() => onEndTurnRef.current(), AUTO_END_TURN_MS);
    return () => clearTimeout(t);
  }, [autoEndTurn, gameState.turnNumber, gameState.currentPlayerIndex, gameState.lastDiceRollSeq]);

  // One-time tips for new players, by situation (see CoachTips.tsx)
  const coach = useCoachTips();
  const coachMe = gameState.players.find((p) => p.id === localPlayerId);
  const coachWants: CoachTipId[] = [];
  if (shellState === 'playing' && coachMe && !coachMe.bankrupt && gameState.phase !== 'game_over') {
    if (gameState.phase === 'awaiting_debt' && gameState.debtorId === localPlayerId) coachWants.push('debt');
    if (isMyTurn && gameState.phase === 'awaiting_buy') coachWants.push('buy');
    if (gameState.phase === 'awaiting_auction' && auctionTurnBidderId === localPlayerId) coachWants.push('auction');
    if (isMyTurn && gameState.phase === 'awaiting_roll' && coachMe.inJail) coachWants.push('jail');
    if (isMyTurn && gameState.phase === 'awaiting_end_turn' && canBuildSomewhere) coachWants.push('build');
    if (isMyTurn && gameState.phase === 'awaiting_roll' && !coachMe.inJail) {
      coachWants.push('roll');
      const ownsStreet = Object.values(gameState.ownership).some((o) => o.ownerId === localPlayerId);
      if (ownsStreet && gameState.turnNumber >= 3) coachWants.push('trade');
    }
    if (isMyTurn && gameState.phase === 'awaiting_end_turn' && !canBuildSomewhere) coachWants.push('end_turn');
  }
  const [coachTip, setCoachTip] = useState<CoachTipId | null>(null);
  // Phone turn panel height, measured, so the board above it never pushes it under the bottom menu
  const turnPanelRef = useRef<HTMLDivElement | null>(null);
  const [turnPanelPx, setTurnPanelPx] = useState(0);
  useEffect(() => {
    const el = turnPanelRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const h = Math.round(el.getBoundingClientRect().height);
      setTurnPanelPx((prev) => (Math.abs(prev - h) > 2 ? h : prev));
    });
    ro.observe(el);
    return () => ro.disconnect();
  });
  // Upright phones and desktop: the tip is part of the turn panel, not a layer over the board
  const coachInline = !isLandscape;
  const coachShownRef = useRef({ matchId: gameState.id, count: 0 });
  const dismissCoachTip = useCallback(() => setCoachTip(null), []);
  const coachWantsKey = coachWants.join(',');
  useEffect(() => {
    // keep the shown tip while its situation lasts; otherwise show the next new one
    if (coachTip && coachWants.includes(coachTip)) return;
    // at most 3 tips per match, so the first game is not a lecture
    const perMatch = coachShownRef.current;
    if (perMatch.matchId !== gameState.id) {
      perMatch.matchId = gameState.id;
      perMatch.count = 0;
    }
    const next = perMatch.count < 3 ? coachWants.find((id) => coach.isPending(id)) ?? null : null;
    setCoachTip(next);
    if (next) {
      coach.markSeen(next);
      perMatch.count += 1;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coachWantsKey]);

  const renderPrimaryTurnControls = (
    compactLandscape = false,
    boardInlineRoll = false
  ) => {
    if (gameState.phase === 'awaiting_debt') {
      const debtor = gameState.players.find((p) => p.id === gameState.debtorId);
      // Bought on credit: collect the money, or call the purchase off
      const creditBuy = gameState.purchaseDebtTileId != null ? tiles[gameState.purchaseDebtTileId] : null;
      if (isDebtRecovery) {
        return (
          <div
            data-testid="debt-recovery-bar"
            className={`rounded-xl border shadow-xl ${creditBuy ? 'border-amber-400/60 bg-[var(--t-surface-elev)]/95' : 'border-rose-500/60 bg-rose-950/90'} ${
              compactLandscape ? 'p-2 space-y-1.5 max-w-[380px] w-full' : 'p-3 space-y-2 w-full'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className={`font-bold inline-flex items-center gap-1.5 truncate ${creditBuy ? 'text-amber-200' : 'text-rose-200'}`}>
                <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${creditBuy ? 'text-amber-400' : 'text-rose-400'}`} />
                {creditBuy
                  ? `Соберите ${Math.abs(myCash).toLocaleString('ru-RU')} ${cur} для «${creditBuy.shortName}»`
                  : `Погасите долг: ${myCash.toLocaleString('ru-RU')} ${cur}`}
              </span>
              {renderTimerBadge()}
            </div>
            <div className="flex items-center gap-1.5">
              {canSellHouseAny && (
                <button
                  type="button"
                  onClick={() => setQuickActionModal('build')}
                  className="flex-1 px-2 py-1.5 min-h-[44px] rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-[11px] font-bold whitespace-nowrap"
                >
                  Продать дом
                </button>
              )}
              {canMortgageAny && (
                <button
                  type="button"
                  onClick={() => setQuickActionModal('mortgage')}
                  className="flex-1 btn-theme-primary px-2 py-1.5 min-h-[44px] text-[11px] font-bold whitespace-nowrap"
                >
                  Заложить
                </button>
              )}
              {creditBuy && onCancelPurchase ? (
                <button
                  type="button"
                  onClick={onCancelPurchase}
                  data-testid="cancel-credit-purchase"
                  className="px-2.5 py-1.5 min-h-[44px] btn-theme-surface text-[11px] font-semibold whitespace-nowrap"
                >
                  Отказаться → аукцион
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onDeclareBankruptcy}
                  className="px-2.5 py-1.5 min-h-[44px] rounded-lg bg-rose-600/30 hover:bg-rose-600/45 border border-rose-400/50 text-rose-100 text-[11px] font-semibold whitespace-nowrap"
                >
                  Сдаться
                </button>
              )}
            </div>
          </div>
        );
      }
      return (
        <div
          className={`theme-surface-deep border border-rose-500/40 text-xs text-rose-200 text-center flex items-center justify-center gap-2 ${
            compactLandscape ? 'px-3 py-1.5 rounded-xl' : 'px-3 py-2.5 rounded-xl w-full'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span className="truncate">
            {debtor?.name || 'Игрок'} погашает долг...
          </span>
          {renderTimerBadge()}
        </div>
      );
    }

    if (gameState.phase === 'awaiting_auction' && auction && auctionTile) {
      const minBid =
        auction.highestBidderId === null
          ? auction.currentBid
          : auction.currentBid + auction.minIncrement;
      // Steps grow with the street's price: 5% and 10% (in 50s); anything else is «Своя»
      const step = (k: number) => Math.max(50, Math.round((auctionTile.price * k) / 50) * 50);
      const bidOptions = [
        { label: `Ставка ${minBid}`, amount: minBid },
        ...[0.1]
          .map((k) => auction.currentBid + step(k))
          .filter((amount) => amount > minBid)
          .map((amount) => ({ label: `${amount}`, amount })),
      ];
      return (
        <div
          className={`rounded-xl border border-amber-400/50 bg-[var(--t-surface)]/95 shadow-xl ${
            compactLandscape ? 'p-2 space-y-1.5 max-w-[340px] w-full' : 'p-3 space-y-2'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-amber-300 inline-flex items-center gap-1 truncate">
              <Gavel className="w-3.5 h-3.5 shrink-0" />
              Аукцион: {auctionTile.shortName}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono-num font-bold text-white">
                {auction.currentBid} {cur}
                {auctionHighestBidder ? ` · ${auctionHighestBidder.name}` : ''}
              </span>
              {renderTimerBadge()}
            </div>
          </div>
          {isMyAuctionTurn && (
            <div className="flex text-[12px]">
              <DecisionHint gameState={gameState} localPlayerId={localPlayerId} />
            </div>
          )}
          {isMyAuctionTurn && ownBidOpen && myCash >= minBid ? (
            <CustomBid
              min={minBid}
              max={myCash}
              step={auction.minIncrement}
              onBid={(amount) => {
                setOwnBidOpen(false);
                onAuctionBid(amount);
              }}
              onClose={() => setOwnBidOpen(false)}
            />
          ) : isMyAuctionTurn ? (
            <div className="flex items-center gap-1.5">
              {bidOptions.map((opt) => (
                <button
                  key={opt.amount}
                  type="button"
                  disabled={myCash < opt.amount}
                  onClick={() => onAuctionBid(opt.amount)}
                  className="btn-theme-primary flex-1 py-1.5 px-1 min-h-[44px] font-mono-num text-[11px] font-bold disabled:opacity-40 whitespace-nowrap"
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                disabled={myCash < minBid}
                onClick={() => setOwnBidOpen(true)}
                className="btn-theme-surface px-2.5 py-1.5 min-h-[44px] text-[11px] font-semibold whitespace-nowrap disabled:opacity-40"
              >
                Своя
              </button>
              <button
                type="button"
                onClick={onAuctionPass}
                className="btn-theme-surface px-2.5 py-1.5 min-h-[44px] text-[11px] font-semibold text-rose-200 whitespace-nowrap"
              >
                Пас
              </button>
            </div>
          ) : (
            <div className="text-[11px] theme-muted text-center py-1">
              Ставка: {auctionTurnBidder?.name ?? '...'}
            </div>
          )}
        </div>
      );
    }

    if (!isMyTurn) {
      return (
        <div
          className={`theme-surface-deep border border-white/10 text-xs theme-muted text-center flex items-center justify-center gap-2 ${
            compactLandscape ? 'px-3 py-1.5 rounded-xl' : 'px-3 py-2.5 rounded-xl w-full'
          }`}
        >
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: activePlayer.color }}
          />
          <span className="truncate">
            {activePlayer.isBot
              ? `Ходит ${activePlayer.name}...`
              : `Ждём ход игрока ${activePlayer.name}...`}
          </span>
          {renderTimerBadge()}
        </div>
      );
    }

    if (gameState.phase === 'awaiting_roll') {
      if (boardInlineRoll) {
        if (!activePlayer.inJail && secondsLeft === null) {
          return null;
        }
        return (
          <div
            className={`flex items-center justify-center gap-1.5 flex-wrap ${
              compactLandscape
                ? 'px-2.5 py-1 rounded-xl bg-[var(--t-surface)]/90 border border-white/10'
                : 'w-full'
            }`}
          >
            {activePlayer.inJail && (
              <>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-300 px-1.5">
                  <Lock className="w-3 h-3" />В Тюрьме
                </span>
                <button
                  type="button"
                  disabled={activePlayer.money < JAIL_BAIL}
                  onClick={onPayBail}
                  className="px-2.5 py-1.5 min-h-[44px] rounded-xl bg-amber-400/20 border border-amber-400/50 text-amber-200 text-[11px] font-bold whitespace-nowrap disabled:opacity-40"
                >
                  Штраф {JAIL_BAIL}
                </button>
                {activePlayer.jailFreeCards > 0 && (
                  <button
                    type="button"
                    onClick={onUseJailCard}
                    className="px-2.5 py-1.5 min-h-[44px] rounded-xl bg-pink-500/20 border border-pink-500/50 text-pink-200 text-[11px] font-bold whitespace-nowrap"
                  >
                    Пропуск
                  </button>
                )}
              </>
            )}
            {renderTimerBadge()}
          </div>
        );
      }

      return (
        <div className={`flex items-center gap-2 ${compactLandscape ? '' : 'w-full'}`}>
          <button
            type="button"
            disabled={rollingAnim}
            onClick={onRoll}
            className={`btn-theme-primary inline-flex items-center justify-center gap-2 font-display font-bold shadow-lg ${
              compactLandscape
                ? 'px-5 py-2 min-h-[44px] text-sm rounded-xl whitespace-nowrap'
                : 'flex-1 py-3 min-h-[48px] text-sm sm:text-base rounded-xl'
            }`}
          >
            <Dices className="w-4 h-4 sm:w-5 sm:h-5" />
            {rollingAnim ? 'Бросаем...' : 'Бросить кубики'}
          </button>
          {activePlayer.inJail && (
            <>
              <button
                type="button"
                disabled={activePlayer.money < JAIL_BAIL}
                onClick={onPayBail}
                className="px-2.5 py-2 min-h-[44px] rounded-xl bg-amber-400/20 border border-amber-400/50 text-amber-200 text-[11px] font-bold whitespace-nowrap disabled:opacity-40"
              >
                Штраф {JAIL_BAIL}
              </button>
              {activePlayer.jailFreeCards > 0 && (
                <button
                  type="button"
                  onClick={onUseJailCard}
                  className="px-2.5 py-2 min-h-[44px] rounded-xl bg-pink-500/20 border border-pink-500/50 text-pink-200 text-[11px] font-bold whitespace-nowrap"
                >
                  Пропуск
                </button>
              )}
            </>
          )}
          {renderTimerBadge()}
        </div>
      );
    }

    if (gameState.phase === 'awaiting_buy' && pendingTile) {
      return (
        <div
          className={`flex items-center gap-1.5 ${
            compactLandscape
              ? 'px-2.5 py-1.5 rounded-xl bg-[var(--t-surface)]/95 border border-[var(--t-accent)]/60 shadow-xl'
              : 'w-full flex-col sm:flex-row'
          }`}
        >
          <div className={`${compactLandscape ? 'pr-1' : 'w-full flex items-center justify-between px-1'}`}>
            <span className="text-xs font-bold text-white truncate block max-w-[120px] sm:max-w-none">
              {pendingTile.shortName}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono-num text-xs font-bold text-amber-300 whitespace-nowrap">
                {pendingTile.price} {cur}
              </span>
              {renderTimerBadge()}
            </div>
          </div>
          {/* What the street is worth: rents, house cost, how far the colour group is
              (the flat board shows the whole card in its middle, but a phone on its side crops it) */}
          {(viewMode !== 'map' || isLandscape) && (() => {
            const mult = gameState.rentMultiplier || 1;
            const r = pendingTile.rents;
            const group = pendingTile.group
              ? tiles.filter((t) => t.kind === 'property' && t.group === pendingTile.group)
              : [];
            const mine = group.filter((t) => gameState.ownership[t.id]?.ownerId === localPlayerId).length;
            const others = group
              .map((t) => gameState.ownership[t.id]?.ownerId)
              .filter((id): id is string => Boolean(id) && id !== localPlayerId);
            const otherNames = Array.from(new Set(others))
              .map((id) => gameState.players.find((p) => p.id === id)?.name)
              .filter(Boolean)
              .join(', ');
            const short = pendingTile.price - myCash;
            return (
              <div
                className={`px-1 leading-snug theme-muted ${compactLandscape ? 'text-[10px] max-w-[260px]' : 'w-full text-[10.5px]'}`}
                data-testid="buy-info"
              >
                {r && pendingTile.kind === 'property' ? (
                  <span>
                    Рента {Math.round(r[0] * mult)} → с домом {Math.round(r[1] * mult)} → отель{' '}
                    {Math.round(r[5] * mult)} · дом {pendingTile.houseCost}
                  </span>
                ) : pendingTile.kind === 'station' && r ? (
                  <span>
                    Рента: {r.slice(0, 4).map((v) => Math.round(v * mult)).join(' / ')} за 1–4 аэропорта · у вас{' '}
                    {tiles.filter((t) => t.kind === 'station' && gameState.ownership[t.id]?.ownerId === localPlayerId).length}/4
                  </span>
                ) : (
                  <span>Рента: ×40 от броска, ×100 с обеими станциями энергии</span>
                )}
                {group.length > 0 && (
                  <span className="block">
                    Квартал: у вас {mine}/{group.length}
                    {otherNames ? ` · у соперников: ${otherNames}` : ''}
                    {mine + 1 === group.length && !otherNames ? ' · эта улица закроет квартал!' : ''}
                  </span>
                )}
                {short > 0 && (
                  <span className="block text-amber-300">Не хватает {short} {cur}: после покупки нужно будет заложить улицы.</span>
                )}
              </div>
            );
          })()}
          <div className="flex items-center gap-1.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={onBuy}
              className="btn-theme-primary flex-1 sm:flex-none px-4 py-2 min-h-[44px] font-display text-xs sm:text-sm font-bold whitespace-nowrap"
            >
              {pendingTile.price > myCash ? `Купить · заложить ${pendingTile.price - myCash}` : 'Купить'}
            </button>
            <button
              type="button"
              onClick={onDecline}
              className="btn-theme-surface flex-1 sm:flex-none px-3 py-2 min-h-[44px] inline-flex items-center justify-center gap-1 text-xs font-semibold whitespace-nowrap"
            >
              <Gavel className="w-3.5 h-3.5" />
              Аукцион
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className={`flex items-center gap-1.5 ${compactLandscape ? '' : 'w-full'}`}>
        <button
          type="button"
          onClick={onEndTurn}
          className={`inline-flex items-center justify-center gap-2 font-display font-bold transition-transform active:scale-95 pb-btn-done ${
            compactLandscape
              ? 'px-6 py-2 min-h-[44px] text-sm whitespace-nowrap'
              : 'flex-1 py-3 min-h-[48px] text-sm sm:text-base'
          }`}
        >
          <Check className="w-4 h-4 stroke-[2.8]" />
          Готово
          {autoEndTurn && (
            <span className="relative ml-1 h-1 w-10 rounded-full bg-black/25 overflow-hidden" aria-hidden="true">
              <span
                key={`${gameState.turnNumber}_${gameState.lastDiceRollSeq}`}
                className="absolute inset-y-0 left-0 bg-current opacity-80 animate-auto-end"
                style={{ animationDuration: `${AUTO_END_TURN_MS}ms` }}
              />
            </span>
          )}
        </button>
        {renderTimerBadge()}
      </div>
    );
  };

  // Property Action Buttons Definition (shared across Portrait Bottom Dock, Landscape Left Rail & Desktop Sidebar)
  const dockActions = [
    {
      id: 'trade' as const,
      label: 'Торг',
      icon: ArrowLeftRight,
      active: canOpenTrade || hasIncomingTrade,
      badge: hasIncomingTrade ? 1 : 0,
      highlightBadge: hasIncomingTrade,
      onClick: () => {
        setCounterOfferTarget(null);
        setTradeModalOpen(true);
      },
    },
    {
      id: 'build' as const,
      label: 'Строить',
      icon: Home,
      active: canBuildAny || canSellHouseAny,
      badge: actionHints.buildableTileIds.length,
      highlightBadge: actionHints.buildableTileIds.length > 0,
      // nothing to build or sell yet: say why instead of doing nothing
      onClick: () => {
        if (canBuildAny || canSellHouseAny) setQuickActionModal('build');
        else
          setDockHint(
            actionHints.monopolyGroups.length === 0
              ? 'Строить можно, когда у вас весь квартал одного цвета'
              : 'Сейчас строить нельзя: не хватает денег или домов в банке'
          );
      },
    },
    {
      id: 'sell' as const,
      label: 'Города',
      icon: Building2,
      active: myOwnedEntries.length > 0,
      badge: actionHints.monopolyGroups.length,
      highlightBadge: false,
      onClick: () => setQuickActionModal('sell'),
    },
    {
      id: 'mortgage' as const,
      label: 'Заложить',
      icon: Landmark,
      active: canMortgageAny,
      badge: isDebtRecovery ? actionHints.mortgageableTileIds.length : 0,
      highlightBadge: isDebtRecovery,
      onClick: () => setQuickActionModal('mortgage'),
    },
    {
      id: 'redeem' as const,
      label: 'Выкупить',
      icon: RotateCcw,
      active: canRedeemAny,
      badge: actionHints.redeemableTileIds.length,
      highlightBadge: actionHints.redeemableTileIds.length > 0,
      onClick: () => setQuickActionModal('redeem'),
    },
  ];

  return (
    <div
      className={containerClassName}
      style={containerStyle}
      data-orientation-mode={orientationMode}
      data-landscape-rotated={String(landscapeRotated)}
    >
      {coachTip && !coachInline && !phone2D && (
        <CoachTipCard
          tipId={coachTip}
          raised={['awaiting_buy', 'awaiting_auction', 'awaiting_debt'].includes(gameState.phase)}
          onDismiss={dismissCoachTip}
          onTurnOff={() => {
            coach.turnOff();
            setCoachTip(null);
          }}
        />
      )}
      {phone2D ? (
        <PhoneBoard2D
          gameState={gameState}
          localPlayerId={localPlayerId}
          skin={boardSkin2D(profile.equipped.board)}
          diceSkinId={activePlayer.equipped.dice}
          coins={profile.coins}
          muted={muted}
          online={Boolean(roomCode)}
          rollingAnim={rollingAnim}
          jailBail={JAIL_BAIL}
          viewMode={viewMode}
          botsFast={botsFast}
          cashDeltas={cashDeltas}
          tip={
            coachTip ? (
              <CoachTipCard
                inline
                tipId={coachTip}
                onDismiss={dismissCoachTip}
                onTurnOff={() => {
                  coach.turnOff();
                  setCoachTip(null);
                }}
              />
            ) : null
          }
          timer={renderTimerBadge()}
          tradeBadge={hasIncomingTrade}
          canTrade={canOpenTrade}
          autoEndMs={autoEndTurn ? AUTO_END_TURN_MS : null}
          onChangeViewMode={setViewMode}
          onToggleBotsFast={onToggleBotsFast}
          onExit={onOpenPause}
          onToggleMute={onToggleMute}
          onRotate={handleToggleOrientation}
          onReactions={() => setReactionPickerOpen(true)}
          onLeaderboard={() => onOpenHub('leaderboard')}
          onShop={() => onOpenHub('shop')}
          onOpenLog={() => openDrawerToTab('log')}
          onOpenPlayers={() => openDrawerToTab('players')}
          onOpenChat={() => openDrawerToTab('chat')}
          onOpenTrade={() => {
            setCounterOfferTarget(null);
            setStreetsOpen(false);
            setTradeModalOpen(true);
          }}
          onOpenStreets={() => setStreetsOpen(true)}
          onOpenTileDetails={setSelectedTileId}
          onBusyChange={setPhoneBusy}
          onRoll={onRoll}
          onBuy={onBuy}
          onDecline={onDecline}
          onAuctionBid={onAuctionBid}
          onAuctionPass={onAuctionPass}
          onPayBail={onPayBail}
          onUseJailCard={onUseJailCard}
          onCancelPurchase={onCancelPurchase}
          onDeclareBankruptcy={onDeclareBankruptcy}
          onEndTurn={onEndTurn}
        />
      ) : isLandscape ? (
        /* =====================================================================
           LANDSCAPE MODE — Inspired by Reference Photo 2 (Left Actions | Center Board | Right Players)
           Styled natively in our active UI Theme
           ===================================================================== */
        <div
          className="flex-1 min-h-0 w-full flex items-stretch gap-2 p-1.5 sm:p-2 overflow-hidden"
          data-testid="landscape-arena"
        >
          {/* LEFT RAIL: Top Utilities + 5 Labeled Property Action Buttons + Live Dice Readout */}
          <div className="w-[132px] sm:w-[154px] shrink-0 flex flex-col justify-between gap-1.5 min-h-0">
            {/* Top-left compact utility row */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onOpenHub('shop')}
                aria-label={`Магазин и кошелёк ${profile.coins} коинов`}
                className="flex-1 h-8 px-1.5 btn-theme-surface inline-flex items-center justify-center gap-1 text-[11px] font-mono-num font-bold theme-accent-text whitespace-nowrap min-w-0"
              >
                <Coins className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{profile.coins}</span>
              </button>
              <button
                type="button"
                onClick={() => setReactionPickerOpen((v) => !v)}
                aria-label="Отправить быструю реакцию-стикер"
                title="Реакция поверх доски"
                className={`w-8 h-8 flex items-center justify-center shrink-0 rounded-lg ${
                  reactionPickerOpen ? 'tab-theme-active' : 'btn-theme-surface theme-muted hover:text-white'
                }`}
              >
                <SmilePlus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={muted ? 'Включить звук' : 'Выключить звук'}
                className="w-8 h-8 btn-theme-surface flex items-center justify-center theme-muted hover:text-white shrink-0"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Vertical stack of 5 labeled action buttons with action-hint counts */}
            <div className="flex flex-col gap-1.5 my-auto">
              {dockActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    data-dock-action={act.id}
                    onClick={act.onClick}
                    className={`relative w-full px-2.5 py-2 min-h-[38px] rounded-xl border flex items-center justify-between gap-1.5 text-left transition-all active:scale-95 ${
                      act.active
                        ? 'dock-action-available'
                        : 'btn-theme-surface opacity-60 hover:opacity-100'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="font-display text-[11px] sm:text-xs font-bold tracking-wide uppercase truncate">
                        {act.label}
                      </span>
                    </span>
                    {act.badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono-num text-[10px] font-black leading-none shrink-0 ${
                          act.highlightBadge
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-black/30 text-white'
                        }`}
                      >
                        {act.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* CENTER STAGE: Full-Height Board + Anchored Primary Turn CTA */}
          <div className="flex-1 min-w-0 h-full flex flex-col relative overflow-hidden">
            <div className="flex-1 min-h-0 flex flex-col">
              <MonopolyBoard
                gameState={gameState}
                boardSkinId={profile.equipped.board}
                backgroundSkinId={profile.equipped.background}
                uiThemeId={profile.equipped.theme}
                rollingAnim={rollingAnim}
                landscapeMode={true}
                landscapeRotated={landscapeRotated}
                viewMode={viewMode}
                onChangeViewMode={setViewMode}
                onSelectTile={setSelectedTileId}
                selectedTileId={selectedTileId}
                canRollDice={isMyTurn && gameState.phase === 'awaiting_roll'}
                onRoll={onRoll}
                onOpenChronicle={() => openDrawerToTab('log')}
                localPlayerId={localPlayerId}
                onBusyChange={setPhoneBusy}
              />
            </div>
            {/* Anchored bottom-center turn CTA bar (collapsed when in-board dice is awaiting roll) */}
            {(() => {
              const landscapeCta = renderPrimaryTurnControls(true, false);
              if (!landscapeCta) return null;
              return (
                <div
                  className="pt-1 shrink-0 flex items-center justify-center z-20"
                  data-testid="landscape-turn-cta"
                >
                  {landscapeCta}
                </div>
              );
            })()}
          </div>

          {/* RIGHT RAIL: Top Utilities + Compact Stacked Player Cards */}
          <div className="w-[162px] sm:w-[178px] shrink-0 flex flex-col justify-between gap-1 min-h-0">
            {/* Top-right utility buttons */}
            <div className="flex items-center justify-end gap-1 shrink-0">
              <button
                type="button"
                onClick={() => openDrawerToTab(dockTab)}
                aria-label="Открыть хронику, чат и меню партии"
                title="Хроника и чат"
                className="w-8 h-7 btn-theme-primary flex items-center justify-center rounded-lg"
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-orientation-toggle="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleOrientation();
                }}
                aria-pressed={true}
                aria-label="Переключить в вертикальный режим"
                title="Вернуть вертикальный режим"
                className="w-8 h-7 tab-theme-active rounded-lg flex items-center justify-center"
              >
                <ScreenRotateIcon className="w-3.5 h-3.5" rotated />
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenPause();
                }}
                aria-label="Пауза и выход"
                title="Пауза / Выход"
                className="w-8 h-7 btn-theme-surface flex items-center justify-center theme-muted hover:text-white rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Compact vertically stacked Player Cards */}
            <div className="flex-1 min-h-0 overflow-y-auto flex flex-col justify-center gap-1 py-0.5">
              {gameState.players.map((p, idx) => {
                const isTurn = idx === gameState.currentPlayerIndex;
                const playerDeltas = cashDeltas.filter((d) => d.playerId === p.id);
                return (
                  <div key={p.id} className="relative">
                    <button
                      type="button"
                      onClick={() => openDrawerToTab('players')}
                      className={`pb-chip w-full text-left px-1.5 py-1 flex items-center gap-1.5 relative overflow-hidden ${
                        p.bankrupt ? 'opacity-45' : ''
                      }`}
                      style={{
                        backgroundImage: isTurn && !p.bankrupt ? `linear-gradient(${p.color}38, ${p.color}38)` : undefined,
                        boxShadow: `inset 0 0 0 ${isTurn ? 2 : 1}px ${isTurn ? p.color : 'var(--pb-chip-line)'}`,
                      }}
                    >
                      <div className="w-7 h-7 shrink-0 flex items-center justify-center overflow-visible">
                        <div className="scale-[0.75] origin-center">
                          <AvatarWithFrame
                            name={p.name}
                            avatarUrl={p.avatarUrl}
                            frameId={p.equipped.frame}
                            tokenId={p.equipped.token}
                            color={p.color}
                            size="sm"
                          />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-mono-num text-[12px] font-extrabold text-[var(--pb-money)] leading-tight whitespace-nowrap flex items-center gap-1">
                          <span>
                            {p.money.toLocaleString('ru-RU')} {cur}
                          </span>
                          {p.inJail && (
                            <Lock
                              className="w-2.5 h-2.5 text-rose-400 shrink-0"
                              aria-label="В тюрьме"
                            />
                          )}
                        </div>
                        <div className="text-[11px] font-bold truncate">{p.name}</div>
                        {/* capital on its own line: inline it was cut to «кап. 1…» */}
                        {Boolean(gameState.maxRounds) && !p.bankrupt && (
                          <div className="text-[10px] font-mono-num opacity-75 leading-tight" title="Капитал">
                            капитал {(calculateNetWorth(gameState, p.id) / 1000).toFixed(1)}к
                          </div>
                        )}
                      </div>
                      {p.avatarUrl && <TokenSprite tokenId={p.equipped.token} color={p.color} size={18} />}
                    </button>
                    {playerDeltas.map((d) => (
                      <div
                        key={d.id}
                        data-testid="floating-cash-delta"
                        className={`pointer-events-none absolute -top-2 right-2 z-30 font-mono-num text-xs font-black px-1.5 py-0.5 rounded-md shadow-lg animate-cash-float ${
                          d.amount > 0
                            ? 'bg-emerald-500/95 text-slate-950'
                            : 'bg-rose-500/95 text-white'
                        }`}
                      >
                        {d.amount > 0 ? `+${d.amount.toLocaleString('ru-RU')}` : d.amount.toLocaleString('ru-RU')} {cur}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* =====================================================================
           PORTRAIT & DESKTOP MODE
           (Compact Top Utilities + Slim Horizontal Player Strip | Larger Board | Bottom Dock)
           ===================================================================== */
        <>
          {/* TOP BAR: Compact Corner Utilities + Slim Horizontal Player Cards Row */}
          <div
            className="sticky top-0 z-30 shrink-0 px-2 sm:px-4 pt-1.5 pb-1 space-y-1"
            style={{
              backgroundColor: `${uiTheme.surfaceHex}EE`,
              borderBottom: '1px solid var(--t-border)',
            }}
          >
            {/* Row 1: Compact Utility Bar */}
            <div className="flex items-center justify-between gap-2 max-w-[1440px] mx-auto">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenHub('shop')}
                  aria-label={`Магазин и кошелёк ${profile.coins} коинов`}
                  className="h-8 px-2 btn-theme-surface inline-flex items-center gap-1 text-[11px] font-mono-num font-bold theme-accent-text whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="w-3 h-3 hidden sm:inline" />
                  <Coins className="w-3 h-3" />
                  {profile.coins}
                </button>
                <div className="text-[11px] theme-muted truncate hidden xs:block">
                  {edition.shortName}
                  {roomCode ? ` · #${roomCode}` : ''} · Ход {gameState.turnNumber}
                </div>
                {onToggleBotsFast && (
                  <button
                    type="button"
                    onClick={onToggleBotsFast}
                    aria-pressed={Boolean(botsFast)}
                    data-testid="bots-fast-toggle"
                    title={botsFast ? 'Боты ходят быстро' : 'Ускорить ходы ботов'}
                    className={`min-h-[40px] sm:min-h-[36px] px-2 rounded-md text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                      botsFast ? 'tab-theme-active' : 'btn-theme-surface theme-muted hover:text-white'
                    }`}
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    {botsFast ? '×2' : '×1'}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid="reaction-picker-btn"
                  onClick={() => setReactionPickerOpen((v) => !v)}
                  aria-label="Отправить быструю реакцию-стикер"
                  title="Быстрая реакция поверх доски"
                  className={`w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-lg transition-colors ${
                    reactionPickerOpen
                      ? 'tab-theme-active'
                      : 'btn-theme-surface theme-muted hover:text-white'
                  }`}
                >
                  <SmilePlus className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  data-orientation-toggle="true"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleToggleOrientation();
                  }}
                  aria-pressed={false}
                  aria-label="Переключить в альбомный режим"
                  title="Повернуть экран (альбомный режим)"
                  className="h-8 px-2 btn-theme-surface inline-flex items-center justify-center gap-1 text-xs font-semibold theme-muted hover:text-white whitespace-nowrap"
                >
                  <ScreenRotateIcon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Повернуть</span>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenHub('leaderboard');
                  }}
                  aria-label="Таблица лидеров"
                  className="w-10 h-10 sm:w-9 sm:h-9 btn-theme-surface flex items-center justify-center theme-muted hover:text-white"
                >
                  <Trophy className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMute();
                  }}
                  aria-label={muted ? 'Включить звук' : 'Выключить звук'}
                  className="w-10 h-10 sm:w-9 sm:h-9 btn-theme-surface flex items-center justify-center theme-muted hover:text-white"
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenPause();
                  }}
                  aria-label="Пауза и меню выхода"
                  className="w-10 h-10 sm:w-9 sm:h-9 btn-theme-surface flex items-center justify-center theme-muted hover:text-white"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Row 2: Ultra-Compact Horizontal Player Strip (saves vertical space for board!) */}
            <div
              className="max-w-[1440px] mx-auto grid gap-1"
              style={{
                gridTemplateColumns: `repeat(${Math.max(2, gameState.players.length)}, minmax(0, 1fr))`,
              }}
              data-testid="top-players-strip"
            >
              {gameState.players.map((p, idx) => {
                const isTurn = idx === gameState.currentPlayerIndex;
                const playerDeltas = cashDeltas.filter((d) => d.playerId === p.id);
                return (
                  <div key={p.id} className="relative">
                    <button
                      type="button"
                      onClick={() => openDrawerToTab('players')}
                      className={`pb-chip w-full px-1 sm:px-2 py-1 flex flex-col sm:flex-row items-center sm:text-left text-center gap-0.5 sm:gap-2 relative overflow-hidden ${
                        p.bankrupt ? 'opacity-45' : ''
                      }`}
                      style={{
                        backgroundImage: isTurn && !p.bankrupt ? `linear-gradient(${p.color}38, ${p.color}38)` : undefined,
                        boxShadow: `inset 0 0 0 ${isTurn ? 2 : 1}px ${isTurn ? p.color : 'var(--pb-chip-line)'}`,
                      }}
                    >
                      <div className="relative shrink-0 hidden sm:flex items-center justify-center">
                        <AvatarWithFrame
                          name={p.name}
                          avatarUrl={p.avatarUrl}
                          frameId={p.equipped.frame}
                          tokenId={p.equipped.token}
                          color={p.color}
                          size="sm"
                        />
                        {/* with a photo in the frame, the figurine sits at its corner */}
                        {p.avatarUrl && (
                          <span className="absolute -bottom-0.5 -right-0.5">
                            <TokenSprite tokenId={p.equipped.token} color={p.color} size={18} />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 w-full flex-1">
                        <div className="text-[10.5px] sm:text-[13px] font-bold leading-tight flex items-center justify-center sm:justify-start gap-1">
                          <span className="sm:hidden shrink-0 inline-flex items-center">
                            <TokenSprite tokenId={p.equipped.token} color={p.color} size={13} />
                          </span>
                          <span className="truncate">{p.name}</span>
                          {p.inJail && (
                            <Lock
                              className="w-2.5 h-2.5 text-rose-400 shrink-0"
                              aria-label="В тюрьме"
                            />
                          )}
                        </div>
                        <div className="font-mono-num text-[13px] sm:text-[14px] font-extrabold text-[var(--pb-money)] leading-tight whitespace-nowrap">
                          {p.money.toLocaleString('ru-RU')} {cur}
                        </div>
                        {Boolean(gameState.maxRounds) && !p.bankrupt && (
                          <div
                            className="font-mono-num text-[10px] sm:text-[11px] opacity-75 leading-tight whitespace-nowrap"
                            title="Капитал: наличные, улицы и дома. По нему решается победа после последнего раунда"
                          >
                            капитал {(calculateNetWorth(gameState, p.id) / 1000).toFixed(1)}к
                          </div>
                        )}
                      </div>
                    </button>
                    {playerDeltas.map((d) => (
                      <div
                        key={d.id}
                        data-testid="floating-cash-delta"
                        className={`pointer-events-none absolute -bottom-3 left-1/2 -translate-x-1/2 z-40 font-mono-num text-[9.5px] font-black px-1.5 py-0.5 rounded-md bg-black/80 border shadow-lg whitespace-nowrap animate-cash-drop ${
                          d.amount > 0
                            ? 'text-emerald-300 border-emerald-400/50'
                            : 'text-rose-300 border-rose-400/50'
                        }`}
                      >
                        {/* below the chip, so it never covers the balance itself */}
                        {d.amount > 0 ? `▲ +${d.amount.toLocaleString('ru-RU')}` : `▼ ${d.amount.toLocaleString('ru-RU')}`} {cur}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>

          {/* MAIN PLAYFIELD */}
          <div className="flex-1 w-full max-w-[1440px] mx-auto px-1.5 sm:px-5 py-1.5 sm:py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-start pb-16 lg:pb-2">
            {/* PRIMARY BOARD */}
            <div className="lg:col-span-8 flex flex-col gap-2">
              <MonopolyBoard
                gameState={gameState}
                boardSkinId={profile.equipped.board}
                backgroundSkinId={profile.equipped.background}
                uiThemeId={profile.equipped.theme}
                rollingAnim={rollingAnim}
                landscapeMode={false}
                landscapeRotated={false}
                viewMode={viewMode}
                onChangeViewMode={setViewMode}
                onSelectTile={setSelectedTileId}
                selectedTileId={selectedTileId}
                canRollDice={isMyTurn && gameState.phase === 'awaiting_roll'}
                onRoll={onRoll}
                onOpenChronicle={() => openDrawerToTab('log')}
                localPlayerId={localPlayerId}
                onBusyChange={setPhoneBusy}
                tallTurnPanel={
                  gameState.phase === 'awaiting_auction' ||
                  gameState.phase === 'awaiting_debt' ||
                  (gameState.phase === 'awaiting_buy' && isMyTurn) ||
                  Boolean(coachTip && coachInline)
                }
                turnPanelPx={turnPanelPx || undefined}
              />

              {/* Mobile portrait turn panel: who moves, what to do, one big action button */}
              <div ref={turnPanelRef} className="lg:hidden theme-surface p-2 space-y-2" data-testid="mobile-turn-panel">
                <div className="flex items-center gap-2 px-0.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 shadow-[0_0_8px_currentColor]"
                    style={{ backgroundColor: activePlayer.color, color: activePlayer.color }}
                  />
                  <div className="min-w-0 flex-1">
                    {/* Whose turn, large and in the player's colour; then what is happening */}
                    <div className="text-[13px] font-extrabold truncate leading-tight" data-testid="turn-owner">
                      {isMyTurn ? (
                        <span className="text-white">Ваш ход</span>
                      ) : (
                        <>
                          <span className="text-white/80 font-bold">Ходит </span>
                          <span style={{ color: seatInk(activePlayer.color) }}>{activePlayer.name}</span>
                        </>
                      )}
                      <span className="theme-muted font-semibold text-[11px]"> · {turnTitle}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openDrawerToTab('log')}
                      className="block w-full text-left text-[10.5px] theme-muted truncate leading-tight mt-0.5"
                    >
                      {latestLog?.text || `Ход ${gameState.turnNumber}`}
                      {/* mini-feed: two earlier events, so you see what bots did without opening the menu */}
                      {(gameState.phase === 'awaiting_roll' || !isMyTurn) &&
                        gameState.logs.slice(1, 3).map((l) => (
                          <span key={l.id} className="block truncate opacity-60">
                            {l.text}
                          </span>
                        ))}
                    </button>
                  </div>
                  {gameState.lastDice && (
                    <span className="shrink-0 font-mono-num text-[11px] font-black text-amber-300 px-1.5 py-0.5 rounded-md bg-black/40 border border-white/10">
                      🎲 {gameState.lastDice[0]}+{gameState.lastDice[1]}
                    </span>
                  )}
                </div>
                {coachTip && coachInline && viewport.w < 1024 && (
                  <CoachTipCard
                    inline
                    tipId={coachTip}
                    onDismiss={dismissCoachTip}
                    onTurnOff={() => {
                      coach.turnOff();
                      setCoachTip(null);
                    }}
                  />
                )}
                {renderPrimaryTurnControls(false, false)}
              </div>
            </div>

            {/* DESKTOP RIGHT SIDEBAR: Dice/Turn Tray + Quick Property Actions + 4-Tab Dock (Chronicle default) */}
            <aside className="hidden lg:flex lg:col-span-4 flex-col gap-3">
              <div className="theme-surface p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs theme-muted truncate">
                      {isMyTurn ? 'Ваш ход' : `Ходит ${activePlayer.name}`}
                    </div>
                    <div className="font-display text-base font-bold mt-0.5 truncate">
                      {gameState.phase === 'awaiting_auction' && auctionTile
                        ? `Аукцион: ${auctionTile.name}`
                        : gameState.phase === 'awaiting_roll'
                        ? activePlayer.inJail
                          ? 'В Тюрьме'
                          : gameState.consecutiveDoubles > 0
                          ? 'Дубль · Бросайте ещё раз!'
                          : 'Бросок кубиков'
                        : gameState.phase === 'awaiting_buy' && pendingTile
                        ? `Покупка: ${pendingTile.name}`
                        : 'Завершение хода'}
                    </div>
                    {gameState.phase !== 'awaiting_auction' && (
                      <div className="flex text-[12px] mt-0.5">
                        <DecisionHint gameState={gameState} localPlayerId={localPlayerId} />
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <NeonDiceFace
                      value={gameState.lastDice?.[0] ?? 5}
                      diceSkinId={activeDiceSkin}
                      rolling={rollingAnim}
                      rollSeq={gameState.lastDiceRollSeq ?? 0}
                      dieIndex={0}
                      canRoll={isMyTurn && gameState.phase === 'awaiting_roll'}
                      telegram3D
                      size={50}
                    />
                    <NeonDiceFace
                      value={gameState.lastDice?.[1] ?? 6}
                      diceSkinId={activeDiceSkin}
                      rolling={rollingAnim}
                      rollSeq={gameState.lastDiceRollSeq ?? 0}
                      dieIndex={1}
                      canRoll={isMyTurn && gameState.phase === 'awaiting_roll'}
                      telegram3D
                      size={50}
                    />
                  </div>
                </div>
                {renderPrimaryTurnControls(false)}
                {coachTip && viewport.w >= 1024 && (
                  <CoachTipCard
                    inline
                    tipId={coachTip}
                    onDismiss={dismissCoachTip}
                    onTurnOff={() => {
                      coach.turnOff();
                      setCoachTip(null);
                    }}
                  />
                )}

                {/* Compact Property & Trade Quick-Action Row on Desktop */}
                <div className="grid grid-cols-5 gap-1 pt-1 border-t border-white/10">
                  {dockActions.map((act) => {
                    const Icon = act.icon;
                    return (
                      <button
                        key={act.id}
                        type="button"
                        data-dock-action={act.id}
                        onClick={act.onClick}
                        className={`relative py-1.5 px-1 rounded-lg border flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                          act.active
                            ? 'dock-action-available'
                            : 'btn-theme-surface opacity-60 hover:opacity-100'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span className="truncate">{act.label}</span>
                        {act.badge > 0 && (
                          <span
                            className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full font-mono-num text-[9px] font-black flex items-center justify-center ${
                              act.highlightBadge
                                ? 'bg-amber-400 text-slate-950 shadow'
                                : 'bg-slate-800 text-white border border-white/20'
                            }`}
                          >
                            {act.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {renderDockTabsContent(false)}
            </aside>
          </div>

          {/* MOBILE PORTRAIT BOTTOM UNIFIED ACTION DOCK (Trade + Build + Cities + Mortgage + Redeem + Menu) */}
          <div
            className="lg:hidden fixed bottom-0 left-0 right-0 z-30 px-2 py-1.5"
            style={{
              backgroundColor: `${uiTheme.surfaceHex}F5`,
              borderTop: '1px solid var(--t-border)',
            }}
            data-testid="portrait-bottom-dock"
          >
            <div className="grid grid-cols-6 gap-1 max-w-lg mx-auto">
              {dockActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    data-dock-action={act.id}
                    onClick={act.onClick}
                    className={`relative py-1.5 px-1 min-h-[48px] rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 ${
                      act.active
                        ? 'dock-action-available'
                        : 'bg-[var(--t-surface-deep)]/80 border-white/10 text-slate-400 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="text-[9px] font-bold leading-none truncate w-full text-center">
                      {act.label}
                    </span>
                    {act.badge > 0 && (
                      <span
                        className={`absolute top-0.5 right-0.5 min-w-[15px] h-[15px] px-0.5 rounded-full font-mono-num text-[9px] font-black flex items-center justify-center ${
                          act.highlightBadge
                            ? 'bg-amber-400 text-slate-950 shadow'
                            : 'bg-slate-900/90 text-white border border-white/25'
                        }`}
                      >
                        {act.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Rightmost Bright Accent Menu / Chronicle Drawer Button */}
              <button
                type="button"
                onClick={() => openDrawerToTab(dockTab)}
                aria-label="Открыть хронику, игроков и чат"
                className="py-1.5 px-1 min-h-[48px] rounded-xl border dock-action-available flex flex-col items-center justify-center gap-0.5 active:scale-95"
              >
                <List className="w-4 h-4 shrink-0" />
                <span className="text-[9px] font-bold leading-none">Меню</span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* =====================================================================
          IN-ARENA OVERLAYS & POPUPS (ALL RENDER INSIDE ROTATED LANDSCAPE STAGE!)
          Zero sideways popups in landscape mode!
          ===================================================================== */}

      {/* 1. Upright Dice Roll & Chance/Treasury Card Result Toast */}
      {dockHint && (
        <div
          role="status"
          data-testid="dock-hint"
          className="fixed left-1/2 -translate-x-1/2 top-[118px] z-[70] max-w-[340px] w-[calc(100%-32px)] px-3 py-2 rounded-xl bg-slate-900/95 border border-cyan-400/40 text-[12px] text-white text-center shadow-xl"
        >
          {dockHint}
        </div>
      )}

      {phone2D && streetsOpen && (
        <PhoneStreetsSheet
          gameState={gameState}
          localPlayerId={localPlayerId}
          onBuild={onBuildHouse}
          onBuildRound={onBuildRound}
          onSellHouse={onSellHouse}
          onToggleMortgage={onToggleMortgage}
          onTrade={() => {
            setStreetsOpen(false);
            setCounterOfferTarget(null);
            setTradeModalOpen(true);
          }}
          onClose={() => setStreetsOpen(false)}
        />
      )}

      {rollToast && !activeCombo && !phone2D && (
        <div
          className={`${
            landscapeRotated ? 'absolute top-10' : 'fixed top-[150px] sm:top-[96px] lg:top-[108px]'
          } inset-x-0 z-40 flex justify-center pointer-events-none px-3`}
          data-testid="dice-roll-popup"
          role="status"
          aria-live="polite"
        >
          <button
            type="button"
            onClick={() => setRollToast(null)}
            className="pointer-events-auto max-w-sm w-full theme-surface border border-[var(--t-accent)]/70 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center gap-3 text-left transition-transform active:scale-95"
            style={{ backgroundColor: `${uiTheme.surfaceHex}F5` }}
          >
            <div className="flex items-center gap-1 shrink-0">
              <NeonDiceFace
                value={rollToast.dice[0]}
                diceSkinId={rollToast.diceSkinId}
                size={34}
              />
              <NeonDiceFace
                value={rollToast.dice[1]}
                diceSkinId={rollToast.diceSkinId}
                size={34}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                <span className="truncate">{rollToast.playerName}</span>
                <span className="font-mono-num theme-accent-text">
                  · Выпало {rollToast.dice[0] + rollToast.dice[1]}
                </span>
              </div>
              {rollToast.card ? (
                <div className="text-[11px] text-cyan-200 mt-0.5 leading-snug">
                  <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                    <Sparkles className="w-3 h-3" />
                    {rollToast.card.deck === 'chance' ? 'Шанс' : 'Казна'}: {rollToast.card.title}
                  </span>{' '}
                  — {rollToast.card.description}
                </div>
              ) : (
                <div className="text-[11px] theme-muted truncate mt-0.5">
                  Клетка: {rollToast.tileName}
                </div>
              )}
            </div>
          </button>
        </div>
      )}

      {/* 2. Rare Dice Combo FX Overlay (rotated cleanly inside stage!) */}
      <RareComboOverlay
        combo={activeCombo}
        onDismiss={onDismissCombo}
        contained={landscapeRotated}
      />

      {/* 3. Chronicle / Players / Assets / Chat Slide-Over Drawer (mobile portrait & landscape) */}
      {drawerOpen && (
        <div
          className={`${
            landscapeRotated ? 'absolute' : 'fixed'
          } inset-0 z-40 bg-black/70 flex items-end sm:items-center justify-center sm:p-4`}
          role="dialog"
          aria-modal="true"
          aria-label="Хроника, игроки и чат партии"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="w-full max-w-md max-h-[88%] theme-surface rounded-t-3xl sm:rounded-2xl overflow-hidden flex flex-col shadow-2xl">
            <div
              className="flex items-center justify-between px-4 py-2.5 shrink-0"
              style={{ borderBottom: '1px solid var(--t-border)' }}
            >
              <span className="font-display text-sm font-bold flex items-center gap-1.5">
                <Flag className="w-4 h-4 theme-accent-text" />
                Панель партии · {edition.shortName}
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Закрыть панель партии"
                className="w-8 h-8 btn-theme-surface flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderDockTabsContent(true)}</div>
          </div>
        </div>
      )}

      {/* 4. Property Quick-Action Modal (Build / Sell House / Mortgage / Redeem / Cities) */}
      <PropertyQuickActionModal
        mode={quickActionModal}
        gameState={gameState}
        localPlayerId={localPlayerId}
        isMyTurn={isMyTurn}
        contained={landscapeRotated}
        onBuildHouse={onBuildHouse}
        onBuildRound={onBuildRound}
        onSellHouse={onSellHouse}
        onToggleMortgage={onToggleMortgage}
        onInspectTile={(tileId) => setSelectedTileId(tileId)}
        onClose={() => setQuickActionModal(null)}
      />

      {/* 4b. Quick Floating Reaction Sticker Picker Tray (upright in landscape!) */}
      {reactionPickerOpen && (
        <div
          className={`${
            landscapeRotated ? 'absolute top-12 left-36' : 'fixed top-14 right-3'
          } z-40 theme-surface p-2 rounded-2xl shadow-2xl border border-[var(--t-accent)]/50 max-w-[270px]`}
          data-testid="reaction-picker-tray"
        >
          <div className="flex items-center justify-between gap-2 px-1 pb-1.5 text-[11px] theme-muted">
            <span className="font-semibold">Реакция на доску</span>
            <button
              type="button"
              onClick={() => setReactionPickerOpen(false)}
              aria-label="Закрыть панель реакций"
              className="hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {unlockedEmojis.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => {
                  onSendChat(undefined, em.id);
                  setReactionPickerOpen(false);
                }}
                aria-label={`Отправить реакцию ${em.name}`}
                className="p-1.5 rounded-xl bg-[var(--t-surface-deep)] border border-slate-800 hover:border-[var(--t-accent)] active:scale-95 transition-transform"
              >
                <ChatEmojiSticker emojiId={em.id} size={34} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4c. Live Floating Reaction Stickers over the Board */}
      {floatingReactions.length > 0 && (
        <div
          className={`${
            landscapeRotated ? 'absolute' : 'fixed'
          } inset-x-0 top-1/3 z-40 pointer-events-none flex items-center justify-center gap-3 px-4`}
          data-testid="floating-reactions-layer"
        >
          {floatingReactions.map((rx) => (
            <div
              key={rx.id}
              className="animate-reaction-pop flex flex-col items-center gap-1 px-3 py-2 rounded-2xl theme-surface border border-[var(--t-accent)]/60 shadow-2xl"
              style={{
                backgroundColor: `${uiTheme.surfaceHex}F0`,
              }}
            >
              <ChatEmojiSticker emojiId={rx.emojiId} size={54} />
              <span className="text-[10px] font-bold text-white max-w-[90px] truncate">
                {rx.senderName}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* 4d. Player-to-Player & Human-vs-Bot Trade Modal */}
      <TradeModal
        open={tradeModalOpen}
        gameState={gameState}
        localPlayerId={localPlayerId}
        contained={landscapeRotated}
        initialCounterOffer={counterOfferTarget}
        onSubmitTrade={onProposeTrade}
        onClose={() => {
          setTradeModalOpen(false);
          setCounterOfferTarget(null);
        }}
      />

      {/* 4e. Incoming / Outgoing Trade Offer Banner & Decision Modal */}
      {pendingTrade && hasIncomingTrade && !tradeModalOpen && (() => {
        const sender = gameState.players.find((p) => p.id === pendingTrade.fromPlayerId);
        return (
          <div
            className={`${
              landscapeRotated ? 'absolute' : 'fixed'
            } inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center sm:p-4`}
            role="dialog"
            aria-modal="true"
            aria-label="Входящее предложение обмена"
            data-testid="incoming-trade-dialog"
          >
            <div className="paper w-full max-w-md theme-surface p-4 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm sm:text-base font-bold flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 theme-accent-text" />
                  {sender?.name || 'Игрок'} предлагает обмен
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl theme-surface-deep border border-emerald-500/30 space-y-1">
                  <div className="text-[10px] font-bold text-emerald-300 uppercase">
                    Вы получите
                  </div>
                  {pendingTrade.offerTileIds.map((tid) => {
                    const t = tiles[tid];
                    const own = gameState.ownership[tid];
                    return (
                      <div key={tid} className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-sm shrink-0"
                          style={{ backgroundColor: t ? tileAccent(t, true) : undefined }}
                        />
                        <span className="font-semibold text-white truncate flex-1">{t?.shortName}</span>
                        <span className="font-mono-num text-[10px] theme-muted shrink-0">
                          {t?.price}
                          {own?.mortgaged ? ' · залог' : ''}
                        </span>
                      </div>
                    );
                  })}
                  {pendingTrade.offerMoney > 0 && (
                    <div className="font-mono-num font-bold text-amber-300">
                      +{pendingTrade.offerMoney.toLocaleString('ru-RU')} {cur}
                    </div>
                  )}
                  {pendingTrade.offerJailCards > 0 && (
                    <div className="text-pink-200">Пропуск из Тюрьмы</div>
                  )}
                  {pendingTrade.offerTileIds.length === 0 &&
                    pendingTrade.offerMoney === 0 &&
                    pendingTrade.offerJailCards === 0 && (
                      <div className="theme-muted">Ничего</div>
                    )}
                </div>

                <div className="p-2.5 rounded-xl theme-surface-deep border border-rose-500/30 space-y-1">
                  <div className="text-[10px] font-bold text-rose-300 uppercase">
                    Вы отдадите
                  </div>
                  {pendingTrade.requestTileIds.map((tid) => {
                    const t = tiles[tid];
                    const own = gameState.ownership[tid];
                    return (
                      <div key={tid} className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-sm shrink-0"
                          style={{ backgroundColor: t ? tileAccent(t, true) : undefined }}
                        />
                        <span className="font-semibold text-white truncate flex-1">{t?.shortName}</span>
                        <span className="font-mono-num text-[10px] theme-muted shrink-0">
                          {t?.price}
                          {own?.mortgaged ? ' · залог' : ''}
                        </span>
                      </div>
                    );
                  })}
                  {pendingTrade.requestMoney > 0 && (
                    <div className="font-mono-num font-bold text-rose-200">
                      -{pendingTrade.requestMoney.toLocaleString('ru-RU')} {cur}
                    </div>
                  )}
                  {pendingTrade.requestJailCards > 0 && (
                    <div className="text-pink-200">Пропуск из Тюрьмы</div>
                  )}
                  {pendingTrade.requestTileIds.length === 0 &&
                    pendingTrade.requestMoney === 0 &&
                    pendingTrade.requestJailCards === 0 && (
                      <div className="theme-muted">Ничего</div>
                    )}
                </div>
              </div>

              {pendingTrade.requestTileIds.some((tid) => {
                const t = tiles[tid];
                if (!t || t.kind !== 'property' || !t.group) return false;
                return tiles
                  .filter((g) => g.kind === 'property' && g.group === t.group && g.id !== tid)
                  .every((g) => gameState.ownership[g.id]?.ownerId === pendingTrade.fromPlayerId);
              }) && (
                <div className="flex items-start gap-1.5 text-[11px] text-amber-200 bg-amber-500/10 border border-amber-400/40 rounded-lg px-2.5 py-1.5" data-testid="trade-monopoly-warning">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  Эта улица закроет сопернику весь квартал — он сможет строить дома.
                </div>
              )}

              <TradeOutlookHint gameState={gameState} localPlayerId={localPlayerId} deal={pendingTrade} onPaper />

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onAcceptTrade}
                  className="flex-1 btn-theme-primary py-2.5 min-h-[44px] font-display text-xs font-bold"
                >
                  Принять
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCounterOfferTarget(pendingTrade);
                    setTradeModalOpen(true);
                  }}
                  className="btn-theme-secondary px-3 py-2.5 min-h-[44px] text-xs font-semibold whitespace-nowrap"
                >
                  Встречное
                </button>
                <button
                  type="button"
                  onClick={onDeclineTrade}
                  className="btn-theme-surface px-3 py-2.5 min-h-[44px] text-xs font-semibold"
                >
                  Отклонить
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {pendingTrade && hasOutgoingTrade && !tradeModalOpen && (() => {
        const recipient = gameState.players.find((p) => p.id === pendingTrade.toPlayerId);
        return (
          <div
            className={`${
              landscapeRotated ? 'absolute top-2' : 'fixed top-14'
            } inset-x-0 z-40 flex justify-center pointer-events-none px-3`}
          >
            <div className="pointer-events-auto theme-surface border border-[var(--t-accent)]/60 rounded-xl px-3.5 py-2 shadow-xl flex items-center gap-3 text-xs">
              <ArrowLeftRight className="w-3.5 h-3.5 theme-accent-text shrink-0" />
              <span>Обмен предложен. Отвечает {recipient?.name || 'соперник'}…</span>
              <button
                type="button"
                onClick={onDeclineTrade}
                className="px-2 py-1 rounded-md bg-rose-500/20 text-rose-200 font-semibold text-[11px]"
              >
                Отменить
              </button>
            </div>
          </div>
        );
      })()}

      {/* 5. Official City Title Deed Card Modal (Стоимость, Улучшения, Рента, Залог) */}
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
          <div className="paper theme-surface w-full max-w-md max-h-[88%] overflow-y-auto shadow-2xl">
            <div className="h-3 w-full" style={{ backgroundColor: tileAccent(inspectedTile, true) }} />

            {inspectedTile.photo && (
              <CityPhotoTile photo={inspectedTile.photo} className="w-full h-32">
                <button
                  type="button"
                  onClick={() => setSelectedTileId(null)}
                  aria-label="Закрыть карточку города"
                  className="absolute top-2 right-2 w-10 h-10 btn-theme-surface flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
                {inspectedTile.photo.landmark && (
                  <div className="absolute bottom-2 left-3 px-2 py-0.5 rounded bg-[#140B06]/75 text-[11.5px] font-semibold text-[#FFF7E6]">
                    {inspectedTile.country ? `${inspectedTile.country} · ` : ''}
                    {inspectedTile.photo.landmark}
                  </div>
                )}
              </CityPhotoTile>
            )}

            <div className="p-4 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  {inspectedTile.group ? (
                    <div className="text-xs font-semibold mb-0.5 theme-muted flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: DISTRICT_COLORS[inspectedTile.group].hex }} />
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
                  <h3 className="font-display text-lg font-bold text-white">
                    {inspectedTile.name}
                  </h3>
                </div>
                {!inspectedTile.photo && (
                  <button
                    type="button"
                    onClick={() => setSelectedTileId(null)}
                    aria-label="Закрыть карточку клетки"
                    className="w-10 h-10 btn-theme-surface flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {inspectedTile.price > 0 ? (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--t-surface-deep)] border border-slate-800">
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
                        Владелец: <strong className="text-emerald-300">Свободно</strong>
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
                          {inspectedOwn.houses}д
                        </span>
                      ) : inspectedIsMonopoly ? (
                        <span className="px-2 py-1 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 font-bold text-[11px]">
                          Весь квартал ×2
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2 rounded-xl bg-[var(--t-surface-deep)] border border-slate-800 text-center">
                      <div className="text-[10px] text-slate-400">Стоимость</div>
                      <div className="font-mono-num text-sm font-bold text-amber-300 mt-0.5">
                        {inspectedTile.price} {cur}
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-[var(--t-surface-deep)] border border-slate-800 text-center">
                      <div className="text-[10px] text-slate-400">Рента</div>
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
                    <div className="p-2 rounded-xl bg-[var(--t-surface-deep)] border border-slate-800 text-center">
                      <div className="text-[10px] text-slate-400">Залог/Выкуп</div>
                      <div className="font-mono-num text-xs font-bold text-slate-200 mt-1">
                        {Math.floor(inspectedTile.price * 0.5)} / {Math.floor(inspectedTile.price * 0.55)}
                      </div>
                    </div>
                  </div>

                  {inspectedTile.rents && inspectedTile.kind === 'property' && (
                    <div className="rounded-xl bg-[var(--t-surface-deep)] border border-slate-800 p-2.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 pb-1 border-b border-slate-800/80">
                        <span>Шкала ренты</span>
                        <span className="font-mono-num text-amber-300">
                          Дом: {inspectedTile.houseCost} {cur}
                        </span>
                      </div>
                      <div className="flex justify-between items-center px-2 py-0.5 rounded font-mono-num text-slate-300">
                        <span>Базовая рента</span>
                        <span>{Math.round(inspectedTile.rents[0] * gameState.rentMultiplier)} {cur}</span>
                      </div>
                      <div className="flex justify-between items-center px-2 py-0.5 rounded font-mono-num text-amber-200">
                        <span>Весь квартал (×2)</span>
                        <span>{Math.round(inspectedTile.rents[0] * 2 * gameState.rentMultiplier)} {cur}</span>
                      </div>
                      {inspectedTile.rents.slice(1).map((r, idx) => {
                        const lvl = idx + 1;
                        const activeLvl =
                          inspectedOwn && !inspectedOwn.mortgaged && inspectedOwn.houses === lvl;
                        return (
                          <div
                            key={lvl}
                            className={`flex justify-between items-center px-2 py-0.5 rounded font-mono-num ${
                              activeLvl ? 'bg-cyan-400/15 text-cyan-200 font-bold' : 'text-slate-300'
                            }`}
                          >
                            <span>{lvl === 5 ? 'Отель' : `${lvl} ${lvl === 1 ? 'дом' : 'дома'}`}</span>
                            <span>{Math.round(r * gameState.rentMultiplier)} {cur}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {inspectedTile.kind === 'station' && (
                    <div className="rounded-xl bg-[var(--t-surface-deep)] border border-slate-800 p-2.5 space-y-1">
                      {[1, 2, 3, 4].map((count) => (
                        <div
                          key={count}
                          className={`flex justify-between px-2 py-0.5 rounded font-mono-num ${
                            inspectedOwnerStationCount === count
                              ? 'bg-cyan-400/15 text-cyan-200 font-bold'
                              : 'text-slate-300'
                          }`}
                        >
                          <span>{count} {count === 1 ? 'станция' : 'станции'}</span>
                          <span>{Math.round(250 * Math.pow(2, count - 1) * gameState.rentMultiplier)} {cur}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {inspectedTile.kind === 'utility' && (
                    <div className="rounded-xl bg-[var(--t-surface-deep)] border border-slate-800 p-2.5 space-y-1">
                      <div className={`flex justify-between px-2 py-0.5 rounded font-mono-num ${inspectedOwnerUtilityCount === 1 ? 'bg-cyan-400/15 text-cyan-200 font-bold' : 'text-slate-300'}`}>
                        <span>1 компания</span>
                        <span>Сумма кубиков × 40</span>
                      </div>
                      <div className={`flex justify-between px-2 py-0.5 rounded font-mono-num ${inspectedOwnerUtilityCount >= 2 ? 'bg-cyan-400/15 text-cyan-200 font-bold' : 'text-slate-300'}`}>
                        <span>Обе компании</span>
                        <span>Сумма кубиков × 100</span>
                      </div>
                    </div>
                  )}

                  {inspectedOwn && inspectedOwn.ownerId === localPlayerId && (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap gap-2">
                        {inspectedTile.kind === 'property' && inspectedTile.houseCost && (
                          <button
                            type="button"
                            disabled={!canBuildOnInspected}
                            onClick={() => onBuildHouse(inspectedTile.id)}
                            className="flex-1 btn-theme-primary py-2.5 min-h-[42px] text-xs font-bold disabled:opacity-40 whitespace-nowrap"
                          >
                            {inspectedOwn.houses === 4
                              ? `Отель (-${inspectedTile.houseCost} ${cur})`
                              : `Построить дом (-${inspectedTile.houseCost} ${cur})`}
                          </button>
                        )}
                        {canSellHouseOnInspected && inspectedTile.houseCost && (
                          <button
                            type="button"
                            onClick={() => onSellHouse(inspectedTile.id)}
                            className="flex-1 px-3 py-2.5 min-h-[42px] rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <MinusCircle className="w-3.5 h-3.5" />
                            Продать дом (+{Math.floor(inspectedTile.houseCost * 0.5)} {cur})
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!canToggleMortgageOnInspected}
                          onClick={() => onToggleMortgage(inspectedTile.id)}
                          className="flex-1 btn-theme-surface py-2.5 min-h-[42px] text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                        >
                          {inspectedOwn.mortgaged
                            ? `Выкупить (-${Math.floor(inspectedTile.price * 0.55)} ${cur})`
                            : `Заложить (+${Math.floor(inspectedTile.price * 0.5)} ${cur})`}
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
                <div className="text-xs text-slate-300 leading-relaxed">
                  {inspectedTile.kind === 'corner_go' &&
                    `При прохождении клетки «Старт» игрок получает +${gameState.goSalary} ${cur}.`}
                  {inspectedTile.kind === 'corner_parking' &&
                    `Бонус-Зона накапливает штрафы и налоги. Сейчас в банке: ${gameState.parkingPool} ${cur}.`}
                  {inspectedTile.kind === 'corner_jail' &&
                    `Просто в гостях: прямое попадание сюда не сажает под стражу. Под стражу отправляет клетка «Арест» (выход: дубль, штраф ${JAIL_BAIL} ${cur} или карта пропуска).`}
                  {inspectedTile.kind === 'corner_goto_jail' &&
                    'Отправляет фишку игрока прямиком в Тюрьму без выплаты зарплаты круга.'}
                  {inspectedTile.kind === 'chance' &&
                    'Перемешанная колода «Шанс» (14 карт) — случайный бонус, штраф или перемещение.'}
                  {inspectedTile.kind === 'treasury' &&
                    'Перемешанная колода «Общественная казна» (14 карт) — финансовые события и награды.'}
                  {inspectedTile.kind === 'tax' &&
                    `Обязательный налог: -${inspectedTile.taxAmount} ${cur} в фонд Бонус-Зоны.`}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. Pause & GameOver Modals rendered INSIDE GameArena so they rotate upright in Landscape! */}
      <PauseModal
        open={shellState === 'paused'}
        canFinishEarly={canFinishEarly}
        canRestart={canRestart}
        contained={landscapeRotated}
        onResume={onResumePause}
        onFinishEarly={onFinishEarly}
        onRestart={onRestartMatch}
        onExitToTitle={onExitToTitle}
      />

      <GameOverModal
        open={shellState === 'gameover'}
        gameState={gameState}
        localPlayerId={localPlayerId}
        contained={landscapeRotated}
        onPlayAgain={onRestartMatch}
        onExitToTitle={onExitToTitle}
      />
    </div>
  );
}
