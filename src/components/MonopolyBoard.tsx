import React, { useEffect, useRef } from 'react';
import { BOARD_SIZE, getBoardTiles } from '../game/catalog';
import type { MonopolyGameState } from '../game/types';
import { StreetCard } from './Board2D';
import { MonopolyBoard3D } from './MonopolyBoard3D';

export type BoardViewMode = '3d' | 'map' | 'track';

/** The 3D and the track views of the board (the flat one is drawn by PhoneBoard2D itself). */
export function MonopolyBoard({
  gameState,
  boardSkinId,
  backgroundSkinId,
  uiThemeId,
  rollingAnim,
  landscapeRotated = false,
  viewMode,
  onSelectTile,
  onOpenTileDetails,
  selectedTileId,
  canRollDice = false,
  onRoll,
  localPlayerId,
}: {
  gameState: MonopolyGameState;
  boardSkinId: string;
  backgroundSkinId?: string;
  uiThemeId?: string;
  rollingAnim?: boolean;
  landscapeRotated?: boolean;
  viewMode: BoardViewMode;
  onSelectTile: (tileId: number) => void;
  onOpenTileDetails: (tileId: number) => void;
  selectedTileId: number | null;
  canRollDice?: boolean;
  onRoll?: () => void;
  localPlayerId: string;
}) {
  if (viewMode === 'track') {
    return <Track gameState={gameState} localPlayerId={localPlayerId} onOpenTileDetails={onOpenTileDetails} />;
  }
  return (
    <div className="w-full h-full" data-testid="monopoly-board-3d">
      <MonopolyBoard3D
        gameState={gameState}
        boardSkinId={boardSkinId}
        backgroundSkinId={backgroundSkinId}
        uiThemeId={uiThemeId}
        rollingAnim={rollingAnim}
        landscapeRotated={landscapeRotated}
        selectedTileId={selectedTileId}
        onSelectTile={onSelectTile}
        canRollDice={canRollDice}
        onRoll={onRoll}
      />
    </div>
  );
}

const steps = (n: number) => (n === 0 ? 'Вы здесь' : `Через ${n} ${n === 1 ? 'клетку' : n < 5 ? 'клетки' : 'клеток'}`);

/** «Лента»: a small plan of the board and the cards of the streets ahead, in the order of the walk. */
function Track({
  gameState,
  localPlayerId,
  onOpenTileDetails,
}: {
  gameState: MonopolyGameState;
  localPlayerId: string;
  onOpenTileDetails: (tileId: number) => void;
}) {
  const tiles = getBoardTiles(gameState.editionId);
  const walker = gameState.players[gameState.currentPlayerIndex];
  const from = walker?.position ?? 0;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
  }, [from]);
  const alive = gameState.players.filter((p) => !p.bankrupt);

  return (
    <div className="w-full h-full flex flex-col justify-center gap-3" data-testid="monopoly-board-track">
      <div className="shrink-0 flex items-center gap-4 px-2">
        <div className="track-plan grid gap-px w-[108px] h-[108px] shrink-0 p-1" style={{ gridTemplate: 'repeat(11, minmax(0, 1fr)) / repeat(11, minmax(0, 1fr))' }}>
          {tiles.map((t) => {
            const who = t.id === from ? walker : alive.find((p) => p.position === t.id);
            const own = gameState.ownership[t.id];
            const owner = own && gameState.players.find((p) => p.id === own.ownerId);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onOpenTileDetails(t.id)}
                aria-label={`Миникарта: ${t.name}`}
                className="rounded-[1px]"
                style={{
                  gridRow: t.gridRow + 1,
                  gridColumn: t.gridCol + 1,
                  backgroundColor: who ? who.color : owner ? `${owner.color}77` : 'color-mix(in srgb, var(--t-muted) 42%, transparent)',
                  boxShadow: who ? '0 0 0 1.5px var(--t-text)' : undefined,
                }}
              />
            );
          })}
        </div>
        <div className="min-w-0">
          <div className="text-[13px] theme-muted">{walker?.id === localPlayerId ? 'Вы стоите на клетке' : `${walker?.name} стоит на клетке`}</div>
          <div className="font-display text-[20px] font-bold leading-tight">{tiles[from].name}</div>
          <div className="text-[13px] theme-muted mt-1">Дальше по ходу: листайте карты вбок</div>
        </div>
      </div>
      <div ref={scrollRef} className="flex-1 min-h-0 max-h-[330px] flex gap-3 overflow-x-auto no-scrollbar snap-x px-2 pb-3">
        {Array.from({ length: 13 }, (_, offset) => {
          const tile = tiles[(from + offset) % BOARD_SIZE];
          return (
            <div key={`${tile.id}_${offset}`} className="snap-start scroll-ml-2 shrink-0 w-[256px] h-full">
              <StreetCard
                tile={tile}
                gameState={gameState}
                localPlayerId={localPlayerId}
                tight
                headline={offset === 0 && walker?.id !== localPlayerId ? walker?.name : steps(offset)}
                onMore={() => onOpenTileDetails(tile.id)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
