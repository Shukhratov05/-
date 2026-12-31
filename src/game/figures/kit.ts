import * as THREE from 'three';
import { withDetail, type SurfaceDetail } from '../surfaceDetail';
import type { V3 } from '../sdfSculpt';

/**
 * The sculptor's workbench shared by all player figures: metals and glass,
 * colour ramps, turned and swept shapes, and `Clay`, which collects the parts
 * of a figure and fuses everything made of one material into a single mesh.
 *
 * A figure is described in its own space: it faces +Z and stands on y = 0,
 * the top of the stand. It should stay within a radius of about 0.27 and a
 * height of about 0.62.
 */

export interface FigureDef {
  /** Materials by name; made anew for every player because of the colour. */
  materials: (player: THREE.Color) => Record<string, THREE.Material>;
  /** Adds the parts. Runs once per app: the meshes are shared by all players. */
  sculpt: (clay: Clay) => void;
}

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

export function phys(p: THREE.MeshPhysicalMaterialParameters, detail?: SurfaceDetail): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial(p);
  return detail ? withDetail(m, detail) : m;
}

/** Not a full metal: under the table's single lamp pure gold would mirror the dark room and read as brown. */
export const gold = () => phys({ color: '#F0B544', metalness: 0.72, roughness: 0.3, clearcoat: 0.4, clearcoatRoughness: 0.2 });
export const chrome = () => phys({ color: '#DfE3E8', metalness: 1, roughness: 0.1 });
export const darkGlass = () =>
  phys({ color: '#0F1C26', metalness: 0.3, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02 });
/** Wet, shiny black: eyes and noses. */
export const gloss = () => phys({ color: '#FFFFFF', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02 });
export const rock = () => phys({ color: '#FFFFFF', roughness: 0.92 }, { scale: 34, bump: 0.005, tint: 0.22, tintScale: 14 });

// ---------------------------------------------------------------------------
// Colour
// ---------------------------------------------------------------------------

export const C = (hex: string) => new THREE.Color(hex);

/** Smooth 0..1 ramp. */
export function ramp(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Cheap 3D value noise (rock shapes, colour jitter). */
function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const sz = fz * fz * (3 - 2 * fz);
  const at = (dy: number, dz: number) => {
    const a = hash3(ix, iy + dy, iz + dz);
    return a + (hash3(ix + 1, iy + dy, iz + dz) - a) * sx;
  };
  const a = at(0, 0);
  const b = at(0, 1);
  const near = a + (at(1, 0) - a) * sy;
  return near + (b + (at(1, 1) - b) * sy - near) * sz;
}

/** Repeatable random numbers, so that every phone builds the same figure. */
export function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Colour stops along t = 0..1. Returns a scratch colour: copy it to keep it. */
export function gradient(stops: Array<[number, string]>): (t: number) => THREE.Color {
  const cs = stops.map(([t, h]) => [t, C(h)] as const);
  const out = new THREE.Color();
  return (t) => {
    if (t <= cs[0][0]) return out.copy(cs[0][1]);
    for (let i = 1; i < cs.length; i++) {
      if (t <= cs[i][0]) return out.lerpColors(cs[i - 1][1], cs[i][1], (t - cs[i - 1][0]) / (cs[i][0] - cs[i - 1][0]));
    }
    return out.copy(cs[cs.length - 1][1]);
  };
}

/** Paints a 'color' attribute from each vertex position (and normal). */
export function paint(
  geo: THREE.BufferGeometry,
  fn: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => THREE.Color
): THREE.BufferGeometry {
  const p = geo.getAttribute('position');
  const n = geo.getAttribute('normal');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)).toArray(col, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

export type P2 = [number, number];

/** Lathe through a smooth Catmull-Rom spline of profile points (radius, height). */
export function smoothLathe(points: P2[], segments = 48, samples = 48): THREE.LatheGeometry {
  const curve = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)));
  curve.arcLengthDivisions = samples;
  const pts = curve.getSpacedPoints(samples).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  return new THREE.LatheGeometry(pts, segments);
}

/** Lathe through the points as given (keeps sharp edges). */
export function lathe(points: P2[], segments = 48): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    segments
  );
}

export function curve3(points: V3[], closed = false): THREE.CatmullRomCurve3 {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');
  // the default of 200 is most of the build time of a figure with many small tubes
  curve.arcLengthDivisions = 8 * points.length;
  return curve;
}

