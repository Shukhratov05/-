import * as THREE from 'three';
import { buildTokenFigure } from './tokenModels';
import type { BoardTile } from './types';

export const TILE_PITCH = 1.46;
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
    if (obj instanceof THREE.InstancedMesh || obj instanceof THREE.SpotLight) obj.dispose(); // instance data, shadow map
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
          (m as THREE.MeshStandardMaterial).metalnessMap,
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
