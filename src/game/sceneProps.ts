import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TableScene } from './tableScenes';
import { tablePhoto } from './tablePhotos';

/** Things that stand or move around the table. Nothing here ever gets over the board. */

/** Height of the table top in the scene. */
export const TABLE_Y = -0.265;
/** The board with its frame ends here; loose things keep outside. */
const CLEAR = 9.1;

/** Called on every frame with the seconds passed since the start. */
export type Mover = (time: number) => void;

/** Repeatable "random" numbers: a place looks the same each time. */
function dice(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Merges parts into one mesh, each part in its own colour. */
function coloured(parts: Array<[THREE.BufferGeometry, string]>): THREE.BufferGeometry {
  const flat = parts.map(([part, hex]) => {
    const geo = part.index ? part.toNonIndexed() : part;
    const c = new THREE.Color(hex);
    const n = geo.attributes.position.count;
    const data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) data.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(data, 3));
    if (geo !== part) part.dispose();
    return geo;
  });
  const merged = mergeGeometries(flat)!;
  for (const g of flat) g.dispose();
  return merged;
}

function instances(geo: THREE.BufferGeometry, mat: THREE.Material, places: Array<{ x: number; y: number; z: number; s?: number; turn?: number }>): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, places.length);
  const o = new THREE.Object3D();
  places.forEach((p, i) => {
    o.position.set(p.x, p.y, p.z);
    o.rotation.y = p.turn ?? 0;
    o.scale.setScalar(p.s ?? 1);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  mesh.computeBoundingSphere();
  return mesh;
}

/** A parasol by the pool, seen mostly from above: eight striped panels. */
function parasols(depth: number): THREE.Object3D {
  const panels: Array<[THREE.BufferGeometry, string]> = [];
  for (let i = 0; i < 8; i++) {
    panels.push([new THREE.ConeGeometry(2.1, 0.8, 2, 1, true, (i * Math.PI) / 4, Math.PI / 4).translate(0, 2.4, 0), i % 2 ? '#FFF4E6' : '#F0607E']);
  }
  panels.push([new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6).translate(0, 1.3, 0), '#F4E4CE']);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  const y = TABLE_Y - depth;
  return instances(coloured(panels), mat, [
    { x: -12.5, y, z: -18.5, turn: 0.2 }, { x: -18, y, z: -14, s: 1.1 }, { x: 13.5, y, z: -20, s: 1.15, turn: 0.5 },
    { x: 18, y, z: 3, turn: 0.1 }, { x: -18.5, y, z: 8, s: 1.1, turn: 0.4 }, { x: 19, y, z: -12 }, { x: 2, y, z: -27, s: 1.2 },
  ]);
}

