import * as THREE from 'three';
import {
  blade,
  ellipsoid,
  mirrorX,
  onSurface,
  profileExtrude,
  roundCone,
  sculpt,
  smoothSubtract,
  smoothUnion,
  tubeAlong,
  union,
  type ColorAt,
  type SDF,
  type V3,
} from '../sdfSculpt';
import { C, curve3, gloss, gold, phys, ramp, smoothLathe, taperedTube, type FigureDef } from './kit';

/**
 * Chess knight carved from white marble: arched neck, dished Arabian face,
 * a mane cut in heavy locks and a gilded bridle that keeps the head readable
 * when the piece is no bigger than a pea.
 */

/** Side silhouette in (z, y); +z is where the horse looks. */
const PROFILE: Array<[number, number]> = [
  [-0.094, 0.05],
  [-0.108, 0.11],
  [-0.118, 0.18],
  [-0.114, 0.255],
  [-0.096, 0.325],
  [-0.064, 0.388],
  [-0.022, 0.432],
  [0.022, 0.451],
  [0.062, 0.446],
  [0.094, 0.414],
  [0.116, 0.37],
  [0.138, 0.318],
  [0.164, 0.268],
  [0.188, 0.232],
  [0.193, 0.208],
  [0.18, 0.19],
  [0.158, 0.182],
  [0.138, 0.19],
  [0.118, 0.218],
  [0.086, 0.25],
  [0.052, 0.262],
  [0.036, 0.236],
  [0.046, 0.186],
  [0.072, 0.13],
  [0.088, 0.09],
  [0.084, 0.05],
];

/** Lock of mane falling from the crest over the side of the neck in a slow S. */
function maneLock(z: number, y: number, len: number, i: number): SDF {
  const out = 0.058 + 0.008 * (i % 2);
  const mid: V3 = [out, y - len * 0.36, z + len * (0.12 + 0.05 * (i % 2))];
  const tip: V3 = [out - 0.004, y - len * 0.92, z + len * (0.02 + 0.09 * (i % 3))];
  return smoothUnion(0.008, [
    blade([0.004, y + 0.008, z], mid, 0.02, 0.0185, [1, 0.5, 0], 0.62),
    blade(mid, tip, 0.0185, 0.002, [1, 0, 0.1], 0.62),
  ]);
}

/** The finished horse, and its bare neck and head without the hair. */
function horse(): { horse: SDF; bare: SDF } {
  const half = (y: number, z: number) => {
    // slim muzzle, broad forehead, neck swelling towards the chest
    const muzzle = ramp(0.09, 0.17, z);
    const neck = 0.05 + 0.022 * ramp(0.24, 0.07, y) - 0.012 * ramp(0.36, 0.45, y);
    return neck * (1 - muzzle) + 0.028 * muzzle;
  };
  const crest = curve3([[0, 0.452, 0.03], [0, 0.43, -0.024], [0, 0.382, -0.068], [0, 0.32, -0.098], [0, 0.25, -0.112], [0, 0.17, -0.114]]);
  const mane: SDF[] = [];
  for (let i = 0; i < 11; i++) {
    const p = crest.getPointAt(i / 10);
    mane.push(maneLock(p.z, p.y, 0.105 + 0.05 * Math.sin((i / 10) * Math.PI), i));
  }
  const head = mirrorX(
    smoothUnion(0.016, [
      ellipsoid([0.012, 0.305, 0.066], [0.045, 0.05, 0.047]), // jowl
      ellipsoid([0.032, 0.384, 0.088], [0.017, 0.012, 0.026]), // brow
      roundCone([0.034, 0.345, 0.094], [0.02, 0.262, 0.15], 0.009, 0.006), // cheekbone
      ellipsoid([0.02, 0.224, 0.176], [0.015, 0.018, 0.018]), // nostril flare
      ellipsoid([0.008, 0.196, 0.156], [0.018, 0.013, 0.02]), // chin and lip
    ])
  );
  const ear = smoothSubtract(
    blade([0.026, 0.436, 0.045], [0.034, 0.522, 0.052], 0.0205, 0.003, [0.3, 0, 1], 0.6),
    blade([0.029, 0.45, 0.062], [0.035, 0.503, 0.062], 0.0105, 0.002, [0.3, 0, 1], 0.7),
    0.005
  );
  const forelock = union([
    blade([0.004, 0.452, 0.056], [0.012, 0.392, 0.115], 0.014, 0.002, [0, 0.4, 1], 0.6),
    blade([-0.006, 0.452, 0.056], [-0.014, 0.405, 0.108], 0.012, 0.002, [0, 0.4, 1], 0.6),
  ]);
  const carved = smoothUnion(0.02, [profileExtrude(PROFILE, half, 0.03, 80), head, ellipsoid([0, 0.05, -0.012], [0.09, 0.034, 0.105])]);
  let d = smoothUnion(0.0045, [carved, mirrorX(union([ear, ...mane])), forelock, tubeAlong(crest.points.map((p) => [0, p.y + 0.002, p.z - 0.002] as V3), () => 0.029, 10)]);
  const cuts: Array<[SDF, number]> = [
    [mirrorX(ellipsoid([0.045, 0.367, 0.098], [0.012, 0.011, 0.015])), 0.006],
    [mirrorX(ellipsoid([0.032, 0.228, 0.186], [0.011, 0.01, 0.0065])), 0.004],
    [mirrorX(roundCone([0.03, 0.207, 0.2], [0.034, 0.224, 0.142], 0.0035, 0.0025)), 0.003], // mouth
    [mirrorX(roundCone([0.056, 0.262, 0.036], [0.05, 0.35, 0.03], 0.004, 0.003)), 0.012], // behind the jaw
  ];
  for (const [cut, k] of cuts) d = smoothSubtract(d, cut, k);
  return { horse: d, bare: union([carved, mirrorX(ear)]) };
}

