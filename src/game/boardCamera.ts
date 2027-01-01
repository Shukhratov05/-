export interface BoardViewportSize {
  width: number;
  height: number;
}

export interface PanPoint {
  x: number;
  y: number;
}

export interface Board2DBounds {
  /** Board side in px at 100%: the whole board just fits the view. */
  boardSize: number;
  maxZoom: number;
  /** Smallest zoom at which the street names are easy to read. */
  readableZoom: number;
  maxPanX: number;
  maxPanY: number;
  canSwipe: boolean;
}

/** Room around the board for its frame and shadow. */
const BOARD_MARGIN = 16;
/** Board side at which a street cell is about 33 px wide. */
const READABLE_SIDE = 386;

/**
 * Size of the flat board and how far it can be moved: 100% is the whole board,
 * a larger zoom overflows the view and unlocks swiping.
 */
export function compute2DBoardBounds(viewport: BoardViewportSize, zoom: number): Board2DBounds {
  const vw = Math.max(200, viewport.width);
  const vh = Math.max(200, viewport.height);
  const boardSize = Math.min(vw, vh) - BOARD_MARGIN;
  const scaled = boardSize * zoom + BOARD_MARGIN;
  const overflowX = scaled - vw;
  const overflowY = scaled - vh;
  const maxPanX = overflowX > 2 ? Math.ceil(overflowX / 2 + 12) : 0;
  const maxPanY = overflowY > 2 ? Math.ceil(overflowY / 2 + 12) : 0;
  return {
    boardSize,
    maxZoom: Math.max(2, Number((800 / boardSize).toFixed(2))),
    readableZoom: Math.max(1, Math.ceil((READABLE_SIDE / boardSize) * 20) / 20),
    maxPanX,
    maxPanY,
    canSwipe: maxPanX > 0 || maxPanY > 0,
  };
}

/** Rough width of a bold label in em: Cyrillic wide letters count more. */
function labelEm(text: string): number {
  let em = 0;
  for (const ch of text) em += /[ШЩЖЮМФЫшщжюмфыWM]/.test(ch) ? 0.88 : /[-.\sгтrtilj]/.test(ch) ? 0.48 : /\p{Lu}/u.test(ch) ? 0.72 : 0.61;
  return em;
}

/** Largest font (within limits) at which the label fits the width. */
export function fitFont(text: string, widthPx: number, maxFont = 10, minFont = 6): number {
  const font = Math.min(maxFont, widthPx / Math.max(0.5, labelEm(text)));
  return Math.floor(Math.max(minFont, font) * 10) / 10;
}

/**
 * Fits a tile name into a narrow cell: on one line while it stays readable, else on
 * two (at a space or a dash, or between syllables near the middle).
 */
export function fitTileName(name: string, widthPx: number, maxFont = 10): { lines: string[]; font: number } {
  const oneLine = fitFont(name, widthPx, maxFont, 0);
  if (oneLine >= 7) return { lines: [name], font: oneLine };

  let lines: string[] = [name];
  const gap = name.search(/[\s-]/);
  if (gap > 0) {
    lines = [name.slice(0, name[gap] === '-' ? gap + 1 : gap), name.slice(gap + 1)];
  } else if (name.length >= 7) {
    const vowel = (i: number) => /[аеёиоуыэюяaeiouy]/i.test(name[i] ?? '');
    const nearestCut = (good: (i: number) => boolean, tail = 3): number => {
      let cut = -1;
      for (let i = 3; i <= name.length - tail; i++) {
        if (good(i) && (cut < 0 || Math.abs(i - name.length / 2) < Math.abs(cut - name.length / 2))) cut = i;
      }
      return cut;
    };
    // best: the second line opens with a consonant and a vowel (Вашинг-тон, Клив-ленд)
    const syllable = (i: number) => !vowel(i) && !/[ьъй]/i.test(name[i]) && vowel(i + 1);
    let cut = nearestCut(syllable);
    if (cut < 0) cut = nearestCut(syllable, 2);
    if (cut < 0) cut = nearestCut((i) => vowel(i - 1) && !/[ьъйы]/i.test(name[i]));
    if (cut > 0) lines = [`${name.slice(0, cut)}-`, name.slice(cut)];
  }
  return { lines, font: Math.min(...lines.map((l) => fitFont(l, widthPx, maxFont))) };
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

export interface Camera3DPresetPose {
  fov: number;
  position: [number, number, number];
  target: [number, number, number];
}

/**
 * Computes optimal 3D camera FOV, position, and target for overview & top-down views
 * so the 11x11 board fills ~94% of mobile portrait, mobile landscape, and desktop canvases.
 */
export function compute3DCameraPreset(
  aspect: number,
  preset: 'overview' | 'top'
): Camera3DPresetPose {
  const safeAspect = Math.max(0.45, Math.min(2.6, aspect || 1));
  const isPortrait = safeAspect < 1;
  const fov = isPortrait ? 42 : 38;
  const halfFovRad = (fov * Math.PI) / 360;
  const tanHalfFov = Math.tan(halfFovRad);
  const halfBoard = 7.35;

  if (preset === 'top') {
    const reqByWidth = (isPortrait ? 8.7 : halfBoard / 0.92) / (tanHalfFov * safeAspect);
    const reqByHeight = halfBoard / (tanHalfFov * 0.92);
    const dist = Math.max(19.5, Math.min(46, Math.max(reqByWidth, reqByHeight)));
    return {
      fov,
      position: [0, Number(dist.toFixed(2)), 0.9],
      target: [0, 0, 0],
    };
  }

  // Angled tabletop overview: unit direction (0, 0.862, 0.507) -> ~59.5 deg pitch
  // Portrait screens get a steeper (~68 deg) pitch: less foreshortening, bigger tiles.
  const dirY = isPortrait ? 0.93 : 0.862;
  const dirZ = isPortrait ? 0.367 : 0.507;
  const frontCornerOffset = halfBoard * dirZ;
  // upright: the near row of cells just fits the width, so its corners keep their names
  const reqByWidth = isPortrait
    ? 8.15 / (tanHalfFov * safeAspect) + 8.15 * dirZ
    : halfBoard / (tanHalfFov * safeAspect * 0.86) + frontCornerOffset;
  const reqByHeight = (halfBoard * 1.04) / (tanHalfFov * 0.92) + frontCornerOffset * 0.5;
  const dist = Math.max(22.5, Math.min(isPortrait ? 46 : 41, Math.max(reqByWidth, reqByHeight)));
  // upright the board sits low in the picture and the room opens behind it
  const targetZ = isPortrait ? -0.5 : 0.22;

  return {
    fov,
    position: [
      0,
      Number((dist * dirY).toFixed(2)),
      Number((dist * dirZ + (isPortrait ? targetZ : 0)).toFixed(2)),
    ],
    target: [0, 0.0, targetZ],
  };
}

