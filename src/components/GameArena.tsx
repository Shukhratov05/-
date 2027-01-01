import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CoachTipCard, useCoachTips, type CoachTipId } from './CoachTips';
import {
  AlertTriangle,
  ArrowLeftRight,
  Flag,
  MinusCircle,
  Send,
  Timer,
  UserX,
  X,
} from 'lucide-react';
import {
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
  MonopolyGameState,
  PlayerProfile,
  RareComboInfo,
  ShellState,
  TradeOffer,
} from '../game/types';
import { getBoardSkin } from '../game/boardSkins';
import { flatTableStyle } from '../game/tableScenes';
import { getUiTheme } from '../game/themes';
import {
  AvatarWithFrame,
  ChatEmojiSticker,
} from './IconsAndSprites';
import { CityPhotoTile } from './CityPhotoTile';
import type { HubTab } from './HubOverlay';
import { BoardViewMode, MonopolyBoard } from './MonopolyBoard';
import { tileAccent } from './Board2D';
import { FeedLine } from './FeedLine';
import { BankIcon, BuildIcon, DeedsIcon, HotelMark, HouseMark, KeyIcon, TradeIcon } from './TableIcons';
import { PhoneBoard2D } from './PhoneBoard2D';
import { PhoneStreetsSheet } from './PhoneStreetsSheet';
import {
  PropertyQuickActionModal,
  QuickPropertyActionKind,
} from './PropertyQuickActionModal';
import { arrivalMs, DICE_SHOWN_MS } from '../game/pacing';
import { RareComboOverlay } from './RareComboOverlay';
import { GameOverModal, PauseModal } from './StatusModals';
import { TableMoments } from './TableMoments';
import { TitleDeed } from './TitleDeed';
import { TradeModal } from './TradeModal';
import { TradeOutlookHint } from './ProHints';

/** Pause before an idle turn ends by itself. */
const AUTO_END_TURN_MS = 2600;

/** True for `ms` after a throw. */
function useSinceThrow(seq: number, ms: number): boolean {
  const [passed, setPassed] = useState(seq);
  useEffect(() => {
    const t = setTimeout(() => setPassed(seq), ms);
    return () => clearTimeout(t);
    // the time is set by the throw itself
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seq]);
  return passed !== seq;
}

