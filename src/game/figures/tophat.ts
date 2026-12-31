import * as THREE from 'three';
import { C, paint, phys, ramp, smoothLathe, type FigureDef } from './kit';
import { ellipsoid, roundCone, sculpt, smoothSubtract, smoothUnion, type V3 } from '../sdfSculpt';

/**
 * A magnate's silk top hat: waisted crown, brim rolled up at the sides, and a
 * broad satin ribbon with a bow in the player's colour. A theatre ticket is
 * tucked under the band - the one light accent on a black shape.
 */

/** Ellipse and roll of the brim: applied to every part that sits on the hat. */
function block(geo: THREE.BufferGeometry, normals = true): THREE.BufferGeometry {
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const r = Math.hypot(x, z);
    const side = r > 1e-6 ? (x / r) ** 2 : 0;
    const out = ramp(0.145, 0.24, r);
    p.setXYZ(i, x * (1 - 0.05 * out * side), p.getY(i) + out * (0.036 * side - 0.01 * (1 - side)), z * 1.1);
  }
  if (normals) geo.computeVertexNormals();
  return geo;
}

/** Radius of the crown at height y. */
const wall = (y: number) => 0.131 + 0.021 * ramp(0.12, 0.4, y) + 0.004 * ramp(0.12, 0.03, y);

export const tophat: FigureDef = {
  materials: (player) => ({
    silk: phys(
      { color: '#FFFFFF', roughness: 0.36, sheen: 0.5, sheenColor: '#7A7F92', sheenRoughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.22 },
      { scale: [240, 14, 240], bump: 0.0003 }
    ),
    satin: phys({ color: player, roughness: 0.32, clearcoat: 0.3, clearcoatRoughness: 0.3 }, { scale: [20, 300, 20], bump: 0.0006 }),
    card: phys({ color: '#FFFFFF', roughness: 0.7 }),
  }),
  sculpt: (s) => {
    const c = new THREE.Color();
    const ink = C('#1E1E25');
    const top = C('#33343D');
    const y0 = 0.03;
    const body: Array<[number, number]> = [[0.0, 0.0], [0.17, 0.0], [0.212, 0.004], [0.226, 0.012], [0.224, 0.021], [0.205, 0.021], [0.165, 0.018], [0.142, 0.026]];
    for (let i = 0; i <= 10; i++) body.push([wall(0.045 + i * 0.034), 0.045 + i * 0.034]);
    body.push([0.153, 0.4], [0.146, 0.409], [0.12, 0.411], [0.06, 0.408], [0, 0.407]);
    s.add(
      'silk',
      paint(block(smoothLathe(body, 60, 76)), (x, y, z, _nx, ny) => {
        // the crease where brim meets crown stays black; the tip is brushed lighter
        const crease = ramp(0.05, 0.02, Math.abs(Math.hypot(x, z) - 0.15)) * ramp(0.07, 0.02, y);
        return c.copy(ink).lerp(top, ramp(0.5, 1, ny) * ramp(0.35, 0.4, y)).multiplyScalar(1 - 0.6 * crease);
      }),
      [0, y0, 0]
    );
    // bound edge of the brim
    const edge = new THREE.TorusGeometry(0.2255, 0.0068, 8, 72);
    edge.rotateX(Math.PI / 2);
    edge.translate(0, 0.0135, 0);
    s.add('silk', block(edge), [0, y0, 0], [0, 0, 0], 1, '#2A2B33');
    // ribbon, in three soft pleats
    const N = 14;
    const band = new THREE.LatheGeometry(
      Array.from({ length: N + 1 }, (_, i) => {
        const y = 0.036 + (i / N) * 0.076;
        const pleat = 0.0022 * Math.abs(Math.sin((i / N) * Math.PI * 3));
        return new THREE.Vector2(wall(y) + (i === 0 || i === N ? 0 : 0.0045 + pleat), y);
      }),
      60
    );
    s.add('satin', block(band), [0, y0, 0]);
    // bow on the left side, turned towards the viewer
    s.inside(new THREE.Matrix4().makeRotationY(0.95).setPosition(0, y0 + 0.074, 0), () => {
      const R = 0.147;
      const loop = (x: number) =>
        smoothSubtract(
          smoothUnion(0.012, [
            ellipsoid([x * 0.044, 0.004, R + 0.004], [0.034, 0.027, 0.0135]),
            roundCone([x * 0.012, 0, R + 0.004], [x * 0.05, 0.004, R], 0.013, 0.021),
          ]),
          smoothUnion(0.004, [
            roundCone([x * 0.02, 0.004, R + 0.02], [x * 0.062, 0.013, R + 0.016], 0.003, 0.003),
            roundCone([x * 0.02, -0.002, R + 0.02], [x * 0.06, -0.007, R + 0.016], 0.003, 0.003),
          ]),
          0.006
        );
      const tail = (x: number): V3[] => [[x * 0.01, -0.008, R + 0.008], [x * 0.032, -0.036, R + 0.012]];
      const bow = smoothUnion(0.005, [
        loop(1),
        loop(-1),
        ellipsoid([0, 0, R + 0.011], [0.0125, 0.0165, 0.0125]),
        ...[-1, 1].map((x) => roundCone(tail(x)[0], tail(x)[1], 0.008, 0.0125)),
      ]);
      s.add('satin', sculpt(bow, [-0.085, -0.055, R - 0.03], [0.085, 0.04, R + 0.035], 0.0056, (_x, _y, _z, _nx, _ny, _nz, open) => c.setScalar(0.3 + 0.7 * open)));
    });
    // ticket under the ribbon
    s.inside(new THREE.Matrix4().makeRotationY(0.12).setPosition(0, y0, 0), () => {
      s.add('card', new THREE.BoxGeometry(0.056, 0.085, 0.003), [0, 0.134, 0.149], [0.1, 0, -0.16], 1, '#F3E6C8');
      s.add('card', new THREE.BoxGeometry(0.044, 0.004, 0.0036), [0.006, 0.161, 0.1522], [0.1, 0, -0.16], 1, '#A3271C');
      s.add('card', new THREE.BoxGeometry(0.034, 0.0032, 0.0036), [0.0045, 0.15, 0.1511], [0.1, 0, -0.16], 1, '#5A4636');
    });
  },
};
