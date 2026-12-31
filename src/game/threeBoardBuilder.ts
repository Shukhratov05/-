import * as THREE from 'three';
import { buildTokenFigure } from './tokenModels';
import { buildHotel, buildHouse } from './threeFigures';
import { DISTRICT_COLORS } from './catalog';
import { buildTableBoard, buildWoodenHotel, buildWoodenHouse, createPrintedTileTexture } from './threeTableBoard';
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
 * Turned ebony stand: a broad enamel band in the player's colour set into the
 * edge, and a thin brass line round the top that lifts the figure off the wood.
 */
function addSculptedPedestal(root: THREE.Group, playerColorHex: string): void {
  const turned = (points: Array<[number, number]>, material: THREE.Material) => {
    const mesh = new THREE.Mesh(
      new THREE.LatheGeometry(
        points.map(([r, y]) => new THREE.Vector2(r, y)),
        56
      ),
      material
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  };
  turned(
    [
      [0, 0],
      [0.262, 0],
      [0.27, 0.007],
      [0.27, 0.014],
      [0.25, 0.022],
      [0.24, 0.07],
      [0.234, 0.08],
      [0.226, 0.087],
      [0.216, 0.09],
      [0, 0.09],
    ],
    new THREE.MeshPhysicalMaterial({
      color: '#22150F',
      roughness: 0.38,
      clearcoat: 0.6,
      clearcoatRoughness: 0.25,
    })
  );
  // Enamel, not light: a touch of emission only keeps the colour readable in shadow
  turned(
    [
      [0.246, 0.019],
      [0.264, 0.02],
      [0.272, 0.027],
      [0.274, 0.04],
      [0.271, 0.055],
      [0.262, 0.067],
      [0.25, 0.073],
      [0.238, 0.0735],
    ],
    new THREE.MeshPhysicalMaterial({
      color: playerColorHex,
      emissive: playerColorHex,
      emissiveIntensity: 0.14,
      roughness: 0.32,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    })
  );
  const brass = new THREE.Mesh(
    new THREE.TorusGeometry(0.2335, 0.0042, 8, 56),
    new THREE.MeshPhysicalMaterial({ color: '#E3AE4C', metalness: 0.75, roughness: 0.3 })
  );
  brass.rotation.x = Math.PI / 2;
  brass.position.y = 0.08;
  root.add(brass);
}

/**
 * Player token: contact shadow, turned pedestal with the player's colour ring,
 * and the figurine from tokenModels.
 */
export function build3DToken(tokenId: string, playerColorHex: string): THREE.Group {
  const root = new THREE.Group();
  root.add(createContactShadow(0.38));
  addSculptedPedestal(root, playerColorHex);
  root.add(buildTokenFigure(tokenId, playerColorHex));
  return root;
}

/**
 * Multi-part 3D miniature House or Hotel for owned properties.
 */
export function build3DBuilding(isHotel: boolean, ownerHex?: string, wooden = false): THREE.Group {
  if (wooden) return (isHotel ? buildWoodenHotel : buildWoodenHouse)(ownerHex ?? '#2F8F57');
  return isHotel ? buildHotel(ownerHex) : buildHouse(ownerHex);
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
  ctx.font = '800 42px "Manrope", system-ui, sans-serif';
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
  maxAnisotropy: number,
  editionName = ''
): THREE.Group {
  if (theme.sculpture === 'table') {
    return buildTableBoard(TILE_PITCH * 11, TILE_PITCH * 9, editionName, maxAnisotropy);
  }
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
  // Brushed rather than mirror metals: no blown-out highlights in the centre
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: '#E2B04B',
    emissive: '#5A3A08',
    emissiveIntensity: 0.1,
    roughness: 0.34,
    metalness: 0.9,
    clearcoat: 0.2,
    envMapIntensity: 0.65,
  });
  const metalMat = new THREE.MeshPhysicalMaterial({
    color: secondaryHex,
    roughness: 0.34,
    metalness: 0.8,
    clearcoat: 0.2,
    envMapIntensity: 0.65,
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
      color: '#CBD5E1',
      roughness: 0.3,
      metalness: 0.9,
      clearcoat: 0.25,
      envMapIntensity: 0.6,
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

    addCardDeckStack(group, -3.55, -3.4, -Math.PI / 4, '#92400E', '#FDE047', 'ШАНС');
    addCardDeckStack(group, 3.55, 3.4, -Math.PI / 4, '#0F766E', '#5EEAD4', 'КАЗНА');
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
    // Faceted obsidian pyramid with gilded edges and a glowing capstone,
    // set toward the back so the dice in front stay clear.
    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: '#0A0806',
      roughness: 0.45,
      metalness: 0.1,
      specularIntensity: 0.35,
      envMapIntensity: 0.15,
      flatShading: true,
    });
    const marbleMat = new THREE.MeshPhysicalMaterial({ color: '#15120F', roughness: 0.4, clearcoat: 0.4, envMapIntensity: 0.3 });
    const pz = -0.45;

    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const len = i % 2 === 0 ? 2.7 : 2.0;
      const ray = new THREE.Mesh(new THREE.BoxGeometry(len, 0.02, 0.045), goldMat);
      ray.position.set(Math.cos(ang) * (len * 0.5), 0.165, pz + Math.sin(ang) * (len * 0.5));
      ray.rotation.y = -ang;
      group.add(ray);
    }
    // Two-step black marble base with gold lines
    for (const [w, y] of [[2.5, 0.21], [2.15, 0.33]] as const) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, w), marbleMat);
      step.position.set(0, y, pz);
      step.receiveShadow = true;
      group.add(step);
      const rim = new THREE.LineSegments(
        new THREE.EdgesGeometry(step.geometry),
        new THREE.LineBasicMaterial({ color: '#F5C451' })
      );
      rim.position.copy(step.position);
      group.add(rim);
    }
    const pyrGeo = new THREE.ConeGeometry(1.25, 1.65, 4, 1);
    const pyr = new THREE.Mesh(pyrGeo, obsidianMat);
    pyr.rotation.y = Math.PI / 4;
    pyr.position.set(0, 0.39 + 0.825, pz);
    pyr.castShadow = true;
    group.add(pyr);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(pyrGeo),
      new THREE.LineBasicMaterial({ color: '#F5C451' })
    );
    edges.rotation.copy(pyr.rotation);
    edges.position.copy(pyr.position);
    edges.scale.setScalar(1.004);
    group.add(edges);
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.27, 0.36, 4),
      new THREE.MeshPhysicalMaterial({
        color: '#F7C948',
        emissive: '#FFB300',
        emissiveIntensity: 0.9,
        metalness: 1,
        roughness: 0.18,
      })
    );
    cap.rotation.y = Math.PI / 4;
    cap.position.set(0, 0.39 + 1.65 + 0.02, pz);
    group.add(cap);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.018, 8, 96), goldMat);
    ring1.rotation.x = Math.PI / 2;
    ring1.position.set(0, 0.17, pz);
    group.add(ring1);
    addCardDeckStack(group, -3.55, -3.4, -Math.PI / 4, '#1C1917', '#F5C451', 'ШАНС');
    addCardDeckStack(group, 3.55, 3.4, -Math.PI / 4, '#1C1917', '#FDE68A', 'КАЗНА');
    return group;
  }

  // 6. CYBER TOKYO -> a five-roof pagoda in dark lacquer with neon eaves,
  // a vermilion torii and a red-white tower, all behind the dice
  if (style === 'pagoda') {
    const glow = (hex: string, k = 1.3) =>
      new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: k, roughness: 0.3 });
    const pinkMat = glow('#FF2A85');
    const cyanMat = glow('#00F0FF', 1.1);
    const plazaMat = new THREE.MeshPhysicalMaterial({ color: '#120A22', roughness: 0.3, metalness: 0.5, clearcoat: 0.8 });
    const woodMat = new THREE.MeshPhysicalMaterial({ color: '#3A0F1A', roughness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.1 });
    const roofMat = new THREE.MeshPhysicalMaterial({ color: '#1A1F33', roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide });
    const vermilionMat = new THREE.MeshPhysicalMaterial({ color: '#C8102E', roughness: 0.3, clearcoat: 0.9 });
    const blackMat = new THREE.MeshPhysicalMaterial({ color: '#0B0B0E', roughness: 0.3, clearcoat: 0.8 });

    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.45, 0.16, 72), plazaMat);
    plaza.position.y = 0.2;
    group.add(plaza);
    const pRing = new THREE.Mesh(new THREE.TorusGeometry(2.33, 0.016, 8, 96), cyanMat);
    pRing.rotation.x = Math.PI / 2;
    pRing.position.y = 0.285;
    group.add(pRing);

    // Pagoda: lacquered floors under upturned roofs with neon eave lines
    const pz = -0.6;
    let y = 0.28;
    const stone = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 1.4), roofMat);
    stone.position.set(0, y + 0.06, pz);
    group.add(stone);
    y += 0.12;
    for (let i = 0; i < 5; i++) {
      const w = 0.98 - i * 0.125;
      const h = i === 0 ? 0.36 : 0.25;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), woodMat);
      body.position.set(0, y + h / 2, pz);
      body.castShadow = true;
      group.add(body);
      y += h;
      // roof: square lathe with an upturned eave
      const R = w * 0.95;
      const roof = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.001, 0.25),
            new THREE.Vector2(w * 0.38, 0.2),
            new THREE.Vector2(R * 0.82, 0.06),
            new THREE.Vector2(R * 1.0, 0.03),
            new THREE.Vector2(R * 1.06, 0.07),
            new THREE.Vector2(R * 0.98, 0.0),
            new THREE.Vector2(w * 0.45, -0.02),
          ],
          4
        ),
        roofMat
      );
      roof.rotation.y = Math.PI / 4;
      roof.position.set(0, y - 0.02, pz);
      roof.castShadow = true;
      group.add(roof);
      const eave = new THREE.Mesh(new THREE.TorusGeometry(R * 1.06, 0.011, 4, 4), i % 2 === 0 ? pinkMat : cyanMat);
      eave.rotation.set(Math.PI / 2, 0, Math.PI / 4);
      eave.position.set(0, y + 0.05, pz);
      group.add(eave);
      y += 0.15;
    }
    // Sorin finial: gold mast with rings
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, 0.55, 8), goldMat);
    mast.position.set(0, y + 0.27, pz);
    group.add(mast);
    for (let k = 0; k < 5; k++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06 - k * 0.006, 0.01, 6, 20), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, y + 0.1 + k * 0.07, pz);
      group.add(ring);
    }

    // Torii (back left), vermilion with a black top beam
    const torii = new THREE.Group();
    for (const sx of [-0.42, 0.42]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.95, 12), vermilionMat);
      post.position.set(sx, 0.28 + 0.475, 0);
      torii.add(post);
    }
    const nuki = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.06), vermilionMat);
    nuki.position.y = 0.28 + 0.75;
    torii.add(nuki);
    const kasagi = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.07, 0.1), blackMat);
    kasagi.position.y = 0.28 + 0.98;
    torii.add(kasagi);
    torii.position.set(-1.45, 0, -0.95);
    torii.rotation.y = 0.55;
    group.add(torii);

    // Red-white lattice tower (back right)
    let ty = 0.28;
    const seg = [0.3, 0.24, 0.18, 0.12, 0.07];
    seg.forEach((r, k) => {
      const h = 0.34;
      const part = new THREE.Mesh(
        new THREE.CylinderGeometry(seg[k + 1] ?? 0.02, r, h, 4, 1, true),
        k % 2 === 0 ? vermilionMat : new THREE.MeshPhysicalMaterial({ color: '#F2F2F2', roughness: 0.4 })
      );
      part.rotation.y = Math.PI / 4;
      part.position.set(1.45, ty + h / 2, -0.95);
      group.add(part);
      ty += h;
    });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), pinkMat);
    beacon.position.set(1.45, ty + 0.03, -0.95);
    group.add(beacon);

    // Two stone lanterns at the front corners of the plaza
    for (const sx of [-1.55, 1.55]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.28, 8), roofMat);
      post.position.set(sx, 0.42, 0.55);
      group.add(post);
      const light = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.14), glow('#FFD6A0', 1.6));
      light.position.set(sx, 0.61, 0.55);
      group.add(light);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.08, 4), roofMat);
      cap.rotation.y = Math.PI / 4;
      cap.position.set(sx, 0.7, 0.55);
      group.add(cap);
    }
    addCardDeckStack(group, -3.55, -3.4, -Math.PI / 4, '#9D174D', '#F9A8D4', 'ШАНС');
    addCardDeckStack(group, 3.55, 3.4, -Math.PI / 4, '#0E7490', '#67E8F9', 'КАЗНА');
    return group;
  }

  // 7. ARCTIC NEON -> Glacial Ice Crystal Cathedral + Aurora Rings
  if (style === 'crystal') {
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: '#7FCCF5',
      emissive: '#0B5E87',
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 0.55,
      iridescence: 0.45,
      iridescenceIOR: 1.3,
      flatShading: true,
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
    addCardDeckStack(group, -3.55, -3.4, -Math.PI / 4, '#1E3A8A', '#BAE6FD', 'ШАНС');
    addCardDeckStack(group, 3.55, 3.4, -Math.PI / 4, '#6B21A8', '#E9D5FF', 'КАЗНА');
    return group;
  }

  // 8. DEFAULT: NEON CITY -> a dark glass plaza with two clusters of slim,
  // edge-lit towers left and right and one spire in the middle. The middle
  // and the front stay open, so the dice (front) and the edition plaque
  // (behind) are not hidden.
  const plazaMat = new THREE.MeshPhysicalMaterial({
    color: '#070C18',
    roughness: 0.38,
    metalness: 0.35,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.35,
  });
  const roofMat = new THREE.MeshPhysicalMaterial({
    color: '#0B1426',
    roughness: 0.35,
    metalness: 0.7,
    envMapIntensity: 0.4,
  });
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.5, 0.16, 72), plazaMat);
  plaza.position.y = 0.2;
  plaza.receiveShadow = true;
  group.add(plaza);

  const edgeMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.35,
    roughness: 0.3,
  });
  const dimEdgeMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.37, 0.018, 8, 96), edgeMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.285;
  group.add(rim);
  const etch = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.01, 6, 96), dimEdgeMat);
  etch.rotation.x = Math.PI / 2;
  etch.position.y = 0.282;
  group.add(etch);

  // Faint window grid: lit glass, not a wall of bright squares
  const winCanvas = document.createElement('canvas');
  winCanvas.width = 64;
  winCanvas.height = 256;
  const wctx = winCanvas.getContext('2d')!;
  wctx.fillStyle = '#05080F';
  wctx.fillRect(0, 0, 64, 256);
  for (let row = 0; row < 32; row++) {
    for (let col = 0; col < 4; col++) {
      const r = (row * 37 + col * 11) % 9;
      if (r > 3) continue;
      wctx.fillStyle = r === 0 ? '#FCD34D' : '#7DD3FC';
      wctx.globalAlpha = r === 0 ? 0.8 : 0.45;
      wctx.fillRect(6 + col * 14, 4 + row * 8, 9, 3);
    }
  }
  wctx.globalAlpha = 1;
  const winTex = new THREE.CanvasTexture(winCanvas);
  winTex.colorSpace = THREE.SRGBColorSpace;
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#14233B',
    map: winTex,
    emissive: '#FFFFFF',
    emissiveMap: winTex,
    emissiveIntensity: 0.55,
    roughness: 0.08,
    metalness: 0.8,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    envMapIntensity: 0.6,
  });

  const baseY = 0.28;
  const addTower = (x: number, z: number, w: number, h: number, d = w) => {
    // sides: lit glass; top and bottom: dark roof
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [glassMat, glassMat, roofMat, roofMat, glassMat, glassMat]);
    body.position.set(x, baseY + h / 2, z);
    body.castShadow = true;
    group.add(body);
    // light strips up the four corners
    const strip = new THREE.BoxGeometry(0.016, h, 0.016);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const e = new THREE.Mesh(strip, dimEdgeMat);
      e.position.set(x + (sx * w) / 2, baseY + h / 2, z + (sz * d) / 2);
      group.add(e);
    }
    // a set-back crown with a lit edge
    const crownH = Math.min(0.22, h * 0.12);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, crownH, d * 0.72), roofMat);
    crown.position.set(x, baseY + h + crownH / 2, z);
    group.add(crown);
    const roofLine = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.018, d * 0.74), edgeMat);
    roofLine.position.set(x, baseY + h + crownH, z);
    group.add(roofLine);
    return baseY + h + crownH;
  };

  // Left and right clusters, taller toward the back
  const cluster: Array<[number, number, number, number]> = [
    [-1.55, -0.9, 0.36, 1.55],
    [-1.0, -1.35, 0.3, 1.2],
    [-1.75, -0.15, 0.3, 0.85],
    [-1.15, -0.45, 0.26, 0.62],
    [-0.62, -1.55, 0.24, 0.8],
  ];
  for (const [x, z, w, h] of cluster) {
    addTower(x, z, w, h);
    addTower(-x * 0.98, z + 0.05, w * 0.94, h * 1.08);
  }

  // Central spire: slim tower, tapered needle, a beacon and a hovering halo
  const spireTop = addTower(0, -0.55, 0.3, 1.75);
  const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.13, 0.75, 4), glassMat);
  needle.rotation.y = Math.PI / 4;
  needle.position.set(0, spireTop + 0.375, -0.55);
  group.add(needle);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.45, 6), metalMat);
  mast.position.set(0, spireTop + 0.95, -0.55);
  group.add(mast);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 16, 12),
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: accentHex, emissiveIntensity: 2.2 })
  );
  beacon.position.set(0, spireTop + 1.2, -0.55);
  group.add(beacon);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.008, 6, 64), edgeMat);
  halo.rotation.set(Math.PI / 2 - 0.25, 0, 0.15);
  halo.position.set(0, spireTop + 0.2, -0.55);
  group.add(halo);

  addCardDeckStack(group, -3.55, -3.4, -Math.PI / 4, '#9D174D', '#F9A8D4', 'ШАНС');
  addCardDeckStack(group, 3.55, 3.4, -Math.PI / 4, '#0E7490', '#67E8F9', 'КАЗНА');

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
  ctx.font = '800 18px "Manrope", system-ui, sans-serif';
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
  maxAnisotropy: number
): THREE.CanvasTexture {
  if (theme.sculpture === 'table') {
    return createPrintedTileTexture(tile, ownerColor, mortgaged, currencySymbol, maxAnisotropy);
  }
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
  // A wide colour band: the group reads from across the board
  const headerH = tile.group || tile.kind === 'station' || tile.kind === 'utility' ? 92 : 0;
  // a tall nameplate: name and price must read from the overview camera on a phone
  const footerH = 224;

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
      ctx.font = '800 38px "Manrope", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tile.country.toUpperCase(), size / 2, pad + headerH / 2 + 2, size - 48);
    }
  } else if (tile.kind === 'station' || tile.kind === 'utility') {
    // airports in silver, so they never look like the light-blue colour group
    ctx.fillStyle = tile.kind === 'station' ? '#E2E8F0' : '#FDE68A';
    ctx.fillRect(pad, pad, size - pad * 2, headerH);
    ctx.fillStyle = '#050914';
    ctx.font = '800 34px "Manrope", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      tile.kind === 'station' ? '✈ АЭРОПОРТ' : '⚡ ЭНЕРГИЯ',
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
        ? '800 84px "Manrope", system-ui, sans-serif'
        : '800 164px "Manrope", system-ui, sans-serif';
    ctx.fillText(glyph, size / 2, 184, size - 56);
  }

  // 4. Bottom nameplate panel
  const footerY = size - footerH;
  ctx.fillStyle = footerBg;
  ctx.fillRect(pad, footerY, size - pad * 2, footerH - pad);
  // Owned: the nameplate takes the owner's colour, readable from the overview camera
  if (ownerColor && /^#[0-9a-f]{6}$/i.test(ownerColor)) {
    ctx.fillStyle = `${ownerColor}${mortgaged ? '22' : '4D'}`;
    ctx.fillRect(pad, footerY, size - pad * 2, footerH - pad);
  }

  ctx.fillStyle = ownerColor || districtHex;
  ctx.fillRect(pad, footerY, size - pad * 2, 8);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const nameText = tile.shortName;
  const nameFontSize = nameText.length > 12 ? 62 : nameText.length > 9 ? 72 : 84;
  ctx.font = `800 ${nameFontSize}px "Manrope", system-ui, sans-serif`;
  ctx.fillStyle = nameTextColor;
  ctx.fillText(nameText, size / 2, footerY + 70, size - 30);

  ctx.font = '800 60px "JetBrains Mono", system-ui, monospace';
  if (tile.price > 0) {
    ctx.fillStyle = ownerColor || priceDefaultColor;
    ctx.fillText(`${tile.price} ${currencySymbol}`, size / 2, footerY + 160, size - 36);
  } else if (tile.taxAmount) {
    ctx.fillStyle = isLightBoard ? '#BE123C' : '#FB7185';
    ctx.fillText(`-${tile.taxAmount} ${currencySymbol}`, size / 2, footerY + 160, size - 36);
  } else if (tile.kind === 'corner_go') {
    ctx.fillStyle = isLightBoard ? '#047857' : '#34D399';
    ctx.fillText('+ЗАРПЛАТА', size / 2, footerY + 160, size - 36);
  } else {
    ctx.fillStyle = subTextColor;
    ctx.font = '700 32px "Manrope", system-ui, sans-serif';
    ctx.fillText(tile.name, size / 2, footerY + 160, size - 36);
  }

  // 5. Crisp tile frame + owner highlight border
  ctx.lineWidth = ownerColor ? 20 : 8;
  ctx.strokeStyle = ownerColor || (isLightBoard ? '#64748B88' : `${theme.trimHex}AA`);
  ctx.strokeRect(7, 7, size - 14, size - 14);

  // 6. Houses / Hotel badge if built
  if (houses > 0) {
    ctx.fillStyle = houses === 5 ? '#F43F5E' : '#10B981';
    // a large badge: the number of houses reads from the overview camera
    ctx.fillRect(size - 190, pad + headerH + 12, 168, 84);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 58px "Manrope", system-ui, sans-serif';
    ctx.fillText(houses === 5 ? 'ОТЕЛЬ' : `${houses} ДОМ`, size - 106, pad + headerH + 56, 160);
  }

  // 7. Mortgage diagonal stamp
  if (mortgaged) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 14, 30, 0.72)';
    ctx.fillRect(pad, pad + headerH, size - pad * 2, footerY - pad - headerH);
    ctx.translate(size / 2, (pad + headerH + footerY) / 2);
    ctx.rotate(-0.2);
    ctx.fillStyle = '#FB7185';
    ctx.font = '800 64px "Manrope", system-ui, sans-serif';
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
  brandOverline = '',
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
