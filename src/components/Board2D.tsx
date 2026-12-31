/**
 * The flat board, one for every screen: phone, landscape and desktop.
 * Board2D draws the cells and the figurines, BoardCentre the one thing that matters now
 * (dice, the street for sale, the auction, a card, the last event) or what was tapped.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Coins, Landmark, Plane, X, Zap } from 'lucide-react';
import { fitFont, fitTileName } from '../game/boardCamera';
import { DISTRICT_COLORS, getBoardTiles, getShopItemById } from '../game/catalog';
import { calculateNetWorth, calculateRent, hasFullMonopoly } from '../game/monopolyEngine';
import { GAME_NAME } from '../game/themes';
import type { BoardTile, GamePlayer, MonopolyGameState } from '../game/types';
import { CityPhotoTile } from './CityPhotoTile';
import { NeonDiceFace, TokenFigure, TokenSprite } from './IconsAndSprites';

const TILE_COUNT = 40;
/** Corner cells are a little larger than street cells. */
export const CORNER_FR = 1.25;
export const TOTAL_FR = 9 + CORNER_FR * 2;
/** Cells are set in a narrow face: about 0.8 of the width fitFont expects. */
const CELL_FONT_WIDTH = 0.8;

/** What the player tapped on the board. */
export type Peek = { kind: 'tile'; id: number } | { kind: 'player'; id: string } | null;

export interface BoardSkin2D {
  id: string;
  tileBg: string;
  innerBg: string;
  centerImage?: string;
}

/** Colours of a shop board for the flat view. */
export function boardSkin2D(boardId: string): BoardSkin2D {
  const item = getShopItemById(boardId);
  return {
    id: boardId,
    tileBg: item?.board3D?.tileBgHex || '#0D1322',
    innerBg: item?.board3D?.innerHex || '#080C17',
    // the house board has a bare cloth in the middle, the others their picture
    centerImage: item?.board3D?.sculpture === 'table' ? undefined : item?.previewImage,
  };
}

