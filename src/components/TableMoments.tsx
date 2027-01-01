/**
 * The two moments a match is remembered by, played out on the table:
 *  - you buy a street: its deed is stamped and slides down to your cards;
 *  - anyone completes a quarter: its deeds fan out over a brass plate.
 * They never take a tap and are gone within two seconds.
 */
import React, { useEffect, useRef, useState } from 'react';
import { DISTRICT_COLORS, getBoardTiles } from '../game/catalog';
import { hasFullMonopoly } from '../game/monopolyEngine';
import type { BoardTile, GamePlayer, MonopolyGameState } from '../game/types';
import { bandInk, fmt, tileAccent } from './Board2D';
import { CityPhotoTile } from './CityPhotoTile';

type Moment =
  | { key: string; kind: 'bought'; tile: BoardTile }
  | { key: string; kind: 'quarter'; tiles: BoardTile[]; player: GamePlayer; from?: GamePlayer };

const LASTS = { bought: 1250, quarter: 2900 };

function MiniDeed({ tile, price, style }: { tile: BoardTile; price?: string; style?: React.CSSProperties }) {
  const band = bandInk(tileAccent(tile, true));
  return (
    <span className="moment-deed" style={style}>
      <span className="block truncate px-1.5 py-1.5 text-center font-display text-[13px] font-extrabold leading-none" style={{ backgroundColor: band.bg, color: band.ink }}>
        {tile.shortName}
      </span>
      {tile.photo && <CityPhotoTile photo={tile.photo} className="deed-photo m-[5px] h-[62px]" />}
      {price && <span className="block pb-1.5 text-center text-[14px] font-bold leading-none">{price}</span>}
    </span>
  );
}

export function TableMoments({ gameState, localPlayerId }: { gameState: MonopolyGameState; localPlayerId: string }) {
  const [moment, setMoment] = useState<Moment | null>(null);
  const seen = useRef({ id: gameState.id, ownership: gameState.ownership });

  useEffect(() => {
    const before = seen.current;
    seen.current = { id: gameState.id, ownership: gameState.ownership };
    if (before.id !== gameState.id) return setMoment(null); // another match: nothing happened in it yet
    if (before.ownership === gameState.ownership) return;
    const tiles = getBoardTiles(gameState.editionId);
    const gained = tiles.filter((t) => gameState.ownership[t.id] && gameState.ownership[t.id]!.ownerId !== before.ownership[t.id]?.ownerId);
    const last = gained.find((t) => t.group && hasFullMonopoly(gameState, gameState.ownership[t.id]!.ownerId, t));
    const owner = last && gameState.players.find((p) => p.id === gameState.ownership[last.id]!.ownerId);
    if (last && owner) {
      const quarter = tiles.filter((t) => t.kind === 'property' && t.group === last.group);
      setMoment({ key: `q${last.id}_${gameState.turnNumber}`, kind: 'quarter', tiles: quarter, player: owner, from: gameState.players.find((p) => p.id === before.ownership[last.id]?.ownerId) });
    } else if (gained.length === 1 && gameState.ownership[gained[0].id]!.ownerId === localPlayerId) {
      setMoment({ key: `b${gained[0].id}_${gameState.turnNumber}`, kind: 'bought', tile: gained[0] });
    }
  }, [gameState, localPlayerId]);

  useEffect(() => {
    if (!moment) return;
    const t = setTimeout(() => setMoment(null), LASTS[moment.kind]);
    return () => clearTimeout(t);
  }, [moment]);

  if (!moment) return null;
  const cur = gameState.currencySymbol || 'M';
  return (
    <div key={moment.key} className="fixed inset-0 z-[45] pointer-events-none flex items-center justify-center pb-[18vh]" role="status" aria-live="polite" data-testid="table-moment">
      {moment.kind === 'bought' ? (
        <span className="moment-bought relative">
          <MiniDeed tile={moment.tile} price={`${fmt(moment.tile.price)} ${cur}`} />
          <span className="deed-stamp moment-stamp">Куплено</span>
        </span>
      ) : (
        <div className="moment-quarter flex flex-col items-center">
          <div className="flex justify-center">
            {moment.tiles.map((t, i) => {
              const turn = (i - (moment.tiles.length - 1) / 2) * 11;
              return <MiniDeed key={t.id} tile={t} style={{ ['--turn' as string]: `${turn}deg`, ['--drop' as string]: `${Math.abs(turn) * 0.9}px`, animationDelay: `${i * 110}ms`, marginInline: -9 }} />;
            })}
          </div>
          <div className="moment-plate">
            <div className="font-display text-[20px] font-extrabold leading-tight">Квартал собран!</div>
            <div className="text-[13px] font-bold">
              {moment.player.id === localPlayerId ? 'Вы' : moment.player.name} · {DISTRICT_COLORS[moment.tiles[0].group!].name.toLowerCase()} группа · рента ×2
            </div>
            {moment.from && (
              <div className="text-[12.5px] leading-tight">
                Обмен: {moment.player.name} ⇄ {moment.from.name}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
