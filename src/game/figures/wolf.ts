import * as THREE from 'three';
import {
  blade,
  ellipsoid,
  mirrorX,
  placed,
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
import { C, dice, gloss, gold, noise3, phys, pose, ramp, rock, type FigureDef } from './kit';
import { boulder } from './bases';
import { coat } from './coat';

/**
 * A grey wolf, seated and howling. The raised muzzle is what tells a wolf from
 * a dog at the size of a fingernail; fur is laid lock by lock so that it
 * catches the light instead of looking like soap.
 */

const ROCK_TOP = 0.052;
/** The head is sculpted looking along +Z, then lifted into the howl. */
const HEAD = pose([0, 0.395, 0.074], -44, -30, 0, 1.13);
const HEAD_INV = HEAD.clone().invert();

function head(): SDF {
  const half: SDF[] = [
    ellipsoid([0, 0, 0], [0.05, 0.045, 0.056]),
    ellipsoid([0.03, -0.014, 0.01], [0.027, 0.03, 0.036]),
    // brow
    ellipsoid([0.018, 0.024, 0.03], [0.019, 0.012, 0.024]),
    roundCone([0, 0, 0.034], [0, -0.004, 0.112], 0.029, 0.0165),
    // lower jaw, dropped for the howl
    roundCone([0, -0.028, 0.02], [0, -0.064, 0.082], 0.021, 0.009),
  ];
  let d: SDF = mirrorX(smoothUnion(0.02, half));
  const ear = smoothSubtract(
    blade([0.031, 0.03, -0.014], [0.05, 0.112, -0.036], 0.029, 0.003, [-0.25, 0.1, 1], 0.42),
    blade([0.034, 0.04, 0.002], [0.048, 0.094, -0.017], 0.0155, 0.002, [-0.25, 0.1, 1], 0.6),
    0.006
  );
  const cheeks: SDF[] = [];
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.42;
    cheeks.push(
      blade(
        [0.04, Math.sin(a) * 0.026 - 0.006, 0.006 - i * 0.003],
        [0.058, Math.sin(a) * 0.05 - 0.012, -0.05],
        0.014,
        0.0015,
        [1, 0, 0.3],
        0.55
      )
    );
  }
  d = smoothUnion(0.009, [d, mirrorX(union([ear, ...cheeks]))]);
  d = smoothSubtract(d, mirrorX(ellipsoid([0.032, 0.0115, 0.05], [0.009, 0.0075, 0.013])), 0.006);
  return d;
}

function body(): SDF {
  const rnd = dice(11);
  const legs = mirrorX(
    smoothUnion(0.016, [
      // haunch, hind foot
      ellipsoid([0.07, 0.085, -0.045], [0.043, 0.074, 0.078]),
      roundCone([0.082, 0.022, -0.05], [0.086, 0.016, 0.045], 0.021, 0.017),
      // foreleg, wrist, paw
      roundCone([0.047, 0.21, 0.055], [0.043, 0.1, 0.088], 0.035, 0.021),
      roundCone([0.043, 0.1, 0.088], [0.043, 0.03, 0.094], 0.021, 0.018),
      ellipsoid([0.044, 0.014, 0.108], [0.026, 0.017, 0.034]),
    ])
  );
  const toes = mirrorX(
    union([
      ...[-0.013, 0, 0.013].map((x) => roundCone([0.044 + x, 0.03, 0.128], [0.044 + x * 1.3, 0, 0.146], 0.0028, 0.0028)),
      ...[-0.01, 0.004].map((x) => roundCone([0.086 + x, 0.03, 0.046], [0.086 + x * 1.3, 0, 0.066], 0.0026, 0.0026)),
    ])
  );
  const torso = smoothUnion(0.035, [
    ellipsoid([0, 0.09, -0.075], [0.085, 0.09, 0.09]),
    roundCone([0, 0.12, -0.045], [0, 0.245, 0.035], 0.083, 0.072),
    ellipsoid([0, 0.215, 0.06], [0.064, 0.08, 0.052]),
    roundCone([0, 0.26, 0.035], [0, 0.375, 0.066], 0.066, 0.05),
  ]);
  const tailPath: V3[] = [
    [0.02, 0.05, -0.15],
    [0.1, 0.035, -0.15],
    [0.155, 0.032, -0.07],
    [0.15, 0.032, 0.03],
    [0.1, 0.04, 0.115],
  ];
  const tailR = (t: number) => 0.014 + 0.026 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)) ** 0.8;
  const tail = tubeAlong([...tailPath].reverse(), (t) => tailR(1 - t), 14);
  const skin = smoothUnion(0.02, [torso, legs]);
  const fur = [
    // long ruff on the neck and chest, shorter on the back and flanks
    ...coat(skin, [[0, 0.16, 0.02], [0, 0.27, 0.04], [0, 0.4, 0.07]], 6, 11, 0.064, 0.0185, 0.42, rnd, (p) => p.y > 0.16),
    ...coat(skin, [[0, 0.06, -0.1], [0, 0.12, -0.05], [0, 0.2, 0]], 4, 12, 0.055, 0.0165, 0.34, rnd, (p) => p.y > 0.05 && p.z < 0.02),
    ...coat(tail, tailPath, 8, 7, 0.055, 0.0135, 0.4, rnd),
  ];
  const d = smoothUnion(0.004, [smoothUnion(0.012, [skin, tail]), ...fur, placed(head(), HEAD)]);
  return smoothSubtract(d, toes, 0.004);
}

