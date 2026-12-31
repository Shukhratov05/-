import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BOARD_TOP_Y,
  TILE_SIZE,
  build3DBuilding,
  build3DToken,
  buildThemedBoardAssembly,
  disposeObject3D,
  TILE_PITCH,
  createTileFaceTexture,
  getTileWorldCenter,
} from '../game/threeBoardBuilder';
import { loadTableTextures } from '../game/threeTableBoard';
import { apply3DBackground } from '../game/threeBackgroundBuilder';
import { DISTRICT_COLORS, getBoardTiles, getShopItemById } from '../game/catalog';
import type { Board3DTheme } from '../game/types';
import {
  build3DDie,
  getDiceStyleSpec,
  getDieQuaternionForValue,
} from '../game/threeDiceBuilder';

type SnapshotJob =
  | {
      kind: 'token';
      key: string;
      tokenId: string;
      accentHex: string;
      resolve: (url: string | null) => void;
    }
  | {
      kind: 'dice_pair';
      key: string;
      diceSkinId: string;
      resolve: (url: string | null) => void;
    }
  | {
      kind: 'scene';
      key: string;
      boardSkinId: string;
      backgroundId: string;
      resolve: (url: string | null) => void;
    }
  | {
      kind: 'dice_single';
      key: string;
      diceSkinId: string;
      value: number;
      resolve: (url: string | null) => void;
    };


const FALLBACK_BOARD_THEME: Board3DTheme = {
  slabHex: '#4A2D1B',
  innerHex: '#1C4A37',
  tileBgHex: '#F3E8D0',
  trimHex: '#C79A4B',
  sculpture: 'table',
};

/**
 * Renders a real 3D shot of a board skin on a background skin: the same
 * builders the game uses, with simple coloured tiles and a few houses.
 */
function renderBoardScene(
  renderer: THREE.WebGLRenderer,
  envTexture: THREE.Texture,
  maxAniso: number,
  boardSkinId: string,
  backgroundId: string
): string {
  const w = 360;
  const h = 220;
  renderer.setSize(w * 2, h * 2, false);
  const scene = new THREE.Scene();
  scene.environment = envTexture;
  const hemi = new THREE.HemisphereLight('#E6F0FF', '#1E293B', 0.96);
  scene.add(hemi);
  const key = new THREE.DirectionalLight('#FFF8EC', 1.5);
  key.position.set(14, 24, -9);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#60A5FA', 0.78);
  fill.position.set(-14, 14, 14);
  scene.add(fill);
  const rim = new THREE.DirectionalLight('#00F0FF', 0.78);
  rim.position.set(0, 14, -18);
  scene.add(rim);

  const tableMat = new THREE.MeshStandardMaterial({ color: '#0D1528', roughness: 0.65, metalness: 0.16 });
  const table = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 0.35, 48), tableMat);
  table.position.y = -0.44;
  scene.add(table);
  const bgGroup = new THREE.Group();
  scene.add(bgGroup);
  apply3DBackground(scene, bgGroup, tableMat, { hemi, key, rim, fill, shadowSize: 0 }, backgroundId, maxAniso, disposeObject3D,
    getShopItemById(boardSkinId)?.board3D?.sculpture === 'table');

  const item = getShopItemById(boardSkinId);
  const theme = item?.board3D ?? FALLBACK_BOARD_THEME;
  const accent = item?.accentHex ?? '#00F0FF';
  const secondary = item?.secondaryHex ?? '#FF2A85';
  const board = new THREE.Group();
  board.add(buildThemedBoardAssembly(theme, accent, secondary, maxAniso));

  const tileGeo = new THREE.BoxGeometry(TILE_SIZE, 0.16, TILE_SIZE);
  const stripeGeo = new THREE.BoxGeometry(TILE_SIZE * 0.92, 0.02, TILE_SIZE * 0.26);
  const baseMat = new THREE.MeshStandardMaterial({ color: theme.tileBgHex, roughness: 0.6, metalness: 0.2 });
  const stripeMats = new Map<string, THREE.MeshStandardMaterial>();
  const printed = theme.sculpture === 'table';
  const printedGeo = new THREE.BoxGeometry(TILE_PITCH - 0.012, 0.16, TILE_PITCH - 0.012);
  const paperEdge = new THREE.MeshStandardMaterial({ color: '#E4D3B2', roughness: 0.8 });
  for (const tile of getBoardTiles('world')) {
    const c = getTileWorldCenter(tile);
    if (printed) {
      const face = new THREE.MeshStandardMaterial({
        map: createTileFaceTexture(tile, theme, null, 0, false, new Map(), 'M', maxAniso),
        roughness: 0.62,
      });
      const cell = new THREE.Mesh(printedGeo, [paperEdge, paperEdge, face, paperEdge, paperEdge, paperEdge]);
      cell.position.set(c.x, BOARD_TOP_Y - 0.08, c.z);
      board.add(cell);
      continue;
    }
    const mesh = new THREE.Mesh(tileGeo, baseMat);
    mesh.position.set(c.x, BOARD_TOP_Y - 0.08, c.z);
    board.add(mesh);
    if (tile.group) {
      const hex = DISTRICT_COLORS[tile.group].hex;
      let m = stripeMats.get(hex);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.5 });
        stripeMats.set(hex, m);
      }
      const stripe = new THREE.Mesh(stripeGeo, m);
      const inward = TILE_SIZE * 0.33;
      const off =
        tile.side === 'bottom' ? [0, -inward] : tile.side === 'top' ? [0, inward] : tile.side === 'left' ? [inward, 0] : [-inward, 0];
      stripe.position.set(c.x + off[0], BOARD_TOP_Y + 0.01, c.z + off[1]);
      if (tile.side === 'left' || tile.side === 'right') stripe.rotation.y = Math.PI / 2;
      board.add(stripe);
      if (tile.id % 3 === 1) {
        const house = build3DBuilding(tile.id % 9 === 1, hex);
        house.position.set(c.x - off[0] * 0.2, BOARD_TOP_Y, c.z - off[1] * 0.2);
        board.add(house);
      }
    }
  }
  scene.add(board);

  const camera = new THREE.PerspectiveCamera(38, w / h, 0.5, 400);
  camera.position.set(0, 9.2, 15.2);
  camera.lookAt(0, -0.4, -1.6);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/jpeg', 0.86);

  disposeObject3D(scene);
  return url;
}

