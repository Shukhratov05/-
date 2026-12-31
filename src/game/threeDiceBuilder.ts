import * as THREE from 'three';

export type DiceEngravingMotif =
  | 'classic'
  | 'hex'
  | 'diamond'
  | 'spark'
  | 'star'
  | 'coin'
  | 'rune'
  | 'gear'
  | 'sakura'
  | 'snowflake';

export interface Dice3DStyleSpec {
  id: string;
  baseHex: string;
  edgeHex: string;
  frameHex: string;
  pipHex: string;
  pipGlowHex: string;
  emissiveIntensity: number;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  motif: DiceEngravingMotif;
  lightBody?: boolean;
  bumpScale: number;
}

export const DICE_STYLE_SPECS: Record<string, Dice3DStyleSpec> = {
  // Plain bone dice: drilled black pips, no border, no light of their own
  dice_ivory: {
    id: 'dice_ivory',
    baseHex: '#F3E7CE',
    edgeHex: '#FFFAF0',
    frameHex: '#DECBA6',
    pipHex: '#1C110B',
    pipGlowHex: '#000000',
    emissiveIntensity: 0,
    roughness: 0.32,
    metalness: 0,
    clearcoat: 0.5,
    clearcoatRoughness: 0.25,
    motif: 'classic',
    lightBody: true,
    bumpScale: 2,
  },
  dice_plasma: {
    id: 'dice_plasma',
    baseHex: '#0C172C',
    edgeHex: '#152A4A',
    frameHex: '#00F0FF',
    pipHex: '#67E8F9',
    pipGlowHex: '#00F0FF',
    emissiveIntensity: 0.95,
    roughness: 0.28,
    metalness: 0.72,
    clearcoat: 0.6,
    clearcoatRoughness: 0.18,
    motif: 'hex',
    bumpScale: 0.045,
  },
  dice_gold: {
    id: 'dice_gold',
    baseHex: '#D8A62E',
    edgeHex: '#FDE047',
    frameHex: '#78350F',
    pipHex: '#1C1408',
    pipGlowHex: '#F59E0B',
    emissiveIntensity: 0.28,
    roughness: 0.2,
    metalness: 0.92,
    clearcoat: 0.45,
    clearcoatRoughness: 0.15,
    motif: 'diamond',
    lightBody: true,
    bumpScale: 0.055,
  },
  dice_electro: {
    id: 'dice_electro',
    baseHex: '#160B24',
    edgeHex: '#31144D',
    frameHex: '#FF2A85',
    pipHex: '#FF6BB3',
    pipGlowHex: '#FF2A85',
    emissiveIntensity: 1.0,
    roughness: 0.34,
    metalness: 0.58,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
    motif: 'spark',
    bumpScale: 0.05,
  },
  dice_cosmos: {
    id: 'dice_cosmos',
    baseHex: '#1B0B36',
    edgeHex: '#3B186B',
    frameHex: '#E879F9',
    pipHex: '#F5D0FE',
    pipGlowHex: '#C084FC',
    emissiveIntensity: 0.92,
    roughness: 0.24,
    metalness: 0.48,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    motif: 'star',
    bumpScale: 0.048,
  },
  dice_imperial_jade: {
    id: 'dice_imperial_jade',
    baseHex: '#0A4634',
    edgeHex: '#157A5C',
    frameHex: '#F5C451',
    pipHex: '#FDE68A',
    pipGlowHex: '#D97706',
    emissiveIntensity: 0.42,
    roughness: 0.18,
    metalness: 0.22,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    motif: 'coin',
    bumpScale: 0.052,
  },
  dice_obsidian_rune: {
    id: 'dice_obsidian_rune',
    baseHex: '#150B0D',
    edgeHex: '#2E1318',
    frameHex: '#F97316',
    pipHex: '#FDBA74',
    pipGlowHex: '#EA580C',
    emissiveIntensity: 1.05,
    roughness: 0.52,
    metalness: 0.32,
    clearcoat: 0.25,
    clearcoatRoughness: 0.35,
    motif: 'rune',
    bumpScale: 0.065,
  },
  dice_steampunk_brass: {
    id: 'dice_steampunk_brass',
    baseHex: '#8C5B23',
    edgeHex: '#C78A3B',
    frameHex: '#3D2209',
    pipHex: '#FDE68A',
    pipGlowHex: '#D97706',
    emissiveIntensity: 0.25,
    roughness: 0.3,
    metalness: 0.88,
    clearcoat: 0.3,
    clearcoatRoughness: 0.22,
    motif: 'gear',
    bumpScale: 0.06,
  },
  dice_sakura_ivory: {
    id: 'dice_sakura_ivory',
    baseHex: '#F6EDE0',
    edgeHex: '#E7D5BE',
    frameHex: '#BE123C',
    pipHex: '#E11D48',
    pipGlowHex: '#FF3E8A',
    emissiveIntensity: 0.18,
    roughness: 0.2,
    metalness: 0.06,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    motif: 'sakura',
    lightBody: true,
    bumpScale: 0.048,
  },
  dice_cryo: {
    id: 'dice_cryo',
    baseHex: '#0F385C',
    edgeHex: '#38BDF8',
    frameHex: '#BAE6FD',
    pipHex: '#F0F9FF',
    pipGlowHex: '#38BDF8',
    emissiveIntensity: 0.82,
    roughness: 0.16,
    metalness: 0.28,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    motif: 'snowflake',
    bumpScale: 0.052,
  },
};

