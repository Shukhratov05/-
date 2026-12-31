import * as THREE from 'three';
import { curve3, dice, gradient, lathe, phys, smoothLathe, taperedTube, type FigureDef } from './kit';

/**
 * A cluster of amethyst in a silver cup. The facets are painted: every face
 * gets its own depth of violet, so the stones sparkle even as a 20-pixel icon.
 */

const VIOLET = gradient([[0, '#F0E4FA'], [0.24, '#A878D0'], [0.6, '#6A2CA6'], [1, '#451679']]);

/** Six-sided prism with an off-centre point, flat shaded. Stands on y = 0. */
function gem(h: number, r: number, rnd: () => number): THREE.BufferGeometry {
  const ring = (y: number, k: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      // natural quartz never has six equal sides
      const q = r * k * (0.88 + 0.24 * ((i * 7 + 3) % 5) * 0.25);
      return new THREE.Vector3(Math.sin(a) * q, y, Math.cos(a) * q);
    });
  const foot = ring(0, 0.8);
  const lift = Array.from({ length: 6 }, () => rnd());
  const neck = ring(h * 0.66, 1.06).map((p, i) => p.setY(h * (0.6 + 0.12 * lift[i])));
  const tip = new THREE.Vector3((rnd() - 0.5) * r * 0.5, h, (rnd() - 0.5) * r * 0.5);
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  const face = (pts: THREE.Vector3[], tone: number) => {
    u.subVectors(pts[1], pts[0]);
    v.subVectors(pts[2], pts[0]);
    const n = u.cross(v).normalize();
    for (const p of pts) {
      const c = VIOLET(p.y / h);
      pos.push(p.x, p.y, p.z);
      nor.push(n.x, n.y, n.z);
      col.push(c.r * tone, c.g * tone, c.b * tone);
    }
  };
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    const tone = [1.05, 0.62, 1.25, 0.72, 1.12, 0.55][i];
    face([foot[i], foot[j], neck[j]], tone);
    face([foot[i], neck[j], neck[i]], tone);
    face([neck[i], neck[j], tip], [1.7, 0.8, 1.3, 1.9, 0.75, 1.45][i]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

export const crystal: FigureDef = {
  materials: () => ({
    amethyst: phys({ color: '#FFFFFF', roughness: 0.09, clearcoat: 1, clearcoatRoughness: 0.03, ior: 1.54 }, { glow: 0.12 }),
    silver: phys({ color: '#C9CDD2', metalness: 1, roughness: 0.24 }),
    pit: phys({ color: '#4A3A5C', roughness: 0.9 }),
  }),
  sculpt: (s) => {
    s.add(
      'silver',
      smoothLathe(
        [[0, 0], [0.128, 0], [0.133, 0.01], [0.112, 0.022], [0.06, 0.034], [0.044, 0.05], [0.058, 0.066], [0.044, 0.08], [0.075, 0.098], [0.125, 0.118], [0.152, 0.15], [0.158, 0.172], [0.148, 0.174], [0.13, 0.15], [0, 0.14]],
        48,
        64
      )
    );
    s.add('silver', new THREE.TorusGeometry(0.155, 0.0075, 8, 48), [0, 0.172, 0], [Math.PI / 2, 0, 0]);
    // the dark bed the stones grow from
    s.add('pit', lathe([[0.143, 0.16], [0.09, 0.178], [0, 0.184]], 24));
    const rnd = dice(77);
    s.add('amethyst', gem(0.42, 0.074, rnd), [0, 0.155, -0.012], [-0.03, 0.3, 0.04]);
    const ring = (n: number, r: number, h: number, w: number, tilt: number, turn: number) => {
      for (let i = 0; i < n; i++) {
        const a = turn + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
        const k = 0.82 + rnd() * 0.36;
        const t = tilt * (0.85 + rnd() * 0.3);
        const m = new THREE.Matrix4()
          .makeTranslation(Math.sin(a) * r, 0.158, Math.cos(a) * r)
          .multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), t))
          .multiply(new THREE.Matrix4().makeRotationY(rnd() * 3));
        s.put('amethyst', gem(h * k, w * (0.9 + rnd() * 0.25), rnd), m);
      }
    };
    ring(5, 0.062, 0.26, 0.046, 0.3, 0.5);
    ring(8, 0.108, 0.125, 0.029, 0.62, 0.1);
    // claws hold the cluster
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26;
      const at = (r: number, y: number) => [Math.sin(a) * r, y, Math.cos(a) * r] as [number, number, number];
      s.add('silver', taperedTube(curve3([at(0.146, 0.13), at(0.166, 0.175), at(0.158, 0.215), at(0.136, 0.226)]), (t) => 0.0125 - 0.005 * t, 12, 8));
      s.add('silver', new THREE.SphereGeometry(0.0105, 10, 8), at(0.134, 0.226));
    }
  },
};