const snapshotCache = new Map<string, string>();
let pendingQueue: SnapshotJob[] = [];
let flushScheduled = false;

async function flushSnapshots() {
  // the walnut table and its board are drawn with photos: wait for them first
  if (pendingQueue.some((j) => j.kind === 'scene')) await loadTableTextures();
  flushScheduled = false;
  const batch = pendingQueue;
  pendingQueue = [];
  if (batch.length === 0) return;

  let renderer: THREE.WebGLRenderer | null = null;
  let envTarget: THREE.WebGLRenderTarget | null = null;

  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const pmrem = new THREE.PMREMGenerator(renderer);
    envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    pmrem.dispose();

    const scene = new THREE.Scene();
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.7;

    const hemi = new THREE.HemisphereLight('#FFF1DC', '#2A1A10', 0.6);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFE9CC', 1.5);
    keyLight.position.set(2.6, 4.0, 2.9);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#FFD9A6', 0.7);
    rimLight.position.set(-2.6, 2.2, -2.4);
    scene.add(rimLight);

    // Subtle reflective studio showcase disc (shown for tokens & dice pair, hidden for single HUD die)
    const stageMat = new THREE.MeshPhysicalMaterial({
      color: '#3B2416',
      roughness: 0.4,
      metalness: 0,
      clearcoat: 0.5,
    });
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.05, 36), stageMat);
    stage.position.y = -0.025;
    scene.add(stage);

    const camera = new THREE.PerspectiveCamera(32, 360 / 220, 0.1, 20);

    for (const job of batch) {
      const cached = snapshotCache.get(job.key);
      if (cached) {
        job.resolve(cached);
        continue;
      }

      if (job.kind === 'token') {
        const w = 360;
        const h = 220;
        renderer.setSize(w * 2, h * 2, false);
        stage.visible = true;
        stage.scale.set(0.92, 1, 0.92);

        const tokenGroup = build3DToken(job.tokenId, job.accentHex);
        // Three-quarter view; the knight reads best close to profile
        tokenGroup.rotation.y = job.tokenId === 'token_chess_knight' ? -0.55 : 0.45;
        scene.add(tokenGroup);

        // Frame the whole figure: fit its bounding sphere into the view
        // (the flat contact shadow is left out of the bounds, it would shrink the figure)
        const box = new THREE.Box3();
        tokenGroup.updateMatrixWorld(true);
        tokenGroup.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || !m.geometry) return;
          const mat = m.material as THREE.Material;
          if (mat && mat.transparent && !m.castShadow) return;
          // Frame the figure, not the pedestal it stands on (pedestal is below y = 0.12)
          const part = new THREE.Box3().setFromObject(m);
          if (part.max.y < 0.12) return;
          box.union(part);
        });
        const sphere = box.getBoundingSphere(new THREE.Sphere());
        camera.aspect = w / h;
        camera.fov = 30;
        const dist = (sphere.radius * 0.82) / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
        const dir = new THREE.Vector3(0.62, 0.42, 0.66).normalize();
        camera.position.copy(sphere.center).addScaledVector(dir, dist);
        camera.lookAt(sphere.center.x, sphere.center.y - sphere.radius * 0.04, sphere.center.z);
        camera.updateProjectionMatrix();

        renderer.render(scene, camera);
        const dataUrl = renderer.domElement.toDataURL('image/png');
        snapshotCache.set(job.key, dataUrl);

        scene.remove(tokenGroup);
        disposeObject3D(tokenGroup);
        job.resolve(dataUrl);
      } else if (job.kind === 'dice_pair') {
        const w = 360;
        const h = 220;
        renderer.setSize(w * 2, h * 2, false);
        camera.aspect = w / h;
        camera.fov = 30;
        camera.position.set(0.0, 1.65, 2.45);
        camera.lookAt(0, 0.32, 0);
        camera.updateProjectionMatrix();
        stage.visible = true;
        stage.scale.set(1.38, 1, 1.12);

        const pairGroup = new THREE.Group();
        const d1 = build3DDie(job.diceSkinId, 0.64, maxAniso);
        d1.position.set(-0.46, 0.34, 0.12);
        d1.quaternion.copy(getDieQuaternionForValue(6, 0.56));
        pairGroup.add(d1);

        const d2 = build3DDie(job.diceSkinId, 0.64, maxAniso);
        d2.position.set(0.46, 0.34, -0.08);
        d2.quaternion.copy(getDieQuaternionForValue(5, -0.44));
        pairGroup.add(d2);

        scene.add(pairGroup);
        renderer.render(scene, camera);
        const dataUrl = renderer.domElement.toDataURL('image/png');
        snapshotCache.set(job.key, dataUrl);

        scene.remove(pairGroup);
        job.resolve(dataUrl);
      } else if (job.kind === 'scene') {
        const dataUrl = renderBoardScene(renderer, envTarget.texture, maxAniso, job.boardSkinId, job.backgroundId);
        snapshotCache.set(job.key, dataUrl);
        job.resolve(dataUrl);
      } else {
        // dice_single: crisp isometric-top 3D die showing rolled value clearly on top + 2 beveled side faces
        const w = 148;
        const h = 148;
        renderer.setSize(w, h, false);
        camera.aspect = 1;
        camera.fov = 29;
        camera.position.set(0.76, 2.28, 1.08);
        camera.lookAt(0, 0, 0);
        camera.updateProjectionMatrix();
        stage.visible = false;

        const die = build3DDie(job.diceSkinId, 0.98, maxAniso);
        die.quaternion.copy(getDieQuaternionForValue(job.value, 0.24));
        scene.add(die);

        renderer.render(scene, camera);
        const dataUrl = renderer.domElement.toDataURL('image/png');
        snapshotCache.set(job.key, dataUrl);

        scene.remove(die);
        job.resolve(dataUrl);
      }
    }

    stage.geometry.dispose();
    stageMat.dispose();
  } catch {
    for (const job of batch) {
      job.resolve(null);
    }
  } finally {
    envTarget?.dispose();
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }
}