const GREY = C('#6B6E76');
const COAL = C('#26282E');
const CREAM = C('#E9DBC0');
const TAN = C('#8A7355');
const SHADE = C('#2A2320');
const MOUTH = C('#7A2A2A');

const wolfColor: ColorAt = (() => {
  const c = new THREE.Color();
  const h = new THREE.Vector3();
  return (x, y, z, _nx, ny, nz, open) => {
    c.copy(GREY);
    h.set(x, y, z).applyMatrix4(HEAD_INV);
    const onHead = ramp(0.075, 0.06, h.length()) + ramp(0.03, 0.05, h.z);
    if (onHead > 0.5) {
      // dark cap and nose bridge, pale cheeks, brows and jaw
      c.lerp(COAL, ramp(0.008, 0.03, h.y) * 0.75 * ramp(0.12, 0.06, h.z));
      c.lerp(COAL, ramp(0.012, 0.002, Math.abs(h.x)) * ramp(0.0, 0.012, h.y) * 0.7);
      const pale = ramp(-0.004, -0.018, h.y + 0.05 * Math.max(0, h.z)) * ramp(-0.04, -0.005, h.z);
      const brow = ramp(0.011, 0.005, Math.hypot(Math.abs(h.x) - 0.022, h.y - 0.031, h.z - 0.046));
      c.lerp(CREAM, Math.max(pale, brow * 0.7));
      c.lerp(SHADE, ramp(0.0155, 0.01, Math.hypot(Math.abs(h.x) - 0.0285, h.y - 0.0125, h.z - 0.0465)) * 0.9);
      c.lerp(MOUTH, ramp(-0.012, -0.022, h.y) * ramp(0.03, 0.045, h.z) * ramp(0.6, 0.35, open) * 0.8);
      c.lerp(COAL, ramp(0.05, 0.07, h.y) * 0.5);
    } else {
      const tail = ramp(0.1, 0.12, Math.abs(x)) * ramp(0.09, 0.07, y);
      const back = ramp(0.25, -0.35, nz) * ramp(0.05, -0.02, z - (y - 0.2) * 0.35) * ramp(0.05, 0.13, y);
      const front = ramp(0.45, 0.85, nz) * ramp(0.055, 0.03, Math.abs(x)) * ramp(0.02, 0.06, z - (y - 0.2) * 0.3) * ramp(0.1, 0.16, y);
      const legs = ramp(0.1, 0.05, y) * ramp(0.02, 0.05, z);
      c.lerp(TAN, 0.5 * ramp(0.14, 0.03, y) * (1 - tail));
      c.lerp(COAL, Math.max(back * 0.85, tail * ramp(-0.2, 0.7, ny) * 0.75, tail * ramp(0.05, 0.1, z)));
      c.lerp(CREAM, Math.max(front, legs * 0.7) * (1 - tail));
    }
    c.multiplyScalar(0.88 + 0.24 * noise3(x * 70, y * 40, z * 70));
    return c.lerp(SHADE, (1 - open) * 0.78);
  };
})();

export const wolf: FigureDef = {
  materials: (player) => ({
    fur: phys({ color: '#FFFFFF', roughness: 0.82 }, { scale: [190, 50, 190], bump: 0.003, glow: 0.05 }),
    rock: rock(),
    collar: phys({ color: player, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
    gold: gold(),
    gloss: gloss(),
  }),
  sculpt: (s) => {
    boulder(s, 0.2, ROCK_TOP, 3, ['#35312D', '#6E675E']);
    s.inside(pose([0, ROCK_TOP - 0.004, -0.005]), () => {
      s.add('fur', sculpt(body(), [-0.14, -0.012, -0.22], [0.21, 0.53, 0.2], 0.0073, wolfColor));
      s.add('collar', new THREE.TorusGeometry(0.0665, 0.013, 8, 36), [0, 0.322, 0.052], [Math.PI / 2 - 0.3, 0, 0], [1.02, 1.04, 1.7]);
      s.add('gold', new THREE.CylinderGeometry(0.015, 0.015, 0.006, 20), [0, 0.302, 0.132], [Math.PI / 2 - 0.25, 0, 0]);
      s.inside(HEAD, () => {
        s.add('gloss', new THREE.SphereGeometry(0.0145, 14, 10), [0, 0.006, 0.124], [0, 0, 0], [1.1, 0.8, 0.8], '#0B0A0A');
        for (const x of [-1, 1]) {
          s.add('gloss', new THREE.SphereGeometry(0.0082, 12, 10), [x * 0.0275, 0.0115, 0.0455], [0, 0, 0], [1, 0.8, 1], '#E0A024');
          s.add('gloss', new THREE.SphereGeometry(0.005, 10, 8), [x * 0.0315, 0.0125, 0.0505], [0, 0, 0], 1, '#050505');
        }
      });
    });
  },
};
