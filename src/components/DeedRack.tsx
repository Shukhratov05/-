/**
 * The player's own title deeds, lying on the table in front of them: one column per
 * colour, each street a card of which the coloured head shows. Tapping opens «Мои улицы».
 */
import React from 'react';
import { getBoardTiles } from '../game/catalog';
import { hasFullMonopoly } from '../game/monopolyEngine';
import type { BoardTile, MonopolyGameState } from '../game/types';
import { bandInk, tileAccent } from './Board2D';
import { HotelMark, HouseMark } from './TableIcons';

/** Head of a card that lies under the next one. */
const HEAD = 18;
/** What must show of the front card: its head and one line under it. */
const FRONT = 38;

export function DeedRack({
  gameState,
  localPlayerId,
  height,
  wrap = false,
  onOpen,
}: {
  gameState: MonopolyGameState;
  localPlayerId: string;
  /** Room above the action panel, px; the cards go on under its edge. */
  height: number;
  /** Desktop: the columns go on in a second row instead of scrolling sideways. */
  wrap?: boolean;
  onOpen: () => void;
}) {
  const tiles = getBoardTiles(gameState.editionId);
  const owns = (t: BoardTile) => gameState.ownership[t.id]?.ownerId === localPlayerId;
  const groups = new Map<string, BoardTile[]>();
  for (const t of tiles) {
    if (t.price > 0) groups.set(t.group ?? t.kind, [...(groups.get(t.group ?? t.kind) ?? []), t]);
  }
  const mine = Array.from(groups.values()).filter((g) => g.some(owns));

  if (mine.length === 0) {
    return (
      <div className="deed-rack relative w-full" style={{ height }} data-testid="deed-rack">
        <p className="deed-slot absolute inset-x-6 bottom-0 h-[42px] flex items-center justify-center text-[12.5px] theme-muted">Здесь лягут карты ваших улиц</p>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Ваши карты: открыть мои улицы"
      className={`deed-rack relative w-full no-scrollbar text-left ${wrap ? '' : 'overflow-x-auto'}`}
      style={wrap ? undefined : { height }}
      data-testid="deed-rack"
    >
      <span className={`flex justify-center items-end gap-[5px] px-1.5 ${wrap ? 'flex-wrap gap-y-3' : 'absolute bottom-0 left-0 min-w-full w-max'}`}>
        {mine.map((group) => {
          const held = group.filter(owns);
          const full = hasFullMonopoly(gameState, localPlayerId, held[0]);
          // a tall column shows as many heads as the room allows, the rest lie under them
          const room = held.length > 1 ? Math.min(HEAD, (height - FRONT) / (held.length - 1)) : 0;
          // no room for a readable head: just the edges of the cards beneath
          const step = room < 12 ? Math.min(3, Math.max(0, room)) : room;
          const ink = bandInk(tileAccent(held[0], true));
          return (
            <span key={held[0].id} className="relative block flex-1 min-w-[56px] max-w-[84px]" style={{ height: step * (held.length - 1) + FRONT }}>
              {held.map((t, i) => {
                const own = gameState.ownership[t.id]!;
                const front = i === held.length - 1;
                return (
                  <span key={t.id} className="deed-mini absolute inset-x-0" style={{ top: i * step, height: wrap ? FRONT : FRONT + 14 }} data-mortgaged={own.mortgaged || undefined}>
                    <span className="deed-mini-head" style={{ backgroundColor: ink.bg, color: ink.ink, height: HEAD - 1 }}>
                      <span className="truncate">{(front || step >= 12) && t.shortName}</span>
                      {(front || step >= 12) && own.houses > 0 && own.houses < 5 && <span className="deed-mini-houses">{own.houses}</span>}
                      {(front || step >= 12) && own.houses === 5 && <HotelMark size={7} />}
                    </span>
                    {front && (
                      <span className="flex items-center justify-center gap-0.5 h-[17px] text-[10.5px] font-bold leading-none whitespace-nowrap">
                        {full ? (
                          <>
                            <HouseMark size={8} /> собран
                          </>
                        ) : (
                          `${held.length} из ${group.length}`
                        )}
                      </span>
                    )}
                  </span>
                );
              })}
            </span>
          );
        })}
      </span>
    </button>
  );
}