function enqueueSnapshot(job: SnapshotJob): Promise<string | null> {
  const cached = snapshotCache.get(job.key);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    pendingQueue.push({ ...job, resolve } as SnapshotJob);
    if (!flushScheduled) {
      flushScheduled = true;
      queueMicrotask(() => void flushSnapshots());
    }
  });
}

export const ShopToken3DPreview: React.FC<{
  tokenId: string;
  accentHex: string;
  secondaryHex: string;
  name: string;
}> = ({ tokenId, accentHex, secondaryHex, name }) => {
  const cacheKey = `token_${tokenId}_${accentHex}`;
  const [src, setSrc] = useState<string | null>(() => snapshotCache.get(cacheKey) ?? null);

  useEffect(() => {
    let active = true;
    if (snapshotCache.has(cacheKey)) {
      setSrc(snapshotCache.get(cacheKey)!);
      return;
    }
    enqueueSnapshot({
      kind: 'token',
      key: cacheKey,
      tokenId,
      accentHex,
      resolve: () => {},
    }).then((url) => {
      if (active && url) setSrc(url);
    });
    return () => {
      active = false;
    };
  }, [cacheKey, tokenId, accentHex]);

  return (
    <div
      className="w-full aspect-[36/22] rounded-xl border border-white/10 relative overflow-hidden flex items-center justify-center"
      style={{
        background: `radial-gradient(circle at 50% 42%, ${accentHex}34 0%, ${secondaryHex}1a 48%, var(--t-surface-deep) 90%)`,
      }}
    >
      {src ? (
        <img
          src={src}
          alt={`3D фигурка ${name}`}
          className="w-full h-full object-contain select-none pointer-events-none"
        />
      ) : (
        <div
          className="w-12 h-12 rounded-full border-2 animate-pulse"
          style={{ borderColor: accentHex, backgroundColor: `${accentHex}22` }}
        />
      )}
    </div>
  );
};

