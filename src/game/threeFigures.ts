import * as THREE from 'three';

/**
 * Hand-sculpted 3D figures: houses, hotels and the creature tokens
 * (wolf, dragon, phoenix). All figures face +Z and stand on y = 0.09
 * (the top of the shared token pedestal).
 */

const PEDESTAL_TOP = 0.09;

function physical(params: THREE.MeshPhysicalMaterialParameters): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial(params);
}

function goldMaterial(): THREE.MeshPhysicalMaterial {
  return physical({
    color: '#F5C451',
    emissive: '#92400E',
    emissiveIntensity: 0.2,
    roughness: 0.2,
    metalness: 0.92,
    clearcoat: 0.5,
  });
}

function glowMaterial(hex: string, intensity = 1.4): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: intensity,
    roughness: 0.2,
    metalness: 0.1,
  });
}

function addMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material | THREE.Material[],
  position?: [number, number, number],
  rotation?: [number, number, number],
  scale?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  if (position) mesh.position.set(...position);
  if (rotation) mesh.rotation.set(...rotation);
  if (scale) mesh.scale.set(...scale);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Smooth tube whose radius follows radiusAt(t) along the curve (t = 0..1). */
export function createTaperedTube(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radialSegments: number,
  radiusAt: (t: number) => number
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, point);
    const r = Math.max(0.0005, radiusAt(t));
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      normal.set(cos * N.x + sin * B.x, cos * N.y + sin * B.y, cos * N.z + sin * B.z).normalize();
      normals.push(normal.x, normal.y, normal.z);
      positions.push(point.x + r * normal.x, point.y + r * normal.y, point.z + r * normal.z);
      uvs.push(t, j / radialSegments);
    }
  }
  for (let i = 1; i <= tubularSegments; i++) {
    for (let j = 1; j <= radialSegments; j++) {
      const a = (radialSegments + 1) * (i - 1) + (j - 1);
      const b = (radialSegments + 1) * i + (j - 1);
      const c = (radialSegments + 1) * i + j;
      const d = (radialSegments + 1) * (i - 1) + j;
      indices.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/** Leaf/feather outline extruded into a thin beveled blade, pointing along +Y. */
function featherGeometry(length: number, width: number, thickness = 0.012): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(width * 0.9, length * 0.18, width * 0.7, length * 0.7, 0, length);
  s.bezierCurveTo(-width * 0.55, length * 0.68, -width * 0.75, length * 0.2, 0, 0);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.5,
    bevelSize: thickness * 0.45,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -thickness / 2);
  return geo;
}

// ============================================================================
// BUILDINGS
// ============================================================================

