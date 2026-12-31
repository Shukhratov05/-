import * as THREE from 'three';
import {
  blade,
  ellipsoid,
  mirrorX,
  placed,
  relief,
  roundCone,
  sculpt,
  smoothSubtract,
  smoothUnion,
  tubeAlong,
  type ColorAt,
  type SDF,
  type V3,
} from '../sdfSculpt';
import { boulder } from './bases';
import { C, curve3, gloss, gold, gradient, noise3, paint, phys, pose, ramp, rock, surface, taperedTube, type Clay, type FigureDef } from './kit';

/**
 * Imperial dragon, seated on its rock with wings half open: emerald scales,
 * gold belly plates, blood-red membranes. The crossed shapes of wings, horned
 * head and coiled tail are what reads from across the table.
 */

const TOP = 0.052;
const HEAD = pose([-0.012, 0.428, 0.088], 14, -34, 0, 1.12);
const HEAD_INV = HEAD.clone().invert();

const NECK: V3[] = [[0, 0.2, 0.005], [0, 0.28, 0.045], [0.004, 0.35, 0.03], [0.002, 0.405, 0.035], [-0.012, 0.428, 0.075]];
const BACK: V3[] = [[0, 0.06, -0.125], [0, 0.13, -0.09], [0, 0.21, -0.045], [0, 0.285, -0.012], [0.004, 0.35, -0.004], [0.002, 0.41, 0.012]];
const TAIL: V3[] = [
  [0, 0.06, -0.1],
  [0.075, 0.035, -0.15],
  [0.16, 0.03, -0.085],
  [0.182, 0.028, 0.02],
  [0.13, 0.028, 0.12],
  [0.04, 0.032, 0.165],
  [-0.04, 0.052, 0.17],
];
const tailR = (t: number) => 0.043 * (1 - t) ** 0.8 + 0.007;

function head(): SDF {
  const d: SDF = mirrorX(
    smoothUnion(0.012, [
      ellipsoid([0, 0, 0], [0.037, 0.034, 0.046]),
      ellipsoid([0.024, -0.008, 0.002], [0.02, 0.024, 0.03]),
      roundCone([0, -0.002, 0.03], [0, -0.004, 0.098], 0.025, 0.0175),
      ellipsoid([0.0105, 0.005, 0.107], [0.011, 0.012, 0.014]), // nostrils
      roundCone([0.017, 0.024, 0.01], [0.021, 0.017, 0.046], 0.011, 0.007), // brow ridge
      roundCone([0, -0.026, 0.0], [0, -0.05, 0.082], 0.02, 0.0105), // open jaw
      // frill behind the cheeks
      blade([0.026, 0.004, -0.02], [0.062, 0.022, -0.07], 0.014, 0.002, [0.4, 1, 0], 0.5),
      blade([0.028, -0.012, -0.016], [0.064, -0.018, -0.062], 0.013, 0.002, [0.4, 1, 0], 0.5),
      blade([0.022, -0.028, -0.012], [0.05, -0.05, -0.048], 0.011, 0.002, [0.4, 1, 0], 0.5),
      blade([0.004, -0.06, 0.07], [0.006, -0.086, 0.066], 0.008, 0.0015, [1, 0, 0], 0.7), // beard
    ])
  );
  return smoothSubtract(d, mirrorX(ellipsoid([0.028, 0.012, 0.034], [0.009, 0.0065, 0.012])), 0.005);
}

function body(): SDF {
  const legs = mirrorX(
    smoothUnion(0.014, [
      ellipsoid([0.075, 0.085, -0.05], [0.04, 0.068, 0.07]),
      roundCone([0.088, 0.045, -0.075], [0.088, 0.02, 0.02], 0.022, 0.017),
      ...[-0.016, 0, 0.016].map((x) => roundCone([0.088 + x * 0.6, 0.016, 0.015], [0.088 + x * 1.5, 0.008, 0.055], 0.012, 0.007)),
      roundCone([0.06, 0.21, 0.02], [0.074, 0.125, 0.055], 0.032, 0.022),
      roundCone([0.074, 0.125, 0.055], [0.058, 0.025, 0.09], 0.022, 0.016),
      ...[-0.016, 0, 0.016].map((x) => roundCone([0.058 + x * 0.6, 0.016, 0.092], [0.058 + x * 1.5, 0.008, 0.128], 0.012, 0.007)),
    ])
  );
  const trunk = smoothUnion(0.03, [
    ellipsoid([0, 0.09, -0.065], [0.075, 0.08, 0.08]),
    roundCone([0, 0.115, -0.04], [0, 0.215, 0.012], 0.072, 0.062),
    tubeAlong(NECK, (t) => 0.056 - 0.025 * t, 10),
  ]);
  // heavy belly plates, from the throat down to the haunches
  const plates: SDF = (x, y, z) => {
    if (Math.abs(x) > 0.055 || y > 0.42) return 0;
    const front = ramp(0.042, 0.034, Math.abs(x)) * ramp(0.02, 0.045, z - (y > 0.3 ? 0.012 : 0));
    const f = (y - Math.abs(x) * 0.35) * 42;
    return front * 0.0075 * (f - Math.floor(f)) ** 2;
  };
  return smoothUnion(0.006, [
    relief(smoothUnion(0.018, [trunk, legs, tubeAlong(TAIL, tailR, 22)]), plates),
    placed(head(), HEAD),
  ]);
}

