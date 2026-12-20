import * as THREE from 'three';
import {
  cachedSculpt,
  ellipsoid,
  polygonize,
  roundCone,
  smoothUnion,
  sphere,
  tubeAlong,
  type SDF,
} from './sdfSculpt';

/**
 * Player tokens, built as cast-metal collectible figurines.
 *
 * One look for all 12: polished silver or gold bodies, with enamel details
 * in the player's colour so two players with the same token still differ.
 * Every model faces +Z and stands on y = BASE_Y (top of the shared pedestal).
 */

const BASE_Y = 0.09;

interface TokenMaterials {
  silver: THREE.MeshPhysicalMaterial;
  gold: THREE.MeshPhysicalMaterial;
  enamel: THREE.MeshPhysicalMaterial;
  dark: THREE.MeshPhysicalMaterial;
  glow: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
}

function makeMaterials(colorHex: string): TokenMaterials {
  const color = new THREE.Color(colorHex);
  return {
    silver: new THREE.MeshPhysicalMaterial({
      color: '#BFC7D2',
      metalness: 1,
      roughness: 0.27,
      clearcoat: 0.5,
      clearcoatRoughness: 0.12,
    }),
    gold: new THREE.MeshPhysicalMaterial({
      color: '#F0C25A',
      metalness: 1,
      roughness: 0.22,
      clearcoat: 0.4,
      emissive: '#5A3A08',
      emissiveIntensity: 0.12,
    }),
    enamel: new THREE.MeshPhysicalMaterial({
      color,
      metalness: 0.15,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      emissive: color,
      emissiveIntensity: 0.18,
    }),
    dark: new THREE.MeshPhysicalMaterial({
      color: '#161B26',
      metalness: 0.7,
      roughness: 0.32,
      clearcoat: 0.8,
      clearcoatRoughness: 0.1,
    }),
    glow: new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#0B1220',
      metalness: 0.2,
      roughness: 0.04,
      clearcoat: 1,
      emissive: color,
      emissiveIntensity: 0.22,
    }),
  };
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

type P2 = [number, number];

function add(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1]
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Lathe through a smooth Catmull-Rom spline of profile points (radius, height). */
function smoothLathe(points: P2[], segments = 56, samples = 72): THREE.LatheGeometry {
  const curve = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)));
  const pts = curve.getSpacedPoints(samples).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  return new THREE.LatheGeometry(pts, segments);
}

/** Lathe through the points as given (keeps sharp edges). */
function lathe(points: P2[], segments = 56): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    segments
  );
}

/** Tube whose radius follows radiusAt(t), t = 0..1. */
function taperedTube(
  curve: THREE.Curve<THREE.Vector3>,
  radiusAt: (t: number) => number,
  tubular = 48,
  radial = 14
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubular, false);
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, p);
    const r = Math.max(0.0008, radiusAt(t));
    for (let j = 0; j <= radial; j++) {
      const v = (j / radial) * Math.PI * 2;
      const s = Math.sin(v);
      const c = -Math.cos(v);
      n.set(
        c * frames.normals[i].x + s * frames.binormals[i].x,
        c * frames.normals[i].y + s * frames.binormals[i].y,
        c * frames.normals[i].z + s * frames.binormals[i].z
      ).normalize();
      nor.push(n.x, n.y, n.z);
      pos.push(p.x + r * n.x, p.y + r * n.y, p.z + r * n.z);
    }
  }
  for (let i = 1; i <= tubular; i++) {
    for (let j = 1; j <= radial; j++) {
      const a = (radial + 1) * (i - 1) + (j - 1);
      const b = (radial + 1) * i + (j - 1);
      const c = (radial + 1) * i + j;
      const d = (radial + 1) * (i - 1) + j;
      idx.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return geo;
}

function curve3(points: Array<[number, number, number]>): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
}

/** Small turned plinth that the cast pieces stand on. */
function addPlinth(parent: THREE.Object3D, m: TokenMaterials, radius = 0.15): number {
  add(
    parent,
    lathe([
      [0, 0],
      [radius, 0],
      [radius + 0.008, 0.012],
      [radius, 0.026],
      [radius * 0.86, 0.034],
      [radius * 0.8, 0.05],
      [radius * 0.84, 0.062],
      [0, 0.062],
    ]),
    m.silver
  );
  add(parent, new THREE.TorusGeometry(radius * 0.84, 0.009, 12, 48), m.enamel, [0, 0.062, 0], [Math.PI / 2, 0, 0]);
  return 0.062;
}


/** Adds a sculpted (marching-cubes) mesh; the geometry is cached and shared. */
function addSculpt(
  parent: THREE.Object3D,
  key: string,
  make: () => SDF,
  bounds: [[number, number, number], [number, number, number]],
  mat: THREE.Material,
  res = 72
): THREE.Mesh {
  const geo = cachedSculpt(key, () => polygonize(make(), bounds[0], bounds[1], res));
  const mesh = add(parent, geo, mat);
  mesh.userData.sharedGeometry = true;
  return mesh;
}

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

