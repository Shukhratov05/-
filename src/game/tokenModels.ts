import * as THREE from 'three';
import {
  cachedSculpt,
  ellipsoid,
  polygonize,
  roundCone,
  profileExtrude,
  smoothSubtract,
  smoothUnion,
  sphere,
  tubeAlong,
  type ColorAt,
  type SDF,
} from './sdfSculpt';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { withDetail, type SurfaceDetail } from './surfaceDetail';

/**
 * Player tokens, built as realistic collectible miniatures.
 *
 * Each piece uses natural materials (fur, scales, marble, silk, lacquer,
 * rubber, gems) with procedural surface detail from surfaceDetail.ts.
 * The player's colour lives on the shared pedestal ring, plus a few places
 * where it is natural: car paint, hat band, dog collar, drone LEDs, flag.
 * Every model faces +Z and stands on y = BASE_Y (top of the shared pedestal).
 */

const BASE_Y = 0.09;

type PhysParams = THREE.MeshPhysicalMaterialParameters;

function phys(p: PhysParams, detail?: SurfaceDetail): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial(p);
  return detail ? withDetail(m, detail) : m;
}

/** Shared natural materials, made per token (cheap; programs are cached). */
function common(playerHex: string) {
  const player = new THREE.Color(playerHex);
  return {
    player,
    gold: phys({ color: '#E3B04B', metalness: 1, roughness: 0.26, clearcoat: 0.3 }, { bump: 0.0006, scale: 90 }),
    chrome: phys({ color: '#E6EAEE', metalness: 1, roughness: 0.07 }),
    steel: phys({ color: '#9CA3AB', metalness: 1, roughness: 0.38 }, { bump: 0.0008, scale: [200, 8, 200] }),
    ivory: phys({ color: '#EADFC6', roughness: 0.45, clearcoat: 0.4 }, { bump: 0.001, scale: [40, 140, 40], tint: 0.08 }),
    eyeBlack: phys({ color: '#060606', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02 }),
    glass: phys({ color: '#0F1C26', metalness: 0.3, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02 }),
  };
}

type Common = ReturnType<typeof common>;

const C = (hex: string) => new THREE.Color(hex);

