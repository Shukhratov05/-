import * as THREE from 'three';
import { DISTRICT_COLORS } from './catalog';
import type { Board3DTheme, BoardTile } from './types';

export const TILE_PITCH = 1.46;
export const TILE_SIZE = 1.41;
export const BOARD_TOP_Y = 0.24;

export function getTileWorldCenter(tile: BoardTile): THREE.Vector3 {
  const x = (tile.gridCol - 5) * TILE_PITCH;
  const z = (tile.gridRow - 5) * TILE_PITCH;
  return new THREE.Vector3(x, BOARD_TOP_Y, z);
}

/**
 * Recursively disposes geometries, materials, and non-shared textures in a Three.js hierarchy
 * to guarantee zero WebGL resource leaks when switching boards, backgrounds, or turns.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !mesh.userData?.sharedGeometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (mat && !mesh.userData?.sharedMaterial) {
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        if (!m || m.userData?.sharedMaterial) continue;
        const std = m as THREE.MeshStandardMaterial & {
          map?: THREE.Texture | null;
          bumpMap?: THREE.Texture | null;
          roughnessMap?: THREE.Texture | null;
          emissiveMap?: THREE.Texture | null;
          normalMap?: THREE.Texture | null;
          alphaMap?: THREE.Texture | null;
        };
        const texList = [
          std.map,
          std.bumpMap,
          std.roughnessMap,
          std.emissiveMap,
          std.normalMap,
          std.alphaMap,
        ];
        for (const t of texList) {
          if (t && !t.userData?.sharedTexture) {
            t.dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

let cachedContactShadowTex: THREE.CanvasTexture | null = null;
function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    grad.addColorStop(0.58, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.sharedTexture = true;
  cachedContactShadowTex = tex;
  return tex;
}

function createContactShadow(radius = 0.36): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.01;
  return mesh;
}

/**
 * Helper to create a smooth turned pedestal base with a recessed glowing player ring.
 */
