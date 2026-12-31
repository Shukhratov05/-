import * as THREE from 'three';

/**
 * A small signed-distance "clay" kit: soft blends of simple volumes, turned
 * into a mesh by `sculpt`. Used for the shapes primitives can't do well:
 * animals, cloth, rock, smoke.
 *
 * Figures are built on a phone at match start, so speed matters. Every shape
 * may offer `near(x, y, z, r, band)`: a cheaper version of itself, good inside
 * that ball and only where its own distance is below `band` (further out it may
 * be too large, never too small). The mesher asks for it block by block, so a
 * wolf with two hundred locks of fur costs little more than one with twenty.
 */

export type V3 = [number, number, number];

export interface SDF {
  (x: number, y: number, z: number): number;
  near?: (x: number, y: number, z: number, r: number, band: number) => SDF;
}

export function near(s: SDF, x: number, y: number, z: number, r: number, band: number): SDF {
  return s.near ? s.near(x, y, z, r, band) : s;
}

// ---------------------------------------------------------------------------
// Volumes
// ---------------------------------------------------------------------------

/**
 * The basic volumes are kept as rows of numbers rather than closures: a blend
 * of many of them is then one tight loop, which is several times faster.
 */
interface Leaf extends SDF {
  row: Float64Array;
}

const ROW = 14;
const ELLIPSOID = 0;
const CONE = 1;
const BLADE = 2;

const FAR = 1e3;

/** Distance to one row, or FAR as soon as it is clear that it exceeds `limit`. */
function rowDistance(p: Float64Array, o: number, x: number, y: number, z: number, limit: number): number {
  const px = x - p[o + 1];
  const py = y - p[o + 2];
  const pz = z - p[o + 3];
  const kind = p[o];
  if (kind === ELLIPSOID) {
    const m = limit + p[o + 8];
    if (m < 0 || px * px + py * py + pz * pz > m * m) return FAR;
    // approximate ellipsoid distance (Quilez)
    const ux = px * p[o + 4];
    const uy = py * p[o + 5];
    const uz = pz * p[o + 6];
    const k0 = Math.sqrt(ux * ux + uy * uy + uz * uz);
    const vx = ux * p[o + 4];
    const vy = uy * p[o + 5];
    const vz = uz * p[o + 6];
    const k1 = Math.sqrt(vx * vx + vy * vy + vz * vz);
    return k1 < 1e-9 ? -p[o + 7] : (k0 * (k0 - 1)) / k1;
  }
  const bx = p[o + 4];
  const by = p[o + 5];
  const bz = p[o + 6];
  let t = (px * bx + py * by + pz * bz) * p[o + 7];
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - bx * t;
  const dy = py - by * t;
  const dz = pz - bz * t;
  const r = p[o + 8] + p[o + 9] * t;
  const dd = dx * dx + dy * dy + dz * dz;
  const m = limit + r;
  if (m < 0 || dd > m * m) return FAR;
  if (kind === CONE) return Math.sqrt(dd) - r;
  // blade: stretch space along the thin direction, then scale the distance back
  const nx = p[o + 10];
  const ny = p[o + 11];
  const nz = p[o + 12];
  const k = p[o + 13];
  const q = dx * nx + dy * ny + dz * nz;
  const e = q * (k - 1);
  const sx = dx + nx * e;
  const sy = dy + ny * e;
  const sz = dz + nz * e;
  const l = Math.sqrt(sx * sx + sy * sy + sz * sz);
  const thin = l > 1e-9 ? Math.abs(q * k) / l : 1;
  return (l - r) * (1 - thin * (1 - 1 / k));
}

function leaf(...values: number[]): Leaf {
  const row = new Float64Array(ROW);
  row.set(values);
  const f = ((x, y, z) => rowDistance(row, 0, x, y, z, Infinity)) as Leaf;
  f.row = row;
  return f;
}

export function sphere(c: V3, r: number): SDF {
  return leaf(CONE, ...c, 0, 0, 0, 0, r, 0);
}

export function ellipsoid(c: V3, r: V3): SDF {
  return leaf(ELLIPSOID, ...c, 1 / r[0], 1 / r[1], 1 / r[2], Math.min(...r), Math.max(...r));
}

/** Capsule from a to b whose radius goes from ra to rb. */
export function roundCone(a: V3, b: V3, ra: number, rb: number): SDF {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-9;
  return leaf(CONE, ...a, ...d, 1 / len2, ra, rb - ra);
}

