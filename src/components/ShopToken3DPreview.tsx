import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { build3DToken } from '../game/threeBoardBuilder';
import { TokenSprite } from './IconsAndSprites';

const snapshotCache = new Map<string, string>();
let pendingQueue: Array<{
  key: string;
  tokenId: string;
  accentHex: string;
  resolve: (url: string | null) => void;
}> = [];
let flushScheduled = false;

function flushSnapshots() {
  flushScheduled = false;
  const batch = pendingQueue;
  pendingQueue = [];
  if (batch.length === 0) return;

  let renderer: THREE.WebGLRenderer | null = null;
  let envTarget: THREE.WebGLRenderTarget | null = null;

  try {
    const width = 360;
    const height = 220;
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const pmrem = new THREE.PMREMGenerator(renderer);
    envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    pmrem.dispose();

    const scene = new THREE.Scene();
    scene.environment = envTarget.texture;

    const hemi = new THREE.HemisphereLight('#E0F2FE', '#1E293B', 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.65);
    keyLight.position.set(2.4, 3.6, 2.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38BDF8', 0.9);
    rimLight.position.set(-2.5, 2.0, -2.2);
    scene.add(rimLight);

    // Subtle dark reflective studio showcase disc under the figurine
    const stageMat = new THREE.MeshStandardMaterial({
      color: '#0D1528',
      roughness: 0.55,
      metalness: 0.35,
    });
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.05, 32), stageMat);
    stage.position.y = -0.025;
    scene.add(stage);

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 20);
    camera.position.set(0.82, 0.68, 1.06);
    camera.lookAt(0, 0.27, 0);

    for (const job of batch) {
      const cached = snapshotCache.get(job.key);
      if (cached) {
        job.resolve(cached);
        continue;
      }

      const tokenGroup = build3DToken(job.tokenId, job.accentHex);
      tokenGroup.rotation.y = 0.42;
      scene.add(tokenGroup);

      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/png');
      snapshotCache.set(job.key, dataUrl);

      scene.remove(tokenGroup);
      tokenGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && 'map' in m && m.map) (m.map as THREE.Texture).dispose();
            m?.dispose();
          }
        }
      });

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

function requestToken3DSnapshot(tokenId: string, accentHex: string): Promise<string | null> {
  const key = `${tokenId}_${accentHex}`;
  const cached = snapshotCache.get(key);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    pendingQueue.push({ key, tokenId, accentHex, resolve });
    if (!flushScheduled) {
      flushScheduled = true;
      queueMicrotask(flushSnapshots);
    }
  });
}

export const ShopToken3DPreview: React.FC<{
  tokenId: string;
  accentHex: string;
  secondaryHex: string;
  name: string;
}> = ({ tokenId, accentHex, secondaryHex, name }) => {
  const cacheKey = `${tokenId}_${accentHex}`;
  const [src, setSrc] = useState<string | null>(() => snapshotCache.get(cacheKey) ?? null);

  useEffect(() => {
    let active = true;
    if (snapshotCache.has(cacheKey)) {
      setSrc(snapshotCache.get(cacheKey)!);
      return;
    }
    requestToken3DSnapshot(tokenId, accentHex).then((url) => {
      if (active && url) setSrc(url);
    });
    return () => {
      active = false;
    };
  }, [cacheKey, tokenId, accentHex]);

  return (
    <div
      className="w-full h-28 rounded-xl border border-slate-800 relative overflow-hidden flex items-center justify-center"
      style={{
        background: `radial-gradient(circle at 50% 42%, ${accentHex}30 0%, ${secondaryHex}18 45%, #070C18 88%)`,
      }}
    >
      {src ? (
        <img
          src={src}
          alt={`3D фигурка ${name}`}
          className="w-full h-full object-contain select-none pointer-events-none"
        />
      ) : (
        <TokenSprite tokenId={tokenId} color={accentHex} size={60} />
      )}
      <span className="absolute bottom-1.5 right-2 text-[10px] font-bold text-cyan-200 bg-black/65 border border-white/10 px-1.5 py-0.5 rounded">
        3D Фигурка
      </span>
    </div>
  );
};