export function getDiceStyleSpec(diceSkinId?: string): Dice3DStyleSpec {
  if (diceSkinId && diceSkinId in DICE_STYLE_SPECS) {
    return DICE_STYLE_SPECS[diceSkinId];
  }
  return DICE_STYLE_SPECS.dice_ivory;
}

// Standard opposing faces sum to 7:
// +X=3, -X=4, +Y=1, -Y=6, +Z=2, -Z=5
const FACE_VALUES: [number, number, number, number, number, number] = [3, 4, 1, 6, 2, 5];

const PIP_LAYOUTS: Record<number, Array<[number, number]>> = {
  1: [[0.5, 0.5]],
  2: [
    [0.29, 0.29],
    [0.71, 0.71],
  ],
  3: [
    [0.28, 0.28],
    [0.5, 0.5],
    [0.72, 0.72],
  ],
  4: [
    [0.29, 0.29],
    [0.71, 0.29],
    [0.29, 0.71],
    [0.71, 0.71],
  ],
  5: [
    [0.28, 0.28],
    [0.72, 0.28],
    [0.5, 0.5],
    [0.28, 0.72],
    [0.72, 0.72],
  ],
  6: [
    [0.29, 0.25],
    [0.71, 0.25],
    [0.29, 0.5],
    [0.71, 0.5],
    [0.29, 0.75],
    [0.71, 0.75],
  ],
};

/**
 * Returns the quaternion that rotates the die so that `value` (1..6) faces straight up (+Y),
 * with an optional yaw angle around the vertical axis.
 */
export function getDieQuaternionForValue(value: number, yawRad = 0): THREE.Quaternion {
  const baseEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  switch (value) {
    case 1:
      baseEuler.set(0, 0, 0);
      break;
    case 2:
      baseEuler.set(-Math.PI / 2, 0, 0);
      break;
    case 3:
      baseEuler.set(0, 0, Math.PI / 2);
      break;
    case 4:
      baseEuler.set(0, 0, -Math.PI / 2);
      break;
    case 5:
      baseEuler.set(Math.PI / 2, 0, 0);
      break;
    case 6:
    default:
      baseEuler.set(Math.PI, 0, 0);
      break;
  }
  const qFace = new THREE.Quaternion().setFromEuler(baseEuler);
  const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawRad);
  return qYaw.multiply(qFace);
}

let cachedRoundedGeo: THREE.BufferGeometry | null = null;

/**
 * Creates a smooth chamfered/rounded 3D cube geometry preserving the exact 6 material groups
 * of BoxGeometry so every face receives its own crisp engraved albedo, bump, and emissive map.
 */
