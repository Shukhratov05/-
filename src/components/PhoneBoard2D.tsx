/**
 * The play screen for a phone, designed on its own (not a squeezed desktop). One screen for
 * every view (flat, 3D, track) and both ways of holding the phone:
 *  - top: match controls and the players (tap a player to see their streets on the board);
 *  - middle: a square board as wide as the screen; its centre always shows the one thing
 *    that matters now (dice, the street for sale, the auction, a card, the last event)
 *    or the street the player tapped;
 *  - below the board: the latest events and the player's own cards lying on the table;
 *  - bottom, under the thumb: the action buttons, always in the same place, and the dock.
 * Held sideways, the board takes the middle at full height, the controls and events go to
 * its left, the players and the action buttons to its right.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  Coins,
  FastForward,
  Grid2X2,
  MoreHorizontal,
  Pause,
  Rows3,
  SmilePlus,
  Trophy,
  Volume2,
  VolumeX,
  RotateCw,
  MessageCircle,
} from 'lucide-react';
import { getBoardTiles } from '../game/catalog';
import { getPlayerActionHints } from '../game/monopolyEngine';
import { seatInk } from '../game/themes';
import type { MonopolyGameState } from '../game/types';
import type { BoardSkin } from '../game/boardSkins';
import { Board2D, BoardCentre, boardNotice, fmt, type Peek } from './Board2D';
import { DeedRack } from './DeedRack';
import { FeedLine } from './FeedLine';
import { useDrawnCard } from './FortuneCard';
import type { BoardViewMode } from './MonopolyBoard';
import { PlayerPlate } from './PlayerPlate';
import { BankIcon, ChronicleIcon, DeedsIcon, DicePairIcon, GavelIcon, PawnsIcon, TradeIcon } from './TableIcons';
import { CustomBid, DecisionHint } from './ProHints';

export interface DeskAction {
  id: string;
  label: string;
  icon: typeof TradeIcon;
  active: boolean;
  badge: number;
  highlightBadge: boolean;
  onClick: () => void;
}

export interface PhoneBoard2DProps {
  gameState: MonopolyGameState;
  localPlayerId: string;
  skin: BoardSkin;
  diceSkinId: string;
  coins: number;
  muted: boolean;
  online: boolean;
  /** The dice are in the hand or still rolling. */
  rollingAnim: boolean;
  /** The same, and until the figure stands on its cell. */
  moving: boolean;
  /** The local player shakes the dice, the result is not known yet. */
  shaking: boolean;
  jailBail: number;
  viewMode: BoardViewMode;
  /** The phone lies on its side (or the player turned the screen). */
  sideways: boolean;
  /** Size of the screen as the player sees it (turned with the phone), px. */
  frame: { w: number; h: number };
  /** Desktop: the match panel (events, players, streets, chat) and a dock with every action. */
  desk?: { panel: React.ReactNode; actions: DeskAction[] };
  /** The board in the 3D and track views; the flat one is drawn here. */
  renderBoard: (peekTileId: number | null, onTapTile: (tileId: number) => void) => React.ReactNode;
  botsFast?: boolean;
  cashDeltas: Array<{ id: string; playerId: string; amount: number }>;
  tip?: React.ReactNode;
  timer?: React.ReactNode;
  tradeBadge: boolean;
  canTrade: boolean;
  autoEndMs?: number | null;
  onChangeViewMode: (mode: BoardViewMode) => void;
  onToggleBotsFast?: () => void;
  onExit: () => void;
  onToggleMute: () => void;
  onRotate: () => void;
  onReactions: () => void;
  onLeaderboard: () => void;
  onShop: () => void;
  onOpenLog: () => void;
  onOpenPlayers: () => void;
  onOpenChat: () => void;
  onOpenTrade: () => void;
  onOpenStreets: () => void;
  onOpenTileDetails: (tileId: number) => void;
  /** True while the player is reading something: the turn must not end by itself. */
  onBusyChange: (busy: boolean) => void;
  onRoll: () => void;
  onBuy: () => void;
  onDecline: () => void;
  onAuctionBid: (amount: number) => void;
  onAuctionPass: () => void;
  onPayBail: () => void;
  onUseJailCard: () => void;
  onCancelPurchase?: () => void;
  onDeclareBankruptcy: () => void;
  onEndTurn: () => void;
}

