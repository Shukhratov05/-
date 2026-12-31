import * as THREE from 'three';
import { ellipsoid, mirrorX, roundCone, sculpt, smoothUnion, sphere, tubeAlong, type ColorAt, type V3 } from '../sdfSculpt';
import { boulder } from './bases';
import { coat } from './coat';
import { curve3, dice, gloss, gold, gradient, noise3, paint, phys, pose, ramp, rock, taperedTube, type Clay, type FigureDef } from './kit';

/**
 * A phoenix lifting off from a burnt rock. Every flight feather is its own
 * piece, laid in rows like a real wing: dark crimson coverts at the shoulder,
 * long primaries that burn out to gold at the tips.
 */

const FLAME = gradient([[0, '#5A0610'], [0.3, '#B3140E'], [0.6, '#E2480A'], [0.84, '#F79A1E'], [1, '#FFD35C']]);

/**
 * A feather along a curve: a thin lens in section, arched across, widest at
 * 60 % of its length. `heat` maps the length to the flame gradient.
 */
function feather(path: V3[], face: THREE.Vector3, width: number, heat: [number, number], rows = 9): THREE.BufferGeometry {
  const curve = curve3(path);
  const len = curve.getLength();
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  // section: -1..1 across the vane, front then back
  const across = [-1, -0.5, 0, 0.5, 1, 0.5, 0, -0.5];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    curve.getPointAt(t, p);
    const tan = curve.getTangentAt(t);
    side.crossVectors(face, tan).normalize();
    up.crossVectors(tan, side);
    const w = width * Math.max(0.04, (0.45 + 0.55 * ramp(0, 0.5, t)) * Math.sqrt(Math.max(0, 1 - ramp(0.62, 1.02, t))));
    const thick = Math.min(0.005, len * 0.03) * (1 - t * 0.7);
    across.forEach((a, k) => {
      const front = k <= 4 ? 1 : -1;
      const h = (1 - a * a) * w * 0.32 + front * thick * (1 - Math.abs(a)) + (Math.abs(a) < 0.1 ? front * 0.0014 : 0);
      v.copy(p).addScaledVector(side, a * w).addScaledVector(up, h);
      pos.push(v.x, v.y, v.z);
      n.copy(up).multiplyScalar(front).addScaledVector(side, a * 0.55);
      if (Math.abs(a) === 1) n.copy(side).multiplyScalar(a).addScaledVector(up, 0.8);
      n.normalize();
      nor.push(n.x, n.y, n.z);
      const c = FLAME(heat[0] + (heat[1] - heat[0]) * (t * 0.85 + 0.15 * a * a));
      const shade = (front > 0 ? 1 : 0.7) * (0.55 + 0.45 * ramp(0, 0.35, t)) * (Math.abs(a) === 0.5 ? 1 : 0.8);
      col.push(c.r * shade, c.g * shade, c.b * shade);
    });
  }
  const m = across.length;
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < m; k++) {
      const a = i * m + k;
      const b = i * m + ((k + 1) % m);
      idx.push(a, a + m, b, b, a + m, b + m);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

/** The +x wing, spread and raised; its front faces +Z. */
function wing(s: Clay): void {
  const front = new THREE.Vector3(0, 0, 1);
  const bone: V3[] = [[0, 0, 0], [0.075, 0.045, -0.012], [0.118, 0.118, -0.006]];
  const arm = curve3(bone);
  s.add('plumage', taperedTube(curve3([...bone, [0.15, 0.2, 0]]), (t) => 0.02 * (1 - t) + 0.005, 14, 8), [0, 0, 0], [0, 0, 0], 1, '#7A0B10');
  // a row of feathers rooted along the arm, fanning from `from` to `to` degrees
  const row = (n: number, t0: number, t1: number, from: number, to: number, l0: number, l1: number, w: number, z: number, heat: [number, number]) => {
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const root = arm.getPointAt(t0 + (t1 - t0) * k);
      const a = THREE.MathUtils.degToRad(from + (to - from) * k);
      const len = l0 + (l1 - l0) * k;
      const dx = Math.cos(a) * len;
      const dy = Math.sin(a) * len;
      const x = root.x;
      const y = root.y;
      const zz = root.z + z + i * 0.0007;
      s.add(
        'plumage',
        feather([[x, y, zz], [x + dx * 0.5, y + dy * 0.5, zz + 0.014], [x + dx + dy * 0.05, y + dy, zz - 0.02 * Math.sign(z || 1)]], front, w, heat)
      );
    }
  };
  row(7, 0.05, 0.8, -78, -14, 0.1, 0.155, 0.02, 0, [0.12, 0.85]); // secondaries
  row(8, 0.82, 1, -6, 68, 0.165, 0.2, 0.02, 0.002, [0.18, 1]); // primaries
  row(9, 0.08, 1, -74, 52, 0.06, 0.1, 0.017, 0.013, [0.05, 0.6]); // coverts, front
  row(8, 0.05, 1, -66, 62, 0.03, 0.055, 0.015, 0.02, [0, 0.32]); // lesser coverts
  row(8, 0.1, 1, -70, 55, 0.06, 0.09, 0.018, -0.012, [0.0, 0.45]); // coverts, back
}