export function createRoundedDiceGeometry(size = 1, radius = 0.14, segments = 10): THREE.BufferGeometry {
  if (size === 1 && radius === 0.14 && segments === 10 && cachedRoundedGeo) {
    return cachedRoundedGeo;
  }

  const geo = new THREE.BoxGeometry(size, size, size, segments, segments, segments);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const half = size * 0.5;
  const inner = Math.max(0.01, half - radius);

  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const cx = clamp(x, -inner, inner);
    const cy = clamp(y, -inner, inner);
    const cz = clamp(z, -inner, inner);

    const dx = x - cx;
    const dy = y - cy;
    const dz = z - cz;
    const len = Math.hypot(dx, dy, dz);

    if (len > 1e-6) {
      const nx = dx / len;
      const ny = dy / len;
      const nz = dz / len;
      pos.setXYZ(i, cx + nx * radius, cy + ny * radius, cz + nz * radius);
      norm.setXYZ(i, nx, ny, nz);
    }
  }

  pos.needsUpdate = true;
  norm.needsUpdate = true;
  geo.computeBoundingSphere();

  if (size === 1 && radius === 0.14 && segments === 10) {
    cachedRoundedGeo = geo;
  }
  return geo;
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  sides: number,
  rot = -Math.PI / 2
) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * Math.PI * 2;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  rot = -Math.PI / 2
) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i / (points * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawEngravedBorder(
  ctx: CanvasRenderingContext2D,
  spec: Dice3DStyleSpec,
  size: number,
  mode: 'albedo' | 'bump' | 'emissive'
) {
  if (spec.motif === 'classic') return;
  const m = 28;
  const s = size - m * 2;
  const strokeColor =
    mode === 'bump' ? '#282828' : mode === 'emissive' ? spec.frameHex : spec.frameHex;

  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (spec.motif === 'hex') {
    // PCB circuit trace border with corner pads
    ctx.lineWidth = mode === 'bump' ? 6 : 4;
    ctx.beginPath();
    ctx.moveTo(m + 22, m);
    ctx.lineTo(size - m - 22, m);
    ctx.lineTo(size - m, m + 22);
    ctx.lineTo(size - m, size - m - 22);
    ctx.lineTo(size - m - 22, size - m);
    ctx.lineTo(m + 22, size - m);
    ctx.lineTo(m, size - m - 22);
    ctx.lineTo(m, m + 22);
    ctx.closePath();
    ctx.stroke();

    // Inner trace ticks
    ctx.lineWidth = 2.5;
    for (const [x, y] of [
      [m + 18, m + 18],
      [size - m - 18, m + 18],
      [m + 18, size - m - 18],
      [size - m - 18, size - m - 18],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (spec.motif === 'diamond') {
    // Art-Deco double stepped luxury border
    ctx.lineWidth = mode === 'bump' ? 7 : 5;
    ctx.strokeRect(m, m, s, s);
    ctx.lineWidth = 2.5;
    ctx.strokeRect(m + 10, m + 10, s - 20, s - 20);
    // Corner Art-Deco fans
    for (const [cx, cy] of [
      [m + 10, m + 10],
      [size - m - 10, m + 10],
      [m + 10, size - m - 10],
      [size - m - 10, size - m - 10],
    ]) {
      drawPolygon(ctx, cx, cy, 10, 4, 0);
      ctx.fill();
    }
  } else if (spec.motif === 'coin') {
    // Imperial Dynasty Chinese meander key-fret frame
    ctx.lineWidth = mode === 'bump' ? 6 : 4.5;
    ctx.strokeRect(m, m, s, s);
    ctx.lineWidth = 3;
    const cornerSize = 26;
    const corners: Array<[number, number, number, number]> = [
      [m, m, 1, 1],
      [size - m, m, -1, 1],
      [m, size - m, 1, -1],
      [size - m, size - m, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * cornerSize);
      ctx.lineTo(cx + dx * cornerSize, cy + dy * cornerSize);
      ctx.lineTo(cx + dx * cornerSize, cy);
      ctx.moveTo(cx + dx * 10, cy + dy * 18);
      ctx.lineTo(cx + dx * 18, cy + dy * 18);
      ctx.lineTo(cx + dx * 18, cy + dy * 10);
      ctx.stroke();
    }
  } else if (spec.motif === 'gear') {
    // Steampunk riveted frame + corner bolts
    ctx.lineWidth = mode === 'bump' ? 8 : 5;
    ctx.strokeRect(m, m, s, s);
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2.5;
    ctx.strokeRect(m + 10, m + 10, s - 20, s - 20);
    ctx.setLineDash([]);
    for (const [rx, ry] of [
      [m + 8, m + 8],
      [size - m - 8, m + 8],
      [m + 8, size - m - 8],
      [size - m - 8, size - m - 8],
    ]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 7, 0, Math.PI * 2);
      ctx.fillStyle = mode === 'bump' ? '#F0F0F0' : '#FDE68A';
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  } else if (spec.motif === 'rune') {
    // Volcanic cracked obsidian fissures + sharp runic corners
    ctx.lineWidth = mode === 'bump' ? 7 : 4.5;
    ctx.beginPath();
    ctx.moveTo(m + 14, m);
    ctx.lineTo(size / 2 - 14, m + 5);
    ctx.lineTo(size / 2 + 14, m - 2);
    ctx.lineTo(size - m - 14, m);
    ctx.lineTo(size - m, m + 14);
    ctx.lineTo(size - m - 4, size / 2);
    ctx.lineTo(size - m, size - m - 14);
    ctx.lineTo(size - m - 14, size - m);
    ctx.lineTo(size / 2, size - m - 4);
    ctx.lineTo(m + 14, size - m);
    ctx.lineTo(m, size - m - 14);
    ctx.lineTo(m + 5, size / 2);
    ctx.closePath();
    ctx.stroke();
    // Fissure veins from corners
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(m + 18, m + 12);
    ctx.lineTo(m + 34, m + 28);
    ctx.moveTo(size, size);
    ctx.lineTo(size - m - 16, size - m - 18);
    ctx.lineTo(size - m - 36, size - m - 24);
    ctx.stroke();
  } else if (spec.motif === 'star') {
    // Celestial astrolabe rings & corner crescents
    ctx.lineWidth = mode === 'bump' ? 6 : 3.5;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, s * 0.51, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, s * 0.44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (spec.motif === 'sakura') {
    // Traditional Japanese lacquer double border with corner flourishes
    ctx.lineWidth = mode === 'bump' ? 6 : 4;
    ctx.beginPath();
    ctx.roundRect(m, m, s, s, 18);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(m + 8, m + 8, s - 16, s - 16, 12);
    ctx.stroke();
  } else if (spec.motif === 'snowflake') {
    // Frosted crystalline octagon frame
    ctx.lineWidth = mode === 'bump' ? 6 : 4;
    drawPolygon(ctx, size / 2, size / 2, s * 0.54, 8, Math.PI / 8);
    ctx.stroke();
    ctx.lineWidth = 2;
    drawPolygon(ctx, size / 2, size / 2, s * 0.48, 8, Math.PI / 8);
    ctx.stroke();
  } else {
    // Electro jagged neon frame
    ctx.lineWidth = mode === 'bump' ? 6 : 4;
    ctx.strokeRect(m, m, s, s);
    ctx.beginPath();
    ctx.moveTo(m, m + 28);
    ctx.lineTo(m + 18, m + 18);
    ctx.lineTo(m + 28, m);
    ctx.moveTo(size - m, size - m - 28);
    ctx.lineTo(size - m - 18, size - m - 18);
    ctx.lineTo(size - m - 28, size - m);
    ctx.stroke();
  }

  ctx.restore();
}

function drawEngravedPip(
  ctx: CanvasRenderingContext2D,
  spec: Dice3DStyleSpec,
  cx: number,
  cy: number,
  r: number,
  mode: 'albedo' | 'bump' | 'emissive'
) {
  if (spec.motif === 'classic') {
    if (mode === 'emissive') return;
    // a drilled hollow: darkest at the shaded upper edge, a lit rim below
    const g = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.28, r * 0.08, cx, cy, r);
    if (mode === 'bump') {
      g.addColorStop(0, '#000000');
      g.addColorStop(1, '#909090');
    } else {
      g.addColorStop(0, '#120B07');
      g.addColorStop(0.75, '#2C1B12');
      g.addColorStop(1, '#5A4030');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.save();
  const mainFill = mode === 'bump' ? '#121212' : mode === 'emissive' ? spec.pipGlowHex : spec.pipHex;
  const accentStroke =
    mode === 'bump' ? '#EBEBEB' : mode === 'emissive' ? spec.pipHex : spec.frameHex;

  if (mode === 'albedo') {
    // Subtle engraved recessed shadow ring around every pip
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
    ctx.fillStyle = spec.lightBody ? 'rgba(30, 20, 10, 0.16)' : 'rgba(0, 0, 0, 0.45)';
    ctx.fill();
  }

  ctx.fillStyle = mainFill;
  ctx.strokeStyle = accentStroke;
  ctx.lineWidth = Math.max(2, r * 0.14);

  switch (spec.motif) {
    case 'hex': {
      drawPolygon(ctx, cx, cy, r * 1.05, 6, Math.PI / 6);
      ctx.fill();
      ctx.stroke();
      if (mode !== 'bump') {
        drawPolygon(ctx, cx, cy, r * 0.48, 6, Math.PI / 6);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      }
      break;
    }
    case 'diamond': {
      drawPolygon(ctx, cx, cy, r * 1.15, 4, 0);
      ctx.fill();
      ctx.stroke();
      if (mode === 'albedo') {
        drawPolygon(ctx, cx, cy, r * 0.55, 4, 0);
        ctx.fillStyle = '#F59E0B';
        ctx.fill();
      }
      break;
    }
    case 'spark': {
      drawStar(ctx, cx, cy, r * 1.22, r * 0.42, 4, 0);
      ctx.fill();
      ctx.stroke();
      if (mode !== 'bump') {
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      }
      break;
    }
    case 'star': {
      drawStar(ctx, cx, cy, r * 1.18, r * 0.48, 8, -Math.PI / 8);
      ctx.fill();
      if (mode !== 'bump') {
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      }
      break;
    }
    case 'coin': {
      // Imperial dynasty coin with square center cutout
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const hole = r * 0.62;
      ctx.fillStyle = mode === 'bump' ? '#B0B0B0' : mode === 'emissive' ? '#000000' : spec.baseHex;
      ctx.fillRect(cx - hole / 2, cy - hole / 2, hole, hole);
      ctx.strokeRect(cx - hole / 2, cy - hole / 2, hole, hole);
      break;
    }
    case 'rune': {
      // Carved volcanic diamond + vertical ember slit
      drawPolygon(ctx, cx, cy, r * 1.12, 6, 0);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.72);
      ctx.lineTo(cx, cy + r * 0.72);
      ctx.strokeStyle = mode === 'bump' ? '#FFFFFF' : '#FFF7ED';
      ctx.lineWidth = r * 0.24;
      ctx.stroke();
      break;
    }
    case 'gear': {
      // Steampunk precision cogwheel pip
      const teeth = 8;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i / (teeth * 2)) * Math.PI * 2;
        const rad = i % 2 === 0 ? r * 1.12 : r * 0.78;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.36, 0, Math.PI * 2);
      ctx.fillStyle = mode === 'bump' ? '#C0C0C0' : mode === 'emissive' ? '#000000' : spec.frameHex;
      ctx.fill();
      break;
    }
    case 'sakura': {
      // 5-petal sakura blossom
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
        const px = cx + Math.cos(a) * (r * 0.56);
        const py = cy + Math.sin(a) * (r * 0.56);
        ctx.beginPath();
        ctx.ellipse(px, py, r * 0.48, r * 0.3, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.26, 0, Math.PI * 2);
      ctx.fillStyle = mode === 'bump' ? '#E0E0E0' : '#FDE047';
      ctx.fill();
      break;
    }
    case 'snowflake': {
      ctx.strokeStyle = mainFill;
      ctx.lineWidth = Math.max(2.5, r * 0.18);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * r * 1.1, cy + Math.sin(a) * r * 1.1);
        ctx.stroke();
        // Tiny frost branches
        const bx = cx + Math.cos(a) * r * 0.65;
        const by = cy + Math.sin(a) * r * 0.65;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a + 0.7) * r * 0.32, by + Math.sin(a + 0.7) * r * 0.32);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a - 0.7) * r * 0.32, by + Math.sin(a - 0.7) * r * 0.32);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.26, 0, Math.PI * 2);
      ctx.fillStyle = mode === 'bump' ? '#101010' : '#FFFFFF';
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function createDieFaceTextures(
  spec: Dice3DStyleSpec,
  value: number,
  maxAnisotropy: number
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const size = 256;

  // 1. Albedo canvas
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bgGrad = aCtx.createRadialGradient(size * 0.42, size * 0.38, 12, size * 0.5, size * 0.5, size * 0.75);
  bgGrad.addColorStop(0, spec.edgeHex);
  bgGrad.addColorStop(0.58, spec.baseHex);
  bgGrad.addColorStop(1, spec.lightBody ? spec.edgeHex : '#050811');
  aCtx.fillStyle = spec.motif === 'classic' ? '#F6ECD6' : bgGrad;
  aCtx.fillRect(0, 0, size, size);

  // Subtle surface grain / texture per style
  if (spec.motif === 'star') {
    aCtx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 73 + value * 31) % 210) + 23;
      const sy = ((i * 119 + value * 47) % 210) + 23;
      aCtx.fillRect(sx, sy, i % 3 === 0 ? 2.5 : 1.5, i % 3 === 0 ? 2.5 : 1.5);
    }
  } else if (spec.motif === 'diamond' || spec.motif === 'gear') {
    // Brushed metallic grain
    aCtx.strokeStyle = 'rgba(255,255,255,0.06)';
    aCtx.lineWidth = 1;
    for (let y = 0; y < size; y += 5) {
      aCtx.beginPath();
      aCtx.moveTo(0, y);
      aCtx.lineTo(size, y);
      aCtx.stroke();
    }
  } else if (spec.motif === 'coin') {
    // Subtle jade cloud marbling
    aCtx.fillStyle = 'rgba(110, 231, 183, 0.08)';
    aCtx.beginPath();
    aCtx.ellipse(size * 0.35, size * 0.4, 70, 38, 0.4, 0, Math.PI * 2);
    aCtx.ellipse(size * 0.7, size * 0.65, 60, 32, -0.5, 0, Math.PI * 2);
    aCtx.fill();
  }

  // 2. Bump canvas (mid-grey neutral surface, dark = recessed carving, bright = raised bevel)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  // 3. Emissive canvas (black neutral, glowing pips + soft engraved frame)
  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const eCtx = emCanvas.getContext('2d')!;
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  drawEngravedBorder(aCtx, spec, size, 'albedo');
  drawEngravedBorder(bCtx, spec, size, 'bump');
  eCtx.globalAlpha = spec.lightBody ? 0.16 : 0.45;
  drawEngravedBorder(eCtx, spec, size, 'emissive');
  eCtx.globalAlpha = 1;

  const coords = PIP_LAYOUTS[value] || PIP_LAYOUTS[1];
  const pipRadius = value === 1 ? 34 : value <= 3 ? 23 : 20;

  for (const [nx, ny] of coords) {
    const px = nx * size;
    const py = ny * size;
    drawEngravedPip(aCtx, spec, px, py, pipRadius, 'albedo');
    drawEngravedPip(bCtx, spec, px, py, pipRadius, 'bump');
    drawEngravedPip(eCtx, spec, px, py, pipRadius, 'emissive');
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  map.userData.sharedTexture = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  bumpMap.userData.sharedTexture = true;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  emissiveMap.userData.sharedTexture = true;

  return { map, bumpMap, emissiveMap };
}

