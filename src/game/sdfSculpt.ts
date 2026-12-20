import * as THREE from 'three';
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js';

/**
 * Tiny signed-distance "clay" kit: blend spheres, ellipsoids and round cones
 * with smooth unions, then turn the result into a mesh with marching cubes.
 * Used for organic token shapes (animals) that primitives can't do well.
 */

export type SDF = (x: number, y: number, z: number) => number;
export type V3 = [number, number, number];

export function sphere(c: V3, r: number): SDF {
  return (x, y, z) => {
    const dx = x - c[0];
    const dy = y - c[1];
    const dz = z - c[2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
  };
}

/** Approximate ellipsoid distance (Quilez). */
export function ellipsoid(c: V3, r: V3): SDF {
  return (x, y, z) => {
    const px = (x - c[0]) / r[0];
    const py = (y - c[1]) / r[1];
    const pz = (z - c[2]) / r[2];
    const k0 = Math.sqrt(px * px + py * py + pz * pz);
    const qx = px / r[0];
    const qy = py / r[1];
    const qz = pz / r[2];
    const k1 = Math.sqrt(qx * qx + qy * qy + qz * qz);
    return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
  };
}

/** Capsule from a to b whose radius goes from ra to rb. */
export function roundCone(a: V3, b: V3, ra: number, rb: number): SDF {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const len2 = bx * bx + by * by + bz * bz || 1e-9;
  return (x, y, z) => {
    const px = x - a[0];
    const py = y - a[1];
    const pz = z - a[2];
    let t = (px * bx + py * by + pz * bz) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = px - bx * t;
    const dy = py - by * t;
    const dz = pz - bz * t;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t);
  };
}

/** Chain of round cones along a smooth curve, radius from radiusAt(t). */
export function tubeAlong(points: V3[], radiusAt: (t: number) => number, segments = 18): SDF {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    false,
    'centripetal'
  );
  const parts: SDF[] = [];
  let prev = curve.getPointAt(0);
  for (let i = 1; i <= segments; i++) {
    const t0 = (i - 1) / segments;
    const t1 = i / segments;
    const p = curve.getPointAt(t1);
    parts.push(roundCone([prev.x, prev.y, prev.z], [p.x, p.y, p.z], radiusAt(t0), radiusAt(t1)));
    prev = p;
  }
  return union(parts);
}

export function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

export function union(parts: SDF[]): SDF {
  return (x, y, z) => {
    let d = parts[0](x, y, z);
    for (let i = 1; i < parts.length; i++) {
      const v = parts[i](x, y, z);
      if (v < d) d = v;
    }
    return d;
  };
}

export function smoothUnion(k: number, parts: SDF[]): SDF {
  return (x, y, z) => {
    let d = parts[0](x, y, z);
    for (let i = 1; i < parts.length; i++) d = smin(d, parts[i](x, y, z), k);
    return d;
  };
}

/** a minus b, with a soft edge of size k. */
export function smoothSubtract(a: SDF, b: SDF, k: number): SDF {
  return (x, y, z) => -smin(-a(x, y, z), b(x, y, z), k);
}

export type ColorAt = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => THREE.Color;

/**
 * Polygonizes the zero level of `sdf` inside the box [min, max] (made cubic)
 * on a res^3 grid. With `colorAt`, also paints a per-vertex 'color' attribute.
 */
export function polygonize(sdf: SDF, min: V3, max: V3, res = 64, colorAt?: ColorAt): THREE.BufferGeometry {
  const cx = (min[0] + max[0]) / 2;
  const cy = (min[1] + max[1]) / 2;
  const cz = (min[2] + max[2]) / 2;
  // a little padding so the surface never touches the skipped border cells
  const ext = (Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2) * (res / (res - 4));

  const mc = new MarchingCubes(res, new THREE.MeshBasicMaterial(), false, false, 50000);
  mc.isolation = 0;
  const size = res;
  const half = size / 2;
  const field = mc.field as Float32Array;
  const cell = ext / half;
  const world = (i: number, c: number) => c + ((i - half) / half) * ext;

  // Coarse pass every STRIDE cells. A distance field changes no faster than
  // the distance moved, so far from the surface the coarse value is enough;
  // only the thin shell near the surface is evaluated exactly.
  const STRIDE = 3;
  const cs = Math.ceil(size / STRIDE) + 1;
  const coarse = new Float32Array(cs * cs * cs);
  for (let z = 0; z < cs; z++) {
    const wz = world(z * STRIDE, cz);
    for (let y = 0; y < cs; y++) {
      const wy = world(y * STRIDE, cy);
      for (let x = 0; x < cs; x++) {
        coarse[(z * cs + y) * cs + x] = sdf(world(x * STRIDE, cx), wy, wz);
      }
    }
  }
  const band = STRIDE * cell * 1.8;
  for (let z = 0; z < size; z++) {
    const wz = world(z, cz);
    const zc = Math.round(z / STRIDE);
    for (let y = 0; y < size; y++) {
      const wy = world(y, cy);
      const yc = Math.round(y / STRIDE);
      const row = z * size * size + y * size;
      for (let x = 0; x < size; x++) {
        const approx = coarse[(zc * cs + yc) * cs + Math.round(x / STRIDE)];
        field[row + x] = Math.abs(approx) > band ? -approx : -sdf(world(x, cx), wy, wz);
      }
    }
  }
  mc.update();

  const count = (mc as unknown as { count: number }).count;
  const srcPos = mc.geometry.getAttribute('position') as THREE.BufferAttribute;
  const srcNor = mc.geometry.getAttribute('normal') as THREE.BufferAttribute;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const col = colorAt ? new Float32Array(count * 3) : null;
  for (let i = 0; i < count; i++) {
    pos[i * 3] = cx + srcPos.getX(i) * ext;
    pos[i * 3 + 1] = cy + srcPos.getY(i) * ext;
    pos[i * 3 + 2] = cz + srcPos.getZ(i) * ext;
    const nx = srcNor.getX(i);
    const ny = srcNor.getY(i);
    const nz = srcNor.getZ(i);
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nor[i * 3] = nx / l;
    nor[i * 3 + 1] = ny / l;
    nor[i * 3 + 2] = nz / l;
    if (col && colorAt) {
      const c = colorAt(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], nx / l, ny / l, nz / l);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
  }
  mc.geometry.dispose();
  (mc.material as THREE.Material).dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

const sculptCache = new Map<string, THREE.BufferGeometry>();

/** Sculpts once per key; later calls share the geometry (marked shared for disposal). */
export function cachedSculpt(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let geo = sculptCache.get(key);
  if (!geo) {
    geo = make();
    sculptCache.set(key, geo);
  }
  return geo;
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
  let z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    z0 = Math.min(z0, vz[i]);
    z1 = Math.max(z1, vz[i]);
    y0 = Math.min(y0, vy[i]);
    y1 = Math.max(y1, vy[i]);
  }
  return (x, y, z) => {
    const hw = halfWidth(y, z);
    // far outside the profile's box: the box distance is a safe lower bound
    const bz = Math.max(z0 - z, z - z1, 0);
    const bb = Math.max(y0 - y, y - y1, 0);
    const box = Math.sqrt(bz * bz + bb * bb);
    if (box > 0.02) return Math.max(box, Math.abs(x) - hw);
    const wx = poly(z, y) + r;
    const wy = Math.abs(x) - hw + r;
    const ox = wx > 0 ? wx : 0;
    const oy = wy > 0 ? wy : 0;
    return Math.min(Math.max(wx, wy), 0) + Math.sqrt(ox * ox + oy * oy) - r;
  };
}