const GREEN = C('#2DB372');
const DEEP = C('#0A3D2A');
const GOLD = C('#E9B64C');
const MOUTH = C('#8E1C1C');
const NIGHT = C('#04150E');

const dragonColor: ColorAt = (() => {
  const c = new THREE.Color();
  const h = new THREE.Vector3();
  return (x, y, z, _nx, ny, nz, open) => {
    c.copy(GREEN).lerp(DEEP, 0.4 * noise3(x * 26, y * 26, z * 26));
    h.set(x, y, z).applyMatrix4(HEAD_INV);
    if (h.length() < 0.055 || (h.z > 0.02 && Math.hypot(h.x, h.y + 0.02) < 0.07)) {
      c.lerp(GOLD, ramp(-0.028, -0.04, h.y + h.z * 0.1) * 0.9);
      c.lerp(GOLD, ramp(0.03, 0.05, Math.abs(h.x)) * ramp(-0.02, -0.05, h.z) * 0.8);
      c.lerp(MOUTH, ramp(0.7, 0.4, open) * ramp(0.02, 0.035, h.z) * ramp(-0.005, -0.015, h.y));
    } else {
      const belly = ramp(0.044, 0.036, Math.abs(x)) * ramp(0.15, 0.5, nz) * ramp(0.05, 0.09, y) * ramp(0.02, 0.04, z);
      const under = ramp(-0.25, -0.6, ny) * ramp(0.07, 0.05, y);
      c.lerp(GOLD, Math.max(belly, under));
    }
    return c.lerp(NIGHT, (1 - open) * 0.85);
  };
})();

/** The +x wing: four finger bones with a membrane slung between them. */
function wing(s: Clay): void {
  const wrist = new THREE.Vector3(0.105, 0.155, -0.035);
  const root = new THREE.Vector3(0, -0.045, -0.03);
  const tips = [
    [0.2, 0.27, -0.05],
    [0.245, 0.155, -0.045],
    [0.225, 0.045, -0.05],
    [0.145, -0.035, -0.055],
  ].map((p) => new THREE.Vector3(...(p as V3)));
  const edges = [...tips.map((t) => [wrist, t] as const), [new THREE.Vector3(0.02, 0.01, -0.01), root] as const];
  const at = (k: number, t: number, out: THREE.Vector3) => {
    // finger k, bowed towards the front
    const [a, b] = edges[k];
    return out.lerpVectors(a, b, t).add(new THREE.Vector3(0, 0, Math.sin(Math.PI * t) * 0.022));
  };
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const skin = gradient([[0, '#5C0D12'], [0.55, '#A81F1B'], [1, '#D9512A']]);
  for (let k = 0; k + 1 < edges.length; k++) {
    const panel = surface(8, 8, (u, v) => {
      const sag = 4 * u * (1 - u);
      const t = v * (1 - 0.2 * sag); // scalloped trailing edge
      at(k, t, p);
      at(k + 1, t, q);
      p.lerp(q, u);
      return [p.x, p.y, p.z - sag * 0.016 * v];
    });
    // thin skin glows red towards the edge and darkens where it meets the bones
    s.add('membrane', paint(panel, (x, y, z) => skin(p.set(x, y, z).distanceTo(wrist) / 0.16).multiplyScalar(0.72 + 0.28 * noise3(x * 40, y * 40, 0))));
  }

  const bone = (points: V3[], r0: number, r1: number) =>
    s.add('scales', taperedTube(curve3(points), (t) => r0 + (r1 - r0) * t, 12, 8), [0, 0, 0], [0, 0, 0], 1, '#1E8F58');
  bone([[-0.02, -0.03, 0], [0.055, 0.03, -0.012], wrist.toArray()], 0.024, 0.013);
  for (let k = 0; k < tips.length; k++) {
    const pts = [0, 0.33, 0.66, 1].map((t) => at(k, t, new THREE.Vector3()).toArray() as V3);
    bone(pts, 0.0105, 0.003);
  }
  s.add('horn', taperedTube(curve3([wrist.toArray(), [0.098, 0.185, -0.022], [0.112, 0.205, -0.012]]), (t) => 0.0085 * (1 - t) + 0.001, 8, 8), [0, 0, 0], [0, 0, 0], 1, '#E9D9B0');
}