/** Tube whose radius follows radiusAt(t), t = 0..1. */
export function taperedTube(
  curve: THREE.Curve<THREE.Vector3>,
  radiusAt: (t: number) => number,
  tubular = 24,
  radial = 8
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubular, false);
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, p);
    const r = Math.max(0.0008, radiusAt(t));
    for (let j = 0; j <= radial; j++) {
      const v = (j / radial) * Math.PI * 2;
      n.copy(frames.normals[i]).multiplyScalar(-Math.cos(v)).addScaledVector(frames.binormals[i], Math.sin(v));
      nor.push(n.x, n.y, n.z);
      pos.push(p.x + r * n.x, p.y + r * n.y, p.z + r * n.z);
    }
  }
  for (let i = 1; i <= tubular; i++) {
    for (let j = 1; j <= radial; j++) {
      const a = (radial + 1) * (i - 1) + (j - 1);
      const b = (radial + 1) * i + (j - 1);
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return geo;
}

/** Sheet through at(u, v), u and v in 0..1; it faces along dv x du. */
export function surface(U: number, V: number, at: (u: number, v: number) => V3): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) pos.push(...at(i / U, j / V));
  for (let i = 0; i < U; i++) {
    for (let j = 0; j < V; j++) {
      const a = i * (V + 1) + j;
      idx.push(a, a + 1, a + V + 1, a + 1, a + V + 2, a + V + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Flat shape with rounded edges, centred on z = 0. */
export function plate(shape: THREE.Shape, depth: number, bevel: number, curveSegments = 14, bevelSegments = 2): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
    curveSegments,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

interface Part {
  geo: THREE.BufferGeometry;
  at: THREE.Matrix4;
  color: THREE.Color | null;
}

export class Clay {
  private readonly parts = new Map<string, Part[]>();
  private frame = new THREE.Matrix4();

  /** Adds a part to the mesh of material `mat`; `color` paints the whole part. */
  add(
    mat: string,
    geo: THREE.BufferGeometry,
    pos: V3 = [0, 0, 0],
    rot: V3 = [0, 0, 0],
    scale: V3 | number = 1,
    color?: string
  ): void {
    const s = typeof scale === 'number' ? ([scale, scale, scale] as V3) : scale;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...s)
    );
    this.put(mat, geo, m, color);
  }

  put(mat: string, geo: THREE.BufferGeometry, m: THREE.Matrix4, color?: string): void {
    const list = this.parts.get(mat) ?? [];
    this.parts.set(mat, list);
    list.push({ geo, at: this.frame.clone().multiply(m), color: color ? C(color) : null });
  }

  /** Everything added inside `fn` is placed relative to `m`. */
  inside(m: THREE.Matrix4, fn: () => void): void {
    const before = this.frame;
    this.frame = before.clone().multiply(m);
    fn();
    this.frame = before;
  }

  /** One geometry per material. */
  fuse(): Map<string, THREE.BufferGeometry> {
    const out = new Map<string, THREE.BufferGeometry>();
    this.parts.forEach((list, mat) => out.set(mat, fuseParts(list)));
    return out;
  }
}

function fuseParts(list: Part[]): THREE.BufferGeometry {
  let verts = 0;
  let inds = 0;
  let colored = false;
  for (const { geo, color } of list) {
    const n = geo.getAttribute('position').count;
    verts += n;
    inds += geo.index ? geo.index.count : n;
    colored ||= Boolean(color || geo.getAttribute('color'));
  }
  const pos = new Float32Array(verts * 3);
  const nor = new Float32Array(verts * 3);
  const col = colored ? new Float32Array(verts * 3).fill(1) : null;
  const idx = new Uint32Array(inds);
  const nm = new THREE.Matrix3();
  let v = 0;
  let k = 0;
  for (const { geo, at, color } of list) {
    const gp = geo.getAttribute('position').array;
    const gn = geo.getAttribute('normal').array;
    const gc = geo.getAttribute('color')?.array;
    const n = geo.getAttribute('position').count;
    const e = at.elements;
    const w = nm.getNormalMatrix(at).elements;
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      const q = (v + i) * 3;
      const x = gp[o];
      const y = gp[o + 1];
      const z = gp[o + 2];
      pos[q] = e[0] * x + e[4] * y + e[8] * z + e[12];
      pos[q + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      pos[q + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const a = gn[o];
      const b = gn[o + 1];
      const c = gn[o + 2];
      const na = w[0] * a + w[3] * b + w[6] * c;
      const nb = w[1] * a + w[4] * b + w[7] * c;
      const nc = w[2] * a + w[5] * b + w[8] * c;
      const l = Math.sqrt(na * na + nb * nb + nc * nc) || 1;
      nor[q] = na / l;
      nor[q + 1] = nb / l;
      nor[q + 2] = nc / l;
      if (col && gc) {
        col[q] = gc[o];
        col[q + 1] = gc[o + 1];
        col[q + 2] = gc[o + 2];
      }
      if (col && color) {
        col[q] *= color.r;
        col[q + 1] *= color.g;
        col[q + 2] *= color.b;
      }
    }
    // a mirrored part would come out inside out
    const flip = at.determinant() < 0;
    const count = geo.index ? geo.index.count : n;
    const src = geo.index?.array;
    for (let i = 0; i < count; i += 3) {
      const b = flip ? i + 2 : i + 1;
      const c = flip ? i + 1 : i + 2;
      idx[k++] = v + (src ? src[i] : i);
      idx[k++] = v + (src ? src[b] : b);
      idx[k++] = v + (src ? src[c] : c);
    }
    v += n;
  }
  const out = new THREE.BufferGeometry();
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

const rad = THREE.MathUtils.degToRad;

/** Position plus turn in degrees (applied yaw, pitch, roll). */
export function pose(pos: V3, pitch = 0, yaw = 0, roll = 0, scale = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(pitch), rad(yaw), rad(roll), 'YXZ')),
    new THREE.Vector3(scale, scale, scale)
  );
}