/** Smooth 0..1 ramp. */
function ramp(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Cheap 3D value noise in JS (for rock shapes and colour jitter). */
function hash3(x: number, y: number, z: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const sz = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const v = (dx: number, dy: number, dz: number) => hash3(ix + dx, iy + dy, iz + dz);
  return l(
    l(l(v(0, 0, 0), v(1, 0, 0), sx), l(v(0, 1, 0), v(1, 1, 0), sx), sy),
    l(l(v(0, 0, 1), v(1, 0, 1), sx), l(v(0, 1, 1), v(1, 1, 1), sx), sy),
    sz
  );
}

/** Paints a 'color' attribute from each vertex position. */
function paint(geo: THREE.BufferGeometry, fn: (x: number, y: number, z: number) => THREE.Color): THREE.BufferGeometry {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = fn(pos.getX(i), pos.getY(i), pos.getZ(i));
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** Colour stops along t = 0..1. */
function gradient(stops: Array<[number, string]>): (t: number) => THREE.Color {
  const cs = stops.map(([t, h]) => [t, C(h)] as const);
  return (t) => {
    if (t <= cs[0][0]) return cs[0][1].clone();
    for (let i = 1; i < cs.length; i++) {
      if (t <= cs[i][0]) {
        const k = (t - cs[i - 1][0]) / (cs[i][0] - cs[i - 1][0]);
        return cs[i - 1][1].clone().lerp(cs[i][1], k);
      }
    }
    return cs[cs.length - 1][1].clone();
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

/** Adds a sculpted (marching-cubes) mesh; the geometry is cached and shared. */
function addSculpt(
  parent: THREE.Object3D,
  key: string,
  make: () => SDF,
  bounds: [[number, number, number], [number, number, number]],
  mat: THREE.Material,
  res = 72,
  colorAt?: ColorAt
): THREE.Mesh {
  const geo = cachedSculpt(key, () => polygonize(make(), bounds[0], bounds[1], res, colorAt));
  const mesh = add(parent, geo, mat);
  mesh.userData.sharedGeometry = true;
  return mesh;
}

/** Natural rock base: a squat dome with a flat-ish top, lumpy edges. */
function addRock(parent: THREE.Object3D, key: string, radius: number, height: number, mat: THREE.Material, seed = 0): number {
  const geo = cachedSculpt(`rock:${key}`, () => {
    const g0 = new THREE.SphereGeometry(1, 64, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    g0.deleteAttribute('normal');
    g0.deleteAttribute('uv');
    const g = mergeVertices(g0);
    g0.dispose();
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const n1 = noise3(x * 2.3 + seed, y * 2.3, z * 2.3);
      const n2 = noise3(x * 7 + seed * 3, y * 7, z * 7);
      const rr = radius * (1 + 0.16 * (n1 - 0.5) + 0.06 * (n2 - 0.5));
      const yy = Math.min(y * 1.55, 1) * height * (1 + 0.12 * (n2 - 0.5) * (y > 0.6 ? 0.4 : 1));
      pos.setXYZ(i, x * rr, yy, z * rr);
    }
    g.computeVertexNormals();
    return g;
  });
  const mesh = add(parent, geo, mat);
  mesh.userData.sharedGeometry = true;
  return height;
}

/** Turned stone plinth (for the marble knight). */
function addPlinth(parent: THREE.Object3D, mat: THREE.Material, trim: THREE.Material, radius = 0.15): number {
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
    mat
  );
  add(parent, new THREE.TorusGeometry(radius * 0.84, 0.004, 8, 48), trim, [0, 0.062, 0], [Math.PI / 2, 0, 0]);
  return 0.062;
}

function rockMaterial(color: string): THREE.MeshPhysicalMaterial {
  return phys({ color, roughness: 0.92 }, { kind: 'noise', scale: 34, bump: 0.006, tint: 0.28, tintScale: 14 });
}

/** Glowing material whose glow follows the vertex colours (fire). */
function fireMaterial(strength = 1.6): THREE.MeshStandardMaterial {
  return withDetail(new THREE.MeshStandardMaterial({ color: '#FFFFFF', vertexColors: true, roughness: 0.6 }), {
    glow: strength,
  });
}

/** Amber eye with a dark pupil, looking along +Z. */
function addEye(parent: THREE.Object3D, irisMat: THREE.Material, pupil: THREE.Material, pos: [number, number, number], r: number, slit = false): void {
  add(parent, new THREE.SphereGeometry(r, 16, 12), irisMat, pos, [0, 0, 0], [1, 0.85, 0.8]);
  add(parent, new THREE.SphereGeometry(r * 0.5, 12, 10), pupil, [pos[0], pos[1], pos[2] + r * 0.55], [0, 0, 0], slit ? [0.35, 1.3, 0.6] : [1, 1, 0.6]);
}

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

function buildTopHat(g: THREE.Group, m: Common): void {
  const silk = phys(
    { color: '#141418', roughness: 0.42, sheen: 1, sheenColor: '#8A8E9C', sheenRoughness: 0.3, clearcoat: 0.12 },
    { scale: [520, 26, 520], bump: 0.0009, tint: 0.05 }
  );
  const satin = phys(
    { color: m.player, roughness: 0.34, sheen: 1, sheenColor: m.player.clone().lerp(C('#FFFFFF'), 0.5), sheenRoughness: 0.25 },
    { scale: [24, 520, 24], bump: 0.0007 }
  );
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
    silk,
    [0, 0, 0],
    [0, 0, 0],
    [1, 1, 0.9]
  );
  // Satin band (player colour) with a small bow on the side
  add(hat, new THREE.CylinderGeometry(0.1438, 0.1448, 0.05, 56, 1, true), satin, [0, 0.064, 0], [0, 0, 0], [1, 1, 0.9]);
  for (const s of [-1, 1]) {
    add(hat, new THREE.SphereGeometry(0.022, 16, 12), satin, [0.13, 0.066, s * 0.03], [0, 0, 0], [0.35, 0.75, 1.15]);
  }
  add(hat, new THREE.SphereGeometry(0.012, 12, 10), satin, [0.142, 0.066, 0], [0, 0, 0], [0.6, 1, 0.8]);
  // Bound brim edge
  add(hat, new THREE.TorusGeometry(0.236, 0.0055, 8, 64), silk, [0, 0.019, 0], [Math.PI / 2, 0, 0], [1, 0.9, 1]);
  hat.scale.setScalar(1.12);
}

function buildCar(g: THREE.Group, m: Common): void {
  const paint = phys(
    { color: m.player, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03 },
    { scale: 420, bump: 0.00025 }
  );
  const blackPaint = phys({ color: '#0C0C0E', metalness: 0.4, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 });
  const rubber = phys({ color: '#18181A', roughness: 0.9 }, { scale: [60, 380, 380], bump: 0.0016, tint: 0.06 });
  const leather = phys(
    { color: '#6E3F20', roughness: 0.55, sheen: 0.4, sheenColor: '#C08A5A', clearcoat: 0.2 },
    { kind: 'cells', scale: 140, bump: 0.0012, tint: 0.12 }
  );
  const car = new THREE.Group();
  g.add(car);
  const wheelR = 0.075;
  const axleY = wheelR + 0.012;

  // Torpedo body (lathe axis turned to +Z) in the player's paint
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
  add(car, bodyGeo, paint, [0, axleY + 0.06, 0], [0, 0, 0], [1, 0.78, 1]);

  // Cockpit: leather seat + chrome rim + glass windscreen
  add(car, new THREE.CylinderGeometry(0.07, 0.07, 0.03, 40), leather, [0, axleY + 0.135, -0.07], [0, 0, 0], [1, 1, 1.35]);
  add(car, new THREE.TorusGeometry(0.07, 0.008, 10, 40), m.chrome, [0, axleY + 0.15, -0.07], [Math.PI / 2, 0, 0], [1, 1.35, 1]);
  add(car, new THREE.TorusGeometry(0.05, 0.005, 8, 24, Math.PI), m.chrome, [0, axleY + 0.15, 0.03], [0, 0, 0], [1.2, 0.9, 1]);
  add(car, new THREE.CircleGeometry(0.05, 24, 0, Math.PI), m.glass, [0, axleY + 0.15, 0.03], [0, 0, 0], [1.2, 0.9, 1]);
  // Headrest fairing behind the seat
  add(car, new THREE.SphereGeometry(0.05, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), paint, [0, axleY + 0.14, -0.17], [0, 0, 0], [0.8, 0.9, 1.6]);

  // Grille ring + bars at the nose
  add(car, new THREE.CircleGeometry(0.058, 28), blackPaint, [0, axleY + 0.06, 0.27], [0, 0, 0], [1, 0.8, 1]);
  add(car, new THREE.TorusGeometry(0.062, 0.008, 10, 36), m.chrome, [0, axleY + 0.06, 0.272], [0, 0, 0], [1, 0.8, 1]);
  for (let i = -2; i <= 2; i++) {
    add(car, new THREE.BoxGeometry(0.006, 0.08, 0.006), m.chrome, [i * 0.022, axleY + 0.06, 0.276]);
  }
  // Headlights
  const lamp = new THREE.MeshStandardMaterial({ color: '#FFF7D6', emissive: '#FFE6A0', emissiveIntensity: 1.4, roughness: 0.1 });
  for (const sx of [-1, 1]) {
    add(car, new THREE.SphereGeometry(0.026, 20, 14), m.chrome, [sx * 0.105, axleY + 0.075, 0.2]);
    add(car, new THREE.SphereGeometry(0.019, 16, 12), lamp, [sx * 0.105, axleY + 0.075, 0.215]);
  }

  // Wheels: rubber tyres, chrome hubs and wire spokes, black fenders
  const tireGeo = new THREE.TorusGeometry(wheelR - 0.02, 0.022, 16, 40);
  for (const [sx, sz] of [[-1, 0.17], [1, 0.17], [-1, -0.18], [1, -0.18]] as const) {
    const x = sx * 0.13;
    add(car, tireGeo, rubber, [x, axleY, sz], [0, Math.PI / 2, 0]);
    add(car, new THREE.CylinderGeometry(0.03, 0.03, 0.03, 24), m.chrome, [x, axleY, sz], [0, 0, Math.PI / 2]);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      add(car, new THREE.CylinderGeometry(0.0025, 0.0025, wheelR - 0.025, 6), m.chrome, [x + sx * 0.004, axleY + Math.cos(a) * 0.026, sz + Math.sin(a) * 0.026], [a, 0, 0]);
    }
    add(car, new THREE.TorusGeometry(wheelR + 0.012, 0.014, 10, 28, Math.PI * 0.9), blackPaint, [x, axleY, sz], [0, Math.PI / 2, Math.PI * 0.05]);
  }
  // Running boards and exhaust
  for (const sx of [-1, 1]) {
    add(car, new THREE.BoxGeometry(0.03, 0.01, 0.2), rubber, [sx * 0.12, axleY - 0.005, 0]);
  }
  add(car, taperedTube(curve3([[0.1, axleY + 0.02, 0.08], [0.12, axleY + 0.0, -0.05], [0.12, axleY + 0.0, -0.26]]), () => 0.011), m.chrome);
  car.scale.setScalar(1.05);
}

/** Staunton-style knight: carved side profile, rounded, with cheeks, eyes, nostrils and mane locks. */
function knightSDF(): SDF {
  // side silhouette in (z, y); +z is where the horse looks
  const profile: Array<[number, number]> = [
    [-0.085, 0.05],
    [-0.098, 0.11],
    [-0.094, 0.18],
    [-0.08, 0.25],
    [-0.058, 0.315],
    [-0.03, 0.365],
    [0.0, 0.392],
    [0.04, 0.386],
    [0.08, 0.356],
    [0.118, 0.31],
    [0.155, 0.262],
    [0.182, 0.236],
    [0.192, 0.214],
    [0.184, 0.196],
    [0.162, 0.199],
    [0.168, 0.184],
    [0.152, 0.17],
    [0.11, 0.18],
    [0.07, 0.196],
    [0.046, 0.18],
    [0.058, 0.135],
    [0.074, 0.09],
    [0.07, 0.05],
  ];
  const hw = (y: number, z: number) => {
    let w = 0.064 - 0.012 * ramp(0.1, 0.26, y) - 0.014 * ramp(0.06, 0.19, z) * ramp(0.15, 0.25, y);
    w -= 0.006 * ramp(0.34, 0.39, y);
    return Math.max(0.026, w);
  };
  const body = profileExtrude(profile, hw, 0.02, 72);
  const parts: SDF[] = [
    body,
    // round cheeks / jowls
    ellipsoid([0, 0.272, 0.04], [0.056, 0.052, 0.058]),
    // collar where the horse meets the base
    ellipsoid([0, 0.058, -0.01], [0.085, 0.03, 0.085]),
    // ears
    roundCone([0.026, 0.37, 0.004], [0.032, 0.448, -0.022], 0.019, 0.004),
    roundCone([-0.026, 0.37, 0.004], [-0.032, 0.448, -0.022], 0.019, 0.004),
    // brow ridges over the eyes
    ellipsoid([0.034, 0.34, 0.07], [0.016, 0.012, 0.026]),
    ellipsoid([-0.034, 0.34, 0.07], [0.016, 0.012, 0.026]),
  ];
  // mane locks along the back of the neck, alternating sides
  const mane: Array<[number, number]> = [
    [-0.03, 0.372],
    [-0.05, 0.338],
    [-0.066, 0.3],
    [-0.08, 0.26],
    [-0.09, 0.22],
    [-0.097, 0.18],
    [-0.1, 0.14],
    [-0.1, 0.1],
  ];
  mane.forEach(([z, y], i) => {
    const sx = i % 2 === 0 ? 0.012 : -0.012;
    parts.push(ellipsoid([sx, y, z - 0.004], [0.026, 0.024, 0.018]));
  });
  let d = smoothUnion(0.018, parts);
  // carved details
  const cuts: Array<[SDF, number]> = [
    // eye sockets
    [sphere([0.05, 0.322, 0.072], 0.014), 0.006],
    [sphere([-0.05, 0.322, 0.072], 0.014), 0.006],
    // nostrils
    [ellipsoid([0.024, 0.226, 0.182], [0.008, 0.011, 0.01]), 0.004],
    [ellipsoid([-0.024, 0.226, 0.182], [0.008, 0.011, 0.01]), 0.004],
    // mouth line on both sides
    [roundCone([0, 0.2, 0.19], [0.04, 0.205, 0.14], 0.004, 0.003), 0.003],
    [roundCone([0, 0.2, 0.19], [-0.04, 0.205, 0.14], 0.004, 0.003), 0.003],
    // grooves between mane and neck
    [roundCone([0.03, 0.36, -0.02], [0.05, 0.1, -0.075], 0.004, 0.004), 0.004],
    [roundCone([-0.03, 0.36, -0.02], [-0.05, 0.1, -0.075], 0.004, 0.004), 0.004],
    // inner ears
    [ellipsoid([0.03, 0.418, 0.0], [0.006, 0.022, 0.008]), 0.003],
    [ellipsoid([-0.03, 0.418, 0.0], [0.006, 0.022, 0.008]), 0.003],
  ];
  for (const [cut, k] of cuts) d = smoothSubtract(d, cut, k);
  // eyeballs set in the sockets
  return smoothUnion(0.004, [d, ellipsoid([0.044, 0.322, 0.074], [0.008, 0.009, 0.01]), ellipsoid([-0.044, 0.322, 0.074], [0.008, 0.009, 0.01])]);
}

function buildKnight(g: THREE.Group, m: Common): void {
  const marble = phys(
    { color: '#DCD6CB', roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.1 },
    { veins: { color: '#6E727C', freq: 11, warp: 4.5, width: 0.08 }, tint: 0.05, tintScale: 9, bump: 0.0003, scale: 70 }
  );
  const nero = phys(
    { color: '#121214', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 },
    { veins: { color: '#D8D0BE', freq: 12, warp: 5, width: 0.035 } }
  );
  // Turned base in black marble with a gilded line
  add(
    g,
    smoothLathe([
      [0, 0],
      [0.15, 0],
      [0.158, 0.012],
      [0.15, 0.026],
      [0.128, 0.034],
      [0.112, 0.046],
      [0.116, 0.058],
      [0, 0.06],
    ]),
    nero
  );
  add(g, new THREE.TorusGeometry(0.152, 0.0035, 8, 56), m.gold, [0, 0.02, 0], [Math.PI / 2, 0, 0]);
  const k = new THREE.Group();
  k.position.y = 0.012;
  g.add(k);
  addSculpt(k, 'knight:v3', knightSDF, [[-0.13, 0.03, -0.14], [0.13, 0.47, 0.22]], marble, 84);
  // Gilded band where the neck meets the collar
  add(k, new THREE.TorusGeometry(0.07, 0.006, 10, 64), m.gold, [0, 0.1, -0.014], [Math.PI / 2, 0, 0], [1.03, 1.42, 1]);
  g.scale.setScalar(1.2);
}

// Colour constants for per-vertex painting (parsed once)
const COL_0F2C1C = new THREE.Color('#0F2C1C');
const COL_143A25 = new THREE.Color('#143A25');
const COL_262524 = new THREE.Color('#262524');
const COL_2E2A27 = new THREE.Color('#2E2A27');
const COL_2F7E4D = new THREE.Color('#2F7E4D');
const COL_6E6A64 = new THREE.Color('#6E6A64');
const COL_8C7253 = new THREE.Color('#8C7253');
const COL_C79A45 = new THREE.Color('#C79A45');
const COL_D9CFBC = new THREE.Color('#D9CFBC');
const COL_F08A28 = new THREE.Color('#F08A28');

const wolfColor: ColorAt = (x, y, z, nx, ny, nz) => {
  const c = COL_6E6A64.clone();
  // warmer tan on legs and lower flanks
  c.lerp(COL_8C7253, 0.6 * ramp(0.2, 0.04, y));
  // dark saddle over the back, top of the head and top of the tail
  const back = ramp(0.0, 0.7, ny * 0.5 - nz * 0.85) * ramp(0.08, -0.03, z) * ramp(0.06, 0.14, y);
  const crown = ramp(0.39, 0.44, y) * ramp(0.2, 0.6, ny);
  const tail = ramp(0.07, 0.11, x) * ramp(0.1, 0.0, y) * ramp(0.1, 0.6, ny);
  c.lerp(COL_262524, Math.min(1, Math.max(back, crown * 0.8, tail * 0.85)));
  // cream chest, muzzle, cheeks and belly
  const chest = ramp(0.04, 0.1, z) * ramp(0.15, 0.55, nz) * ramp(0.1, 0.16, y) * ramp(0.34, 0.28, y);
  const muzzle = ramp(0.1, 0.13, z) * ramp(0.39, 0.36, y) * ramp(0.5, -0.2, ny);
  const cheeks = ramp(0.33, 0.36, y) * ramp(0.38, 0.34, y) * ramp(0.06, 0.09, z) * ramp(0.4, 0.8, Math.abs(nx));
  const belly = ramp(-0.2, -0.6, ny);
  c.lerp(COL_D9CFBC, Math.min(1, Math.max(chest, muzzle, cheeks * 0.8, belly * 0.7)));
  // inner ears darker
  c.lerp(COL_2E2A27, ramp(0.44, 0.46, y) * 0.6);
  // jitter so it does not look airbrushed
  c.multiplyScalar(0.92 + 0.16 * noise3(x * 90, y * 90, z * 90));
  return c;
};

function buildWolf(g: THREE.Group, m: Common): void {
  const fur = phys(
    { color: '#FFFFFF', vertexColors: true, roughness: 0.86, sheen: 0.45, sheenColor: '#8A847A', sheenRoughness: 0.5 },
    { scale: [170, 46, 170], bump: 0.004, tint: 0.14, tintScale: 30 }
  );
  const top = addRock(g, 'wolf', 0.17, 0.05, rockMaterial('#6F675D'), 1.3);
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
    fur,
    72,
    wolfColor
  );
  // Leather collar in the player's colour with a brass tag
  const collar = phys({ color: m.player, roughness: 0.5, sheen: 0.5, sheenColor: '#FFFFFF', clearcoat: 0.3 }, { scale: 200, bump: 0.0008 });
  add(w, new THREE.TorusGeometry(0.058, 0.01, 10, 36), collar, [0, 0.3, 0.045], [Math.PI / 2 - 0.45, 0, 0], [1, 1.05, 1]);
  add(w, new THREE.CylinderGeometry(0.013, 0.013, 0.004, 16), m.gold, [0, 0.27, 0.105], [Math.PI / 2 - 0.3, 0, 0]);
  const amber = phys({ color: '#D08A1C', roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, emissive: '#3A2000', emissiveIntensity: 0.6 });
  for (const sx of [-1, 1]) {
    addEye(w, amber, m.eyeBlack, [sx * 0.028, 0.385, 0.118], 0.0105);
  }
  const nose = phys({ color: '#0E0D0D', roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.2 }, { kind: 'cells', scale: 600, bump: 0.0006 });
  add(w, new THREE.SphereGeometry(0.014, 14, 10), nose, [0, 0.354, 0.195], [0, 0, 0], [1.15, 0.8, 0.9]);
}