function buildTopHat(g: THREE.Group, m: TokenMaterials): void {
  const hat = new THREE.Group();
  g.add(hat);
  add(
    hat,
    smoothLathe([
      [0, 0],
      [0.19, 0.0],
      [0.228, 0.006],
      [0.24, 0.022],
      [0.226, 0.032],
      [0.19, 0.03],
      [0.15, 0.034],
      [0.141, 0.07],
      [0.138, 0.2],
      [0.144, 0.32],
      [0.152, 0.352],
      [0.146, 0.366],
      [0.1, 0.371],
      [0, 0.372],
    ]),
    m.silver,
    [0, 0, 0],
    [0, 0, 0],
    [1, 1, 0.9]
  );
  add(hat, new THREE.CylinderGeometry(0.1435, 0.1445, 0.055, 56, 1, true), m.enamel, [0, 0.068, 0], [0, 0, 0], [1, 1, 0.9]);
  add(hat, new THREE.TorusGeometry(0.144, 0.006, 8, 56), m.gold, [0, 0.096, 0], [Math.PI / 2, 0, 0], [1, 0.9, 1]);
  add(hat, new THREE.TorusGeometry(0.144, 0.006, 8, 56), m.gold, [0, 0.041, 0], [Math.PI / 2, 0, 0], [1, 0.9, 1]);
  // buckle
  add(hat, new THREE.TorusGeometry(0.022, 0.006, 8, 4), m.gold, [0, 0.068, 0.131], [0, 0, Math.PI / 4]);
  hat.scale.setScalar(1.12);
}

function buildCar(g: THREE.Group, m: TokenMaterials): void {
  const car = new THREE.Group();
  g.add(car);
  const wheelR = 0.075;
  const axleY = wheelR + 0.012;

  // Torpedo body (lathe axis turned to +Z), in enamel
  const bodyGeo = smoothLathe([
    [0, -0.3],
    [0.035, -0.292],
    [0.082, -0.25],
    [0.108, -0.16],
    [0.118, -0.04],
    [0.116, 0.08],
    [0.108, 0.18],
    [0.094, 0.25],
    [0.07, 0.282],
    [0, 0.29],
  ]);
  bodyGeo.rotateX(Math.PI / 2);
  const body = add(car, bodyGeo, m.enamel, [0, axleY + 0.06, 0], [0, 0, 0], [1, 0.78, 1]);
  body.castShadow = true;

  // Cockpit: dark seat well + chrome rim + windscreen
  add(car, new THREE.CylinderGeometry(0.07, 0.07, 0.03, 40), m.dark, [0, axleY + 0.135, -0.07], [0, 0, 0], [1, 1, 1.35]);
  add(car, new THREE.TorusGeometry(0.07, 0.008, 10, 40), m.silver, [0, axleY + 0.15, -0.07], [Math.PI / 2, 0, 0], [1, 1.35, 1]);
  add(car, new THREE.TorusGeometry(0.05, 0.006, 8, 24, Math.PI), m.silver, [0, axleY + 0.15, 0.03], [0, 0, 0], [1.2, 0.9, 1]);
  add(car, new THREE.TorusGeometry(0.03, 0.005, 8, 24), m.dark, [0, axleY + 0.17, 0.005], [-0.9, 0, 0]);
  // Headrest fairing behind the seat
  add(car, new THREE.SphereGeometry(0.05, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), m.enamel, [0, axleY + 0.14, -0.17], [0, 0, 0], [0.8, 0.9, 1.6]);

  // Grille ring + bars at the nose
  add(car, new THREE.TorusGeometry(0.062, 0.008, 10, 36), m.silver, [0, axleY + 0.06, 0.272], [0, 0, 0], [1, 0.8, 1]);
  for (let i = -2; i <= 2; i++) {
    add(car, new THREE.BoxGeometry(0.006, 0.08, 0.006), m.silver, [i * 0.022, axleY + 0.06, 0.276]);
  }
  // Headlights
  for (const sx of [-1, 1]) {
    add(car, new THREE.SphereGeometry(0.026, 20, 14), m.silver, [sx * 0.105, axleY + 0.075, 0.2]);
    add(car, new THREE.SphereGeometry(0.019, 16, 12), new THREE.MeshStandardMaterial({ color: '#FFF7D6', emissive: '#FFE8A3', emissiveIntensity: 1.6 }), [sx * 0.105, axleY + 0.075, 0.215]);
  }

  // Wheels with spokes and chrome fenders
  const tireGeo = new THREE.TorusGeometry(wheelR - 0.02, 0.022, 14, 36);
  for (const [sx, sz] of [[-1, 0.17], [1, 0.17], [-1, -0.18], [1, -0.18]] as const) {
    const x = sx * 0.13;
    add(car, tireGeo, m.dark, [x, axleY, sz], [0, Math.PI / 2, 0]);
    add(car, new THREE.CylinderGeometry(0.03, 0.03, 0.03, 24), m.silver, [x, axleY, sz], [0, 0, Math.PI / 2]);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      add(car, new THREE.BoxGeometry(0.006, wheelR - 0.025, 0.006), m.silver, [x + sx * 0.004, axleY + Math.cos(a) * 0.026, sz + Math.sin(a) * 0.026], [a, 0, 0]);
    }
    add(car, new THREE.TorusGeometry(wheelR + 0.012, 0.014, 10, 28, Math.PI * 0.9), m.enamel, [x, axleY, sz], [0, Math.PI / 2, Math.PI * 0.05]);
  }
  // Running boards and exhaust
  for (const sx of [-1, 1]) {
    add(car, new THREE.BoxGeometry(0.03, 0.01, 0.2), m.dark, [sx * 0.12, axleY - 0.005, 0]);
  }
  add(car, taperedTube(curve3([[0.1, axleY + 0.02, 0.08], [0.12, axleY + 0.0, -0.05], [0.12, axleY + 0.0, -0.26]]), () => 0.011), m.silver);
  car.scale.setScalar(1.05);
}

