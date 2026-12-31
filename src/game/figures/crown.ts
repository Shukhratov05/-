import * as THREE from 'three';
import { onSurface, roundBox, sculpt, type SDF, type V3 } from '../sdfSculpt';
import { C, curve3, gold, lathe, paint, phys, plate, ramp, smoothLathe, taperedTube, type FigureDef } from './kit';

/**
 * A closed royal crown on a tasselled cushion. The cushion is velvet in the
 * player's colour and does two jobs: it names the owner from any distance and
 * sets the gold off against something darker than itself.
 */

const HALF = 0.176;
const SEAT = 0.083;

/** Pillow: corners pulled out, middle plump, dented where the crown rests. */
function pillow(): SDF {
  const core = roundBox([0, 0.046, 0], [HALF - 0.008, 0.032, HALF - 0.008], 0.03);
  return (x, y, z) => {
    // swell towards the middle, pinch at the edges
    const m = Math.max(Math.abs(x), Math.abs(z)) / HALF;
    const puff = 1 + 0.55 * (1 - Math.min(1, m) ** 2.4);
    const sag = 0.012 * ramp(0.145, 0.1, Math.hypot(x, z)) * ramp(0.04, 0.07, y);
    const pinch = 1 + 0.09 * (1 - Math.min(1, Math.min(Math.abs(x), Math.abs(z)) / HALF) ** 0.8);
    const folds = 0.0035 * Math.sin(Math.atan2(x, z) * 14) * ramp(0.5, 0.95, m);
    return core(x * pinch, (y + sag - 0.046) / puff + 0.046, z * pinch) * 0.8 + folds;
  };
}