function addSculptedPedestal(root: THREE.Group, playerColorHex: string): void {
  const playerColor = new THREE.Color(playerColorHex);
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.32, 0.025),
    new THREE.Vector2(0.295, 0.055),
    new THREE.Vector2(0.255, 0.075),
    new THREE.Vector2(0.24, 0.09),
    new THREE.Vector2(0.0, 0.09),
  ];
  const baseGeo = new THREE.LatheGeometry(pts, 32);
  const baseMat = new THREE.MeshPhysicalMaterial({
    color: '#111827',
    roughness: 0.38,
    metalness: 0.55,
    clearcoat: 0.5,
    clearcoatRoughness: 0.22,
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  root.add(baseMesh);

  const ringMat = new THREE.MeshStandardMaterial({
    color: playerColor,
    emissive: playerColor,
    emissiveIntensity: 0.9,
    roughness: 0.22,
    metalness: 0.45,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.022, 16, 40), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.045;
  root.add(ring);
}

/**
 * Builds a smooth, high-craft sculpted 3D collectible figurine for all 12 shop tokens.
 * Uses LatheGeometry, curved beveled ExtrudeGeometry, TubeGeometry, and MeshPhysicalMaterial
 * (zero coarse low-poly blocks or jagged 4-side cones).
 */
export function build3DToken(tokenId: string, playerColorHex: string): THREE.Group {
  const root = new THREE.Group();
  root.add(createContactShadow(0.38));
  addSculptedPedestal(root, playerColorHex);

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: '#E2E8F0',
    roughness: 0.14,
    metalness: 0.94,
    clearcoat: 0.6,
  });
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: '#F5C451',
    emissive: '#92400E',
    emissiveIntensity: 0.18,
    roughness: 0.18,
    metalness: 0.92,
    clearcoat: 0.5,
  });

  // 1. TOP HAT (Культовый цилиндр магната)
  if (tokenId === 'token_tophat') {
    const silkMat = new THREE.MeshPhysicalMaterial({
      color: '#18181B',
      roughness: 0.32,
      metalness: 0.18,
      clearcoat: 0.72,
      clearcoatRoughness: 0.18,
    });
    const ribbonMat = new THREE.MeshPhysicalMaterial({
      color: '#BE123C',
      emissive: '#881337',
      emissiveIntensity: 0.22,
      roughness: 0.38,
      metalness: 0.12,
      clearcoat: 0.4,
    });

    // Turned smooth top hat profile with gracefully curled brim & concave waist
    const hatPts = [
      new THREE.Vector2(0.0, 0.09),
      new THREE.Vector2(0.26, 0.095),
      new THREE.Vector2(0.295, 0.12),
      new THREE.Vector2(0.275, 0.145),
      new THREE.Vector2(0.185, 0.14),
      new THREE.Vector2(0.172, 0.24),
      new THREE.Vector2(0.188, 0.39),
      new THREE.Vector2(0.215, 0.5),
      new THREE.Vector2(0.195, 0.525),
      new THREE.Vector2(0.0, 0.53),
    ];
    const hat = new THREE.Mesh(new THREE.LatheGeometry(hatPts, 36), silkMat);
    hat.castShadow = true;
    root.add(hat);

    // Satin crimson hatband
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.182, 0.186, 0.085, 32, 1, true), ribbonMat);
    band.position.y = 0.185;
    root.add(band);

    // Curved gold buckle clasp on front
    const buckleFrame = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 12, 24), goldMat);
    buckleFrame.position.set(0, 0.185, 0.184);
    root.add(buckleFrame);

    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.01, 10, 36), goldMat);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = 0.132;
    root.add(goldRim);
    return root;
  }

  // 2. CLASSIC ROADSTER CAR (Обтекаемый 3D-спорткар без угловатых блоков)
  if (tokenId === 'token_classic_car') {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#E11D48',
      roughness: 0.18,
      metalness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#38BDF8',
      emissive: '#0284C7',
      emissiveIntensity: 0.28,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: '#0F172A',
      roughness: 0.82,
      metalness: 0.08,
    });
    const lightMat = new THREE.MeshStandardMaterial({
      color: '#FEF08A',
      emissive: '#FACC15',
      emissiveIntensity: 1.3,
      roughness: 0.15,
    });

    // Smooth curved sports-car side silhouette extruded along X
    const shape = new THREE.Shape();
    shape.moveTo(-0.27, 0.14);
    shape.bezierCurveTo(-0.29, 0.23, -0.22, 0.28, -0.1, 0.285);
    shape.bezierCurveTo(0.02, 0.29, 0.12, 0.27, 0.24, 0.235);
    shape.bezierCurveTo(0.3, 0.215, 0.31, 0.16, 0.27, 0.14);
    shape.lineTo(-0.27, 0.14);

    const chassisGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.032,
      bevelSegments: 5,
      curveSegments: 20,
    });
    chassisGeo.center();
    const chassis = new THREE.Mesh(chassisGeo, bodyMat);
    chassis.rotation.y = -Math.PI / 2;
    chassis.position.set(0, 0.22, 0.01);
    chassis.castShadow = true;
    root.add(chassis);

    // Sculpted panoramic glass dome cockpit
    const cockpit = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      glassMat
    );
    cockpit.scale.set(0.95, 0.82, 1.38);
    cockpit.position.set(0, 0.27, -0.04);
    root.add(cockpit);

    // Sleek racing rollbar / roof trim
    const rollbar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.014, 12, 24, Math.PI), chromeMat);
    rollbar.position.set(0, 0.285, -0.12);
    root.add(rollbar);

    // Curved front & rear chrome bumpers
    const frontBumper = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.24, 8, 16), chromeMat);
    frontBumper.rotation.z = Math.PI / 2;
    frontBumper.position.set(0, 0.165, 0.31);
    root.add(frontBumper);

    const rearBumper = frontBumper.clone();
    rearBumper.position.z = -0.29;
    root.add(rearBumper);

    // 4 smooth chamfered tires + chrome alloy hubs
    const wheelCoords: Array<[number, number]> = [
      [-0.165, 0.17],
      [0.165, 0.17],
      [-0.165, -0.155],
      [0.165, -0.155],
    ];
    for (const [wx, wz] of wheelCoords) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.028, 12, 24), tireMat);
      tire.rotation.y = Math.PI / 2;
      tire.position.set(wx, 0.155, wz);
      root.add(tire);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.052, 20), chromeMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wx, 0.155, wz);
      root.add(hub);
    }

    // Dual glowing round headlights + crimson taillights
    for (const sx of [-0.095, 0.095]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), lightMat);
      hl.position.set(sx, 0.22, 0.295);
      root.add(hl);
    }
    return root;
  }

  // 3. CHESS KNIGHT (Королевский шахматный конь)
  if (tokenId === 'token_chess_knight') {
    const marbleMat = new THREE.MeshPhysicalMaterial({
      color: '#F1F5F9',
      roughness: 0.22,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });

    // Turned classical column waist
    const colPts = [
      new THREE.Vector2(0.0, 0.09),
      new THREE.Vector2(0.21, 0.09),
      new THREE.Vector2(0.18, 0.13),
      new THREE.Vector2(0.13, 0.17),
      new THREE.Vector2(0.16, 0.21),
      new THREE.Vector2(0.0, 0.21),
    ];
    const col = new THREE.Mesh(new THREE.LatheGeometry(colPts, 32), goldMat);
    col.castShadow = true;
    root.add(col);

    // Graceful curved knight silhouette
    const kShape = new THREE.Shape();
    kShape.moveTo(-0.11, 0.0);
    kShape.lineTo(0.11, 0.0);
    kShape.bezierCurveTo(0.12, 0.09, 0.08, 0.16, 0.13, 0.22);
    kShape.bezierCurveTo(0.19, 0.23, 0.22, 0.26, 0.18, 0.3);
    kShape.bezierCurveTo(0.12, 0.34, 0.07, 0.37, 0.04, 0.43);
    kShape.bezierCurveTo(0.01, 0.44, -0.02, 0.41, -0.03, 0.39);
    kShape.bezierCurveTo(-0.13, 0.36, -0.18, 0.25, -0.15, 0.12);
    kShape.bezierCurveTo(-0.14, 0.06, -0.12, 0.02, -0.11, 0.0);

    const knightGeo = new THREE.ExtrudeGeometry(kShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.026,
      bevelSegments: 5,
      curveSegments: 22,
    });
    knightGeo.center();
    const knight = new THREE.Mesh(knightGeo, marbleMat);
    knight.rotation.y = Math.PI / 6;
    knight.position.set(0, 0.38, 0.01);
    knight.castShadow = true;
    root.add(knight);

    // Golden royal collar ring
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.018, 12, 32), goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.205;
    root.add(collar);
    return root;
  }

  // 4. CYBER WOLF (Плавный скульптурный бюст Кибер-Волка)
  if (tokenId === 'token_wolf') {
    const armorMat = new THREE.MeshPhysicalMaterial({
      color: '#2E1065',
      roughness: 0.28,
      metalness: 0.65,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });
    const neonMat = new THREE.MeshStandardMaterial({
      color: '#FF2A85',
      emissive: '#FF2A85',
      emissiveIntensity: 1.0,
      roughness: 0.18,
      metalness: 0.3,
    });

    // Smooth turned armor bust
    const bustPts = [
      new THREE.Vector2(0.0, 0.09),
      new THREE.Vector2(0.21, 0.09),
      new THREE.Vector2(0.19, 0.19),
      new THREE.Vector2(0.145, 0.29),
      new THREE.Vector2(0.115, 0.36),
      new THREE.Vector2(0.0, 0.36),
    ];
    const bust = new THREE.Mesh(new THREE.LatheGeometry(bustPts, 32), armorMat);
    bust.castShadow = true;
    root.add(bust);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 14, 32), chromeMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.32;
    root.add(collar);

    // Smooth sculpted cranium & swept muzzle
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.145, 24, 20), armorMat);
    skull.scale.set(0.92, 0.96, 1.12);
    skull.position.set(0, 0.44, -0.01);
    skull.castShadow = true;
    root.add(skull);

    const muzzle = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.12, 12, 20), armorMat);
    muzzle.rotation.x = Math.PI / 2 + 0.14;
    muzzle.scale.set(1.05, 1.0, 0.78);
    muzzle.position.set(0, 0.41, 0.13);
    root.add(muzzle);

    // Curved glowing wrap-around cyber visor
    const visor = new THREE.Mesh(
      new THREE.TorusGeometry(0.125, 0.024, 12, 24, Math.PI * 0.72),
      neonMat
    );
    visor.rotation.x = Math.PI / 2;
    visor.rotation.z = -Math.PI * 0.86;
    visor.position.set(0, 0.465, 0.03);
    root.add(visor);

    // Sculpted swept ears (curved beveled ExtrudeGeometry)
    const earShape = new THREE.Shape();
    earShape.moveTo(-0.045, 0);
    earShape.quadraticCurveTo(-0.02, 0.14, 0.01, 0.18);
    earShape.quadraticCurveTo(0.045, 0.11, 0.042, 0);
    earShape.closePath();
    const earGeo = new THREE.ExtrudeGeometry(earShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 3,
    });
    earGeo.center();
    const earL = new THREE.Mesh(earGeo, neonMat);
    earL.position.set(-0.085, 0.59, -0.03);
    earL.rotation.set(-0.15, 0.25, 0.22);
    root.add(earL);

    const earR = earL.clone();
    earR.position.x = 0.085;
    earR.rotation.set(-0.15, -0.25, -0.22);
    root.add(earR);
    return root;
  }

  // 5. QUANTUM DRONE (Аэродинамический 3D-дрон)
  if (tokenId === 'token_drone') {
    const hullMat = new THREE.MeshPhysicalMaterial({
      color: '#1E293B',
      roughness: 0.24,
      metalness: 0.74,
      clearcoat: 0.8,
    });
    const neonMat = new THREE.MeshStandardMaterial({
      color: '#A3E635',
      emissive: '#84CC16',
      emissiveIntensity: 1.0,
      roughness: 0.18,
    });
    const rotorDiscMat = new THREE.MeshBasicMaterial({
      color: '#BEF264',
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    });

    // Sleek curved stand pylon
    const pylonPts = [
      new THREE.Vector2(0.0, 0.09),
      new THREE.Vector2(0.085, 0.09),
      new THREE.Vector2(0.035, 0.22),
      new THREE.Vector2(0.042, 0.34),
      new THREE.Vector2(0.0, 0.34),
    ];
    const pylon = new THREE.Mesh(new THREE.LatheGeometry(pylonPts, 24), chromeMat);
    root.add(pylon);

    // Streamlined smooth saucer fuselage
    const hull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 28, 20), hullMat);
    hull.scale.set(1.15, 0.52, 1.32);
    hull.position.y = 0.39;
    hull.castShadow = true;
    root.add(hull);

    // Optical glass camera eye + luminous bezel
    const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 12, 24), chromeMat);
    lensRing.position.set(0, 0.385, 0.19);
    root.add(lensRing);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.052, 18, 14), neonMat);
    lens.position.set(0, 0.385, 0.185);
    root.add(lens);

    // 4 curved tubular arms + ducted turbine shrouds
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.11, 0.38, Math.sin(a) * 0.11),
        new THREE.Vector3(Math.cos(a) * 0.19, 0.43, Math.sin(a) * 0.19),
        new THREE.Vector3(Math.cos(a) * 0.255, 0.44, Math.sin(a) * 0.255),
      ]);
      const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.018, 10, false), hullMat);
      root.add(arm);

      const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.015, 12, 28), neonMat);
      shroud.rotation.x = Math.PI / 2;
      shroud.position.set(Math.cos(a) * 0.26, 0.44, Math.sin(a) * 0.26);
      root.add(shroud);

      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.068, 20), rotorDiscMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(Math.cos(a) * 0.26, 0.442, Math.sin(a) * 0.26);
      root.add(disc);
    }
    return root;
  }

  // 6. LUXURY SUPERYACHT (Люкс Яхта)
  if (tokenId === 'token_yacht') {
    const hullMat = new THREE.MeshPhysicalMaterial({
      color: '#F8FAFC',
      roughness: 0.15,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const deckMat = new THREE.MeshStandardMaterial({
      color: '#B45309',
      roughness: 0.55,
      metalness: 0.08,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#0284C7',
      emissive: '#0369A1',
      emissiveIntensity: 0.3,
      roughness: 0.08,
      metalness: 0.35,
      clearcoat: 1.0,
    });

    // Sleek pointed superyacht hull (top-down ExtrudeGeometry)
    const hullShape = new THREE.Shape();
    hullShape.moveTo(0, 0.32);
    hullShape.bezierCurveTo(0.14, 0.16, 0.15, -0.1, 0.125, -0.28);
    hullShape.lineTo(-0.125, -0.28);
    hullShape.bezierCurveTo(-0.15, -0.1, -0.14, 0.16, 0, 0.32);

    const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.095,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 4,
      curveSegments: 20,
    });
    hullGeo.rotateX(Math.PI / 2);
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.position.set(0, 0.22, 0);
    hull.castShadow = true;
    root.add(hull);

    // Teak deck inlay
    const teak = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.02, 20), deckMat);
    teak.scale.set(1.0, 1, 2.2);
    teak.position.set(0, 0.24, -0.02);
    root.add(teak);

    // Stepped glass bridge cabins
    const cabin1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.18, 10, 20), glassMat);
    cabin1.rotation.x = Math.PI / 2;
    cabin1.scale.set(1.15, 1.0, 0.65);
    cabin1.position.set(0, 0.285, -0.03);
    root.add(cabin1);

    const deck2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.16, 10, 20), hullMat);
    deck2.rotation.x = Math.PI / 2;
    deck2.scale.set(1.1, 1.0, 0.32);
    deck2.position.set(0, 0.335, -0.04);
    root.add(deck2);

    const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.1, 10, 18), glassMat);
    bridge.rotation.x = Math.PI / 2;
    bridge.scale.set(1.1, 1.0, 0.58);
    bridge.position.set(0, 0.375, -0.02);
    root.add(bridge);

    // Sweeping radar arch
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.08, 0.35, -0.09),
      new THREE.Vector3(-0.055, 0.48, -0.14),
      new THREE.Vector3(0.055, 0.48, -0.14),
      new THREE.Vector3(0.08, 0.35, -0.09),
    ]);
    const arch = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 20, 0.014, 10, false), chromeMat);
    root.add(arch);
    return root;
  }

  // 7. STAR SHUTTLE ROCKET (Звёздный Шаттл)
  if (tokenId === 'token_rocket') {
    const whiteMat = new THREE.MeshPhysicalMaterial({
      color: '#F8FAFC',
      roughness: 0.18,
      metalness: 0.25,
      clearcoat: 0.95,
    });
    const orangeMat = new THREE.MeshPhysicalMaterial({
      color: '#EA580C',
      emissive: '#C2410C',
      emissiveIntensity: 0.22,
      roughness: 0.24,
      metalness: 0.48,
      clearcoat: 0.8,
    });
    const plasmaMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#00F0FF',
      emissiveIntensity: 1.25,
      roughness: 0.15,
    });

    // Smooth ogive rocket fuselage via LatheGeometry
    const bodyPts = [
      new THREE.Vector2(0.0, 0.18),
      new THREE.Vector2(0.072, 0.18),
      new THREE.Vector2(0.115, 0.26),
      new THREE.Vector2(0.138, 0.38),
      new THREE.Vector2(0.125, 0.51),
      new THREE.Vector2(0.082, 0.62),
      new THREE.Vector2(0.028, 0.71),
      new THREE.Vector2(0.0, 0.74),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(bodyPts, 32), whiteMat);
    body.castShadow = true;
    root.add(body);

    // Nosecone collar & tip cap
    const nosePts = [
      new THREE.Vector2(0.082, 0.618),
      new THREE.Vector2(0.03, 0.71),
      new THREE.Vector2(0.0, 0.745),
    ];
    const nose = new THREE.Mesh(new THREE.LatheGeometry(nosePts, 28), orangeMat);
    root.add(nose);

    // Circular porthole window
    const portRing = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.011, 12, 24), chromeMat);
    portRing.position.set(0, 0.45, 0.13);
    root.add(portRing);
    const portGlass = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 12), plasmaMat);
    portGlass.scale.set(1, 1, 0.45);
    portGlass.position.set(0, 0.45, 0.125);
    root.add(portGlass);

    // 3 gracefully swept delta fins
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0.26);
    finShape.bezierCurveTo(0.14, 0.22, 0.17, 0.1, 0.15, 0.0);
    finShape.lineTo(0.06, 0.05);
    finShape.lineTo(0, 0.12);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 3,
    });
    finGeo.translate(0, 0, -0.009);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const fin = new THREE.Mesh(finGeo, orangeMat);
      fin.position.y = 0.095;
      fin.rotation.y = a;
      fin.castShadow = true;
      root.add(fin);
    }

    // Glowing plasma exhaust dome
    const plume = new THREE.Mesh(new THREE.SphereGeometry(0.064, 16, 12), plasmaMat);
    plume.scale.set(1, 1.3, 1);
    plume.position.y = 0.145;
    root.add(plume);
    return root;
  }

  // 8. IMPERIAL CROWN (Императорская корона с изогнутыми дугами)
  if (tokenId === 'token_crown') {
    const velvetMat = new THREE.MeshPhysicalMaterial({
      color: '#881337',
      roughness: 0.78,
      metalness: 0.06,
      sheen: 0.8,
      sheenColor: new THREE.Color('#FB7185'),
    });
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: '#00F0FF',
      emissive: '#0284C7',
      emissiveIntensity: 0.85,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
    });

    // Turned royal gold circlet
    const bandPts = [
      new THREE.Vector2(0.16, 0.09),
      new THREE.Vector2(0.195, 0.115),
      new THREE.Vector2(0.215, 0.17),
      new THREE.Vector2(0.235, 0.245),
      new THREE.Vector2(0.21, 0.26),
      new THREE.Vector2(0.18, 0.22),
    ];
    const band = new THREE.Mesh(new THREE.LatheGeometry(bandPts, 36), goldMat);
    band.castShadow = true;
    root.add(band);

    // Plush velvet crown dome cushion
    const cushion = new THREE.Mesh(new THREE.SphereGeometry(0.195, 28, 20), velvetMat);
    cushion.scale.set(1.0, 0.84, 1.0);
    cushion.position.y = 0.29;
    root.add(cushion);

    // 4 graceful imperial curved arches meeting at the crown apex
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const archCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.22, 0.245, Math.sin(a) * 0.22),
        new THREE.Vector3(Math.cos(a) * 0.235, 0.41, Math.sin(a) * 0.235),
        new THREE.Vector3(Math.cos(a) * 0.11, 0.51, Math.sin(a) * 0.11),
        new THREE.Vector3(0, 0.505, 0),
      ]);
      const arch = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 22, 0.022, 12, false), goldMat);
      arch.castShadow = true;
      root.add(arch);

      // Bezel-set jewel at base of each arch + midpoint pearl
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), gemMat);
      gem.position.set(Math.cos(a) * 0.225, 0.185, Math.sin(a) * 0.225);
      root.add(gem);
    }

    // Royal monde orb & sculpted finial on top
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 16), goldMat);
    orb.position.y = 0.555;
    root.add(orb);
    const topGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 1), gemMat);
    topGem.position.y = 0.645;
    root.add(topGem);
    return root;
  }

  // 9. SAMURAI KABUTO HELM (Шлем Самурая)
  if (tokenId === 'token_katana_helm') {
    const lacquerMat = new THREE.MeshPhysicalMaterial({
      color: '#181014',
      roughness: 0.16,
      metalness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const crimsonMat = new THREE.MeshPhysicalMaterial({
      color: '#DC2626',
      emissive: '#7F1D1D',
      emissiveIntensity: 0.25,
      roughness: 0.24,
      metalness: 0.3,
      clearcoat: 0.85,
    });

    // Layered shikoro neck guard + domed kabuto helmet bowl (smooth LatheGeometry)
    const helmPts = [
      new THREE.Vector2(0.0, 0.12),
      new THREE.Vector2(0.245, 0.13),
      new THREE.Vector2(0.225, 0.185),
      new THREE.Vector2(0.238, 0.195),
      new THREE.Vector2(0.205, 0.255),
      new THREE.Vector2(0.195, 0.34),
      new THREE.Vector2(0.155, 0.435),
      new THREE.Vector2(0.085, 0.49),
      new THREE.Vector2(0.0, 0.505),
    ];
    const helm = new THREE.Mesh(new THREE.LatheGeometry(helmPts, 36), lacquerMat);
    helm.castShadow = true;
    root.add(helm);

    // Crimson silk lacing trim rings
    for (const [ry, rr] of [
      [0.16, 0.236],
      [0.22, 0.222],
      [0.295, 0.202],
    ]) {
      const lace = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.013, 10, 36), crimsonMat);
      lace.rotation.x = Math.PI / 2;
      lace.position.y = ry;
      root.add(lace);
    }

    // Sweeping golden Maedate crescent crest
    const crescent = new THREE.Shape();
    crescent.moveTo(0, 0.0);
    crescent.bezierCurveTo(0.14, 0.02, 0.24, 0.15, 0.23, 0.31);
    crescent.bezierCurveTo(0.18, 0.19, 0.09, 0.09, 0, 0.085);
    crescent.bezierCurveTo(-0.09, 0.09, -0.18, 0.19, -0.23, 0.31);
    crescent.bezierCurveTo(-0.24, 0.15, -0.14, 0.02, 0, 0.0);
    const crestGeo = new THREE.ExtrudeGeometry(crescent, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.009,
      bevelSize: 0.007,
      bevelSegments: 3,
      curveSegments: 22,
    });
    crestGeo.translate(0, 0, -0.009);
    const crest = new THREE.Mesh(crestGeo, goldMat);
    crest.position.set(0, 0.34, 0.175);
    crest.rotation.x = -0.22;
    crest.castShadow = true;
    root.add(crest);

    // Golden crest medallion
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.025, 24), crimsonMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, 0.38, 0.19);
    root.add(disc);
    return root;
  }

  // 10. IMPERIAL DRAGON (Императорский Дракон вокруг жемчужины)
  if (tokenId === 'token_dragon') {
    const jadeMat = new THREE.MeshPhysicalMaterial({
      color: '#059669',
      emissive: '#064E3B',
      emissiveIntensity: 0.25,
      roughness: 0.18,
      metalness: 0.28,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
    });
    const pearlMat = new THREE.MeshPhysicalMaterial({
      color: '#FEF08A',
      emissive: '#F59E0B',
      emissiveIntensity: 0.85,
      roughness: 0.12,
      metalness: 0.35,
      clearcoat: 1.0,
    });

    // Sinuous coiled helical dragon body via smooth TubeGeometry
    const spinePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const angle = t * Math.PI * 2.65;
      const rad = 0.175 - t * 0.055;
      const y = 0.13 + t * 0.44;
      spinePts.push(new THREE.Vector3(Math.cos(angle) * rad, y, Math.sin(angle) * rad));
    }
    const spineCurve = new THREE.CatmullRomCurve3(spinePts);
    const body = new THREE.Mesh(new THREE.TubeGeometry(spineCurve, 56, 0.054, 16, false), jadeMat);
    body.castShadow = true;
    root.add(body);

    // Golden dorsal ridge beads along the coil
    for (let i = 2; i <= 16; i += 2) {
      const pt = spineCurve.getPoint(i / 18);
      const ridge = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), goldMat);
      ridge.position.copy(pt).add(new THREE.Vector3(0, 0.045, 0));
      root.add(ridge);
    }

    // Sculpted dragon head at top of coil
    const headPos = spinePts[spinePts.length - 1];
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.082, 20, 16), jadeMat);
    head.scale.set(0.95, 0.82, 1.35);
    head.position.copy(headPos).add(new THREE.Vector3(0.02, 0.02, 0.04));
    root.add(head);

    // Swept golden horns
    for (const sx of [-0.045, 0.045]) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(head.position.x + sx, head.position.y + 0.04, head.position.z - 0.02),
        new THREE.Vector3(head.position.x + sx * 1.9, head.position.y + 0.11, head.position.z - 0.08),
        new THREE.Vector3(head.position.x + sx * 2.3, head.position.y + 0.16, head.position.z - 0.11),
      ]);
      const horn = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 12, 0.011, 8, false), goldMat);
      root.add(horn);
    }

    // Floating luminous golden Dragon Pearl in the center of the coils
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.072, 24, 18), pearlMat);
    pearl.position.set(0, 0.34, 0);
    root.add(pearl);
    return root;
  }

  // 11. FROST PHOENIX (Парящий Ледяной Феникс с изогнутыми многослойными крыльями)
  if (tokenId === 'token_phoenix') {
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: '#7DD3FC',
      emissive: '#0284C7',
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.32,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const auroraMat = new THREE.MeshPhysicalMaterial({
      color: '#C084FC',
      emissive: '#9333EA',
      emissiveIntensity: 0.58,
      roughness: 0.2,
      metalness: 0.48,
      clearcoat: 0.85,
    });

    // Graceful curved avian body & S-curved neck
    const birdPts = [
      new THREE.Vector2(0.0, 0.12),
      new THREE.Vector2(0.08, 0.15),
      new THREE.Vector2(0.11, 0.28),
      new THREE.Vector2(0.075, 0.41),
      new THREE.Vector2(0.048, 0.5),
      new THREE.Vector2(0.062, 0.55),
      new THREE.Vector2(0.0, 0.585),
    ];
    const birdBody = new THREE.Mesh(new THREE.LatheGeometry(birdPts, 28), iceMat);
    birdBody.castShadow = true;
    root.add(birdBody);

    // Sweeping sculpted curved feathered wings (multi-layer ExtrudeGeometry, zero boxes!)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.bezierCurveTo(0.1, 0.16, 0.24, 0.26, 0.36, 0.22);
    wingShape.bezierCurveTo(0.32, 0.12, 0.26, 0.05, 0.28, 0.02);
    wingShape.bezierCurveTo(0.19, -0.02, 0.14, -0.06, 0.06, -0.08);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 3,
      curveSegments: 20,
    });
    wingGeo.translate(0, 0, -0.009);

    for (const side of [-1, 1]) {
      const upperWing = new THREE.Mesh(wingGeo, auroraMat);
      upperWing.position.set(side * 0.04, 0.32, -0.02);
      upperWing.scale.set(side, 1, 1);
      upperWing.rotation.y = side * -0.35;
      upperWing.castShadow = true;
      root.add(upperWing);

      const innerWing = new THREE.Mesh(wingGeo, iceMat);
      innerWing.position.set(side * 0.04, 0.26, -0.05);
      innerWing.scale.set(side * 0.78, 0.78, 0.9);
      innerWing.rotation.y = side * -0.5;
      innerWing.rotation.z = side * -0.18;
      root.add(innerWing);
    }

    // Sweeping aurora tail ribbons
    for (const offset of [-0.04, 0, 0.04]) {
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(offset * 0.5, 0.22, -0.06),
        new THREE.Vector3(offset * 1.6, 0.16, -0.19),
        new THREE.Vector3(offset * 2.2, 0.28, -0.27),
      ]);
      const plume = new THREE.Mesh(
        new THREE.TubeGeometry(tailCurve, 16, 0.015, 10, false),
        offset === 0 ? iceMat : auroraMat
      );
      root.add(plume);
    }
    return root;
  }

  // 12. DEFAULT: NEON CRYSTAL (Гранёный кристалл в хромированной чаше с двойным орбитальным кольцом)
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: playerColorHex,
    emissive: playerColorHex,
    emissiveIntensity: 0.52,
    roughness: 0.08,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  // Smooth turned metallic chalice pedestal
  const cupPts = [
    new THREE.Vector2(0.0, 0.09),
    new THREE.Vector2(0.16, 0.09),
    new THREE.Vector2(0.09, 0.15),
    new THREE.Vector2(0.145, 0.21),
    new THREE.Vector2(0.12, 0.225),
    new THREE.Vector2(0.0, 0.19),
  ];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(cupPts, 32), chromeMat);
  cup.castShadow = true;
  root.add(cup);

  // Elegant cut teardrop crystal spire
  const gemPts = [
    new THREE.Vector2(0.0, 0.2),
    new THREE.Vector2(0.12, 0.3),
    new THREE.Vector2(0.155, 0.42),
    new THREE.Vector2(0.085, 0.56),
    new THREE.Vector2(0.0, 0.65),
  ];
  const mainGem = new THREE.Mesh(new THREE.LatheGeometry(gemPts, 10), crystalMat);
  mainGem.castShadow = true;
  root.add(mainGem);

  // Crossed sleek orbital rings around crystal
  const orbit1 = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.013, 12, 40), chromeMat);
  orbit1.position.y = 0.42;
  orbit1.rotation.set(0.62, 0.3, 0.45);
  root.add(orbit1);

  const orbit2 = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.011, 12, 40), crystalMat);
  orbit2.position.y = 0.42;
  orbit2.rotation.set(-0.62, -0.35, -0.45);
  root.add(orbit2);

  return root;
}

