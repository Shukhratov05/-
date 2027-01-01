/**
 * The flat board, one for every screen: phone, landscape and desktop.
 * Board2D draws the cells and the figurines, BoardCentre the one thing that matters now
 * (dice, the street for sale, the auction, a card, the last event) or what was tapped.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Landmark, Plane, TrainFront, X, Zap } from 'lucide-react';
import { imageUrl, specialPlate, type BoardSkin } from '../game/boardSkins';
import { fitFont, fitTileName } from '../game/boardCamera';
import { DISTRICT_COLORS, getBoardTiles } from '../game/catalog';
import { calculateNetWorth, calculateRent, hasFullMonopoly } from '../game/monopolyEngine';
import { stepMs } from '../game/pacing';
import { GAME_NAME } from '../game/themes';
import type { BoardTile, DrawnCardRecord, GamePlayer, MonopolyGameState } from '../game/types';
import { CityPhotoTile } from './CityPhotoTile';
import { FeedText } from './FeedLine';
import { FortuneCard } from './FortuneCard';
import { TokenFigure } from './IconsAndSprites';
import { TelegramDiceCube } from './TelegramDiceCube';
import { ChestMark, CornerMark, HotelMark, HouseMark } from './TableIcons';

const TILE_COUNT = 40;
/** Corner cells are a little larger than street cells. */
export const CORNER_FR = 1.25;
export const TOTAL_FR = 9 + CORNER_FR * 2;
/** Cells are set in a narrow face: about 0.8 of the width fitFont expects. */
const CELL_FONT_WIDTH = 0.8;

/** What the player tapped on the board. */
export type Peek = { kind: 'tile'; id: number } | { kind: 'player'; id: string } | null;

/** The board's own look for the flat view; the style of the screens does not touch it (see .pb-board in index.css). */
function boardVars(skin: BoardSkin): React.CSSProperties {
  const { frame, line, centre, print, decks } = skin;
  return {
    '--bd-frame': frame.hex,
    '--bd-frame-photo': frame.photo ? `url(${imageUrl(frame.photo.file)})` : 'none',
    '--bd-line': line.hex,
    '--bd-glow': line.glow ? line.hex : 'transparent',
    '--bd-centre': centre.hex,
    '--bd-centre-photo': `url(${imageUrl(centre.photo)})`,
    '--bd-centre-size': centre.repeat ? '320px' : '100%',
    '--bd-name': print.hex,
    '--bd-shade': print.shade ?? 'rgba(0, 0, 0, 0.45)',
    '--bd-plate': print.plate,
    '--bd-font': print.font === 'sans' ? '"Unbounded", sans-serif' : '"Bitter", Georgia, serif',
    '--bd-chance': decks.chance,
    '--bd-treasury': decks.treasury,
    '--bd-deck-ink': decks.ink,
  } as React.CSSProperties;
}

export const fmt = (n: number) => n.toLocaleString('ru-RU');
/** Keeps «1 500» on one line. */
const glue = (text: string) => text.replace(/(\d) (?=\d{3})/g, '$1\u00A0');

/** A colour band with words on it: the band and the ink that reads on it. */
export function bandInk(hex: string): { bg: string; ink: string } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.47
    ? { bg: hex, ink: '#241B12' }
    : { bg: `color-mix(in srgb, ${hex} 84%, black)`, ink: '#FFF7E6' };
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
export function useSteppedPositions(players: GamePlayer[], waitingId?: string | null, fast = false): Record<string, number> {
  const [shown, setShown] = useState<Record<string, number>>(() =>
    Object.fromEntries(players.map((p) => [p.id, p.position]))
  );
  useEffect(() => {
    const timers = players
      .filter((p) => (shown[p.id] ?? -1) !== p.position && p.id !== waitingId)
      .map((p) => {
        const from = shown[p.id] ?? p.position;
        const steps = (p.position - from + TILE_COUNT) % TILE_COUNT;
        const jump = shown[p.id] === undefined || (p.inJail && p.position === 10) || steps > 14;
        return setTimeout(
          () => setShown((prev) => ({ ...prev, [p.id]: jump ? p.position : (from + 1) % TILE_COUNT })),
          jump ? 30 : stepMs(fast)
        );
      });
    return () => timers.forEach(clearTimeout);
  }, [players, shown, waitingId, fast]);
  return shown;
}