const dragonColor: ColorAt = (x, y, z, _nx, ny, nz) => {
  const c = COL_2F7E4D.clone();
  c.lerp(COL_143A25, ramp(0.2, 0.9, ny));
  // golden belly plates underneath and on the front of the neck
  const belly = ramp(-0.05, -0.55, ny);
  const throat = ramp(0.14, 0.22, y) * ramp(0.32, 0.28, y) * ramp(0.25, 0.7, nz);
  c.lerp(COL_C79A45, Math.min(1, Math.max(belly, throat)));
  // darker snout top, lighter jaw
  c.lerp(COL_0F2C1C, ramp(0.33, 0.36, y) * ramp(0.1, 0.14, z) * ramp(0.3, 0.8, ny) * 0.6);
  c.multiplyScalar(0.9 + 0.2 * noise3(x * 60, y * 60, z * 60));
  return c;
};

function buildDragon(g: THREE.Group, m: Common): void {
  const scales = phys(
    {
      color: '#FFFFFF',
      vertexColors: true,
      roughness: 0.36,
      metalness: 0.12,
      clearcoat: 0.55,
      clearcoatRoughness: 0.25,
      iridescence: 0.35,
      iridescenceIOR: 1.5,
    },
    { kind: 'cells', scale: 120, bump: 0.0028, tint: 0.08 }
  );
  const horn = phys({ color: '#FFFFFF', vertexColors: true, roughness: 0.4, clearcoat: 0.5 }, { scale: [40, 160, 40], bump: 0.0012 });
  const top = addRock(g, 'dragon', 0.17, 0.05, rockMaterial('#4F4A46'), 4.1);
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
    scales,
    72,
    dragonColor
  );
  // Back spines: dark red at the root, pale horn at the tip
  const spineGeo = paint(new THREE.ConeGeometry(0.016, 0.045, 12), (_x, y) => gradient([[0, '#5E1410'], [0.55, '#9C2A1C'], [1, '#E9D9B8']])((y + 0.0225) / 0.045));
  const curve = new THREE.CatmullRomCurve3(spine.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  for (let i = 0; i < 11; i++) {
    const t = 0.2 + i * 0.07;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const up = new THREE.Vector3(0, 1, 0).sub(tan.clone().multiplyScalar(tan.y)).normalize();
    const r = bodyR(t);
    const spike = add(d, spineGeo, horn, [p.x + up.x * r, p.y + up.y * r, p.z + up.z * r]);
    spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
  }
  // Horns, whiskers, eyes, teeth, ember in the mouth
  const hornGrad = gradient([[0, '#3E2A1C'], [0.5, '#8A6E4C'], [1, '#EFE3C8']]);
  const eye = phys({ color: '#F0C02A', roughness: 0.08, clearcoat: 1, emissive: '#6A3A00', emissiveIntensity: 0.7 });
  for (const sx of [-1, 1]) {
    const hornGeo = taperedTube(curve3([[sx * 0.025, 0.37, 0.05], [sx * 0.04, 0.41, 0.01], [sx * 0.05, 0.43, -0.05]]), (t) => 0.011 * (1 - t) + 0.002, 20, 8);
    paint(hornGeo, (_x, y) => hornGrad((y - 0.37) / 0.06));
    add(d, hornGeo, horn);
    add(d, taperedTube(curve3([[sx * 0.02, 0.33, 0.17], [sx * 0.07, 0.32, 0.18], [sx * 0.1, 0.28, 0.15]]), (t) => 0.004 * (1 - t) + 0.0012, 20, 6), m.gold);
    addEye(d, eye, m.eyeBlack, [sx * 0.033, 0.35, 0.103], 0.0095, true);
    add(d, new THREE.ConeGeometry(0.005, 0.015, 8), m.ivory, [sx * 0.012, 0.302, 0.155], [Math.PI, 0, 0]);
  }
  add(d, new THREE.SphereGeometry(0.009, 12, 10), new THREE.MeshStandardMaterial({ color: '#FF7A2A', emissive: '#FF5A10', emissiveIntensity: 2 }), [0, 0.312, 0.16]);
}

