import * as THREE from 'three';
import { ellipsoid, mirrorX, roundBox, roundCone, sculpt, smoothSubtract, smoothUnion, type V3 } from '../sdfSculpt';
import { C, chrome, curve3, darkGlass, phys, taperedTube, type FigureDef } from './kit';

/**
 * A courier drone setting down a parcel. The parcel gives the thin machine a
 * body and a story; the four thick rotor guards in the player's colour give it
 * its silhouette.
 */

/** Rotor positions: wider than long, so that the camera eye stays in view. */
const ARM_X = 0.142;
const ARM_Z = 0.106;
const DECK = 0.225;

/** A twisted propeller blade along +X. */
function propeller(): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const N = 8;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const x = 0.008 + t * 0.057;
    const w = 0.0135 * Math.sin(Math.PI * (0.22 + 0.62 * t)) ** 0.7 + 0.001;
    const tw = 0.55 - 0.35 * t;
    for (const [a, h] of [[-1, 0], [0, 0.0022], [1, 0], [0, -0.0016]] as const) {
      pos.push(x, Math.sin(tw) * a * w + h, Math.cos(tw) * a * w);
    }
  }
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < 4; k++) {
      const a = i * 4 + k;
      const b = i * 4 + ((k + 1) % 4);
      idx.push(a, b, a + 4, b, b + 4, a + 4);
    }
  }
  const e = N * 4;
  idx.push(e, e + 1, e + 2, e, e + 2, e + 3);
  const geo = new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