/**
 * Multi-part 3D miniature House or Hotel for owned properties.
 */
export function build3DBuilding(isHotel: boolean): THREE.Group {
  const g = new THREE.Group();
  if (isHotel) {
    const towerMat = new THREE.MeshPhysicalMaterial({
      color: '#E11D48',
      roughness: 0.28,
      metalness: 0.35,
      clearcoat: 0.6,
    });
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: '#FACC15',
      emissive: '#F59E0B',
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.88,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.24), towerMat);
    body.position.y = 0.18;
    body.castShadow = true;
    g.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.28), goldMat);
    roof.position.y = 0.38;
    g.add(roof);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 12), goldMat);
    spire.position.y = 0.48;
    g.add(spire);
    return g;
  }

  const wallMat = new THREE.MeshPhysicalMaterial({
    color: '#10B981',
    roughness: 0.42,
    metalness: 0.18,
    clearcoat: 0.4,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#A7F3D0',
    emissive: '#34D399',
    emissiveIntensity: 0.32,
    roughness: 0.28,
    metalness: 0.25,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.16), wallMat);
  body.position.y = 0.075;
  body.castShadow = true;
  g.add(body);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.12, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.21;
  g.add(roof);

  return g;
}

// ============================================================================
// PHOTO-FAITHFUL BOARD TEXTURES & 3D ENVIRONMENT BUILDERS (ALL 8 BOARDS)
// ============================================================================

