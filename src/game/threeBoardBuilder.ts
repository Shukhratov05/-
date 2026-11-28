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
 * Shared contact shadow disc under every 3D token so tokens read as grounded on the tabletop.
 */
function createContactShadow(radius = 0.34): THREE.Mesh {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  return mesh;
}

/**
 * Builds a composite 4–12 part 3D token grounded at y = 0 with material roughness contrast
 * and a luminous player-colored base ring.
 */
export function build3DToken(tokenId: string, playerColorHex: string): THREE.Group {
  const root = new THREE.Group();
  root.add(createContactShadow(0.36));

  const playerColor = new THREE.Color(playerColorHex);

  // Base pedestal shared across tokens (matte obsidian + glowing player ring)
  const baseMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.65,
    metalness: 0.2,
  });
  const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.07, 20), baseMat);
  baseDisc.position.y = 0.035;
  baseDisc.castShadow = true;
  baseDisc.receiveShadow = true;
  root.add(baseDisc);

  const ringMat = new THREE.MeshStandardMaterial({
    color: playerColor,
    emissive: playerColor,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.4,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.025, 10, 24), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.045;
  root.add(ring);

  if (tokenId === 'token_classic_car') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#F43F5E',
      roughness: 0.2,
      metalness: 0.78,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      roughness: 0.14,
      metalness: 0.92,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#0284C7',
      emissiveIntensity: 0.35,
      roughness: 0.12,
      metalness: 0.3,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: '#0F172A',
      roughness: 0.85,
      metalness: 0.05,
    });
    const lightMat = new THREE.MeshStandardMaterial({
      color: '#FEF08A',
      emissive: '#FACC15',
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.56), bodyMat);
    chassis.position.set(0, 0.18, 0);
    chassis.castShadow = true;
    root.add(chassis);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.24), bodyMat);
    hood.position.set(0, 0.24, 0.14);
    root.add(hood);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.22), glassMat);
    cabin.position.set(0, 0.29, -0.05);
    root.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.19), chromeMat);
    roof.position.set(0, 0.37, -0.05);
    root.add(roof);

    const wheelCoords: Array<[number, number]> = [
      [-0.17, 0.16],
      [0.17, 0.16],
      [-0.17, -0.16],
      [0.17, -0.16],
    ];
    for (const [wx, wz] of wheelCoords) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 14), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wx, 0.13, wz);
      root.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.068, 10), chromeMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wx, 0.13, wz);
      root.add(hub);
    }

    const hlLeft = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), lightMat);
    hlLeft.position.set(-0.1, 0.19, 0.285);
    root.add(hlLeft);
    const hlRight = hlLeft.clone();
    hlRight.position.x = 0.1;
    root.add(hlRight);
    return root;
  }

  if (tokenId === 'token_crown') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      emissive: '#B45309',
      emissiveIntensity: 0.25,
      roughness: 0.2,
      metalness: 0.88,
    });
    const velvetMat = new THREE.MeshStandardMaterial({
      color: '#881337',
      roughness: 0.82,
      metalness: 0.05,
    });
    const gemMat = new THREE.MeshStandardMaterial({
      color: '#00F0FF',
      emissive: '#00F0FF',
      emissiveIntensity: 0.9,
      roughness: 0.12,
      metalness: 0.2,
    });

    const cushion = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), velvetMat);
    cushion.scale.set(1, 0.72, 1);
    cushion.position.y = 0.24;
    root.add(cushion);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.18, 16), goldMat);
    band.position.y = 0.17;
    band.castShadow = true;
    root.add(band);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 5), goldMat);
      spire.position.set(Math.cos(a) * 0.18, 0.34, Math.sin(a) * 0.18);
      spire.castShadow = true;
      root.add(spire);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), i % 2 === 0 ? gemMat : goldMat);
      orb.position.set(Math.cos(a) * 0.18, 0.45, Math.sin(a) * 0.18);
      root.add(orb);
    }

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), gemMat);
    finial.position.y = 0.44;
    root.add(finial);
    return root;
  }

  if (tokenId === 'token_wolf') {
    const armorMat = new THREE.MeshStandardMaterial({
      color: '#3B0764',
      roughness: 0.48,
      metalness: 0.55,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#FF2A85',
      emissive: '#FF2A85',
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.3,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#CBD5E1',
      roughness: 0.22,
      metalness: 0.85,
    });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.28, 7), armorMat);
    torso.position.y = 0.21;
    torso.castShadow = true;
    root.add(torso);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 8, 16), chromeMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.34;
    root.add(collar);

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), armorMat);
    head.position.set(0, 0.44, 0.02);
    head.castShadow = true;
    root.add(head);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 5), armorMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.41, 0.16);
    root.add(snout);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.045, 0.08), accentMat);
    visor.position.set(0, 0.46, 0.12);
    root.add(visor);

    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.17, 4), accentMat);
    earL.position.set(-0.09, 0.58, -0.02);
    earL.rotation.z = 0.18;
    root.add(earL);

    const earR = earL.clone();
    earR.position.x = 0.09;
    earR.rotation.z = -0.18;
    root.add(earR);
    return root;
  }

  if (tokenId === 'token_drone') {
    const hullMat = new THREE.MeshStandardMaterial({
      color: '#1E293B',
      roughness: 0.45,
      metalness: 0.65,
    });
    const neonMat = new THREE.MeshStandardMaterial({
      color: '#A3E635',
      emissive: '#84CC16',
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.3,
    });

    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.07, 0.22, 10), hullMat);
    pylon.position.y = 0.18;
    root.add(pylon);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 1), hullMat);
    core.scale.set(1.2, 0.68, 1.2);
    core.position.y = 0.36;
    core.castShadow = true;
    root.add(core);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), neonMat);
    eye.position.set(0, 0.36, 0.13);
    root.add(eye);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.22), hullMat);
      arm.position.set(Math.cos(a) * 0.16, 0.38, Math.sin(a) * 0.16);
      arm.rotation.y = -a + Math.PI / 2;
      root.add(arm);

      const rotor = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.016, 8, 16), neonMat);
      rotor.rotation.x = Math.PI / 2;
      rotor.position.set(Math.cos(a) * 0.24, 0.41, Math.sin(a) * 0.24);
      root.add(rotor);
    }
    return root;
  }

  if (tokenId === 'token_phoenix') {
    const iceMat = new THREE.MeshStandardMaterial({
      color: '#7DD3FC',
      emissive: '#0284C7',
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.4,
    });
    const violetMat = new THREE.MeshStandardMaterial({
      color: '#C084FC',
      emissive: '#9333EA',
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.5,
    });

    const body = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.44, 6), iceMat);
    body.position.y = 0.29;
    body.castShadow = true;
    root.add(body);

    const wingGeo = new THREE.BoxGeometry(0.32, 0.18, 0.04);
    const wingL = new THREE.Mesh(wingGeo, violetMat);
    wingL.position.set(-0.2, 0.34, -0.02);
    wingL.rotation.z = 0.42;
    wingL.rotation.y = 0.25;
    wingL.castShadow = true;
    root.add(wingL);

    const wingR = wingL.clone();
    wingR.position.x = 0.2;
    wingR.rotation.z = -0.42;
    wingR.rotation.y = -0.25;
    root.add(wingR);

    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), iceMat);
    crest.position.y = 0.54;
    root.add(crest);
    return root;
  }

  // Default: token_crystal (sculpted neon energy crystal with floating shard ring)
  const crystalMat = new THREE.MeshStandardMaterial({
    color: playerColorHex,
    emissive: playerColorHex,
    emissiveIntensity: 0.55,
    roughness: 0.16,
    metalness: 0.35,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: '#CBD5E1',
    roughness: 0.28,
    metalness: 0.85,
  });

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.12, 8), collarMat);
  pillar.position.y = 0.13;
  root.add(pillar);

  const mainGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), crystalMat);
  mainGem.scale.set(0.85, 1.45, 0.85);
  mainGem.position.y = 0.42;
  mainGem.castShadow = true;
  root.add(mainGem);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 4), crystalMat);
    shard.position.set(Math.cos(a) * 0.16, 0.24, Math.sin(a) * 0.16);
    shard.rotation.z = -Math.cos(a) * 0.32;
    shard.rotation.x = Math.sin(a) * 0.32;
    root.add(shard);
  }

  return root;
}