function buildKnight(g: THREE.Group, m: TokenMaterials): void {
  const top = addPlinth(g, m, 0.16);
  const k = new THREE.Group();
  k.position.y = top;
  g.add(k);
  addSculpt(
    k,
    'knight',
    () =>
      smoothUnion(0.045, [
        ellipsoid([0, 0.07, 0.0], [0.11, 0.08, 0.1]),
        roundCone([0, 0.08, -0.01], [0, 0.26, -0.03], 0.09, 0.068),
        ellipsoid([0, 0.31, 0.0], [0.062, 0.068, 0.08]),
        ellipsoid([0, 0.27, 0.05], [0.058, 0.06, 0.07]),
        roundCone([0, 0.31, 0.04], [0, 0.205, 0.165], 0.05, 0.034),
        ellipsoid([0, 0.205, 0.165], [0.036, 0.03, 0.03]),
        ellipsoid([0, 0.16, 0.06], [0.075, 0.06, 0.06]),
        roundCone([0.032, 0.35, -0.01], [0.038, 0.43, -0.03], 0.024, 0.004),
        roundCone([-0.032, 0.35, -0.01], [-0.038, 0.43, -0.03], 0.024, 0.004),
      ]),
    [[-0.13, -0.02, -0.14], [0.13, 0.45, 0.22]],
    m.silver
  );
  // Enamel mane down the back of the neck
  const mane = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.39, -0.035),
    new THREE.Vector3(0, 0.33, -0.075),
    new THREE.Vector3(0, 0.22, -0.1),
    new THREE.Vector3(0, 0.1, -0.11),
  ]);
  add(k, taperedTube(mane, (t) => 0.022 * Math.sin(Math.PI * (0.08 + t * 0.85)) + 0.004), m.enamel, [0, 0, 0], [0, 0, 0], [1.4, 1, 1]);
  for (const sx of [-1, 1]) {
    add(k, new THREE.SphereGeometry(0.014, 14, 10), m.dark, [sx * 0.055, 0.315, 0.06], [0, 0, 0], [0.6, 1, 1.2]);
    add(k, new THREE.SphereGeometry(0.006, 10, 8), m.dark, [sx * 0.016, 0.205, 0.193]);
  }
  // Bridle in gold
  add(k, new THREE.TorusGeometry(0.045, 0.006, 8, 32), m.gold, [0, 0.24, 0.125], [0, Math.PI / 2, 0.9], [1, 1, 1.05]);
  g.scale.setScalar(1.12);
}

function buildWolf(g: THREE.Group, m: TokenMaterials): void {
  const top = addPlinth(g, m, 0.17);
  const w = new THREE.Group();
  w.position.y = top;
  g.add(w);
  // Seated wolf looking up, sculpted as one smooth body
  addSculpt(
    w,
    'wolf',
    () =>
      smoothUnion(0.035, [
        ellipsoid([0, 0.085, -0.05], [0.11, 0.085, 0.115]),
        roundCone([0, 0.1, -0.02], [0, 0.26, 0.04], 0.092, 0.07),
        ellipsoid([0, 0.25, 0.075], [0.068, 0.075, 0.05]),
        roundCone([0.045, 0.01, 0.075], [0.045, 0.2, 0.05], 0.024, 0.032),
        roundCone([-0.045, 0.01, 0.075], [-0.045, 0.2, 0.05], 0.024, 0.032),
        ellipsoid([0.045, 0.014, 0.095], [0.028, 0.016, 0.038]),
        ellipsoid([-0.045, 0.014, 0.095], [0.028, 0.016, 0.038]),
        ellipsoid([0.085, 0.018, 0.0], [0.032, 0.02, 0.065]),
        ellipsoid([-0.085, 0.018, 0.0], [0.032, 0.02, 0.065]),
        roundCone([0, 0.26, 0.03], [0, 0.34, 0.06], 0.066, 0.052),
        ellipsoid([0, 0.37, 0.07], [0.058, 0.052, 0.064]),
        roundCone([0, 0.365, 0.1], [0, 0.35, 0.18], 0.036, 0.02),
        roundCone([0.034, 0.4, 0.05], [0.044, 0.465, 0.035], 0.022, 0.004),
        roundCone([-0.034, 0.4, 0.05], [-0.044, 0.465, 0.035], 0.022, 0.004),
        tubeAlong(
          [
            [0.06, 0.07, -0.15],
            [0.13, 0.04, -0.07],
            [0.13, 0.03, 0.04],
            [0.09, 0.025, 0.11],
          ],
          (t) => 0.022 + 0.022 * Math.sin(Math.PI * Math.min(1, 0.2 + t)),
          14
        ),
      ]),
    [[-0.17, -0.02, -0.2], [0.18, 0.48, 0.22]],
    m.silver
  );
  // Enamel collar with a tag
  add(w, new THREE.TorusGeometry(0.058, 0.011, 10, 36), m.enamel, [0, 0.3, 0.045], [Math.PI / 2 - 0.45, 0, 0], [1, 1.05, 1]);
  add(w, new THREE.CylinderGeometry(0.014, 0.014, 0.005, 16), m.gold, [0, 0.27, 0.105], [Math.PI / 2 - 0.3, 0, 0]);
  for (const sx of [-1, 1]) {
    add(w, new THREE.SphereGeometry(0.011, 12, 10), m.glow, [sx * 0.028, 0.385, 0.122], [0, 0, 0], [1.2, 0.8, 0.7]);
  }
  add(w, new THREE.SphereGeometry(0.013, 12, 10), m.dark, [0, 0.352, 0.198]);
}