/**
 * A flattened, tapering blade from a to b: hair locks, ears, fins, leaves.
 * `n` is the direction it is thin in, `flat` how much thinner (0..1).
 */
export function blade(a: V3, b: V3, ra: number, rb: number, n: V3, flat: number): SDF {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-9;
  const nl = Math.hypot(...n) || 1;
  return leaf(BLADE, ...a, ...d, 1 / len2, ra, rb - ra, n[0] / nl, n[1] / nl, n[2] / nl, 1 / flat);
}

/** Box with half sizes h and edges rounded by r. */
export function roundBox(c: V3, h: V3, r: number): SDF {
  return (x, y, z) => {
    const qx = Math.abs(x - c[0]) - h[0] + r;
    const qy = Math.abs(y - c[1]) - h[1] + r;
    const qz = Math.abs(z - c[2]) - h[2] + r;
    const ox = qx > 0 ? qx : 0;
    const oy = qy > 0 ? qy : 0;
    const oz = qz > 0 ? qz : 0;
    return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
}

/** Chain of round cones along a smooth curve, radius from radiusAt(t). */
export function tubeAlong(points: V3[], radiusAt: (t: number) => number, segments = 18): SDF {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    false,
    'centripetal'
  );
  curve.arcLengthDivisions = segments * 2;
  const parts: SDF[] = [];
  let prev = curve.getPointAt(0);
  for (let i = 1; i <= segments; i++) {
    const p = curve.getPointAt(i / segments);
    parts.push(
      roundCone([prev.x, prev.y, prev.z], [p.x, p.y, p.z], radiusAt((i - 1) / segments), radiusAt(i / segments))
    );
    prev = p;
  }
  return union(parts);
}

// ---------------------------------------------------------------------------
// Combining
// ---------------------------------------------------------------------------

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Blend of the basic volumes at offsets `use` of a shared table, and of any other shapes. */
function blend(k: number, rows: Float64Array, use: number[], rest: SDF[]): SDF {
  const f: SDF = (x, y, z) => {
    let d = FAR;
    for (let i = 0; i < use.length; i++) {
      const v = rowDistance(rows, use[i], x, y, z, d + k);
      if (v === FAR) continue;
      const h = k - Math.abs(d - v);
      if (v < d) d = v;
      if (h > 0) d -= (h * h * 0.25) / k;
    }
    for (let i = 0; i < rest.length; i++) d = smin(d, rest[i](x, y, z), k);
    return d;
  };
  f.near = (x, y, z, r, band) => {
    // keep what comes within `band` of zero in the ball, at least the closest part
    const limit = r + band + k;
    const kept: number[] = [];
    const others: SDF[] = [];
    let closest = -1;
    let other: SDF | null = null;
    let best = Infinity;
    for (let i = 0; i < use.length; i++) {
      const d = rowDistance(rows, use[i], x, y, z, Infinity);
      if (d <= limit) kept.push(use[i]);
      if (d < best) {
        best = d;
        closest = use[i];
      }
    }
    for (const p of rest) {
      const d = p(x, y, z);
      if (d <= limit) others.push(near(p, x, y, z, r, band + k));
      if (d < best) {
        best = d;
        other = p;
      }
    }
    if (!kept.length && !others.length) {
      if (other) others.push(other);
      else kept.push(closest);
    }
    return !kept.length && others.length === 1 ? others[0] : blend(k, rows, kept, others);
  };
  return f;
}

export function smoothUnion(k: number, parts: SDF[]): SDF {
  const isLeaf = (p: SDF): p is Leaf => 'row' in p;
  const leaves = parts.filter(isLeaf);
  const table = new Float64Array(leaves.length * ROW);
  leaves.forEach((p, i) => table.set(p.row, i * ROW));
  return blend(
    k,
    table,
    leaves.map((_, i) => i * ROW),
    parts.filter((p) => !isLeaf(p))
  );
}

/** Hard union. */
export const union = (parts: SDF[]): SDF => smoothUnion(1e-6, parts);

/** a minus b, with a soft edge of size k. */
export function smoothSubtract(a: SDF, b: SDF, k: number): SDF {
  const f: SDF = (x, y, z) => -smin(-a(x, y, z), b(x, y, z), k);
  f.near = (x, y, z, r, band) => {
    const an = near(a, x, y, z, r, band + k);
    // a cut that stays clear of the ball leaves no mark
    return b(x, y, z) > r + band + k ? an : smoothSubtract(an, near(b, x, y, z, r, band + k), k);
  };
  return f;
}