/**
 * Multi-part 3D miniature House or Hotel for owned properties.
 */
export function build3DBuilding(isHotel: boolean): THREE.Group {
  const g = new THREE.Group();
  if (isHotel) {
    const towerMat = new THREE.MeshStandardMaterial({
      color: '#F43F5E',
      roughness: 0.35,
      metalness: 0.45,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      emissive: '#F59E0B',
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.85,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.24), towerMat);
    body.position.y = 0.18;
    body.castShadow = true;
    g.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.28), goldMat);
    roof.position.y = 0.38;
    g.add(roof);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 4), goldMat);
    spire.position.y = 0.48;
    g.add(spire);
    return g;
  }

  const wallMat = new THREE.MeshStandardMaterial({
    color: '#10B981',
    roughness: 0.55,
    metalness: 0.2,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#A7F3D0',
    emissive: '#34D399',
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.3,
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

/**
 * Builds the iconic centerpiece 3D sculpture in the middle of the board for each of the 8 board skins.
 */
export function buildBoardCenterSculpture(
  theme: Board3DTheme,
  accentHex: string,
  secondaryHex: string
): THREE.Group {
  const group = new THREE.Group();

  const plinthMat = new THREE.MeshStandardMaterial({
    color: theme.slabHex,
    roughness: 0.55,
    metalness: 0.35,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.72,
    roughness: 0.22,
    metalness: 0.5,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: secondaryHex,
    roughness: 0.28,
    metalness: 0.82,
  });

  // Circular center plaza pedestal
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.35, 0.14, 32), plinthMat);
  plaza.position.y = 0.07;
  plaza.receiveShadow = true;
  group.add(plaza);

  const neonRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.045, 10, 48), accentMat);
  neonRing.rotation.x = Math.PI / 2;
  neonRing.position.y = 0.14;
  group.add(neonRing);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.03, 8, 36), metalMat);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.15;
  group.add(innerRing);

  const style = theme.sculpture;

  if (style === 'pagoda') {
    for (let i = 0; i < 3; i++) {
      const w = 1.25 - i * 0.28;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, 0.38, w * 0.65), plinthMat);
      tier.position.y = 0.34 + i * 0.44;
      tier.castShadow = true;
      group.add(tier);

      const eave = new THREE.Mesh(new THREE.ConeGeometry(w * 0.82, 0.16, 4), accentMat);
      eave.rotation.y = Math.PI / 4;
      eave.position.y = 0.55 + i * 0.44;
      group.add(eave);
    }
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.55, 8), metalMat);
    needle.position.y = 1.9;
    group.add(needle);
    return group;
  }

  if (style === 'pyramid') {
    const pyr = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.65, 4), plinthMat);
    pyr.rotation.y = Math.PI / 4;
    pyr.position.y = 0.95;
    pyr.castShadow = true;
    group.add(pyr);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.55, 4), accentMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 1.65;
    group.add(cap);

    const orbit = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.035, 8, 32), accentMat);
    orbit.rotation.x = Math.PI / 2.4;
    orbit.position.y = 0.95;
    group.add(orbit);
    return group;
  }

  if (style === 'crystal') {
    const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), accentMat);
    main.scale.set(0.85, 1.8, 0.85);
    main.position.y = 1.15;
    main.castShadow = true;
    group.add(main);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85, 5), metalMat);
      shard.position.set(Math.cos(a) * 0.9, 0.52, Math.sin(a) * 0.9);
      shard.rotation.z = -Math.cos(a) * 0.32;
      shard.rotation.x = Math.sin(a) * 0.32;
      group.add(shard);
    }
    return group;
  }

  if (style === 'bank_dome') {
    const rotunda = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.12, 0.72, 24), plinthMat);
    rotunda.position.y = 0.5;
    rotunda.castShadow = true;
    group.add(rotunda);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      metalMat
    );
    dome.position.y = 0.86;
    group.add(dome);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.7, 10), accentMat);
      col.position.set(Math.cos(a) * 1.15, 0.5, Math.sin(a) * 1.15);
      group.add(col);
    }

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), accentMat);
    finial.position.y = 1.92;
    group.add(finial);
    return group;
  }

  if (style === 'compass') {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.45, 4), i % 2 === 0 ? accentMat : metalMat);
      blade.rotation.z = -Math.PI / 2;
      blade.rotation.y = a;
      blade.position.set(Math.cos(a) * 0.75, 0.28, Math.sin(a) * 0.75);
      group.add(blade);
    }
    const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58, 1), accentMat);
    globe.position.y = 1.05;
    globe.castShadow = true;
    group.add(globe);

    const meridian = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.04, 10, 32), metalMat);
    meridian.position.y = 1.05;
    meridian.rotation.x = 0.55;
    group.add(meridian);
    return group;
  }

  if (style === 'spire') {
    const heights = [0.65, 1.05, 1.45, 1.95];
    heights.forEach((h, i) => {
      const r = 0.78 - i * 0.16;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, h, 6), i % 2 === 0 ? plinthMat : metalMat);
      seg.position.y = h / 2 + 0.14;
      seg.castShadow = true;
      group.add(seg);
    });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.85, 6), accentMat);
    tip.position.y = 2.38;
    group.add(tip);
    return group;
  }

  if (style === 'volcano') {
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.45, 1.15, 12), plinthMat);
    cone.position.y = 0.68;
    cone.castShadow = true;
    group.add(cone);

    const magma = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 12), accentMat);
    magma.scale.set(1, 0.45, 1);
    magma.position.y = 1.22;
    group.add(magma);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.04, 8, 28), accentMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 1.45;
    group.add(halo);
    return group;
  }

  // Default: 'tower' (Neon Metropolis holographic skyline spire)
  const towerGlassMat = new THREE.MeshStandardMaterial({
    color: '#1E3A5F',
    emissive: '#0284C7',
    emissiveIntensity: 0.32,
    roughness: 0.22,
    metalness: 0.72,
  });
  const coreTower = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.65, 0.68), towerGlassMat);
  coreTower.position.y = 0.96;
  coreTower.castShadow = true;
  group.add(coreTower);

  // Glowing horizontal architectural crown bands on central tower
  for (const bandY of [0.68, 1.18, 1.62]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.73, 0.055, 0.73), accentMat);
    band.position.y = bandY;
    group.add(band);
  }

  const sideOffsets: Array<[number, number, number]> = [
    [-0.64, 0.72, -0.35],
    [0.64, 0.92, 0.3],
    [-0.36, 0.58, 0.64],
    [0.44, 0.66, -0.6],
  ];
  for (const [sx, sh, sz] of sideOffsets) {
    const sub = new THREE.Mesh(new THREE.BoxGeometry(0.38, sh, 0.38), towerGlassMat);
    sub.position.set(sx, sh / 2 + 0.14, sz);
    sub.castShadow = true;
    group.add(sub);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.04, 0.41), accentMat);
    cap.position.set(sx, sh + 0.15, sz);
    group.add(cap);
  }

  const holoGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), accentMat);
  holoGem.position.y = 2.18;
  group.add(holoGem);

  return group;
}