function buildDragon(g: THREE.Group, m: TokenMaterials): void {
  const top = addPlinth(g, m, 0.17);
  const d = new THREE.Group();
  d.position.y = top;
  g.add(d);
  // Serpent body coiling up from the base into the neck
  const spine: Array<[number, number, number]> = [
    [0.13, 0.02, -0.06],
    [0.06, 0.035, -0.13],
    [-0.06, 0.04, -0.12],
    [-0.13, 0.05, -0.02],
    [-0.09, 0.07, 0.09],
    [0.03, 0.1, 0.1],
    [0.06, 0.16, 0.0],
    [0.0, 0.24, -0.03],
    [0.0, 0.31, 0.03],
  ];
  const bodyR = (t: number) => 0.012 + 0.04 * Math.min(1, t * 2.4) - 0.01 * Math.max(0, t - 0.7);
  addSculpt(
    d,
    'dragon',
    () =>
      smoothUnion(0.03, [
        tubeAlong(spine, bodyR, 30),
        ellipsoid([0, 0.335, 0.06], [0.048, 0.042, 0.065]),
        roundCone([0, 0.335, 0.09], [0, 0.325, 0.17], 0.034, 0.026),
        roundCone([0, 0.305, 0.08], [0, 0.29, 0.155], 0.024, 0.016),
        ellipsoid([0.03, 0.36, 0.08], [0.018, 0.014, 0.03]),
        ellipsoid([-0.03, 0.36, 0.08], [0.018, 0.014, 0.03]),
        roundCone([0.03, 0.1, 0.11], [0.05, 0.0, 0.15], 0.016, 0.01),
        roundCone([-0.07, 0.07, 0.09], [-0.09, 0.0, 0.13], 0.016, 0.01),
      ]),
    [[-0.2, -0.03, -0.2], [0.2, 0.42, 0.22]],
    m.silver
  );
  // Enamel spines along the back
  const curve = new THREE.CatmullRomCurve3(spine.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  for (let i = 0; i < 11; i++) {
    const t = 0.2 + i * 0.07;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const up = new THREE.Vector3(0, 1, 0).sub(tan.clone().multiplyScalar(tan.y)).normalize();
    const r = bodyR(t);
    const spike = add(d, new THREE.ConeGeometry(0.016, 0.045, 12), m.enamel, [p.x + up.x * r, p.y + up.y * r, p.z + up.z * r]);
    spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
  }
  // Horns, whiskers, eyes, teeth
  for (const sx of [-1, 1]) {
    add(d, taperedTube(curve3([[sx * 0.025, 0.37, 0.05], [sx * 0.04, 0.41, 0.01], [sx * 0.05, 0.43, -0.05]]), (t) => 0.011 * (1 - t) + 0.002, 20, 8), m.gold);
    add(d, taperedTube(curve3([[sx * 0.02, 0.33, 0.17], [sx * 0.07, 0.32, 0.18], [sx * 0.1, 0.28, 0.15]]), (t) => 0.005 * (1 - t) + 0.0015, 20, 6), m.gold);
    add(d, new THREE.SphereGeometry(0.01, 12, 10), m.glow, [sx * 0.033, 0.35, 0.105], [0, 0, 0], [0.8, 0.7, 1.2]);
    add(d, new THREE.ConeGeometry(0.006, 0.016, 8), m.silver, [sx * 0.012, 0.302, 0.155], [Math.PI, 0, 0]);
  }
  add(d, new THREE.SphereGeometry(0.012, 12, 10), m.glow, [0, 0.33, 0.19]);
}

function buildPhoenix(g: THREE.Group, m: TokenMaterials): void {
  const top = addPlinth(g, m, 0.15);
  const y = top;
  // Flame swirl the bird rises from
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const flame = curve3([
      [Math.cos(a) * 0.1, y, Math.sin(a) * 0.1],
      [Math.cos(a + 0.6) * 0.07, y + 0.07, Math.sin(a + 0.6) * 0.07],
      [Math.cos(a + 1.1) * 0.025, y + 0.13, Math.sin(a + 1.1) * 0.025],
    ]);
    add(g, taperedTube(flame, (t) => 0.024 * (1 - t) + 0.003, 24, 10), m.enamel);
  }
  // Body, neck and head as one sculpted piece
  addSculpt(
    g,
    'phoenix',
    () =>
      smoothUnion(0.03, [
        ellipsoid([0, y + 0.17, -0.01], [0.055, 0.075, 0.06]),
        ellipsoid([0, y + 0.2, 0.025], [0.048, 0.055, 0.045]),
        roundCone([0, y + 0.23, 0.03], [0, y + 0.32, 0.07], 0.035, 0.024),
        sphere([0, y + 0.345, 0.085], 0.036),
        roundCone([0, y + 0.12, -0.04], [0, y + 0.08, -0.1], 0.03, 0.014),
      ]),
    [[-0.08, y + 0.05, -0.14], [0.08, y + 0.4, 0.14]],
    m.gold,
    64
  );
  add(g, new THREE.ConeGeometry(0.013, 0.05, 14), m.silver, [0, y + 0.34, 0.135], [Math.PI / 2 + 0.3, 0, 0]);
  for (const side of [-1, 1]) {
    add(g, new THREE.SphereGeometry(0.008, 10, 8), m.dark, [side * 0.029, y + 0.353, 0.104]);
  }
  // Crest plumes
  for (let i = 0; i < 3; i++) {
    const c = curve3([
      [0, y + 0.38, 0.08],
      [(i - 1) * 0.02, y + 0.44, 0.04],
      [(i - 1) * 0.035, y + 0.47, -0.02],
    ]);
    add(g, taperedTube(c, (t) => 0.008 * (1 - t) + 0.002, 20, 8), m.enamel);
  }
  // Wings: scalloped feather fans raised in a V
  const wing = new THREE.Shape();
  wing.moveTo(0, 0);
  wing.bezierCurveTo(0.06, 0.03, 0.16, 0.12, 0.24, 0.3);
  wing.quadraticCurveTo(0.2, 0.27, 0.19, 0.24);
  wing.quadraticCurveTo(0.2, 0.2, 0.21, 0.18);
  wing.quadraticCurveTo(0.16, 0.17, 0.15, 0.14);
  wing.quadraticCurveTo(0.16, 0.1, 0.17, 0.085);
  wing.quadraticCurveTo(0.11, 0.08, 0.1, 0.055);
  wing.quadraticCurveTo(0.1, 0.03, 0.1, 0.015);
  wing.quadraticCurveTo(0.05, 0.02, 0, 0);
  const wingGeo = new THREE.ExtrudeGeometry(wing, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 4,
    curveSegments: 20,
  });
  wingGeo.translate(0, 0, -0.006);
  for (const side of [-1, 1]) {
    const w = add(g, wingGeo, m.gold, [side * 0.035, y + 0.2, -0.01]);
    w.scale.set(side, 1, 1);
    w.rotation.set(0, side * -0.35, side * 0.15);
    // enamel inner feathers
    const inner = add(g, wingGeo, m.enamel, [side * 0.04, y + 0.195, -0.0], [0, side * -0.35, side * 0.15], [side * 0.7, 0.7, 1.2]);
    inner.position.z += 0.012;
  }
  // Tail plumes
  for (let i = -1; i <= 1; i++) {
    const tail = curve3([
      [0, y + 0.12, -0.04],
      [i * 0.04, y + 0.06, -0.12],
      [i * 0.07, y + 0.02, -0.2],
    ]);
    add(g, taperedTube(tail, (t) => 0.016 * Math.sin(Math.PI * Math.min(1, 0.15 + t)) + 0.003, 24, 10), i === 0 ? m.enamel : m.gold);
  }
  g.scale.setScalar(1.15);
}

