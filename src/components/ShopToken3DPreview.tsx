import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { build3DToken, disposeObject3D } from '../game/threeBoardBuilder';
interface SnapshotJob {
  key: string;
  tokenId: string;
  accentHex: string;
  resolve: (url: string | null) => void;
}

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

    // the figure stands on a low dark disc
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

      const w = 360;
      const h = 220;
      renderer.setSize(w * 2, h * 2, false);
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
