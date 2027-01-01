import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BoardSkin, CornerShape, FrameShape } from './boardSkins';
import { SERIF } from './printedTile';
import { canvasTexture, tablePhoto } from './tablePhotos';
import { GAME_NAME } from './themes';

/**
 * A board in 3D, built from its skin: frame, inlaid lines, the middle with the name of
 * the game, two card decks, and the houses. The middle stays flat, so nothing hides the cells.
 */

/** Width of the frame round the cells. */
const RIM = 0.46;

/** Cross-sections of the frame: distance from the cells, height. */
const PROFILES: Record<FrameShape, Array<[number, number]>> = {
  round: [[0, 0.1], [0, 0.25], [0.03, 0.28], [0.4, 0.28], [0.44, 0.262], [RIM, 0.22], [RIM, -0.24]],
  moulding: [[0, 0.1], [0, 0.27], [0.03, 0.3], [0.17, 0.3], [0.2, 0.275], [0.23, 0.25], [0.31, 0.25], [0.35, 0.235], [0.37, 0.19], [0.42, 0.17], [RIM, 0.13], [RIM, -0.24]],
  steps: [[0, 0.1], [0, 0.35], [0.012, 0.362], [0.13, 0.362], [0.142, 0.35], [0.142, 0.27], [0.28, 0.27], [0.292, 0.258], [0.292, 0.17], [0.448, 0.17], [RIM, 0.158], [RIM, -0.24]],
  slim: [[0, 0.1], [0, 0.262], [0.01, 0.272], [0.38, 0.272], [0.42, 0.25], [RIM, 0.19], [RIM, -0.24]],
  chamfer: [[0, 0.1], [0, 0.26], [0.05, 0.31], [0.24, 0.31], [RIM, 0.12], [RIM, -0.24]],
};