const materialSetCache = new Map<string, THREE.MeshPhysicalMaterial[]>();

function getDiceMaterials(diceSkinId: string, maxAnisotropy: number): THREE.MeshPhysicalMaterial[] {
  const spec = getDiceStyleSpec(diceSkinId);
  const cached = materialSetCache.get(spec.id);
  if (cached) return cached;

  const mats = FACE_VALUES.map((faceVal) => {
    const { map, bumpMap, emissiveMap } = createDieFaceTextures(spec, faceVal, maxAnisotropy);
    const mat = new THREE.MeshPhysicalMaterial({
      map,
      bumpMap,
      bumpScale: spec.bumpScale,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveMap,
      emissiveIntensity: spec.emissiveIntensity,
      roughness: spec.roughness,
      metalness: spec.metalness,
      clearcoat: spec.clearcoat,
      clearcoatRoughness: spec.clearcoatRoughness,
    });
    mat.userData.sharedMaterial = true;
    return mat;
  });

  materialSetCache.set(spec.id, mats);
  return mats;
}

/**
 * Builds a smooth beveled 3D engraved die with distinct per-face carvings & bump relief.
 */
export function build3DDie(
  diceSkinId: string,
  size = 1,
  maxAnisotropy = 4
): THREE.Mesh {
  const geo = createRoundedDiceGeometry(1, 0.14, 10);
  const mats = getDiceMaterials(diceSkinId, maxAnisotropy);
  const mesh = new THREE.Mesh(geo, mats);
  mesh.scale.setScalar(size);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.sharedGeometry = true;
  mesh.userData.sharedMaterial = true;
  return mesh;
}