export const dragon: FigureDef = {
  materials: () => ({
    scales: phys({ color: '#FFFFFF', roughness: 0.36, metalness: 0.15, clearcoat: 0.5, clearcoatRoughness: 0.25 }, { kind: 'cells', scale: 105, bump: 0.0026 }),
    membrane: phys({ color: '#FFFFFF', roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4, side: THREE.DoubleSide }),
    horn: phys({ color: '#FFFFFF', roughness: 0.35, clearcoat: 0.5 }),
    rock: rock(),
    gold: gold(),
    gloss: gloss(),
  }),
  sculpt: (s) => {
    boulder(s, 0.2, TOP, 6, ['#2E2B2A', '#6A625B']);
    s.inside(pose([0, TOP - 0.004, 0]), () => {
      s.add('scales', sculpt(body(), [-0.12, -0.012, -0.21], [0.215, 0.5, 0.225], 0.0074, dragonColor));
      // red spikes down the neck, back and tail, leaning backwards
      const spike = new THREE.ConeGeometry(0.012, 0.042, 6);
      spike.translate(0, 0.014, 0);
      const spikes = (path: V3[], n: number, up: V3, lift: (t: number) => number, size: (t: number) => number) => {
        const curve = curve3(path);
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          const along = curve.getTangentAt(t);
          const out = new THREE.Vector3(...up);
          out.addScaledVector(along, -out.dot(along)).normalize();
          const at = curve.getPointAt(t).addScaledVector(out, lift(t));
          const lean = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out.addScaledVector(along, -0.35).normalize());
          s.put('horn', spike, new THREE.Matrix4().compose(at, lean, new THREE.Vector3().setScalar(size(t))), '#B4231C');
        }
      };
      spikes(BACK, 9, [0, 0.25, -1], () => 0, (t) => 0.95 - 0.35 * Math.abs(t - 0.4));
      spikes(TAIL, 12, [0, 1, 0], (t) => tailR(t) - 0.004, (t) => 0.9 - 0.45 * t);
      // arrow tip of the tail
      const end = curve3(TAIL).getPointAt(1);
      s.add('horn', new THREE.OctahedronGeometry(0.03, 0), [end.x - 0.016, end.y + 0.01, end.z], [0, 0, -0.35], [1.1, 0.35, 0.8], '#B4231C');
      s.inside(HEAD, () => {
        for (const x of [-1, 1]) {
          s.add('horn', taperedTube(curve3([[x * 0.018, 0.024, -0.012], [x * 0.032, 0.056, -0.046], [x * 0.042, 0.066, -0.09], [x * 0.036, 0.094, -0.122]]), (t) => 0.0135 * (1 - t) + 0.0015, 14, 8), [0, 0, 0], [0, 0, 0], 1, '#D8B67A');
          s.add('horn', taperedTube(curve3([[x * 0.026, 0.012, -0.022], [x * 0.05, 0.022, -0.05], [x * 0.062, 0.042, -0.07]]), (t) => 0.008 * (1 - t) + 0.001, 10, 7), [0, 0, 0], [0, 0, 0], 1, '#D8B67A');
          s.add('gold', taperedTube(curve3([[x * 0.013, 0.0, 0.11], [x * 0.045, -0.006, 0.118], [x * 0.066, -0.036, 0.094]]), (t) => 0.0042 * (1 - t) + 0.001, 12, 6));
          s.add('gloss', new THREE.SphereGeometry(0.0085, 12, 10), [x * 0.0245, 0.0115, 0.034], [0, 0, 0], 1, '#FFB81C');
          s.add('gloss', new THREE.SphereGeometry(0.0045, 10, 8), [x * 0.029, 0.0118, 0.0385], [0, 0, 0], [0.6, 1.4, 0.8], '#050505');
          for (const [z, l] of [[0.1, 0.017], [0.078, 0.012]] as const) {
            s.add('horn', new THREE.ConeGeometry(0.0042, l, 6), [x * 0.012, -0.022, z], [Math.PI, 0, 0], 1, '#F6EDD6');
            s.add('horn', new THREE.ConeGeometry(0.0036, l * 0.8, 6), [x * 0.0065, -0.035, z - 0.018], [0, 0, 0], 1, '#F6EDD6');
          }
        }
      });
      for (const side of [1, -1]) {
        s.inside(new THREE.Matrix4().makeScale(side, 1, 1).multiply(pose([0.035, 0.235, -0.035], 4, 14, 0, 1.14)), () => wing(s));
      }
      // claws
      for (const x of [-1, 1]) {
        for (const k of [-0.016, 0, 0.016]) {
          s.add('horn', new THREE.ConeGeometry(0.0062, 0.022, 7), [x * (0.058 + k * 1.6), 0.008, 0.137], [Math.PI / 2 + 0.3, 0, 0], 1, '#EBDDB8');
          s.add('horn', new THREE.ConeGeometry(0.0062, 0.022, 7), [x * (0.088 + k * 1.6), 0.008, 0.064], [Math.PI / 2 + 0.3, 0, 0], 1, '#EBDDB8');
        }
      }
    });
  },
};