const FIRE = gradient([[0, '#FFE27A'], [0.3, '#FFB321'], [0.6, '#F56A0C'], [1, '#C22408']]);

const HEAD: V3 = [-0.026, 0.452, 0.07];

const birdColor: ColorAt = (x, y, z, _nx, _ny, nz, open) => {
  // crimson back, breast glowing from orange to gold towards the throat
  const breast = ramp(-0.1, 0.7, nz) * ramp(0.16, 0.24, y);
  const c = FLAME(0.2 + 0.1 * noise3(x * 60, y * 60, z * 60) + breast * (0.36 + 0.24 * ramp(0.24, 0.36, y)) + 0.35 * ramp(0.41, 0.45, y));
  return c.multiplyScalar(0.28 + 0.72 * open);
};

export const phoenix: FigureDef = {
  materials: () => ({
    plumage: phys({ color: '#FFFFFF', roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4 }, { glow: 0.03 }),
    // unlit: the light is painted into the flames
    fire: new THREE.MeshBasicMaterial({ color: '#FFFFFF' }),
    rock: rock(),
    gold: gold(),
    gloss: gloss(),
  }),
  sculpt: (s) => {
    const rnd = dice(5);
    boulder(s, 0.17, 0.06, 8, ['#1B1614', '#4A3F38']);
    const torso = smoothUnion(0.03, [
      ellipsoid([0, 0.265, 0.02], [0.056, 0.075, 0.056]),
      ellipsoid([0, 0.215, -0.015], [0.045, 0.055, 0.055]),
      tubeAlong([[0, 0.3, 0.035], [0, 0.355, 0.058], [-0.004, 0.405, 0.048], [-0.018, 0.448, 0.058]], (t) => 0.045 - 0.022 * t, 8),
    ]);
    const thighs = mirrorX(roundCone([0.028, 0.215, 0.015], [0.036, 0.14, 0.03], 0.031, 0.013));
    const body = smoothUnion(0.02, [torso, thighs]);
    s.add(
      'plumage',
      sculpt(
        smoothUnion(0.004, [
          body,
          smoothUnion(0.012, [sphere(HEAD, 0.031), ellipsoid([HEAD[0] - 0.014, HEAD[1] - 0.002, HEAD[2] + 0.018], [0.02, 0.019, 0.02])]),
          ...coat(body, [[0, 0.17, 0], [0, 0.26, 0.02], [0, 0.34, 0.045], [-0.01, 0.42, 0.05]], 7, 10, 0.045, 0.0155, 0.34, rnd),
        ]),
        [-0.09, 0.11, -0.09],
        [0.09, 0.5, 0.12],
        0.0066,
        birdColor
      )
    );
    // beak: a hooked cone, turned with the head
    s.inside(pose(HEAD, 8, -38), () => {
      s.add('gold', taperedTube(curve3([[0, 0.004, 0.022], [0, 0.004, 0.05], [0, -0.012, 0.07]]), (t) => 0.0135 * (1 - t) + 0.001, 12, 10));
      for (const x of [-1, 1]) s.add('gloss', new THREE.SphereGeometry(0.0072, 12, 10), [x * 0.0245, 0.009, 0.019], [0, 0, 0], 1, '#080404');
    });
    // crest plumes, swept back
    for (let i = 0; i < 5; i++) {
      const a = -1.05 + i * 0.32;
      const l = 0.115 - Math.abs(i - 1.5) * 0.014;
      const c = Math.sin(a) * l;
      const u = -Math.cos(a) * l;
      s.inside(pose([HEAD[0], HEAD[1] + 0.018, HEAD[2] - 0.004], 0, -38), () =>
        s.add('plumage', feather([[0, 0, 0], [0, -u * 0.55, c * 0.45 - 0.01], [0, -u * 0.9, c - 0.012]], new THREE.Vector3(1, 0, 0), 0.0105, [0.45, 1.05], 7))
      );
    }
    // shanks and talons gripping the rock
    for (const x of [-1, 1]) {
      s.add('gold', taperedTube(curve3([[x * 0.036, 0.145, 0.03], [x * 0.04, 0.1, 0.02], [x * 0.042, 0.066, 0.03]]), () => 0.0085, 8, 8));
      for (const a of [-0.55, 0, 0.55, Math.PI]) {
        const dx = Math.sin(a) * 0.036;
        const dz = Math.cos(a) * 0.036;
        s.add('gold', taperedTube(curve3([[x * 0.042, 0.07, 0.03], [x * 0.042 + dx * 0.7, 0.073, 0.03 + dz * 0.7], [x * 0.042 + dx, 0.058, 0.03 + dz]]), (t) => 0.008 - 0.0055 * t, 6, 6));
      }
    }
    for (const side of [1, -1]) {
      s.inside(new THREE.Matrix4().makeScale(side, 1, 1).multiply(pose([0.036, 0.315, -0.005], -4, 12, 0, 1.12)), () => wing(s));
    }
    // tail plumes pour over the back of the rock and curl up at the ends
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.36;
      const r = 0.225 - Math.abs(i) * 0.008;
      const sx = Math.sin(a);
      const cz = -Math.cos(a);
      s.add(
        'plumage',
        feather(
          [
            [sx * 0.015, 0.2, -0.05],
            [sx * 0.09, 0.19, cz * 0.1],
            [sx * r * 0.86, 0.09, cz * r * 0.84],
            [sx * r * 1.05, 0.035 + Math.abs(i) * 0.01, cz * r * 1.05],
            [sx * r * 1.12, 0.07 + Math.abs(i) * 0.012, cz * r * 1.12],
          ],
          new THREE.Vector3(sx * 0.6, 1, cz * 0.6),
          0.026,
          [0.1, 1],
          14
        )
      );
    }
    // tongues of flame licking up around the rock, yellow at the heart
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2 + rnd() * 0.25;
      const h = (i % 3 === 0 ? 0.13 : i % 3 === 1 ? 0.075 : 0.1) + rnd() * 0.02;
      const r = 0.172 - (i % 2) * 0.012;
      const p = (k: number, d: number, y: number): V3 => [Math.sin(a + d) * r * k, y, Math.cos(a + d) * r * k];
      const tongue = taperedTube(
        curve3([p(1, 0, -0.014), p(1.09, 0.16, h * 0.35), p(1, 0.02, h * 0.7), p(1.02, 0.2, h)]),
        (t) => 0.027 * Math.sin(Math.PI * (0.3 + 0.7 * t)) ** 1.2 + 0.0006,
        12,
        8
      );
      s.add(
        'fire',
        paint(tongue, (x, y, z, nx, _ny, nz) => {
          const facing = (nx * x + nz * z) / Math.hypot(x, z);
          return FIRE(y / h + 0.3 * (1 - facing) - 0.1);
        })
      );
    }
  },
};