const faceDataUrlCache = new Map<string, string>();

/**
 * Renders and caches a crisp 160x160 PNG data URL for a single die face (1..6)
 * using the exact engraved skin style spec, for use on CSS 3D animated 2D-board dice.
 */
export function getDieFaceDataUrl(diceSkinId: string, value: number): string | null {
  if (typeof document === 'undefined') return null;
  const spec = getDiceStyleSpec(diceSkinId);
  const safeVal = Math.max(1, Math.min(6, Math.round(value || 1)));
  const cacheKey = `${spec.id}_${safeVal}`;
  const cached = faceDataUrlCache.get(cacheKey);
  if (cached) return cached;

  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const bgGrad = ctx.createRadialGradient(
    size * 0.38,
    size * 0.34,
    8,
    size * 0.5,
    size * 0.5,
    size * 0.78
  );
  bgGrad.addColorStop(0, spec.edgeHex);
  bgGrad.addColorStop(0.58, spec.baseHex);
  bgGrad.addColorStop(1, spec.motif === 'classic' ? spec.frameHex : spec.lightBody ? spec.edgeHex : '#050811');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle surface patina matching 3D die material
  if (spec.motif === 'star') {
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    for (let i = 0; i < 18; i++) {
      const sx = ((i * 53 + safeVal * 19) % 130) + 15;
      const sy = ((i * 89 + safeVal * 29) % 130) + 15;
      ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1.3, i % 3 === 0 ? 2 : 1.3);
    }
  } else if (spec.motif === 'diamond' || spec.motif === 'gear') {
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let y = 0; y < size; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  }

  // Scale 256-space drawing helpers cleanly onto 160px canvas
  ctx.save();
  ctx.scale(size / 256, size / 256);
  drawEngravedBorder(ctx, spec, 256, 'albedo');
  const coords = PIP_LAYOUTS[safeVal] || PIP_LAYOUTS[1];
  const pipRadius = safeVal === 1 ? 35 : safeVal <= 3 ? 24 : 21;
  for (const [nx, ny] of coords) {
    drawEngravedPip(ctx, spec, nx * 256, ny * 256, pipRadius, 'albedo');
  }
  ctx.restore();

  if (spec.motif === 'classic') {
    // worn, slightly darker edges instead of a glossy sheen
    ctx.strokeStyle = 'rgba(196, 168, 120, 0.55)';
    ctx.lineWidth = 7;
    ctx.strokeRect(0, 0, size, size);
    const plain = canvas.toDataURL('image/png');
    faceDataUrlCache.set(cacheKey, plain);
    return plain;
  }

  // Soft glossy top-left bevel sheen
  const sheen = ctx.createLinearGradient(0, 0, size, size);
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0.02)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, size, size);

  const url = canvas.toDataURL('image/png');
  faceDataUrlCache.set(cacheKey, url);
  return url;
}