function buildPhoenix(g: THREE.Group, m: Common): void {
  const top = addRock(g, 'phoenix', 0.15, 0.045, rockMaterial('#2E2926'), 7.7);
  const y = top;
  const feathers = phys(
    { color: '#FFFFFF', vertexColors: true, roughness: 0.62, sheen: 0.5, sheenColor: '#FF7A2A', sheenRoughness: 0.4 },
    { scale: [70, 190, 70], bump: 0.0022, tint: 0.1, glow: 0.05 }
  );
  const featherInner = phys(
    { color: '#FFD08A', vertexColors: true, roughness: 0.6, sheen: 0.5, sheenColor: '#FFB060', sheenRoughness: 0.4 },
    { scale: [70, 190, 70], bump: 0.0022, glow: 0.15 }
  );
  // Flames the bird rises from
  const fire = fireMaterial(1.5);
  const flameGrad = gradient([[0, '#E02A08'], [0.45, '#FF7A12'], [1, '#FFD45A']]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const flame = curve3([
      [Math.cos(a) * 0.1, y, Math.sin(a) * 0.1],
      [Math.cos(a + 0.6) * 0.07, y + 0.07, Math.sin(a + 0.6) * 0.07],
      [Math.cos(a + 1.1) * 0.025, y + 0.13, Math.sin(a + 1.1) * 0.025],
    ]);
    const geo = taperedTube(flame, (t) => 0.024 * (1 - t) + 0.003, 24, 10);
    paint(geo, (_x, yy) => flameGrad((yy - y) / 0.13));
    add(g, geo, fire);
  }
  // Body, neck and head as one sculpted piece, crimson to gold
  const bodyGrad = gradient([[0, '#6A060C'], [0.4, '#B0140F'], [0.72, '#E04A10'], [1, '#F29A20']]);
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
    feathers,
    64,
    (px, py, pz, _nx, _ny, nz) => {
      const c = bodyGrad((py - y - 0.08) / 0.3);
      c.lerp(COL_F08A28, ramp(0.2, 0.8, nz) * ramp(y + 0.12, y + 0.22, py) * 0.45);
      return c.multiplyScalar(0.92 + 0.16 * noise3(px * 80, py * 80, pz * 80));
    }
  );
  const beak = phys({ color: '#D8A13E', roughness: 0.3, clearcoat: 0.7 }, { scale: [30, 120, 30], bump: 0.0008 });
  add(g, new THREE.ConeGeometry(0.013, 0.05, 14), beak, [0, y + 0.34, 0.135], [Math.PI / 2 + 0.3, 0, 0]);
  for (const side of [-1, 1]) {
    add(g, new THREE.SphereGeometry(0.0075, 10, 8), m.eyeBlack, [side * 0.029, y + 0.353, 0.104]);
  }
  // Crest plumes
  const crestGrad = gradient([[0, '#F07A18'], [1, '#FFD45A']]);
  for (let i = 0; i < 3; i++) {
    const c = curve3([
      [0, y + 0.38, 0.08],
      [(i - 1) * 0.02, y + 0.44, 0.04],
      [(i - 1) * 0.035, y + 0.47, -0.02],
    ]);
    const geo = taperedTube(c, (t) => 0.008 * (1 - t) + 0.002, 20, 8);
    paint(geo, (_x, yy) => crestGrad((yy - y - 0.38) / 0.09));
    add(g, geo, feathers);
  }
  // Wings: scalloped feather fans raised in a V, red at the root, gold at the tips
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
  const wingGrad = gradient([[0, '#64060C'], [0.35, '#B0140F'], [0.7, '#E8560F'], [1, '#F7B034']]);
  paint(wingGeo, (x, yy) => wingGrad((x * 0.55 + yy * 0.75) / 0.3));
  for (const side of [-1, 1]) {
    const w = add(g, wingGeo, feathers, [side * 0.035, y + 0.2, -0.01]);
    w.scale.set(side, 1, 1);
    w.rotation.set(0, side * -0.35, side * 0.15);
    const inner = add(g, wingGeo, featherInner, [side * 0.04, y + 0.195, -0.0], [0, side * -0.35, side * 0.15], [side * 0.7, 0.7, 1.2]);
    inner.position.z += 0.012;
  }
  // Tail plumes
  const tailGrad = gradient([[0, '#B01A16'], [0.6, '#EE6418'], [1, '#FFCF50']]);
  for (let i = -1; i <= 1; i++) {
    const tail = curve3([
      [0, y + 0.12, -0.04],
      [i * 0.04, y + 0.06, -0.12],
      [i * 0.07, y + 0.02, -0.2],
    ]);
    const geo = taperedTube(tail, (t) => 0.016 * Math.sin(Math.PI * Math.min(1, 0.15 + t)) + 0.003, 24, 10);
    paint(geo, (_x, _y, z) => tailGrad((-0.04 - z) / 0.16));
    add(g, geo, feathers);
  }
  g.scale.setScalar(1.15);
}

