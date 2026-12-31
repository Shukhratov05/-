import * as THREE from 'three';
import { ellipsoid, onSurface, roundCone, sculpt, smoothSubtract, smoothUnion, type SDF, type V3 } from '../sdfSculpt';
import { chrome, curve3, darkGlass, phys, plate, taperedTube, type FigureDef } from './kit';

/**
 * Grand-prix racer of the 1930s in the player's enamel: long bonnet, boat
 * tail, fat tyres on wire wheels. Short wheelbase and big wheels, as in a tin
 * toy, so that all four stand on the base and still read when tiny.
 */

const WHEEL = 0.07;
const AXLES: Array<[number, number]> = [
  [0.108, 0.128],
  [0.112, -0.122],
];

function coachwork(): SDF {
  let d = smoothUnion(0.03, [
    roundCone([0, 0.094, 0.165], [0, 0.104, 0.0], 0.046, 0.061),
    roundCone([0, 0.104, 0.0], [0, 0.092, -0.205], 0.061, 0.013),
    ellipsoid([0, 0.142, 0.005], [0.046, 0.022, 0.05]), // scuttle
    roundCone([0, 0.158, -0.108], [0, 0.104, -0.205], 0.021, 0.009), // headrest running down into the tail
    ellipsoid([0, 0.07, -0.02], [0.056, 0.03, 0.16]), // belly pan
  ]);
  const cuts: Array<[SDF, number]> = [
    [ellipsoid([0, 0.172, -0.052], [0.037, 0.05, 0.05]), 0.007],
    [roundCone([0, 0.1605, 0.03], [0, 0.147, 0.17], 0.0022, 0.0022), 0.003], // bonnet hinge
  ];
  for (const [cut, k] of cuts) d = smoothSubtract(d, cut, k);
  return d;
}

