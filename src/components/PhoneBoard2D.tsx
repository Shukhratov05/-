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
  Plane,
  Rows3,
  ScrollText,
  SmilePlus,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
  ArrowLeftRight,
  RotateCw,
  MessageCircle,
} from 'lucide-react';
import { fitFont, fitTileName } from '../game/boardCamera';
import { DISTRICT_COLORS, getBoardTiles } from '../game/catalog';
import {
  calculateNetWorth,
  calculateRent,
  getPlayerActionHints,
  hasFullMonopoly,
} from '../game/monopolyEngine';
import type { BoardTile, GamePlayer, MonopolyGameState } from '../game/types';
import { CityPhotoTile } from './CityPhotoTile';
import { NeonDiceFace, TokenSprite } from './IconsAndSprites';
import type { BoardViewMode } from './MonopolyBoard';

const TILE_COUNT = 40;
/** Corner cells are a little larger than street cells. */
const CORNER_FR = 1.25;
const TOTAL_FR = 9 + CORNER_FR * 2;

type Peek = { kind: 'tile'; id: number } | { kind: 'player'; id: string } | null;

export interface PhoneBoard2DProps {
  gameState: MonopolyGameState;
  localPlayerId: string;
  boardTileBg: string;
  boardInnerBg: string;
  /** The style's face for street names: how wide it runs against the default one, and its size cap. */
  cellFont?: { width: number; max: number };
  centerImage?: string;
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

const fmt = (n: number) => n.toLocaleString('ru-RU');

/** Is this ground light, so that dark ink reads on it? (board skins come in both kinds) */
export function isLightHex(hex: string): boolean {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  if (!m) return false;
  const [r, g, b] = m.slice(1).map((v) => parseInt(v, 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5;
}

/** Inks for a cell: name, price, tax, salary, outline. */
function cellInk(light: boolean) {
  return light
    ? { name: '#241B12', price: '#7C4310', tax: '#B3261E', salary: '#1B6E45', line: 'rgba(36, 27, 18, 0.26)', tint: '66' }
    : { name: '#FFFFFF', price: '#FDE68A', tax: '#FDA4AF', salary: '#6EE7B7', line: 'rgba(148, 163, 184, 0.28)', tint: '5C' };
}

export function tileAccent(tile: BoardTile, onLight = false): string {
  if (tile.group) return DISTRICT_COLORS[tile.group].hex;
  switch (tile.kind) {
    case 'station':
      return onLight ? '#465469' : '#E2E8F0';
    case 'utility':
      return onLight ? '#6A9A1F' : '#A3E635';
    case 'chance':
      return '#F472B6';
    case 'treasury':
      return '#38BDF8';
    case 'tax':
      return '#FB7185';
    case 'corner_go':
      return '#34D399';
    default:
      return '#94A3B8';
  }
}

/** Centre of a cell along one axis, in percent of the board side. */
function cellCentre(index: number): number {
  if (index === 0) return (CORNER_FR / 2 / TOTAL_FR) * 100;
  if (index === 10) return 100 - (CORNER_FR / 2 / TOTAL_FR) * 100;
  return ((CORNER_FR + index - 0.5) / TOTAL_FR) * 100;
}

/** Where a token stands: on the inner edge of its street, so it never hides the name. */
function tokenSpot(tile: BoardTile): { x: number; y: number; along: 'x' | 'y' } {
  const x = cellCentre(tile.gridCol);
  const y = cellCentre(tile.gridRow);
  const inner = (CORNER_FR / TOTAL_FR) * 100 + 1.5;
  switch (tile.side) {
    case 'top':
      return { x, y: inner, along: 'x' };
    case 'bottom':
      return { x, y: 100 - inner, along: 'x' };
    case 'left':
      return { x: inner, y, along: 'y' };
    case 'right':
      return { x: 100 - inner, y, along: 'y' };
    default:
      return { x, y: y - 1.9, along: 'x' }; // the corner's name stays readable under the token
  }
}

/** Positions that follow the game step by step, so tokens walk over the board. */
function useSteppedPositions(players: GamePlayer[]): Record<string, number> {
  const [shown, setShown] = useState<Record<string, number>>(() =>
    Object.fromEntries(players.map((p) => [p.id, p.position]))
  );
  useEffect(() => {
    const timers = players
      .filter((p) => (shown[p.id] ?? -1) !== p.position)
      .map((p) => {
        const from = shown[p.id] ?? p.position;
        const steps = (p.position - from + TILE_COUNT) % TILE_COUNT;
        const jump = shown[p.id] === undefined || (p.inJail && p.position === 10) || steps > 14;
        return setTimeout(
          () => setShown((prev) => ({ ...prev, [p.id]: jump ? p.position : (from + 1) % TILE_COUNT })),
          jump ? 30 : 110
        );
      });
    return () => timers.forEach(clearTimeout);
  }, [players, shown]);
  return shown;
}

function SpecialIcon({ tile, size, onLight = false }: { tile: BoardTile; size: number; onLight?: boolean }) {
  const color = tileAccent(tile, onLight);
  const cls = 'shrink-0';
  switch (tile.kind) {
    case 'station':
      return <Plane className={cls} style={{ color, width: size, height: size }} />;
    case 'utility':
      return <Zap className={cls} style={{ color, width: size, height: size }} />;
    case 'treasury':
      return <Coins className={cls} style={{ color, width: size, height: size }} />;
    case 'tax':
      return <Landmark className={cls} style={{ color, width: size, height: size }} />;
    case 'chance':
      return (
        <span className="font-display font-black leading-none" style={{ color, fontSize: size * 1.15 }}>
          ?
        </span>
      );
    default:
      return null;
  }
}

/** One cell: a flat plate with the group band on the inner edge, a name and one number. */
const Cell = React.memo(function Cell({
  tile,
  unit,
  bg,
  fontWidth,
  fontMax,
  ownerColor,
  houses,
  mortgaged,
  rent,
  goSalary,
  dimmed,
  busy,
  state,
  onTap,
}: {
  tile: BoardTile;
  unit: number;
  bg: string;
  fontWidth: number;
  fontMax: number;
  ownerColor?: string;
  houses: number;
  mortgaged: boolean;
  rent: number;
  goSalary: number;
  dimmed: boolean;
  /** Someone stands here (corners hide their number then). */
  busy: boolean;
  state: 'pending' | 'peek' | 'active' | null;
  onTap: (id: number) => void;
}) {
  const corner = tile.side === 'corner';
  const vertical = tile.side === 'left' || tile.side === 'right';
  const band = corner ? 0 : houses > 0 ? 9 : 5;
  const long = unit * CORNER_FR;
  const w = (vertical || corner ? long : unit) - 2;
  const textW = w - (vertical ? band : 0) - 5;
  const name = corner
    ? { lines: [tile.shortName], font: fitFont(tile.shortName, textW / fontWidth, fontMax, 5.5) }
    : fitTileName(tile.shortName, textW / fontWidth, fontMax);
  // two lines and the number must fit the cell's height too
  const cellH = (vertical ? unit : long) - 2 - (vertical ? 0 : band);
  const numberFont = Math.min(fontMax + 0.5, cellH * 0.31);
  if (name.lines.length > 1) name.font = Math.min(name.font, (cellH - 2 - numberFont * 1.15) / 2.16);
  const number =
    tile.price > 0
      ? mortgaged
        ? 'залог'
        : String(ownerColor ? rent : tile.price)
      : tile.taxAmount
      ? `−${tile.taxAmount}`
      : tile.kind === 'corner_go'
      ? `+${goSalary}`
      : '';
  const icon = !corner && !tile.group && tile.price === 0;
  const light = isLightHex(bg);
  const ink = cellInk(light);
  const accent = tileAccent(tile, light);
  const bandSide = { top: 'bottom', bottom: 'top', left: 'right', right: 'left', corner: 'top' }[tile.side];
  const pad = { [`padding${bandSide[0].toUpperCase()}${bandSide.slice(1)}`]: band } as React.CSSProperties;

  return (
    <button
      type="button"
      onClick={() => onTap(tile.id)}
      aria-label={`${tile.name}${tile.price ? `, цена ${tile.price}` : ''}${ownerColor ? `, рента ${rent}` : ''}`}
      data-tile={tile.id}
      className={`pb-cell relative overflow-hidden rounded-[var(--pb-cell-radius)] transition-opacity duration-200 ${dimmed ? 'opacity-25' : ''} ${
        state === 'pending' ? 'phone-cell-pending' : ''
      }`}
      style={{
        gridRow: tile.gridRow + 1,
        gridColumn: tile.gridCol + 1,
        backgroundColor: bg,
        backgroundImage: ownerColor
          ? mortgaged
            ? `repeating-linear-gradient(135deg, ${ownerColor}40 0 4px, transparent 4px 9px)`
            : `linear-gradient(${ownerColor}${ink.tint}, ${ownerColor}${ink.tint})`
          : undefined,
        boxShadow: `inset 0 0 0 ${state || ownerColor ? 1.5 : 1}px ${
          state === 'peek' ? ink.name : state ? 'var(--t-accent)' : ownerColor ?? ink.line
        }`,
        ...pad,
      }}
    >
      {!corner && (
        <span
          className={`absolute flex items-center justify-center gap-[2px] ${vertical ? 'flex-col' : ''}`}
          style={{
            backgroundColor: accent,
            [bandSide]: 0,
            ...(vertical ? { top: 0, bottom: 0, width: band } : { left: 0, right: 0, height: band }),
          }}
        >
          {houses > 0 && houses < 5
            ? Array.from({ length: houses }, (_, i) => (
                <span key={i} className="w-[5px] h-[5px] rounded-[1px] bg-white ring-1 ring-black/60" />
              ))
            : houses === 5 && (
                <span
                  className="rounded-[1px] bg-rose-500 ring-1 ring-black/60"
                  style={vertical ? { width: 6, height: 16 } : { width: 16, height: 6 }}
                />
              )}
        </span>
      )}
      <span className={`absolute inset-0 flex flex-col items-center text-center ${corner ? 'justify-end pb-[3px]' : 'justify-center'}`} style={corner ? undefined : pad}>
        {icon && tile.kind !== 'tax' && <SpecialIcon tile={tile} size={Math.min(15, unit * 0.42)} onLight={light} />}
        {name.lines.map((line, i) => (
          <span
            key={i}
            className="font-bold leading-[1.08] whitespace-nowrap"
            style={{ fontSize: name.font, color: ink.name }}
          >
            {line}
          </span>
        ))}
        {number && !(corner && busy) && (
          <span
            className="font-mono-num font-bold leading-[1.15] whitespace-nowrap"
            style={{
              fontSize: Math.min(numberFont, textW / (number.length * 0.61 * fontWidth)),
              color: tile.taxAmount ? ink.tax : tile.kind === 'corner_go' ? ink.salary : ownerColor ? ink.name : ink.price,
            }}
          >
            {number}
          </span>
        )}
      </span>
    </button>
  );
});

/** A street's card: photo, price, all the rents at a glance, who holds the colour group. */
function StreetCard({
  tile,
  gameState,
  localPlayerId,
  headline,
  tight,
  onClose,
  onMore,
}: {
  tile: BoardTile;
  gameState: MonopolyGameState;
  localPlayerId: string;
  headline?: React.ReactNode;
  tight: boolean;
  onClose?: () => void;
  onMore?: () => void;
}) {
  const tiles = getBoardTiles(gameState.editionId);
  const cur = gameState.currencySymbol || 'M';
  const own = gameState.ownership[tile.id];
  const owner = own ? gameState.players.find((p) => p.id === own.ownerId) : undefined;
  const mult = gameState.rentMultiplier || 1;
  const group = tile.group
    ? tiles.filter((t) => t.kind === 'property' && t.group === tile.group)
    : tile.kind === 'station' || tile.kind === 'utility'
    ? tiles.filter((t) => t.kind === tile.kind)
    : [];
  const mine = group.filter((t) => gameState.ownership[t.id]?.ownerId === localPlayerId).length;
  const canClose =
    !own &&
    group.length > 1 &&
    mine === group.length - 1 &&
    group.every((t) => t.id === tile.id || gameState.ownership[t.id]?.ownerId === localPlayerId);
  const full = own && hasFullMonopoly(gameState, own.ownerId, tile);

  const rents: Array<{ label: string; value: string; on: boolean }> =
    tile.kind === 'property' && tile.rents
      ? tile.rents.map((r, i) => ({
          label: i === 0 ? 'без' : i === 5 ? 'отель' : `${i} дом`,
          value: String(Math.round((i === 0 && full ? r * 2 : r) * mult)),
          on: Boolean(own && !own.mortgaged && own.houses === i),
        }))
      : tile.kind === 'station' && tile.rents
      ? tile.rents.slice(0, 4).map((r, i) => ({
          label: `${i + 1} шт.`,
          value: String(Math.round(r * mult)),
          on: Boolean(owner && group.filter((t) => gameState.ownership[t.id]?.ownerId === owner.id).length === i + 1),
        }))
      : tile.kind === 'utility'
      ? [
          { label: 'одна', value: '×40', on: false },
          { label: 'обе', value: '×100', on: false },
        ]
      : [];

  const about: Partial<Record<BoardTile['kind'], string>> = {
    chance: 'Карта удачи: деньги, переход или штраф.',
    treasury: 'Карта казны: выплаты, сборы и подарки.',
    tax: `Заплатите в казну ${fmt(tile.taxAmount ?? 0)} ${cur}.`,
    corner_go: `Каждый круг приносит ${fmt(gameState.goSalary)} ${cur}.`,
    corner_jail: 'Просто в гостях. В тюрьме ждут дубля, платят штраф или берут пропуск.',
    corner_parking: `Отдых. Джекпот стоянки: ${fmt(gameState.parkingPool)} ${cur}.`,
  };

  return (
    <div className="pb-card w-full h-full flex flex-col overflow-hidden" data-testid="street-card">
      <div className="relative flex-1 min-h-[42px] shrink">
        {tile.photo ? (
          <CityPhotoTile photo={tile.photo} className="absolute inset-0" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-end pr-10 opacity-60" style={{ background: `${tileAccent(tile)}22` }}>
            <SpecialIcon tile={tile} size={34} />
          </div>
        )}
        <div className="absolute inset-0 pb-card-fade" />
        <div className="absolute top-0 inset-x-0 h-1.5" style={{ backgroundColor: tileAccent(tile) }} />
        {headline && (
          <div className="absolute top-3 left-2.5 px-2 py-0.5 rounded-md bg-black/65 text-[11px] font-bold text-white">{headline}</div>
        )}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть карточку"
            className="absolute top-0 right-0 w-11 h-11 flex items-start justify-end p-2"
          >
            <span className="w-7 h-7 rounded-full bg-black/65 flex items-center justify-center text-white">
              <X className="w-4 h-4" />
            </span>
          </button>
        )}
        <div className="absolute inset-x-2.5 bottom-0.5 flex items-end justify-between gap-2">
          <span className="font-display font-bold text-[15px] leading-tight truncate">{tile.name}</span>
          {tile.price > 0 && (
            <span className="font-mono-num font-bold text-[var(--pb-card-money)] text-[15px] whitespace-nowrap leading-tight">
              {fmt(tile.price)} {cur}
            </span>
          )}
        </div>
      </div>
      <div className={`px-2.5 ${tight ? 'pb-1.5 pt-1 space-y-1' : 'pb-2.5 pt-1.5 space-y-2'}`}>
        {about[tile.kind] && <p className="text-[12.5px] leading-snug">{about[tile.kind]}</p>}
        {rents.length > 0 && (
          <div>
            {!tight && <div className="text-[10.5px] text-[var(--pb-card-muted)] mb-0.5">Рента{tile.kind === 'utility' ? ' от суммы броска' : ''}</div>}
            <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${rents.length}, minmax(0, 1fr))` }}>
              {rents.map((r) => (
                <div
                  key={r.label}
                  className={`rounded-md py-0.5 text-center ${r.on ? 'bg-[var(--t-accent)] text-[var(--t-accent-contrast)]' : 'bg-[var(--pb-card-tile)]'}`}
                >
                  <div className="font-mono-num font-bold leading-tight" style={{ fontSize: tight ? 10.5 : 11.5 }}>{r.value}</div>
                  <div className={`text-[9px] leading-tight ${r.on ? 'opacity-80' : 'text-[var(--pb-card-muted)]'}`}>{r.label}</div>
                </div>
              ))}
            </div>
          </div>
        )}
        {group.length > 0 && (
          <div className="flex items-center gap-1">
            {group.map((t) => {
              const o = gameState.ownership[t.id];
              const holder = o ? gameState.players.find((p) => p.id === o.ownerId) : undefined;
              return (
                <span
                  key={t.id}
                  className={`flex-1 min-w-0 truncate text-center rounded-md px-1 py-0.5 text-[10px] font-semibold ${
                    t.id === tile.id ? '' : 'opacity-85'
                  }`}
                  style={{
                    backgroundColor: holder ? `${holder.color}40` : 'var(--pb-card-tile)',
                    boxShadow: `inset 0 0 0 1px ${holder ? holder.color : 'var(--pb-card-line)'}`,
                  }}
                >
                  {t.shortName}
                </span>
              );
            })}
          </div>
        )}
        {(owner || canClose || (tile.houseCost && !tight)) && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--pb-card-muted)] leading-tight">
            <span className="truncate">
              {owner ? (
                <>
                  <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ backgroundColor: owner.color }} />
                  {owner.id === localPlayerId ? 'Ваша улица' : owner.name}
                  {own?.mortgaged ? ' · в залоге' : ''}
                </>
              ) : canClose ? (
                <b className="text-[var(--pb-card-good)]">Соберёт вам весь квартал!</b>
              ) : (
                `Дом ${fmt(tile.houseCost ?? 0)} ${cur}`
              )}
            </span>
            {onMore && tile.price > 0 && (
              <button type="button" onClick={onMore} className="text-[var(--pb-card-link)] font-bold whitespace-nowrap -my-2 py-2 pl-2">
                Подробнее ›
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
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
  const positions = useSteppedPositions(gameState.players);
  const hints = useMemo(() => getPlayerActionHints(gameState, localPlayerId), [gameState, localPlayerId]);

  // What the player tapped: a street or a player. A new decision of theirs closes it.
  const [peek, setPeek] = useState<Peek>(null);
  const [menuOpen, setMenuOpen] = useState(false);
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
  const unit = (side - 6) / TOTAL_FR;
  const below = stage.h - side - 8;
  const tight = side < 372;
  /** Very short phones: the capital is shown in the player's card only. */
  const short = typeof window !== 'undefined' && window.innerHeight < 620;
  const tipShown = Boolean(props.tip) && below >= 62;
  const feedLines = Math.max(0, Math.min(6, Math.floor((below - (tipShown ? 70 : 0) - 8) / 19)));

  const tokensByTile = new Map<number, GamePlayer[]>();
  for (const p of gameState.players) {
    if (p.bankrupt) continue;
    const pos = positions[p.id] ?? p.position;
    tokensByTile.set(pos, [...(tokensByTile.get(pos) ?? []), p]);
  }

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

  /* ---------- centre ---------- */
  const dice = (size: number) => (
    <div className="flex items-center justify-center" style={{ gap: size * 0.28 }}>
      {[0, 1].map((i) => (
        <NeonDiceFace
          key={i}
          value={gameState.lastDice?.[i] ?? 5 + i}
          diceSkinId={props.diceSkinId}
          rolling={rollingAnim}
          rollSeq={gameState.lastDiceRollSeq ?? 0}
          dieIndex={i as 0 | 1}
          canRoll={isMyTurn && gameState.phase === 'awaiting_roll'}
          telegram3D
          size={size}
        />
      ))}
    </div>
  );

  const peekTile = peek?.kind === 'tile' ? tiles[peek.id] : null;
  const peekPlayer = peek?.kind === 'player' ? gameState.players.find((p) => p.id === peek.id) ?? null : null;

  const centreLight = isLightHex(props.boardInnerBg);
  let centre: React.ReactNode;
  if (peekTile) {
    centre = (
      <StreetCard
        tile={peekTile}
        gameState={gameState}
        localPlayerId={localPlayerId}
        tight={tight}
        onClose={() => setPeek(null)}
        onMore={() => props.onOpenTileDetails(peekTile.id)}
      />
    );
  } else if (peekPlayer) {
    const streets = tiles.filter((t) => gameState.ownership[t.id]?.ownerId === peekPlayer.id);
    const houses = streets.reduce((n, t) => n + Math.min(4, gameState.ownership[t.id]?.houses ?? 0), 0);
    centre = (
      <div className="pb-card w-full h-full p-3 gap-2 flex flex-col justify-between relative">
        <button type="button" onClick={() => setPeek(null)} aria-label="Закрыть карточку" className="absolute top-0 right-0 w-11 h-11 flex items-center justify-center">
          <X className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2 pr-8">
          <TokenSprite tokenId={peekPlayer.equipped.token} color={peekPlayer.color} size={34} />
          <div className="min-w-0">
            <div className="font-display text-[15px] font-bold truncate" style={{ color: peekPlayer.color }}>
              {peekPlayer.name}
            </div>
            {!tight && <div className="text-[11.5px] text-[var(--pb-card-muted)]">Улицы подсвечены на доске</div>}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-1.5">
          {[
            ['Наличные', `${fmt(peekPlayer.money)} ${cur}`],
            ['Капитал', `${fmt(calculateNetWorth(gameState, peekPlayer.id))} ${cur}`],
            ['Улицы', String(streets.length)],
            ['Дома', String(houses)],
          ].map(([k, v]) => (
            <div key={k} className={`rounded-lg bg-[var(--pb-card-tile)] px-2 ${tight ? 'py-0.5' : 'py-1.5'}`}>
              <dt className="text-[10.5px] text-[var(--pb-card-muted)]">{k}</dt>
              <dd className="font-mono-num text-[13px] font-bold truncate">{v}</dd>
            </div>
          ))}
        </dl>
        {peekPlayer.id !== localPlayerId && !peekPlayer.bankrupt && (
          <button
            type="button"
            disabled={!props.canTrade}
            onClick={props.onOpenTrade}
            className="btn-theme-surface min-h-[40px] text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <ArrowLeftRight className="w-4 h-4" /> Предложить обмен
          </button>
        )}
      </div>
    );
  } else if (auction) {
    const leader = gameState.players.find((p) => p.id === auction.highestBidderId);
    centre = (
      <div className="w-full h-full flex flex-col gap-1.5">
        <div className="flex-1 min-h-0">
          <StreetCard tile={tiles[auction.tileId]} gameState={gameState} localPlayerId={localPlayerId} tight headline="Аукцион" />
        </div>
        <div className="pb-card pb-card-auction shrink-0 px-3 py-1.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10.5px] text-[var(--pb-card-muted)]">{leader ? 'Лидирует' : 'Ставок пока нет'}</div>
            <div className="text-[13px] font-bold truncate" style={{ color: leader?.color }}>
              {leader ? (leader.id === localPlayerId ? 'Вы' : leader.name) : 'Начните первым'}
            </div>
          </div>
          <div className="font-mono-num text-[19px] font-black text-[var(--pb-card-money)] whitespace-nowrap">
            {fmt(auction.currentBid)} {cur}
          </div>
        </div>
      </div>
    );
  } else if (gameState.phase === 'awaiting_buy' && pending && !rollingAnim) {
    centre = (
      <StreetCard
        tile={pending}
        gameState={gameState}
        localPlayerId={localPlayerId}
        tight={tight}
        headline={isMyTurn ? 'Свободна' : `Решает ${active.name}`}
      />
    );
  } else if (myDebt) {
    centre = (
      <div className={`pb-card w-full p-4 text-center ${creditTile ? 'pb-card-auction' : 'pb-card-alert'}`}>
        <div className="text-[12.5px]">{creditTile ? `Чтобы купить «${creditTile.shortName}», соберите` : 'Не хватает денег. Соберите'}</div>
        <div className={`font-mono-num text-[26px] font-black my-1 ${creditTile ? 'text-[var(--pb-card-money)]' : 'text-[var(--pb-bad)]'}`}>
          {fmt(Math.max(0, -myCash))} {cur}
        </div>
        <div className="text-[12.5px] text-[var(--pb-card-muted)] leading-snug">Заложите улицы или продайте дома: кнопка внизу.</div>
      </div>
    );
  } else {
    const card = gameState.lastCard;
    const log = gameState.logs[0];
    const myRoll = isMyTurn && gameState.phase === 'awaiting_roll';
    centre = (
      <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-center px-1" style={{ color: centreLight ? '#241B12' : '#FFFFFF' }}>
        <button
          type="button"
          disabled={!myRoll || rollingAnim}
          onClick={props.onRoll}
          aria-label={myRoll ? 'Бросить кубики' : 'Последний бросок'}
          className={`rounded-2xl px-4 py-3 ${myRoll && !rollingAnim ? 'phone-dice-ready' : ''}`}
        >
          {dice(Math.min(58, side * 0.145))}
        </button>
        {card && !myRoll ? (
          <div className="pb-card w-full px-3 py-2" style={{ borderColor: card.deck === 'chance' ? '#F472B6' : '#38BDF8' }}>
            <div className="text-[13px] font-bold">
              {card.deck === 'chance' ? 'Шанс' : 'Казна'}: {card.title}
            </div>
            <div className="text-[12px] text-[var(--pb-card-muted)] leading-snug mt-0.5">{card.description}</div>
          </div>
        ) : (
          <div className="pb-note max-w-full">
            <div className={`text-[14px] leading-snug line-clamp-3 ${myRoll ? 'font-bold' : 'font-semibold'}`}>
              {!myRoll ? log?.text : active.inJail ? 'Дубль выпустит из тюрьмы' : 'Ваш бросок'}
            </div>
            {gameState.parkingPool > 0 && !tight && (
              <div className="mt-1.5 text-[11.5px] opacity-75">
                Джекпот стоянки <b className="font-mono-num">{fmt(gameState.parkingPool)} {cur}</b>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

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
    const bids = Array.from(new Set([min, auction.currentBid + step(0.1), auction.currentBid + step(0.25)])).filter((b) => b >= min);
    actions = (
      <>
        <button type="button" className={`${secondary} pb-text-bad`} onClick={props.onAuctionPass}>
          Пас
        </button>
        {bids.map((b) => (
          <button key={b} type="button" disabled={myCash < b} className={`${primary} font-mono-num`} onClick={() => props.onAuctionBid(b)} aria-label={`Ставка ${b}`}>
            {fmt(b)}
          </button>
        ))}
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
          <div
            className="pb-board relative shrink-0 p-[3px] grid gap-[2px]"
            style={{
              width: side,
              height: side,
              gridTemplateColumns: `minmax(0,${CORNER_FR}fr) repeat(9, minmax(0,1fr)) minmax(0,${CORNER_FR}fr)`,
              gridTemplateRows: `minmax(0,${CORNER_FR}fr) repeat(9, minmax(0,1fr)) minmax(0,${CORNER_FR}fr)`,
            }}
            data-testid="phone-board-grid"
          >
            <div
              className="pb-centre relative rounded-lg overflow-hidden flex items-center justify-center"
              style={{ gridColumn: '2 / 11', gridRow: '2 / 11', background: props.boardInnerBg, padding: tight ? 12 : 16 }}
            >
              {props.centerImage && (
                <img src={props.centerImage} alt="" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover opacity-[var(--pb-centre-img)]" onError={(e) => (e.currentTarget.style.display = 'none')} />
              )}
              <div className="relative w-full h-full flex items-center justify-center" data-testid="phone-centre">
                {centre}
              </div>
            </div>
            {tiles.map((tile) => {
              const own = gameState.ownership[tile.id];
              const owner = own ? gameState.players.find((p) => p.id === own.ownerId) : undefined;
              return (
                <Cell
                  key={tile.id}
                  tile={tile}
                  unit={unit}
                  bg={props.boardTileBg}
                  fontWidth={props.cellFont?.width ?? 1}
                  fontMax={props.cellFont?.max ?? 9.5}
                  ownerColor={owner?.color}
                  houses={own?.houses ?? 0}
                  mortgaged={Boolean(own?.mortgaged)}
                  rent={own ? calculateRent(gameState, tile.id, 7) : 0}
                  goSalary={gameState.goSalary}
                  dimmed={Boolean(peekPlayer && own?.ownerId !== peekPlayer.id)}
                  busy={tokensByTile.has(tile.id)}
                  state={
                    peek?.kind === 'tile' && peek.id === tile.id
                      ? 'peek'
                      : (auction?.tileId ?? gameState.pendingTileId) === tile.id
                      ? 'pending'
                      : null
                  }
                  onTap={tapTile}
                />
              );
            })}
            {/* Tokens walk on the inner edge of the streets */}
            {Array.from(tokensByTile.entries()).flatMap(([tileId, list]) => {
              const spot = tokenSpot(tiles[tileId]);
              const gap = list.length > 3 ? 9 : list.length > 2 ? 10 : 13;
              return list.map((p, i) => {
                const shift = (i - (list.length - 1) / 2) * gap;
                const turn = p.id === active?.id;
                const onCorner = tiles[tileId].side === 'corner';
                const size = onCorner ? (list.length > 3 ? 14 : list.length > 1 ? 16 : 19) : turn ? 23 : list.length > 2 ? 16 : 19;
                return (
                  <span
                    key={p.id}
                    className="pb-token pointer-events-none absolute flex items-center justify-center rounded-full"
                    style={{
                      left: `calc(${spot.x}% + ${spot.along === 'x' ? shift : 0}px)`,
                      top: `calc(${spot.y}% + ${spot.along === 'y' ? shift : 0}px)`,
                      width: size,
                      height: size,
                      transform: 'translate(-50%, -50%)',
                      transition: 'left 110ms linear, top 110ms linear',
                      boxShadow: `0 0 0 ${turn ? 2 : 1.5}px ${p.color}${turn ? `, 0 0 10px ${p.color}` : ''}`,
                      zIndex: turn ? 21 : 20,
                    }}
                  >
                    <TokenSprite tokenId={p.equipped.token} color={p.color} size={size - 3} />
                  </span>
                );
              });
            })}
          </div>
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
        <div className="flex items-center justify-between h-6 px-1 text-[12px]" data-testid="turn-owner">
          <span className="truncate font-bold" style={{ color: isMyTurn ? undefined : active?.color }}>
            {isMyTurn ? 'Ваш ход' : active?.name}
            <span className="theme-muted font-semibold"> · {isMyTurn && gameState.phase === 'awaiting_buy' ? 'Покупка' : phaseText}</span>
          </span>
          {props.timer ?? (gameState.lastDice && <span className="theme-muted font-mono-num">🎲 {gameState.lastDice[0]}+{gameState.lastDice[1]}</span>)}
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