function buildCrystal(g: THREE.Group, m: TokenMaterials): void {
  const y = BASE_Y;
  // Turned silver chalice
  add(
    g,
    smoothLathe([
      [0, y],
      [0.11, y],
      [0.115, y + 0.015],
      [0.05, y + 0.04],
      [0.035, y + 0.09],
      [0.05, y + 0.13],
      [0.1, y + 0.16],
      [0.115, y + 0.175],
      [0, y + 0.17],
    ]),
    m.silver
  );
  // Claw prongs holding the gem
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const prong = curve3([
      [Math.cos(a) * 0.1, y + 0.17, Math.sin(a) * 0.1],
      [Math.cos(a) * 0.11, y + 0.22, Math.sin(a) * 0.11],
      [Math.cos(a) * 0.075, y + 0.27, Math.sin(a) * 0.075],
    ]);
    add(g, taperedTube(prong, (t) => 0.012 * (1 - t * 0.6), 20, 8), m.silver);
  }
  // Faceted gem (8 sides, flat shaded)
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: m.enamel.color,
    metalness: 0.1,
    roughness: 0.05,
    clearcoat: 1,
    emissive: m.enamel.color,
    emissiveIntensity: 0.55,
    flatShading: true,
  });
  const gem = add(
    g,
    lathe(
      [
        [0, y + 0.16],
        [0.085, y + 0.24],
        [0.09, y + 0.27],
        [0.06, y + 0.38],
        [0, y + 0.47],
      ],
      8
    ),
    gemMat
  );
  gem.rotation.y = Math.PI / 8;
  // Orbit ring
  add(g, new THREE.TorusGeometry(0.15, 0.007, 10, 64), m.gold, [0, y + 0.3, 0], [Math.PI / 2 + 0.45, 0.2, 0]);
  add(g, new THREE.SphereGeometry(0.016, 14, 12), m.glow, [0.15, y + 0.33, 0.0]);
  g.scale.setScalar(1.15);
}

