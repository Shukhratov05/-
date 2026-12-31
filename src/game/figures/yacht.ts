import * as THREE from 'three';
import type { V3 } from '../sdfSculpt';
import { C, curve3, gold, noise3, paint, phys, pose, ramp, surface, taperedTube, type Clay, type FigureDef } from './kit';

/**
 * A classic racing yacht under full sail, heeling in a carved sea. Two filled
 * triangles over a slim hull are unmistakable even at twenty pixels; the jib
 * flies in the player's colour.
 */

const BOW = 0.215;
const STERN = -0.195;

/** Half beam, sheer (deck edge) and keel height along the hull, u = 0 stern .. 1 bow. */
const beam = (u: number) => 0.066 * Math.sin(Math.PI * (0.2 + 0.8 * u ** 0.92)) ** 0.72;
const sheer = (u: number) => 0.094 + 0.034 * ramp(0.35, 1, u) + 0.01 * ramp(0.4, 0, u);
const keel = (u: number) => 0.012 + (sheer(u) - 0.014) * ramp(0.62, 1, u) ** 1.4 + 0.052 * ramp(0.3, 0, u) ** 1.5;

const LACQUER = C('#6B2A14');
const LINE = C('#F2DFB6');
const BELOW = C('#2A1510');

function hull(s: Clay): void {
  const z = (u: number) => STERN + (BOW - STERN) * u;
  const side = surface(30, 28, (u, v) => {
    const a = (v * 2 - 1) * (Math.PI / 2);
    const x = beam(u) * Math.sign(a) * Math.abs(Math.sin(a)) ** 0.85;
    return [x, keel(u) + (sheer(u) - keel(u)) * (1 - Math.cos(a)) ** 0.8, z(u)];
  });
  const c = new THREE.Color();
  s.add(
    'varnish',
    paint(side, (_x, y, zz) => {
      const top = sheer((zz - STERN) / (BOW - STERN));
      // cream sheer stripe under the rail, dark below the waterline
      return c.copy(LACQUER).lerp(LINE, ramp(0.024, 0.02, top - y) * ramp(0.009, 0.013, top - y)).lerp(BELOW, ramp(0.052, 0.046, y));
    })
  );
  // transom
  s.add('varnish', surface(1, 12, (u, v) => {
    const a = (v * 2 - 1) * (Math.PI / 2);
    const x = beam(0) * Math.sign(a) * Math.abs(Math.sin(a)) ** 0.85;
    return u ? [x, keel(0) + (sheer(0) - keel(0)) * (1 - Math.cos(a)) ** 0.8, STERN] : [x, sheer(0), STERN];
  }), [0, 0, 0], [0, 0, 0], 1, '#6B2A14');
  s.add('teak', surface(24, 6, (u, v) => {
    const x = (v * 2 - 1) * beam(u) * 0.97;
    return [x, sheer(u) - 0.004 + 0.007 * (1 - (v * 2 - 1) ** 2), z(u)];
  }));
  for (const x of [-1, 1]) {
    const rail = Array.from({ length: 9 }, (_, i) => [x * beam(i / 8) * 0.99, sheer(i / 8) + 0.002, z(i / 8)] as V3);
    s.add('gold', taperedTube(curve3(rail), () => 0.0042, 28, 6));
  }
  // coach roof with a skylight, cockpit coaming, wheel
  const roof = surface(12, 10, (u, v) => {
    const a = v * Math.PI;
    const w = 0.031 * Math.sin(Math.PI * (0.12 + 0.76 * u)) ** 0.4;
    return [-Math.cos(a) * w, sheer(0.5) - 0.004 + 0.03 * Math.sin(a) ** 0.55 * Math.sin(Math.PI * (0.04 + 0.92 * u)) ** 0.3, -0.05 + 0.125 * u];
  });
  s.add('varnish', roof, [0, 0, 0], [0, 0, 0], 1, '#A2572A');
  s.add('gold', new THREE.TorusGeometry(0.017, 0.0026, 6, 20), [0, sheer(0.15) + 0.022, -0.125], [0, 0, 0]);
}

