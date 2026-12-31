import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Building2,
  Compass,
  Focus,
  Grid2X2,
  Lock,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Rows3,
  Sparkles,
  Train,
  Zap,
} from 'lucide-react';
import {
  clamp2DPan,
  compute2DBoardBounds,
  computeFocusTilePan,
  mapRotatedPointerDelta,
} from '../game/boardCamera';
import { BOARD_SIZE, getBoardTiles, getEdition, getShopItemById } from '../game/catalog';
import { calculateRent } from '../game/monopolyEngine';
import { seatInk } from '../game/themes';
import type { MonopolyGameState } from '../game/types';
import { Board2D, BoardCentre, boardSkin2D, tileAccent, type Peek } from './Board2D';
import { CityPhotoTile } from './CityPhotoTile';
import { TokenSprite } from './IconsAndSprites';
import { MonopolyBoard3D } from './MonopolyBoard3D';

export type BoardViewMode = '3d' | 'map' | 'track';

export function MonopolyBoard({
  gameState,
  boardSkinId,
  backgroundSkinId,
  uiThemeId,
  rollingAnim,
  landscapeMode = false,
  landscapeRotated = false,
  viewMode,
  onChangeViewMode,
  onSelectTile,
  selectedTileId,
  canRollDice = false,
  onRoll,
  onOpenChronicle,
  localPlayerId,
  onBusyChange,
  tallTurnPanel = false,
  turnPanelPx,
}: {
  gameState: MonopolyGameState;
  boardSkinId: string;
  backgroundSkinId?: string;
  uiThemeId?: string;
  rollingAnim?: boolean;
  landscapeMode?: boolean;
  landscapeRotated?: boolean;
  viewMode: BoardViewMode;
  onChangeViewMode: (m: BoardViewMode) => void;
  onSelectTile: (tileId: number) => void;
  selectedTileId: number | null;
  canRollDice?: boolean;
  onRoll?: () => void;
  onOpenChronicle?: () => void;
  localPlayerId: string;
  /** True while a card is open on the flat board: the turn must not end by itself. */
  onBusyChange?: (busy: boolean) => void;
  /** The turn panel under the board is taller (auction, debt): leave it room on phones. */
  tallTurnPanel?: boolean;
  /** Measured height of the phone turn panel: the board leaves exactly that room. */
  turnPanelPx?: number;
}) {
  const edition = getEdition(gameState.editionId);
  const tiles = getBoardTiles(gameState.editionId);
  const cur = gameState.currencySymbol || edition.currencySymbol;
  const activePlayer = gameState.players[gameState.currentPlayerIndex];
  const skin = boardSkin2D(boardSkinId);

  // The street tapped on the flat board: its card opens in the middle
  const [peek, setPeek] = useState<Peek>(null);
  useEffect(() => setPeek(null), [gameState.id, viewMode]);
  // a decision that waits for this player closes it
  const auction = gameState.phase === 'awaiting_auction' ? gameState.auction : null;
  const needsMe =
    (gameState.phase === 'awaiting_buy' && activePlayer?.id === localPlayerId) ||
    (gameState.phase === 'awaiting_debt' && gameState.debtorId === localPlayerId) ||
    (auction != null && auction.activeBidderIds[auction.turnBidderIndex] === localPlayerId);
  useEffect(() => {
    if (needsMe) setPeek(null);
  }, [needsMe, gameState.phase, gameState.pendingTileId]);
  const peeking = viewMode === 'map' && peek !== null;
  useEffect(() => {
    onBusyChange?.(peeking);
    return () => onBusyChange?.(false);
  }, [peeking, onBusyChange]);

  // Interactive zoom & full X/Y swipe-pan camera state for 2D Map mode
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [autoFollow, setAutoFollow] = useState(true);
  const [viewportSize, setViewportSize] = useState({ width: 640, height: 640 });
  const mapViewportRef = useRef<HTMLDivElement | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ initialDist: number; initialZoom: number } | null>(null);
  const suppressClickUntilRef = useRef<number>(0);

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({
    active: false,
    moved: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });
  const trackScrollRef = useRef<HTMLDivElement | null>(null);

  const bounds = compute2DBoardBounds(viewportSize, zoom);
  const side = Math.round(bounds.boardSize * zoom);

  // Track exact 2D board viewport dimensions on mobile, desktop, and landscape toggle
  useEffect(() => {
    if (viewMode !== 'map') return;
    const el = mapViewportRef.current;
    if (!el) return;

    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        setViewportSize((prev) =>
          Math.abs(prev.width - w) > 2 || Math.abs(prev.height - h) > 2
            ? { width: w, height: h }
            : prev
        );
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewMode, landscapeMode, landscapeRotated]);

  // The whole board is shown, unless its names would be too small to read (a phone on
  // its side): then it opens closer and follows the player. Re-fits when the view changes
  // size, until the player zooms by hand.
  const handZoomedRef = useRef(false);
  useEffect(() => {
    if (viewMode !== 'map' || handZoomedRef.current) return;
    if (viewportSize.width === 640 && viewportSize.height === 640) return; // not measured yet
    setZoom(compute2DBoardBounds(viewportSize, 1).readableZoom);
  }, [viewMode, viewportSize]);

  // Keep pan clamped whenever viewport or zoom changes
  useEffect(() => {
    setPan((prev) => clamp2DPan(prev, bounds));
  }, [bounds.maxPanX, bounds.maxPanY]);

  useEffect(() => {
    if (!autoFollow || !activePlayer || viewMode !== 'map') return;
    if (!bounds.canSwipe) {
      setPan({ x: 0, y: 0 });
      return;
    }
    const tile = tiles[activePlayer.position];
    if (!tile) return;
    setPan(computeFocusTilePan(tile.gridCol, tile.gridRow, bounds));
  }, [
    activePlayer?.position,
    autoFollow,
    viewMode,
    tiles,
    bounds.canSwipe,
    bounds.maxPanX,
    bounds.maxPanY,
  ]);

  useEffect(() => {
    if (viewMode === 'track' && trackScrollRef.current) {
      trackScrollRef.current.scrollTo({ left: 0, behavior: 'smooth' });
    }
  }, [activePlayer?.position, viewMode]);

  const zoomTo = (next: number) => {
    handZoomedRef.current = true;
    setZoom(Math.max(1, Math.min(bounds.maxZoom, Number(next.toFixed(2)))));
  };
  const handleResetView = () => {
    handZoomedRef.current = false;
    setZoom(bounds.readableZoom);
    setPan({ x: 0, y: 0 });
    setAutoFollow(true);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Start 2-finger pinch zoom if two touch pointers are down
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchRef.current = { initialDist: Math.max(10, dist), initialZoom: zoom };
      dragRef.current.active = false;
      setIsDragging(false);
      return;
    }

    if (!bounds.canSwipe) return;

    dragRef.current = {
      active: true,
      moved: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Pinch-to-zoom with 2 fingers
    if (activePointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const ratio = dist / pinchRef.current.initialDist;
      zoomTo(pinchRef.current.initialZoom * ratio);
      setAutoFollow(false);
      suppressClickUntilRef.current = Date.now() + 240;
      return;
    }

    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;

    const rawDx = e.clientX - dragRef.current.startX;
    const rawDy = e.clientY - dragRef.current.startY;
    const delta = mapRotatedPointerDelta(rawDx, rawDy, landscapeRotated);

    if (!dragRef.current.moved) {
      if (Math.hypot(delta.x, delta.y) < 6) return;
      dragRef.current.moved = true;
      setIsDragging(true);
      setAutoFollow(false);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture edge cases
      }
    }

    setPan(
      clamp2DPan(
        {
          x: dragRef.current.originX + delta.x,
          y: dragRef.current.originY + delta.y,
        },
        bounds
      )
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (dragRef.current.pointerId === e.pointerId) {
      if (dragRef.current.moved) {
        suppressClickUntilRef.current = Date.now() + 220;
      }
      dragRef.current.active = false;
      dragRef.current.moved = false;
      dragRef.current.pointerId = null;
      setIsDragging(false);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && Math.abs(e.deltaY) < 4) return;
    zoomTo(zoom + (e.deltaY < 0 ? 0.15 : -0.15));
  };

  const handleTileTap = (tileId: number) => {
    if (Date.now() < suppressClickUntilRef.current) return;
    setPeek((prev) => (prev?.kind === 'tile' && prev.id === tileId ? null : { kind: 'tile', id: tileId }));
  };

  const playersByTile = new Map<number, typeof gameState.players>();
  for (const p of gameState.players) {
    if (p.bankrupt) continue;
    playersByTile.set(p.position, [...(playersByTile.get(p.position) ?? []), p]);
  }

  const trackStartPos = activePlayer?.position ?? 0;
  const trackTiles = Array.from({ length: 14 }, (_, offset) => {
    const id = (trackStartPos + offset) % BOARD_SIZE;
    return { offset, tile: tiles[id] };
  });

  return (
    <div className={`flex flex-col w-full h-full ${landscapeMode ? 'gap-1.5' : 'gap-2.5'}`}>
      {/* Compact Camera & View Toolbar */}
      {/* one row on phones: view tabs and zoom controls share it, so the turn panel keeps its room */}
      <div className="flex items-center justify-between gap-1 sm:gap-1.5 px-0.5 flex-nowrap shrink-0 min-w-0">
        <div
          className="inline-flex items-center p-0.5 sm:p-1 theme-surface"
          role="tablist"
          aria-label="Режим отображения доски"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === '3d'}
            onClick={() => onChangeViewMode('3d')}
            className={`inline-flex items-center gap-1 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 ${
              landscapeMode
                ? 'px-2 py-1 min-h-[30px] text-[11px]'
                : 'px-2 lg:px-3 py-1 lg:py-1.5 min-h-[40px] lg:min-h-[36px] text-xs'
            } ${
              viewMode === '3d'
                ? 'tab-theme-active'
                : 'theme-muted hover:text-white'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            {landscapeMode ? '3D' : <>3D<span className="hidden lg:inline"> Доска</span></>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'map'}
            onClick={() => onChangeViewMode('map')}
            className={`inline-flex items-center gap-1 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 ${
              landscapeMode
                ? 'px-2 py-1 min-h-[30px] text-[11px]'
                : 'px-2 lg:px-3 py-1 lg:py-1.5 min-h-[40px] lg:min-h-[36px] text-xs'
            } ${
              viewMode === 'map'
                ? 'tab-theme-active'
                : 'theme-muted hover:text-white'
            }`}
          >
            <Grid2X2 className="w-3.5 h-3.5" />
            {landscapeMode ? '2D' : <>2D<span className="hidden lg:inline"> Карта</span></>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'track'}
            onClick={() => onChangeViewMode('track')}
            className={`inline-flex items-center gap-1 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 ${
              landscapeMode
                ? 'px-2 py-1 min-h-[30px] text-[11px]'
                : 'px-2 lg:px-3 py-1 lg:py-1.5 min-h-[40px] lg:min-h-[36px] text-xs'
            } ${
              viewMode === 'track'
                ? 'tab-theme-active'
                : 'theme-muted hover:text-white'
            }`}
          >
            <Rows3 className="w-3.5 h-3.5" />
            {landscapeMode ? 'Лента' : <>Лента<span className="hidden lg:inline"> пути</span></>}
          </button>
        </div>
        {Boolean(gameState.maxRounds) && (
          <div
            className="ml-auto px-2 sm:px-2.5 py-1.5 rounded-md theme-surface text-[11px] font-mono-num font-bold text-white/90 whitespace-nowrap"
            title="После последнего раунда побеждает самый богатый"
            data-testid="round-counter"
          >
            {viewMode === 'map' ? <span className="hidden min-[430px]:inline">Раунд </span> : 'Раунд '}
            {Math.min(gameState.turnNumber, gameState.maxRounds ?? 0)}/{gameState.maxRounds}
          </div>
        )}

        {viewMode === 'map' ? (
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !autoFollow;
                setAutoFollow(next);
                if (next && !bounds.canSwipe) zoomTo(1.6);
              }}
              aria-label="Авто-фокус на активного игрока"
              className={`inline-flex items-center gap-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                landscapeMode ? 'px-2 h-7' : 'px-2 sm:px-2.5 py-1.5 min-h-[34px]'
              } ${
                autoFollow && bounds.canSwipe
                  ? 'dock-action-available'
                  : 'btn-theme-surface theme-muted'
              }`}
            >
              <Focus className="w-3.5 h-3.5" />
              {!landscapeMode && <span className="hidden sm:inline">Фокус</span>}
            </button>
            <button
              type="button"
              onClick={() => zoomTo(zoom - 0.25)}
              disabled={zoom <= 1.01}
              aria-label="Уменьшить масштаб доски"
              className={`inline-flex items-center justify-center rounded-lg btn-theme-surface disabled:opacity-40 ${
                landscapeMode ? 'w-7 h-7' : 'w-8 h-8 sm:w-9 sm:h-9'
              }`}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className={`${landscapeMode ? 'hidden min-[840px]:inline' : 'hidden min-[400px]:inline'} font-mono-num text-[11px] sm:text-xs text-slate-300 w-9 text-center`}>
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => zoomTo(zoom + 0.25)}
              disabled={zoom >= bounds.maxZoom - 0.01}
              aria-label="Увеличить масштаб доски"
              className={`inline-flex items-center justify-center rounded-lg btn-theme-surface disabled:opacity-40 ${
                landscapeMode ? 'w-7 h-7' : 'w-8 h-8 sm:w-9 sm:h-9'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            {handZoomedRef.current && (
              <button
                type="button"
                onClick={handleResetView}
                aria-label="Сбросить масштаб и позицию"
                className={`inline-flex items-center justify-center rounded-lg btn-theme-surface ${
                  landscapeMode ? 'w-7 h-7' : 'w-8 h-8 sm:w-9 sm:h-9'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : viewMode === '3d' ? (
          <div className="hidden sm:block text-xs text-slate-400 truncate">
            <span className="text-slate-200 font-semibold">{edition.shortName}</span>
            {' · '}
            <span>{getShopItemById(boardSkinId)?.name}</span>
          </div>
        ) : (
          <div className="text-xs text-slate-400 whitespace-nowrap shrink-0">
            Свайп ← →
          </div>
        )}
      </div>

      {/* MODE 0: FULL INTERACTIVE 3D THREE.JS BOARD */}
      {viewMode === '3d' && (
        <div
          className={
            landscapeMode
              ? 'w-full flex-1 min-h-0'
              : `w-full ${
                  turnPanelPx
                    ? 'h-[calc(100dvh-var(--board-reserve))] sm:h-[calc(100dvh-var(--board-reserve)-30px)] min-h-[220px]'
                    : tallTurnPanel
                      ? 'h-[calc(100dvh-400px)] min-h-[240px]'
                      : 'h-[calc(100dvh-330px)] min-h-[300px]'
                } max-h-[130vw] lg:h-[calc(100dvh-198px)] lg:min-h-[480px] lg:max-h-none`
          }
          // header, view tabs and bottom menu take about 232 px; the turn panel the rest
          style={turnPanelPx ? ({ ['--board-reserve' as string]: `${232 + turnPanelPx}px` } as React.CSSProperties) : undefined}
          data-testid="monopoly-board-3d"
        >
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
            onOpenChronicle={onOpenChronicle}
          />
        </div>
      )}

      {/* MODE 1: the flat board, with swipe and pinch zoom */}
      {viewMode === 'map' && (
        <div
          ref={mapViewportRef}
          className={`relative w-full overflow-hidden select-none ${
            bounds.canSwipe ? `touch-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}` : 'touch-pan-y'
          } ${
            landscapeMode
              ? 'flex-1 min-h-0'
              : turnPanelPx
                ? // tablets: the board leaves exactly the turn panel's room
                  'h-[calc(100dvh-var(--board-reserve))] sm:h-[calc(100dvh-var(--board-reserve)-30px)] min-h-[220px]'
                : 'h-[calc(100dvh-330px)] min-h-[300px] lg:h-[calc(100dvh-198px)] lg:min-h-[480px]'
          }`}
          style={turnPanelPx ? ({ ['--board-reserve' as string]: `${232 + turnPanelPx}px` } as React.CSSProperties) : undefined}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          data-testid="monopoly-board-map"
          data-pan-x={pan.x}
          data-pan-y={pan.y}
          data-zoom={zoom}
          data-can-swipe={String(bounds.canSwipe)}
        >
          <div
            className={`absolute left-1/2 top-1/2 ${isDragging ? '' : 'transition-transform duration-200 ease-out'}`}
            style={{ transform: `translate3d(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px), 0)` }}
          >
            <Board2D gameState={gameState} skin={skin} side={side} peek={peek} onTapTile={handleTileTap}>
              <BoardCentre
                gameState={gameState}
                localPlayerId={localPlayerId}
                side={side}
                innerBg={skin.innerBg}
                diceSkinId={activePlayer?.equipped.dice ?? 'dice_ivory'}
                rollingAnim={Boolean(rollingAnim)}
                peek={peek}
                onClosePeek={() => setPeek(null)}
                onOpenTileDetails={onSelectTile}
                onRoll={() => {
                  if (canRollDice && !rollingAnim) onRoll?.();
                }}
              />
            </Board2D>
          </div>
        </div>
      )}

      {/* MODE 2: PORTRAIT-OPTIMIZED SWIPEABLE STREET TRACK ("ЛЕНТА ПУТИ") WITH CITY PHOTOS */}
      {viewMode === 'track' && (
        <div className="flex flex-col gap-3 w-full" data-testid="monopoly-board-track">
          {/* Interactive 11x11 Radar Minimap + Current Position Summary */}
          <div className="flex items-center gap-3 p-3 theme-surface">
            <div
              className="grid gap-[1px] w-24 h-24 shrink-0 p-1 rounded-lg bg-[var(--t-surface-deep)] border border-slate-700/80"
              style={{
                gridTemplateColumns: 'repeat(11, minmax(0, 1fr))',
                gridTemplateRows: 'repeat(11, minmax(0, 1fr))',
              }}
            >
              {tiles.map((t) => {
                const occ = playersByTile.get(t.id) || [];
                const own = gameState.ownership[t.id];
                const owner = own
                  ? gameState.players.find((p) => p.id === own.ownerId)
                  : null;
                const isCurr = activePlayer?.position === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTile(t.id)}
                    aria-label={`Миникарта: ${t.name}`}
                    style={{
                      gridRow: t.gridRow + 1,
                      gridColumn: t.gridCol + 1,
                      backgroundColor: isCurr
                        ? activePlayer.color
                        : occ.length > 0
                        ? occ[0].color
                        : owner
                        ? `${owner.color}77`
                        : 'color-mix(in srgb, var(--t-muted) 42%, transparent)',
                    }}
                    className="rounded-[1px]"
                  />
                );
              })}
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-xs text-slate-400">
                {edition.shortName} · Ход {gameState.turnNumber}
              </div>
              <div className="font-display text-base font-bold text-white truncate mt-0.5">
                {tiles[trackStartPos].name}
              </div>
              <div className="text-xs text-cyan-300 mt-1">
                {activePlayer?.name} · Баланс{' '}
                <span className="font-mono-num font-bold">
                  {activePlayer?.money.toLocaleString('ru-RU')} {cur}
                </span>
              </div>
            </div>
          </div>

          {/* Horizontal Swipeable Cards with City Landmark Photos */}
          <div
            ref={trackScrollRef}
            className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 px-0.5"
          >
            {trackTiles.map(({ offset, tile }) => {
              const own = gameState.ownership[tile.id];
              const owner = own
                ? gameState.players.find((p) => p.id === own.ownerId)
                : null;
              const occupants = playersByTile.get(tile.id) || [];
              const accent = tileAccent(tile);
              const isReachableByDice = offset >= 2 && offset <= 12;

              return (
                <button
                  key={`${tile.id}_${offset}`}
                  type="button"
                  onClick={() => onSelectTile(tile.id)}
                  className={`snap-start shrink-0 w-48 sm:w-52 rounded-2xl bg-[var(--t-surface)] border text-left overflow-hidden flex flex-col justify-between min-h-[248px] transition-transform duration-150 active:scale-[0.98] ${
                    offset === 0
                      ? 'border-[var(--t-accent)] shadow-lg'
                      : 'border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {/* City Photo Header */}
                  <div className="w-full">
                    <div
                      className="h-1.5 w-full"
                      style={{ backgroundColor: accent }}
                    />
                    {tile.photo ? (
                      <CityPhotoTile photo={tile.photo} className="w-full h-24">
                        <div className="absolute inset-0 bg-gradient-to-t from-[var(--t-surface)] via-transparent to-black/35" />
                        <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-[11px]">
                          <span
                            className={`px-1.5 py-0.5 rounded bg-[var(--t-surface-deep)]/85 font-mono-num ${
                              offset === 0
                                ? 'text-cyan-300 font-bold'
                                : isReachableByDice
                                ? 'text-slate-100'
                                : 'text-slate-400'
                            }`}
                          >
                            {offset === 0
                              ? 'Вы здесь'
                              : offset === 1
                              ? '+1 шаг'
                              : `+${offset} шагов`}
                          </span>
                          {tile.country && (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--t-surface-deep)]/80 text-[10px] font-semibold text-slate-200">
                              {tile.country}
                            </span>
                          )}
                        </div>
                      </CityPhotoTile>
                    ) : (
                      <div className="w-full h-24 bg-[var(--t-surface-deep)] flex flex-col justify-between p-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span
                            className={`font-mono-num ${
                              offset === 0
                                ? 'text-cyan-300 font-semibold'
                                : 'text-slate-400'
                            }`}
                          >
                            {offset === 0
                              ? 'Вы здесь'
                              : offset === 1
                              ? '+1 шаг'
                              : `+${offset} шагов`}
                          </span>
                          {tile.kind === 'chance' && <Sparkles className="w-4 h-4 text-pink-400" />}
                          {tile.kind === 'corner_jail' && <Lock className="w-4 h-4 text-amber-400" />}
                          {tile.kind === 'corner_go' && <Compass className="w-4 h-4 text-cyan-400" />}
                        </div>
                        <div className="text-xs text-slate-400">Особая клетка</div>
                      </div>
                    )}

                    <div className="px-3.5 pt-2.5">
                      <div className="flex items-center justify-between gap-1">
                        <div className="font-display text-sm font-bold text-white leading-snug truncate">
                          {tile.name}
                        </div>
                        {tile.kind === 'station' && <Train className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                        {tile.kind === 'utility' && <Zap className="w-3.5 h-3.5 text-lime-400 shrink-0" />}
                        {tile.kind === 'property' && <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                      </div>

                      <div className="mt-1.5 text-xs text-slate-300 space-y-0.5">
                        {tile.price > 0 && (
                          <div>
                            Цена:{' '}
                            <span className="font-mono-num text-white font-semibold">
                              {tile.price} {cur}
                            </span>
                          </div>
                        )}
                        {own && (
                          <div>
                            Рента:{' '}
                            <span className="font-mono-num text-amber-300 font-semibold">
                              {calculateRent(gameState, tile.id, 7)} {cur}
                            </span>
                          </div>
                        )}
                        {tile.kind === 'tax' && (
                          <div className="text-rose-400 font-mono-num">
                            Налог: -{tile.taxAmount} {cur}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Owner + Occupant Tokens */}
                  <div className="px-3.5 py-2.5 mt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                    <div className="text-xs truncate">
                      {owner ? (
                        <span style={{ color: seatInk(owner.color) }} className="font-semibold">
                          {owner.name}
                          {own.houses > 0
                            ? own.houses === 5
                              ? ' · Отель'
                              : ` · ${own.houses}д`
                            : ''}
                        </span>
                      ) : tile.price > 0 ? (
                        <span className="text-slate-400">Свободно</span>
                      ) : (
                        <span className="text-slate-500">Событие</span>
                      )}
                    </div>
                    {occupants.length > 0 && (
                      <div className="flex items-center -space-x-1.5 shrink-0">
                        {occupants.map((occ) => (
                          <TokenSprite
                            key={occ.id}
                            tokenId={occ.equipped.token}
                            color={occ.color}
                            size={26}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--t-surface)]/80 border border-slate-800/70 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-cyan-400" />
              Нажмите на любой город, чтобы посмотреть фото, строить дома или заложить актив
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
