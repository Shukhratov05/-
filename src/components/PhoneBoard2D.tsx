/**
 * The 2D play screen for a phone held upright, designed on its own (not a squeezed desktop):
 *  - top: match controls and the players (tap a player to see their streets on the board);
 *  - middle: a square board as wide as the screen; its centre always shows the one thing
 *    that matters now (dice, the street for sale, the auction, a card, the last event)
 *    or the street the player tapped;
 *  - bottom, under the thumb: the action buttons, always in the same place, and the dock.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  Coins,
  Dices,
  FastForward,
  Gavel,
  Grid2X2,
  Home,
  Landmark,
  Lock,
  LogOut,
  MoreHorizontal,
  Rows3,
  ScrollText,
  SmilePlus,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  ArrowLeftRight,
  RotateCw,
  MessageCircle,
} from 'lucide-react';
import { getBoardTiles } from '../game/catalog';
import { calculateNetWorth, getPlayerActionHints } from '../game/monopolyEngine';
import { seatInk } from '../game/themes';
import type { MonopolyGameState } from '../game/types';
import { Board2D, BoardCentre, fmt, type BoardSkin2D, type Peek } from './Board2D';
import { TokenSprite } from './IconsAndSprites';
import type { BoardViewMode } from './MonopolyBoard';
import { CustomBid, DecisionHint } from './ProHints';

export interface PhoneBoard2DProps {
  gameState: MonopolyGameState;
  localPlayerId: string;
  skin: BoardSkin2D;
  diceSkinId: string;
  coins: number;
  muted: boolean;
  online: boolean;
  rollingAnim: boolean;
  jailBail: number;
  viewMode: BoardViewMode;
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
  const { gameState, localPlayerId, rollingAnim } = props;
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
  }, []);
  const side = Math.max(240, Math.min(stage.w, stage.h));
  const below = stage.h - side - 8;
  /** Very short phones: the capital is shown in the player's card only. */
  const short = typeof window !== 'undefined' && window.innerHeight < 620;
  const tipShown = Boolean(props.tip) && below >= 62;
  const feedLines = Math.max(0, Math.min(6, Math.floor((below - (tipShown ? 70 : 0) - 8) / 19)));

  const phaseText = auction
    ? 'Аукцион'
    : gameState.phase === 'awaiting_debt'
    ? 'Долг'
    : gameState.phase === 'awaiting_buy'
    ? 'Решает, покупать ли'
    : gameState.phase === 'awaiting_roll'
    ? active?.inJail
      ? 'В тюрьме'
      : gameState.consecutiveDoubles > 0
      ? 'Дубль, ещё бросок!'
      : 'Бросок'
    : 'Конец хода';

  /* ---------- actions ---------- */
  const primary = 'btn-theme-primary flex-1 min-w-0 min-h-[54px] px-2 text-[15px] font-display font-bold inline-flex items-center justify-center gap-2 disabled:opacity-40';
  const secondary = 'btn-theme-surface min-h-[54px] px-3 text-[13px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-40';
  let actions: React.ReactNode;
  if (rollingAnim && isMyTurn) {
    // the result is still rolling: nothing to decide yet
    actions = (
      <button type="button" className={primary} disabled>
        <Dices className="w-5 h-5" /> Бросаем…
      </button>
    );
  } else if (myDebt) {
    actions = (
      <>
        <button type="button" className={primary} onClick={props.onOpenStreets} data-testid="phone-raise-money">
          <Landmark className="w-5 h-5" /> Собрать деньги
        </button>
        {creditTile && props.onCancelPurchase ? (
          <button type="button" className={secondary} onClick={props.onCancelPurchase}>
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
      <CustomBid min={min} max={myCash} step={auction.minIncrement} onBid={props.onAuctionBid} onClose={() => setOwnBid(false)} />
    ) : (
      <>
        <button type="button" className={`${secondary} pb-text-bad`} onClick={props.onAuctionPass}>
          Пас
        </button>
        {bids.map((b) => (
          <button key={b} type="button" disabled={myCash < b} className={`${primary} font-mono-num`} onClick={() => props.onAuctionBid(b)} aria-label={`Ставка ${b}`}>
            {fmt(b)}
          </button>
        ))}
        <button type="button" disabled={myCash < min} className={secondary} onClick={() => setOwnBid(true)}>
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
          <Gavel className="w-4 h-4" /> Аукцион
        </button>
      </>
    );
  } else if (isMyTurn && gameState.phase === 'awaiting_roll') {
    actions = (
      <>
        <button type="button" className={primary} onClick={props.onRoll}>
          <Dices className="w-5 h-5" /> {active.inJail ? 'Бросить' : 'Бросить кубики'}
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
        className="pb-btn-done relative overflow-hidden flex-1 min-h-[54px] text-[15px] font-display font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98]"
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
      <div className="pb-wait flex-1 min-h-[54px] flex items-center justify-center gap-2 text-[13.5px] px-3">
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

  return (
    <div className="pb-screen h-dvh w-full flex flex-col overflow-hidden select-none" data-testid="phone-board">
      {/* Match controls: only what is used during play; the rest is behind «⋯» */}
      <header className="pb-bar shrink-0 flex items-center gap-1.5 px-1.5 pt-1.5 relative z-30">
        <button type="button" onClick={props.onExit} aria-label="Пауза и выход" className="shrink-0 w-10 h-10 btn-theme-surface flex items-center justify-center">
          <LogOut className="w-4 h-4" />
        </button>
        <div className="px-1 leading-tight" title="После последнего раунда побеждает самый богатый" data-testid="round-counter">
          <div className="text-[10px] theme-muted">Раунд</div>
          <div className="font-mono-num text-[13px] font-bold">{round}</div>
        </div>
        <div className="flex-1 flex justify-center" role="tablist" aria-label="Вид доски">
          <div className="inline-flex theme-surface p-0.5">
            {views.map(([mode, label, Icon]) => (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={props.viewMode === mode}
                onClick={() => props.onChangeViewMode(mode)}
                className={`h-9 px-2 min-[400px]:px-2.5 rounded-md text-[12px] font-bold inline-flex items-center gap-1 ${props.viewMode === mode ? 'tab-theme-active' : 'theme-muted'}`}
              >
                <Icon className="w-3.5 h-3.5 hidden min-[400px]:block" /> {label}
              </button>
            ))}
          </div>
        </div>
        {props.onToggleBotsFast && (
          <button
            type="button"
            onClick={props.onToggleBotsFast}
            aria-pressed={Boolean(props.botsFast)}
            aria-label="Скорость ботов"
            className="shrink-0 max-[339px]:hidden h-10 px-2 btn-theme-surface text-[12px] font-bold inline-flex items-center gap-1"
          >
            <FastForward className="w-4 h-4" /> {props.botsFast ? '×2' : '×1'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          aria-label="Ещё: звук, реакции, магазин"
          className={`shrink-0 w-10 h-10 flex items-center justify-center ${menuOpen ? 'tab-theme-active rounded-lg' : 'btn-theme-surface'}`}
        >
          <MoreHorizontal className="w-5 h-5" />
        </button>
        {menuOpen && (
          <>
            <button type="button" aria-label="Закрыть меню" className="fixed inset-0 z-0 cursor-default" onClick={() => setMenuOpen(false)} />
            <div className="absolute z-10 right-1.5 top-[50px] w-56 theme-surface shadow-2xl p-1.5" role="menu">
              {(
                [
                  [SmilePlus, 'Отправить реакцию', props.onReactions],
                  [props.muted ? VolumeX : Volume2, props.muted ? 'Включить звук' : 'Выключить звук', props.onToggleMute],
                  [RotateCw, 'Повернуть экран', props.onRotate],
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
                  className="w-full min-h-[44px] px-3 rounded-lg flex items-center gap-3 text-left text-[13.5px] font-semibold active:bg-[var(--pb-press)]"
                >
                  <Icon className="w-4 h-4 theme-accent-text shrink-0" /> {label}
                </button>
              ))}
            </div>
          </>
        )}
      </header>

      {/* Players: tap one to light up their streets */}
      <div
        className="shrink-0 grid gap-1 px-1.5 pt-1.5"
        style={{ gridTemplateColumns: `repeat(${gameState.players.length}, minmax(0, 1fr))` }}
        data-testid="phone-players"
      >
        {gameState.players.map((p) => {
          const turn = p.id === active?.id;
          const on = peek?.kind === 'player' && peek.id === p.id;
          return (
            <div key={p.id} className="relative">
              <button
                type="button"
                onClick={() => setPeek(on ? null : { kind: 'player', id: p.id })}
                aria-pressed={on}
                aria-label={`${p.name}: ${fmt(p.money)} ${cur}. Показать улицы`}
                className={`pb-chip w-full px-1 py-1 text-center overflow-hidden ${p.bankrupt ? 'opacity-40' : ''}`}
                data-turn={turn || undefined}
                style={{
                  backgroundImage: turn ? `linear-gradient(${p.color}38, ${p.color}38)` : undefined,
                  boxShadow: `inset 0 0 0 ${turn || on ? 2 : 1}px ${turn ? p.color : on ? 'var(--t-text)' : 'var(--pb-chip-line)'}`,
                }}
              >
                <span className="flex items-center justify-center gap-1 text-[10.5px] font-bold leading-tight">
                  <TokenSprite tokenId={p.equipped.token} color={p.color} size={13} />
                  <span className="truncate">{p.id === localPlayerId ? 'Вы' : p.name}</span>
                  {p.inJail && <Lock className="w-2.5 h-2.5 text-rose-400 shrink-0" aria-label="В тюрьме" />}
                </span>
                <span className="block font-mono-num text-[13px] font-extrabold text-[var(--pb-money)] leading-[1.25] whitespace-nowrap">
                  {p.bankrupt ? 'банкрот' : fmt(p.money)}
                </span>
                {Boolean(gameState.maxRounds) && !p.bankrupt && !short && (
                  <span className="block text-[10px] opacity-75 leading-[1.15] whitespace-nowrap" title="Капитал: деньги, улицы и дома. По нему решается победа">
                    капитал {(calculateNetWorth(gameState, p.id) / 1000).toFixed(1)}к
                  </span>
                )}
              </button>
              {props.cashDeltas
                .filter((d) => d.playerId === p.id)
                .slice(-1)
                .map((d) => (
                  <span
                    key={d.id}
                    className={`pointer-events-none absolute -bottom-3 left-1/2 -translate-x-1/2 z-40 font-mono-num text-[11px] font-black px-1.5 py-0.5 rounded-md bg-black/90 whitespace-nowrap animate-cash-drop ${
                      d.amount > 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {d.amount > 0 ? '+' : '−'}
                    {fmt(Math.abs(d.amount))}
                  </span>
                ))}
            </div>
          );
        })}
      </div>

      {/* Board, then what is left of the height: a tip or the latest events */}
      <main ref={stageRef} className="flex-1 min-h-0 mx-1 my-1.5 flex flex-col items-center">
        {stage.w > 0 && (
          <Board2D gameState={gameState} skin={props.skin} side={side} peek={peek} onTapTile={tapTile}>
            <BoardCentre
              gameState={gameState}
              localPlayerId={localPlayerId}
              side={side}
              innerBg={props.skin.innerBg}
              diceSkinId={props.diceSkinId}
              rollingAnim={rollingAnim}
              peek={peek}
              onClosePeek={() => setPeek(null)}
              onOpenTileDetails={props.onOpenTileDetails}
              canTrade={props.canTrade}
              onOpenTrade={props.onOpenTrade}
              onRoll={props.onRoll}
            />
          </Board2D>
        )}
        {tipShown && <div className="w-full mt-2 shrink-0 max-h-[64px] overflow-hidden">{props.tip}</div>}
        {feedLines > 0 && (
          <button type="button" onClick={props.onOpenLog} aria-label="Открыть хронику" className="w-full mt-2 px-2 text-left" data-testid="phone-feed">
            {gameState.logs.slice(0, feedLines).map((l, i) => (
              <span key={l.id} className="block truncate text-[12px] leading-[19px]" style={{ opacity: Math.max(0.45, 1 - i * 0.14) }}>
                {l.text}
              </span>
            ))}
          </button>
        )}
      </main>

      {/* Actions: always here, under the thumb */}
      <section className="shrink-0 px-1.5 pb-1.5" aria-label="Действия хода" data-testid="phone-actions">
        <div className="flex items-center justify-between gap-2 h-6 px-1 text-[12px]" data-testid="turn-owner">
          <span className="truncate font-bold" style={{ color: isMyTurn || !active ? undefined : seatInk(active.color) }}>
            {isMyTurn ? 'Ваш ход' : active?.name}
            <span className="theme-muted font-semibold"> · {isMyTurn && gameState.phase === 'awaiting_buy' ? 'Покупка' : phaseText}</span>
          </span>
          <DecisionHint
            gameState={gameState}
            localPlayerId={localPlayerId}
            quiet={rollingAnim}
            otherwise={!props.timer && gameState.lastDice && <span className="theme-muted font-mono-num whitespace-nowrap">🎲 {gameState.lastDice[0]}+{gameState.lastDice[1]}</span>}
          />
          {props.timer}
        </div>
        <div className="flex items-stretch gap-1.5">{actions}</div>
      </section>

      <nav className="shrink-0 grid grid-cols-4 gap-1 px-1.5 pt-1.5 pb-[max(6px,env(safe-area-inset-bottom))] pb-dock" aria-label="Меню партии">
        {(
          [
            ['trade', ArrowLeftRight, 'Обмен', props.onOpenTrade, props.tradeBadge ? '!' : '', props.canTrade || props.tradeBadge],
            ['streets', Home, 'Мои улицы', props.onOpenStreets, buildable > 0 ? '+' : myStreets ? String(myStreets) : '', myStreets > 0],
            ['players', Users, 'Игроки', props.onOpenPlayers, '', true],
            props.online ? ['chat', MessageCircle, 'Чат', props.onOpenChat, '', true] : ['log', ScrollText, 'Хроника', props.onOpenLog, '', true],
          ] as Array<[string, typeof Box, string, () => void, string, boolean]>
        ).map(([id, Icon, label, act, badge, on]) => (
          <button
            key={id}
            type="button"
            data-dock-action={id}
            onClick={act}
            className={`relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold active:bg-[var(--pb-press)] ${on ? '' : 'opacity-45'}`}
          >
            <Icon className="w-5 h-5 pb-dock-icon" />
            {label}
            {badge && (
              <span
                className={`absolute top-0.5 left-1/2 ml-2 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-black flex items-center justify-center ${
                  badge === '!' || badge === '+' ? 'bg-amber-400 text-slate-950' : 'bg-[var(--t-text)] text-[var(--t-bg)]'
                }`}
              >
                {badge}
              </span>
            )}
          </button>
        ))}
      </nav>
    </div>
  );
}