function buildCrystal(g: THREE.Group, m: Common): void {
  const y = BASE_Y;
  const silver = phys({ color: '#D3D6DA', metalness: 1, roughness: 0.2 }, { scale: 120, bump: 0.0005 });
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
    silver
  );
  // Claw prongs holding the stone
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const prong = curve3([
      [Math.cos(a) * 0.1, y + 0.17, Math.sin(a) * 0.1],
      [Math.cos(a) * 0.11, y + 0.22, Math.sin(a) * 0.11],
      [Math.cos(a) * 0.075, y + 0.27, Math.sin(a) * 0.075],
    ]);
    add(g, taperedTube(prong, (t) => 0.011 * (1 - t * 0.6), 20, 8), silver);
  }
  // Amethyst: milky quartz at the root, deep violet at the tip, flat facets
  const amethyst = phys({
    color: '#FFFFFF',
    vertexColors: true,
    roughness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    ior: 1.54,
    iridescence: 0.25,
    emissive: '#1E0636',
    emissiveIntensity: 1,
    flatShading: true,
  });
  const amGrad = gradient([[0, '#E6DCF2'], [0.35, '#A574D6'], [1, '#4A157E']]);
  const crystal = (h: number, r: number) =>
    paint(
      lathe(
        [
          [0, 0],
          [r, 0.02],
          [r * 1.04, h * 0.62],
          [0, h],
        ],
        6
      ),
      (_x, yy) => amGrad(yy / h)
    );
  const big = add(g, crystal(0.31, 0.085), amethyst, [0, y + 0.16, 0]);
  big.rotation.y = Math.PI / 6;
  for (const [a, tilt, s] of [[0.4, 0.5, 0.55], [2.5, 0.6, 0.45], [4.3, 0.55, 0.5]] as const) {
    const c = add(g, crystal(0.31, 0.085), amethyst, [Math.cos(a) * 0.045, y + 0.17, Math.sin(a) * 0.045]);
    c.scale.setScalar(s);
    c.rotation.set(Math.sin(a) * tilt, a, -Math.cos(a) * tilt);
  }
  g.scale.setScalar(1.15);
  void m;
}