export function PhoneBoard2D(props: PhoneBoard2DProps) {
  const { gameState, localPlayerId, rollingAnim, moving } = props;
  const tiles = getBoardTiles(gameState.editionId);
  const cur = gameState.currencySymbol || 'M';
  const me = gameState.players.find((p) => p.id === localPlayerId);
  const active = gameState.players[gameState.currentPlayerIndex];
  const isMyTurn = active?.id === localPlayerId;
  const auction = gameState.phase === 'awaiting_auction' ? gameState.auction ?? null : null;
  const auctionTurnId = auction ? auction.activeBidderIds[auction.turnBidderIndex] : null;
  const myBid = auctionTurnId === localPlayerId;
  const myDebt = gameState.phase === 'awaiting_debt' && gameState.debtorId === localPlayerId;
  const pending = gameState.pendingTileId != null ? tiles[gameState.pendingTileId] : null;
  const creditTile = gameState.purchaseDebtTileId != null ? tiles[gameState.purchaseDebtTileId] : null;
  const myCash = me?.money ?? 0;
  const hints = useMemo(() => getPlayerActionHints(gameState, localPlayerId), [gameState, localPlayerId]);

  // What the player tapped: a street or a player. A new decision of theirs closes it.
  const [peek, setPeek] = useState<Peek>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [ownBid, setOwnBid] = useState(false);
  useEffect(() => setOwnBid(false), [myBid]);
  const needsMe = (isMyTurn && gameState.phase === 'awaiting_buy') || myBid || myDebt;
  useEffect(() => {
    if (needsMe) setPeek(null);
  }, [needsMe, gameState.phase, gameState.pendingTileId]);
  useEffect(() => setPeek(null), [gameState.id]);
  const { onBusyChange } = props;
  const busy = peek !== null || menuOpen;
  useEffect(() => {
    onBusyChange(busy);
    return () => onBusyChange(false);
  }, [busy, onBusyChange]);
  const tapTile = React.useCallback(
    (id: number) => setPeek((prev) => (prev?.kind === 'tile' && prev.id === id ? null : { kind: 'tile', id })),
    []
  );

  // The board is a square: as wide as the screen, or as tall as the rest of the screen lets it be
  const { sideways, viewMode, frame, desk } = props;
  const flat = viewMode === 'map';
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setStage({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sideways]);
  const side = Math.max(240, Math.min(stage.w, stage.h));
  // Under the board: a tip or the latest events, then the player's cards. The 3D view gets
  // the height it needs and leaves the same strip below itself.
  const below = sideways ? 0 : flat ? stage.h - side - 8 : Math.min(150, stage.h * 0.27);
  const tipShown = Boolean(props.tip) && (sideways || below >= 62);
  const rackH = below >= 78 ? Math.min(98, Math.max(46, below - 62)) : below >= 58 ? 34 : 0;
  const feedRoom = below - rackH - (tipShown ? 70 : 0) - 6;
  const feedLines = Math.max(0, Math.min(5, Math.floor(feedRoom / 21)));
  /** Very short phones: the capital is shown in the player's card only. */
  const short = !sideways && frame.h < 620;

  const phaseText = auction
    ? 'аукцион'
    : gameState.phase === 'awaiting_debt'
    ? 'долг'
    : gameState.phase === 'awaiting_buy'
    ? 'решает, покупать ли'
    : gameState.phase === 'awaiting_roll'
    ? active?.inJail
      ? 'в тюрьме'
      : gameState.consecutiveDoubles > 0
      ? 'дубль, ещё бросок!'
      : 'бросок'
    : 'конец хода';

  /* ---------- actions ---------- */
  // on its side the panel is narrow: the main button takes a row, the rest go under it
  const bid = 'btn-theme-primary flex-1 min-w-0 min-h-[54px] px-2 text-[17px] font-display font-bold inline-flex items-center justify-center gap-2 disabled:opacity-40';
  const primary = `${bid} ${props.sideways ? 'basis-full' : ''}`;
  const secondary = `btn-theme-surface min-h-[54px] px-3 text-[13px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-40 ${props.sideways ? 'grow' : ''}`;
  let actions: React.ReactNode;
  if (moving && isMyTurn) {
    // the dice roll, then the figure walks: nothing to decide yet
    actions = (
      <button type="button" className={primary} disabled>
        <DicePairIcon className="w-6 h-6" /> {rollingAnim ? 'Бросаем…' : 'Идём…'}
      </button>
    );
  } else if (myDebt) {
    actions = (
      <>
        <button type="button" className={primary} onClick={props.onOpenStreets} data-testid="phone-raise-money">
          <BankIcon className="w-5 h-5" /> Собрать деньги
        </button>
        {creditTile && props.onCancelPurchase ? (
          <button type="button" className={secondary} onClick={props.onCancelPurchase} data-testid="cancel-credit-purchase">
            Отказаться
          </button>
        ) : (
          <button type="button" className={`${secondary} pb-text-bad`} onClick={props.onDeclareBankruptcy}>
            Сдаться
          </button>
        )}
      </>
    );
  } else if (auction && myBid) {
    const price = tiles[auction.tileId].price;
    const step = (k: number) => Math.max(50, Math.round((price * k) / 50) * 50);
    const min = auction.highestBidderId === null ? auction.currentBid : auction.currentBid + auction.minIncrement;
    const bids = Array.from(new Set([min, auction.currentBid + step(0.1)])).filter((b) => b >= min);
    actions = ownBid ? (
      <CustomBid min={min} max={myCash} step={auction.minIncrement} narrow={sideways} onBid={props.onAuctionBid} onClose={() => setOwnBid(false)} />
    ) : (
      <>
        <button type="button" className={`${secondary} grow-0 pb-text-bad`} onClick={props.onAuctionPass}>
          Пас
        </button>
        {bids.map((b) => (
          <button key={b} type="button" disabled={myCash < b} className={`${bid} font-mono-num`} onClick={() => props.onAuctionBid(b)} aria-label={`Ставка ${b}`}>
            {fmt(b)}
          </button>
        ))}
        <button type="button" disabled={myCash < min} className={`${secondary} grow-0`} onClick={() => setOwnBid(true)}>
          Своя
        </button>
      </>
    );
  } else if (isMyTurn && gameState.phase === 'awaiting_buy' && pending) {
    const lack = pending.price - myCash;
    actions = (
      <>
        <button type="button" className={primary} onClick={props.onBuy}>
          {lack > 0 ? (
            <span className="leading-tight text-[13.5px]">
              Купить<span className="block text-[11px] font-semibold opacity-80">и заложить на {fmt(lack)}</span>
            </span>
          ) : (
            `Купить за ${fmt(pending.price)}`
          )}
        </button>
        <button type="button" className={secondary} onClick={props.onDecline}>
          <GavelIcon className="w-[18px] h-[18px]" /> Аукцион
        </button>
      </>
    );
  } else if (isMyTurn && gameState.phase === 'awaiting_roll') {
    actions = (
      <>
        <button type="button" className={primary} onClick={props.onRoll}>
          <DicePairIcon className="w-6 h-6" /> {active.inJail ? 'Бросить' : 'Бросить кубики'}
        </button>
        {active.inJail && (
          <button type="button" className={secondary} disabled={active.money < props.jailBail} onClick={props.onPayBail}>
            Штраф {props.jailBail}
          </button>
        )}
        {active.inJail && active.jailFreeCards > 0 && (
          <button type="button" className={secondary} onClick={props.onUseJailCard}>
            Пропуск
          </button>
        )}
      </>
    );
  } else if (isMyTurn && gameState.phase === 'awaiting_end_turn') {
    actions = (
      <button
        type="button"
        onClick={props.onEndTurn}
        className="pb-btn-done relative overflow-hidden flex-1 min-h-[54px] text-[17px] font-display font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98]"
      >
        <Check className="w-5 h-5 stroke-[2.8]" /> Завершить ход
        {props.autoEndMs ? (
          <span
            key={`${gameState.turnNumber}_${gameState.lastDiceRollSeq}`}
            className="absolute bottom-0 left-0 h-1 bg-current opacity-60 animate-auto-end"
            style={{ animationDuration: `${props.autoEndMs}ms` }}
          />
        ) : null}
      </button>
    );
  } else {
    const who = auction
      ? gameState.players.find((p) => p.id === auctionTurnId)
      : gameState.phase === 'awaiting_debt'
      ? gameState.players.find((p) => p.id === gameState.debtorId)
      : active;
    actions = (
      <div className="pb-wait flex-1 min-h-[54px] flex items-center justify-center gap-2 text-[14px] px-3">
        <span className="w-2.5 h-2.5 rounded-full animate-pulse" style={{ backgroundColor: who?.color }} />
        <span className="truncate">
          {auction ? `Ставит ${who?.name}` : gameState.phase === 'awaiting_debt' ? `${who?.name} гасит долг` : `Ходит ${who?.name}`}…
        </span>
      </div>
    );
  }

  const round = gameState.maxRounds
    ? `${Math.min(gameState.turnNumber, gameState.maxRounds)}/${gameState.maxRounds}`
    : String(gameState.turnNumber);
  const views: Array<[BoardViewMode, string, typeof Box]> = [
    ['map', '2D', Grid2X2],
    ['3d', '3D', Box],
    ['track', 'Лента', Rows3],
  ];
  const buildable = hints.buildableTileIds.length;
  const myStreets = Object.values(gameState.ownership).filter((o) => o.ownerId === localPlayerId).length;

  /* ---------- the parts, laid out differently upright and sideways ---------- */
  const controls = (
    <>
      <button type="button" onClick={props.onExit} aria-label="Пауза и выход" className="pb-tool shrink-0 w-11 h-11 flex items-center justify-center">
        <Pause className="w-[18px] h-[18px] fill-current" strokeWidth={0} />
      </button>
      <div className="min-w-0 leading-tight" title="После последнего раунда побеждает самый богатый" data-testid="round-counter">
        <div className="text-[11px] theme-muted">Раунд</div>
        <div className="font-mono-num text-[14px] font-bold whitespace-nowrap">{round}</div>
      </div>
    </>
  );
  const tabs = (
    <div className={`pb-tabs inline-flex p-[3px] ${sideways ? 'w-full' : ''}`} role="tablist" aria-label="Вид доски">
      {views.map(([mode, label, Icon]) => (
        <button
          key={mode}
          type="button"
          role="tab"
          aria-selected={viewMode === mode}
          onClick={() => props.onChangeViewMode(mode)}
          className={`relative h-[38px] min-w-[44px] px-2 min-[390px]:px-2.5 rounded-md text-[13px] font-bold inline-flex items-center justify-center gap-1 before:absolute before:-inset-y-1 before:inset-x-0 ${sideways ? 'flex-1' : ''} ${viewMode === mode ? 'tab-theme-active' : 'theme-muted'}`}
        >
          {!sideways && <Icon className="w-3.5 h-3.5 hidden min-[430px]:block" />} {label}
        </button>
      ))}
    </div>
  );
  // a small phone on its side has no room for this one: it moves into the menu
  const speedInMenu = Boolean(props.onToggleBotsFast) && sideways && frame.w < 780;
  const speed = props.onToggleBotsFast && !speedInMenu && (
    <button
      type="button"
      onClick={props.onToggleBotsFast}
      aria-pressed={Boolean(props.botsFast)}
      aria-label="Скорость ботов"
      data-testid="bots-fast-toggle"
      className="pb-tool shrink-0 max-[339px]:hidden h-11 px-2 text-[13px] font-bold inline-flex items-center gap-1"
    >
      {!sideways && <FastForward className="w-4 h-4 fill-current max-[389px]:hidden" strokeWidth={0} />} {props.botsFast ? '×2' : '×1'}
    </button>
  );
  const more = (
    <>
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        aria-expanded={menuOpen}
        aria-label="Ещё: звук, реакции, магазин"
        className="pb-tool shrink-0 w-11 h-11 flex items-center justify-center"
      >
        <MoreHorizontal className="w-5 h-5" strokeWidth={3} />
      </button>
      {menuOpen && (
        <>
          <button type="button" aria-label="Закрыть меню" className="fixed inset-0 z-0 cursor-default" onClick={() => setMenuOpen(false)} />
          <div className={`absolute z-10 top-[52px] w-60 theme-surface pb-menu shadow-2xl p-1.5 ${sideways ? 'left-1' : 'right-1.5'}`} role="menu">
            {(
              [
                ...(speedInMenu ? [[FastForward, props.botsFast ? 'Боты ходят быстро' : 'Боты ходят обычно', props.onToggleBotsFast!]] : []),
                [SmilePlus, 'Отправить реакцию', props.onReactions],
                [props.muted ? VolumeX : Volume2, props.muted ? 'Включить звук' : 'Выключить звук', props.onToggleMute],
                ...(desk ? [] : [[RotateCw, sideways ? 'Повернуть обратно' : 'Повернуть экран', props.onRotate]]),
                [Trophy, 'Рейтинг', props.onLeaderboard],
                [Coins, `Магазин · ${fmt(props.coins)} коинов`, props.onShop],
              ] as Array<[typeof Box, string, () => void]>
            ).map(([Icon, label, act]) => (
              <button
                key={label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  act();
                }}
                className="w-full min-h-[44px] px-3 rounded-lg flex items-center gap-3 text-left text-[14px] font-semibold active:bg-[var(--pb-press)]"
              >
                <Icon className="w-4 h-4 theme-accent-text shrink-0" /> {label}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );

  // Players: tap one to light up their streets
  const count = gameState.players.length;
  const players = (
    <div
      className={`shrink-0 grid ${desk ? 'gap-y-[18px] pt-5' : sideways ? 'grid-cols-2 gap-x-1.5 gap-y-3 pt-2.5' : 'gap-1 px-1.5 pt-3'}`}
      style={sideways ? undefined : { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      data-testid="phone-players"
    >
      {gameState.players.map((p) => {
        const on = peek?.kind === 'player' && peek.id === p.id;
        return (
          <PlayerPlate
            key={p.id}
            player={p}
            gameState={gameState}
            turn={p.id === active?.id}
            picked={on}
            you={p.id === localPlayerId}
            wide={Boolean(desk) || (!sideways && frame.w >= 640)}
            showWorth={!short}
            onClick={() => setPeek(on ? null : { kind: 'player', id: p.id })}
            label={`${p.name}: ${fmt(p.money)} ${cur}. Показать улицы`}
          >
            {props.cashDeltas
              .filter((d) => d.playerId === p.id)
              .slice(-1)
              .map((d) => (
                <span
                  key={d.id}
                  data-testid="floating-cash-delta"
                  className={`pointer-events-none absolute -bottom-3 left-1/2 -translate-x-1/2 z-40 font-mono-num text-[12px] font-black px-1.5 py-0.5 rounded-md bg-black/90 whitespace-nowrap animate-cash-drop ${
                    d.amount > 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {d.amount > 0 ? '+' : '−'}
                  {fmt(Math.abs(d.amount))}
                </span>
              ))}
          </PlayerPlate>
        );
      })}
    </div>
  );

  const openCard = useDrawnCard(gameState, localPlayerId, moving, Boolean(props.botsFast));
  const centre = {
    gameState,
    localPlayerId,
    side,
    rollingAnim,
    moving,
    shaking: props.shaking,
    peek,
    onClosePeek: () => setPeek(null),
    onOpenTileDetails: props.onOpenTileDetails,
    canTrade: props.canTrade,
    onOpenTrade: props.onOpenTrade,
    drawn: openCard.draw,
    onCloseDrawn: openCard.close,
  };
  // Over the 3D view the same cards lie at its lower edge, so the board stays in sight
  const notice = flat ? null : boardNotice(centre);
  const board = flat ? (
    stage.w > 0 && (
      <Board2D gameState={gameState} skin={props.skin} side={side} peek={peek} onTapTile={tapTile} diceBusy={rollingAnim} fast={Boolean(props.botsFast)}>
        <BoardCentre {...centre} diceSkinId={props.diceSkinId} onRoll={props.onRoll} />
      </Board2D>
    )
  ) : (
    <div className={`pb-view relative flex-1 min-h-0 ${sideways || viewMode === 'track' ? 'w-full' : 'pb-view-wide w-[calc(100%+12px)]'}`}>
      {props.renderBoard(peek?.kind === 'tile' ? peek.id : null, tapTile)}
      {moving && !rollingAnim && gameState.lastDice && viewMode === '3d' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center" role="status">
          <div className="paper animate-deal rounded-xl px-5 py-2 text-center" data-testid="roll-result">
            <div className="text-[13px] leading-tight">{isMyTurn ? 'Вам выпало' : `${active?.name}: выпало`}</div>
            <div className="font-display font-extrabold text-[30px] leading-none mt-0.5">{gameState.lastDice[0] + gameState.lastDice[1]}</div>
            <div className="font-mono-num text-[12.5px] leading-tight mt-0.5">
              {gameState.lastDice[0]} + {gameState.lastDice[1]}
            </div>
          </div>
        </div>
      )}
      {notice && (
        <div className="pointer-events-none absolute inset-x-0 bottom-2 z-30 flex justify-center px-3">
          <div className="pointer-events-auto w-full max-w-[300px]" style={openCard.draw || gameState.phase !== 'awaiting_debt' ? { height: Math.min(290, stage.h * 0.56) } : undefined}>
            {notice}
          </div>
        </div>
      )}
    </div>
  );

  const feed = (lines: number, wrap: boolean) => (
    <button
      type="button"
      onClick={props.onOpenLog}
      aria-label="Открыть хронику"
      className={`pb-feed w-full text-left overflow-hidden ${sideways ? 'flex-1 min-h-0 flex flex-col justify-start gap-1 py-1' : 'px-2.5'}`}
      data-testid="phone-feed"
    >
      {gameState.logs.slice(0, lines).map((l, i) => (
        <FeedLine
          key={l.id}
          log={l}
          players={gameState.players}
          wrap={wrap}
          className={wrap ? 'text-[12px] leading-[1.3]' : `h-[21px] ${i === 0 ? 'text-[13.5px]' : 'text-[12.5px]'}`}
          style={{ opacity: Math.max(0.76, 1 - i * 0.09) }}
        />
      ))}
    </button>
  );

  // The number that matters for this decision takes the place of the last throw;
  // beside the board the panel is narrow, so it gets its own line
  const narrow = sideways;
  const dice = !props.timer && gameState.lastDice && (
    <span className="theme-muted font-mono-num inline-flex items-center gap-1 whitespace-nowrap">
      <DicePairIcon className="w-4 h-4" /> {gameState.lastDice[0]} + {gameState.lastDice[1]}
    </span>
  );
  const hint = (otherwise: React.ReactNode) => (
    <DecisionHint gameState={gameState} localPlayerId={localPlayerId} quiet={moving} otherwise={otherwise} />
  );

  // Actions: always here, under the thumb
  const turnPanel = (
    <section className={`shrink-0 ${sideways ? 'pb-1' : 'px-2 pb-1.5'}`} aria-label="Действия хода" data-testid={sideways ? 'landscape-turn-cta' : 'phone-actions'}>
      <div className="flex items-center justify-between gap-2 h-7 px-0.5 text-[13px]" data-testid="turn-owner">
        <span className="truncate font-bold" style={{ color: isMyTurn || !active ? undefined : seatInk(active.color) }}>
          {isMyTurn ? 'Ваш ход' : active?.name}
          <span className="theme-muted font-normal"> · {isMyTurn && gameState.phase === 'awaiting_buy' ? 'покупка' : phaseText}</span>
        </span>
        {!narrow && hint(dice)}
        {narrow && dice}
        {props.timer}
      </div>
      {narrow && <div className="flex px-0.5 pb-1 text-[12.5px] empty:hidden">{hint(null)}</div>}
      <div className={`flex items-stretch gap-1.5 ${sideways ? 'flex-wrap' : ''}`}>{actions}</div>
    </section>
  );

  const dockItems: DeskAction[] = desk?.actions ?? [
    { id: 'trade', icon: TradeIcon, label: 'Обмен', onClick: props.onOpenTrade, badge: props.tradeBadge ? 1 : 0, highlightBadge: true, active: props.canTrade || props.tradeBadge },
    { id: 'streets', icon: DeedsIcon, label: 'Мои улицы', onClick: props.onOpenStreets, badge: buildable || myStreets, highlightBadge: buildable > 0, active: myStreets > 0 },
    { id: 'players', icon: PawnsIcon, label: 'Игроки', onClick: props.onOpenPlayers, badge: 0, highlightBadge: false, active: true },
    props.online
      ? { id: 'chat', icon: MessageCircle as typeof TradeIcon, label: 'Чат', onClick: props.onOpenChat, badge: 0, highlightBadge: false, active: true }
      : { id: 'log', icon: ChronicleIcon, label: 'Хроника', onClick: props.onOpenLog, badge: 0, highlightBadge: false, active: true },
  ];
  const dock = (
    <nav
      className={`pb-dock shrink-0 grid gap-1 ${desk ? 'grid-cols-5 -mx-2 pt-1.5' : sideways ? 'grid-cols-2 pt-1.5' : 'grid-cols-4 px-1.5 pt-1 pb-[max(4px,env(safe-area-inset-bottom))]'}`}
      aria-label="Меню партии"
    >
      {dockItems.map(({ id, icon: Icon, label, onClick, badge, highlightBadge, active: on }) => (
        <button
          key={id}
          type="button"
          data-dock-action={id}
          onClick={onClick}
          className={`relative min-h-[50px] rounded-lg flex flex-col items-center justify-center gap-[3px] ${desk ? 'text-[11px]' : 'text-[12px]'} font-semibold leading-none hover:bg-[var(--pb-press)] active:bg-[var(--pb-press)] ${on ? '' : 'opacity-50'}`}
        >
          <Icon className="w-6 h-6 pb-dock-icon" />
          {label}
          {badge > 0 && (
            <span
              className={`absolute top-0 left-1/2 ml-2 min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-black flex items-center justify-center ${
                highlightBadge ? 'bg-amber-400 text-slate-950' : 'bg-[var(--t-text)] text-[var(--t-bg)]'
              }`}
            >
              {/* on a phone the one badge says «you can build» or «an offer came» rather than how many */}
              {desk || !highlightBadge ? badge : id === 'trade' ? '!' : '+'}
            </span>
          )}
        </button>
      ))}
    </nav>
  );

  if (sideways) {
    // Desktop: the board is as tall as the window, the sides share the rest
    const boardW = desk ? Math.min(frame.h - 12, frame.w - 500) : undefined;
    const sideCls = desk ? 'flex-1 min-w-0 max-w-[420px]' : 'shrink-0';
    return (
      <div className={`pb-screen h-full w-full flex items-stretch justify-center overflow-hidden select-none ${desk ? 'gap-4 p-1.5 px-3' : 'gap-2 p-1.5'}`} data-testid="landscape-arena">
        <div className={`${sideCls} ${desk ? 'pt-1.5' : 'w-[clamp(148px,22%,240px)]'} flex flex-col gap-1.5 min-h-0`}>
          <header className="relative z-30 flex items-center gap-1.5">
            {controls}
            <span className="flex-1" />
            {desk && (
              <button type="button" onClick={props.onReactions} data-testid="reaction-picker-btn" aria-label="Отправить быструю реакцию-стикер" className="pb-tool shrink-0 w-11 h-11 flex items-center justify-center">
                <SmilePlus className="w-[18px] h-[18px]" />
              </button>
            )}
            {speed}
            {more}
          </header>
          {tabs}
          {tipShown && <div className={desk ? 'shrink-0' : 'flex-1 min-h-0 overflow-hidden'}>{props.tip}</div>}
          {desk ? desk.panel : !tipShown && feed(6, true)}
          {!desk && dock}
        </div>
        <main ref={stageRef} data-testid={flat ? 'monopoly-board-map' : undefined} className={`${desk ? 'shrink-0' : 'flex-1'} min-w-0 flex flex-col items-center justify-center`} style={{ width: boardW }}>
          {board}
        </main>
        <div className={`${sideCls} ${desk ? '' : 'w-[clamp(184px,29%,300px)]'} flex flex-col justify-between gap-2 min-h-0`}>
          {players}
          <div className="flex-1 min-h-0 flex flex-col justify-end overflow-hidden -mb-2">
            {(desk || stage.h >= 340) && (
              <DeedRack gameState={gameState} localPlayerId={localPlayerId} height={desk ? 96 : Math.min(112, stage.h - 262)} wrap={Boolean(desk)} onOpen={props.onOpenStreets} />
            )}
          </div>
          <div className={`pb-rail relative z-10 px-2 pb-1 -mb-1.5 ${desk ? 'rounded-t-lg pb-2 px-3' : '-mx-1.5'}`}>
            {turnPanel}
            {desk && dock}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-screen h-dvh w-full flex flex-col overflow-hidden select-none" data-testid="phone-board">
      {/* Match controls: only what is used during play; the rest is behind «⋯» */}
      <header className="pb-bar shrink-0 flex items-center gap-1 min-[390px]:gap-2 px-1.5 pt-1.5 relative z-30">
        {controls}
        <div className="flex-1 flex justify-center">{tabs}</div>
        {speed}
        {more}
      </header>
      {players}
      <main ref={stageRef} data-testid={flat ? 'monopoly-board-map' : undefined} className="flex-1 min-h-0 mx-1.5 mt-2.5 flex flex-col items-center">
        {board}
        {below > 0 && (
          <div className="relative z-[1] w-full shrink-0 flex flex-col justify-end pt-2.5" style={{ height: below + 8 }}>
            {tipShown && <div className="shrink-0 max-h-[66px] overflow-hidden mb-1">{props.tip}</div>}
            {feedLines > 0 && feed(feedLines, false)}
            <span className="flex-1" />
            {rackH > 0 && <DeedRack gameState={gameState} localPlayerId={localPlayerId} height={rackH} onOpen={props.onOpenStreets} />}
          </div>
        )}
      </main>
      <div className="pb-rail relative z-10 shrink-0">
        {turnPanel}
        {dock}
      </div>
    </div>
  );
}