/** Left/right symmetry: sculpt the +x half only. */
export function mirrorX(s: SDF): SDF {
  const f: SDF = (x, y, z) => s(x < 0 ? -x : x, y, z);
  f.near = (x, y, z, r, band) => mirrorX(near(s, x < 0 ? -x : x, y, z, r, band));
  return f;
}

/** Fine relief added to the distance; `h` is positive where the surface sinks. */
export function relief(s: SDF, h: SDF): SDF {
  const f: SDF = (x, y, z) => {
    const d = s(x, y, z);
    return d > 0.03 || d < -0.03 ? d : d + h(x, y, z);
  };
  f.near = (x, y, z, r, band) => relief(near(s, x, y, z, r, band + 0.03), h);
  return f;
}

/** Moves and turns a part (a head, a wing) that was sculpted at the origin. */
export function placed(s: SDF, m: THREE.Matrix4): SDF {
  const e = m.clone().invert().elements;
  const f: SDF = (x, y, z) =>
    s(
      e[0] * x + e[4] * y + e[8] * z + e[12],
      e[1] * x + e[5] * y + e[9] * z + e[13],
      e[2] * x + e[6] * y + e[10] * z + e[14]
    );
  f.near = (x, y, z, r, band) =>
    s.near
      ? placed(
          s.near(
            e[0] * x + e[4] * y + e[8] * z + e[12],
            e[1] * x + e[5] * y + e[9] * z + e[13],
            e[2] * x + e[6] * y + e[10] * z + e[14],
            r,
            band
          ),
          m
        )
      : f;
  return f;
}

/** Slides a point towards `to` until it lies on the surface: for straps, piping and trim. */
export function onSurface(s: SDF, from: V3, to: V3): V3 {
  const p: V3 = [...from];
  for (let i = 0; i < 14; i++) {
    const d = s(...p);
    if (Math.abs(d) < 0.0008) break;
    const v = [to[0] - p[0], to[1] - p[1], to[2] - p[2]];
    const k = d / (Math.hypot(...v) || 1);
    for (let a = 0; a < 3; a++) p[a] += v[a] * k;
  }
  return p;
}

/**
 * A closed side profile in the (z, y) plane, extruded across x with a
 * half-width that may vary, and rounded edges of radius r. This is how
 * carved pieces such as a chess knight are made: cut the silhouette,
 * then round it off.
 */
export function profileExtrude(
  profile: Array<[number, number]>,
  halfWidth: (y: number, z: number) => number,
  r: number,
  samples = 96
): SDF {
  const curve = new THREE.CatmullRomCurve3(
    profile.map(([z, y]) => new THREE.Vector3(z, y, 0)),
    true,
    'centripetal'
  );
  const pts = curve.getSpacedPoints(samples).slice(0, samples);
  const n = pts.length;
  const vz = new Float64Array(n);
  const vy = new Float64Array(n);
  pts.forEach((p, i) => {
    vz[i] = p.x;
    vy[i] = p.y;
  });
  // signed distance to the polygon (Quilez), negative inside
  const poly = (pz: number, py: number) => {
    let d = (pz - vz[0]) ** 2 + (py - vy[0]) ** 2;
    let s = 1;
    for (let i = 0, j = n - 1; i < n; j = i, i++) {
      const ez = vz[j] - vz[i];
      const ey = vy[j] - vy[i];
      const wz = pz - vz[i];
      const wy = py - vy[i];
      let t = (wz * ez + wy * ey) / (ez * ez + ey * ey || 1e-12);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const bz = wz - ez * t;
      const by = wy - ey * t;
      const dd = bz * bz + by * by;
      if (dd < d) d = dd;
      const c1 = py >= vy[i];
      const c2 = py < vy[j];
      const c3 = ez * wy > ey * wz;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * Math.sqrt(d);
  };
  // the outline is the same for every x, so look it up in a small 2D table
  const box = new THREE.Box2().setFromPoints(pts.map((p) => new THREE.Vector2(p.x, p.y))).expandByScalar(0.03);
  const step = 0.0025;
  const tw = Math.ceil((box.max.x - box.min.x) / step) + 1;
  const th = Math.ceil((box.max.y - box.min.y) / step) + 1;
  const table = new Float32Array(tw * th);
  for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) table[j * tw + i] = poly(box.min.x + i * step, box.min.y + j * step);
  const look = (z: number, y: number) => {
    const cz = Math.min(Math.max(z, box.min.x), box.max.x - 1e-6);
    const cy = Math.min(Math.max(y, box.min.y), box.max.y - 1e-6);
    const u = (cz - box.min.x) / step;
    const v = (cy - box.min.y) / step;
    const i = Math.min(u | 0, tw - 2);
    const j = Math.min(v | 0, th - 2);
    const fu = u - i;
    const fv = v - j;
    const k = j * tw + i;
    const d =
      (table[k] * (1 - fu) + table[k + 1] * fu) * (1 - fv) + (table[k + tw] * (1 - fu) + table[k + tw + 1] * fu) * fv;
    return d + Math.hypot(z - cz, y - cy);
  };
  return (x, y, z) => {
    const wx = look(z, y) + r;
    const wy = Math.abs(x) - halfWidth(y, z) + r;
    const ox = wx > 0 ? wx : 0;
    const oy = wy > 0 ? wy : 0;
    return Math.min(Math.max(wx, wy), 0) + Math.sqrt(ox * ox + oy * oy) - r;
  };
}