function createWindowTexture(cols: number, rows: number, seed: number): THREE.CanvasTexture {
  const w = 64 * cols;
  const h = 64 * rows;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  let rnd = seed;
  const next = () => {
    rnd = (rnd * 9301 + 49297) % 233280;
    return rnd / 233280;
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = next() > 0.22;
      ctx.fillStyle = lit ? (next() > 0.5 ? '#FFD98A' : '#FFF1C7') : '#1E293B';
      ctx.fillRect(c * 64 + 14, r * 64 + 12, 36, 40);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Small detailed house: walls, gable roof in the owner's colour, door,
 * lit windows and a chimney. Front door faces +Z.
 */
export function buildHouse(roofHex = '#DC2626'): THREE.Group {
  const g = new THREE.Group();
  const wallMat = physical({ color: '#F8FAFC', roughness: 0.55, metalness: 0.05, clearcoat: 0.3 });
  const trimMat = physical({ color: '#CBD5E1', roughness: 0.5, metalness: 0.2 });
  const roofColor = new THREE.Color(roofHex);
  const roofMat = physical({
    color: roofColor,
    emissive: roofColor,
    emissiveIntensity: 0.06,
    roughness: 0.38,
    metalness: 0.15,
    clearcoat: 0.8,
  });
  const windowMat = glowMaterial('#FFD98A', 1.1);
  const doorMat = physical({ color: '#7C2D12', roughness: 0.5, metalness: 0.1 });

  const W = 0.17;
  const D = 0.15;
  const H = 0.12;

  // Plinth + walls
  addMesh(g, new THREE.BoxGeometry(W + 0.02, 0.018, D + 0.02), trimMat, [0, 0.009, 0]);
  addMesh(g, new THREE.BoxGeometry(W, H, D), wallMat, [0, 0.018 + H / 2, 0]);

  // Gable roof: extruded triangle with overhang
  const roofShape = new THREE.Shape();
  const half = W / 2 + 0.022;
  roofShape.moveTo(-half, 0);
  roofShape.lineTo(0, 0.095);
  roofShape.lineTo(half, 0);
  roofShape.lineTo(-half, 0);
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: D + 0.03,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  roofGeo.translate(0, 0, -(D + 0.03) / 2);
  addMesh(g, roofGeo, roofMat, [0, 0.018 + H, 0]);

  // Chimney
  addMesh(g, new THREE.BoxGeometry(0.028, 0.06, 0.028), trimMat, [0.045, 0.018 + H + 0.06, -0.03]);

  // Door + windows on the front (+Z) face, windows on the sides
  const front = D / 2 + 0.002;
  addMesh(g, new THREE.BoxGeometry(0.036, 0.062, 0.006), doorMat, [0, 0.018 + 0.031, front]);
  for (const x of [-0.05, 0.05]) {
    addMesh(g, new THREE.BoxGeometry(0.03, 0.03, 0.006), windowMat, [x, 0.018 + 0.072, front]);
  }
  for (const side of [-1, 1]) {
    addMesh(
      g,
      new THREE.BoxGeometry(0.006, 0.03, 0.034),
      windowMat,
      [side * (W / 2 + 0.002), 0.018 + 0.07, 0]
    );
  }
  return g;
}

/**
 * Grand hotel tower: podium, glass tower with a lit window grid,
 * gold crown and a glowing rooftop sign in the owner's colour.
 */
export function buildHotel(accentHex = '#E11D48'): THREE.Group {
  const g = new THREE.Group();
  const accent = new THREE.Color(accentHex);
  const podiumMat = physical({ color: '#E2E8F0', roughness: 0.4, metalness: 0.3, clearcoat: 0.5 });
  const frameMat = physical({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.25,
    roughness: 0.3,
    metalness: 0.55,
    clearcoat: 0.8,
  });
  const gold = goldMaterial();

  const towerW = 0.24;
  const towerD = 0.18;
  const towerH = 0.4;

  // Podium with entrance canopy
  addMesh(g, new THREE.BoxGeometry(0.34, 0.06, 0.26), podiumMat, [0, 0.03, 0]);
  addMesh(g, new THREE.BoxGeometry(0.14, 0.012, 0.05), gold, [0, 0.066, 0.145]);
  addMesh(g, new THREE.BoxGeometry(0.08, 0.04, 0.006), glowMaterial('#FFE7A3', 1.0), [0, 0.03, 0.133]);

  // Tower: glass faces with a lit window grid (emissive map)
  const frontTex = createWindowTexture(4, 6, 17);
  const sideTex = createWindowTexture(3, 6, 41);
  const glassFront = new THREE.MeshStandardMaterial({
    color: '#1E3A5F',
    emissive: '#FFFFFF',
    emissiveMap: frontTex,
    emissiveIntensity: 1.0,
    roughness: 0.15,
    metalness: 0.6,
  });
  const glassSide = glassFront.clone();
  glassSide.emissiveMap = sideTex;
  const topMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.4, metalness: 0.5 });
  addMesh(
    g,
    new THREE.BoxGeometry(towerW, towerH, towerD),
    [glassSide, glassSide, topMat, topMat, glassFront, glassFront],
    [0, 0.06 + towerH / 2, 0]
  );

  // Vertical corner pilasters and floor bands in the accent colour
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      addMesh(
        g,
        new THREE.BoxGeometry(0.018, towerH + 0.01, 0.018),
        frameMat,
        [x * towerW / 2, 0.06 + towerH / 2, z * towerD / 2]
      );
    }
  }
  for (const y of [0.18, 0.32]) {
    addMesh(g, new THREE.BoxGeometry(towerW + 0.012, 0.01, towerD + 0.012), frameMat, [0, 0.06 + y, 0]);
  }

  // Crown: stepped gold roof, rooftop sign and antenna
  const roofY = 0.06 + towerH;
  addMesh(g, new THREE.BoxGeometry(towerW + 0.03, 0.02, towerD + 0.03), gold, [0, roofY + 0.01, 0]);
  addMesh(g, new THREE.BoxGeometry(towerW - 0.06, 0.03, towerD - 0.05), gold, [0, roofY + 0.035, 0]);
  addMesh(g, new THREE.BoxGeometry(0.15, 0.045, 0.01), glowMaterial(accentHex, 1.8), [0, roofY + 0.075, 0.03]);
  addMesh(g, new THREE.CylinderGeometry(0.004, 0.006, 0.12, 8), gold, [0.05, roofY + 0.1, -0.03]);
  addMesh(g, new THREE.SphereGeometry(0.012, 12, 10), glowMaterial('#FF4D4D', 2.2), [0.05, roofY + 0.165, -0.03]);
  return g;
}