function buildDrone(g: THREE.Group, m: Common): void {
  const y = BASE_Y;
  const shell = phys({ color: '#2B2E33', roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.3 }, { scale: 320, bump: 0.0004 });
  const greyPlastic = phys({ color: '#6A7078', roughness: 0.55 }, { scale: 300, bump: 0.0004 });
  const carbon = phys({ color: '#18191C', roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.08 }, { kind: 'cells', scale: [700, 700, 90], bump: 0.0006, tint: 0.15, tintScale: 400 });
  const motor = phys({ color: '#3A3E46', metalness: 0.9, roughness: 0.35 }, { scale: [400, 20, 400], bump: 0.0006 });
  const blade = phys({ color: '#0F1012', roughness: 0.28, clearcoat: 0.6 });
  const led = new THREE.MeshStandardMaterial({ color: m.player, emissive: m.player, emissiveIntensity: 1.5, roughness: 0.25 });
  const lens = phys({ color: '#0A1E36', metalness: 0.2, roughness: 0.02, clearcoat: 1, iridescence: 0.6 });
  // Landing skids
  for (const sx of [-1, 1]) {
    add(g, taperedTube(curve3([[sx * 0.09, y + 0.012, -0.13], [sx * 0.095, y + 0.012, 0], [sx * 0.09, y + 0.012, 0.13]]), () => 0.009), greyPlastic);
    for (const sz of [-0.06, 0.06]) {
      add(g, new THREE.CylinderGeometry(0.006, 0.006, 0.1, 10), greyPlastic, [sx * 0.075, y + 0.06, sz], [0, 0, sx * 0.3]);
    }
  }
  const by = y + 0.13;
  // Body: flat lens shape with a dome
  add(g, smoothLathe([[0, -0.03], [0.09, -0.025], [0.11, 0], [0.09, 0.025], [0.05, 0.045], [0, 0.05]]), shell, [0, by, 0]);
  add(g, new THREE.TorusGeometry(0.1, 0.006, 10, 48), led, [0, by, 0], [Math.PI / 2, 0, 0]);
  // Camera gimbal
  add(g, new THREE.SphereGeometry(0.03, 20, 16), shell, [0, by - 0.04, 0.05]);
  add(g, new THREE.CylinderGeometry(0.016, 0.016, 0.006, 20), m.chrome, [0, by - 0.04, 0.078], [Math.PI / 2, 0, 0]);
  add(g, new THREE.SphereGeometry(0.013, 16, 12), lens, [0, by - 0.04, 0.08], [0, 0, 0], [1, 1, 0.5]);
  // Carbon arms, metal motors, plastic guards, black blades, LEDs under the motors
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const ex = Math.cos(a) * 0.2;
    const ez = Math.sin(a) * 0.2;
    add(g, taperedTube(curve3([[Math.cos(a) * 0.08, by, Math.sin(a) * 0.08], [ex, by + 0.01, ez]]), (t) => 0.014 - t * 0.004), carbon);
    add(g, new THREE.CylinderGeometry(0.018, 0.02, 0.03, 20), motor, [ex, by + 0.02, ez]);
    add(g, new THREE.SphereGeometry(0.008, 10, 8), led, [ex, by - 0.002, ez]);
    add(g, new THREE.TorusGeometry(0.085, 0.006, 10, 48), greyPlastic, [ex, by + 0.035, ez], [Math.PI / 2, 0, 0]);
    for (let b = 0; b < 2; b++) {
      add(g, new THREE.BoxGeometry(0.15, 0.003, 0.016), blade, [ex, by + 0.04, ez], [0, a + b * Math.PI * 0.5 + i, 0.08]);
    }
  }
  g.scale.setScalar(1.05);
}