export const crown: FigureDef = {
  materials: (player) => ({
    cushion: phys(
      { color: player, roughness: 0.78, sheen: 1, sheenColor: player.clone().lerp(C('#FFFFFF'), 0.12), sheenRoughness: 0.4 },
      { scale: 300, bump: 0.0008 }
    ),
    velvet: phys({ color: '#8A0F1E', roughness: 0.8, sheen: 1, sheenColor: '#E4566C', sheenRoughness: 0.35 }),
    gold: gold(),
    pearl: phys({ color: '#F6EFE2', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 }),
    gem: phys({ color: '#FFFFFF', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, flatShading: true }, { glow: 0.25 }),
  }),
  sculpt: (s) => {
    const c = new THREE.Color();
    const cushion = pillow();
    s.add('cushion', sculpt(cushion, [-0.185, 0, -0.185], [0.185, 0.115, 0.185], 0.0105, (_x, y, _z, _nx, _ny, _nz, open) => c.setScalar((0.35 + 0.65 * open) * (0.6 + 0.4 * ramp(0.01, 0.06, y)))));
    // gold piping and tassels
    const edge: V3[] = [];
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      edge.push(onSurface(cushion, [Math.sin(a) * 0.27, 0.045, Math.cos(a) * 0.27], [0, 0.045, 0]));
    }
    s.add('gold', taperedTube(curve3([...edge, edge[0]]), () => 0.0055, 96, 6));
    const corner = Math.hypot(edge[4][0], edge[4][2]);
    for (let i = 0; i < 4; i++) {
      s.inside(new THREE.Matrix4().makeRotationY((i / 4) * Math.PI * 2 + Math.PI / 4), () => {
        s.add('gold', new THREE.SphereGeometry(0.013, 12, 10), [0, 0.043, corner + 0.004]);
        s.add('gold', smoothLathe([[0, 0.012], [0.008, 0.01], [0.012, -0.002], [0.017, -0.036], [0, -0.034]], 12, 14), [0, 0.034, corner + 0.012], [-0.5, 0, 0]);
      });
    }

    // band: two beaded rims with a bright field between them
    const R = 0.118;
    s.inside(new THREE.Matrix4().makeTranslation(0, SEAT, 0), () => {
      s.add('gold', lathe([[R * 0.97, 0], [R * 1.05, 0.002], [R * 1.07, 0.009], [R * 1.04, 0.016], [R * 1.015, 0.018], [R * 1.03, 0.05], [R * 1.07, 0.053], [R * 1.09, 0.06], [R * 1.05, 0.067], [R * 0.99, 0.067], [R * 0.96, 0]], 56));
      s.add('velvet', paint(smoothLathe([[R * 0.98, 0.03], [R * 1.0, 0.085], [R * 0.9, 0.14], [R * 0.6, 0.182], [0, 0.192]], 48, 24), (x, y, z) => c.setScalar(0.5 + 0.5 * Math.abs(Math.sin(Math.atan2(x, z) * 4)) * ramp(0.03, 0.1, y))));
      const colours = ['#C8102E', '#1E52C8', '#0C8F4D', '#1E52C8'];
      for (let i = 0; i < 16; i++) {
        s.inside(new THREE.Matrix4().makeRotationY((i / 16) * Math.PI * 2), () => {
          if (i % 2 === 0) {
            const big = i % 4 === 0;
            s.add('gold', new THREE.CylinderGeometry(big ? 0.0195 : 0.0145, big ? 0.0215 : 0.0165, 0.008, big ? 18 : 14), [0, 0.034, R * 1.03], [Math.PI / 2, 0, 0]);
            s.add('gem', new THREE.SphereGeometry(big ? 0.0155 : 0.0112, 8, 5), [0, 0.034, R * 1.03 + 0.005], [Math.PI / 2, 0, 0], [1, 0.75, 1], big ? '#C8102E' : colours[(i / 2) % 4]);
          } else {
            s.add('pearl', new THREE.SphereGeometry(0.0088, 10, 8), [0, 0.034, R * 1.035]);
          }
        });
      }
      // fleurons: tall ones carry the arches, small ones stand between
      const fleur = new THREE.Shape();
      fleur.moveTo(-0.011, 0);
      fleur.bezierCurveTo(-0.008, 0.018, -0.03, 0.012, -0.031, 0.03);
      fleur.bezierCurveTo(-0.031, 0.044, -0.014, 0.043, -0.012, 0.035);
      fleur.bezierCurveTo(-0.014, 0.052, -0.006, 0.062, 0, 0.071);
      fleur.bezierCurveTo(0.006, 0.062, 0.014, 0.052, 0.012, 0.035);
      fleur.bezierCurveTo(0.014, 0.043, 0.031, 0.044, 0.031, 0.03);
      fleur.bezierCurveTo(0.03, 0.012, 0.008, 0.018, 0.011, 0);
      const leaf = plate(fleur, 0.005, 0.0035, 6, 2);
      for (let i = 0; i < 8; i++) {
        const tall = i % 2 === 0;
        s.inside(new THREE.Matrix4().makeRotationY((i / 8) * Math.PI * 2), () => {
          const k = tall ? 1.12 : 0.74;
          s.add('gold', leaf, [0, 0.062, R * 1.05], [0.1, 0, 0], [k, k, 1]);
          s.add('pearl', new THREE.SphereGeometry(tall ? 0.0115 : 0.0092, 12, 10), [0, 0.062 + 0.078 * k, R * 1.05 + 0.007 * k]);
        });
      }
      // two arches, crossing under the orb with a dip in the middle
      const arch: V3[] = [[0, 0.075, R * 1.01], [0, 0.15, R * 1.0], [0, 0.2, R * 0.7], [0, 0.214, R * 0.32], [0, 0.202, 0]];
      for (let i = 0; i < 4; i++) {
        s.inside(new THREE.Matrix4().makeRotationY((i / 4) * Math.PI * 2), () => {
          s.add('gold', taperedTube(curve3(arch), () => 0.0095, 20, 8));
          const line = curve3(arch);
          for (let k = 1; k < 7; k++) {
            const p = line.getPointAt(k / 7.4 + 0.04);
            const t = line.getTangentAt(k / 7.4 + 0.04);
            s.add('pearl', new THREE.SphereGeometry(0.0062, 8, 6), [0, p.y + t.z * -0.0088, p.z + t.y * 0.0088]);
          }
        });
      }
      s.add('gold', new THREE.SphereGeometry(0.024, 20, 14), [0, 0.225, 0]);
      s.add('gem', new THREE.TorusGeometry(0.0238, 0.0036, 6, 24), [0, 0.225, 0], [Math.PI / 2, 0, 0], 1, '#C8102E');
      const cross = new THREE.Shape();
      const w = 0.005;
      const e = 0.0095;
      const h = 0.021;
      ([[-w, -h], [-e, -h - 0.006], [e, -h - 0.006], [w, -h], [w, -w], [h, -e], [h, e], [w, w], [e, h], [-e, h], [-w, w], [-h, e], [-h, -e], [-w, -w]] as Array<[number, number]>).forEach(([x, y], i) => (i ? cross.lineTo(x, y) : cross.moveTo(x, y)));
      s.add('gold', plate(cross, 0.006, 0.0022, 1, 2), [0, 0.274, 0]);
    });
  },
};