const MARBLE = C('#E6DDCE');
const WASH = C('#4F3F33');
const MANE = C('#3B3836');

/** White marble with the hair inlaid in dark stone, the recesses toned with age. */
function marbleColor(bare: SDF): ColorAt {
  const c = new THREE.Color();
  return (x, y, z, _nx, _ny, _nz, open) =>
    c.copy(MARBLE).lerp(MANE, ramp(0.0008, 0.0025, bare(x, y, z))).lerp(WASH, (1 - open) * 0.95);
}

export const knight: FigureDef = {
  materials: () => ({
    marble: phys(
      { color: '#FFFFFF', roughness: 0.34, clearcoat: 0.45, clearcoatRoughness: 0.15 },
      { veins: { color: '#B5AFA5', freq: 7, warp: 6, width: 0.035 }, tint: 0.04, tintScale: 9 }
    ),
    nero: phys(
      { color: '#141416', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 },
      { veins: { color: '#B8AD98', freq: 9, warp: 5, width: 0.02 } }
    ),
    gold: gold(),
    gloss: gloss(),
  }),
  sculpt: (s) => {
    s.add(
      'nero',
      smoothLathe([[0, 0], [0.17, 0], [0.187, 0.012], [0.178, 0.03], [0.15, 0.042], [0.132, 0.056], [0.137, 0.072], [0.124, 0.08], [0, 0.082]], 48, 40)
    );
    s.add('gold', new THREE.TorusGeometry(0.139, 0.0075, 8, 48), [0, 0.07, 0], [Math.PI / 2, 0, 0]);
    s.inside(new THREE.Matrix4().makeTranslation(0, 0.03, -0.012), () => {
      const { horse: skin, bare } = horse();
      s.add('marble', sculpt(skin, [-0.1, 0.03, -0.19], [0.1, 0.535, 0.21], 0.0072, marbleColor(bare)));
      const r = () => 0.0052;
      for (const x of [-1, 1]) {
        const turn = (points: V3[], to: V3) =>
          s.add('gold', taperedTube(curve3(points.map(([a, b, c]) => onSurface(bare, [a * x, b, c], to))), r, 18, 6));
        // noseband, cheek strap, browband
        turn([[0.001, 0.33, 0.2], [0.05, 0.31, 0.18], [0.08, 0.27, 0.13], [0.05, 0.2, 0.09], [0.001, 0.19, 0.08]], [0, 0.262, 0.128]);
        turn([[0.09, 0.262, 0.13], [0.1, 0.32, 0.085], [0.1, 0.375, 0.058], [0.09, 0.412, 0.046]], [0, 0.33, 0.08]);
        turn([[0.09, 0.41, 0.045], [0.06, 0.45, 0.1], [0.001, 0.46, 0.13]], [0, 0.38, 0.06]);
        s.add('gold', new THREE.SphereGeometry(0.0115, 12, 10), [x * 0.034, 0.262, 0.13], [0, 0, 0], [0.6, 1, 1]);
        s.add('gloss', new THREE.SphereGeometry(0.0105, 14, 10), [x * 0.0385, 0.366, 0.0985], [0, 0, 0], 1, '#0D0907');
      }
    });
  },
};