/** Swimming rings drift on the water. */
function poolRings(depth: number): [THREE.Object3D, Mover] {
  const parts: Array<[THREE.BufferGeometry, string]> = [];
  for (let i = 0; i < 8; i++) {
    parts.push([new THREE.TorusGeometry(0.95, 0.34, 8, 5, Math.PI / 4).rotateZ((i * Math.PI) / 4).rotateX(Math.PI / 2), i % 2 ? '#FFFDF6' : '#FF9E3D']);
  }
  const at = [{ x: -3.5, z: -15.2 }, { x: 4.6, z: -17.2 }, { x: 14.5, z: -6 }, { x: -14.5, z: -3 }, { x: 13.5, z: 11 }];
  const mesh = instances(coloured(parts), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.6 }), at.map((p) => ({ ...p, y: TABLE_Y - depth + 0.1 })));
  const o = new THREE.Object3D();
  return [
    mesh,
    (t) => {
      at.forEach((p, i) => {
        o.position.set(p.x + Math.sin(t * 0.14 + i * 2) * 0.8, TABLE_Y - depth + 0.1 + Math.sin(t * 0.9 + i) * 0.04, p.z + Math.cos(t * 0.11 + i) * 0.6);
        o.rotation.y = t * 0.08 + i;
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  ];
}

/** A spruce with snow on its tiers. */
function spruces(depth: number): THREE.Object3D {
  const tier = (r: number, h: number, y: number, hex: string) => [new THREE.ConeGeometry(r, h, 9).translate(0, y, 0), hex] as [THREE.BufferGeometry, string];
  const geo = coloured([
    tier(1.05, 1.3, 0.75, '#1E4A42'), tier(0.66, 0.84, 1.1, '#D5E6F0'), tier(0.82, 1.15, 1.45, '#25574C'),
    tier(0.5, 0.68, 1.78, '#E2EFF7'), tier(0.56, 1.0, 2.1, '#2C6455'), tier(0.34, 0.62, 2.34, '#F2F9FD'),
  ]);
  const r = dice(11);
  // three stand where the usual camera sees them, just behind the table
  const places = [[-7.4, -14.9, 1.1], [-3.9, -15.9, 1.35], [0.2, -15, 0.95]].map(([x, z, s]) => ({ x, y: TABLE_Y - depth - 0.1, z, s, turn: x }));
  while (places.length < 90) {
    const x = (r() - 0.5) * 90;
    const z = (r() - 0.5) * 90;
    if (Math.max(Math.abs(x), Math.abs(z)) < 13.2) continue;
    places.push({ x, y: TABLE_Y - depth - 0.1, z, s: 0.7 + r() * 0.9, turn: r() * 6 });
  }
  return instances(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), places);
}

/** Round paper lanterns on the gravel of the night garden, lit from inside. */
function lanterns(depth: number): THREE.Object3D {
  const ring = (y: number, r: number, h: number, hex: string) => [new THREE.CylinderGeometry(r, r, h, 14).translate(0, y, 0), hex] as [THREE.BufferGeometry, string];
  const geo = coloured([
    [new THREE.SphereGeometry(0.95, 18, 7).scale(1, 0.86, 1).translate(0, 1.05, 0), '#FF9A3E'],
    // the paper is brightest where the flame stands behind it
    [new THREE.SphereGeometry(0.8, 16, 7).scale(1, 0.98, 1).translate(0, 1.1, 0), '#FFD27C'],
    ring(0.2, 0.42, 0.16, '#3A241A'), ring(1.9, 0.34, 0.14, '#3A241A'), ring(1.95, 0.2, 0.1, '#FFF2C8'),
  ]);
  const places = [{ x: -5.6, z: -15 }, { x: -18.4, z: -8 }, { x: 19, z: -9.4 }, { x: 17.5, z: 9 }].map((p) => ({ ...p, y: TABLE_Y - depth }));
  const g = new THREE.Group();
  g.add(
    instances(geo, new THREE.MeshBasicMaterial({ vertexColors: true }), places),
    instances(
      new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: softDot('255, 168, 80'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }),
      places.map((p) => ({ ...p, y: p.y + 0.1 }))
    )
  );
  return g;
}

/** A flowering branch reaches in over the far edge of the table. */
function cherryBranch(): THREE.Object3D {
  const g = new THREE.Group();
  const paths = [
    [[-15.5, 2.2, -13.5], [-11.5, 2.3, -11.6], [-7.6, 1.9, -11.4], [-3.4, 1.7, -10.7], [0.4, 1.3, -11.1]],
    [[-9.6, 2.1, -11.5], [-7.2, 2.5, -12.6], [-4.4, 2.5, -13]],
    [[-5.4, 1.8, -11.1], [-3.4, 1.4, -12], [-1.4, 1.2, -12.4]],
    [[-15.5, 2.2, -13.5], [-12.4, 2, -9.2], [-11.7, 1.6, -6.2]],
  ].map((p) => new THREE.CatmullRomCurve3(p.map(([x, y, z]) => new THREE.Vector3(x, y, z))));
  const wood = mergeGeometries(paths.map((c, i) => new THREE.TubeGeometry(c, 18, i ? 0.07 : 0.13, 6)))!;
  const bark = new THREE.Mesh(wood, new THREE.MeshStandardMaterial({ color: '#3B2620', roughness: 0.9 }));
  bark.castShadow = true;
  g.add(bark);

  // five petals, cupped a little
  const petal = new THREE.CircleGeometry(0.15, 7).scale(0.8, 1, 1).translate(0, 0.16, 0).rotateX(-1.25);
  const blossom = coloured([
    ...[0, 1, 2, 3, 4].map((i) => [petal.clone().rotateY((i * Math.PI * 2) / 5), i % 2 ? '#FFD3E0' : '#FFBCD0'] as [THREE.BufferGeometry, string]),
    [new THREE.SphereGeometry(0.05, 6, 4).translate(0, 0.04, 0), '#C94F7A'],
  ]);
  petal.dispose();
  const r = dice(5);
  const count = 190;
  const flowers = new THREE.InstancedMesh(blossom, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, emissive: '#FF9DBC', emissiveIntensity: 0.12 }), count);
  const o = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const c = paths[i % 7 < 4 ? 0 : 1 + (i % 3)];
    const p = c.getPoint(0.12 + 0.88 * Math.sqrt(r()));
    o.position.set(p.x + (r() - 0.5) * 0.9, p.y + (r() - 0.35) * 0.6, p.z + (r() - 0.5) * 0.9);
    o.rotation.set((r() - 0.5) * 1.3, r() * 6, (r() - 0.5) * 1.3);
    o.scale.setScalar(0.8 + r() * 0.7);
    o.updateMatrix();
    flowers.setMatrixAt(i, o.matrix);
  }
  flowers.castShadow = true;
  g.add(flowers);
  return g;
}

