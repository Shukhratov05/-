import * as THREE from 'three';

/**
 * Board buildings: houses and hotels in the owner's colour. Both face +Z.
 * (Player tokens live in tokenModels.ts.)
 */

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