// ============================================================================
// CREATURE TOKENS
// ============================================================================

/** Seated cyber-wolf: armoured body, long muzzle, pointed ears, curled tail, neon eyes. */
export function buildWolfFigure(root: THREE.Group): void {
  const armor = physical({
    color: '#3B2A6B',
    roughness: 0.3,
    metalness: 0.6,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const fur = physical({ color: '#CBD5E1', roughness: 0.45, metalness: 0.35, clearcoat: 0.6 });
  const neon = glowMaterial('#FF2A85', 1.5);
  const eye = glowMaterial('#22D3EE', 2.4);
  const dark = physical({ color: '#0F172A', roughness: 0.3, metalness: 0.4 });
  const y0 = PEDESTAL_TOP;

  // Haunches and chest (seated pose)
  addMesh(root, new THREE.SphereGeometry(0.12, 28, 20), armor, [0, y0 + 0.1, -0.05], undefined, [1.0, 0.85, 1.1]);
  addMesh(root, new THREE.SphereGeometry(0.1, 28, 20), armor, [0, y0 + 0.21, 0.02], undefined, [0.9, 1.25, 0.9]);
  // Light chest ruff
  addMesh(root, new THREE.SphereGeometry(0.07, 24, 16), fur, [0, y0 + 0.2, 0.08], undefined, [0.85, 1.25, 0.6]);

  // Front legs with paws
  for (const x of [-0.05, 0.05]) {
    addMesh(root, new THREE.CapsuleGeometry(0.026, 0.13, 8, 16), armor, [x, y0 + 0.1, 0.08]);
    addMesh(root, new THREE.SphereGeometry(0.032, 16, 12), fur, [x, y0 + 0.022, 0.1], undefined, [1, 0.6, 1.3]);
  }
  // Neon collar
  addMesh(root, new THREE.TorusGeometry(0.07, 0.013, 12, 32), neon, [0, y0 + 0.29, 0.03], [Math.PI / 2 - 0.25, 0, 0]);

  // Head: skull, long muzzle, nose, jaw
  const head = new THREE.Group();
  head.position.set(0, y0 + 0.37, 0.05);
  head.rotation.x = -0.12;
  root.add(head);
  addMesh(head, new THREE.SphereGeometry(0.075, 28, 20), armor, [0, 0, 0], undefined, [1, 0.92, 1.05]);
  const muzzleGeo = new THREE.CylinderGeometry(0.026, 0.05, 0.12, 20);
  addMesh(head, muzzleGeo, fur, [0, -0.02, 0.09], [Math.PI / 2, 0, 0]);
  addMesh(head, new THREE.SphereGeometry(0.018, 14, 10), dark, [0, -0.012, 0.152]);
  // Eyes
  for (const x of [-0.034, 0.034]) {
    addMesh(head, new THREE.SphereGeometry(0.012, 12, 10), eye, [x, 0.018, 0.06]);
  }
  // Tall pointed ears with neon inner edge
  for (const side of [-1, 1]) {
    const ear = addMesh(
      head,
      new THREE.ConeGeometry(0.028, 0.085, 4),
      armor,
      [side * 0.042, 0.075, -0.01],
      [-0.1, Math.PI / 4, side * -0.28]
    );
    ear.scale.set(1, 1, 0.55);
    addMesh(head, new THREE.ConeGeometry(0.014, 0.05, 4), neon, [side * 0.042, 0.07, 0.004], [-0.1, Math.PI / 4, side * -0.28]);
  }

  // Bushy curled tail wrapping around the side
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, y0 + 0.06, -0.15),
    new THREE.Vector3(0.1, y0 + 0.03, -0.12),
    new THREE.Vector3(0.15, y0 + 0.04, 0.0),
    new THREE.Vector3(0.12, y0 + 0.08, 0.1),
  ]);
  addMesh(root, createTaperedTube(tailCurve, 40, 14, (t) => 0.028 + Math.sin(t * Math.PI) * 0.022), armor);
  addMesh(root, new THREE.SphereGeometry(0.03, 14, 12), fur, [0.12, y0 + 0.082, 0.1], undefined, [0.9, 0.9, 1.2]);
}