export const fmt = (n: number) => n.toLocaleString('ru-RU');
/** Keeps «1 500» on one line. */
const glue = (text: string) => text.replace(/(\d) (?=\d{3})/g, '$1\u00A0');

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
      return onLight ? '#5F8A2A' : '#A9C97A';
    case 'chance':
      return onLight ? '#B8372C' : '#E58A72';
    case 'treasury':
      return onLight ? '#2F5C9E' : '#8FC1DD';
    case 'tax':
      return onLight ? '#A03122' : '#E08A78';
    case 'corner_go':
      return onLight ? '#2C8455' : '#7FCB9A';
    default:
      return onLight ? '#77614A' : '#A9A294';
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
      // the figure rises from its foot, so on the top side it steps onto the cloth
      return { x, y: inner + 3.6, along: 'x' };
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
export function useSteppedPositions(players: GamePlayer[]): Record<string, number> {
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
  const k = Math.max(1, unit / 36); // desktop cells are larger: bands and houses grow with them
  const band = corner ? 0 : (houses > 0 ? 9 : 5) * k;
  const fontWidth = CELL_FONT_WIDTH;
  const fontMax = Math.max(11.5, Math.min(17, unit * 0.27));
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
                <span key={i} className="pb-house rounded-[1px]" style={{ width: 5 * k, height: 5 * k }} />
              ))
            : houses === 5 && (
                <span
                  className="pb-hotel rounded-[1px]"
                  style={vertical ? { width: 6 * k, height: 16 * k } : { width: 16 * k, height: 6 * k }}
                />
              )}
        </span>
      )}
      <span className={`absolute inset-0 flex flex-col items-center text-center ${corner ? 'justify-end pb-[3px]' : 'justify-center'}`} style={corner ? undefined : pad}>
        {icon && tile.kind !== 'tax' && <SpecialIcon tile={tile} size={Math.min(26, unit * 0.42)} onLight={light} />}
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
export function StreetCard({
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

/** The middle of the board. */
export function BoardCentre({
  gameState,
  localPlayerId,
  side,
  innerBg,
  diceSkinId,
  rollingAnim,
  peek,
  onClosePeek,
  onOpenTileDetails,
  canTrade,
  onOpenTrade,
  onRoll,
}: {
  gameState: MonopolyGameState;
  localPlayerId: string;
  /** Board side in px. */
  side: number;
  innerBg: string;
  diceSkinId: string;
  rollingAnim: boolean;
  peek: Peek;
  onClosePeek: () => void;
  onOpenTileDetails: (tileId: number) => void;
  canTrade?: boolean;
  onOpenTrade?: () => void;
  onRoll: () => void;
}) {
  const tiles = getBoardTiles(gameState.editionId);
  const cur = gameState.currencySymbol || 'M';
  const active = gameState.players[gameState.currentPlayerIndex];
  const isMyTurn = active?.id === localPlayerId;
  const tight = side < 372;
  /** Desktop: the middle is much larger than a card needs. */
  const roomy = side >= 560;
  const auction = gameState.phase === 'awaiting_auction' ? gameState.auction ?? null : null;
  const myDebt = gameState.phase === 'awaiting_debt' && gameState.debtorId === localPlayerId;
  const pending = gameState.pendingTileId != null ? tiles[gameState.pendingTileId] : null;
  const creditTile = gameState.purchaseDebtTileId != null ? tiles[gameState.purchaseDebtTileId] : null;
  const myCash = gameState.players.find((p) => p.id === localPlayerId)?.money ?? 0;
  const peekTile = peek?.kind === 'tile' ? tiles[peek.id] : null;
  const peekPlayer = peek?.kind === 'player' ? gameState.players.find((p) => p.id === peek.id) ?? null : null;

  const dice = (size: number) => (
    <div className="flex items-center justify-center" style={{ gap: size * 0.28 }}>
      {[0, 1].map((i) => (
        <NeonDiceFace
          key={i}
          value={gameState.lastDice?.[i] ?? 5 + i}
          diceSkinId={diceSkinId}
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

  const card = (node: React.ReactNode, height = 380) => (
    <div className="w-full h-full flex items-center justify-center">
      <div className="w-full h-full" style={roomy ? { maxWidth: 320, maxHeight: height } : undefined}>
        {node}
      </div>
    </div>
  );

  if (peekTile) {
    return card(
      <StreetCard
        tile={peekTile}
        gameState={gameState}
        localPlayerId={localPlayerId}
        tight={tight}
        onClose={onClosePeek}
        onMore={() => onOpenTileDetails(peekTile.id)}
      />
    );
  }

  if (peekPlayer) {
    const streets = tiles.filter((t) => gameState.ownership[t.id]?.ownerId === peekPlayer.id);
    const houses = streets.reduce((n, t) => n + Math.min(4, gameState.ownership[t.id]?.houses ?? 0), 0);
    return card(
      <div className="pb-card w-full h-full p-3 gap-2 flex flex-col justify-between relative">
        <button type="button" onClick={onClosePeek} aria-label="Закрыть карточку" className="absolute top-0 right-0 w-11 h-11 flex items-center justify-center">
          <X className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2 pr-8">
          <TokenSprite tokenId={peekPlayer.equipped.token} color={peekPlayer.color} size={38} />
          <div className="min-w-0">
            <div className="font-display text-[15px] font-bold truncate">{peekPlayer.name}</div>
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
        {onOpenTrade && peekPlayer.id !== localPlayerId && !peekPlayer.bankrupt && (
          <button
            type="button"
            disabled={!canTrade}
            onClick={onOpenTrade}
            className="btn-theme-surface min-h-[40px] text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <ArrowLeftRight className="w-4 h-4" /> Предложить обмен
          </button>
        )}
      </div>,
      250
    );
  }

  if (auction) {
    const leader = gameState.players.find((p) => p.id === auction.highestBidderId);
    return card(
      <div className="w-full h-full flex flex-col gap-1.5">
        <div className="flex-1 min-h-0">
          <StreetCard tile={tiles[auction.tileId]} gameState={gameState} localPlayerId={localPlayerId} tight={!roomy} headline="Аукцион" />
        </div>
        <div className="pb-card pb-card-auction shrink-0 px-3 py-1.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10.5px] text-[var(--pb-card-muted)]">{leader ? 'Лидирует' : 'Ставок пока нет'}</div>
            <div className="text-[13px] font-bold truncate">
              {leader && <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: leader.color }} />}
              {leader ? (leader.id === localPlayerId ? 'Вы' : leader.name) : 'Начните первым'}
            </div>
          </div>
          <div className="font-mono-num text-[19px] font-black text-[var(--pb-card-money)] whitespace-nowrap">
            {fmt(auction.currentBid)} {cur}
          </div>
        </div>
      </div>
    );
  }

  if (gameState.phase === 'awaiting_buy' && pending && !rollingAnim) {
    return card(
      <StreetCard
        tile={pending}
        gameState={gameState}
        localPlayerId={localPlayerId}
        tight={tight}
        headline={isMyTurn ? 'Свободна' : `Решает ${active.name}`}
      />
    );
  }

  if (myDebt) {
    return (
      <div className={`pb-card w-full max-w-[340px] p-4 text-center ${creditTile ? 'pb-card-auction' : 'pb-card-alert'}`}>
        <div className="text-[12.5px]">{creditTile ? `Чтобы купить «${creditTile.shortName}», соберите` : 'Не хватает денег. Соберите'}</div>
        <div className={`font-mono-num text-[26px] font-black my-1 ${creditTile ? 'text-[var(--pb-card-money)]' : 'text-[var(--pb-card-bad)]'}`}>
          {fmt(Math.max(0, -myCash))} {cur}
        </div>
        <div className="text-[12.5px] text-[var(--pb-card-muted)] leading-snug">Заложите улицы или продайте дома.</div>
      </div>
    );
  }

  const drawn = gameState.lastCard;
  const log = gameState.logs[0];
  const myRoll = isMyTurn && gameState.phase === 'awaiting_roll';
  return (
    <div
      className="w-full h-full flex flex-col items-center justify-center gap-3 text-center px-1"
      style={{ color: isLightHex(innerBg) ? '#241B12' : '#FFFFFF' }}
    >
      {side >= 330 && <div className="pb-brand font-display" style={{ fontSize: side * 0.062 }}>{GAME_NAME}</div>}
      <button
        type="button"
        disabled={!myRoll || rollingAnim}
        onClick={onRoll}
        aria-label={myRoll ? 'Бросить кубики' : 'Последний бросок'}
        data-testid="board-2d-dice-btn"
        className={`rounded-2xl px-4 py-3 ${myRoll && !rollingAnim ? 'phone-dice-ready' : ''}`}
      >
        {dice(Math.min(76, side * (roomy ? 0.11 : 0.145)))}
      </button>
      {drawn && !myRoll ? (
        <div className={`pb-card pb-drawn w-full max-w-[340px] px-3 py-2 ${drawn.deck === 'chance' ? 'pb-deck-chance' : 'pb-deck-treasury'}`}>
          <div className="text-[13px] font-bold">
            {drawn.deck === 'chance' ? 'Шанс' : 'Казна'}: {drawn.title}
          </div>
          <div className="text-[12px] text-[var(--pb-card-muted)] leading-snug mt-0.5">{glue(drawn.description)}</div>
        </div>
      ) : (
        <div className="pb-note max-w-[420px]">
          <div className={`leading-snug line-clamp-3 ${roomy ? 'text-[16px]' : 'text-[14px]'} ${myRoll ? 'font-bold' : 'font-semibold'}`}>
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

/** The square board itself: 40 cells, the cloth in the middle, the figurines. */
export function Board2D({
  gameState,
  skin,
  side,
  peek,
  onTapTile,
  children,
}: {
  gameState: MonopolyGameState;
  skin: BoardSkin2D;
  /** Board side in px. */
  side: number;
  peek: Peek;
  onTapTile: (tileId: number) => void;
  /** The middle of the board (BoardCentre). */
  children: React.ReactNode;
}) {
  const tiles = getBoardTiles(gameState.editionId);
  const positions = useSteppedPositions(gameState.players);
  const active = gameState.players[gameState.currentPlayerIndex];
  const unit = (side - 6) / TOTAL_FR;
  const auctionTile = gameState.phase === 'awaiting_auction' ? gameState.auction?.tileId : undefined;
  const shownPlayer = peek?.kind === 'player' ? peek.id : null;
  const rents = useMemo(
    () => new Map(Object.keys(gameState.ownership).map((id) => [Number(id), calculateRent(gameState, Number(id), 7)])),
    [gameState]
  );

  const tokensByTile = new Map<number, GamePlayer[]>();
  for (const p of gameState.players) {
    if (p.bankrupt) continue;
    const pos = positions[p.id] ?? p.position;
    tokensByTile.set(pos, [...(tokensByTile.get(pos) ?? []), p]);
  }

  return (
    <div
      className="pb-board relative shrink-0 p-[3px] grid gap-[2px]"
      data-board={skin.id}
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
        style={{ gridColumn: '2 / 11', gridRow: '2 / 11', backgroundColor: skin.innerBg, padding: side < 372 ? 12 : 16 }}
      >
        {skin.centerImage && (
          <img
            src={skin.centerImage}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-[var(--pb-centre-img)]"
            onError={(e) => (e.currentTarget.style.display = 'none')}
          />
        )}
        <div className="relative w-full h-full flex items-center justify-center" data-testid="phone-centre">
          {children}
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
            bg={skin.tileBg}
            ownerColor={owner?.color}
            houses={own?.houses ?? 0}
            mortgaged={Boolean(own?.mortgaged)}
            rent={rents.get(tile.id) ?? 0}
            goSalary={gameState.goSalary}
            dimmed={Boolean(shownPlayer && own?.ownerId !== shownPlayer)}
            busy={tokensByTile.has(tile.id)}
            state={
              peek?.kind === 'tile' && peek.id === tile.id
                ? 'peek'
                : (auctionTile ?? gameState.pendingTileId) === tile.id
                ? 'pending'
                : null
            }
            onTap={onTapTile}
          />
        );
      })}
      {/* Figurines walk on the inner edge of the streets */}
      {Array.from(tokensByTile.entries()).flatMap(([tileId, list]) => {
        const spot = tokenSpot(tiles[tileId]);
        const onCorner = tiles[tileId].side === 'corner';
        const gap = unit * (list.length > 3 ? 0.27 : list.length > 2 ? 0.3 : 0.4);
        return list.map((p, i) => {
          const shift = (i - (list.length - 1) / 2) * gap;
          const turn = p.id === active?.id;
          const base = onCorner ? (list.length > 3 ? 0.42 : list.length > 1 ? 0.48 : 0.58) : turn ? 0.7 : list.length > 2 ? 0.48 : 0.58;
          const size = Math.round(unit * base);
          return (
            <span
              key={p.id}
              className="pb-token pointer-events-none absolute"
              data-turn={turn || undefined}
              style={{
                left: `calc(${spot.x}% + ${spot.along === 'x' ? shift : 0}px)`,
                top: `calc(${spot.y}% + ${spot.along === 'y' ? shift : 0}px)`,
                width: size,
                height: size,
                transform: 'translate(-50%, -50%)',
                transition: 'left 110ms linear, top 110ms linear',
                color: p.color,
                zIndex: turn ? 21 : 20,
              }}
            >
              <TokenFigure tokenId={p.equipped.token} color={p.color} height={size * 2.2} />
            </span>
          );
        });
      })}
    </div>
  );
}