function buildDrone(g: THREE.Group, m: TokenMaterials): void {
  const y = BASE_Y;
  // Landing skids
  for (const sx of [-1, 1]) {
    add(g, taperedTube(curve3([[sx * 0.09, y + 0.012, -0.13], [sx * 0.095, y + 0.012, 0], [sx * 0.09, y + 0.012, 0.13]]), () => 0.009), m.silver);
    for (const sz of [-0.06, 0.06]) {
      add(g, new THREE.CylinderGeometry(0.006, 0.006, 0.1, 10), m.silver, [sx * 0.075, y + 0.06, sz], [0, 0, sx * 0.3]);
    }
  }
  const by = y + 0.13;
  // Body: flat lens shape with a dome
  add(g, smoothLathe([[0, -0.03], [0.09, -0.025], [0.11, 0], [0.09, 0.025], [0.05, 0.045], [0, 0.05]]), m.silver, [0, by, 0]);
  add(g, new THREE.TorusGeometry(0.1, 0.008, 10, 48), m.enamel, [0, by, 0], [Math.PI / 2, 0, 0]);
  // Camera gimbal
  add(g, new THREE.SphereGeometry(0.03, 20, 16), m.dark, [0, by - 0.04, 0.05]);
  add(g, new THREE.CylinderGeometry(0.014, 0.014, 0.012, 16), m.glass, [0, by - 0.04, 0.08], [Math.PI / 2, 0, 0]);
  // Arms, motors, guarded rotors
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const ex = Math.cos(a) * 0.2;
    const ez = Math.sin(a) * 0.2;
    add(g, taperedTube(curve3([[Math.cos(a) * 0.08, by, Math.sin(a) * 0.08], [ex, by + 0.01, ez]]), (t) => 0.014 - t * 0.004), m.silver);
    add(g, new THREE.CylinderGeometry(0.018, 0.02, 0.03, 20), m.dark, [ex, by + 0.02, ez]);
    add(g, new THREE.TorusGeometry(0.085, 0.008, 10, 48), m.enamel, [ex, by + 0.035, ez], [Math.PI / 2, 0, 0]);
    for (let b = 0; b < 2; b++) {
      add(g, new THREE.BoxGeometry(0.15, 0.004, 0.018), m.dark, [ex, by + 0.04, ez], [0, a + b * Math.PI * 0.5 + i, 0.08]);
    }
  }
  g.scale.setScalar(1.05);
}

function buildYacht(g: THREE.Group, m: TokenMaterials): void {
  const y = BASE_Y + 0.005;
  const white = new THREE.MeshPhysicalMaterial({ color: '#F4F6FA', metalness: 0.05, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 });
  const outline = (hw: number, stern: number, bow: number) => {
    const s = new THREE.Shape();
    s.moveTo(0, -bow);
    s.bezierCurveTo(hw * 0.9, -bow * 0.55, hw, -bow * 0.1, hw, stern * 0.4);
    s.bezierCurveTo(hw, stern * 0.85, hw * 0.75, stern, 0, stern);
    s.bezierCurveTo(-hw * 0.75, stern, -hw, stern * 0.85, -hw, stern * 0.4);
    s.bezierCurveTo(-hw, -bow * 0.1, -hw * 0.9, -bow * 0.55, 0, -bow);
    return s;
  };
  const slab = (shape: THREE.Shape, h: number, bevel: number) => {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: h,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 4,
      curveSegments: 24,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  };
  const hull = slab(outline(0.12, 0.25, 0.33), 0.11, 0.016);
  const pos = hull.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const t = THREE.MathUtils.clamp(py / 0.11, 0, 1);
    pos.setX(i, pos.getX(i) * (0.5 + 0.5 * t));
    if (pz > 0.05) pos.setY(i, py + t * (pz - 0.05) * 0.25);
  }
  hull.computeVertexNormals();
  add(g, hull, white, [0, y, 0]);
  add(g, slab(outline(0.124, 0.255, 0.34), 0.016, 0.004), m.enamel, [0, y + 0.07, 0]);
  const deck = y + 0.11;
  add(g, slab(outline(0.105, 0.23, 0.3), 0.008, 0.003), m.gold, [0, deck, 0]);
  const tiers = [
    { hw: 0.085, stern: 0.19, bow: 0.16, h: 0.06 },
    { hw: 0.067, stern: 0.15, bow: 0.09, h: 0.05 },
    { hw: 0.05, stern: 0.1, bow: 0.04, h: 0.04 },
  ];
  let ty = deck + 0.008;
  tiers.forEach((tr, i) => {
    const o = outline(tr.hw, tr.stern, tr.bow);
    add(g, slab(o, tr.h, 0.004), white, [0, ty, -0.03 - i * 0.012]);
    add(g, slab(o, tr.h * 0.42, 0.003), m.glass, [0, ty + tr.h * 0.38, -0.03 - i * 0.012], [0, 0, 0], [1.14, 1, 1.06]);
    ty += tr.h + 0.005;
  });
  add(g, taperedTube(curve3([[-0.05, ty - 0.04, -0.09], [-0.035, ty + 0.05, -0.12], [0.035, ty + 0.05, -0.12], [0.05, ty - 0.04, -0.09]]), () => 0.01), m.silver);
  add(g, new THREE.SphereGeometry(0.02, 16, 12), m.silver, [0, ty + 0.06, -0.12], [0, 0, 0], [1, 0.8, 1]);
  add(g, new THREE.SphereGeometry(0.01, 10, 8), m.glow, [0, ty + 0.09, -0.12]);
  g.scale.setScalar(1.05);
}