/** A square frame with mitred corners, one mesh: the profile runs round a square of the given half side. */
function squareFrame(half: number, profile: Array<[number, number]>): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const out = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let side = 0; side < 4; side++) {
    const turn = (side * Math.PI) / 2;
    const at = (d: number, y: number, end: number) =>
      out.set(end * (half + d), y, half + d).applyAxisAngle(up, turn).toArray();
    let v = 0;
    for (let i = 1; i < profile.length; i++) {
      const [d0, y0] = profile[i - 1];
      const [d1, y1] = profile[i];
      const v1 = v + Math.hypot(d1 - d0, y1 - y0);
      const quad = [[d0, y0, -1, v], [d1, y1, -1, v1], [d1, y1, 1, v1], [d0, y0, -1, v], [d1, y1, 1, v1], [d0, y0, 1, v]];
      for (const [d, y, end, w] of quad) {
        pos.push(...at(d, y, end));
        // world units along the rail; each side starts at another place of the picture
        uv.push(end * (half + d) + side * 3.7, w + side * 0.9);
      }
      v = v1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

function framePhoto(skin: BoardSkin, maxAnisotropy: number): THREE.Texture | null {
  const { photo } = skin.frame;
  if (!photo) return null;
  const map = tablePhoto(photo.file, 1 / photo.span, 1 / photo.span, maxAnisotropy);
  if (map && photo.turned) map.rotation = Math.PI / 2;
  return map;
}

function frameMaterial(skin: BoardSkin, maxAnisotropy: number): THREE.MeshPhysicalMaterial {
  const { frame } = skin;
  const map = framePhoto(skin, maxAnisotropy);
  return new THREE.MeshPhysicalMaterial({
    color: map ? frame.tint ?? '#FFFFFF' : frame.hex,
    map,
    roughness: frame.roughness,
    metalness: frame.metalness ?? 0,
    clearcoat: frame.clearcoat ?? 0,
    clearcoatRoughness: 0.2,
  });
}

/** What stands on a corner of the frame; its foot is at y = 0. */
function cornerGeometry(shape: CornerShape): THREE.BufferGeometry {
  const box = (w: number, h: number, y: number) => new THREE.BoxGeometry(w, h, w).translate(0, y + h / 2, 0);
  const plain = (...parts: THREE.BufferGeometry[]) => {
    const flat = parts.map((p) => (p.index ? p.toNonIndexed() : p));
    const merged = mergeGeometries(flat)!;
    for (const p of [...parts, ...flat]) p.dispose();
    return merged;
  };
  switch (shape) {
    case 'dome':
      return plain(box(0.38, 0.05, 0), new THREE.SphereGeometry(0.15, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.05, 0));
    case 'gem':
      return new THREE.SphereGeometry(0.17, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1);
    case 'star':
      return plain(box(0.3, 0.07, 0), box(0.3, 0.07, 0).rotateY(Math.PI / 4));
    case 'steps':
      return plain(box(0.5, 0.06, 0), box(0.36, 0.07, 0.06), box(0.2, 0.08, 0.13));
    case 'shards':
      return plain(
        ...([[0, 0, 0.13, 0.42, 0.06], [0.14, 0.05, 0.085, 0.24, -0.32], [-0.1, 0.1, 0.08, 0.28, 0.3], [-0.03, -0.13, 0.07, 0.2, 0.1]] as const).map(
          ([x, z, r, h, lean]) => new THREE.ConeGeometry(r, h, 5).translate(0, h / 2, 0).rotateZ(lean).translate(x, -0.02, z)
        )
      );
    case 'puck':
      return new THREE.CylinderGeometry(0.075, 0.075, 0.03, 20);
  }
}

/** Height of the frame's top where its corner piece stands. */
const CORNER_Y: Record<FrameShape, number> = { round: 0.28, moulding: 0.25, steps: 0.17, slim: 0.272, chamfer: 0.2 };

/** Name of the game and the edition; on the house board also a thin frame round the cloth. */
function centrePrint(skin: BoardSkin, editionName: string, span: number, maxAnisotropy: number): THREE.Mesh {
  const { print } = skin;
  const w = 1024;
  const h = print.framed ? 1024 : 232;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  if (print.framed) {
    ctx.strokeStyle = 'rgba(233, 197, 120, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(30, 30, w - 60, h - 60);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(42, 42, w - 84, h - 84);
  }
  const base = print.framed ? 522 : 148;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const line = (text: string, y: number, size: number, hex: string, alpha: number) => {
    ctx.font = print.font === 'sans' ? `800 ${Math.round(size * 0.78)}px "Unbounded", sans-serif` : `800 ${size}px ${SERIF}`;
    if (print.shade) {
      // an edge of the ground's tone: the name stays readable over veins and bands
      ctx.globalAlpha = 0.75;
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * 0.1;
      ctx.strokeStyle = print.shade;
      ctx.strokeText(text, w / 2, y + 1);
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = hex;
    ctx.fillText(text, w / 2, y);
  };
  line(GAME_NAME, base, 142, print.hex, print.framed ? 0.86 : 1);
  line(editionName, base + 56, 36, print.sub, print.framed ? 0.66 : 1);
  const map = canvasTexture(canvas, maxAnisotropy);
  const glow = skin.centre.glow ?? 0;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(span, (span * h) / w),
    new THREE.MeshStandardMaterial({
      map,
      transparent: true,
      roughness: 0.95,
      depthWrite: false,
      ...(glow ? { emissive: '#FFFFFF', emissiveMap: map, emissiveIntensity: glow } : {}),
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

function cardDeck(label: string, hex: string, ink: string, maxAnisotropy: number): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = 280;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 420, 280);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 384, 244);
  ctx.fillStyle = ink;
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
    // matt card: a gloss would bleach the red to pink under the lamp
    roughness: 0.8,
    specularIntensity: 0.35,
  });
  const deck = new THREE.Mesh(boxWithTop(3, 0.42, 2), [side, top]);
  deck.castShadow = true;
  deck.receiveShadow = true;
  return deck;
}

/** A box drawn in two calls instead of six: its sides (material 0) and its top (1). */
function boxWithTop(w: number, h: number, d: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const index = Array.from(geo.index!.array);
  const face = (i: number) => index.slice(i * 6, i * 6 + 6);
  geo.setIndex([...face(0), ...face(1), ...face(4), ...face(5), ...face(2)]);
  geo.clearGroups();
  geo.addGroup(0, 24, 0);
  geo.addGroup(24, 6, 1);
  return geo;
}

/**
 * The board without its cells. `cellsSpan` is the side of the ring of cells,
 * `clothSpan` the side of the square inside it.
 */
export function buildTableBoard(
  skin: BoardSkin,
  cellsSpan: number,
  clothSpan: number,
  editionName: string,
  maxAnisotropy: number
): THREE.Group {
  const root = new THREE.Group();
  const add = <T extends THREE.Mesh>(mesh: T, x: number, y: number, z: number, cast = false): T => {
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  const half = cellsSpan / 2;

  // the body under the cells is hidden; only its shadow and the frame are seen
  add(new THREE.Mesh(new THREE.BoxGeometry(cellsSpan, 0.34, cellsSpan), new THREE.MeshStandardMaterial({ color: skin.cell.edge, roughness: 0.9 })), 0, -0.09, 0, true);
  add(new THREE.Mesh(squareFrame(half + 0.005, PROFILES[skin.frame.shape]), frameMaterial(skin, maxAnisotropy)), 0, 0, 0, true);

  const inlay = new THREE.MeshStandardMaterial({
    color: skin.line.hex,
    metalness: skin.line.metalness,
    roughness: 0.3,
    ...(skin.line.glow ? { emissive: skin.line.hex, emissiveIntensity: skin.line.glow } : {}),
  });
  const line = (span: number, width: number, top: number) =>
    add(new THREE.Mesh(squareFrame(span / 2 - width / 2, [[0, top - 0.06], [0, top], [width, top], [width, top - 0.06]]), inlay), 0, 0, 0);
  const slim = skin.frame.shape === 'slim';
  // on a slim metal frame the line is set into the middle of the rail, as a strip of light
  line(cellsSpan + (slim ? RIM : 0.05), slim ? 0.045 : 0.07, slim ? 0.279 : 0.287);
  line(clothSpan - 0.05, 0.06, 0.225);

  if (skin.corner) {
    const { shape, hex, metalness, roughness, glow } = skin.corner;
    const pieces = add(
      new THREE.InstancedMesh(
        cornerGeometry(shape),
        new THREE.MeshPhysicalMaterial({
          color: hex,
          metalness,
          roughness,
          clearcoat: metalness > 0.5 ? 0 : 1,
          flatShading: shape === 'shards',
          ...(glow ? { emissive: hex, emissiveIntensity: glow } : {}),
        }),
        4
      ),
      0,
      CORNER_Y[skin.frame.shape],
      0,
      true
    );
    const place = new THREE.Object3D();
    for (let i = 0; i < 4; i++) {
      place.position.set((i % 2 ? 1 : -1) * (half + RIM / 2), 0, (i < 2 ? -1 : 1) * (half + RIM / 2));
      place.rotation.y = shape === 'shards' ? i * 1.7 : 0;
      place.scale.setScalar(shape === 'shards' ? 1.7 : 1.2);
      place.updateMatrix();
      pieces.setMatrixAt(i, place.matrix);
    }
  }

  const { centre } = skin;
  const repeat = centre.repeat ?? 1;
  const photo = tablePhoto(centre.photo, repeat, repeat, maxAnisotropy);
  const maps = photo && centre.maps ? tablePhoto(centre.maps, 1, 1, maxAnisotropy, 'data') : null;
  const middle = new THREE.Mesh(
    new THREE.PlaneGeometry(clothSpan - 0.06, clothSpan - 0.06),
    new THREE.MeshPhysicalMaterial({
      color: photo ? '#FFFFFF' : centre.hex,
      map: photo,
      roughness: centre.roughness,
      roughnessMap: maps,
      metalness: maps ? 1 : 0,
      metalnessMap: maps,
      bumpMap: centre.relief ? maps : null,
      bumpScale: centre.relief ?? 1,
      clearcoat: centre.clearcoat ?? 0,
      // satin, not a mirror: the lamp must not burn a spot over the name
      clearcoatRoughness: 0.42,
      ...(centre.glow && photo ? { emissive: '#FFFFFF', emissiveMap: photo, emissiveIntensity: centre.glow } : {}),
    })
  );
  middle.rotation.x = -Math.PI / 2;
  add(middle, 0, 0.19, 0);
  add(centrePrint(skin, editionName, clothSpan - 0.1, maxAnisotropy), 0, 0.196, 0);

  const { chance, treasury, ink } = skin.decks;
  add(cardDeck('ШАНС', chance, ink, maxAnisotropy), -3.55, 0.4, -3.5, true).rotation.y = 0.16;
  add(cardDeck('КАЗНА', treasury, ink, maxAnisotropy), 3.55, 0.4, -3.5, true).rotation.y = -0.16;
  return root;
}

/** Sides and top of a cell; every cell of a board shares them, only the printed face differs. */
export function cellParts(skin: BoardSkin, pitch: number): { geometry: THREE.BufferGeometry; side: THREE.Material; face: (map: THREE.Texture, lit?: boolean) => THREE.Material } {
  return {
    geometry: boxWithTop(pitch - 0.012, 0.16, pitch - 0.012),
    side: new THREE.MeshStandardMaterial({ color: skin.cell.edge, roughness: 0.7 }),
    face: (map, lit = false) =>
      new THREE.MeshStandardMaterial({
        map,
        emissive: '#FFFFFF',
        emissiveMap: map,
        emissiveIntensity: lit ? Math.max(0.5, skin.cell.glow) : skin.cell.glow,
        roughness: 0.62,
        envMapIntensity: 0.04,
      }),
  };
}

function painted(hex: string, finish: BoardSkin['houses']): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color: hex, ...finish, clearcoatRoughness: 0.3 });
}