function createInnerCourtTexture(
  sculpture: Board3DTheme['sculpture'],
  theme: Board3DTheme,
  accentHex: string,
  secondaryHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  if (sculpture === 'bank_dome') {
    // EMERALD CLASSIC: rich deep emerald velvet felt with ornate gold border & corner filigree
    const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.65);
    g.addColorStop(0, '#145843');
    g.addColorStop(0.55, '#0C3D2E');
    g.addColorStop(1, '#07271D');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Subtle felt weave grain
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    for (let i = 0; i < 600; i++) {
      ctx.fillRect((i * 197) % size, (i * 313) % size, 3, 2);
    }

    // Double brass border + ornamental corner medallions
    ctx.strokeStyle = '#EAB308';
    ctx.lineWidth = 8;
    ctx.strokeRect(28, 28, size - 56, size - 56);
    ctx.lineWidth = 3;
    ctx.strokeRect(46, 46, size - 92, size - 92);

    // Classic diagonal card deck zones
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.65)';
    ctx.lineWidth = 4;
    for (const [dx, dy, rot] of [
      [250, 250, -Math.PI / 4],
      [size - 250, size - 250, -Math.PI / 4],
    ]) {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(rot);
      ctx.strokeRect(-115, -72, 230, 144);
      ctx.restore();
    }
  } else if (sculpture === 'compass') {
    // IMPERIAL MARBLE: bright Carrara white veined marble + sapphire/silver geometric inlays
    const g = ctx.createRadialGradient(cx, cy, 60, cx, cy, size * 0.7);
    g.addColorStop(0, '#F8FAFC');
    g.addColorStop(0.65, '#E2E8F0');
    g.addColorStop(1, '#CBD5E1');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Realistic soft grey Carrara marble veins
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.22)';
    ctx.lineCap = 'round';
    for (let v = 0; v < 16; v++) {
      ctx.lineWidth = 2 + (v % 4) * 1.8;
      ctx.beginPath();
      let vx = (v * 83) % size;
      let vy = 0;
      ctx.moveTo(vx, vy);
      for (let s = 1; s <= 8; s++) {
        vx += Math.sin(v * 2.1 + s * 0.9) * 58;
        vy = (s / 8) * size;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }

    // Crisp silver & sapphire borders + compass rose floor engraving
    ctx.strokeStyle = '#3B82F6';
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, size - 48, size - 48);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 4;
    ctx.strokeRect(44, 44, size - 88, size - 88);

    ctx.beginPath();
    ctx.arc(cx, cy, 310, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 190, cy + Math.sin(a) * 190);
      ctx.lineTo(cx + Math.cos(a) * 355, cy + Math.sin(a) * 355);
      ctx.stroke();
    }
  } else if (sculpture === 'spire') {
    // SOLAR DESERT / GOLDEN DUBAI: warm sand dunes + turquoise oasis canals + green gardens
    const sandGrad = ctx.createRadialGradient(cx, cy, 50, cx, cy, size * 0.65);
    sandGrad.addColorStop(0, '#E8C589');
    sandGrad.addColorStop(0.55, '#CFA15E');
    sandGrad.addColorStop(1, '#9E7338');
    ctx.fillStyle = sandGrad;
    ctx.fillRect(0, 0, size, size);

    // Sculpted sand-dune wave highlights
    ctx.strokeStyle = 'rgba(255, 243, 205, 0.28)';
    ctx.lineWidth = 14;
    for (let i = 0; i < 10; i++) {
      const y = 70 + i * 95;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y - 35, size * 0.7, y + 35, size, y - 10);
      ctx.stroke();
    }

    // Turquoise oasis cross-canals & central reflecting lake
    ctx.fillStyle = '#0D9488';
    ctx.fillRect(cx - 52, 68, 104, size - 136);
    ctx.fillRect(68, cy - 52, size - 136, 104);
    ctx.beginPath();
    ctx.arc(cx, cy, 245, 0, Math.PI * 2);
    ctx.fill();

    // Brighter shimmering aqua core
    ctx.fillStyle = '#2DD4BF';
    ctx.fillRect(cx - 32, 82, 64, size - 164);
    ctx.fillRect(82, cy - 32, size - 164, 64);
    ctx.beginPath();
    ctx.arc(cx, cy, 205, 0, Math.PI * 2);
    ctx.fill();

    // Lush emerald oasis parks framing the canals
    ctx.fillStyle = '#15803D';
    for (const [px, py] of [
      [cx - 175, cy - 175],
      [cx + 175, cy - 175],
      [cx - 175, cy + 175],
      [cx + 175, cy + 175],
    ]) {
      ctx.beginPath();
      ctx.arc(px, py, 78, 0, Math.PI * 2);
      ctx.fill();
    }

    // Golden Art-Arabesque border
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 10;
    ctx.strokeRect(24, 24, size - 48, size - 48);
  } else if (sculpture === 'volcano') {
    // OBSIDIAN LAVA: dark fractured volcanic basalt + glowing orange-red magma rivers
    const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.7);
    g.addColorStop(0, '#2C0F12');
    g.addColorStop(0.5, '#190C0E');
    g.addColorStop(1, '#0D0709');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Glowing molten magma rivers radiating from the volcano
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.18;
      ctx.strokeStyle = 'rgba(234, 88, 12, 0.72)';
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 110, cy + Math.sin(a) * 110);
      ctx.lineTo(cx + Math.cos(a + 0.14) * 285, cy + Math.sin(a + 0.14) * 285);
      ctx.lineTo(cx + Math.cos(a - 0.1) * 475, cy + Math.sin(a - 0.1) * 475);
      ctx.stroke();

      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 11;
      ctx.stroke();

      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // Scorched rock fracture web
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, size - 48, size - 48);
  } else if (sculpture === 'pyramid') {
    // GOLD SYNDICATE: glossy black marble + intricate geometric Art-Deco gold sunburst & chevron filigree
    ctx.fillStyle = '#0D0B08';
    ctx.fillRect(0, 0, size, size);

    // Subtle warm charcoal marble sheen
    const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.65);
    g.addColorStop(0, '#241C0F');
    g.addColorStop(0.65, '#120E08');
    g.addColorStop(1, '#090704');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // 32 Art-Deco golden sunburst rays
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.58)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 120, cy + Math.sin(a) * 120);
      ctx.lineTo(cx + Math.cos(a) * 480, cy + Math.sin(a) * 480);
      ctx.stroke();
    }

    // Concentric Art-Deco stepped gold frames & octagonal rings
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 9;
    ctx.strokeRect(26, 26, size - 52, size - 52);
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, size - 96, size - 96);
    for (const r of [240, 340, 420]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Corner Art-Deco gold fans
    for (const [fx, fy] of [
      [48, 48],
      [size - 48, 48],
      [48, size - 48],
      [size - 48, size - 48],
    ]) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.beginPath();
      ctx.arc(fx, fy, 110, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  } else if (sculpture === 'pagoda') {
    // CYBER TOKYO: midnight indigo PCB circuit board with glowing cyan & magenta traces + nodes
    const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.68);
    g.addColorStop(0, '#220C3A');
    g.addColorStop(0.6, '#130926');
    g.addColorStop(1, '#090616');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // PCB circuit traces radiating orthogonally + 45-degree turns
    for (let i = 0; i < 24; i++) {
      const isMagenta = i % 2 === 0;
      ctx.strokeStyle = isMagenta ? 'rgba(255, 42, 133, 0.72)' : 'rgba(0, 240, 255, 0.72)';
      ctx.lineWidth = i % 3 === 0 ? 5 : 3;
      const offset = 64 + (i * 38) % (size - 128);
      ctx.beginPath();
      ctx.moveTo(32, offset);
      ctx.lineTo(offset * 0.45 + 60, offset);
      ctx.lineTo(offset * 0.45 + 120, offset + (i % 2 === 0 ? 48 : -48));
      ctx.lineTo(size - 32, offset + (i % 2 === 0 ? 48 : -48));
      ctx.stroke();

      // Glowing circuit node dot
      ctx.fillStyle = isMagenta ? '#FF2A85' : '#00F0FF';
      ctx.beginPath();
      ctx.arc(offset * 0.45 + 120, offset + (i % 2 === 0 ? 48 : -48), 7, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#FF2A85';
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, size - 48, size - 48);
    ctx.strokeStyle = '#00F0FF';
    ctx.lineWidth = 4;
    ctx.strokeRect(42, 42, size - 84, size - 84);
  } else if (sculpture === 'crystal') {
    // ARCTIC NEON: glacial fractured mirror-ice with cyan/violet aurora reflections
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#092B4A');
    g.addColorStop(0.5, '#133C6B');
    g.addColorStop(1, '#261B59');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Faceted glacier ice cracks
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.lineWidth = 3.5;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a + 0.08) * 260, cy + Math.sin(a + 0.08) * 260);
      ctx.lineTo(cx + Math.cos(a - 0.05) * 490, cy + Math.sin(a - 0.05) * 490);
      ctx.stroke();
    }
    ctx.strokeStyle = '#7DD3FC';
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, size - 48, size - 48);
  } else {
    // NEON CITY: sleek obsidian carbon-hex grid with luminous cyan tech pads
    const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.68);
    g.addColorStop(0, '#102344');
    g.addColorStop(0.65, '#0A152C');
    g.addColorStop(1, '#060C1A');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(0, 240, 255, 0.24)';
    ctx.lineWidth = 2.5;
    const step = 64;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.strokeStyle = accentHex || theme.trimHex;
    ctx.lineWidth = 7;
    ctx.strokeRect(24, 24, size - 48, size - 48);
    ctx.strokeStyle = secondaryHex || '#38BDF8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 320, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function createSlabTexture(sculpture: Board3DTheme['sculpture'], slabHex: string): THREE.CanvasTexture | null {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (sculpture === 'bank_dome' || sculpture === 'spire') {
    // Rich polished walnut / teak wood grain
    ctx.fillStyle = sculpture === 'bank_dome' ? '#3B2314' : '#4A3118';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(20, 10, 4, 0.35)' : 'rgba(130, 82, 38, 0.2)';
      ctx.lineWidth = 2 + (i % 5);
      const y = (i / 90) * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y + 6, size * 0.7, y - 6, size, y);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  if (sculpture === 'volcano') {
    // Basalt slab sides with glowing lava fissures
    ctx.fillStyle = '#150B0D';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 16; i++) {
      const x = (i / 16) * size + 16;
      ctx.strokeStyle = '#EA580C';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 18, size * 0.45);
      ctx.lineTo(x - 14, size);
      ctx.stroke();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  if (sculpture === 'compass') {
    // Carrara veined marble slab
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 44);
      ctx.bezierCurveTo(180, i * 44 + 28, 340, i * 44 - 26, size, i * 44 + 12);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  void slabHex;
  return null;
}