export const ShopScene3DPreview: React.FC<{
  boardSkinId: string;
  backgroundId: string;
  name: string;
}> = ({ boardSkinId, backgroundId, name }) => {
  const cacheKey = `scene_${boardSkinId}_${backgroundId}`;
  const [src, setSrc] = useState<string | null>(() => snapshotCache.get(cacheKey) ?? null);

  useEffect(() => {
    let active = true;
    if (snapshotCache.has(cacheKey)) {
      setSrc(snapshotCache.get(cacheKey)!);
      return;
    }
    enqueueSnapshot({ kind: 'scene', key: cacheKey, boardSkinId, backgroundId, resolve: () => {} }).then(
      (url) => {
        if (active && url) setSrc(url);
      }
    );
    return () => {
      active = false;
    };
  }, [cacheKey, boardSkinId, backgroundId]);

  return (
    <div className="w-full aspect-[36/22] rounded-xl border border-white/10 relative overflow-hidden bg-[var(--t-surface-deep)] flex items-center justify-center">
      {src ? (
        <img src={src} alt={name} className="w-full h-full object-cover select-none pointer-events-none" />
      ) : (
        <div className="w-10 h-10 rounded-lg border-2 border-white/20 animate-pulse" />
      )}
    </div>
  );
};

export const ShopDice3DPreview: React.FC<{
  diceSkinId: string;
  accentHex: string;
  secondaryHex: string;
  name: string;
}> = ({ diceSkinId, accentHex, secondaryHex, name }) => {
  const cacheKey = `dice_pair_${diceSkinId}`;
  const [src, setSrc] = useState<string | null>(() => snapshotCache.get(cacheKey) ?? null);

  useEffect(() => {
    let active = true;
    if (snapshotCache.has(cacheKey)) {
      setSrc(snapshotCache.get(cacheKey)!);
      return;
    }
    enqueueSnapshot({
      kind: 'dice_pair',
      key: cacheKey,
      diceSkinId,
      resolve: () => {},
    }).then((url) => {
      if (active && url) setSrc(url);
    });
    return () => {
      active = false;
    };
  }, [cacheKey, diceSkinId]);

  return (
    <div
      className="w-full aspect-[36/22] rounded-xl border border-white/10 relative overflow-hidden flex items-center justify-center"
      style={{
        background: `radial-gradient(circle at 50% 40%, ${accentHex}30 0%, ${secondaryHex}1c 50%, var(--t-surface-deep) 92%)`,
      }}
    >
      {src ? (
        <img
          src={src}
          alt={`3D кубики ${name}`}
          className="w-full h-full object-contain select-none pointer-events-none scale-105"
        />
      ) : (
        <div
          className="w-10 h-10 rounded-lg border-2 animate-pulse"
          style={{ borderColor: accentHex, backgroundColor: `${accentHex}20` }}
        />
      )}
    </div>
  );
};

export const Dice3DView: React.FC<{
  value: number;
  diceSkinId?: string;
  rolling?: boolean;
  size?: number;
}> = ({ value, diceSkinId = 'dice_ivory', rolling = false, size = 56 }) => {
  const safeVal = Math.max(1, Math.min(6, Math.round(value || 1)));
  const spec = getDiceStyleSpec(diceSkinId);
  const cacheKey = `dice_single_${spec.id}_${safeVal}`;
  const [src, setSrc] = useState<string | null>(() => snapshotCache.get(cacheKey) ?? null);

  useEffect(() => {
    let active = true;
    if (snapshotCache.has(cacheKey)) {
      setSrc(snapshotCache.get(cacheKey)!);
      return;
    }
    enqueueSnapshot({
      kind: 'dice_single',
      key: cacheKey,
      diceSkinId: spec.id,
      value: safeVal,
      resolve: () => {},
    }).then((url) => {
      if (active && url) setSrc(url);
    });
    return () => {
      active = false;
    };
  }, [cacheKey, spec.id, safeVal]);

  return (
    <div
      className={`inline-flex items-center justify-center rounded-xl transition-transform duration-150 select-none ${
        rolling ? 'animate-dice-tumble' : ''
      }`}
      style={{
        width: size,
        height: size,
        filter: `drop-shadow(0 4px 10px ${spec.pipGlowHex}66)`,
      }}
      aria-label={`Кубик ${safeVal}`}
    >
      {src ? (
        <img
          src={src}
          alt={`Кубик ${safeVal}`}
          width={size}
          height={size}
          className="w-full h-full object-contain pointer-events-none select-none scale-110"
        />
      ) : (
        <div
          className="w-4/5 h-4/5 rounded-lg border-2 flex items-center justify-center font-black text-sm"
          style={{
            backgroundColor: spec.baseHex,
            borderColor: spec.frameHex,
            color: spec.pipHex,
          }}
        >
          {safeVal}
        </div>
      )}
    </div>
  );
};