/** Imperial jade dragon: S-shaped tapered body, maned head with horns and whiskers, pearl. */
export function buildDragonFigure(root: THREE.Group): void {
  const jade = physical({
    color: '#10B981',
    emissive: '#064E3B',
    emissiveIntensity: 0.3,
    roughness: 0.2,
    metalness: 0.3,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const belly = physical({ color: '#FDE68A', roughness: 0.35, metalness: 0.2, clearcoat: 0.6 });
  const gold = goldMaterial();
  const mane = glowMaterial('#F97316', 0.7);
  const eye = glowMaterial('#FDE047', 2.4);
  const y0 = PEDESTAL_TOP;

  // Serpentine body rising from the back of the pedestal towards the front
  const spine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.17, y0 + 0.02, -0.12),
    new THREE.Vector3(-0.05, y0 + 0.05, -0.18),
    new THREE.Vector3(0.12, y0 + 0.08, -0.08),
    new THREE.Vector3(0.1, y0 + 0.16, 0.06),
    new THREE.Vector3(-0.04, y0 + 0.24, 0.04),
    new THREE.Vector3(-0.06, y0 + 0.36, -0.04),
    new THREE.Vector3(0.0, y0 + 0.45, 0.02),
  ]);
  const radius = (t: number) => 0.022 + Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.95) * 0.034 + t * 0.008;
  addMesh(root, createTaperedTube(spine, 90, 18, radius), jade);

  // Belly plates along the body
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    const p = spine.getPointAt(t);
    const plate = addMesh(root, new THREE.SphereGeometry(radius(t) * 0.75, 12, 8), belly, [p.x, p.y - radius(t) * 0.45, p.z]);
    plate.scale.set(1, 0.45, 1);
  }
  // Golden dorsal fins
  for (let i = 1; i < 14; i++) {
    const t = i / 14;
    const p = spine.getPointAt(t);
    const fin = addMesh(root, new THREE.ConeGeometry(0.014, 0.05, 6), gold, [p.x, p.y + radius(t) + 0.016, p.z]);
    fin.rotation.z = Math.sin(i) * 0.25;
  }

  // Head
  const head = new THREE.Group();
  const top = spine.getPointAt(1);
  head.position.set(top.x, top.y + 0.02, top.z + 0.03);
  root.add(head);
  addMesh(head, new THREE.SphereGeometry(0.058, 24, 18), jade, [0, 0, 0], undefined, [1, 0.85, 1.05]);
  // Long snout and jaw
  addMesh(head, new THREE.BoxGeometry(0.06, 0.04, 0.09, 2, 2, 2), jade, [0, -0.005, 0.07]);
  addMesh(head, new THREE.BoxGeometry(0.052, 0.016, 0.075), belly, [0, -0.033, 0.06], [0.18, 0, 0]);
  addMesh(head, new THREE.SphereGeometry(0.014, 10, 8), jade, [-0.018, 0.012, 0.115]);
  addMesh(head, new THREE.SphereGeometry(0.014, 10, 8), jade, [0.018, 0.012, 0.115]);
  for (const x of [-0.03, 0.03]) {
    addMesh(head, new THREE.SphereGeometry(0.011, 10, 8), eye, [x, 0.024, 0.04]);
  }
  // Swept antler horns
  for (const side of [-1, 1]) {
    const horn = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.025, 0.035, -0.01),
      new THREE.Vector3(side * 0.05, 0.09, -0.05),
      new THREE.Vector3(side * 0.06, 0.13, -0.1),
    ]);
    addMesh(head, createTaperedTube(horn, 16, 8, (t) => 0.011 * (1 - t * 0.8)), gold);
    // Long whiskers
    const whisker = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.025, -0.005, 0.105),
      new THREE.Vector3(side * 0.08, -0.03, 0.12),
      new THREE.Vector3(side * 0.13, -0.08, 0.08),
    ]);
    addMesh(head, createTaperedTube(whisker, 18, 6, (t) => 0.005 * (1 - t * 0.7)), gold);
    // Flame mane tufts
    for (let k = 0; k < 3; k++) {
      addMesh(
        head,
        new THREE.ConeGeometry(0.016, 0.06, 6),
        mane,
        [side * (0.04 + k * 0.006), 0.0 - k * 0.025, -0.045 - k * 0.012],
        [-1.2, 0, side * 0.9]
      );
    }
  }

  // Floating flaming pearl in front of the dragon
  addMesh(
    root,
    new THREE.SphereGeometry(0.045, 24, 18),
    physical({ color: '#FEF9C3', emissive: '#F59E0B', emissiveIntensity: 1.0, roughness: 0.1, clearcoat: 1 }),
    [0.15, y0 + 0.2, 0.16]
  );
}