function addCardDeckStack(
  group: THREE.Group,
  x: number,
  z: number,
  rotY: number,
  topHex: string,
  borderHex: string,
  label: string
): void {
  const deckGroup = new THREE.Group();
  deckGroup.position.set(x, 0.145, z);
  deckGroup.rotation.y = rotY;

  const w = 1.65;
  const d = 1.1;
  const h = 0.22;

  const sideMat = new THREE.MeshStandardMaterial({
    color: '#F1F5F9',
    roughness: 0.72,
    metalness: 0.05,
  });

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 170;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = topHex;
  ctx.fillRect(0, 0, 256, 170);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 150);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 42px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 86, 210);

  const topTex = new THREE.CanvasTexture(c);
  topTex.colorSpace = THREE.SRGBColorSpace;
  const topMat = new THREE.MeshStandardMaterial({
    map: topTex,
    roughness: 0.35,
    metalness: 0.2,
  });

  const deckMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
  );
  deckMesh.position.y = h / 2;
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;
  deckGroup.add(deckMesh);

  group.add(deckGroup);
}

/**
 * Builds the complete themed 3D board slab, outer frame trim, textured inner court,
 * decorative corner accents, card decks, and iconic centerpiece sculpture matching
 * each board's Shop preview photograph.
 */
export function buildThemedBoardAssembly(
  theme: Board3DTheme,
  accentHex: string,
  secondaryHex: string,
  maxAnisotropy: number
): THREE.Group {
  const root = new THREE.Group();
  const boardSpan = TILE_PITCH * 11 + 0.64;
  const innerSpan = TILE_PITCH * 9 - 0.14;

  // 1. Main outer board slab (wood grain / Carrara marble / volcanic basalt / obsidian)
  const slabTex = createSlabTexture(theme.sculpture, theme.slabHex);
  const slabMat = new THREE.MeshPhysicalMaterial({
    color: slabTex ? '#FFFFFF' : theme.slabHex,
    ...(slabTex ? { map: slabTex } : {}),
    roughness: theme.sculpture === 'volcano' ? 0.8 : theme.sculpture === 'compass' ? 0.22 : 0.42,
    metalness: theme.sculpture === 'pyramid' || theme.sculpture === 'tower' ? 0.45 : 0.18,
    clearcoat: theme.sculpture === 'compass' || theme.sculpture === 'bank_dome' ? 0.68 : 0.25,
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(boardSpan, 0.36, boardSpan), slabMat);
  slab.position.y = -0.04;
  slab.receiveShadow = true;
  slab.castShadow = true;
  root.add(slab);

  // 2. Signature outer rim frame + crisp accent inlay rail matching each shop photo
  const halfSpan = boardSpan / 2;
  const rimThick = theme.sculpture === 'compass' ? 0.32 : 0.24;
  const rimHeight = theme.sculpture === 'compass' ? 0.42 : 0.34;
  const isWarmGoldRim =
    theme.sculpture === 'bank_dome' ||
    theme.sculpture === 'pyramid' ||
    theme.sculpture === 'spire';

  const rimMat =
    theme.sculpture === 'compass'
      ? new THREE.MeshPhysicalMaterial({
          // Glowing translucent Sapphire crystal beveled outer frame (Imperial Marble photo!)
          color: '#2563EB',
          emissive: '#1D4ED8',
          emissiveIntensity: 0.55,
          roughness: 0.1,
          metalness: 0.22,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.88,
        })
      : isWarmGoldRim
        ? new THREE.MeshPhysicalMaterial({
            color: theme.trimHex,
            emissive: '#78350F',
            emissiveIntensity: 0.16,
            roughness: 0.24,
            metalness: 0.88,
            clearcoat: 0.45,
          })
        : new THREE.MeshPhysicalMaterial({
            // Dark brushed obsidian/slate casing so glowing LED rail pops instead of washing out
            color: theme.slabHex,
            roughness: 0.34,
            metalness: 0.65,
            clearcoat: 0.45,
          });

  const rimConfigs: Array<[number, number, number, number]> = [
    [boardSpan + rimThick, rimThick, 0, -halfSpan],
    [boardSpan + rimThick, rimThick, 0, halfSpan],
    [rimThick, boardSpan + rimThick, -halfSpan, 0],
    [rimThick, boardSpan + rimThick, halfSpan, 0],
  ];
  for (const [rw, rd, rx, rz] of rimConfigs) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(rw, rimHeight, rd), rimMat);
    bar.position.set(rx, 0.04, rz);
    root.add(bar);
  }

  // Thin glowing LED / gold inlay trim rail embedded along the outer bezel top
  if (theme.sculpture !== 'compass') {
    const railMat = new THREE.MeshStandardMaterial({
      color: theme.trimHex,
      emissive: theme.trimHex,
      emissiveIntensity: isWarmGoldRim ? 0.25 : 0.72,
      roughness: 0.2,
      metalness: 0.65,
    });
    const railThick = 0.065;
    const railSpan = boardSpan + 0.04;
    const railConfigs: Array<[number, number, number, number]> = [
      [railSpan, railThick, 0, -halfSpan],
      [railSpan, railThick, 0, halfSpan],
      [railThick, railSpan, -halfSpan, 0],
      [railThick, railSpan, halfSpan, 0],
    ];
    for (const [rw, rd, rx, rz] of railConfigs) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.045, rd), railMat);
      rail.position.set(rx, 0.215, rz);
      root.add(rail);
    }
  }

  // Ornate corner accents (brass filigree caps for Emerald/Gold/Dubai, ice crystal spires for Arctic)
  const cornerCoords: Array<[number, number]> = [
    [-halfSpan, -halfSpan],
    [halfSpan, -halfSpan],
    [-halfSpan, halfSpan],
    [halfSpan, halfSpan],
  ];
  if (
    theme.sculpture === 'bank_dome' ||
    theme.sculpture === 'pyramid' ||
    theme.sculpture === 'spire'
  ) {
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: '#F5C451',
      roughness: 0.2,
      metalness: 0.92,
      clearcoat: 0.4,
    });
    for (const [cx, cz] of cornerCoords) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.38, 8), brassMat);
      cap.position.set(cx, 0.08, cz);
      root.add(cap);
    }
  } else if (theme.sculpture === 'crystal') {
    const iceCornerMat = new THREE.MeshPhysicalMaterial({
      color: '#7DD3FC',
      emissive: '#0284C7',
      emissiveIntensity: 0.65,
      roughness: 0.12,
      clearcoat: 1.0,
    });
    for (const [cx, cz] of cornerCoords) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 6), iceCornerMat);
      spire.position.set(cx, 0.48, cz);
      root.add(spire);
    }
  }

  // 3. Textured Inner Court Floor matching each shop preview photo
  const courtTex = createInnerCourtTexture(
    theme.sculpture,
    theme,
    accentHex,
    secondaryHex,
    maxAnisotropy
  );
  const innerMat = new THREE.MeshPhysicalMaterial({
    map: courtTex,
    roughness: theme.sculpture === 'compass' || theme.sculpture === 'crystal' ? 0.22 : 0.58,
    metalness: theme.sculpture === 'pyramid' || theme.sculpture === 'tower' ? 0.28 : 0.1,
    clearcoat: theme.sculpture === 'compass' || theme.sculpture === 'crystal' ? 0.7 : 0.15,
  });
  const innerCourt = new THREE.Mesh(new THREE.BoxGeometry(innerSpan, 0.06, innerSpan), innerMat);
  innerCourt.position.y = 0.12;
  innerCourt.receiveShadow = true;
  root.add(innerCourt);

  // 4. Centerpiece 3D Landmark Sculpture + Environmental Details
  const sculpture = buildBoardCenterSculpture(theme, accentHex, secondaryHex);
  root.add(sculpture);

  return root;
}

/**
 * Builds the iconic centerpiece 3D landmark & inner-court architecture for all 8 boards.
 */