function buildYacht(g: THREE.Group, m: Common): void {
  const y = BASE_Y + 0.005;
  const gelcoat = phys({ color: '#F5F6F8', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04 });
  const navy = phys({ color: '#13284A', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04 });
  const teak = phys({ color: '#A0683A', roughness: 0.62 }, { planks: { freq: 95, seam: 0.08 }, tint: 0.06 });
  const tinted = phys({ color: '#0C151E', metalness: 0.4, roughness: 0.04, clearcoat: 1, iridescence: 0.3 });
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
  add(g, hull, gelcoat, [0, y, 0]);
  add(g, slab(outline(0.124, 0.255, 0.34), 0.016, 0.004), navy, [0, y + 0.07, 0]);
  const deck = y + 0.11;
  add(g, slab(outline(0.105, 0.23, 0.3), 0.008, 0.003), teak, [0, deck, 0]);
  const tiers = [
    { hw: 0.085, stern: 0.19, bow: 0.16, h: 0.06 },
    { hw: 0.067, stern: 0.15, bow: 0.09, h: 0.05 },
    { hw: 0.05, stern: 0.1, bow: 0.04, h: 0.04 },
  ];
  let ty = deck + 0.008;
  tiers.forEach((tr, i) => {
    const o = outline(tr.hw, tr.stern, tr.bow);
    add(g, slab(o, tr.h, 0.004), gelcoat, [0, ty, -0.03 - i * 0.012]);
    add(g, slab(o, tr.h * 0.42, 0.003), tinted, [0, ty + tr.h * 0.38, -0.03 - i * 0.012], [0, 0, 0], [1.14, 1, 1.06]);
    ty += tr.h + 0.005;
  });
  // Radar arch, dome and mast light
  add(g, taperedTube(curve3([[-0.05, ty - 0.04, -0.09], [-0.035, ty + 0.05, -0.12], [0.035, ty + 0.05, -0.12], [0.05, ty - 0.04, -0.09]]), () => 0.01), gelcoat);
  add(g, new THREE.SphereGeometry(0.02, 16, 12), gelcoat, [0, ty + 0.06, -0.12], [0, 0, 0], [1, 0.8, 1]);
  add(g, new THREE.SphereGeometry(0.007, 10, 8), new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: '#FFF4D8', emissiveIntensity: 1.5 }), [0, ty + 0.082, -0.12]);
  // Bow rail
  add(g, taperedTube(curve3([[-0.085, deck + 0.03, 0.05], [-0.05, deck + 0.035, 0.2], [0, deck + 0.04, 0.29], [0.05, deck + 0.035, 0.2], [0.085, deck + 0.03, 0.05]]), () => 0.0035, 48, 6), m.chrome);
  // Ensign at the stern in the player's colour
  const flagY = deck + 0.02;
  add(g, new THREE.CylinderGeometry(0.003, 0.003, 0.1, 8), m.chrome, [0, flagY + 0.05, -0.215], [0.25, 0, 0]);
  const cloth = phys({ color: m.player, roughness: 0.6, sheen: 1, sheenColor: '#FFFFFF', side: THREE.DoubleSide });
  const flagGeo = new THREE.PlaneGeometry(0.055, 0.034, 8, 1);
  const fp = flagGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) fp.setZ(i, Math.sin((fp.getX(i) + 0.0275) * 70) * 0.004);
  flagGeo.computeVertexNormals();
  add(g, flagGeo, cloth, [0, flagY + 0.08, -0.235], [0.25, Math.PI / 2, 0]).translateX(0.0275);
  g.scale.setScalar(0.9);
}

function buildRocket(g: THREE.Group, m: Common): void {
  const y = BASE_Y;
  const by = y + 0.06;
  const white = phys({ color: '#F1F0EA', roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.1 }, { scale: 110, bump: 0.0004, tint: 0.025 });
  const red = phys({ color: '#B4241B', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 });
  const black = phys({ color: '#121214', roughness: 0.4, clearcoat: 0.6 });
  const alu = phys({ color: '#C8CCD2', metalness: 1, roughness: 0.3 }, { scale: [300, 10, 300], bump: 0.0005 });
  const brass = phys({ color: '#B88F52', metalness: 1, roughness: 0.3 });
  const nozzle = phys({ color: '#4E423E', metalness: 1, roughness: 0.42 }, { scale: [20, 300, 20], bump: 0.0008, tint: 0.15 });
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
    white,
    [0, by, 0]
  );
  // Red nose, black roll band, aluminium rings
  add(g, smoothLathe([[0.077, 0.405], [0.058, 0.44], [0.032, 0.47], [0.011, 0.489], [0, 0.494]]), red, [0, by + 0.001, 0], [0, 0, 0], [1.02, 1, 1.02]);
  add(g, new THREE.CylinderGeometry(0.1185, 0.1185, 0.04, 56, 1, true), black, [0, by + 0.19, 0]);
  add(g, new THREE.TorusGeometry(0.118, 0.004, 8, 56), alu, [0, by + 0.17, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.TorusGeometry(0.118, 0.004, 8, 56), alu, [0, by + 0.21, 0], [Math.PI / 2, 0, 0]);
  // Porthole
  add(g, new THREE.TorusGeometry(0.036, 0.008, 12, 32), brass, [0, by + 0.29, 0.106], [-0.12, 0, 0]);
  add(g, new THREE.SphereGeometry(0.03, 20, 14), m.glass, [0, by + 0.29, 0.1], [0, 0, 0], [1, 1, 0.45]);
  // Swept fins
  const fin = new THREE.Shape();
  fin.moveTo(0, 0.2);
  fin.bezierCurveTo(0.08, 0.17, 0.13, 0.08, 0.13, -0.05);
  fin.quadraticCurveTo(0.1, -0.03, 0.07, -0.02);
  fin.lineTo(0, 0.04);
  fin.closePath();
  const finGeo = new THREE.ExtrudeGeometry(fin, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 4,
    curveSegments: 20,
  });
  finGeo.translate(0.09, 0, -0.006);
  for (let i = 0; i < 4; i++) {
    const f = add(g, finGeo, red, [0, by + 0.0, 0]);
    f.rotation.y = (i / 4) * Math.PI * 2 + Math.PI / 4;
  }
  // Nozzle + exhaust flame
  add(g, lathe([[0.04, 0], [0.055, -0.03], [0.062, -0.05], [0.045, -0.05], [0.03, -0.02], [0, -0.02]], 40), nozzle, [0, by + 0.0, 0]);
  const flameGeo = smoothLathe([[0, 0], [0.042, -0.004], [0.036, -0.03], [0.018, -0.06], [0, -0.075]], 32, 24);
  const flameGrad = gradient([[0, '#FFF4C8'], [0.35, '#FFC23A'], [0.75, '#FF6A12'], [1, '#D22A08']]);
  paint(flameGeo, (_x, fy) => flameGrad(-fy / 0.075));
  add(g, flameGeo, fireMaterial(1.8), [0, by - 0.045, 0]);
  g.scale.setScalar(1.05);
}