/** With a «Шанс» or «Казна» card on the table there is something to read first. */
const AUTO_END_TURN_CARD_MS = 5200;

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
  // short explanation when a dimmed dock button is tapped
  const [dockHint, setDockHint] = useState<string | null>(null);
  useEffect(() => {
    if (!dockHint) return;
    const t = window.setTimeout(() => setDockHint(null), 2600);
    return () => clearTimeout(t);
  }, [dockHint]);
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
  const landscapeRotated = isLandscape && viewport.h > viewport.w;
  // The play screen as the player sees it: turned by us, a tall phone counts as a wide one
  const frame = landscapeRotated ? { w: viewport.h, h: viewport.w } : viewport;
  /** Desktops and tablets lying down: room for the match panel beside the board. */
  const deskLayout = frame.w >= 1000 && frame.h >= 560 && frame.w > frame.h;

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
  const rollSeq = gameState.lastDiceRollSeq ?? 0;
  const diceBusy = useSinceThrow(rollSeq, DICE_SHOWN_MS) || rollingAnim;
  // the figure walks after the dice: the street, the card and the buttons wait for it
  const moving = useSinceThrow(rollSeq, arrivalMs(gameState, Boolean(botsFast))) || rollingAnim;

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
  const auctionTurnBidderId = auction
    ? auction.activeBidderIds[auction.turnBidderIndex]
    : null;
  const localGamePlayer =
    gameState.players.find((p) => p.id === localPlayerId) ?? null;
  const inspectedTile =
    selectedTileId !== null ? tiles[selectedTileId] : null;
  const inspectedOwn =
    inspectedTile ? gameState.ownership[inspectedTile.id] : undefined;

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
    if (!deskLayout) setDrawerOpen(true);
  };

  const uiTheme = getUiTheme(profile.equipped.theme);
  const arenaBgStyle: React.CSSProperties = flatTableStyle(profile.equipped.background);

  const containerClassName = landscapeRotated
    ? 'fixed top-1/2 left-1/2 z-20 flex flex-col overflow-hidden'
    : 'h-dvh w-full flex flex-col overflow-hidden';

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

  // Shared 4-tab Panel Content (Chronicle [Default] | Players | Assets | Chat)
  const renderDockTabsContent = () => (
    <div className="match-panel flex-1 min-h-0 overflow-hidden flex flex-col">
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
          className={`min-h-[44px] px-1 text-[13px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
            dockTab === 'log' ? 'tab-theme-active' : 'theme-muted hover:text-white'
          }`}
        >
          <span>Хроника</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={dockTab === 'players'}
          data-dock-tab="players"
          onClick={() => setDockTab('players')}
          className={`min-h-[44px] px-1 text-[13px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
            dockTab === 'players' ? 'tab-theme-active' : 'theme-muted hover:text-white'
          }`}
        >
          <span>Игроки</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={dockTab === 'assets'}
          data-dock-tab="assets"
          onClick={() => setDockTab('assets')}
          className={`min-h-[44px] px-1 text-[13px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
            dockTab === 'assets' ? 'tab-theme-active' : 'theme-muted hover:text-white'
          }`}
        >
          <span>Активы{myOwnedEntries.length > 0 ? ` (${myOwnedEntries.length})` : ''}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={dockTab === 'chat'}
          data-dock-tab="chat"
          onClick={() => setDockTab('chat')}
          className={`min-h-[44px] px-1 text-[13px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
            dockTab === 'chat' ? 'tab-theme-active' : 'theme-muted hover:text-white'
          }`}
        >
          <span>Чат</span>
        </button>
      </div>

      {dockTab === 'log' ? (
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-1" data-testid="match-chronicle-panel">
          {gameState.logs.length === 0 ? (
            <div className="py-6 text-center text-[13px] theme-muted">События партии появятся здесь после первого броска</div>
          ) : (
            gameState.logs
              .slice(0, 35)
              .map((log, idx) => (
                <FeedLine
                  key={log.id}
                  log={log}
                  players={gameState.players}
                  wrap
                  className={`py-[7px] text-[13px] leading-snug border-b border-[var(--pb-line)] last:border-0 ${idx === 0 ? '' : 'opacity-90'}`}
                />
              ))
          )}
        </div>
      ) : dockTab === 'players' ? (
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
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
                      <div className="text-[14px] font-bold text-white truncate flex items-center gap-1.5">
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
                      <div className="text-[12px] text-slate-400 truncate">
                        {p.bankrupt
                          ? 'Банкрот'
                          : `${tiles[p.position].shortName} · улиц: ${ownedTiles.length}`}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="font-mono-num text-sm font-bold text-amber-300">
                        {p.money.toLocaleString('ru-RU')} {cur}
                      </div>
                      <div className="font-mono-num text-[11.5px] text-slate-400">
                        капитал {calculateNetWorth(gameState, p.id).toLocaleString('ru-RU')}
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
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-[11.5px] text-slate-200 ${
                            own.mortgaged ? 'opacity-55 line-through' : ''
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: dotColor }}
                          />
                          <span className="font-medium">{tile.shortName}</span>
                          {own.houses > 0 && (
                            <span className="inline-flex items-center gap-0.5 font-mono-num text-[11px] font-bold">
                              {own.houses === 5 ? <HotelMark size={8} /> : <><HouseMark size={8} /> {own.houses}</>}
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
        <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5">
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
            <span className="text-[11.5px] text-slate-400">Нажмите, чтобы открыть карту</span>
          </div>
          {visibleOwnedEntries.length === 0 ? (
            <div className="py-6 px-3 text-center rounded-xl bg-[var(--t-surface-deep)] border border-slate-800/80 text-xs text-slate-400">
              {assetsFilter === 'mine'
                ? 'У вас пока нет приобретённых городов'
                : 'Пока никто не купил ни одного города'}
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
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
                          <span className="text-[14px] font-bold text-white truncate flex items-center gap-1.5">
                            <span className="truncate">{tile.name}</span>
                            {tile.group && (() => {
                              const prog = actionHints.colorGroupProgress[tile.group];
                              if (!prog || own.ownerId !== localPlayerId) return null;
                              return (
                                <span
                                  className={`text-[11px] font-mono-num font-bold px-1 rounded shrink-0 ${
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
                        <div className="text-[12px] text-slate-400 flex items-center justify-between mt-0.5">
                          <span>
                            Цена <strong className="font-mono-num text-amber-300">{tile.price}</strong>
                          </span>
                          <span>
                            {own.mortgaged
                              ? 'В залоге'
                              : own.houses === 5
                              ? 'Отель'
                              : own.houses > 0
                              ? `Домов: ${own.houses}`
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
        <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5">
          <div className="flex-1 min-h-36 overflow-y-auto space-y-2 pr-1">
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
    !moving &&
    !gameState.pendingTrade &&
    !tradeModalOpen &&
    !quickActionModal &&
    !phoneBusy &&
    !streetsOpen &&
    !drawerOpen &&
    selectedTileId === null &&
    !canBuildSomewhere;
  const autoEndMs = gameState.draws?.length ? AUTO_END_TURN_CARD_MS : AUTO_END_TURN_MS;
  const onEndTurnRef = useRef(onEndTurn);
  onEndTurnRef.current = onEndTurn;
  useEffect(() => {
    if (!autoEndTurn) return;
    const t = setTimeout(() => onEndTurnRef.current(), autoEndMs);
    return () => clearTimeout(t);
  }, [autoEndTurn, autoEndMs, gameState.turnNumber, gameState.currentPlayerIndex, gameState.lastDiceRollSeq]);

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

  // Property Action Buttons Definition (the dock of the desktop screen)
  const dockActions = [
    {
      id: 'trade' as const,
      label: 'Обмен',
      icon: TradeIcon,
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
      icon: BuildIcon,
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
      icon: DeedsIcon,
      active: myOwnedEntries.length > 0,
      badge: actionHints.monopolyGroups.length,
      highlightBadge: false,
      onClick: () => setQuickActionModal('sell'),
    },
    {
      id: 'mortgage' as const,
      label: 'Заложить',
      icon: BankIcon,
      active: canMortgageAny,
      badge: isDebtRecovery ? actionHints.mortgageableTileIds.length : 0,
      highlightBadge: isDebtRecovery,
      onClick: () => setQuickActionModal('mortgage'),
    },
    {
      id: 'redeem' as const,
      label: 'Выкупить',
      icon: KeyIcon,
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
      <PhoneBoard2D
        gameState={gameState}
        localPlayerId={localPlayerId}
        skin={getBoardSkin(profile.equipped.board)}
        diceSkinId={activePlayer.equipped.dice}
        coins={profile.coins}
        muted={muted}
        online={Boolean(roomCode)}
        rollingAnim={diceBusy}
        moving={moving}
        shaking={rollingAnim}
        jailBail={JAIL_BAIL}
        viewMode={viewMode}
        sideways={isLandscape || deskLayout}
        frame={frame}
        desk={deskLayout ? { panel: renderDockTabsContent(), actions: dockActions } : undefined}
        renderBoard={(peekTileId, onTapTile) => (
          <MonopolyBoard
            gameState={gameState}
            boardSkinId={profile.equipped.board}
            backgroundSkinId={profile.equipped.background}
            rollingAnim={rollingAnim}
            fast={Boolean(botsFast)}
            landscapeRotated={landscapeRotated}
            viewMode={viewMode}
            onSelectTile={onTapTile}
            onOpenTileDetails={setSelectedTileId}
            localPlayerId={localPlayerId}
            selectedTileId={peekTileId}
            canRollDice={isMyTurn && gameState.phase === 'awaiting_roll'}
            onRoll={onRoll}
          />
        )}
        botsFast={botsFast}
        cashDeltas={cashDeltas}
        tip={
          coachTip ? (
            <CoachTipCard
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
        autoEndMs={autoEndTurn ? autoEndMs : null}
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

      {/* =====================================================================
          IN-ARENA OVERLAYS & POPUPS (ALL RENDER INSIDE ROTATED LANDSCAPE STAGE!)
          Zero sideways popups in landscape mode!
          ===================================================================== */}

      {dockHint && (
        <div
          role="status"
          data-testid="dock-hint"
          className="fixed left-1/2 -translate-x-1/2 top-[118px] z-[70] max-w-[340px] w-[calc(100%-32px)] px-3 py-2 rounded-xl bg-slate-900/95 border border-cyan-400/40 text-[12px] text-white text-center shadow-xl"
        >
          {dockHint}
        </div>
      )}

      {streetsOpen && (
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

      <TableMoments gameState={gameState} localPlayerId={localPlayerId} />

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
            {renderDockTabsContent()}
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
                  {sender?.name || 'Игрок'}{' '}
                  {sender && gameState.botTradeAttempts?.[`counter:${sender.id}:${localPlayerId}`] === gameState.turnNumber
                    ? 'предлагает свои условия'
                    : 'предлагает обмен'}
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl theme-surface-deep border border-emerald-500/30 space-y-1">
                  <div className="text-[12.5px] font-bold text-emerald-300">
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
                        <span className="text-[13.5px] font-semibold text-white truncate flex-1">{t?.shortName}</span>
                        <span className="font-mono-num text-[12px] theme-muted shrink-0">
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
                  <div className="text-[12.5px] font-bold text-rose-300">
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
                        <span className="text-[13.5px] font-semibold text-white truncate flex-1">{t?.shortName}</span>
                        <span className="font-mono-num text-[12px] theme-muted shrink-0">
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
                  className="flex-1 btn-theme-primary py-2.5 min-h-[48px] font-display text-[15px] font-bold"
                >
                  Принять
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCounterOfferTarget(pendingTrade);
                    setTradeModalOpen(true);
                  }}
                  className="btn-theme-secondary px-3 py-2.5 min-h-[48px] text-[13px] font-bold whitespace-nowrap"
                >
                  Встречное
                </button>
                <button
                  type="button"
                  onClick={onDeclineTrade}
                  className="btn-theme-surface px-3 py-2.5 min-h-[48px] text-[13px] font-bold"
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
          <TitleDeed tile={inspectedTile} gameState={gameState} localPlayerId={localPlayerId} onClose={() => setSelectedTileId(null)}>
            {inspectedOwn && inspectedOwn.ownerId === localPlayerId && (
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap gap-2">
                  {inspectedTile.kind === 'property' && inspectedTile.houseCost && (
                    <button
                      type="button"
                      disabled={!canBuildOnInspected}
                      onClick={() => onBuildHouse(inspectedTile.id)}
                      className="flex-1 btn-theme-primary py-2 min-h-[46px] text-[13px] font-bold disabled:opacity-40 whitespace-nowrap"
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
                      className="flex-1 btn-theme-surface px-2 py-2 min-h-[46px] text-[13px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                    >
                      <MinusCircle className="w-3.5 h-3.5" />
                      Продать дом (+{Math.floor(inspectedTile.houseCost * 0.5)} {cur})
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!canToggleMortgageOnInspected}
                    onClick={() => onToggleMortgage(inspectedTile.id)}
                    className="flex-1 btn-theme-surface px-2 py-2 min-h-[46px] text-[13px] font-bold disabled:opacity-40 whitespace-nowrap"
                  >
                    {inspectedOwn.mortgaged
                      ? `Выкупить (-${Math.floor(inspectedTile.price * 0.55)} ${cur})`
                      : `Заложить (+${Math.floor(inspectedTile.price * 0.5)} ${cur})`}
                  </button>
                </div>
                {buildDisabledReason && (
                  <div className="text-[12.5px] theme-muted text-center">
                    {buildDisabledReason}
                  </div>
                )}
              </div>
            )}
          </TitleDeed>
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
