import * as THREE from 'three';
import { placed, relief, roundBox, sculpt, smoothSubtract, smoothUnion, type SDF } from '../sdfSculpt';
import { C, dice, noise3, pose, ramp, type Clay } from './kit';

/** A flat-topped outcrop of split stone to stand a creature on. Needs a 'rock' material. */
export function boulder(s: Clay, radius: number, height: number, seed: number, [dark, light]: [string, string]): void {
  const rnd = dice(seed * 7919);
  const stones: SDF[] = [];
  for (let i = 0; i < 8; i++) {
    const a = ((i + rnd() * 0.5) / 8) * Math.PI * 2;
    const h = height * (0.42 + rnd() * 0.3);
    const w = radius * (0.34 + rnd() * 0.12);
    const m = pose([Math.cos(a) * (radius - w), h * 0.75, Math.sin(a) * (radius - w)], (rnd() - 0.5) * 22, rnd() * 180, (rnd() - 0.5) * 22);
    stones.push(placed(roundBox([0, 0, 0], [w, h * 0.8, w * 0.8], 0.012), m));
  }
  stones.push(placed(roundBox([0, 0, 0], [radius * 0.68, height * 0.5, radius * 0.62], 0.014), pose([0, height * 0.5, 0], 0, 20)));
  const rough = (x: number, y: number, z: number) => (noise3(x * 45, y * 70, z * 45) - 0.5) * 0.007;
  const flat: SDF = (_x, y) => height - y;
  const sdf = smoothSubtract(relief(smoothUnion(0.008, stones), rough), flat, 0.004);
  const a = C(dark);
  const b = C(light);
  const c = new THREE.Color();
  s.add(
    'rock',
    sculpt(sdf, [-radius * 1.05, 0, -radius * 1.05], [radius * 1.05, height + 0.004, radius * 1.05], 0.0095, (x, y, z, _nx, ny, _nz, open) =>
      c
        .lerpColors(a, b, ramp(0.2, 0.95, ny * 0.6 + open * 0.4) * (0.75 + 0.25 * noise3(x * 20, y * 20, z * 20)))
        .multiplyScalar(0.45 + 0.55 * open)
    )
  );
}