/** Ice phoenix: rising body, fanned multi-feather wings, flame crest, long tail plumes. */
export function buildPhoenixFigure(root: THREE.Group): void {
  const ice = physical({
    color: '#BAE6FD',
    emissive: '#0284C7',
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.3,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const aurora = physical({
    color: '#C084FC',
    emissive: '#7C3AED',
    emissiveIntensity: 0.6,
    roughness: 0.18,
    metalness: 0.4,
    clearcoat: 0.9,
    side: THREE.DoubleSide,
  });
  const cyan = physical({
    color: '#67E8F9',
    emissive: '#06B6D4',
    emissiveIntensity: 0.7,
    roughness: 0.15,
    metalness: 0.35,
    clearcoat: 0.9,
    side: THREE.DoubleSide,
  });
  const gold = goldMaterial();
  const eye = glowMaterial('#FFFFFF', 2.5);
  const y0 = PEDESTAL_TOP;

  // Flame-like base the bird rises from
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addMesh(
      root,
      new THREE.ConeGeometry(0.03, 0.12, 8),
      i % 2 ? cyan : aurora,
      [Math.cos(a) * 0.08, y0 + 0.05, Math.sin(a) * 0.08],
      [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4]
    );
  }

  // Body: chest leaning forward, neck and head
  addMesh(root, new THREE.SphereGeometry(0.075, 28, 20), ice, [0, y0 + 0.2, 0], [0.35, 0, 0], [0.9, 1.35, 0.95]);
  const neck = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, y0 + 0.26, 0.03),
    new THREE.Vector3(0, y0 + 0.33, 0.07),
    new THREE.Vector3(0, y0 + 0.38, 0.06),
  ]);
  addMesh(root, createTaperedTube(neck, 20, 12, (t) => 0.035 - t * 0.008), ice);
  const head = new THREE.Group();
  head.position.set(0, y0 + 0.4, 0.06);
  root.add(head);
  addMesh(head, new THREE.SphereGeometry(0.038, 20, 16), ice);
  addMesh(head, new THREE.ConeGeometry(0.014, 0.05, 10), gold, [0, -0.006, 0.05], [Math.PI / 2 + 0.25, 0, 0]);
  for (const x of [-0.022, 0.022]) {
    addMesh(head, new THREE.SphereGeometry(0.007, 8, 6), eye, [x, 0.01, 0.028]);
  }
  // Flame crest
  for (let k = 0; k < 3; k++) {
    const crest = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.03, -0.005 - k * 0.012),
      new THREE.Vector3(0, 0.07 + k * 0.01, -0.03 - k * 0.02),
      new THREE.Vector3(0, 0.09 + k * 0.015, -0.07 - k * 0.025),
    ]);
    addMesh(head, createTaperedTube(crest, 12, 8, (t) => 0.01 * (1 - t * 0.85)), k === 1 ? aurora : cyan);
  }

  // Wings: fan of feathers raised in a V
  const feather = featherGeometry(0.22, 0.05);
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * 0.05, y0 + 0.25, -0.02);
    wing.rotation.set(-0.25, side * -0.35, side * -0.55);
    root.add(wing);
    for (let f = 0; f < 6; f++) {
      const len = 1 - f * 0.1;
      const m = addMesh(
        wing,
        feather,
        f % 2 === 0 ? aurora : cyan,
        [side * f * 0.012, 0, -f * 0.004],
        [0, 0, side * (-0.15 - f * 0.22)],
        [len, len, 1]
      );
      m.castShadow = f < 2;
    }
  }

  // Long tail plumes sweeping behind and down
  for (const [dx, mat, len] of [
    [-0.035, aurora, 0.3],
    [0, cyan, 0.36],
    [0.035, aurora, 0.3],
  ] as const) {
    const plume = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, y0 + 0.15, -0.06),
      new THREE.Vector3(dx * 2, y0 + 0.1, -0.06 - len * 0.45),
      new THREE.Vector3(dx * 4, y0 + 0.16, -0.06 - len),
    ]);
    addMesh(root, createTaperedTube(plume, 30, 10, (t) => 0.012 + Math.sin(t * Math.PI) * 0.01), mat);
    addMesh(root, new THREE.SphereGeometry(0.022, 14, 10), gold, [dx * 4, y0 + 0.16, -0.06 - len], undefined, [1, 0.5, 1.4]);
  }
}