function buildCrown(g: THREE.Group, m: Common): void {
  const y = BASE_Y;
  const r = 0.15;
  const velvet = phys(
    { color: '#6A0A16', roughness: 0.85, sheen: 1, sheenColor: '#E4566C', sheenRoughness: 0.35 },
    { scale: 260, bump: 0.0012, tint: 0.05 }
  );
  const pearl = phys({ color: '#F3EEE6', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 0.7, iridescenceIOR: 1.4, sheen: 0.5, sheenColor: '#FFD8E0' });
  const gem = (color: string) =>
    phys({ color, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, ior: 1.77, emissive: color, emissiveIntensity: 0.25, flatShading: true });
  const gems = [gem('#A80F28'), gem('#1D3FA8'), gem('#0E7A43'), gem('#A80F28')];
  // Velvet cap
  add(g, new THREE.SphereGeometry(r * 0.9, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), velvet, [0, y + 0.07, 0], [0, 0, 0], [1, 1.05, 1]);
  // Gold band with a row of pearls at the rim
  add(g, lathe([[r * 0.97, 0], [r * 1.04, 0.01], [r * 1.02, 0.04], [r * 1.05, 0.085], [r * 0.98, 0.09], [r * 0.95, 0.0]], 64), m.gold, [0, y, 0]);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    add(g, new THREE.SphereGeometry(0.009, 12, 10), pearl, [Math.cos(a) * r * 1.05, y + 0.012, Math.sin(a) * r * 1.05]);
  }
  // Points: tall and short alternating, pearl tips, jewels on the band
  let gi = 0;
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
    add(g, new THREE.SphereGeometry(tall ? 0.014 : 0.01, 16, 12), pearl, [x * 1.01, y + 0.085 + (tall ? 0.105 : 0.064), z * 1.01]);
    if (tall) {
      const jewel = add(g, new THREE.OctahedronGeometry(0.017, 0), gems[gi++ % gems.length], [x * 1.07, y + 0.045, z * 1.07], [0, -a, 0], [0.7, 1, 1]);
      jewel.rotation.y = -a + Math.PI / 2;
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
  add(g, new THREE.TorusGeometry(0.03, 0.005, 8, 24), pearl, [0, oy + 0.02, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.BoxGeometry(0.012, 0.06, 0.012), m.gold, [0, oy + 0.075, 0]);
  add(g, new THREE.BoxGeometry(0.04, 0.012, 0.012), m.gold, [0, oy + 0.085, 0]);
  g.scale.setScalar(1.1);
}

function buildKabuto(g: THREE.Group, m: Common): void {
  const y = BASE_Y;
  const blackLacquer = phys({ color: '#0B0A09', roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03 }, { scale: 60, bump: 0.0003 });
  const redLacquer = phys({ color: '#5C1210', roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.05 }, { scale: 60, bump: 0.0003, tint: 0.05 });
  const silk = phys({ color: '#1C2A55', roughness: 0.7, sheen: 1, sheenColor: '#6F86C8' }, { scale: [30, 400, 30], bump: 0.001 });
  // Neck guard: three flared red-lacquer lames with gilded edges and silk lacing
  for (let i = 0; i < 3; i++) {
    const r0 = 0.19 - i * 0.018;
    const yy = y + i * 0.04;
    add(g, smoothLathe([[r0, 0], [r0 - 0.02, 0.03], [r0 - 0.04, 0.045]], 56, 16), redLacquer, [0, yy, 0]);
    add(g, new THREE.TorusGeometry(r0, 0.006, 8, 56), m.gold, [0, yy, 0], [Math.PI / 2, 0, 0]);
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      add(g, new THREE.BoxGeometry(0.008, 0.03, 0.004), silk, [Math.cos(a) * (r0 - 0.019), yy + 0.022, Math.sin(a) * (r0 - 0.019)], [0, -a + Math.PI / 2, 0]).rotateX(-0.55);
    }
  }
  // Black lacquer bowl with gilded ribs
  const bowlY = y + 0.11;
  add(g, smoothLathe([[0.14, 0], [0.142, 0.05], [0.13, 0.12], [0.1, 0.18], [0.05, 0.215], [0, 0.222]]), blackLacquer, [0, bowlY, 0]);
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
  add(g, new THREE.TorusGeometry(0.14, 0.014, 10, 40, Math.PI * 0.9), blackLacquer, [0, bowlY + 0.012, 0], [Math.PI / 2, 0, Math.PI * 0.05], [1, 1.15, 0.6]);
  add(g, new THREE.TorusGeometry(0.145, 0.004, 8, 40, Math.PI * 0.9), m.gold, [0, bowlY + 0.006, 0], [Math.PI / 2, 0, Math.PI * 0.05], [1, 1.18, 0.6]);
  // Golden crescent crest
  const c = new THREE.Shape();
  c.absarc(0, 0, 0.17, Math.PI * 0.08, Math.PI * 0.92, false);
  c.absarc(0, 0.06, 0.15, Math.PI * 0.9, Math.PI * 0.1, true);
  c.closePath();
  const crest = new THREE.ExtrudeGeometry(c, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 3, curveSegments: 32 });
  crest.translate(0, 0, -0.005);
  add(g, crest, m.gold, [0, bowlY + 0.24, 0.12], [-0.2, 0, 0], [0.85, -0.85, 1]);
  // Gilded crest mount (mon) on the brow
  add(g, new THREE.CylinderGeometry(0.022, 0.022, 0.008, 24), m.gold, [0, bowlY + 0.1, 0.138], [Math.PI / 2 - 0.25, 0, 0]);
  add(g, new THREE.SphereGeometry(0.009, 12, 10), m.gold, [0, bowlY + 0.1, 0.145]);
}

/** Builds the figure (without pedestal) for a token id. */
export function buildTokenFigure(tokenId: string, colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const m = common(colorHex);
  const figure = new THREE.Group();
  figure.position.y = BASE_Y;
  g.add(figure);
  // Figures read a bit bigger than their pedestal on the board
  g.scale.setScalar(1.12);
  g.position.y = BASE_Y * (1 - 1.12); // keep the feet on the pedestal top
  // Some builders place parts at absolute heights (BASE_Y included);
  // the others stand on a base inside `figure`.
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
