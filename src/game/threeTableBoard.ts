import * as THREE from 'three';
import { DISTRICT_COLORS } from './catalog';
import { GAME_NAME } from './themes';
import type { BoardTile } from './types';

/**
 * «Квартал» in 3D: a real board on a table. Walnut frame, brass lines, felt cloth,
 * printed paper cells, card decks and painted wooden houses. Nothing glows here,
 * all the light comes from the lamp (see bg_walnut in threeBackgroundBuilder).
 */

const INK = '#241B12';
const PAPER = '#F3E8D0';
const BRASS = '#C79A4B';
const SERIF = '"Bitter", Georgia, serif';
const NARROW = '"PT Sans Narrow", "Arial Narrow", sans-serif';

/** Web fonts the board is printed with: load them before drawing. */
export const TABLE_FONTS = [`800 40px "Bitter"`, `700 40px "PT Sans Narrow"`];

const photos = new Map<string, THREE.Texture>();
let photosReady: Promise<void> | null = null;

/** Photos of wood and cloth. Until they arrive the board is drawn in plain colours. */
export function loadTableTextures(): Promise<void> {
  photosReady ??= Promise.all(
    ['walnut', 'felt'].map(
      (name) =>
        new Promise<void>((done) => {
          const img = new Image();
          img.onload = () => {
            const tex = new THREE.Texture(img);
            tex.colorSpace = THREE.SRGBColorSpace;
            // mirrored, so the planks have no visible seam
            tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
            photos.set(name, tex);
            done();
          };
          img.onerror = () => done();
          img.src = `/src/assets/images/kvartal_${name}.webp`;
        })
    )
  ).then(() => undefined);
  return photosReady;
}

