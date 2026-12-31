import * as THREE from 'three';
import { blade, type SDF, type V3 } from '../sdfSculpt';
import { curve3 } from './kit';

/**
 * Rings of locks laid over `skin` along a path, overlapping like roof tiles.
 * Each lock starts just under the skin and its tip lifts off a little.
 */
export function coat(
  skin: SDF,
  path: V3[],
  rings: number,
  around: number,
  len: number,
  r: number,
  lift: number,
  rnd: () => number,
  keep: (p: THREE.Vector3) => boolean = () => true,
  flat = 0.55
): SDF[] {
  const curve = curve3(path);
  const locks: SDF[] = [];
  const side = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const at = (p: THREE.Vector3) => skin(p.x, p.y, p.z);
  for (let i = 0; i < rings; i++) {
    const t = (i + 0.5) / rings;
    const c = curve.getPointAt(t);
    const axis = curve.getTangentAt(t);
    side.set(1, 0, 0).addScaledVector(axis, -axis.x).normalize();
    fwd.crossVectors(side, axis);
    for (let j = 0; j < around; j++) {
      const a = ((j + (i % 2) * 0.5 + (rnd() - 0.5) * 0.3) / around) * Math.PI * 2;
      const out = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a));
      // walk in from outside until the skin is met
      const p = c.clone().addScaledVector(out, 0.2);
      for (let k = 0; k < 8; k++) p.addScaledVector(out, -at(p));
      if (Math.abs(at(p)) > 0.004 || !keep(p)) continue;
      const dir = axis.clone().multiplyScalar(-1);
      const n = out.clone();
      dir.addScaledVector(n, lift).normalize();
      const l = len * (0.75 + rnd() * 0.5);
      p.addScaledVector(n, -r * 0.1);
      const b = p.clone().addScaledVector(dir, l);
      locks.push(blade([p.x, p.y, p.z], [b.x, b.y, b.z], r, 0.0015, [n.x, n.y, n.z], flat));
    }
  }
  return locks;
}
