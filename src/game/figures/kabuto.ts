import * as THREE from 'three';
import { ellipsoid, mirrorX, roundCone, sculpt, smoothSubtract, smoothUnion, sphere, type SDF, type V3 } from '../sdfSculpt';
import { C, curve3, gold, paint, phys, plate, ramp, surface, taperedTube, type FigureDef } from './kit';

/**
 * A samurai's kabuto with its war mask: ribbed black bowl, wide red neck
 * guard laced in silk of the player's colour, and a tall golden crescent.
 * With the mask in place the helmet looks back at you.
 */

/** Bowl: height of its rim, radius, height of the dome. */
const BOWL_Y = 0.235;
const BOWL_R = 0.128;
const BOWL_H = 0.165;

/** Sheet swept round the head from -open to open, leaving a gap for the face. */
const lame = (open: number, at: (a: number, v: number) => V3, U = 40, V = 4) =>
  surface(V, U, (v, u) => at(-open + 2 * open * u, v));

function mask(): SDF {
  let d: SDF = mirrorX(
    smoothUnion(0.014, [
      ellipsoid([0, 0.175, 0.03], [0.082, 0.078, 0.082]),
      ellipsoid([0.046, 0.186, 0.082], [0.03, 0.022, 0.024]), // cheek
      roundCone([0, 0.214, 0.112], [0, 0.18, 0.13], 0.009, 0.0145), // nose
      ellipsoid([0.012, 0.173, 0.122], [0.0115, 0.0085, 0.011]),
      ellipsoid([0, 0.112, 0.09], [0.034, 0.02, 0.026]), // chin
      roundCone([0.008, 0.158, 0.117], [0.05, 0.142, 0.094], 0.0075, 0.005), // upper lip, snarling
      roundCone([0, 0.131, 0.113], [0.036, 0.133, 0.1], 0.0075, 0.005),
    ])
  );
  d = smoothSubtract(d, mirrorX(roundCone([0.018, 0.216, 0.118], [0.056, 0.224, 0.098], 0.0105, 0.0095)), 0.006); // eyes
  d = smoothSubtract(d, mirrorX(roundCone([0, 0.145, 0.124], [0.034, 0.14, 0.108], 0.006, 0.0045)), 0.004); // mouth
  d = smoothSubtract(d, mirrorX(roundCone([0.03, 0.176, 0.122], [0.062, 0.15, 0.086], 0.004, 0.003)), 0.006); // cheek fold
  return d;
}