export function buildBoardCenterSculpture(
  theme: Board3DTheme,
  accentHex: string,
  secondaryHex: string
): THREE.Group {
  const group = new THREE.Group();

  const plinthMat = new THREE.MeshPhysicalMaterial({
    color: theme.slabHex,
    roughness: 0.45,
    metalness: 0.38,
    clearcoat: 0.3,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.72,
    roughness: 0.22,
    metalness: 0.52,
  });
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: '#F5C451',
    emissive: '#92400E',
    emissiveIntensity: 0.2,
    roughness: 0.2,
    metalness: 0.92,
    clearcoat: 0.45,
  });
  const metalMat = new THREE.MeshPhysicalMaterial({
    color: secondaryHex,
    roughness: 0.24,
    metalness: 0.86,
    clearcoat: 0.45,
  });

  const style = theme.sculpture;

  // 1. EMERALD CLASSIC -> Classical Golden Bank Rotunda + Card Decks
  if (style === 'bank_dome') {
    const marbleMat = new THREE.MeshPhysicalMaterial({
      color: '#F1ECE1',
      roughness: 0.35,
      metalness: 0.1,
      clearcoat: 0.35,
    });

    // Square stepped stone plinth
    const base1 = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.2, 3.5), marbleMat);
    base1.position.y = 0.22;
    base1.receiveShadow = true;
    base1.castShadow = true;
    group.add(base1);

    const base2 = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.18, 2.9), goldMat);
    base2.position.y = 0.38;
    group.add(base2);

    // Rotunda core + 12 classical fluted gold columns
    const rotunda = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.16, 1.05, 32), marbleMat);
    rotunda.position.y = 0.96;
    rotunda.castShadow = true;
    group.add(rotunda);

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.088, 1.02, 14), goldMat);
      col.position.set(Math.cos(a) * 1.24, 0.96, Math.sin(a) * 1.24);
      col.castShadow = true;
      group.add(col);
    }

    // Cornice frieze ring + ribbed golden dome + lantern finial
    const cornice = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.32, 0.18, 32), goldMat);
    cornice.position.y = 1.54;
    group.add(cornice);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.18, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2),
      goldMat
    );
    dome.position.y = 1.62;
    dome.castShadow = true;
    group.add(dome);

    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.32, 16), marbleMat);
    lantern.position.y = 2.86;
    group.add(lantern);

    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.4, 16), goldMat);
    finial.position.y = 3.2;
    group.add(finial);

    // Two 3D angled card decks on the emerald court flanking the bank
    addCardDeckStack(group, -3.55, -3.4, -Math.PI / 4, '#C2410C', '#FDE047', 'ШАНС');
    addCardDeckStack(group, 3.55, 3.4, -Math.PI / 4, '#0369A1', '#7DD3FC', 'КАЗНА');
    return group;
  }

  // 2. IMPERIAL MARBLE -> Platinum Globe & 4-Point Compass Rose on Carrara Pedestal
  if (style === 'compass') {
    const carraraMat = new THREE.MeshPhysicalMaterial({
      color: '#F8FAFC',
      roughness: 0.2,
      metalness: 0.1,
      clearcoat: 0.85,
    });
    const platinumMat = new THREE.MeshPhysicalMaterial({
      color: '#E2E8F0',
      roughness: 0.14,
      metalness: 0.95,
      clearcoat: 0.65,
    });
    const sapphireMat = new THREE.MeshPhysicalMaterial({
      color: '#2563EB',
      emissive: '#3B82F6',
      emissiveIntensity: 0.65,
      roughness: 0.12,
      metalness: 0.3,
      clearcoat: 1.0,
    });

    const ped1 = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.2, 48), carraraMat);
    ped1.position.y = 0.22;
    ped1.receiveShadow = true;
    group.add(ped1);

    const sRing = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.06, 14, 56), sapphireMat);
    sRing.rotation.x = Math.PI / 2;
    sRing.position.y = 0.33;
    group.add(sRing);

    // 4 major & 4 minor compass rose blades
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const major = i % 2 === 0;
      const len = major ? 2.15 : 1.35;
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(major ? 0.28 : 0.18, len, 4),
        major ? platinumMat : sapphireMat
      );
      blade.rotation.z = -Math.PI / 2;
      blade.rotation.y = a;
      blade.position.set(Math.cos(a) * (len * 0.48), 0.42, Math.sin(a) * (len * 0.48));
      blade.castShadow = true;
      group.add(blade);
    }

    // Turned marble column supporting the sculpted platinum globe
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 0.85, 28), carraraMat);
    pillar.position.y = 0.72;
    group.add(pillar);

    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.82, 32, 24), platinumMat);
    globe.position.y = 1.85;
    globe.castShadow = true;
    group.add(globe);

    // Sculpted meridian & equator rings around the globe
    for (const [rx, ry] of [
      [0.45, 0],
      [0.45, Math.PI / 2],
      [Math.PI / 2, 0],
    ]) {
      const mRing = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.045, 12, 48), sapphireMat);
      mRing.position.y = 1.85;
      mRing.rotation.set(rx, ry, 0);
      group.add(mRing);
    }

    addCardDeckStack(group, -3.65, -3.45, -Math.PI / 4, '#1E3A8A', '#93C5FD', 'ШАНС');
    addCardDeckStack(group, 3.65, 3.45, -Math.PI / 4, '#334155', '#E2E8F0', 'КАЗНА');
    return group;
  }

  // 3. SOLAR DESERT / GOLDEN DUBAI -> Stepped Golden Burj-Khalifa Spire + Oasis Fountains & Bridges
  if (style === 'spire') {
    const aquaMat = new THREE.MeshPhysicalMaterial({
      color: '#14B8A6',
      emissive: '#0D9488',
      emissiveIntensity: 0.45,
      roughness: 0.1,
      metalness: 0.2,
      clearcoat: 1.0,
    });
    const glassGoldMat = new THREE.MeshPhysicalMaterial({
      color: '#F59E0B',
      emissive: '#B45309',
      emissiveIntensity: 0.28,
      roughness: 0.16,
      metalness: 0.88,
      clearcoat: 0.8,
    });

    // Turquoise reflecting pool rim
    const poolRim = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.1, 14, 48), goldMat);
    poolRim.rotation.x = Math.PI / 2;
    poolRim.position.y = 0.2;
    group.add(poolRim);

    const poolWater = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.08, 36), aquaMat);
    poolWater.position.y = 0.17;
    group.add(poolWater);

    // 4 Golden bridges crossing the oasis canals + 4 glowing aqua fountains
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 1.35), goldMat);
      bridge.position.set(Math.cos(a) * 3.15, 0.21, Math.sin(a) * 3.15);
      bridge.rotation.y = a;
      group.add(bridge);

      const fa = a + Math.PI / 4;
      const fBase = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.16, 18), goldMat);
      fBase.position.set(Math.cos(fa) * 3.25, 0.22, Math.sin(fa) * 3.25);
      group.add(fBase);
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.65, 16), aquaMat);
      jet.position.set(Math.cos(fa) * 3.25, 0.58, Math.sin(fa) * 3.25);
      group.add(jet);
    }

    // Iconic stepped Burj-Khalifa Y-profile golden skyscraper
    const tiers = [
      { r: 0.92, h: 0.85, y: 0.62 },
      { r: 0.72, h: 1.45, y: 0.92 },
      { r: 0.52, h: 2.15, y: 1.27 },
      { r: 0.34, h: 2.85, y: 1.62 },
      { r: 0.18, h: 3.45, y: 1.92 },
    ];
    for (let t = 0; t < tiers.length; t++) {
      const { r, h, y } = tiers[t];
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.78, r, h, 6),
        t % 2 === 0 ? glassGoldMat : goldMat
      );
      seg.position.y = y;
      seg.rotation.y = t * 0.25;
      seg.castShadow = true;
      group.add(seg);
    }
    const needle = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.1, 12), goldMat);
    needle.position.y = 4.15;
    group.add(needle);

    addCardDeckStack(group, -3.55, 3.35, Math.PI / 4, '#92400E', '#FDE047', 'ШАНС');
    addCardDeckStack(group, 3.55, -3.35, Math.PI / 4, '#0F766E', '#5EEAD4', 'КАЗНА');
    return group;
  }

  // 4. OBSIDIAN LAVA -> Ridged Volcanic Mountain + Molten Magma Crater & Lava Cascades
  if (style === 'volcano') {
    const basaltMat = new THREE.MeshStandardMaterial({
      color: '#1C1013',
      roughness: 0.88,
      metalness: 0.18,
    });
    const magmaMat = new THREE.MeshStandardMaterial({
      color: '#FB923C',
      emissive: '#EA580C',
      emissiveIntensity: 1.35,
      roughness: 0.25,
    });
    const hotCoreMat = new THREE.MeshBasicMaterial({ color: '#FEF08A' });

    // Sculpted jagged volcanic mountain built from layered basalt rock ridges
    const mainCone = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 2.35, 1.85, 14), basaltMat);
    mainCone.position.y = 1.04;
    mainCone.castShadow = true;
    group.add(mainCone);

    // Asymmetric basalt crags & ridges around the volcano base
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const cragH = 0.85 + (i % 3) * 0.35;
      const crag = new THREE.Mesh(new THREE.ConeGeometry(0.68, cragH, 6), basaltMat);
      crag.position.set(Math.cos(a) * 1.45, 0.16 + cragH * 0.44, Math.sin(a) * 1.45);
      crag.rotation.set(Math.sin(a) * 0.16, a, -Math.cos(a) * 0.16);
      crag.castShadow = true;
      group.add(crag);

      // Glowing molten lava stream cascading down every second slope
      if (i % 2 === 0) {
        const lavaCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.cos(a) * 0.65, 1.9, Math.sin(a) * 0.65),
          new THREE.Vector3(Math.cos(a + 0.1) * 1.45, 1.05, Math.sin(a + 0.1) * 1.45),
          new THREE.Vector3(Math.cos(a - 0.08) * 2.35, 0.22, Math.sin(a - 0.08) * 2.35),
        ]);
        const stream = new THREE.Mesh(new THREE.TubeGeometry(lavaCurve, 18, 0.11, 8, false), magmaMat);
        group.add(stream);
      }
    }

    // Incandescent magma crater lake & rising ember core
    const crater = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.62, 0.18, 20), magmaMat);
    crater.position.y = 1.94;
    group.add(crater);

    const hotspot = new THREE.Mesh(new THREE.SphereGeometry(0.45, 18, 12), hotCoreMat);
    hotspot.scale.set(1, 0.32, 1);
    hotspot.position.y = 2.02;
    group.add(hotspot);

    addCardDeckStack(group, -3.6, -3.4, -Math.PI / 4, '#2E1115', '#F97316', 'ШАНС');
    addCardDeckStack(group, 3.6, 3.4, -Math.PI / 4, '#2E1115', '#EF4444', 'КАЗНА');
    return group;
  }

  // 5. GOLD SYNDICATE -> 16-Point Art-Deco Sunburst Medallion & Stepped Vault Pyramid
  if (style === 'pyramid') {
    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: '#110E0A',
      roughness: 0.18,
      metalness: 0.55,
      clearcoat: 0.9,
    });

    // 16-point 3D golden sunburst rays under the pyramid
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const len = i % 2 === 0 ? 2.85 : 2.15;
      const ray = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.14), goldMat);
      ray.position.set(Math.cos(a) * (len * 0.45), 0.18, Math.sin(a) * (len * 0.45));
      ray.rotation.y = -a;
      group.add(ray);
    }

    // Stepped obsidian & gold vault pyramid
    const levels = [
      { w: 2.6, y: 0.34, h: 0.3 },
      { w: 2.05, y: 0.64, h: 0.32 },
      { w: 1.5, y: 0.96, h: 0.34 },
      { w: 0.98, y: 1.3, h: 0.34 },
    ];
    for (const lv of levels) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(lv.w, lv.h, lv.w), obsidianMat);
      block.position.y = lv.y;
      block.castShadow = true;
      group.add(block);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(lv.w + 0.08, 0.06, lv.w + 0.08), goldMat);
      trim.position.y = lv.y + lv.h / 2;
      group.add(trim);
    }

    // Glowing 24K golden apex capstone + dual orbital Art-Deco rings
    const apex = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.88, 4), goldMat);
    apex.rotation.y = Math.PI / 4;
    apex.position.y = 1.92;
    apex.castShadow = true;
    group.add(apex);

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.045, 12, 48), goldMat);
    ring1.rotation.x = Math.PI / 2;
    ring1.position.y = 0.26;
    group.add(ring1);
    return group;
  }

  // 6. CYBER TOKYO -> Multi-Tier Neon Pagoda + Tokyo Tower + Torii Gate
  if (style === 'pagoda') {
    const cyanMat = new THREE.MeshStandardMaterial({
      color: '#00F0FF',
      emissive: '#00F0FF',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const magentaMat = new THREE.MeshStandardMaterial({
      color: '#FF2A85',
      emissive: '#FF2A85',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const darkIndigoMat = new THREE.MeshPhysicalMaterial({
      color: '#170B2B',
      roughness: 0.3,
      metalness: 0.65,
      clearcoat: 0.6,
    });

    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.55, 0.18, 32), darkIndigoMat);
    plaza.position.y = 0.21;
    group.add(plaza);
    const pRing = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.05, 10, 48), cyanMat);
    pRing.rotation.x = Math.PI / 2;
    pRing.position.y = 0.3;
    group.add(pRing);

    // 4-tier Neo-Pagoda with flared neon eaves
    for (let i = 0; i < 4; i++) {
      const w = 1.45 - i * 0.26;
      const y = 0.48 + i * 0.46;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w * 0.64, 0.34, w * 0.64), darkIndigoMat);
      body.position.y = y;
      body.castShadow = true;
      group.add(body);

      const eave = new THREE.Mesh(
        new THREE.ConeGeometry(w * 0.88, 0.16, 4),
        i % 2 === 0 ? magentaMat : cyanMat
      );
      eave.rotation.y = Math.PI / 4;
      eave.position.y = y + 0.21;
      group.add(eave);
    }
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.72, 10), cyanMat);
    spire.position.y = 2.55;
    group.add(spire);

    // Miniature Neon Tokyo Tower + Torii Gate flanking the pagoda
    const tTower = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.9, 4), magentaMat);
    tTower.position.set(1.65, 1.15, -1.25);
    tTower.rotation.y = Math.PI / 4;
    group.add(tTower);

    // Iconic crimson-neon Torii gate in front
    const toriiL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.05, 10), magentaMat);
    toriiL.position.set(-0.55, 0.72, 1.72);
    group.add(toriiL);
    const toriiR = toriiL.clone();
    toriiR.position.x = 0.55;
    group.add(toriiR);
    const toriiTop = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.11, 0.14), magentaMat);
    toriiTop.position.set(0, 1.24, 1.72);
    group.add(toriiTop);
    const toriiSub = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.07, 0.1), cyanMat);
    toriiSub.position.set(0, 1.02, 1.72);
    group.add(toriiSub);
    return group;
  }

  // 7. ARCTIC NEON -> Glacial Ice Crystal Cathedral + Aurora Rings
  if (style === 'crystal') {
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: '#7DD3FC',
      emissive: '#0284C7',
      emissiveIntensity: 0.52,
      roughness: 0.08,
      metalness: 0.22,
      clearcoat: 1.0,
    });
    const auroraMat = new THREE.MeshStandardMaterial({
      color: '#C084FC',
      emissive: '#A855F7',
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.5, 0.18, 8), plinthMat);
    base.position.y = 0.21;
    group.add(base);

    const centralSpire = new THREE.Mesh(new THREE.OctahedronGeometry(0.88, 0), iceMat);
    centralSpire.scale.set(0.82, 2.25, 0.82);
    centralSpire.position.y = 1.65;
    centralSpire.castShadow = true;
    group.add(centralSpire);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const h = 1.15 + (i % 2) * 0.45;
      const shard = new THREE.Mesh(
        new THREE.ConeGeometry(0.26, h, 6),
        i % 2 === 0 ? iceMat : auroraMat
      );
      shard.position.set(Math.cos(a) * 1.18, 0.3 + h * 0.45, Math.sin(a) * 1.18);
      shard.rotation.z = -Math.cos(a) * 0.22;
      shard.rotation.x = Math.sin(a) * 0.22;
      shard.castShadow = true;
      group.add(shard);
    }

    const aura1 = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.045, 12, 48), auroraMat);
    aura1.rotation.set(Math.PI / 2 - 0.24, 0.2, 0);
    aura1.position.y = 1.35;
    group.add(aura1);

    const aura2 = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.04, 12, 48), iceMat);
    aura2.rotation.set(Math.PI / 2 + 0.18, -0.3, 0);
    aura2.position.y = 0.95;
    group.add(aura2);
    return group;
  }

  // 8. DEFAULT: NEON CITY -> Futuristic Lit Glass Skyscraper Skyline + Skybridges + Holo Core
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.58, 0.18, 36), plinthMat);
  plaza.position.y = 0.21;
  plaza.receiveShadow = true;
  group.add(plaza);

  const neonRing = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.048, 12, 48), accentMat);
  neonRing.rotation.x = Math.PI / 2;
  neonRing.position.y = 0.3;
  group.add(neonRing);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.032, 10, 40), metalMat);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.305;
  group.add(innerRing);

  // Procedural illuminated skyscraper glass facade texture
  const winCanvas = document.createElement('canvas');
  winCanvas.width = 128;
  winCanvas.height = 256;
  const wctx = winCanvas.getContext('2d')!;
  wctx.fillStyle = '#09162B';
  wctx.fillRect(0, 0, 128, 256);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 6; col++) {
      const lit = (row * 7 + col * 13) % 5 !== 0;
      if (!lit) continue;
      const warm = (row + col * 3) % 7 === 0;
      wctx.fillStyle = warm ? '#FDE047' : '#38BDF8';
      wctx.fillRect(8 + col * 19, 8 + row * 15, 12, 9);
    }
  }
  const winTex = new THREE.CanvasTexture(winCanvas);
  winTex.colorSpace = THREE.SRGBColorSpace;
  winTex.wrapS = THREE.RepeatWrapping;
  winTex.wrapT = THREE.RepeatWrapping;

  const towerGlassMat = new THREE.MeshPhysicalMaterial({
    map: winTex,
    emissive: '#0EA5E9',
    emissiveMap: winTex,
    emissiveIntensity: 0.72,
    roughness: 0.14,
    metalness: 0.72,
    clearcoat: 0.95,
  });

  // Stepped central skyscraper + spire mast
  const coreBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.35, 0.92), towerGlassMat);
  coreBase.position.y = 0.96;
  coreBase.castShadow = true;
  group.add(coreBase);

  const coreUpper = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.15, 0.66), towerGlassMat);
  coreUpper.position.y = 2.05;
  coreUpper.castShadow = true;
  group.add(coreUpper);

  for (const [bandY, bw] of [
    [0.72, 0.98],
    [1.36, 0.98],
    [2.12, 0.72],
    [2.6, 0.7],
  ]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.055, bw), accentMat);
    band.position.y = bandY;
    group.add(band);
  }

  const spireMast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.075, 0.75, 12), metalMat);
  spireMast.position.y = 2.95;
  group.add(spireMast);

  const sideOffsets: Array<[number, number, number, number]> = [
    [-0.96, 1.32, -0.46, 0.48],
    [0.98, 1.56, 0.4, 0.5],
    [-0.52, 1.02, 0.94, 0.44],
    [0.62, 1.18, -0.88, 0.44],
  ];
  for (const [sx, sh, sz, sw] of sideOffsets) {
    const sub = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sw), towerGlassMat);
    sub.position.set(sx, sh / 2 + 0.28, sz);
    sub.castShadow = true;
    group.add(sub);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.05, 0.05, sw + 0.05), accentMat);
    cap.position.set(sx, sh + 0.3, sz);
    group.add(cap);
  }

  // Twin illuminated glass skybridges connecting central tower to flanking towers
  const bridge1 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.09, 0.16), accentMat);
  bridge1.position.set(0, 1.24, 0);
  bridge1.rotation.y = 0.42;
  group.add(bridge1);

  const bridge2 = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 0.14), metalMat);
  bridge2.position.set(0, 0.92, 0);
  bridge2.rotation.y = -1.02;
  group.add(bridge2);

  const holoGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), accentMat);
  holoGem.position.y = 3.42;
  group.add(holoGem);

  return group;
}