function SpecialIcon({ tile, size, onLight = false, color = tileAccent(tile, onLight), solid = false }: { tile: BoardTile; size: number; onLight?: boolean; color?: string; /** Filled: thin lines get lost in a small cell. */ solid?: boolean }) {
  const cls = 'shrink-0';
  switch (tile.kind) {
    case 'station':
      if (tile.country === 'Вокзал') return <TrainFront className={cls} style={{ color, width: size, height: size }} strokeWidth={solid ? 2.6 : 2} />;
      return <Plane className={cls} style={{ color, width: size, height: size }} fill={solid ? 'currentColor' : 'none'} />;
    case 'utility':
      return <Zap className={cls} style={{ color, width: size, height: size }} fill={solid ? 'currentColor' : 'none'} />;
    case 'treasury':
      return <ChestMark className={cls} style={{ color, width: size, height: size }} />;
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

/** The stock's colour with the picture showing through at the given strength. */
const veil = (hex: string, strength: number) => `${hex}${Math.round((1 - strength) * 255).toString(16).padStart(2, '0')}`;

/** Keeps white letters readable over a figure. */
const OVER_FIGURE = '0 0 2px rgba(0,0,0,0.9), 0 0 4px rgba(0,0,0,0.55), 0 1px 2px rgba(0,0,0,0.9)';

/** One cell: a flat plate with the group band on the inner edge, a name and one number. */
const Cell = React.memo(function Cell({
  tile,
  unit,
  skin,
  ownerColor,
  ownerToken,
  houses,
  mortgaged,
  rent,
  goSalary,
  pool,
  dimmed,
  busy,
  state,
  onTap,
}: {
  tile: BoardTile;
  unit: number;
  skin: BoardSkin;
  ownerColor?: string;
  /** The owner's figure, shown behind the name. */
  ownerToken?: string;
  houses: number;
  mortgaged: boolean;
  rent: number;
  goSalary: number;
  /** Money lying on the free parking. */
  pool: number;
  dimmed: boolean;
  /** Someone stands here (corners hide their number then). */
  busy: boolean;
  state: 'pending' | 'peek' | 'active' | null;
  onTap: (id: number) => void;
}) {
  const corner = tile.side === 'corner';
  const vertical = tile.side === 'left' || tile.side === 'right';
  const k = Math.max(1, unit / 36); // desktop cells are larger: bands and houses grow with them
  // airports and power stations carry their sign in the band, where streets have the colour
  const sign = tile.kind === 'station' || tile.kind === 'utility';
  const band = corner ? 0 : (sign ? 13 : houses > 0 ? 9 : 5) * k;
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
      : tile.kind === 'corner_parking' && pool > 0
      ? String(pool)
      : '';
  const icon = !corner && !tile.group && tile.price === 0;
  const { cell } = skin;
  const light = cell.light;
  const plate = specialPlate(tile.kind, skin);
  const printed = plate && !ownerColor ? plate : null; // an owned one takes the owner's colour like any street
  // whose street it is must be seen at once: the whole cell in the owner's colour, their figure behind the name
  const fill = Boolean(ownerColor);
  const ink = printed?.ink ?? (fill ? '#FFFFFF' : cell.ink);
  const accent = plate?.ground ?? tileAccent(tile, light);
  const bandSide = { top: 'bottom', bottom: 'top', left: 'right', right: 'left', corner: 'top' }[tile.side];
  const pad = { [`padding${bandSide[0].toUpperCase()}${bandSide.slice(1)}`]: band } as React.CSSProperties;

  return (
    <button
      type="button"
      onClick={() => onTap(tile.id)}
      aria-label={`${tile.name}${tile.price ? `, цена ${tile.price}` : ''}${ownerColor ? `, рента ${rent}` : ''}`}
      data-tile={tile.id}
      className={`pb-cell relative overflow-hidden rounded-[var(--pb-cell-radius)] ${plate?.glow ? 'pb-cell-glow' : ''} transition-opacity duration-200 ${dimmed ? 'opacity-25' : ''} ${
        state === 'pending' ? 'phone-cell-pending' : ''
      }`}
      style={{
        gridRow: tile.gridRow + 1,
        gridColumn: tile.gridCol + 1,
        backgroundColor: printed?.ground ?? (fill ? `color-mix(in srgb, ${ownerColor} 88%, black)` : cell.stock),
        backgroundImage: [
          // a lit enamel plate rather than a flat patch
          printed && 'radial-gradient(120% 90% at 50% 20%, rgba(255,255,255,0.24), transparent 60%)',
          mortgaged && 'repeating-linear-gradient(135deg, rgba(0,0,0,0.38) 0 4px, transparent 4px 9px)',
          // stone shows through the print
          !printed && !fill && cell.photo && `linear-gradient(${veil(cell.stock, cell.photo.strength)}, ${veil(cell.stock, cell.photo.strength)}), url(${imageUrl(cell.photo.file)})`,
        ]
          .filter(Boolean)
          .join(', '),
        backgroundPosition: `${tile.id * 37}px ${tile.id * 53}px`,
        boxShadow: `inset 0 0 0 ${state || ownerColor ? 1.5 : 1}px ${
          state === 'peek' ? cell.ink : state ? 'var(--t-accent)' : ownerColor ?? (printed ? 'rgba(255,255,255,0.35)' : `${cell.rule}${light ? '59' : '80'}`)
        }${plate?.glow ? `, 0 0 8px 2px ${plate.glow}` : ''}`,
        ...pad,
      }}
    >
      {!corner && (
        <span
          className={`absolute flex items-center justify-center gap-[2px] ${vertical ? 'flex-col' : ''}`}
          style={{
            backgroundColor: printed ? 'transparent' : accent,
            [bandSide]: 0,
            ...(vertical ? { top: 0, bottom: 0, width: band } : { left: 0, right: 0, height: band }),
          }}
        >
          {sign && plate && <SpecialIcon tile={tile} size={band * 0.92} color={plate.icon} solid />}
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
      {ownerToken && (
        <span className="absolute overflow-hidden" style={{ inset: 0, [bandSide]: band, opacity: mortgaged ? 0.35 : 0.8 }}>
          {/* larger than the cell, so the figure fills it and its stand goes under the edge */}
          <span className="absolute left-1/2" style={{ top: `calc(50% + ${Math.min(cellH, w) * 0.84}px)` }}>
            <TokenFigure tokenId={ownerToken} color={ownerColor} height={Math.min(cellH, w) * 1.7} />
          </span>
        </span>
      )}
      <span className={`absolute inset-0 flex flex-col items-center text-center ${corner ? 'justify-end pb-[3px]' : 'justify-center'}`} style={corner ? undefined : pad}>
        {corner && !busy && <CornerMark kind={tile.kind} size={cellH - name.font - (number ? numberFont : 0) - 12} ink={cell.ink} />}
        {icon && tile.kind !== 'tax' && <SpecialIcon tile={tile} size={Math.min(30, unit * 0.46)} color={plate?.icon} solid />}
        {name.lines.map((line, i) => (
          <span
            key={i}
            className="font-bold leading-[1.08] whitespace-nowrap"
            style={{ fontSize: name.font, color: ink, textShadow: fill ? OVER_FIGURE : undefined }}
          >
            {line}
          </span>
        ))}
        {number && !(corner && busy) && (
          <span
            className="font-mono-num font-bold leading-[1.15] whitespace-nowrap"
            style={{
              textShadow: fill ? OVER_FIGURE : undefined,
              fontSize: Math.min(numberFont, textW / (number.length * 0.61 * fontWidth)),
              color: tile.taxAmount ? cell.tax : tile.kind === 'corner_go' ? cell.salary : ownerColor ? ink : printed ? printed.ink : cell.price,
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
  narrow = false,
  onClose,
  onMore,
}: {
  tile: BoardTile;
  gameState: MonopolyGameState;
  localPlayerId: string;
  headline?: React.ReactNode;
  tight: boolean;
  /** Hardly 200 px wide (a small phone on its side): a number stands for the row of houses. */
  narrow?: boolean;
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

  const rents: Array<{ label: string; value: string; on: boolean; houses?: number }> =
    tile.kind === 'property' && tile.rents
      ? tile.rents.map((r, i) => ({
          label: i === 0 ? 'земля' : i === 5 ? 'отель' : `${i} дом`,
          houses: i,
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

  const band = bandInk(tileAccent(tile, true));
  const kindName = tile.group
    ? `${DISTRICT_COLORS[tile.group].name} улица`
    : tile.kind === 'station'
    ? tile.country === 'Вокзал' ? 'Вокзалы' : 'Аэропорты'
    : tile.kind === 'utility'
    ? 'Энергия'
    : tile.kind === 'chance' || tile.kind === 'treasury'
    ? 'Колода карт'
    : tile.kind === 'tax'
    ? 'Налог'
    : 'Угол доски';

  return (
    <div className="pb-card street-card w-full h-full flex flex-col overflow-hidden" data-testid="street-card">
      {/* head of the card: the colour of the quarter, as on the board */}
      <div className="shrink-0 flex items-center gap-2 pl-3 h-[30px]" style={{ backgroundColor: band.bg, color: band.ink }}>
        <span className="text-[12px] font-bold truncate flex-1">{kindName}</span>
        {headline && <span className={`text-[12px] font-bold whitespace-nowrap ${onClose ? '' : 'pr-3'}`}>{headline}</span>}
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Закрыть карточку" className="relative w-11 h-full flex items-center justify-center before:absolute before:inset-x-0 before:-top-2 before:-bottom-3">
            <X className="w-[18px] h-[18px]" />
          </button>
        )}
      </div>
      {tile.photo ? (
        <div className="flex-1 min-h-[30px] shrink p-[5px] pb-0">
          <CityPhotoTile photo={tile.photo} className="deed-photo w-full h-full" />
        </div>
      ) : (
        <div className="flex-1 min-h-[30px] shrink flex items-center justify-center">
          {tile.side === 'corner' ? <CornerMark kind={tile.kind} size={44} ink="#3B2D1F" /> : <SpecialIcon tile={tile} size={44} onLight />}
        </div>
      )}
      <div className={`px-3 ${tight ? 'pb-2 pt-1 space-y-1' : 'pb-2.5 pt-1.5 space-y-2'}`}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display font-bold text-[17px] leading-tight truncate">{tile.name}</span>
          {tile.price > 0 && (
            <span className="font-mono-num font-bold text-[var(--pb-card-money)] text-[16px] whitespace-nowrap leading-tight">
              {fmt(tile.price)} {cur}
            </span>
          )}
        </div>
        {about[tile.kind] && <p className="text-[13px] leading-snug">{about[tile.kind]}</p>}
        {rents.length > 0 && (
          <div className="rent-table grid" style={{ gridTemplateColumns: `repeat(${rents.length}, minmax(0, 1fr))` }} aria-label="Рента">
            {rents.map((r) => (
              <div key={r.label} data-on={r.on || undefined} aria-label={`${r.label}: ${r.value}`}>
                <span className="h-[12px] flex items-center justify-center gap-px text-[11px] leading-none">
                  {r.houses === undefined || r.houses === 0 ? (
                    narrow && r.houses === 0 ? (
                      '0'
                    ) : (
                      r.label
                    )
                  ) : r.houses === 5 ? (
                    <HotelMark size={11} />
                  ) : narrow ? (
                    <>
                      {r.houses}
                      <HouseMark size={9} />
                    </>
                  ) : (
                    Array.from({ length: r.houses }, (_, i) => <HouseMark key={i} size={8} />)
                  )}
                </span>
                <b className="block font-mono-num leading-[1.25]" style={{ fontSize: narrow ? 10.5 : tight ? 11.5 : 12.5 }}>
                  {r.value}
                </b>
              </div>
            ))}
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
                  className={`flex-1 min-w-0 truncate text-center rounded-[3px] px-1 py-[3px] text-[11px] leading-none font-cell ${t.id === tile.id ? 'font-bold' : ''}`}
                  style={{
                    backgroundColor: holder ? `${holder.color}38` : undefined,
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
          <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--pb-card-muted)] leading-tight">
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
                `Дом стоит ${fmt(tile.houseCost ?? 0)} ${cur}`
              )}
            </span>
            {onMore && tile.price > 0 && (
              <button type="button" onClick={onMore} className="text-[var(--pb-card-link)] font-bold whitespace-nowrap -my-3 py-3 pl-2">
                Подробнее ›
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

type CentreProps = {
  gameState: MonopolyGameState;
  localPlayerId: string;
  /** Board side in px (in 3D: the smaller side of the view). */
  side: number;
  /** The dice are in the hand or still rolling: nothing covers them. */
  rollingAnim: boolean;
  /** The same, and until the figure stands on its cell: no card covers the walk. */
  moving: boolean;
  /** In the hand: the result is not known yet. */
  shaking: boolean;
  peek: Peek;
  onClosePeek: () => void;
  onOpenTileDetails: (tileId: number) => void;
  canTrade?: boolean;
  onOpenTrade?: () => void;
  /** The «Шанс» or «Казна» card lying open, see useDrawnCard. */
  drawn: DrawnCardRecord | null;
  onCloseDrawn: () => void;
};

/** What the board must show now: a tapped street or player, a drawn card, a sale, an auction, a debt. Null when nothing. */
export function boardNotice({
  gameState,
  localPlayerId,
  side,
  moving,
  peek,
  onClosePeek,
  onOpenTileDetails,
  canTrade,
  onOpenTrade,
  drawn,
  onCloseDrawn,
}: CentreProps): React.ReactNode {
  const tiles = getBoardTiles(gameState.editionId);
  const cur = gameState.currencySymbol || 'M';
  const active = gameState.players[gameState.currentPlayerIndex];
  const isMyTurn = active?.id === localPlayerId;
  const tight = side < 372;
  const narrow = side < 330;
  /** Desktop: the middle is much larger than a card needs. */
  const roomy = side >= 560;
  const auction = gameState.phase === 'awaiting_auction' ? gameState.auction ?? null : null;
  const myDebt = gameState.phase === 'awaiting_debt' && gameState.debtorId === localPlayerId;
  const pending = gameState.pendingTileId != null ? tiles[gameState.pendingTileId] : null;
  const creditTile = gameState.purchaseDebtTileId != null ? tiles[gameState.purchaseDebtTileId] : null;
  const myCash = gameState.players.find((p) => p.id === localPlayerId)?.money ?? 0;
  const peekTile = peek?.kind === 'tile' ? tiles[peek.id] : null;
  const peekPlayer = peek?.kind === 'player' ? gameState.players.find((p) => p.id === peek.id) ?? null : null;

  const card = (key: string, node: React.ReactNode, height = side * 0.58) => (
    <div className="w-full h-full flex items-center justify-center">
      <div key={key} className="w-full h-full animate-deal" style={roomy ? { maxWidth: Math.min(400, side * 0.52), maxHeight: height } : undefined}>
        {node}
      </div>
    </div>
  );

  if (peekTile) {
    return card(
      `t${peekTile.id}`,
      <StreetCard
        tile={peekTile}
        gameState={gameState}
        localPlayerId={localPlayerId}
        tight={tight}
        narrow={narrow}
        onClose={onClosePeek}
        onMore={() => onOpenTileDetails(peekTile.id)}
      />
    );
  }

  if (peekPlayer) {
    const streets = tiles.filter((t) => gameState.ownership[t.id]?.ownerId === peekPlayer.id);
    const houses = streets.reduce((n, t) => n + Math.min(4, gameState.ownership[t.id]?.houses ?? 0), 0);
    return card(
      `p${peekPlayer.id}`,
      <div className="pb-card w-full h-full p-3 gap-2 flex flex-col justify-between relative">
        <button type="button" onClick={onClosePeek} aria-label="Закрыть карточку" className="absolute top-0 right-0 w-11 h-11 flex items-center justify-center">
          <X className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-1 pr-8">
          <span className="relative w-[58px] h-[62px] shrink-0">
            <TokenFigure tokenId={peekPlayer.equipped.token} color={peekPlayer.color} height={70} />
          </span>
          <div className="min-w-0">
            <div className="font-display text-[17px] font-bold truncate">{peekPlayer.name}</div>
            <div className="text-[12px] text-[var(--pb-card-muted)]">Улицы подсвечены на доске</div>
          </div>
        </div>
        <dl className="flex-1 flex flex-col justify-evenly">
          {[
            ['Наличные', `${fmt(peekPlayer.money)} ${cur}`],
            ['Капитал', `${fmt(calculateNetWorth(gameState, peekPlayer.id))} ${cur}`],
            ['Улицы', String(streets.length)],
            ['Дома', String(houses)],
          ].map(([k, v]) => (
            <div key={k} className="leader-row text-[13px]">
              <dt>{k}</dt>
              <dd className="font-mono-num font-bold">{v}</dd>
            </div>
          ))}
        </dl>
        {onOpenTrade && peekPlayer.id !== localPlayerId && !peekPlayer.bankrupt && (
          <button
            type="button"
            disabled={!canTrade}
            onClick={onOpenTrade}
            className="btn-theme-surface min-h-[44px] text-[13px] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <ArrowLeftRight className="w-4 h-4" /> Предложить обмен
          </button>
        )}
      </div>,
      280
    );
  }

  if (drawn) {
    return card(
      `c${drawn.card.id}`,
      <FortuneCard draw={drawn} gameState={gameState} localPlayerId={localPlayerId} roomy={roomy} onClose={onCloseDrawn} />,
      360
    );
  }

  if (auction) {
    const leader = gameState.players.find((p) => p.id === auction.highestBidderId);
    return card(
      `a${auction.tileId}`,
      <div className="w-full h-full flex flex-col gap-1.5">
        <div className="flex-1 min-h-0">
          <StreetCard tile={tiles[auction.tileId]} gameState={gameState} localPlayerId={localPlayerId} tight={!roomy} narrow={narrow} headline="Аукцион" />
        </div>
        <div className="pb-card pb-card-auction shrink-0 px-3 py-1.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] text-[var(--pb-card-muted)]">{leader ? 'Лидирует' : 'Ставок пока нет'}</div>
            <div className="text-[14px] font-bold truncate">
              {leader && <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: leader.color }} />}
              {leader ? (leader.id === localPlayerId ? 'Вы' : leader.name) : 'Начните первым'}
            </div>
          </div>
          <div key={auction.currentBid} className="font-mono-num text-[22px] font-black text-[var(--pb-card-money)] whitespace-nowrap animate-bump">
            {fmt(auction.currentBid)} {cur}
          </div>
        </div>
      </div>
    );
  }

  if (gameState.phase === 'awaiting_buy' && pending && !moving) {
    return card(
      `b${pending.id}`,
      <StreetCard
        tile={pending}
        gameState={gameState}
        localPlayerId={localPlayerId}
        tight={tight}
        narrow={narrow}
        headline={isMyTurn ? 'Свободна' : `Решает ${active.name}`}
      />
    );
  }

  if (myDebt) {
    return (
      <div data-testid="debt-recovery-bar" className={`pb-card animate-deal w-full max-w-[340px] p-4 text-center ${creditTile ? 'pb-card-auction' : 'pb-card-alert'}`}>
        <div className="text-[14px] font-bold">{creditTile ? `Чтобы купить «${creditTile.shortName}», соберите` : 'Не хватает денег. Соберите'}</div>
        <div className={`font-mono-num text-[30px] leading-tight font-black my-1 ${creditTile ? 'text-[var(--pb-card-money)]' : 'text-[var(--pb-card-bad)]'}`}>
          {fmt(Math.max(0, -myCash))} {cur}
        </div>
        <div className="text-[13px] text-[var(--pb-card-muted)] leading-snug">Заложите улицы или продайте дома.</div>
      </div>
    );
  }
  return null;
}

/** The middle of the board: a card that needs attention, else the cloth with the dice. */
export function BoardCentre({ diceSkinId, onRoll, ...props }: CentreProps & { diceSkinId: string; onRoll: () => void }) {
  const { gameState, localPlayerId, side, rollingAnim, moving, shaking } = props;
  const notice = boardNotice(props);
  if (notice) {
    // the figures on the top side stand a little over the cloth: the card's head stays clear of them
    return (
      <div className="w-full h-full" style={{ paddingTop: side >= 560 ? 0 : side * 0.05 }}>
        {notice}
      </div>
    );
  }

  const active = gameState.players[gameState.currentPlayerIndex];
  const isMyTurn = active?.id === localPlayerId;
  const roomy = side >= 560;
  const log = gameState.logs[0];
  const myRoll = isMyTurn && gameState.phase === 'awaiting_roll';
  const die = Math.min(76, side * (roomy ? 0.11 : 0.145));
  return (
    <div
      className="w-full h-full flex flex-col items-center text-center"
    >
      <div className="felt-frame" aria-hidden="true" />
      {side >= 330 && (
        <div className="pb-brand font-display" style={{ fontSize: side * 0.07 }}>
          {GAME_NAME}
        </div>
      )}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center">
        <button
          type="button"
          disabled={!myRoll || moving}
          onClick={onRoll}
          aria-label={myRoll ? 'Бросить кубики' : 'Последний бросок'}
          data-testid="board-2d-dice-btn"
          className={`dice-tray flex items-center justify-center ${myRoll && !moving ? 'phone-dice-ready' : ''}`}
          style={{ gap: die * 0.28, padding: `${die * 0.24}px ${die * 0.36}px` }}
        >
          {[0, 1].map((i) => (
            <TelegramDiceCube
              key={i}
              value={gameState.lastDice?.[i] ?? 5 + i}
              diceSkinId={diceSkinId}
              rolling={shaking}
              rollSeq={gameState.lastDiceRollSeq ?? 0}
              dieIndex={i as 0 | 1}
              size={die}
            />
          ))}
        </button>
      </div>
      <div className="shrink-0 w-full flex items-center justify-between gap-1">
        <Deck kind="chance" side={side} />
        <div className={`pb-note flex-1 min-w-0 leading-snug line-clamp-4 font-bold ${roomy ? 'text-[18px]' : side < 372 ? 'text-[13px]' : 'text-[14px]'}`}>
          <span>{rollingAnim ? null : moving && gameState.lastDice ? <b className="animate-bump text-[21px]">Выпало {gameState.lastDice[0] + gameState.lastDice[1]}</b> : !myRoll ? log && <FeedText text={log.text} players={gameState.players} /> : active.inJail ? 'Дубль выпустит из тюрьмы' : 'Ваш бросок'}</span>
        </div>
        <Deck kind="treasury" side={side} />
      </div>
    </div>
  );
}

/** A deck lying on the board. */
function Deck({ kind, side }: { kind: 'chance' | 'treasury'; side: number }) {
  const w = Math.min(104, side * 0.165);
  return (
    <span className={`felt-deck font-display ${kind === 'chance' ? 'felt-deck-chance' : 'felt-deck-treasury'}`} style={{ width: w, height: w * 0.68, fontSize: w * 0.2 }} aria-hidden="true">
      {kind === 'chance' ? 'Шанс' : 'Казна'}
    </span>
  );
}

/** The square board itself: 40 cells, the cloth in the middle, the figurines. */
export function Board2D({
  gameState,
  skin,
  side,
  peek,
  onTapTile,
  diceBusy = false,
  fast = false,
  children,
}: {
  gameState: MonopolyGameState;
  skin: BoardSkin;
  /** Board side in px. */
  side: number;
  peek: Peek;
  onTapTile: (tileId: number) => void;
  /** The dice still roll: the figure stays until they lie. */
  diceBusy?: boolean;
  fast?: boolean;
  /** The middle of the board (BoardCentre). */
  children: React.ReactNode;
}) {
  const tiles = getBoardTiles(gameState.editionId);
  const positions = useSteppedPositions(gameState.players, diceBusy ? gameState.players[gameState.currentPlayerIndex]?.id : null, fast);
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
      data-plate={skin.print.plate ? '' : undefined}
      style={{
        ...boardVars(skin),
        width: side,
        height: side,
        gridTemplateColumns: `minmax(0,${CORNER_FR}fr) repeat(9, minmax(0,1fr)) minmax(0,${CORNER_FR}fr)`,
        gridTemplateRows: `minmax(0,${CORNER_FR}fr) repeat(9, minmax(0,1fr)) minmax(0,${CORNER_FR}fr)`,
      }}
      data-testid="phone-board-grid"
    >
      <div
        className="pb-centre relative rounded-lg overflow-hidden flex items-center justify-center"
        style={{ gridColumn: '2 / 11', gridRow: '2 / 11', padding: side < 372 ? 12 : 16 }}
      >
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
            skin={skin}
            ownerColor={owner?.color}
            ownerToken={owner?.equipped.token}
            houses={own?.houses ?? 0}
            mortgaged={Boolean(own?.mortgaged)}
            rent={rents.get(tile.id) ?? 0}
            goSalary={gameState.goSalary}
            pool={gameState.parkingPool}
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
        const crowd = list.length;
        // whoever moves stands next to the cell
        const queue = crowd > 1 ? [...list].sort((a, b) => Number(b.id === active?.id) - Number(a.id === active?.id)) : list;
        return queue.map((p, i) => {
          const turn = p.id === active?.id;
          let dx = 0;
          let dy = 0;
          if (onCorner) {
            dx = (i - (crowd - 1) / 2) * (crowd > 3 ? 0.27 : crowd > 2 ? 0.3 : 0.45);
          } else if (crowd > 1) {
            // in twos, further ranks on the open cloth: the figures do not hide each other
            const beside = i % 2;
            const rank = Math.floor(i / 2);
            const paired = crowd - rank * 2 > 1;
            if (spot.along === 'x') {
              dx = paired ? (beside - 0.5) * 0.92 : 0;
              dy = rank * (tiles[tileId].side === 'bottom' ? -0.95 : 0.95);
            } else if (crowd === 2) {
              // one above the other: a card may lie in the middle of the board
              dy = (i - 0.5) * 0.98;
            } else {
              dx = beside * 0.98 * (tiles[tileId].side === 'right' ? -1 : 1);
              dy = (rank - (Math.ceil(crowd / 2) - 1) / 2) * 0.95;
            }
          }
          const base = onCorner ? (crowd > 3 ? 0.42 : crowd > 1 ? 0.48 : 0.58) : turn ? 0.66 : crowd > 1 ? 0.52 : 0.58;
          const size = Math.round(unit * base);
          return (
            <span
              key={p.id}
              className="pb-token pointer-events-none absolute"
              data-turn={turn || undefined}
              style={{
                left: `calc(${spot.x}% + ${dx * unit}px)`,
                top: `calc(${spot.y}% + ${dy * unit}px)`,
                width: size,
                height: size,
                transform: 'translate(-50%, -50%)',
                transition: 'left 110ms linear, top 110ms linear',
                color: p.color,
                zIndex: 21 + Math.round(dy * 2) + (turn ? 1 : 0),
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
