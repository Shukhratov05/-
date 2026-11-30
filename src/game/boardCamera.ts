export interface BoardViewportSize {
  width: number;
  height: number;
}

export interface PanPoint {
  x: number;
  y: number;
}

export interface Board2DBounds {
  boardSize: number;
  minZoom: number;
  maxZoom: number;
  maxPanX: number;
  maxPanY: number;
  canSwipe: boolean;
}

/**
 * Computes responsive 2D Monopoly board pixel size and swipe/pan boundaries
 * so that every city tile remains legible and reachable via touch/mouse swipe
 * on mobile portrait, mobile landscape, and desktop viewports.
 */
export function compute2DBoardBounds(
  viewport: BoardViewportSize,
  zoom: number,
  minReadableSize = 640
): Board2DBounds {
  const vw = Math.max(200, viewport.width);
  const vh = Math.max(200, viewport.height);
  const boardSize = Math.max(minReadableSize, Math.min(vw, 760));
  const fitZoom = Math.min(1, Math.min(vw / boardSize, vh / boardSize));
  const minZoom = Math.max(0.45, Math.floor(fitZoom * 20) / 20);
  const maxZoom = 2.2;

  const scaledSize = boardSize * zoom;
  const overflowX = scaledSize - vw;
  const overflowY = scaledSize - vh;

  const maxPanX = overflowX > 2 ? Math.ceil(overflowX / 2 + 12) : 0;
  const maxPanY = overflowY > 2 ? Math.ceil(overflowY / 2 + 12) : 0;

  return {
    boardSize,
    minZoom,
    maxZoom,
    maxPanX,
    maxPanY,
    canSwipe: maxPanX > 0 || maxPanY > 0,
  };
}

export function clamp2DPan(
  pan: PanPoint,
  bounds: Pick<Board2DBounds, 'maxPanX' | 'maxPanY'>
): PanPoint {
  return {
    x:
      bounds.maxPanX <= 0
        ? 0
        : Math.max(-bounds.maxPanX, Math.min(bounds.maxPanX, Math.round(pan.x))),
    y:
      bounds.maxPanY <= 0
        ? 0
        : Math.max(-bounds.maxPanY, Math.min(bounds.maxPanY, Math.round(pan.y))),
  };
}

/**
 * Converts physical screen pointer deltas into local board deltas.
 * When the arena is CSS-rotated +90deg clockwise on a portrait screen,
 * moving finger down (+dy) moves right (+localDx) and moving finger right (+dx) moves up (-localDy).
 */
export function mapRotatedPointerDelta(
  rawDx: number,
  rawDy: number,
  landscapeRotated: boolean
): PanPoint {
  if (!landscapeRotated) {
    return { x: rawDx, y: rawDy };
  }
  return {
    x: rawDy,
    y: -rawDx,
  };
}

/**
 * Computes WebGL Normalized Device Coordinates (-1..+1) from a pointer event,
 * compensating for +90deg clockwise CSS rotation when active on a portrait viewport.
 */
export function computeRaycasterNDC(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  landscapeRotated: boolean
): { x: number; y: number } {
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
  if (!landscapeRotated) {
    return {
      x: ((clientX - rect.left) / rect.width) * 2 - 1,
      y: -((clientY - rect.top) / rect.height) * 2 + 1,
    };
  }
  return {
    x: ((clientY - rect.top) / rect.height) * 2 - 1,
    y: ((clientX - rect.left) / rect.width) * 2 - 1,
  };
}

/**
 * Computes target pan coordinates to center a specific 11x11 tile (gridCol/gridRow 0..10)
 * inside the 2D board viewport.
 */
export function computeFocusTilePan(
  gridCol: number,
  gridRow: number,
  bounds: Pick<Board2DBounds, 'maxPanX' | 'maxPanY'>
): PanPoint {
  if (bounds.maxPanX <= 0 && bounds.maxPanY <= 0) {
    return { x: 0, y: 0 };
  }
  const normX = (gridCol - 5) / 5;
  const normY = (gridRow - 5) / 5;
  return clamp2DPan(
    {
      x: -normX * bounds.maxPanX,
      y: -normY * bounds.maxPanY,
    },
    bounds
  );
}