/** Candlesticks on the far corners of the cloth; the flames flicker. */
function candles(half: number): [THREE.Object3D, Mover] {
  const g = new THREE.Group();
  const lathe = (pts: Array<[number, number]>) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 20);
  const at = half - 0.62;
  const places = [-1, 1].flatMap((s) => [{ x: s * at, y: TABLE_Y, z: -at, s: 1 }, { x: s * (at - 1.25), y: TABLE_Y, z: -at - 0.1, s: 0.72 }]);
  const stick = instances(
    lathe([[0, 0], [0.42, 0], [0.42, 0.06], [0.2, 0.14], [0.1, 0.26], [0.16, 0.4], [0.09, 0.55], [0.12, 0.8], [0.3, 0.88], [0.3, 0.94], [0, 0.94]]),
    new THREE.MeshStandardMaterial({ color: '#E0AC4C', metalness: 1, roughness: 0.25, side: THREE.DoubleSide }),
    places
  );
  const wax = instances(
    new THREE.CylinderGeometry(0.12, 0.14, 1, 14).translate(0, 1.42, 0),
    new THREE.MeshStandardMaterial({ color: '#FFF0D2', emissive: '#FFB45E', emissiveIntensity: 0.35, roughness: 0.6 }),
    places
  );
  stick.castShadow = wax.castShadow = true;
  const flameGeo = new THREE.SphereGeometry(0.1, 10, 10).scale(1, 2.1, 1).translate(0, 2.16, 0);
  const flame = instances(flameGeo, new THREE.MeshBasicMaterial({ color: '#FFE2A0' }), places);
  const glowTex = softDot('255, 176, 84');
  const halo = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(4.2, 4.2).rotateX(-1.15),
    new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }),
    places.length
  );
  g.add(stick, wax, flame, halo);
  const o = new THREE.Object3D();
  const flicker: Mover = (t) => {
    places.forEach((p, i) => {
      const f = 1 + Math.sin(t * 9 + i * 4) * 0.05 + Math.sin(t * 15.7 + i * 2.3) * 0.05;
      o.position.set(p.x, p.y, p.z);
      o.scale.set(p.s, p.s * (0.96 + f * 0.04), p.s);
      o.updateMatrix();
      flame.setMatrixAt(i, o.matrix);
      o.position.y = p.y + 2.2 * p.s;
      o.scale.setScalar(p.s * f);
      o.updateMatrix();
      halo.setMatrixAt(i, o.matrix);
    });
    flame.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = true;
  };
  flicker(0);
  halo.frustumCulled = false;
  return [g, flicker];
}

function softDot(rgb: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  g.addColorStop(0, `rgba(${rgb}, 0.9)`);
  g.addColorStop(0.3, `rgba(${rgb}, 0.35)`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The planet under the observatory, a picture of a lit globe facing the camera. */
function planet(maxAnisotropy: number): THREE.Object3D | null {
  const map = tablePhoto('bg_deep_cosmos_planet', 1, 1, maxAnisotropy);
  if (!map) return null;
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(27, 27), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false }));
  disc.rotation.x = -1.1;
  disc.position.set(-7.5, -17, -29);
  return disc;
}

/** Light bands of the northern lights: they slowly sway and change the colour of the room. */
function aurora(rim: THREE.DirectionalLight, fill: THREE.DirectionalLight): Mover {
  const green = new THREE.Color('#5CF0B8');
  const violet = new THREE.Color('#A58CFF');
  return (t) => {
    const k = 0.5 + 0.5 * Math.sin(t * 0.22);
    rim.color.lerpColors(green, violet, k);
    fill.color.lerpColors(violet, green, k);
  };
}