function buildRocket(g: THREE.Group, m: TokenMaterials): void {
  const y = BASE_Y;
  const by = y + 0.06;
  add(
    g,
    smoothLathe([
      [0, 0],
      [0.06, 0.0],
      [0.095, 0.05],
      [0.115, 0.14],
      [0.118, 0.24],
      [0.105, 0.33],
      [0.075, 0.41],
      [0.035, 0.47],
      [0, 0.49],
    ]),
    m.silver,
    [0, by, 0]
  );
  // Enamel nose and belly band
  add(g, smoothLathe([[0.075, 0.41], [0.055, 0.44], [0.03, 0.47], [0.01, 0.488], [0, 0.492]]), m.enamel, [0, by + 0.002, 0]);
  add(g, new THREE.CylinderGeometry(0.1185, 0.1185, 0.04, 56, 1, true), m.enamel, [0, by + 0.19, 0]);
  add(g, new THREE.TorusGeometry(0.118, 0.005, 8, 56), m.gold, [0, by + 0.17, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.TorusGeometry(0.118, 0.005, 8, 56), m.gold, [0, by + 0.21, 0], [Math.PI / 2, 0, 0]);
  // Porthole
  add(g, new THREE.TorusGeometry(0.036, 0.009, 12, 32), m.gold, [0, by + 0.29, 0.106], [-0.12, 0, 0]);
  add(g, new THREE.SphereGeometry(0.03, 20, 14), m.glass, [0, by + 0.29, 0.1], [0, 0, 0], [1, 1, 0.45]);
  // Swept fins
  const fin = new THREE.Shape();
  fin.moveTo(0, 0.2);
  fin.bezierCurveTo(0.08, 0.17, 0.13, 0.08, 0.13, -0.05);
  fin.quadraticCurveTo(0.1, -0.03, 0.07, -0.02);
  fin.lineTo(0, 0.04);
  fin.closePath();
  const finGeo = new THREE.ExtrudeGeometry(fin, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.006,
    bevelSegments: 4,
    curveSegments: 20,
  });
  finGeo.translate(0.09, 0, -0.007);
  for (let i = 0; i < 4; i++) {
    const f = add(g, finGeo, m.enamel, [0, by + 0.0, 0]);
    f.rotation.y = (i / 4) * Math.PI * 2 + Math.PI / 4;
  }
  // Nozzle + flame
  add(g, lathe([[0.04, 0], [0.055, -0.03], [0.062, -0.05], [0.045, -0.05], [0.03, -0.02], [0, -0.02]], 40), m.dark, [0, by + 0.0, 0]);
  add(g, new THREE.ConeGeometry(0.04, 0.05, 24), m.glow, [0, by - 0.06, 0], [Math.PI, 0, 0]);
  g.scale.setScalar(1.05);
}

function buildCrown(g: THREE.Group, m: TokenMaterials): void {
  const y = BASE_Y;
  const r = 0.15;
  // Velvet cap in enamel
  add(g, new THREE.SphereGeometry(r * 0.9, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), m.enamel, [0, y + 0.07, 0], [0, 0, 0], [1, 1.05, 1]);
  // Band with ermine-like bead rim
  add(g, lathe([[r * 0.97, 0], [r * 1.04, 0.01], [r * 1.02, 0.04], [r * 1.05, 0.085], [r * 0.98, 0.09], [r * 0.95, 0.0]], 64), m.gold, [0, y, 0]);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    add(g, new THREE.SphereGeometry(0.009, 10, 8), m.silver, [Math.cos(a) * r * 1.05, y + 0.012, Math.sin(a) * r * 1.05]);
  }
  // Points: tall crosses and short leaves alternating
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.cos(a) * r * 1.02;
    const z = Math.sin(a) * r * 1.02;
    const tall = i % 2 === 0;
    const p = new THREE.Shape();
    p.moveTo(-0.035, 0);
    p.quadraticCurveTo(-0.03, tall ? 0.07 : 0.04, 0, tall ? 0.1 : 0.06);
    p.quadraticCurveTo(0.03, tall ? 0.07 : 0.04, 0.035, 0);
    p.closePath();
    const pg = new THREE.ExtrudeGeometry(p, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 3, curveSegments: 14 });
    const mesh = add(g, pg, m.gold, [x, y + 0.085, z]);
    mesh.rotation.y = -a + Math.PI / 2;
    add(g, new THREE.SphereGeometry(tall ? 0.014 : 0.01, 14, 10), tall ? m.glow : m.silver, [x * 1.01, y + 0.085 + (tall ? 0.105 : 0.064), z * 1.01]);
    if (tall) {
      add(g, new THREE.OctahedronGeometry(0.016, 0), m.enamel, [x * 1.07, y + 0.045, z * 1.07]);
    }
  }
  // Arches meeting at the orb
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    const arch = add(g, new THREE.TorusGeometry(r * 0.98, 0.011, 10, 40, Math.PI), m.gold, [0, y + 0.09, 0]);
    arch.rotation.y = a;
    arch.scale.set(1, 1.1, 1);
  }
  const oy = y + 0.09 + r * 1.08;
  add(g, new THREE.SphereGeometry(0.03, 24, 18), m.gold, [0, oy + 0.02, 0]);
  add(g, new THREE.TorusGeometry(0.03, 0.005, 8, 24), m.silver, [0, oy + 0.02, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.BoxGeometry(0.012, 0.06, 0.012), m.gold, [0, oy + 0.075, 0]);
  add(g, new THREE.BoxGeometry(0.04, 0.012, 0.012), m.gold, [0, oy + 0.085, 0]);
  g.scale.setScalar(1.1);
}