// ============================================================================
// CLASSIC TOKENS
// ============================================================================

/** Outline in the XZ plane (shape y = -z), extruded upward by `height`. */
function slabFromOutline(shape: THREE.Shape, height: number, bevel = 0.012): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 18,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** Boat-like outline: pointed bow at +Z, rounded stern at -Z. */
function boatOutline(halfWidth: number, stern: number, bow: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, -bow);
  s.bezierCurveTo(halfWidth * 0.9, -bow * 0.55, halfWidth, -bow * 0.1, halfWidth, stern * 0.4);
  s.bezierCurveTo(halfWidth, stern * 0.85, halfWidth * 0.75, stern, 0, stern);
  s.bezierCurveTo(-halfWidth * 0.75, stern, -halfWidth, stern * 0.85, -halfWidth, stern * 0.4);
  s.bezierCurveTo(-halfWidth, -bow * 0.1, -halfWidth * 0.9, -bow * 0.55, 0, -bow);
  return s;
}

/**
 * Staunton chess knight: turned marble base with gold collar, horse head
 * with carved mane, ears, eyes and nostrils. Faces +Z.
 */
export function buildKnightFigure(root: THREE.Group): void {
  const marble = physical({
    color: '#F1F5F9',
    roughness: 0.2,
    metalness: 0.08,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    sheen: 0.4,
    sheenColor: new THREE.Color('#CBD5E1'),
  });
  const gold = goldMaterial();
  const dark = physical({ color: '#0F172A', roughness: 0.1, metalness: 0.3, clearcoat: 1 });
  const y0 = PEDESTAL_TOP;

  // Turned base: wide foot, bead, waist and collar
  const basePts = [
    [0, 0],
    [0.2, 0],
    [0.205, 0.02],
    [0.185, 0.04],
    [0.15, 0.05],
    [0.135, 0.07],
    [0.15, 0.085],
    [0.14, 0.1],
    [0, 0.1],
  ].map(([x, y]) => new THREE.Vector2(x, y + y0));
  addMesh(root, new THREE.LatheGeometry(basePts, 40), marble);
  addMesh(root, new THREE.TorusGeometry(0.15, 0.014, 12, 40), gold, [0, y0 + 0.05, 0], [Math.PI / 2, 0, 0]);
  addMesh(root, new THREE.TorusGeometry(0.142, 0.012, 12, 40), gold, [0, y0 + 0.1, 0], [Math.PI / 2, 0, 0]);

  // Horse head profile (x = forward, y = up)
  const h = new THREE.Shape();
  h.moveTo(-0.115, 0);
  h.lineTo(0.12, 0);
  h.bezierCurveTo(0.135, 0.06, 0.095, 0.11, 0.08, 0.15);
  h.bezierCurveTo(0.1, 0.19, 0.17, 0.215, 0.205, 0.235);
  h.bezierCurveTo(0.245, 0.255, 0.25, 0.305, 0.215, 0.325);
  h.bezierCurveTo(0.17, 0.35, 0.12, 0.37, 0.085, 0.405);
  h.lineTo(0.06, 0.465);
  h.quadraticCurveTo(0.04, 0.505, 0.02, 0.5);
  h.lineTo(-0.015, 0.44);
  h.bezierCurveTo(-0.09, 0.405, -0.14, 0.3, -0.15, 0.18);
  h.bezierCurveTo(-0.155, 0.1, -0.135, 0.04, -0.115, 0);
  const headGeo = new THREE.ExtrudeGeometry(h, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.025,
    bevelSegments: 6,
    curveSegments: 24,
  });
  headGeo.translate(0, 0, -0.05);

  const head = new THREE.Group();
  head.rotation.y = -Math.PI / 2; // local +X (forward) -> world +Z
  head.position.y = y0 + 0.1;
  root.add(head);
  addMesh(head, headGeo, marble);

  // Gold mane ridge along the back of the neck
  const maneCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.03, 0.455, 0),
    new THREE.Vector3(-0.105, 0.415, 0),
    new THREE.Vector3(-0.165, 0.32, 0),
    new THREE.Vector3(-0.185, 0.2, 0),
    new THREE.Vector3(-0.175, 0.07, 0),
  ]);
  addMesh(
    head,
    createTaperedTube(maneCurve, 40, 10, (t) => 0.034 * Math.sin(Math.PI * (0.1 + t * 0.82))),
    gold
  );
  for (let i = 0; i < 5; i++) {
    const p = maneCurve.getPointAt(0.12 + i * 0.17);
    addMesh(head, new THREE.SphereGeometry(0.026, 12, 10), gold, [p.x - 0.014, p.y + 0.006, 0]);
  }

  // Eyes, nostrils, mouth line, ears
  for (const side of [-1, 1]) {
    addMesh(head, new THREE.SphereGeometry(0.019, 14, 12), dark, [0.1, 0.355, side * 0.083], undefined, [1, 1, 0.6]);
    addMesh(head, new THREE.SphereGeometry(0.009, 10, 8), glowMaterial('#E0F2FE', 0.6), [0.106, 0.362, side * 0.093]);
    addMesh(head, new THREE.SphereGeometry(0.011, 10, 8), dark, [0.235, 0.29, side * 0.045], undefined, [1, 1, 0.6]);
  }
}