/** Petals, snow, embers, dust or far cars: one instanced mesh moved along simple paths. */
function motes(scene: TableScene): [THREE.Object3D, Mover] | null {
  const spec = scene.motes;
  if (!spec) return null;
  const { kind, count } = spec;
  const geo =
    kind === 'petal'
      ? new THREE.CircleGeometry(0.16, 7).scale(0.72, 1, 1)
      : kind === 'car'
        ? new THREE.PlaneGeometry(0.34, 0.5).rotateX(-Math.PI / 2)
        : new THREE.OctahedronGeometry(kind === 'snow' ? 0.075 : kind === 'ember' ? 0.07 : 0.045, kind === 'snow' ? 1 : 0);
  const mat = spec.glow
    ? new THREE.MeshBasicMaterial({ color: spec.hex, transparent: true, opacity: 0.9, fog: kind !== 'car' })
    : new THREE.MeshStandardMaterial({ color: spec.hex, roughness: 0.7, side: THREE.DoubleSide, emissive: spec.hex, emissiveIntensity: 0.18 });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  const r = dice(23);
  const seeds = Array.from({ length: count }, () => {
    // behind the board and at its sides, never between it and the camera
    const along = (r() - 0.5) * 2;
    const out = CLEAR + 0.5 + r() * 5;
    const side = r();
    const [x, z] = side < 0.6 ? [along * 14, -out] : [side < 0.8 ? -out : out, along * 9 - 2];
    return { x, z, v: 0.6 + r() * 0.8, p: r(), s: 0.7 + r() * 0.7 };
  });
  const o = new THREE.Object3D();
  const red = new THREE.Color('#FF5A3C');
  const pale = new THREE.Color('#FFF1D6');
  const far = scene.far;
  if (kind === 'car') seeds.forEach((_, i) => mesh.setColorAt(i, i % 2 ? red : pale));
  const move: Mover = (t) => {
    for (let i = 0; i < count; i++) {
      const m = seeds[i];
      if (kind === 'car' && far) {
        // along the avenues of the picture below: every fourth street of its 17, turned by 0.22
        const lane = ((Math.floor(i / 2) % 6) * 4 - 4 + 0.5) / 17 - 0.5 + (i % 2 ? -0.0045 : 0.0045);
        const run = (((m.p + t * 0.006 * m.v) % 1) * 1.5 - 0.75) * (i % 2 ? -1 : 1);
        const [cs, sn] = [Math.cos(0.22), Math.sin(0.22)];
        o.position.set((lane * cs - run * sn) * far.span, TABLE_Y - far.depth + 0.1, (lane * sn + run * cs) * far.span);
        o.rotation.y = -0.22;
      } else {
        const life = (m.p + t * (kind === 'dust' ? 0.012 : kind === 'snow' ? 0.045 : 0.06) * m.v) % 1;
        const top = kind === 'dust' ? 5 : 8.5;
        const y = TABLE_Y + 0.02 + (kind === 'ember' || kind === 'dust' ? life : 1 - life) * top;
        const sway = kind === 'petal' ? 0.9 : kind === 'ember' ? 0.5 : 0.35;
        o.position.set(m.x + Math.sin(t * 0.7 * m.v + m.p * 20) * sway, y, m.z + Math.cos(t * 0.5 * m.v + m.p * 30) * sway * 0.5);
        o.rotation.set(t * 0.9 * m.v + m.p * 9, m.p * 20 + t * 0.4, t * 0.5 + m.p * 5);
        // sparks burn out, everything else fades in and out at the ends of its way
        const fade = Math.min(1, life * 8, (1 - life) * (kind === 'ember' ? 1.6 : 8));
        o.scale.setScalar(m.s * fade);
      }
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  move(0);
  return [mesh, move];
}

/** Petals that already lie on the table. */
function fallenPetals(half: number): THREE.Object3D {
  const r = dice(8);
  const places = [];
  while (places.length < 46) {
    const x = (r() - 0.5) * 2 * half;
    const z = (r() - 0.5) * 2 * half;
    if (Math.max(Math.abs(x), Math.abs(z)) < 8.7) continue;
    places.push({ x, y: TABLE_Y + 0.015, z, s: 0.8 + r() * 0.5, turn: r() * 6 });
  }
  return instances(
    new THREE.CircleGeometry(0.16, 7).scale(0.72, 1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#FFC3D6', roughness: 0.8 }),
    places
  );
}

/** Fills the place with its things and returns what has to move. */
export function addSceneProps(
  scene: TableScene,
  group: THREE.Group,
  lights: { rim: THREE.DirectionalLight; fill: THREE.DirectionalLight },
  maxAnisotropy: number
): Mover[] {
  const movers: Mover[] = [];
  const put = (made: [THREE.Object3D, Mover] | null) => {
    if (!made) return;
    group.add(made[0]);
    movers.push(made[1]);
  };
  const depth = scene.far?.depth ?? 0;
  const half = scene.table.half ?? 0;
  switch (scene.id) {
    case 'bg_synthwave':
      group.add(parasols(depth));
      put(poolRings(depth));
      break;
    case 'bg_sakura_night':
      group.add(lanterns(depth), cherryBranch(), fallenPetals(half));
      break;
    case 'bg_royal_velvet':
      put(candles(half));
      break;
    case 'bg_deep_cosmos': {
      const disc = planet(maxAnisotropy);
      if (disc) group.add(disc);
      break;
    }
    case 'bg_aurora':
      group.add(spruces(depth));
      movers.push(aurora(lights.rim, lights.fill));
      break;
  }
  put(motes(scene));
  return movers;
}