/** A turned block with a pitched roof; the ridge runs front to back. */
function gable(width: number, wall: number, roof: number, depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(width / 2, wall);
  s.lineTo(0, wall + roof);
  s.lineTo(-width / 2, wall);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 });
  geo.clearGroups();
  return geo.translate(0, 0, -depth / 2);
}

/** A house or a hotel in the owner's colour, in the finish of the board. */
export function buildHouse(hotel: boolean, hex: string, skin: BoardSkin): THREE.Group {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  const wood = painted(hex, skin.houses);
  if (!hotel) {
    add(gable(0.2, 0.13, 0.1, 0.22), wood);
    return g;
  }
  // a long low block along the street with a taller gable in the middle
  const parts = [gable(0.24, 0.15, 0.09, 0.78).rotateY(Math.PI / 2), gable(0.28, 0.24, 0.11, 0.28)];
  add(mergeGeometries(parts)!, wood);
  for (const p of parts) p.dispose();
  add(new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshStandardMaterial({ color: '#C79A4B', metalness: 1, roughness: 0.28 })).position.y = 0.37;
  return g;
}

/** Painted strip on the cloth next to a bought street. */
export function ownerStrip(hex: string, length: number, skin: BoardSkin): THREE.Mesh {
  const strip = new THREE.Mesh(new THREE.BoxGeometry(length, 0.09, 0.16), painted(hex, skin.houses));
  strip.castShadow = true;
  strip.receiveShadow = true;
  return strip;
}