function buildKabuto(g: THREE.Group, m: TokenMaterials): void {
  const y = BASE_Y;
  // Neck guard: three flared lacquer plates in enamel with gold edges
  for (let i = 0; i < 3; i++) {
    const r0 = 0.19 - i * 0.018;
    const yy = y + i * 0.04;
    add(g, smoothLathe([[r0, 0], [r0 - 0.02, 0.03], [r0 - 0.04, 0.045]], 56, 16), m.enamel, [0, yy, 0]);
    add(g, new THREE.TorusGeometry(r0, 0.007, 8, 56), m.gold, [0, yy, 0], [Math.PI / 2, 0, 0]);
  }
  // Bowl with ribs
  const bowlY = y + 0.11;
  add(g, smoothLathe([[0.14, 0], [0.142, 0.05], [0.13, 0.12], [0.1, 0.18], [0.05, 0.215], [0, 0.222]]), m.dark, [0, bowlY, 0]);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rib = curve3([
      [Math.cos(a) * 0.143, bowlY + 0.01, Math.sin(a) * 0.143],
      [Math.cos(a) * 0.137, bowlY + 0.1, Math.sin(a) * 0.137],
      [Math.cos(a) * 0.09, bowlY + 0.19, Math.sin(a) * 0.09],
      [Math.cos(a) * 0.02, bowlY + 0.222, Math.sin(a) * 0.02],
    ]);
    add(g, taperedTube(rib, () => 0.003, 24, 6), m.gold);
  }
  add(g, new THREE.CylinderGeometry(0.025, 0.03, 0.02, 24), m.gold, [0, bowlY + 0.225, 0]);
  // Visor brim
  add(g, new THREE.TorusGeometry(0.14, 0.014, 10, 40, Math.PI * 0.9), m.gold, [0, bowlY + 0.012, 0], [Math.PI / 2, 0, Math.PI * 0.05], [1, 1.15, 0.6]);
  // Golden crescent crest
  const c = new THREE.Shape();
  c.absarc(0, 0, 0.17, Math.PI * 0.08, Math.PI * 0.92, false);
  c.absarc(0, 0.06, 0.15, Math.PI * 0.9, Math.PI * 0.1, true);
  c.closePath();
  const crest = new THREE.ExtrudeGeometry(c, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 3, curveSegments: 32 });
  crest.translate(0, 0, -0.005);
  add(g, crest, m.gold, [0, bowlY + 0.24, 0.12], [-0.2, 0, 0], [0.85, -0.85, 1]);
  add(g, new THREE.SphereGeometry(0.02, 18, 14), m.glow, [0, bowlY + 0.1, 0.142]);
}

/** Builds the figure (without pedestal) for a token id. */
export function buildTokenFigure(tokenId: string, colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const m = makeMaterials(colorHex);
  const figure = new THREE.Group();
  figure.position.y = BASE_Y;
  g.add(figure);
  // Figures read a bit bigger than their pedestal on the board
  g.scale.setScalar(1.12);
  g.position.y = BASE_Y * (1 - 1.12); // keep the feet on the pedestal top
  // Some builders place parts at absolute heights (BASE_Y included);
  // the others stand on a plinth inside `figure`.
  switch (tokenId) {
    case 'token_tophat':
      buildTopHat(figure, m);
      break;
    case 'token_classic_car':
      buildCar(figure, m);
      break;
    case 'token_chess_knight':
      buildKnight(figure, m);
      break;
    case 'token_wolf':
      buildWolf(figure, m);
      break;
    case 'token_dragon':
      buildDragon(figure, m);
      break;
    case 'token_phoenix':
      buildPhoenix(figure, m);
      break;
    case 'token_drone':
      figure.position.y = 0;
      buildDrone(figure, m);
      break;
    case 'token_yacht':
      figure.position.y = 0;
      buildYacht(figure, m);
      break;
    case 'token_rocket':
      figure.position.y = 0;
      buildRocket(figure, m);
      break;
    case 'token_crown':
      figure.position.y = 0;
      buildCrown(figure, m);
      break;
    case 'token_katana_helm':
      figure.position.y = 0;
      buildKabuto(figure, m);
      break;
    case 'token_crystal':
    default:
      figure.position.y = 0;
      buildCrystal(figure, m);
      break;
  }
  return g;
}
