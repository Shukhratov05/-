import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { build3DToken, disposeObject3D } from '../game/threeBoardBuilder';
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
      kind: 'dice_single';
      key: string;
      diceSkinId: string;
      value: number;
      resolve: (url: string | null) => void;
    };

const snapshotCache = new Map<string, string>();
let pendingQueue: SnapshotJob[] = [];
let flushScheduled = false;

function flushSnapshots() {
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
    renderer.toneMappingExposure = 0.84;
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
      queueMicrotask(() => flushSnapshots());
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