/**
 * Draws a razor-sharp 512x512 3D tile top texture tailored to the active board style
 * (classic ivory-mint for Emerald Classic, bright Carrara marble for Imperial Marble,
 * warm golden sandstone for Solar Desert, or rich dark themes for Obsidian/Cyber/Gold/Arctic/Neon)
 * while keeping real city photography vivid and Cyrillic text super crisp.
 */
export function createOwnerCrestTexture(
  tokenId: string,
  ownerColor: string,
  ownerName: string,
  maxAnisotropy = 8
): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2 - 4;
  const r = 68;

  // Soft outer shadow disc
  const shadow = ctx.createRadialGradient(cx, cy + 6, r * 0.55, cx, cy + 6, r + 18);
  shadow.addColorStop(0, 'rgba(0,0,0,0.75)');
  shadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.arc(cx, cy + 6, r + 18, 0, Math.PI * 2);
  ctx.fill();

  // Core circular medallion
  ctx.fillStyle = '#070D1C';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Subtle player-tinted inner wash
  ctx.fillStyle = `${ownerColor}30`;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 8, 0, Math.PI * 2);
  ctx.fill();

  // Vivid player color ring
  ctx.strokeStyle = ownerColor;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
  ctx.stroke();

  // Inner crisp highlight ring
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 12, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp vector token silhouette inside the medallion
  ctx.save();
  ctx.translate(cx, cy - 4);
  ctx.strokeStyle = '#FFFFFF';
  ctx.fillStyle = ownerColor;
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (tokenId === 'token_crown') {
    ctx.beginPath();
    ctx.moveTo(-30, 18);
    ctx.lineTo(-24, -14);
    ctx.lineTo(-8, 2);
    ctx.lineTo(0, -24);
    ctx.lineTo(8, 2);
    ctx.lineTo(24, -14);
    ctx.lineTo(30, 18);
    ctx.closePath();
    ctx.fillStyle = '#FACC15';
    ctx.fill();
    ctx.stroke();
  } else if (tokenId === 'token_tophat') {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-18, -22, 36, 30);
    ctx.strokeRect(-18, -22, 36, 30);
    ctx.fillStyle = '#E11D48';
    ctx.fillRect(-18, 0, 36, 8);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-30, 8, 60, 8);
    ctx.strokeRect(-30, 8, 60, 8);
  } else if (tokenId === 'token_rocket') {
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.quadraticCurveTo(18, -8, 12, 16);
    ctx.lineTo(-12, 16);
    ctx.quadraticCurveTo(-18, -8, 0, -28);
    ctx.closePath();
    ctx.fillStyle = '#F97316';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -4, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#38BDF8';
    ctx.fill();
  } else if (tokenId === 'token_chess_knight') {
    ctx.beginPath();
    ctx.moveTo(-18, 20);
    ctx.lineTo(-14, -4);
    ctx.lineTo(-22, -10);
    ctx.lineTo(-6, -24);
    ctx.lineTo(14, -18);
    ctx.lineTo(20, 4);
    ctx.lineTo(14, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (tokenId === 'token_classic_car') {
    ctx.beginPath();
    ctx.roundRect(-26, -6, 52, 18, 6);
    ctx.fillStyle = '#FB7185';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-15, 16, 7, 0, Math.PI * 2);
    ctx.arc(15, 16, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#FACC15';
    ctx.fill();
  } else if (tokenId === 'token_yacht') {
    ctx.beginPath();
    ctx.moveTo(-26, 6);
    ctx.lineTo(26, 6);
    ctx.lineTo(16, 20);
    ctx.lineTo(-20, 20);
    ctx.closePath();
    ctx.fillStyle = '#38BDF8';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4, 4);
    ctx.lineTo(-4, -24);
    ctx.lineTo(18, 4);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  } else if (tokenId === 'token_dragon' || tokenId === 'token_phoenix' || tokenId === 'token_wolf') {
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(24, -4);
    ctx.lineTo(16, 20);
    ctx.lineTo(0, 10);
    ctx.lineTo(-16, 20);
    ctx.lineTo(-24, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Crystal / Drone / Katana signature diamond
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(22, 0);
    ctx.lineTo(0, 26);
    ctx.lineTo(-22, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Player short tag pill at bottom edge of badge
  const initial = (ownerName || 'ИГ').trim().slice(0, 2).toUpperCase();
  ctx.fillStyle = ownerColor;
  ctx.beginPath();
  ctx.roundRect(cx - 28, size - 44, 56, 30, 12);
  ctx.fill();
  ctx.strokeStyle = '#070D1C';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#050914';
  ctx.font = '900 18px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initial, cx, size - 29);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

export function createTileFaceTexture(
  tile: BoardTile,
  theme: Board3DTheme,
  ownerColor: string | null,
  houses: number,
  mortgaged: boolean,
  atlasImages: Map<string, HTMLImageElement>,
  currencySymbol: string,
  maxAnisotropy: number,
  ownerInitial?: string
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const isLightBoard =
    theme.sculpture === 'bank_dome' ||
    theme.sculpture === 'compass' ||
    theme.sculpture === 'spire';

  const cardBg =
    theme.sculpture === 'bank_dome'
      ? '#EAF5EE'
      : theme.sculpture === 'compass'
      ? '#F5F8FC'
      : theme.sculpture === 'spire'
      ? '#F4E9D2'
      : theme.tileBgHex || '#080E1E';

  const footerBg =
    theme.sculpture === 'bank_dome'
      ? '#DCEEE2'
      : theme.sculpture === 'compass'
      ? '#E9EFF7'
      : theme.sculpture === 'spire'
      ? '#E8D6B4'
      : '#070D1D';

  const nameTextColor = isLightBoard ? '#0F172A' : '#FFFFFF';
  const priceDefaultColor = isLightBoard ? '#0F766E' : '#38BDF8';
  const subTextColor = isLightBoard ? '#334155' : '#CBD5E1';

  // Card base
  ctx.fillStyle = cardBg;
  ctx.fillRect(0, 0, size, size);

  const districtHex = tile.group ? DISTRICT_COLORS[tile.group].hex : theme.trimHex;
  const hasPhoto = Boolean(tile.photo);
  const pad = 14;
  const headerH = tile.group || tile.kind === 'station' || tile.kind === 'utility' ? 52 : 0;
  const footerH = 152;

  // 1. Draw real city photograph cleanly
  if (tile.photo) {
    const img = atlasImages.get(tile.photo.atlas);
    const photoTop = headerH > 0 ? pad + headerH + 4 : pad;
    const photoH = size - photoTop - footerH - 4;
    const photoW = size - pad * 2;

    if (img && img.complete && img.naturalWidth > 0) {
      const halfW = img.naturalWidth / 2;
      const halfH = img.naturalHeight / 2;
      const cropPadX = halfW * 0.04;
      const cropPadY = halfH * 0.04;
      const sx = tile.photo.col * halfW + cropPadX;
      const sy = tile.photo.row * halfH + cropPadY;
      const sw = halfW - cropPadX * 2;
      const sh = halfH - cropPadY * 2;

      ctx.drawImage(img, sx, sy, sw, sh, pad, photoTop, photoW, photoH);

      const grad = ctx.createLinearGradient(0, photoTop + photoH * 0.72, 0, photoTop + photoH);
      grad.addColorStop(0, 'rgba(8, 14, 30, 0)');
      grad.addColorStop(1, isLightBoard ? 'rgba(15, 23, 42, 0.25)' : 'rgba(8, 14, 30, 0.45)');
      ctx.fillStyle = grad;
      ctx.fillRect(pad, photoTop, photoW, photoH);
    } else {
      const grad = ctx.createLinearGradient(0, photoTop, size, photoTop + photoH);
      grad.addColorStop(0, `${districtHex}55`);
      grad.addColorStop(1, isLightBoard ? '#CBD5E1' : '#111C36');
      ctx.fillStyle = grad;
      ctx.fillRect(pad, photoTop, photoW, photoH);
    }
  } else {
    // Rich backdrop for Corner / Chance / Treasury / Tax tiles
    const grad = ctx.createLinearGradient(0, 0, size, size - footerH);
    if (tile.kind === 'corner_go') {
      grad.addColorStop(0, isLightBoard ? '#059669' : '#065F46');
      grad.addColorStop(1, isLightBoard ? '#064E3B' : '#0B172A');
    } else if (tile.kind === 'corner_goto_jail' || tile.kind === 'tax') {
      grad.addColorStop(0, '#991B1B');
      grad.addColorStop(1, '#1F1215');
    } else if (tile.kind === 'corner_parking') {
      grad.addColorStop(0, '#B45309');
      grad.addColorStop(1, '#1C140A');
    } else if (tile.kind === 'chance') {
      grad.addColorStop(0, isLightBoard ? '#C2410C' : '#581C87');
      grad.addColorStop(1, '#181024');
    } else if (tile.kind === 'treasury') {
      grad.addColorStop(0, '#0369A1');
      grad.addColorStop(1, '#0F172A');
    } else {
      grad.addColorStop(0, '#334155');
      grad.addColorStop(1, '#0F172A');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(pad, pad, size - pad * 2, size - pad - footerH);
  }

  // 2. Top district / category bar
  if (tile.group) {
    ctx.fillStyle = districtHex;
    ctx.fillRect(pad, pad, size - pad * 2, headerH);

    if (tile.country) {
      ctx.fillStyle = '#050914';
      ctx.font = '900 28px "Space Grotesk", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tile.country.toUpperCase(), size / 2, pad + headerH / 2 + 1, size - 48);
    }
  } else if (tile.kind === 'station' || tile.kind === 'utility') {
    ctx.fillStyle = tile.kind === 'station' ? '#38BDF8' : '#FACC15';
    ctx.fillRect(pad, pad, size - pad * 2, headerH);
    ctx.fillStyle = '#050914';
    ctx.font = '900 26px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      tile.kind === 'station' ? 'ТРАНСПОРТ' : 'ИНФРАСТРУКТУРА',
      size / 2,
      pad + headerH / 2 + 1,
      size - 48
    );
  }

  // 3. Large crisp emblem for Corner / Chance / Treasury / Tax tiles
  if (!hasPhoto) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let glyph = '★';
    let glyphColor = '#38BDF8';
    if (tile.kind === 'corner_go') {
      glyph = 'GO →';
      glyphColor = '#6EE7B7';
    } else if (tile.kind === 'corner_jail') {
      glyph = 'ТЮРЬМА';
      glyphColor = '#F1F5F9';
    } else if (tile.kind === 'corner_parking') {
      glyph = 'БОНУС';
      glyphColor = '#FEF08A';
    } else if (tile.kind === 'corner_goto_jail') {
      glyph = 'АРЕСТ';
      glyphColor = '#FDA4AF';
    } else if (tile.kind === 'chance') {
      glyph = '?';
      glyphColor = '#FDE047';
    } else if (tile.kind === 'treasury') {
      glyph = '◆';
      glyphColor = '#7DD3FC';
    } else if (tile.kind === 'tax') {
      glyph = '−%';
      glyphColor = '#FDA4AF';
    }
    ctx.fillStyle = glyphColor;
    ctx.font =
      glyph.length > 3
        ? '900 84px "Space Grotesk", system-ui, sans-serif'
        : '900 164px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(glyph, size / 2, 184, size - 56);
  }

  // 4. Bottom nameplate panel
  const footerY = size - footerH;
  ctx.fillStyle = footerBg;
  ctx.fillRect(pad, footerY, size - pad * 2, footerH - pad);

  ctx.fillStyle = ownerColor || districtHex;
  ctx.fillRect(pad, footerY, size - pad * 2, 8);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const nameText = tile.shortName;
  const nameFontSize = nameText.length > 12 ? 44 : nameText.length > 9 ? 50 : 58;
  ctx.font = `900 ${nameFontSize}px "Space Grotesk", system-ui, sans-serif`;
  ctx.fillStyle = nameTextColor;
  ctx.fillText(nameText, size / 2, footerY + 56, size - 44);

  ctx.font = '800 38px "JetBrains Mono", system-ui, monospace';
  if (tile.price > 0) {
    ctx.fillStyle = ownerColor || priceDefaultColor;
    ctx.fillText(`${tile.price} ${currencySymbol}`, size / 2, footerY + 110, size - 44);
  } else if (tile.taxAmount) {
    ctx.fillStyle = isLightBoard ? '#BE123C' : '#FB7185';
    ctx.fillText(`-${tile.taxAmount} ${currencySymbol}`, size / 2, footerY + 110, size - 44);
  } else if (tile.kind === 'corner_go') {
    ctx.fillStyle = isLightBoard ? '#047857' : '#34D399';
    ctx.fillText('+ЗАРПЛАТА', size / 2, footerY + 110, size - 44);
  } else {
    ctx.fillStyle = subTextColor;
    ctx.font = '700 32px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(tile.name, size / 2, footerY + 110, size - 44);
  }

  // 5. Crisp tile frame + owner highlight border
  ctx.lineWidth = ownerColor ? 20 : 8;
  ctx.strokeStyle = ownerColor || (isLightBoard ? '#64748B88' : `${theme.trimHex}AA`);
  ctx.strokeRect(7, 7, size - 14, size - 14);

  // 5b. Owner corner stamp on tile face when owned
  if (ownerColor) {
    ctx.fillStyle = ownerColor;
    ctx.beginPath();
    ctx.arc(54, pad + headerH + 40, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#070D1C';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#050914';
    ctx.font = '900 24px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((ownerInitial || '★').slice(0, 2).toUpperCase(), 54, pad + headerH + 41);
  }

  // 6. Houses / Hotel badge if built
  if (houses > 0) {
    ctx.fillStyle = houses === 5 ? '#F43F5E' : '#10B981';
    ctx.fillRect(size - 120, pad + headerH + 14, 98, 48);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 30px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(houses === 5 ? 'H★' : `${houses}Д`, size - 71, pad + headerH + 39);
  }

  // 7. Mortgage diagonal stamp
  if (mortgaged) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 14, 30, 0.72)';
    ctx.fillRect(pad, pad + headerH, size - pad * 2, footerY - pad - headerH);
    ctx.translate(size / 2, (pad + headerH + footerY) / 2);
    ctx.rotate(-0.2);
    ctx.fillStyle = '#FB7185';
    ctx.font = '900 64px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText('ЗАЛОГ', 0, 0);
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  texture.needsUpdate = true;
  return texture;
}

export function createCenterLogoPlane(
  editionName: string,
  tagline: string,
  accentHex: string,
  currencySymbol: string,
  maxAnisotropy = 8,
  brandOverline = 'МОНОПОЛИЯ 3D',
  plaqueBg = 'rgba(15, 11, 14, 0.90)'
): THREE.Mesh {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = plaqueBg;
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(24, 24, w - 48, h - 48, 36);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accentHex;
  ctx.font = '800 38px "Manrope", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${brandOverline} · ${currencySymbol}`, w / 2, 136, w - 110);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 66px "Unbounded", system-ui, sans-serif';
  ctx.fillText(editionName.toUpperCase(), w / 2, 256, w - 110);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 34px "Manrope", system-ui, sans-serif';
  ctx.fillText(tagline, w / 2, 368, w - 110);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.65), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.165, 3.65);
  return mesh;
}