export const drone: FigureDef = {
  materials: (player) => ({
    shell: phys({ color: '#FFFFFF', roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
    guard: phys({ color: player, emissive: player, emissiveIntensity: 0.12, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    dark: phys({ color: '#FFFFFF', roughness: 0.4, clearcoat: 0.4 }),
    kraft: phys({ color: '#FFFFFF', roughness: 0.85 }, { scale: [60, 220, 60], bump: 0.0008, tint: 0.1, tintScale: 40 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#FFF3CF', emissive: '#FFD98A', emissiveIntensity: 1.2 }),
    glass: darkGlass(),
    chrome: chrome(),
  }),
  sculpt: (s) => {
    // the parcel: kraft paper, twine, a wax seal
    const P = 0.062;
    const kraft = C('#B98850');
    const age = C('#4A2C14');
    const c = new THREE.Color();
    s.add(
      'kraft',
      sculpt(roundBox([0, P, 0], [P * 1.12, P, P * 1.12], 0.008), [-0.075, 0, -0.075], [0.075, 0.128, 0.075], 0.0095, (_x, y) => c.copy(kraft).lerp(age, 0.35 * (1 - y / 0.124)))
    );
    for (const yaw of [0, Math.PI / 2]) {
      const w = P * 1.12 + 0.002;
      const loop = curve3([[w, 0.004, 0], [w, P * 2 - 0.004, 0], [w - 0.004, P * 2 + 0.002, 0], [-w + 0.004, P * 2 + 0.002, 0], [-w, P * 2 - 0.004, 0], [-w, 0.004, 0]]);
      s.add('dark', taperedTube(loop, () => 0.0042, 36, 6), [0, 0, 0], [0, yaw, 0], 1, '#F0E2C2');
    }
    // body: a smooth pod with a dark canopy and a camera eye
    const pod = smoothUnion(0.03, [
      ellipsoid([0, DECK - 0.002, 0], [0.077, 0.062, 0.102]),
      ellipsoid([0, DECK - 0.022, 0.06], [0.044, 0.036, 0.045]),
      mirrorX(roundCone([0.03, DECK - 0.01, 0.03], [ARM_X, DECK - 0.012, ARM_Z], 0.022, 0.0125)),
      mirrorX(roundCone([0.03, DECK - 0.01, -0.03], [ARM_X, DECK - 0.012, -ARM_Z], 0.022, 0.0125)),
    ]);
    const pearl = C('#F2EEE4');
    const line = C('#3A3D44');
    s.add(
      'shell',
      sculpt(
        smoothSubtract(pod, roundBox([0, DECK - 0.018, 0], [0.2, 0.0022, 0.2], 0.001), 0.003),
        [-0.158, DECK - 0.075, -0.125],
        [0.158, DECK + 0.064, 0.125],
        0.0072,
        (_x, y, _z, _nx, ny, _nz, open) =>
          c.copy(pearl).lerp(line, Math.min(1, Math.max((1 - open) * 1.2, y < DECK - 0.021 && ny < 0.4 ? 0.8 : 0)))
      )
    );
    s.add('glass', new THREE.SphereGeometry(1, 24, 14), [0, DECK + 0.028, 0.014], [0.1, 0, 0], [0.051, 0.0405, 0.071]);
    s.add('dark', new THREE.TorusGeometry(1, 0.075, 8, 40), [0, DECK + 0.0465, 0.013], [Math.PI / 2 + 0.1, 0, 0], [0.0455, 0.0635, 0.06], '#26282D');
    s.inside(new THREE.Matrix4().makeTranslation(0, DECK - 0.024, 0.096), () => {
      s.add('dark', new THREE.CylinderGeometry(0.03, 0.033, 0.018, 28), [0, 0, 0], [Math.PI / 2, 0, 0], 1, '#26282D');
      s.add('chrome', new THREE.TorusGeometry(0.0255, 0.0042, 8, 28), [0, 0, 0.009]);
      s.add('glass', new THREE.SphereGeometry(0.0225, 20, 12), [0, 0, 0.004], [0, 0, 0], [1, 1, 0.6]);
    });
    for (const x of [-1, 1]) {
      s.add('lamp', new THREE.SphereGeometry(0.0085, 12, 8), [x * 0.047, DECK - 0.018, 0.078], [0, 0, 0], [1, 0.7, 0.8]);
      // grippers folding under the parcel
      for (const z of [-0.045, 0.045]) {
        s.add('dark', taperedTube(curve3([[x * 0.04, DECK - 0.045, z * 0.8], [x * 0.083, 0.155, z], [x * 0.086, 0.075, z], [x * 0.068, 0.062, z]]), () => 0.0072, 14, 7), [0, 0, 0], [0, 0, 0], 1, '#2C2F35');
      }
    }
    const blade = propeller();
    for (let i = 0; i < 4; i++) {
      const p: V3 = [i % 2 ? ARM_X : -ARM_X, DECK, i < 2 ? ARM_Z : -ARM_Z];
      s.add('guard', new THREE.TorusGeometry(0.076, 0.0112, 10, 36), [p[0], DECK + 0.012, p[2]], [Math.PI / 2, 0, 0], [1, 1, 1.25]);
      s.add('dark', new THREE.CylinderGeometry(0.0165, 0.0185, 0.03, 18), [p[0], DECK + 0.002, p[2]], [0, 0, 0], 1, '#3A3D44');
      s.add('chrome', new THREE.SphereGeometry(0.0105, 14, 8), [p[0], DECK + 0.023, p[2]], [0, 0, 0], [1, 0.8, 1]);
      for (const k of [0, 1, 2]) s.add('dark', blade, [p[0], DECK + 0.019, p[2]], [0, i * 0.7 + (k * Math.PI * 2) / 3, 0], 1, '#1A1B1F');
      // spokes carrying the guard
      for (const k of [0, 1, 2]) {
        const a = Math.atan2(p[0], p[2]) + ((k - 1) * Math.PI) / 1.5;
        s.add('dark', new THREE.CylinderGeometry(0.0036, 0.0036, 0.07, 6), [p[0] + Math.sin(a) * 0.041, DECK + 0.002, p[2] + Math.cos(a) * 0.041], [Math.PI / 2, 0, -a], 1, '#3A3D44');
      }
    }
  },
};