/** A photo laid over a surface; the clones share one upload to the GPU. */
export function tablePhoto(name: 'walnut' | 'felt', repeatX: number, repeatY: number, maxAnisotropy: number): THREE.Texture | null {
  const base = photos.get(name);
  if (!base) return null;
  const tex = base.clone();
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function canvasTexture(canvas: HTMLCanvasElement, maxAnisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  return tex;
}

/** Name of the game and a thin frame, printed on the cloth. */
function clothPrint(editionName: string, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.strokeStyle = 'rgba(233, 197, 120, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(30, 30, size - 60, size - 60);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(42, 42, size - 84, size - 84);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(240, 212, 148, 0.86)';
  ctx.font = `800 142px ${SERIF}`;
  ctx.fillText(GAME_NAME, size / 2, 522);
  ctx.fillStyle = 'rgba(240, 212, 148, 0.62)';
  ctx.font = `700 34px ${SERIF}`;
  ctx.fillText(editionName, size / 2, 578);
  return canvasTexture(canvas, maxAnisotropy);
}

function cardDeck(label: string, hex: string, maxAnisotropy: number): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = 280;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 420, 280);
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 384, 244);
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 78px ${SERIF}`;
  ctx.fillText(label, 210, 146);
  // the cut edge shows the separate cards
  const edge = document.createElement('canvas');
  edge.width = 8;
  edge.height = 64;
  const ectx = edge.getContext('2d')!;
  for (let y = 0; y < 64; y++) {
    ectx.fillStyle = y % 4 === 0 ? '#C9B68F' : '#EDE1C8';
    ectx.fillRect(0, y, 8, 1);
  }
  const side = new THREE.MeshStandardMaterial({ map: canvasTexture(edge, maxAnisotropy), roughness: 0.85 });
  const top = new THREE.MeshPhysicalMaterial({
    map: canvasTexture(canvas, maxAnisotropy),
    roughness: 0.45,
    clearcoat: 0.3,
    clearcoatRoughness: 0.35,
  });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3, 0.42, 2), [side, side, top, side, side, side]);
  deck.castShadow = true;
  deck.receiveShadow = true;
  return deck;
}

/**
 * The board without its cells. `cellsSpan` is the side of the ring of cells,
 * `clothSpan` the side of the square inside it.
 */
export function buildTableBoard(cellsSpan: number, clothSpan: number, editionName: string, maxAnisotropy: number): THREE.Group {
  const root = new THREE.Group();
  const add = (mesh: THREE.Mesh, x: number, y: number, z: number, cast = false) => {
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  const rimW = 0.46;
  const outer = cellsSpan + rimW * 2;
  const wood = (repeatX: number, repeatY: number) => {
    const map = tablePhoto('walnut', repeatX, repeatY, maxAnisotropy);
    return new THREE.MeshPhysicalMaterial({
      color: map ? '#9C6B48' : '#4A2D1B',
      map,
      roughness: 0.36,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
    });
  };

  add(new THREE.Mesh(new THREE.BoxGeometry(outer - 0.1, 0.4, outer - 0.1), wood(1, 1)), 0, -0.06, 0, true);
  // four rails; the grain runs along each of them
  const rail = new THREE.BoxGeometry(rimW, 0.5, outer);
  const railShort = new THREE.BoxGeometry(rimW, 0.5, cellsSpan);
  const railMat = wood(0.05, 1);
  const half = cellsSpan / 2 + rimW / 2;
  add(new THREE.Mesh(rail, railMat), -half, 0.03, 0, true);
  add(new THREE.Mesh(rail, railMat), half, 0.03, 0, true);
  add(new THREE.Mesh(railShort, railMat), 0, 0.03, -half, true).rotation.y = Math.PI / 2;
  add(new THREE.Mesh(railShort, railMat), 0, 0.03, half, true).rotation.y = Math.PI / 2;

  const brass = new THREE.MeshStandardMaterial({ color: BRASS, metalness: 1, roughness: 0.3 });
  const line = (span: number, width: number, y: number) => {
    const long = new THREE.BoxGeometry(span + width, 0.05, width);
    for (const s of [-1, 1]) {
      add(new THREE.Mesh(long, brass), 0, y, (s * span) / 2);
      add(new THREE.Mesh(long, brass), (s * span) / 2, y, 0).rotation.y = Math.PI / 2;
    }
  };
  line(cellsSpan + 0.05, 0.07, 0.262);
  line(clothSpan - 0.05, 0.06, 0.2);

  const felt = tablePhoto('felt', 2.4, 2.4, maxAnisotropy);
  add(
    new THREE.Mesh(
      new THREE.BoxGeometry(clothSpan - 0.06, 0.05, clothSpan - 0.06),
      new THREE.MeshStandardMaterial({ color: felt ? '#FFFFFF' : '#1C4A37', map: felt, roughness: 0.96 })
    ),
    0,
    0.165,
    0
  );
  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(clothSpan - 0.1, clothSpan - 0.1),
    new THREE.MeshStandardMaterial({ map: clothPrint(editionName, maxAnisotropy), transparent: true, roughness: 0.95, depthWrite: false })
  );
  print.rotation.x = -Math.PI / 2;
  add(print, 0, 0.194, 0);

  add(cardDeck('ШАНС', '#8E2F27', maxAnisotropy), -3.55, 0.4, -3.5, true).rotation.y = 0.16;
  add(cardDeck('КАЗНА', '#27507F', maxAnisotropy), 3.55, 0.4, -3.5, true).rotation.y = -0.16;
  return root;
}

/** Icons of the cells without a street, drawn around (0, 0) in a box about 200 wide. */
function drawIcon(ctx: CanvasRenderingContext2D, tile: BoardTile): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (tile.kind) {
    case 'corner_go': {
      ctx.fillStyle = '#B8372C';
      ctx.beginPath();
      for (const [x, y] of [[-150, 0], [-60, -86], [-60, -36], [150, -36], [150, 36], [-60, 36], [-60, 86]] as const) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'corner_jail': {
      ctx.strokeStyle = '#3B2D1F';
      ctx.lineWidth = 16;
      ctx.strokeRect(-92, -92, 184, 184);
      ctx.lineWidth = 12;
      for (const x of [-46, 0, 46]) {
        ctx.beginPath();
        ctx.moveTo(x, -90);
        ctx.lineTo(x, 90);
        ctx.stroke();
      }
      break;
    }
    case 'corner_parking': {
      ctx.fillStyle = '#2F5C9E';
      ctx.beginPath();
      ctx.roundRect(-92, -92, 184, 184, 30);
      ctx.fill();
      ctx.fillStyle = PAPER;
      ctx.font = `800 160px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P', 4, 10);
      break;
    }
    case 'corner_goto_jail': {
      // a pair of handcuffs
      ctx.strokeStyle = '#3B2D1F';
      ctx.lineWidth = 20;
      for (const x of [-72, 72]) {
        ctx.beginPath();
        ctx.arc(x, 20, 52, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(-46, -30);
      ctx.quadraticCurveTo(0, -84, 46, -30);
      ctx.stroke();
      break;
    }
    case 'chance': {
      ctx.fillStyle = '#B8372C';
      ctx.font = `800 250px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 12);
      break;
    }
    case 'treasury': {
      // a chest
      ctx.fillStyle = '#2F5C9E';
      ctx.beginPath();
      ctx.roundRect(-104, -14, 208, 104, 12);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-104, -28);
      ctx.lineTo(-104, -48);
      ctx.quadraticCurveTo(-104, -96, -56, -96);
      ctx.lineTo(56, -96);
      ctx.quadraticCurveTo(104, -96, 104, -48);
      ctx.lineTo(104, -28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#E0B030';
      ctx.fillRect(-20, -40, 40, 54);
      break;
    }
    case 'tax': {
      ctx.fillStyle = '#A03122';
      ctx.font = `800 210px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('%', 0, 8);
      break;
    }
    case 'station': {
      // an airliner seen from above
      ctx.fillStyle = '#465469';
      ctx.save();
      ctx.rotate(0.62);
      ctx.beginPath();
      for (const [x, y] of [
        [0, -104], [15, -78], [17, -28], [104, 30], [104, 50], [17, 24], [13, 70], [42, 92], [42, 106],
        [0, 94], [-42, 106], [-42, 92], [-13, 70], [-17, 24], [-104, 50], [-104, 30], [-17, -28], [-15, -78],
      ] as const) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'utility': {
      ctx.fillStyle = '#C98A1B';
      ctx.beginPath();
      for (const [x, y] of [[26, -108], [-66, 16], [-8, 16], [-28, 108], [66, -18], [8, -18]] as const) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fill();
      break;
    }
    default:
      break;
  }
}

/** Splits a long name in two at a space or a dash; keeps short ones whole. */
function nameLines(name: string): string[] {
  const cut = name.search(/[\s-]/);
  if (cut > 1 && name.length > 9) return [name.slice(0, name[cut] === '-' ? cut + 1 : cut), name.slice(cut + 1)];
  return [name];
}

/** One cell, as printed on the board: colour band, name, price. */
export function createPrintedTileTexture(
  tile: BoardTile,
  ownerColor: string | null,
  mortgaged: boolean,
  currencySymbol: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, size, size);
  // paper grain; the same for the same cell, so a redraw does not flicker
  let seed = tile.id * 7919 + 17;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = `rgba(96, 64, 30, ${(rnd() * 0.06).toFixed(3)})`;
    ctx.fillRect(rnd() * size, rnd() * size, 3, 3);
  }
  if (ownerColor) {
    ctx.fillStyle = `${ownerColor}${mortgaged ? '1F' : '5C'}`;
    ctx.fillRect(0, 0, size, size);
  }

  const corner = tile.side === 'corner';
  let y = 0;
  if (tile.group) {
    ctx.fillStyle = DISTRICT_COLORS[tile.group].hex;
    ctx.fillRect(0, 0, size, 118);
    ctx.fillStyle = '#3A2A1C';
    ctx.fillRect(0, 118, size, 7);
    y = 118;
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const amount =
    tile.price > 0
      ? `${tile.price.toLocaleString('ru-RU')} ${currencySymbol}`
      : tile.taxAmount
      ? `−${tile.taxAmount.toLocaleString('ru-RU')} ${currencySymbol}`
      : '';
  const icon = !tile.group;
  if (icon) {
    ctx.save();
    ctx.translate(size / 2, amount ? 122 : corner ? 190 : 180);
    ctx.scale(amount ? 0.82 : corner ? 1.15 : 1.1, amount ? 0.82 : corner ? 1.15 : 1.1);
    drawIcon(ctx, tile);
    ctx.restore();
  }

  const lines = nameLines(tile.shortName);
  let font = lines.length > 1 ? 108 : 128;
  ctx.font = `700 ${font}px ${corner ? SERIF : NARROW}`;
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  if (widest > size - 40) font = Math.floor((font * (size - 40)) / widest);
  ctx.font = `700 ${font}px ${corner ? SERIF : NARROW}`;
  ctx.fillStyle = INK;
  const nameY = icon ? (amount ? 292 : corner ? 412 : 404) : y + (lines.length > 1 ? 72 : 118);
  lines.forEach((l, i) => ctx.fillText(l, size / 2, nameY + i * font * 0.94, size - 24));

  if (amount && !mortgaged) {
    ctx.fillStyle = tile.taxAmount ? '#A03122' : '#6B3410';
    ctx.font = `700 112px ${NARROW}`;
    ctx.fillText(amount, size / 2, 428, size - 40);
  }

  // printed outline, or the owner's frame
  ctx.strokeStyle = ownerColor ?? 'rgba(58, 42, 28, 0.85)';
  ctx.lineWidth = ownerColor ? 34 : 7;
  ctx.strokeRect(0, 0, size, size);

  if (mortgaged) {
    ctx.save();
    // stamped over the price; the name stays readable
    ctx.translate(size / 2, 420);
    ctx.rotate(-0.09);
    ctx.strokeStyle = ctx.fillStyle = '#A03122';
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 11;
    ctx.strokeRect(-170, -56, 340, 112);
    ctx.font = `700 96px ${NARROW}`;
    ctx.fillText('ЗАЛОГ', 0, 7);
    ctx.restore();
  }

  const tex = canvasTexture(canvas, maxAnisotropy);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

function paintedWood(hex: string): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.35 });
}