// ---------------------------------------------------------------------------
// Meshing
// ---------------------------------------------------------------------------

/**
 * Colour of a surface point. `open` is 1 on exposed skin and falls to 0 in
 * creases: painters run a dark wash into the recesses of a miniature so that
 * it reads from across the table, and this is what the wash follows.
 */
export type ColorAt = (
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  open: number
) => THREE.Color;

/** Grid points per side of a big block and of the small blocks inside it. */
const BIG = 16;
const BLOCK = 4;

/**
 * Meshes the zero level of `sdf` inside [min, max] on a grid of `cell` sized
 * cells (surface nets: one vertex per crossed cell, pulled onto the surface).
 * Normals come from the distance field itself, so creases stay crisp.
 */
export function sculpt(sdf: SDF, min: V3, max: V3, cell: number, colorAt?: ColorAt): THREE.BufferGeometry {
  const ox = min[0] - cell;
  const oy = min[1] - cell;
  const oz = min[2] - cell;
  const nx = Math.ceil((max[0] - min[0]) / cell) + 3;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 3;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 3;
  const sy = nx;
  const sz = nx * ny;
  const field = new Float32Array(sz * nz);
  const vert = new Int32Array(sz * nz).fill(-1);
  const washR = cell * 2.2;
  // a distance field changes no faster than the distance moved, so a block
  // whose centre is further than this from the surface can't contain it
  const reach = (size: number) => (size / 2) * cell * Math.sqrt(3) * 1.15;
  // `f` for the surface itself, `wash` also good at a wash radius away from it
  const blocks: Array<{ x: number; y: number; z: number; f: SDF; wash: SDF }> = [];

  const visit = (f: SDF, x0: number, y0: number, z0: number, size: number) => {
    const x1 = Math.min(x0 + size, nx);
    const y1 = Math.min(y0 + size, ny);
    const z1 = Math.min(z0 + size, nz);
    if (x0 >= x1 || y0 >= y1 || z0 >= z1) return;
    const cx = ox + (x0 + size / 2) * cell;
    const cy = oy + (y0 + size / 2) * cell;
    const cz = oz + (z0 + size / 2) * cell;
    const d = f(cx, cy, cz);
    const far = Math.abs(d) > reach(size);
    if (!far && size > BLOCK) {
      const own = near(f, cx, cy, cz, reach(size) + washR, reach(BLOCK));
      for (let z = z0; z < z1; z += BLOCK)
        for (let y = y0; y < y1; y += BLOCK) for (let x = x0; x < x1; x += BLOCK) visit(own, x, y, z, BLOCK);
      return;
    }
    const wash = far || !colorAt ? f : near(f, cx, cy, cz, reach(size) + washR, washR);
    const own = far ? f : near(wash, cx, cy, cz, (size / 2 + 0.4) * cell * Math.sqrt(3), cell * 1.2);
    if (!far) blocks.push({ x: x0, y: y0, z: z0, f: own, wash });
    for (let k = z0; k < z1; k++) {
      for (let j = y0; j < y1; j++) {
        const row = k * sz + j * sy;
        if (far) field.fill(d, row + x0, row + x1);
        else for (let i = x0; i < x1; i++) field[row + i] = own(ox + i * cell, oy + j * cell, oz + k * cell);
      }
    }
  };
  for (let z = 0; z < nz; z += BIG)
    for (let y = 0; y < ny; y += BIG) for (let x = 0; x < nx; x += BIG) visit(sdf, x, y, z, BIG);

  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const e = cell * 0.4;
  const corner = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1];
  for (const b of blocks) {
    const f = b.f;
    const x1 = Math.min(b.x + BLOCK, nx - 1);
    const y1 = Math.min(b.y + BLOCK, ny - 1);
    const z1 = Math.min(b.z + BLOCK, nz - 1);
    for (let k = b.z; k < z1; k++) {
      for (let j = b.y; j < y1; j++) {
        for (let i = b.x; i < x1; i++) {
          const at = k * sz + j * sy + i;
          let mask = 0;
          for (let c = 0; c < 8; c++) if (field[at + corner[c]] < 0) mask |= 1 << c;
          if (mask === 0 || mask === 255) continue;
          // average of the points where the surface crosses the cell's edges
          let px = 0;
          let py = 0;
          let pz = 0;
          let n = 0;
          for (let c = 0; c < 8; c++) {
            for (let axis = 1; axis < 8; axis <<= 1) {
              const o = c | axis;
              if (o === c || ((mask >> c) & 1) === ((mask >> o) & 1)) continue;
              const a = field[at + corner[c]];
              const t = a / (a - field[at + corner[o]]);
              px += (c & 1) + (axis === 1 ? t : 0);
              py += ((c >> 1) & 1) + (axis === 2 ? t : 0);
              pz += ((c >> 2) & 1) + (axis === 4 ? t : 0);
              n++;
            }
          }
          let x = ox + (i + px / n) * cell;
          let y = oy + (j + py / n) * cell;
          let z = oz + (k + pz / n) * cell;
          // gradient from four samples on a tetrahedron
          const a = f(x + e, y - e, z - e);
          const g = f(x - e, y - e, z + e);
          const h = f(x - e, y + e, z - e);
          const q = f(x + e, y + e, z + e);
          let gx = a - g - h + q;
          let gy = -a - g + h + q;
          let gz = -a + g - h + q;
          const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
          gx /= l;
          gy /= l;
          gz /= l;
          const d = Math.max(-cell * 0.5, Math.min(cell * 0.5, (a + g + h + q) / 4));
          x -= gx * d;
          y -= gy * d;
          z -= gz * d;
          vert[at] = pos.length / 3;
          pos.push(x, y, z);
          nor.push(gx, gy, gz);
          if (colorAt) {
            const open = Math.min(1, Math.max(0, b.wash(x + gx * washR, y + gy * washR, z + gz * washR) / washR));
            const c = colorAt(x, y, z, gx, gy, gz, open);
            col.push(c.r, c.g, c.b);
          }
        }
      }
    }
  }

  const tri = (a: number, b: number, c: number, flip: boolean) => (flip ? idx.push(a, c, b) : idx.push(a, b, c));
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const len = (p: number, q: number) =>
      (pos[p * 3] - pos[q * 3]) ** 2 + (pos[p * 3 + 1] - pos[q * 3 + 1]) ** 2 + (pos[p * 3 + 2] - pos[q * 3 + 2]) ** 2;
    if (len(a, c) <= len(b, d)) {
      tri(a, b, c, flip);
      tri(a, c, d, flip);
    } else {
      tri(a, b, d, flip);
      tri(b, c, d, flip);
    }
  };
  for (const b of blocks) {
    for (let k = Math.max(1, b.z); k < Math.min(b.z + BLOCK, nz - 1); k++) {
      for (let j = Math.max(1, b.y); j < Math.min(b.y + BLOCK, ny - 1); j++) {
        for (let i = Math.max(1, b.x); i < Math.min(b.x + BLOCK, nx - 1); i++) {
          const at = k * sz + j * sy + i;
          const inside = field[at] < 0;
          if (inside !== field[at + 1] < 0) quad(vert[at - sy - sz], vert[at - sz], vert[at], vert[at - sy], !inside);
          if (inside !== field[at + sy] < 0) quad(vert[at - 1 - sz], vert[at - 1], vert[at], vert[at - sz], !inside);
          if (inside !== field[at + sz] < 0) quad(vert[at - 1 - sy], vert[at - sy], vert[at], vert[at - 1], !inside);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (colorAt) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}