export const car: FigureDef = {
  materials: (player) => ({
    enamel: phys({ color: player, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04 }),
    rubber: phys({ color: '#1B1B1D', roughness: 0.85 }),
    leather: phys({ color: '#8A4B24', roughness: 0.5, clearcoat: 0.2 }, { kind: 'cells', scale: 140, bump: 0.001, tint: 0.12 }),
    chrome: chrome(),
    ivory: phys({ color: '#FFFFFF', roughness: 0.4, clearcoat: 0.5 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#FFF3CF', emissive: '#FFE1A0', emissiveIntensity: 0.9, roughness: 0.15 }),
    glass: darkGlass(),
  }),
  sculpt: (s) => {
    s.inside(new THREE.Matrix4().makeScale(1.24, 1.24, 1.24), () => {
      // oil and shadow gather in the shut lines
      const c = new THREE.Color();
      const body = coachwork();
      s.add('enamel', sculpt(body, [-0.07, 0.03, -0.225], [0.07, 0.19, 0.22], 0.0066, (_x, _y, _z, _nx, _ny, _nz, open) => c.setScalar(0.25 + 0.75 * open)));
      // radiator shell with vertical bars
      s.add('glass', new THREE.CircleGeometry(1, 28), [0, 0.095, 0.2125], [0, 0, 0], [0.036, 0.041, 1]);
      s.add('chrome', new THREE.TorusGeometry(0.036, 0.0072, 10, 32), [0, 0.095, 0.2085], [0, 0, 0], [1, 1.14, 1.3]);
      for (let i = -3; i <= 3; i++) {
        const h = 0.08 * Math.sqrt(1 - (i / 3.7) ** 2);
        s.add('chrome', new THREE.CylinderGeometry(0.0019, 0.0019, h, 6), [i * 0.0092, 0.095, 0.2135]);
      }
      s.add('chrome', new THREE.SphereGeometry(0.0085, 12, 8), [0, 0.146, 0.192], [0, 0, 0], [1, 1.2, 1]);
      // cockpit: seat, wheel, aero screen
      s.add('leather', new THREE.SphereGeometry(0.034, 18, 12), [0, 0.14, -0.076], [0.35, 0, 0], [0.95, 0.95, 0.5]);
      s.add('leather', new THREE.TorusGeometry(0.0215, 0.0032, 6, 22), [0, 0.158, -0.03], [-0.5, 0, 0]);
      s.add('chrome', new THREE.TorusGeometry(0.03, 0.0032, 6, 20, Math.PI), [0, 0.158, 0.004], [-0.35, 0, 0], [1.1, 0.95, 1]);
      s.add('glass', new THREE.CircleGeometry(0.03, 20, 0, Math.PI), [0, 0.158, 0.004], [-0.35, 0, 0], [1.1, 0.95, 1]);
      for (const x of [-1, 1]) {
        s.add('chrome', new THREE.SphereGeometry(0.0195, 16, 12), [x * 0.05, 0.123, 0.176], [0, 0, 0], [1, 1, 0.9]);
        s.add('lamp', new THREE.SphereGeometry(0.0165, 14, 10), [x * 0.05, 0.123, 0.184], [0, 0, 0], [1, 1, 0.75]);
        // louvres in the bonnet
        for (let i = 0; i < 6; i++) {
          const z = 0.036 + i * 0.0165;
          const at = (y: number, dz: number) => onSurface(body, [x * 0.09, y, z + dz], [0, 0.095, z + dz]);
          s.add('rubber', taperedTube(curve3([at(0.121, 0.005), at(0.109, 0.002), at(0.096, -0.002)]), () => 0.0026, 5, 6));
        }
        // racing number on the tail
        const at: V3 = [x * 0.0455, 0.108, -0.093];
        s.add('ivory', new THREE.CylinderGeometry(0.029, 0.029, 0.012, 28), at, [0, x * 0.24, Math.PI / 2], 1, '#F4EBD6');
        const seven = new THREE.Shape([
          [-0.011, 0.016], [0.012, 0.016], [0.012, 0.0095], [0.0005, -0.016], [-0.0075, -0.016], [0.0035, 0.0085], [-0.011, 0.0085],
        ].map(([a, b]) => new THREE.Vector2(a, b)));
        s.add('ivory', plate(seven, 0.003, 0), [at[0] + x * 0.0062, at[1], at[2]], [0, x * (Math.PI / 2 + 0.24), 0], 1, '#1B1A1A');
        // exhaust pipes sweeping back
        if (x > 0) {
          s.add('chrome', taperedTube(curve3([[0.052, 0.082, 0.1], [0.075, 0.07, 0.07], [0.08, 0.064, 0], [0.078, 0.062, -0.08], [0.066, 0.064, -0.215]]), (t) => 0.0088 + 0.002 * t, 24, 9));
          for (const z of [0.02, 0.048]) s.add('chrome', taperedTube(curve3([[0.056, 0.085, z], [0.074, 0.078, z - 0.008], [0.079, 0.065, z - 0.026]]), () => 0.0062, 8, 7));
        }
      }
      const tyre = new THREE.TorusGeometry(WHEEL - 0.0195, 0.0195, 12, 30);
      const spoke = new THREE.CylinderGeometry(0.0021, 0.0021, WHEEL - 0.024, 5);
      for (const [x0, z] of AXLES) {
        s.add('chrome', new THREE.CylinderGeometry(0.0062, 0.0062, x0 * 2, 10), [0, WHEEL, z], [0, 0, Math.PI / 2]);
        for (const side of [-1, 1]) {
          const x = x0 * side;
          s.add('rubber', tyre, [x, WHEEL, z], [0, Math.PI / 2, 0], [1, 1, 1.15]);
          s.add('ivory', new THREE.TorusGeometry(WHEEL - 0.021, 0.0026, 6, 30), [x + side * 0.0215, WHEEL, z], [0, Math.PI / 2, 0], 1, '#E9DFC8');
          s.add('chrome', new THREE.TorusGeometry(WHEEL - 0.034, 0.0042, 6, 28), [x + side * 0.012, WHEEL, z], [0, Math.PI / 2, 0]);
          s.add('rubber', new THREE.CylinderGeometry(WHEEL - 0.034, WHEEL - 0.034, 0.012, 24), [x, WHEEL, z], [0, 0, Math.PI / 2]);
          for (let k = 0; k < 10; k++) {
            const a = (k / 10) * Math.PI * 2;
            s.add('chrome', spoke, [x + side * 0.012, WHEEL + Math.cos(a) * 0.02, z + Math.sin(a) * 0.02], [a, 0, 0]);
          }
          s.add('chrome', new THREE.CylinderGeometry(0.0085, 0.0135, 0.02, 14), [x + side * 0.018, WHEEL, z], [0, 0, (-side * Math.PI) / 2]);
        }
      }
    });
  },
};
