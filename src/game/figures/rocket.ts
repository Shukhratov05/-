import * as THREE from 'three';
import { sculpt, smoothUnion, sphere, type SDF } from '../sdfSculpt';
import { C, curve3, darkGlass, dice, gradient, paint, phys, plate, ramp, smoothLathe, taperedTube, type FigureDef } from './kit';

/**
 * A pulp-magazine rocket at the moment of lift-off, standing on a column of
 * fire and rolling smoke. Nose and fins wear the player's colour.
 */

const Y = 0.13;
const FIRE = gradient([[0, '#FFF1B8'], [0.35, '#FFC23A'], [0.7, '#F9760F'], [1, '#CC2C0A']]);
/** Body radius by height: a cigar, fullest at two fifths. */
const SKIN: Array<[number, number]> = [
  [0.044, 0],
  [0.064, 0.045],
  [0.0785, 0.12],
  [0.083, 0.2],
  [0.078, 0.28],
  [0.064, 0.355],
  [0.042, 0.42],
  [0.019, 0.468],
  [0, 0.486],
];

export const rocket: FigureDef = {
  materials: (player) => ({
    enamel: phys({ color: player, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }),
    white: phys({ color: '#FFFFFF', roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.1 }),
    brass: phys({ color: '#C99A4E', metalness: 1, roughness: 0.28 }),
    steel: phys({ color: '#5B5552', metalness: 1, roughness: 0.4 }),
    glass: darkGlass(),
    smoke: phys({ color: '#FFFFFF', roughness: 0.95 }),
    fire: new THREE.MeshBasicMaterial({ color: '#FFFFFF' }),
  }),
  sculpt: (s) => {
    const c = new THREE.Color();
    const profile = new THREE.SplineCurve(SKIN.map(([r, y]) => new THREE.Vector2(r, y)));
    const radius = (y: number) => {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 18; i++) {
        const m = (lo + hi) / 2;
        if (profile.getPointAt(m).y < y) lo = m;
        else hi = m;
      }
      return profile.getPointAt(lo).x;
    };
    const nose = 0.36;
    const shell = (y0: number, y1: number, grow: number, n: number) =>
      new THREE.LatheGeometry(
        Array.from({ length: n + 1 }, (_, i) => {
          const y = y0 + ((y1 - y0) * i) / n;
          return new THREE.Vector2(Math.max(0, radius(y) + grow), y);
        }),
        48
      );
    s.add(
      'white',
      paint(shell(0, nose, 0, 44), (_x, y) => {
        // riveted belts: thin dark seams between the plates, soot at the tail
        const seam = Math.min(Math.abs(y - 0.085), Math.abs(y - 0.165)) < 0.004 ? 0.45 : 1;
        return c.set('#F3EEE2').multiplyScalar(seam * (0.62 + 0.38 * ramp(0, 0.07, y)));
      }),
      [0, Y, 0]
    );
    s.add('enamel', shell(nose - 0.002, 0.4855, 0.0025, 22), [0, Y, 0]);
    s.add('brass', new THREE.TorusGeometry(radius(nose) + 0.002, 0.0062, 8, 44), [0, Y + nose, 0], [Math.PI / 2, 0, 0]);
    s.add('brass', taperedTube(curve3([[0, 0.48, 0], [0, 0.524, 0]]), (t) => 0.0045 - 0.0028 * t, 3, 8), [0, Y, 0]);
    s.add('brass', new THREE.SphereGeometry(0.008, 12, 8), [0, Y + 0.527, 0]);
    // band of enamel round the waist
    s.add('enamel', shell(0.105, 0.145, 0.0022, 6), [0, Y, 0]);
    // one porthole front and back; a pair of them would look like eyes
    for (const a of [0, Math.PI]) {
      const y = 0.262;
      s.inside(new THREE.Matrix4().makeRotationY(a).setPosition(0, Y, 0), () => {
        s.add('brass', new THREE.TorusGeometry(0.031, 0.0088, 10, 28), [0, y, radius(y) - 0.004], [-0.13, 0, 0]);
        s.add('glass', new THREE.SphereGeometry(0.031, 20, 12), [0, y, radius(y) - 0.008], [-0.13, 0, 0], [1, 1, 0.45]);
      });
    }
    // four swept fins
    const fin = new THREE.Shape();
    fin.moveTo(-0.03, 0.17);
    fin.bezierCurveTo(0.035, 0.14, 0.112, 0.075, 0.122, -0.07);
    fin.quadraticCurveTo(0.122, -0.086, 0.106, -0.078);
    fin.bezierCurveTo(0.075, -0.035, 0.03, -0.01, -0.03, 0.005);
    fin.closePath();
    const finGeo = plate(fin, 0.011, 0.005, 12, 3);
    for (let i = 0; i < 4; i++) {
      s.inside(new THREE.Matrix4().makeRotationY((i / 4) * Math.PI * 2 + Math.PI / 4), () => {
        s.add('enamel', finGeo, [0.074, Y + 0.012, 0]);
      });
    }
    // engine bell and the flame
    s.add('steel', smoothLathe([[0.03, 0.01], [0.034, -0.008], [0.05, -0.03], [0.046, -0.031], [0.028, -0.008]], 32, 20), [0, Y, 0]);
    s.add('fire', paint(smoothLathe([[0, 0.012], [0.038, 0.004], [0.052, -0.03], [0.046, -0.066], [0.028, -0.115]], 24, 20), (_x, y) => FIRE((0.012 - y) / 0.125)), [0, Y - 0.018, 0]);
    // smoke: a wreath of soft balls, lit from inside by the fire
    const rnd = dice(23);
    const puffs: SDF[] = [];
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2 + rnd() * 0.2;
      const r = 0.135 + (i % 2) * 0.022 + rnd() * 0.01;
      const size = 0.036 + rnd() * 0.02;
      puffs.push(sphere([Math.sin(a) * r, size * (0.45 + rnd() * 0.35), Math.cos(a) * r], size));
      if (i % 2) puffs.push(sphere([Math.sin(a + 0.2) * 0.1, 0.02 + rnd() * 0.014, Math.cos(a + 0.2) * 0.1], 0.036));
    }
    const grey = C('#EDE8DE');
    const dark = C('#5F5A57');
    s.add(
      'smoke',
      sculpt(smoothUnion(0.012, puffs), [-0.225, 0, -0.225], [0.225, 0.095, 0.225], 0.0092, (x, y, z, nx, _ny, nz, open) => {
        const r = Math.hypot(x, z);
        const lit = ramp(0.16, 0.05, r) * ramp(0.5, -0.6, (nx * x + nz * z) / (r || 1)) + ramp(0.11, 0.05, r);
        return c.copy(dark).lerp(grey, ramp(0.45, 1, open) * (0.4 + 0.6 * ramp(0, 0.07, y))).lerp(FIRE(0.45), Math.min(1, lit) * 0.9);
      })
    );
  },
};