/**
 * Superyacht: two-tone hull with a stripe in the player's colour, teak deck,
 * three tiers of white superstructure with tinted window bands, radar arch,
 * mast and bow railing. Bow faces +Z.
 */
export function buildYachtFigure(root: THREE.Group, accentHex: string): void {
  const white = physical({ color: '#F8FAFC', roughness: 0.14, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });
  const navy = physical({ color: '#0F1B3D', roughness: 0.2, metalness: 0.4, clearcoat: 1 });
  const accent = physical({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.4,
    clearcoat: 1,
  });
  const teak = new THREE.MeshStandardMaterial({ color: '#B7793C', roughness: 0.6, metalness: 0.05 });
  const glass = physical({
    color: '#0B1220',
    emissive: '#38BDF8',
    emissiveIntensity: 0.25,
    roughness: 0.05,
    metalness: 0.6,
    clearcoat: 1,
  });
  const chrome = physical({ color: '#E2E8F0', roughness: 0.12, metalness: 0.95, clearcoat: 0.6 });
  const y0 = PEDESTAL_TOP + 0.01;

  // Hull: taper the bottom and lift the bow for a sheer line
  const hullGeo = slabFromOutline(boatOutline(0.13, 0.27, 0.36), 0.12, 0.018);
  const pos = hullGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp(y / 0.12, 0, 1);
    pos.setX(i, pos.getX(i) * (0.55 + 0.45 * t));
    if (z > 0.05) pos.setY(i, y + t * (z - 0.05) * 0.22);
  }
  hullGeo.computeVertexNormals();
  const hullLower = addMesh(root, hullGeo, white, [0, y0, 0]);
  hullLower.receiveShadow = true;

  // Navy boot top + colour stripe (slightly larger copies, thin)
  const boot = slabFromOutline(boatOutline(0.112, 0.255, 0.33), 0.035, 0.01);
  addMesh(root, boot, navy, [0, y0 - 0.004, 0], undefined, [1.02, 1, 1.02]);
  const stripe = slabFromOutline(boatOutline(0.137, 0.28, 0.375), 0.014, 0.004);
  addMesh(root, stripe, accent, [0, y0 + 0.07, 0], undefined, [1, 1, 1]);

  // Teak deck
  const deckTop = y0 + 0.12;
  addMesh(root, slabFromOutline(boatOutline(0.115, 0.25, 0.32), 0.008, 0.004), teak, [0, deckTop, 0]);

  // Superstructure tiers
  const tiers = [
    { hw: 0.095, stern: 0.2, bow: 0.13, h: 0.065 },
    { hw: 0.075, stern: 0.16, bow: 0.06, h: 0.055 },
    { hw: 0.055, stern: 0.1, bow: 0.0, h: 0.045 },
  ];
  let y = deckTop + 0.008;
  tiers.forEach((tr, i) => {
    const outline = boatOutline(tr.hw, tr.stern, Math.max(0.04, tr.bow + 0.04));
    addMesh(root, slabFromOutline(outline, tr.h, 0.004), white, [0, y, -0.03 - i * 0.012]);
    // Tinted window band
    const band = slabFromOutline(outline, tr.h * 0.42, 0.004);
    addMesh(root, band, glass, [0, y + tr.h * 0.38, -0.03 - i * 0.012], undefined, [1.14, 1, 1.06]);
    y += tr.h + 0.006;
  });

  // Radar arch, mast and dome
  const arch = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.06, y - 0.05, -0.1),
    new THREE.Vector3(-0.045, y + 0.06, -0.13),
    new THREE.Vector3(0.045, y + 0.06, -0.13),
    new THREE.Vector3(0.06, y - 0.05, -0.1),
  ]);
  addMesh(root, new THREE.TubeGeometry(arch, 24, 0.012, 10, false), chrome);
  addMesh(root, new THREE.CylinderGeometry(0.005, 0.007, 0.12, 8), chrome, [0, y + 0.11, -0.125]);
  addMesh(root, new THREE.SphereGeometry(0.022, 16, 12), white, [0, y + 0.075, -0.13], undefined, [1, 0.8, 1]);
  addMesh(root, new THREE.SphereGeometry(0.011, 10, 8), glowMaterial(accentHex, 2), [0, y + 0.175, -0.125]);

  // Bow railing
  const rail = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.1, deckTop + 0.035, 0.08),
    new THREE.Vector3(-0.07, deckTop + 0.045, 0.22),
    new THREE.Vector3(0, deckTop + 0.07, 0.34),
    new THREE.Vector3(0.07, deckTop + 0.045, 0.22),
    new THREE.Vector3(0.1, deckTop + 0.035, 0.08),
  ]);
  addMesh(root, new THREE.TubeGeometry(rail, 40, 0.006, 6, false), chrome);
  for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    const p = rail.getPointAt(t);
    addMesh(root, new THREE.CylinderGeometry(0.004, 0.004, 0.05, 6), chrome, [p.x, p.y - 0.022, p.z]);
  }
  // Navigation lights
  addMesh(root, new THREE.SphereGeometry(0.011, 10, 8), glowMaterial('#22C55E', 2), [0.1, deckTop + 0.04, 0.02]);
  addMesh(root, new THREE.SphereGeometry(0.011, 10, 8), glowMaterial('#EF4444', 2), [-0.1, deckTop + 0.04, 0.02]);
}