export const kabuto: FigureDef = {
  materials: (player) => ({
    black: phys({ color: '#FFFFFF', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }),
    red: phys({ color: '#FFFFFF', roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.07, side: THREE.DoubleSide }),
    silk: phys({ color: player, emissive: player, emissiveIntensity: 0.1, roughness: 0.65 }),
    gold: gold(),
    white: phys({ color: '#EFE7D6', roughness: 0.75 }),
    wood: phys({ color: '#4A2A18', roughness: 0.45, clearcoat: 0.5 }, { scale: [120, 12, 120], bump: 0.0008, tint: 0.2 }),
  }),
  sculpt: (s) => s.inside(new THREE.Matrix4().makeScale(1.1, 1.1, 1.1).setPosition(0, -0.055, -0.012), () => {
    const c = new THREE.Color();
    const lacquer = C('#141216');
    const crimson = C('#9E1B16');
    const deep = C('#3A0808');
    // a short turned post, hidden under the neck guard, carries the weight
    s.add('wood', new THREE.CylinderGeometry(0.045, 0.062, 0.12, 24), [0, 0.105, -0.02]);

    s.inside(new THREE.Matrix4().makeScale(1.12, 1.12, 1.12).setPosition(0, -0.046, 0.008), () => {
      // war mask
      const eye = sphere([0.037, 0.219, 0.112], 0.02);
      const eyes = mirrorX(eye);
      s.add(
        'red',
        sculpt(mask(), [-0.09, 0.085, -0.055], [0.09, 0.26, 0.15], 0.0068, (x, y, z, _nx, _ny, _nz, open) =>
          c.copy(crimson).lerp(deep, Math.min(1, (1 - open) * 1.5 + ramp(0.004, -0.004, eyes(x, y, z)) * 0.6)).multiplyScalar(0.5 + 0.5 * ramp(-0.02, 0.06, z))
        )
      );
      for (const x of [-1, 1]) {
        s.add('gold', new THREE.SphereGeometry(0.0085, 10, 8), [x * 0.036, 0.218, 0.1], [0, 0, 0], [1.3, 0.7, 0.7]);
        // horsehair moustache
        s.add('white', taperedTube(curve3([[x * 0.004, 0.164, 0.134], [x * 0.034, 0.158, 0.13], [x * 0.062, 0.132, 0.11], [x * 0.068, 0.108, 0.1]]), (t) => 0.0085 * Math.sin(Math.PI * (0.3 + 0.7 * t)) + 0.0006, 12, 7));
        s.add('white', new THREE.ConeGeometry(0.0035, 0.01, 6), [x * 0.0155, 0.15, 0.1205], [Math.PI, 0, 0]);
      }
      s.add('white', taperedTube(curve3([[0, 0.106, 0.112], [0, 0.096, 0.12], [0, 0.084, 0.114]]), (t) => 0.0115 * (1 - t) + 0.0015, 8, 8));
    });

    // ribbed bowl
    const ribs = 24;
    const bowl = new THREE.SphereGeometry(1, 96, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = bowl.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const a = Math.atan2(x, z);
      const k = 1 + 0.028 * Math.abs(Math.cos((a * ribs) / 2)) ** 6 * ramp(0.99, 0.8, y);
      p.setXYZ(i, x * BOWL_R * k, BOWL_Y + (1 - (1 - y) ** 1.12) * BOWL_H * (0.97 + 0.03 * k), z * BOWL_R * 1.1 * k);
    }
    bowl.computeVertexNormals();
    s.add(
      'black',
      paint(bowl, (x, _y, z) => c.copy(lacquer).multiplyScalar(0.6 + 1.6 * Math.abs(Math.cos((Math.atan2(x / BOWL_R, z / (BOWL_R * 1.1)) * ribs) / 2)) ** 10))
    );
    for (const [r, y, w] of [[0.036, 0.391, 0.008], [0.025, 0.401, 0.0085], [0.014, 0.411, 0.008]] as const) {
      s.add('gold', new THREE.TorusGeometry(r, w, 8, 24), [0, y, 0], [Math.PI / 2, 0, 0], [1, 1.1, 0.8]);
    }
    s.add('gold', new THREE.TorusGeometry(BOWL_R + 0.002, 0.0065, 8, 56), [0, BOWL_Y + 0.002, 0], [Math.PI / 2, 0, 0], [1, 1.1, 1.2]);

    // peak over the brow
    const peak = (a: number, v: number): V3 => {
      const r = BOWL_R + v * 0.038 * Math.cos(a * 1.25) ** 0.8;
      return [Math.sin(a) * r, BOWL_Y + 0.006 - v * 0.013 * Math.cos(a), Math.cos(a) * r * 1.1];
    };
    s.add('black', lame(1.15, (a, v) => peak(-a, v), 24, 5), [0, 0, 0], [0, 0, 0], 1, '#1B181D');
    s.add('red', lame(1.15, (a, v) => { const q = peak(-a, v); return [q[0], q[1] - 0.004, q[2]]; }, 24, 3), [0, 0, 0], [0, 0, 0], 1, '#7A1512');
    s.add('gold', taperedTube(curve3(Array.from({ length: 13 }, (_, i) => peak(-1.15 + (2.3 * i) / 12, 1))), () => 0.0045, 30, 6));

    // neck guard: four lacquered lames, each laced to the next with silk
    const OPEN = 2.12;
    for (let i = 0; i < 4; i++) {
      const row = (a: number, v: number): V3 => {
        const t = (i + v) / 4;
        const r = 0.128 + 0.075 * t ** 0.85 + (v > 0.5 ? 0.004 : 0) - 0.003 * i;
        const y = BOWL_Y + 0.004 - 0.128 * t + 0.02 * ramp(1.3, OPEN, Math.abs(a)) * t;
        return [Math.sin(a) * r, y, -Math.cos(a) * r * 1.02];
      };
      s.add(
        'red',
        paint(lame(OPEN, (a, v) => row(a, v * 1.08)), (_x, y) => {
          const v = (BOWL_Y + 0.004 - y) / 0.032 - i;
          return c.copy(crimson).lerp(deep, ramp(0.35, 0, v) * 0.85);
        })
      );
      const rim = Array.from({ length: 19 }, (_, k) => row(-OPEN + (2 * OPEN * k) / 18, 1.08));
      s.add('gold', taperedTube(curve3(rim), () => 0.0042, 44, 6));
      const laces = 15;
      for (let k = 0; k < laces; k++) {
        const a = -OPEN + 0.12 + ((2 * OPEN - 0.24) * k) / (laces - 1);
        const at = (v: number): V3 => {
          const q = row(a, v);
          return [q[0] * 1.022, q[1] + 0.001, q[2] * 1.022];
        };
        s.add('silk', taperedTube(curve3([at(0.05), at(0.45), at(0.9)]), () => 0.0072, 3, 6));
      }
    }
    // turned-back wings at the temples, with a gilded crest
    for (const x of [-1, 1]) {
      const ear = new THREE.Shape();
      ear.moveTo(0, -0.035);
      ear.quadraticCurveTo(0.052, -0.04, 0.058, -0.004);
      ear.quadraticCurveTo(0.056, 0.036, 0.01, 0.036);
      ear.quadraticCurveTo(-0.004, 0.0, 0, -0.035);
      s.inside(new THREE.Matrix4().makeScale(x, 1, 1), () => {
        s.inside(new THREE.Matrix4().makeRotationY(0.35).setPosition(0.122, 0.222, 0.062), () => {
          s.add('red', plate(ear, 0.006, 0.003, 8, 2), [0, 0, 0], [0, 0, 0], 1, '#9E1B16');
          s.add('gold', new THREE.TorusGeometry(0.0155, 0.0036, 6, 20), [0.027, 0, 0.007]);
          s.add('gold', new THREE.SphereGeometry(0.0075, 10, 8), [0.027, 0, 0.007], [0, 0, 0], [1, 1, 0.6]);
        });
      });
    }

    // golden crescent rising from the brow: a round bar, fat in the middle, beaten flat
    const horn = Array.from({ length: 13 }, (_, i): V3 => {
      const a = (i / 6 - 1) * 2.12;
      return [Math.sin(a) * 0.146, -Math.cos(a) * 0.14, 0];
    });
    const crescent = taperedTube(curve3(horn), (t) => 0.036 * Math.sin(Math.PI * t) ** 0.8 + 0.0015, 48, 12);
    s.add('gold', crescent, [0, 0.425, 0.144], [-0.16, 0, 0], [1, 1, 0.4]);
    s.add('gold', new THREE.CylinderGeometry(0.03, 0.033, 0.014, 24), [0, 0.282, 0.146], [Math.PI / 2 - 0.2, 0, 0]);
    s.add('red', new THREE.SphereGeometry(0.0165, 16, 8), [0, 0.284, 0.152], [0, 0, 0], [1, 1, 0.5], '#B4231C');
  }),
};