/**
 * Draws a razor-sharp 512x512 3D tile top texture with vivid city photograph,
 * clear district header, bold high-contrast Russian city name, and price tag.
 */
export function createTileFaceTexture(
  tile: BoardTile,
  theme: Board3DTheme,
  ownerColor: string | null,
  houses: number,
  mortgaged: boolean,
  atlasImages: Map<string, HTMLImageElement>,
  currencySymbol: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Crisp dark card base
  ctx.fillStyle = '#080E1E';
  ctx.fillRect(0, 0, size, size);

  const districtHex = tile.group ? DISTRICT_COLORS[tile.group].hex : theme.trimHex;
  const hasPhoto = Boolean(tile.photo);
  const pad = 14;
  const headerH = tile.group || tile.kind === 'station' || tile.kind === 'utility' ? 52 : 0;
  const footerH = 152;

  // 1. Draw real city photograph cleanly without muddy darkening overlay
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

      // Very light bottom edge blend only (keeps city photo vivid and recognizable)
      const grad = ctx.createLinearGradient(0, photoTop + photoH * 0.72, 0, photoTop + photoH);
      grad.addColorStop(0, 'rgba(8, 14, 30, 0)');
      grad.addColorStop(1, 'rgba(8, 14, 30, 0.45)');
      ctx.fillStyle = grad;
      ctx.fillRect(pad, photoTop, photoW, photoH);
    } else {
      const grad = ctx.createLinearGradient(0, photoTop, size, photoTop + photoH);
      grad.addColorStop(0, `${districtHex}55`);
      grad.addColorStop(1, '#111C36');
      ctx.fillStyle = grad;
      ctx.fillRect(pad, photoTop, photoW, photoH);
    }
  } else {
    // Clean rich backdrop for Corner / Chance / Treasury / Tax tiles
    const grad = ctx.createLinearGradient(0, 0, size, size - footerH);
    if (tile.kind === 'corner_go') {
      grad.addColorStop(0, '#065F46');
      grad.addColorStop(1, '#0B172A');
    } else if (tile.kind === 'corner_goto_jail' || tile.kind === 'tax') {
      grad.addColorStop(0, '#7F1D1D');
      grad.addColorStop(1, '#111827');
    } else if (tile.kind === 'corner_parking') {
      grad.addColorStop(0, '#78350F');
      grad.addColorStop(1, '#111827');
    } else if (tile.kind === 'chance') {
      grad.addColorStop(0, '#581C87');
      grad.addColorStop(1, '#111827');
    } else if (tile.kind === 'treasury') {
      grad.addColorStop(0, '#075985');
      grad.addColorStop(1, '#0F172A');
    } else {
      grad.addColorStop(0, '#1E293B');
      grad.addColorStop(1, '#0F172A');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(pad, pad, size - pad * 2, size - pad - footerH);
  }

  // 2. Top district / category bar (bold & high-contrast)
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
      glyphColor = '#34D399';
    } else if (tile.kind === 'corner_jail') {
      glyph = 'ТЮРЬМА';
      glyphColor = '#E2E8F0';
    } else if (tile.kind === 'corner_parking') {
      glyph = 'БОНУС';
      glyphColor = '#FDE047';
    } else if (tile.kind === 'corner_goto_jail') {
      glyph = 'АРЕСТ';
      glyphColor = '#FDA4AF';
    } else if (tile.kind === 'chance') {
      glyph = '?';
      glyphColor = '#F472B6';
    } else if (tile.kind === 'treasury') {
      glyph = '◆';
      glyphColor = '#38BDF8';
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

  // 4. Bottom nameplate panel (solid deep navy for maximum Cyrillic readability)
  const footerY = size - footerH;
  ctx.fillStyle = '#070D1D';
  ctx.fillRect(pad, footerY, size - pad * 2, footerH - pad);

  // Crisp divider line above nameplate
  ctx.fillStyle = ownerColor || districtHex;
  ctx.fillRect(pad, footerY, size - pad * 2, 6);

  // Full City Name (large, crisp white, auto-fit via maxWidth — no ugly truncation)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const nameText = tile.shortName;
  const nameFontSize = nameText.length > 12 ? 44 : nameText.length > 9 ? 50 : 58;
  ctx.font = `900 ${nameFontSize}px "Space Grotesk", system-ui, sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(nameText, size / 2, footerY + 56, size - 44);

  // Price / Tax / Subtitle (large high-contrast mono)
  ctx.font = '800 38px "JetBrains Mono", system-ui, monospace';
  if (tile.price > 0) {
    ctx.fillStyle = ownerColor || '#38BDF8';
    ctx.fillText(`${tile.price} ${currencySymbol}`, size / 2, footerY + 110, size - 44);
  } else if (tile.taxAmount) {
    ctx.fillStyle = '#FB7185';
    ctx.fillText(`-${tile.taxAmount} ${currencySymbol}`, size / 2, footerY + 110, size - 44);
  } else if (tile.kind === 'corner_go') {
    ctx.fillStyle = '#34D399';
    ctx.fillText('+ЗАРПЛАТА', size / 2, footerY + 110, size - 44);
  } else {
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '700 32px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(tile.name, size / 2, footerY + 110, size - 44);
  }

  // 5. Crisp tile frame + owner highlight border
  ctx.lineWidth = ownerColor ? 18 : 8;
  ctx.strokeStyle = ownerColor || `${theme.trimHex}AA`;
  ctx.strokeRect(7, 7, size - 14, size - 14);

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
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 3.0), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.165, 3.55);
  return mesh;
}
