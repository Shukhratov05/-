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
  ScrollText,
  Sparkles,
  Train,
  Zap,
} from 'lucide-react';
import {
  clamp2DPan,
  compute2DBoardBounds,
  fitFont,
  fitTileName,
  computeFocusTilePan,
  mapRotatedPointerDelta,
} from '../game/boardCamera';
import {
  BOARD_SIZE,
  DISTRICT_COLORS,
  getBoardTiles,
  getEdition,
  getShopItemById,
} from '../game/catalog';
import { calculateRent, hasFullMonopoly } from '../game/monopolyEngine';
import { getUiTheme } from '../game/themes';
import type { BoardTile, GamePlayer, MonopolyGameState } from '../game/types';
import { CityPhotoTile } from './CityPhotoTile';
import { NeonDiceFace, TokenSprite } from './IconsAndSprites';
import { MonopolyBoard3D } from './MonopolyBoard3D';

function OwnerCrestBadge({
  owner,
  side,
}: {
  owner: GamePlayer;
  side: BoardTile['side'];
}) {
  const [imgErr, setImgErr] = useState(false);
  const sidePosClass =
    side === 'bottom'
      ? '-top-[14px] left-1/2 -translate-x-1/2'
      : side === 'top'
      ? '-bottom-[14px] left-1/2 -translate-x-1/2'
      : side === 'left'
      ? 'top-1/2 -right-[14px] -translate-y-1/2'
      : 'top-1/2 -left-[14px] -translate-y-1/2';

  return (
    <div
      data-testid="tile-owner-badge"
      data-board-side={side}
      title={`Владелец: ${owner.name}`}
      className={`pointer-events-none absolute ${sidePosClass} z-20 w-[19px] h-[19px] sm:w-[22px] sm:h-[22px] rounded-full bg-[#060A14] flex items-center justify-center overflow-hidden shadow-[0_2px_7px_rgba(0,0,0,0.95)]`}
      style={{ border: `2px solid ${owner.color}` }}
    >
      {owner.avatarUrl && !imgErr ? (
        <img
          src={owner.avatarUrl}
          alt={owner.name}
          referrerPolicy="no-referrer"
          onError={() => setImgErr(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <TokenSprite tokenId={owner.equipped.token} color={owner.color} size={13} />
      )}
    </div>
  );
}

export type BoardViewMode = '3d' | 'map' | 'track';

function getTileAccent(tile: BoardTile): string {
  if (tile.group) return DISTRICT_COLORS[tile.group].hex;
  switch (tile.kind) {
    case 'station':
      return '#38BDF8';
    case 'utility':
      return '#A3E635';
    case 'chance':
      return '#FF2A85';
    case 'treasury':
      return '#FACC15';
    case 'tax':
      return '#FB7185';
    case 'corner_go':
      return '#00F0FF';
    case 'corner_parking':
      return '#A3E635';
    case 'corner_goto_jail':
      return '#FB7185';
    case 'corner_jail':
      return '#F59E0B';
    default:
      return '#64748B';
  }
}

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
  tallTurnPanel = false,
  turnPanelPx,
  turnPanel,
  phoneTip,
  phonePortrait = false,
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
  /** The turn panel under the board is taller (auction, debt): leave it room on phones. */
  tallTurnPanel?: boolean;
  /** Measured height of the phone turn panel: the board leaves exactly that room. */
  turnPanelPx?: number;
  /** The phone turn panel. The board places it: in its own centre on the phone 2D map, else below. */
  turnPanel?: React.ReactNode;
  /** Beginner's tip for the phone 2D map: shown under the board in place of the event feed. */
  phoneTip?: React.ReactNode;
  /** A phone held upright: the 2D map fills the screen between the header and the bottom menu. */
  phonePortrait?: boolean;
}) {
  const skinItem = getShopItemById(boardSkinId);
  const uiTheme = getUiTheme(uiThemeId);
  const edition = getEdition(gameState.editionId);
  const tiles = getBoardTiles(gameState.editionId);
  const cur = gameState.currencySymbol || edition.currencySymbol;
  const activePlayer = gameState.players[gameState.currentPlayerIndex];
  const activeDiceSkin = activePlayer?.equipped.dice || 'dice_plasma';

  const theme = {
    border: `${skinItem?.accentHex || '#00F0FF'}66`,
    tileBg: skinItem?.board3D?.tileBgHex || '#0D1322',
    centerImage: skinItem?.previewImage,
    centerGlow: `${skinItem?.accentHex || '#00F0FF'}28`,
    title: skinItem?.name || 'Неон Мегаполис',
  };

  // Interactive zoom & full X/Y swipe-pan camera state for 2D Map mode
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [autoFollow, setAutoFollow] = useState(true);
  const [imgError, setImgError] = useState(false);
  const [viewportSize, setViewportSize] = useState({ width: 640, height: 640 });
  const [visualPositions, setVisualPositions] = useState<Record<string, number>>(() =>
    Object.fromEntries(gameState.players.map((p) => [p.id, p.position]))
  );

  // Step-by-step tile hopping for 2D Map tokens
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    setVisualPositions((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const p of gameState.players) {
        if (next[p.id] === undefined) {
          next[p.id] = p.position;
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    for (const p of gameState.players) {
      if (p.bankrupt) continue;
      const shown = visualPositions[p.id] ?? p.position;
      if (shown === p.position) continue;
      const forwardSteps = (p.position - shown + BOARD_SIZE) % BOARD_SIZE;
      const isTeleport = (p.inJail && p.position === 10) || forwardSteps > 14;
      const timer = setTimeout(
        () => {
          setVisualPositions((prev) => ({
            ...prev,
            [p.id]: isTeleport ? p.position : (shown + 1) % BOARD_SIZE,
          }));
        },
        isTeleport ? 40 : 120
      );
      timers.push(timer);
    }

    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [gameState.players, visualPositions]);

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

  // Phone 2D map: a square board across the whole screen width, with the turn panel in its
  // empty centre and the latest events under it. Zoomed in, the panel moves below so its buttons stay reachable.
  const fillMode = phonePortrait && !landscapeMode && viewMode === 'map';
  const panelInCentre = fillMode && zoom <= 1.001;
  const [fillBase, setFillBase] = useState<{ width: number; height: number } | null>(null);
  const bounds = compute2DBoardBounds(viewportSize, zoom, 640, fillMode ? (fillBase ?? viewportSize) : null);
  const CORNER_FR = 1.16; // near-square cells on every side
  const cellW = bounds.boardWidth / (9 + CORNER_FR * 2);
  const cellH = bounds.boardHeight / (9 + CORNER_FR * 2);
  // room left under the square board (header, toolbar and bottom menu take 230 px)
  const underBoardH =
    panelInCentre && typeof window !== 'undefined' ? window.innerHeight - 230 - bounds.boardHeight - 12 : 0;
  const showTip = Boolean(phoneTip) && underBoardH >= 76;
  const feedH = underBoardH - (showTip ? 86 : 0);
  const feedLines = Math.min(7, Math.floor((feedH - 34) / 18));
  const centreH = (bounds.boardHeight / (9 + CORNER_FR * 2)) * 9;

  // Track exact 2D board viewport dimensions on mobile, desktop, and landscape toggle
  useEffect(() => {
    if (viewMode !== 'map') return;
    const el = mapViewportRef.current;
    if (!el) return;

    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        if (panelInCentre) {
          setFillBase((prev) =>
            prev && Math.abs(prev.width - w) <= 2 && Math.abs(prev.height - h) <= 2 ? prev : { width: w, height: h }
          );
        }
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
  }, [viewMode, landscapeMode, landscapeRotated, panelInCentre]);

  // Open the 2D map zoomed out to the whole board (on phones too); the
  // player can still pinch or press + to look closer.
  // It re-fits when the map's size changes (the turn panel grows or shrinks),
  // unless the player has zoomed in themselves.
  const fittedZoomRef = useRef<number | null>(null);
  useEffect(() => {
    if (viewMode !== 'map') return;
    if (viewportSize.width === 640 && viewportSize.height === 640) return; // not measured yet
    const fit = fillMode ? 1 : compute2DBoardBounds(viewportSize, 1).minZoom;
    const stillFitted = fittedZoomRef.current === null || Math.abs(zoom - fittedZoomRef.current) < 0.001;
    if (!stillFitted) return;
    fittedZoomRef.current = fit;
    setZoom(fit);
    setPan({ x: 0, y: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, viewportSize, fillMode]);

  // Keep pan clamped whenever viewport or zoom changes
  useEffect(() => {
    setPan((prev) => clamp2DPan(prev, bounds));
  }, [bounds.maxPanX, bounds.maxPanY]);

  useEffect(() => {
    setImgError(false);
  }, [boardSkinId]);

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

  const handleZoomIn = () => {
    setZoom((z) => Math.min(bounds.maxZoom, Number((z + (fillMode ? 0.5 : 0.25)).toFixed(2))));
  };

  const handleZoomOut = () => {
    setZoom((z) => {
      const next = Math.max(bounds.minZoom, Number((z - (fillMode ? 0.5 : 0.25)).toFixed(2)));
      return next;
    });
  };

  const handleResetView = () => {
    setZoom(1);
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
      const nextZoom = Math.max(
        bounds.minZoom,
        Math.min(bounds.maxZoom, Number((pinchRef.current.initialZoom * ratio).toFixed(2)))
      );
      setZoom(nextZoom);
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
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setZoom((prev) =>
      Math.max(bounds.minZoom, Math.min(bounds.maxZoom, Number((prev + delta).toFixed(2))))
    );
  };

  const handleTileTap = (tileId: number) => {
    if (Date.now() < suppressClickUntilRef.current) return;
    onSelectTile(tileId);
  };

  const playersByTile = new Map<number, typeof gameState.players>();
  for (const p of gameState.players) {
    if (p.bankrupt) continue;
    const pos = viewMode === 'map' ? (visualPositions[p.id] ?? p.position) : p.position;
    const list = playersByTile.get(pos) || [];
    list.push(p);
    playersByTile.set(pos, list);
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
                if (next && !bounds.canSwipe) setZoom(1.4);
              }}
              aria-label="Авто-фокус на активного игрока"
              className={`inline-flex items-center gap-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                landscapeMode ? 'px-2 h-7' : 'px-2 sm:px-2.5 py-1.5 min-h-[34px]'
              } ${
                autoFollow && bounds.canSwipe
                  ? 'bg-cyan-400/15 border-cyan-400/45 text-cyan-200'
                  : 'bg-[#0D1322] border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <Focus className="w-3.5 h-3.5" />
              {!landscapeMode && <span className="hidden sm:inline">Фокус</span>}
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom <= bounds.minZoom + 0.01}
              aria-label="Уменьшить масштаб доски"
              className={`inline-flex items-center justify-center rounded-lg bg-[#0D1322] border border-slate-800 text-slate-200 hover:border-slate-600 disabled:opacity-40 ${
                landscapeMode ? 'w-7 h-7' : 'w-8 h-8 sm:w-9 sm:h-9'
              }`}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="hidden min-[400px]:inline font-mono-num text-[11px] sm:text-xs text-slate-300 w-9 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom >= bounds.maxZoom - 0.01}
              aria-label="Увеличить масштаб доски"
              className={`inline-flex items-center justify-center rounded-lg bg-[#0D1322] border border-slate-800 text-slate-200 hover:border-slate-600 disabled:opacity-40 ${
                landscapeMode ? 'w-7 h-7' : 'w-8 h-8 sm:w-9 sm:h-9'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
              <button
                type="button"
                onClick={handleResetView}
                aria-label="Сбросить масштаб и позицию"
                className={`inline-flex items-center justify-center rounded-lg bg-[#0D1322] border border-slate-800 text-slate-300 hover:text-cyan-300 ${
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
            <span>{theme.title}</span>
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
                    ? 'h-[calc(100dvh-var(--board-reserve))] min-h-[220px]'
                    : tallTurnPanel
                      ? 'h-[calc(100dvh-400px)] min-h-[240px]'
                      : 'h-[calc(100dvh-330px)] min-h-[300px]'
                } max-h-[130vw] sm:max-h-none sm:h-[68vh] lg:h-[75vh] max-h-[820px]`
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

      {/* MODE 1: INTERACTIVE 2D PHOTO MAP WITH FREE X/Y SWIPE & PINCH ZOOM */}
      {viewMode === 'map' && (
        <div
          ref={mapViewportRef}
          className={`relative w-full rounded-2xl overflow-hidden bg-[#060912] border select-none touch-none ${
            bounds.canSwipe
              ? isDragging
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : 'cursor-default'
          } ${
            landscapeMode
              ? 'flex-1 min-h-0'
              : panelInCentre
                ? 'aspect-square mx-auto min-w-[300px]'
              : turnPanelPx
                ? // phone: the map leaves exactly the turn panel's room, so «Купить» stays above the menu
                  'h-[min(104vw,calc(100dvh-var(--board-reserve)))] min-h-[220px] sm:h-auto sm:aspect-square max-w-[min(100%,86vh)] mx-auto'
                : 'h-[min(104vw,calc(100dvh-330px))] min-h-[300px] sm:h-auto sm:aspect-square max-w-[min(100%,86vh)] mx-auto'
          }`}
          style={{
            borderColor: theme.border,
            boxShadow: `0 0 36px ${theme.centerGlow}`,
            ...(panelInCentre ? { width: 'min(100%, calc(100dvh - 230px))' } : {}),
            ...(turnPanelPx ? ({ ['--board-reserve' as string]: `${232 + turnPanelPx}px` } as React.CSSProperties) : {}),
          }}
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
          {bounds.canSwipe && (
            <div className="pointer-events-none absolute top-2 left-2 z-30 px-2 py-0.5 rounded-md bg-[#060912]/80 border border-slate-700/70 text-[10px] text-cyan-200/90">
              Свайп по доске · Клик — город
            </div>
          )}

          <div
            className={`absolute left-1/2 top-1/2 grid gap-[2px] p-[3px] ${
              isDragging ? '' : 'transition-transform duration-200 ease-out'
            }`}
            style={{
              width: `${bounds.boardWidth}px`,
              height: `${bounds.boardHeight}px`,
              gridTemplateColumns: `minmax(0, ${CORNER_FR}fr) repeat(9, minmax(0, 1fr)) minmax(0, ${CORNER_FR}fr)`,
              // minmax(0, …): a token must not push its row taller than the opposite one
              gridTemplateRows: `minmax(0, ${CORNER_FR}fr) repeat(9, minmax(0, 1fr)) minmax(0, ${CORNER_FR}fr)`,
              transform: `translate3d(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px), 0) scale(${zoom})`,
              transformOrigin: 'center center',
            }}
          >
              {/* Center Medallion spanning rows 2..10, cols 2..10 */}
              <div
                className={`relative z-0 rounded-xl overflow-hidden flex flex-col items-center justify-center border border-slate-800/80 ${
                  fillMode ? 'p-1.5' : 'p-5 sm:p-6 text-center'
                }`}
                style={{
                  gridColumn: '2 / 11',
                  gridRow: '2 / 11',
                  background: skinItem?.board3D?.innerHex || '#080C17',
                }}
              >
                {theme.centerImage && !imgError ? (
                  <>
                    <img
                      src={theme.centerImage}
                      alt={theme.title}
                      referrerPolicy="no-referrer"
                      onError={() => setImgError(true)}
                      className={`absolute inset-0 w-full h-full object-cover ${bounds.canSwipe ? 'opacity-20' : 'opacity-50'}`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#07090F]/90 via-[#07090F]/55 to-[#07090F]/70" />
                  </>
                ) : (
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `radial-gradient(circle at center, ${
                        skinItem?.accentHex || '#00F0FF'
                      }26 0%, rgba(7,9,15,0.94) 70%)`,
                    }}
                  />
                )}

                {/* Zoomed in on a phone, the centre is panned off-screen and would be
                    cut: hide it (the turn panel has the dice button and the news). */}
                {/* On the phone map the turn panel stands here; the dice show above it when they fit. */}
                <div
                  className={`relative z-10 flex-col items-center gap-2 ${
                    fillMode ? 'w-full flex-1 min-h-0 justify-center text-center' : 'max-w-[90%]'
                  } ${bounds.canSwipe || (panelInCentre && centreH - (turnPanelPx ?? 220) < 160) ? 'hidden' : 'flex'}`}
                >
                  <div className="text-[10px] sm:text-xs font-medium tracking-wider text-cyan-300/90">
                    {edition.name} · Ход {gameState.turnNumber} ·{' '}
                    <span className="font-mono-num text-lime-300">
                      {gameState.parkingPool} {cur}
                    </span>
                  </div>
                  <div className={`font-display text-sm sm:text-lg font-bold text-white tracking-tight leading-tight ${fillMode ? 'hidden' : ''}`}>
                    {uiTheme.logoOverline} {uiTheme.logoTitle}
                  </div>

                  {/* Interactive In-Board 2D Dice Tray (Telegram-style 3D throw + bounce inside 2D board!) */}
                  <button
                    type="button"
                    data-testid="board-2d-dice-btn"
                    disabled={!canRollDice || Boolean(rollingAnim)}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      if (Date.now() < suppressClickUntilRef.current) return;
                      if (canRollDice && !rollingAnim && onRoll) {
                        onRoll();
                      }
                    }}
                    aria-label={
                      canRollDice
                        ? 'Бросить кубики на 2D-доске'
                        : 'Кубики последнего броска'
                    }
                    className={`mt-1.5 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl border flex flex-col items-center gap-1.5 transition-all ${
                      canRollDice
                        ? 'bg-[#0C1730]/95 border-[var(--t-accent)] shadow-[0_0_26px_rgba(0,240,255,0.34)] cursor-pointer hover:scale-[1.03] active:scale-95'
                        : 'bg-[#0A1122]/85 border-white/10 cursor-default'
                    }`}
                  >
                    <div className="flex items-center gap-3 pt-1">
                      <NeonDiceFace
                        value={gameState.lastDice?.[0] ?? 5}
                        diceSkinId={activeDiceSkin}
                        rolling={rollingAnim}
                        rollSeq={gameState.lastDiceRollSeq ?? 0}
                        dieIndex={0}
                        canRoll={canRollDice}
                        telegram3D
                        size={landscapeMode ? 40 : 48}
                      />
                      <NeonDiceFace
                        value={gameState.lastDice?.[1] ?? 6}
                        diceSkinId={activeDiceSkin}
                        rolling={rollingAnim}
                        rollSeq={gameState.lastDiceRollSeq ?? 0}
                        dieIndex={1}
                        canRoll={canRollDice}
                        telegram3D
                        size={landscapeMode ? 40 : 48}
                      />
                    </div>
                    <span
                      className={`text-[10px] sm:text-[11px] font-display font-bold leading-none ${
                        canRollDice ? 'theme-accent-text' : 'text-slate-400'
                      }`}
                    >
                      {rollingAnim
                        ? 'Бросаем...'
                        : canRollDice
                        ? 'Нажмите на кубики'
                        : `${activePlayer?.name ?? ''}: ${
                            (gameState.lastDice?.[0] ?? 5) + (gameState.lastDice?.[1] ?? 6)
                          }`}
                    </span>
                  </button>

                  {!fillMode && (
                  <button
                    type="button"
                    data-testid="board-2d-chronicle-btn"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      if (Date.now() < suppressClickUntilRef.current) return;
                      onOpenChronicle?.();
                    }}
                    aria-label="Открыть хронику партии"
                    className={`w-full max-w-xs px-3 py-2 rounded-xl border text-left transition-colors active:scale-[0.98] ${
                      gameState.lastCard
                        ? 'bg-[#0D1426]/95 border-pink-500/50 hover:border-pink-400'
                        : 'bg-[#0D1426]/90 border-slate-700/80 hover:border-[var(--t-accent)]/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold">
                      <span
                        className={`inline-flex items-center gap-1 truncate ${
                          gameState.lastCard ? 'text-pink-300' : 'theme-accent-text'
                        }`}
                      >
                        <ScrollText className="w-3 h-3 shrink-0" />
                        {gameState.lastCard
                          ? `${gameState.lastCard.deck === 'chance' ? 'Шанс' : 'Казна'} · ${
                              gameState.lastCard.title
                            }`
                          : `Хроника · Ход ${gameState.turnNumber}`}
                      </span>
                      <span className="text-[9.5px] text-slate-400 shrink-0">Открыть ›</span>
                    </div>
                    <div className="text-[11px] text-slate-200 mt-0.5 leading-snug line-clamp-2">
                      {gameState.lastCard
                        ? gameState.lastCard.description
                        : gameState.logs[0]?.text || 'Нажмите для просмотра хроники партии'}
                    </div>
                  </button>
                  )}

                  {!fillMode && (
                    <div className="text-[10px] text-slate-300/80">
                      Клик по городу — карточка собственности
                    </div>
                  )}
                </div>

                {panelInCentre && turnPanel && (
                  <div
                    className="relative z-10 w-full max-h-full overflow-y-auto overscroll-contain shrink-0 [touch-action:pan-y]"
                    onPointerDown={(e) => e.stopPropagation()}
                    data-testid="board-centre-panel"
                  >
                    {turnPanel}
                  </div>
                )}
              </div>

              {/* 40 Official Perimeter Tiles with Full Non-Truncated Names & Amounts */}
              {tiles.map((tile) => {
                const own = gameState.ownership[tile.id];
                const owner = own
                  ? gameState.players.find((p) => p.id === own.ownerId)
                  : null;
                const occupants = playersByTile.get(tile.id) || [];
                const accent = getTileAccent(tile);
                const isSelected = selectedTileId === tile.id;
                const isPending = gameState.pendingTileId === tile.id;
                const isActiveHere = activePlayer?.position === tile.id;
                const isMonopoly =
                  own && hasFullMonopoly(gameState, own.ownerId, tile);
                const currentRent = own ? calculateRent(gameState, tile.id, 7) : 0;

                const nameLen = tile.shortName.length;
                const nameSizeClass =
                  nameLen >= 10
                    ? 'text-[9px] sm:text-[9.5px]'
                    : nameLen >= 7
                    ? 'text-[10px] sm:text-[10.5px]'
                    : 'text-[11px] sm:text-[11.5px]';

                // Phone map: real pixels, so the name is fitted to the cell (long ones break once)
                const sideTile = tile.gridCol === 0 || tile.gridCol === 10;
                const textW = cellW * (sideTile ? CORNER_FR : 1) - (owner ? 12 : 8);
                // Side cells are low: an occupied one shows the token and the name, without the price
                const corner = sideTile && (tile.gridRow === 0 || tile.gridRow === 10);
                const lowAndBusy = fillMode && (occupants.length > 0 || (sideTile && !corner && cellH < 32));
                const sideRow = fillMode && sideTile && tile.gridRow > 0 && tile.gridRow < 10;
                // short phones: one line for the name, a smaller price, and none at all in the lowest cells
                const lowRow = sideRow && cellH < 40;
                const fitted = !fillMode
                  ? null
                  : lowRow
                  ? { lines: [tile.shortName], font: fitFont(tile.shortName, textW, 9, 5.5) }
                  : occupants.length > 0 || corner
                  ? { lines: [tile.shortName], font: fitFont(tile.shortName, textW, 9, 5.5) }
                  : fitTileName(tile.shortName, textW, 9);
                // two lines and the price must fit the cell's height
                if (fitted && fitted.lines.length > 1) fitted.font = Math.min(fitted.font, Math.max(5.5, (cellH * CORNER_FR - 21) / 2.12));
                const unit = fillMode ? '' : ` ${cur}`;

                const amountText =
                  tile.price > 0
                    ? own
                      ? `${currentRent}${unit}`
                      : `${tile.price}${unit}`
                    : tile.kind === 'tax' && tile.taxAmount
                    ? `-${tile.taxAmount}${unit}`
                    : tile.kind === 'corner_go'
                    ? `+${gameState.goSalary}`
                    : null;

                return (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() => handleTileTap(tile.id)}
                    title={`${tile.name}${
                      tile.price > 0
                        ? ` · Цена: ${tile.price} ${cur}${
                            own ? ` · Владелец: ${owner?.name} · Рента: ${currentRent} ${cur}` : ''
                          }`
                        : ''
                    }`}
                    aria-label={`${tile.name}${tile.price ? `, цена ${tile.price} ${cur}` : ''}`}
                    style={{
                      gridRow: tile.gridRow + 1,
                      gridColumn: tile.gridCol + 1,
                      backgroundColor: theme.tileBg,
                      borderColor:
                        isSelected || isPending
                          ? '#00F0FF'
                          : owner
                          ? owner.color
                          : 'rgba(71, 85, 105, 0.72)',
                      // owned: a thick ring in the owner's colour, readable on the zoomed-out map
                      borderWidth: owner && !isSelected && !isPending ? (lowRow ? 2 : 3) : undefined,
                      boxShadow: isActiveHere
                        ? `inset 0 0 12px ${activePlayer.color}66`
                        : isMonopoly && owner
                        ? `inset 0 0 10px ${owner.color}44`
                        : undefined,
                    }}
                    className={`relative z-10 hover:z-30 rounded-md border text-left transition-transform duration-150 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                      own?.mortgaged ? 'opacity-65' : ''
                    }`}
                  >
                    {/* Owner Crest Badge anchored on the inner board-facing rim outside the city card */}
                    {owner && !fillMode && <OwnerCrestBadge owner={owner} side={tile.side} />}

                    <div className={`relative w-full h-full flex flex-col justify-between ${lowRow ? 'p-px' : 'p-[2px]'} rounded-md overflow-hidden`}>
                      {/* City Landmark Photo Background */}
                      {tile.photo && (
                        <CityPhotoTile
                          photo={tile.photo}
                          className="absolute inset-0 pointer-events-none"
                        >
                          <div className="absolute inset-0 bg-gradient-to-b from-[#070B14]/25 via-[#070B14]/35 to-[#060912]/95" />
                        </CityPhotoTile>
                      )}

                      {/* Jail Lock Indicator when someone is imprisoned on Tile 10 */}
                      {tile.kind === 'corner_jail' && occupants.some((o) => o.inJail) && (
                        <div className="pointer-events-none absolute top-[8px] right-[2px] z-20 px-1 py-0.5 rounded bg-rose-600/90 text-white">
                          <Lock className="w-2.5 h-2.5" />
                        </div>
                      )}

                    {/* Top District Color Bar + Houses/Hotel/Monopoly Indicator */}
                    <div
                      className={`relative z-10 w-full ${own && own.houses > 0 ? 'h-[12px]' : fillMode ? 'h-[4px]' : 'h-[6px] sm:h-[8px]'} rounded-[2px] shrink-0 flex items-center justify-end gap-0.5 px-0.5`}
                      style={{ backgroundColor: accent }}
                    >
                      {own && own.houses > 0 && own.houses < 5 && (
                        <span className="text-[10px] leading-none font-black text-slate-950 font-mono-num">
                          🏠{own.houses}
                        </span>
                      )}
                      {own && own.houses === 5 && (
                        <span className="text-[10px] leading-none font-black text-slate-950">
                          🏨
                        </span>
                      )}
                      {isMonopoly && own && own.houses === 0 && !own.mortgaged && (
                        <span className="text-[7px] leading-none font-black text-slate-950">
                          ★
                        </span>
                      )}
                    </div>

                    {/* Player Tokens (positioned cleanly in photo strip without hiding name/price) */}
                    {occupants.length > 0 && (
                      <div className="relative z-10 flex items-center justify-center -space-x-1 pointer-events-none my-auto">
                        {occupants.map((occ) => (
                          <div
                            key={occ.id}
                            className={
                              occ.id === activePlayer?.id ? 'animate-token-hop' : ''
                            }
                          >
                            <TokenSprite
                              tokenId={occ.equipped.token}
                              color={occ.color}
                              size={fillMode ? (occupants.length > 2 ? 12 : occupants.length > 1 ? 14 : 18) : occupants.length > 2 ? 14 : occupants.length > 1 ? 16 : 19}
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    {/* High-Contrast Bottom Nameplate: Always Full Name + Always Full Amount */}
                    <div className={`relative z-10 w-full mt-auto rounded-[3px] ${fillMode ? 'bg-[#060A14]/60 px-0 py-[1px]' : 'bg-[#060A14]/90 px-[2px] py-[2px]'} flex flex-col items-center justify-center text-center`}>
                      <span
                        className={`${fitted ? 'block whitespace-nowrap' : `${nameSizeClass} whitespace-normal break-words`} font-bold text-white leading-[1.06] w-full`}
                        style={fitted ? { fontSize: fitted.font } : undefined}
                      >
                        {fitted
                          ? fitted.lines.map((line, i) => (
                              <span key={i} className="block">
                                {line}
                              </span>
                            ))
                          : tile.shortName}
                      </span>
                      {amountText && !lowAndBusy && (
                        <span
                          style={fillMode ? { fontSize: Math.min(8.5, textW / (amountText.length * 0.61)) } : undefined}
                          className={`font-mono-num text-[9.5px] sm:text-[10px] leading-[1.1] font-bold whitespace-nowrap mt-[1px] ${
                            tile.kind === 'tax'
                              ? 'text-rose-300'
                              : tile.kind === 'corner_go'
                              ? 'text-emerald-300'
                              : own
                              ? 'text-amber-300'
                              : 'text-cyan-200'
                          }`}
                        >
                          {amountText}
                        </span>
                      )}
                    </div>

                      {/* Owner Strip at Bottom Edge */}
                      {owner && !lowRow && (
                        <div
                          className="relative z-10 h-[3px] w-full rounded-full mt-[1px] shrink-0"
                          style={{ backgroundColor: owner.color }}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
        </div>
      )}

      {/* Phone 2D map: what just happened, in the room left under the square board */}
      {showTip && <div className="overflow-hidden max-h-[76px] shrink-0">{phoneTip}</div>}
      {feedLines >= 1 && (
        <button
          type="button"
          onClick={onOpenChronicle}
          data-testid="board-feed"
          aria-label="Открыть хронику партии"
          className="w-full theme-surface px-3 py-2 text-left overflow-hidden flex flex-col justify-start"
          style={{ height: feedH }}
        >
          <span className="w-full flex items-center justify-between text-[11px] font-bold leading-[18px]">
            <span className="inline-flex items-center gap-1 theme-accent-text">
              <ScrollText className="w-3 h-3" /> Хроника
            </span>
            <span className="theme-muted font-semibold">Вся ›</span>
          </span>
          {gameState.logs.slice(0, feedLines).map((l, i) => (
            <span
              key={l.id}
              className={`block w-full truncate shrink-0 text-[11.5px] leading-[18px] ${i === 0 ? 'text-white' : 'theme-muted'}`}
            >
              {l.text}
            </span>
          ))}
        </button>
      )}

      {/* MODE 2: PORTRAIT-OPTIMIZED SWIPEABLE STREET TRACK ("ЛЕНТА ПУТИ") WITH CITY PHOTOS */}
      {viewMode === 'track' && (
        <div className="flex flex-col gap-3 w-full" data-testid="monopoly-board-track">
          {/* Interactive 11x11 Radar Minimap + Current Position Summary */}
          <div className="flex items-center gap-3 p-3 theme-surface">
            <div
              className="grid gap-[1px] w-24 h-24 shrink-0 p-1 rounded-lg bg-[#060912] border border-slate-700/80"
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
                        : '#1E293B',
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
              const accent = getTileAccent(tile);
              const isReachableByDice = offset >= 2 && offset <= 12;

              return (
                <button
                  key={`${tile.id}_${offset}`}
                  type="button"
                  onClick={() => onSelectTile(tile.id)}
                  className={`snap-start shrink-0 w-48 sm:w-52 rounded-2xl bg-[#0D1322] border text-left overflow-hidden flex flex-col justify-between min-h-[248px] transition-transform duration-150 active:scale-[0.98] ${
                    offset === 0
                      ? 'border-cyan-400 shadow-[0_0_24px_rgba(0,240,255,0.2)]'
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
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0D1322] via-transparent to-black/35" />
                        <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-[11px]">
                          <span
                            className={`px-1.5 py-0.5 rounded bg-[#070B14]/85 font-mono-num ${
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
                            <span className="px-1.5 py-0.5 rounded bg-[#070B14]/80 text-[10px] font-semibold text-slate-200">
                              {tile.country}
                            </span>
                          )}
                        </div>
                      </CityPhotoTile>
                    ) : (
                      <div className="w-full h-24 bg-[#080C17] flex flex-col justify-between p-2.5">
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
                        <span style={{ color: owner.color }} className="font-semibold">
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

          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0D1322]/80 border border-slate-800/70 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-cyan-400" />
              Нажмите на любой город, чтобы посмотреть фото, строить дома или заложить актив
            </span>
          </div>
        </div>
      )}
      {!panelInCentre && turnPanel}
    </div>
  );
}