/** Triangle of canvas between three corners, blown out along `belly`. */
function sail(tack: V3, head: V3, clew: V3, belly: V3, leech: number): THREE.BufferGeometry {
  const T = new THREE.Vector3(...tack);
  const H = new THREE.Vector3(...head);
  const K = new THREE.Vector3(...clew);
  const out = T.clone().sub(K).setY(0).normalize();
  const geo = surface(14, 10, (u, v) => {
    // u runs up, v from the luff to the leech
    const luff = T.clone().lerp(H, u);
    const edge = K.clone().lerp(H, u).addScaledVector(out, -leech * Math.sin(Math.PI * u));
    const p = luff.lerp(edge, v);
    const b = Math.sin(Math.PI * v ** 0.75) * (1 - u) ** 0.6 * (0.55 + 0.45 * ramp(0, 0.2, u));
    return [p.x + belly[0] * b, p.y + belly[1] * b, p.z + belly[2] * b];
  });
  const c = new THREE.Color();
  const pos = geo.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    // cloths sewn edge to edge, a little darker along the seams and the edges
    const u = Math.floor(i / 11) / 14;
    const v = (i % 11) / 10;
    const seam = Math.floor(i / 11) % 3 === 0 ? 0.8 : 1;
    c.setScalar(seam * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.8))) * (0.86 + 0.14 * u)).toArray(col, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

const DEEP = C('#0F4656');
const CREST = C('#3E93A0');
const FOAM = C('#F1F6F2');

/** A round slab of sea, with the bow wave and the wake cut into it. */
function sea(s: Clay): void {
  const R = 0.205;
  const height = (x: number, z: number) => {
    const swell = 0.009 * Math.sin(z * 34 + x * 12 + 1) + 0.006 * Math.sin(x * 40 - z * 17);
    const along = (z - STERN) / (BOW - STERN);
    const off = Math.abs(x) - beam(Math.min(1, Math.max(0, along))) - 0.012 - Math.max(0, 1 - along) * 0.05;
    const wave = 0.02 * Math.exp(-((off / 0.016) ** 2)) * ramp(-0.05, 0.2, along) * ramp(1.05, 0.95, along);
    return 0.045 + swell + wave;
  };
  const top = surface(20, 64, (u, v) => {
    const a = -v * Math.PI * 2;
    const r = R * u * (1 + 0.02 * Math.sin(a * 7));
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    return [x, u === 1 ? 0 : height(x, z) * (u > 0.94 ? 0.75 : 1), z];
  });
  const c = new THREE.Color();
  s.add(
    'water',
    paint(top, (x, y, z) => {
      const h = y - 0.045;
      const f = ramp(0.011, 0.02, h + 0.008 * (noise3(x * 70, 0, z * 70) - 0.5));
      return c.lerpColors(DEEP, CREST, ramp(-0.012, 0.014, h)).lerp(FOAM, f);
    })
  );
}

export const yacht: FigureDef = {
  materials: (player) => ({
    varnish: phys({ color: '#FFFFFF', roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.06 }),
    teak: phys({ color: '#C08A52', roughness: 0.6 }, { planks: { freq: 95, seam: 0.1 } }),
    canvas: phys({ color: '#F4EAD6', roughness: 0.8, side: THREE.DoubleSide }),
    jib: phys({ color: player, roughness: 0.7, side: THREE.DoubleSide }),
    water: phys({ color: '#FFFFFF', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08 }, { scale: 60, bump: 0.002 }),
    gold: gold(),
  }),
  sculpt: (s) => {
    sea(s);
    s.inside(pose([0, 0.012, 0], -3, 0, -7), () => {
      hull(s);
      const mastZ = 0.045;
      const foot = 0.1;
      const top = 0.56;
      s.add('varnish', taperedTube(curve3([[0, foot, mastZ], [0, top, mastZ - 0.012]]), (t) => 0.0085 - 0.004 * t, 6, 10), [0, 0, 0], [0, 0, 0], 1, '#B4703A');
      // boom swung out to starboard, sails filled from port
      const end: V3 = [0.105, 0.152, -0.15];
      s.add('varnish', taperedTube(curve3([[0, 0.146, mastZ], end]), () => 0.0058, 4, 8), [0, 0, 0], [0, 0, 0], 1, '#B4703A');
      s.add('canvas', sail([0.004, 0.156, mastZ - 0.008], [0.002, top - 0.012, mastZ - 0.018], [end[0], 0.16, end[2]], [0.03, 0, 0.045], 0.03));
      s.add('jib', sail([0.004, 0.138, BOW - 0.004], [0.003, 0.5, mastZ + 0.008], [0.085, 0.142, 0.03], [0.045, 0, 0.035], 0.002));
      // stays
      const stay = (a: V3, b: V3) => s.add('gold', taperedTube(curve3([a, b]), () => 0.0016, 2, 5));
      stay([0, 0.13, BOW], [0, 0.51, mastZ - 0.004]);
      stay([0, sheer(0), STERN], [0, top, mastZ - 0.012]);
      for (const x of [-1, 1]) stay([x * 0.062, 0.108, mastZ - 0.02], [0, 0.44, mastZ - 0.008]);
      s.add('gold', new THREE.SphereGeometry(0.0075, 10, 8), [0, top + 0.004, mastZ - 0.012]);
      // pennant at the masthead
      s.add('jib', surface(6, 2, (u, v) => [0.004 + u * 0.055, top - 0.004 - 0.026 * (v * (1 - u) + u * 0.4), mastZ - 0.018 - u * 0.03 + 0.006 * Math.sin(u * 9)]));
    });
  },
};