/** A turned block with a pitched roof; the ridge runs front to back. */
function gable(width: number, wall: number, roof: number, depth: number, material: THREE.Material): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(width / 2, wall);
  s.lineTo(0, wall + roof);
  s.lineTo(-width / 2, wall);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 });
  geo.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildWoodenHouse(hex: string): THREE.Group {
  const g = new THREE.Group();
  g.add(gable(0.2, 0.13, 0.1, 0.22, paintedWood(hex)));
  return g;
}

export function buildWoodenHotel(hex: string): THREE.Group {
  const g = new THREE.Group();
  const wood = paintedWood(hex);
  // a long low block along the street with a taller gable in the middle
  const wing = gable(0.24, 0.15, 0.09, 0.78, wood);
  wing.rotation.y = Math.PI / 2;
  g.add(wing);
  g.add(gable(0.28, 0.24, 0.11, 0.28, wood));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshStandardMaterial({ color: BRASS, metalness: 1, roughness: 0.28 }));
  ball.position.y = 0.37;
  ball.castShadow = true;
  g.add(ball);
  return g;
}

/** Painted strip on the cloth next to a bought street. */
export function ownerStrip(hex: string, length: number): THREE.Mesh {
  const strip = new THREE.Mesh(new THREE.BoxGeometry(length, 0.09, 0.16), paintedWood(hex));
  strip.castShadow = true;
  strip.receiveShadow = true;
  return strip;
}
