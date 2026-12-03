import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Compass, Eye, LocateFixed } from 'lucide-react';
import { computeRaycasterNDC } from '../game/boardCamera';
import { getBoardTiles, getEdition, getShopItemById } from '../game/catalog';
import { getUiTheme } from '../game/themes';
import {
  apply3DBackground,
  type Background3DHandle,
} from '../game/threeBackgroundBuilder';
import {
  BOARD_TOP_Y,
  TILE_SIZE,
  build3DBuilding,
  build3DToken,
  buildThemedBoardAssembly,
  createCenterLogoPlane,
  createTileFaceTexture,
  disposeObject3D,
  getTileWorldCenter,
} from '../game/threeBoardBuilder';
import { build3DDie, getDieQuaternionForValue } from '../game/threeDiceBuilder';
import type { Board3DTheme, MonopolyGameState } from '../game/types';
import { soundFX } from '../utils/sound';

interface MonopolyBoard3DProps {
  gameState: MonopolyGameState;
  boardSkinId: string;
  backgroundSkinId?: string;
  uiThemeId?: string;
  rollingAnim?: boolean;
  landscapeRotated?: boolean;
  selectedTileId: number | null;
  onSelectTile: (tileId: number) => void;
}

type CameraPreset = 'overview' | 'follow' | 'top';

const DEFAULT_3D_THEME: Board3DTheme = {
  slabHex: '#0B1325',
  innerHex: '#0D1930',
  tileBgHex: '#101B33',
  trimHex: '#00F0FF',
  sculpture: 'tower',
};

const ATLAS_URLS = [
  '/src/assets/images/cities_europe_west_1795853399459.jpg',
  '/src/assets/images/cities_europe_east_1795853400295.jpg',
  '/src/assets/images/cities_asia_neon_1795853402573.jpg',
  '/src/assets/images/cities_global_luxury_1795853402137.jpg',
  '/src/assets/images/cities_resorts_tech_1795853403836.jpg',
  '/src/assets/images/cities_hubs_stations_1795853405777.jpg',
  '/src/assets/images/cities_europe_north_1795856953486.jpg',
  '/src/assets/images/cities_america_classic_1795856955172.jpg',
];

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer)) {
        return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}

function getSlotOffset(indexInTile: number, totalInTile: number): [number, number] {
  if (totalInTile <= 1) return [0, 0];
  const radius = 0.32;
  const angle = (indexInTile / totalInTile) * Math.PI * 2 + Math.PI / 4;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}

export const MonopolyBoard3D: React.FC<MonopolyBoard3DProps> = ({
  gameState,
  boardSkinId,
  backgroundSkinId = 'bg_obsidian',
  uiThemeId,
  rollingAnim = false,
  landscapeRotated = false,
  selectedTileId,
  onSelectTile,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [atlasVersion, setAtlasVersion] = useState(0);

  const onSelectTileRef = useRef(onSelectTile);
  onSelectTileRef.current = onSelectTile;

  const cameraPresetRef = useRef<CameraPreset>(cameraPreset);
  cameraPresetRef.current = cameraPreset;

  const gameStateRef = useRef<MonopolyGameState>(gameState);
  gameStateRef.current = gameState;

  const rollingRef = useRef<boolean>(rollingAnim);
  rollingRef.current = rollingAnim;

  const landscapeRotatedRef = useRef<boolean>(landscapeRotated);
  landscapeRotatedRef.current = landscapeRotated;

  const atlasCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  // Compute deterministic ownership+color signature so tile textures only rebuild on real changes
  const ownershipSignature = useMemo(() => {
    const colorMap = new Map(gameState.players.map((p) => [p.id, p.color]));
    return Object.entries(gameState.ownership)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(
        ([tid, own]) =>
          `${tid}:${own.ownerId}:${colorMap.get(own.ownerId) || ''}:${own.houses}:${own.mortgaged ? 1 : 0}`
      )
      .join('|');
  }, [gameState.ownership, gameState.players]);

  const activePlayer = gameState.players[gameState.currentPlayerIndex];
  const activeDiceSkin = activePlayer?.equipped.dice || 'dice_plasma';
  const lastDie1 = gameState.lastDice?.[0] ?? 5;
  const lastDie2 = gameState.lastDice?.[1] ?? 6;

  // Mutable scene handles created once on mount
  const sceneCtxRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    isSoftwareGl: boolean;
    maxAnisotropy: number;
    bgGroup: THREE.Group;
    bgHandle: Background3DHandle | null;
    boardGroup: THREE.Group;
    tileMeshes: Map<number, THREE.Mesh>;
    tokensGroup: THREE.Group;
    tokenObjects: Map<
      string,
      {
        group: THREE.Group;
        tokenId: string;
        currentTile: number;
        fromPos: THREE.Vector3;
        toPos: THREE.Vector3;
        hopQueue: THREE.Vector3[];
        hopStepIdx: number;
        hopProgress: number;
      }
    >;
    buildingsGroup: THREE.Group;
    diceGroup: THREE.Group;
    boardDice: {
      d1: THREE.Mesh;
      d2: THREE.Mesh;
      skinId: string;
      q1: THREE.Quaternion;
      q2: THREE.Quaternion;
      settleProgress: number;
    } | null;
    highlightMesh: THREE.Mesh;
    centerLight: THREE.PointLight;
    rimDir: THREE.DirectionalLight;
    fillDir: THREE.DirectionalLight;
    tableMat: THREE.MeshStandardMaterial;
    requestRender: () => void;
    cameraGoalPos: THREE.Vector3 | null;
    cameraGoalTarget: THREE.Vector3 | null;
  } | null>(null);

  // Preload all city photo atlases once
  useEffect(() => {
    let active = true;
    for (const url of ATLAS_URLS) {
      if (atlasCacheRef.current.has(url)) continue;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (active) setAtlasVersion((v) => v + 1);
      };
      img.src = url;
      atlasCacheRef.current.set(url, img);
    }
    return () => {
      active = false;
    };
  }, []);

  // Mount Three.js scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060C1A');
    scene.fog = new THREE.Fog('#071126', 26, 64);

    const aspect = width / height;
    const camera = new THREE.PerspectiveCamera(38, aspect, 0.5, 140);
    const portraitScale = aspect < 1 ? Math.min(1.66, 1.22 / Math.max(aspect, 0.62)) : 1;
    camera.position.set(0, 21.4 * portraitScale, 13.4 * portraitScale);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    container.innerHTML = '';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    // PMREM RoomEnvironment for crisp metallic/clearcoat highlights on 3D figurines, dice & boards
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // Balanced studio + background-tinted lighting rig
    const hemi = new THREE.HemisphereLight('#DCEBFF', '#1E293B', 0.8);
    scene.add(hemi);

    const dirKey = new THREE.DirectionalLight('#FFF6E8', 1.38);
    dirKey.position.set(14, 22, -10);
    if (!isSoftwareGl) {
      dirKey.castShadow = true;
      dirKey.shadow.mapSize.set(1024, 1024);
      dirKey.shadow.camera.near = 2;
      dirKey.shadow.camera.far = 48;
      const d = 12;
      dirKey.shadow.camera.left = -d;
      dirKey.shadow.camera.right = d;
      dirKey.shadow.camera.top = d;
      dirKey.shadow.camera.bottom = -d;
      dirKey.shadow.bias = -0.0005;
      dirKey.shadow.normalBias = 0.02;
    }
    scene.add(dirKey);

    const fillDir = new THREE.DirectionalLight('#38BDF8', 0.65);
    fillDir.position.set(-14, 12, 12);
    scene.add(fillDir);

    const rimDir = new THREE.DirectionalLight('#00F0FF', 0.7);
    rimDir.position.set(0, 14, -18);
    scene.add(rimDir);

    // Tight local accent strictly on the centerpiece monument
    const centerLight = new THREE.PointLight('#00F0FF', 1.1, 10, 2);
    centerLight.position.set(0, 2.8, -0.55);
    scene.add(centerLight);

    // Wide themed tabletop surface underneath board (textured dynamically by apply3DBackground)
    const tableMat = new THREE.MeshStandardMaterial({
      color: '#0D1528',
      roughness: 0.65,
      metalness: 0.16,
    });
    const tableMesh = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 0.35, 64), tableMat);
    tableMesh.position.y = -0.44;
    tableMesh.receiveShadow = true;
    scene.add(tableMesh);

    const bgGroup = new THREE.Group();
    const boardGroup = new THREE.Group();
    const tokensGroup = new THREE.Group();
    const buildingsGroup = new THREE.Group();
    const diceGroup = new THREE.Group();
    scene.add(bgGroup);
    scene.add(boardGroup);
    scene.add(buildingsGroup);
    scene.add(tokensGroup);
    scene.add(diceGroup);

    // Selected tile glowing outline frame
    const hlGeo = new THREE.RingGeometry(0.6, 0.72, 4);
    const hlMat = new THREE.MeshBasicMaterial({
      color: '#FACC15',
      side: THREE.DoubleSide,
    });
    const highlightMesh = new THREE.Mesh(hlGeo, hlMat);
    highlightMesh.rotation.x = -Math.PI / 2;
    highlightMesh.rotation.z = Math.PI / 4;
    highlightMesh.position.y = BOARD_TOP_Y + 0.025;
    highlightMesh.visible = false;
    scene.add(highlightMesh);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 6.2;
    controls.maxDistance = 38;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI / 2.25;
    controls.target.set(0, 0.1, 0.2);
    controls.update();

    const gl = renderer.getContext();
    let framePending = false;
    let rafId = 0;
    let disposed = false;
    let lastClock = performance.now();
    let elapsed = 0;
    const particleDummy = new THREE.Object3D();

    const afterDraw = (done: () => void) => {
      if (!isSoftwareGl || !(gl instanceof WebGL2RenderingContext)) {
        done();
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        setTimeout(done, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.clientWaitSync(sync, 0, 0);
        if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
          gl.deleteSync(sync);
          setTimeout(done, 80);
        } else {
          setTimeout(poll, 16);
        }
      };
      setTimeout(poll, 16);
    };

    const ctxObj = {
      scene,
      camera,
      renderer,
      controls,
      isSoftwareGl,
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      bgGroup,
      bgHandle: null as Background3DHandle | null,
      boardGroup,
      tileMeshes: new Map<number, THREE.Mesh>(),
      tokensGroup,
      tokenObjects: new Map<
        string,
        {
          group: THREE.Group;
          tokenId: string;
          currentTile: number;
          fromPos: THREE.Vector3;
          toPos: THREE.Vector3;
          hopQueue: THREE.Vector3[];
          hopStepIdx: number;
          hopProgress: number;
        }
      >(),
      buildingsGroup,
      diceGroup,
      boardDice: null as {
        d1: THREE.Mesh;
        d2: THREE.Mesh;
        skinId: string;
        q1: THREE.Quaternion;
        q2: THREE.Quaternion;
        settleProgress: number;
      } | null,
      highlightMesh,
      centerLight,
      rimDir,
      fillDir,
      tableMat,
      cameraGoalPos: null as THREE.Vector3 | null,
      cameraGoalTarget: null as THREE.Vector3 | null,
      requestRender: () => {},
    };

    const drawFrame = () => {
      framePending = false;
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, (now - lastClock) / 1000);
      lastClock = now;
      elapsed += dt;

      let needsMoreFrames = false;

      // 1. Step-by-step tile-by-tile parabolic token hops
      for (const entry of ctxObj.tokenObjects.values()) {
        if (entry.hopProgress < 1) {
          const isShortStep = entry.hopQueue.length > 0 || entry.fromPos.distanceTo(entry.toPos) < 2.2;
          const speed = isShortStep ? 7.2 : 2.6;
          entry.hopProgress = Math.min(1, entry.hopProgress + (isSoftwareGl ? 0.65 : dt * speed));
          const t = entry.hopProgress;
          const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          entry.group.position.lerpVectors(entry.fromPos, entry.toPos, ease);
          const arcHeight = isShortStep ? 0.62 : 1.15;
          const arc = Math.sin(t * Math.PI) * arcHeight;
          entry.group.position.y = BOARD_TOP_Y + arc;

          if (entry.hopProgress >= 1 && entry.hopQueue.length > 0) {
            const nextPos = entry.hopQueue.shift()!;
            entry.fromPos.copy(entry.toPos);
            entry.toPos.copy(nextPos);
            entry.hopProgress = 0;
            entry.hopStepIdx += 1;
            soundFX.tokenHop(entry.hopStepIdx);
            needsMoreFrames = true;
          } else if (entry.hopProgress < 1) {
            needsMoreFrames = true;
          }
        }
      }

      // 2. Live 3D engraved dice tumbling & settling on the inner court
      if (ctxObj.boardDice) {
        const bd = ctxObj.boardDice;
        if (rollingRef.current) {
          bd.d1.rotation.x += dt * 11.5;
          bd.d1.rotation.y += dt * 9.2;
          bd.d1.position.y = 0.54 + Math.abs(Math.sin(elapsed * 14)) * 0.75;
          bd.d2.rotation.x -= dt * 10.2;
          bd.d2.rotation.z += dt * 12.1;
          bd.d2.position.y = 0.54 + Math.abs(Math.cos(elapsed * 13)) * 0.75;
          bd.settleProgress = 0;
          needsMoreFrames = true;
        } else if (bd.settleProgress < 1) {
          bd.settleProgress = Math.min(1, bd.settleProgress + (isSoftwareGl ? 1 : dt * 4.5));
          bd.d1.quaternion.slerp(bd.q1, bd.settleProgress);
          bd.d2.quaternion.slerp(bd.q2, bd.settleProgress);
          bd.d1.position.y = THREE.MathUtils.lerp(bd.d1.position.y, 0.52, bd.settleProgress);
          bd.d2.position.y = THREE.MathUtils.lerp(bd.d2.position.y, 0.52, bd.settleProgress);
          if (bd.settleProgress < 1) needsMoreFrames = true;
        }
      }

      // 3. Smooth camera preset transitions
      if (ctxObj.cameraGoalPos && ctxObj.cameraGoalTarget) {
        if (isSoftwareGl) {
          camera.position.copy(ctxObj.cameraGoalPos);
          controls.target.copy(ctxObj.cameraGoalTarget);
          ctxObj.cameraGoalPos = null;
          ctxObj.cameraGoalTarget = null;
        } else {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, ctxObj.cameraGoalPos.x, 6, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, ctxObj.cameraGoalPos.y, 6, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, ctxObj.cameraGoalPos.z, 6, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, ctxObj.cameraGoalTarget.x, 6, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, ctxObj.cameraGoalTarget.y, 6, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, ctxObj.cameraGoalTarget.z, 6, dt);
          if (
            camera.position.distanceTo(ctxObj.cameraGoalPos) < 0.08 &&
            controls.target.distanceTo(ctxObj.cameraGoalTarget) < 0.08
          ) {
            ctxObj.cameraGoalPos = null;
            ctxObj.cameraGoalTarget = null;
          } else {
            needsMoreFrames = true;
          }
        }
      }

      // 4. Gentle ambient 3D background particles & halo orbit on hardware GPU
      if (!isSoftwareGl && ctxObj.bgHandle) {
        const { particles, particleSeeds, orbitRings } = ctxObj.bgHandle;
        if (particles) {
          for (let i = 0; i < particleSeeds.length; i++) {
            const s = particleSeeds[i];
            const a = s.angle + elapsed * s.speed * 0.18;
            const y = s.baseY + Math.sin(elapsed * s.speed * 1.4 + s.phase) * 0.55;
            particleDummy.position.set(Math.cos(a) * s.radius, y, Math.sin(a) * s.radius);
            particleDummy.rotation.set(elapsed * 0.6 + s.phase, a, s.phase * 0.5);
            particleDummy.scale.setScalar(s.scale);
            particleDummy.updateMatrix();
            particles.setMatrixAt(i, particleDummy.matrix);
          }
          particles.instanceMatrix.needsUpdate = true;
        }
        for (let i = 0; i < orbitRings.length; i++) {
          orbitRings[i].rotation.z += dt * (i % 2 === 0 ? 0.08 : -0.05);
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (needsMoreFrames) {
        afterDraw(() => {
          if (!disposed) requestRender();
        });
      }
    };

    const requestRender = () => {
      if (framePending || disposed) return;
      framePending = true;
      rafId = requestAnimationFrame(drawFrame);
    };
    ctxObj.requestRender = requestRender;
    sceneCtxRef.current = ctxObj;

    let gpuIdleTimer: number | null = null;
    if (!isSoftwareGl) {
      gpuIdleTimer = window.setInterval(() => {
        if (!disposed) requestRender();
      }, 33);
    }

    const onControlChange = () => requestRender();
    const onControlStart = () => {
      ctxObj.cameraGoalPos = null;
      ctxObj.cameraGoalTarget = null;
    };
    controls.addEventListener('change', onControlChange);
    controls.addEventListener('start', onControlStart);

    // Raycast click/tap on 3D tiles (ignore drags > 7px)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 7) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = computeRaycasterNDC(
        e.clientX,
        e.clientY,
        rect,
        landscapeRotatedRef.current
      );
      pointer.x = ndc.x;
      pointer.y = ndc.y;
      raycaster.setFromCamera(pointer, camera);
      const meshes = Array.from(ctxObj.tileMeshes.values());
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const hitTileId = hits[0].object.userData?.tileId;
        if (typeof hitTileId === 'number') {
          onSelectTileRef.current(hitTileId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 280);
        const h = Math.max(Math.floor(entry.contentRect.height), 260);
        const nextAspect = w / h;
        camera.aspect = nextAspect;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (cameraPresetRef.current === 'overview') {
          const pScale = nextAspect < 1 ? Math.min(1.66, 1.22 / Math.max(nextAspect, 0.62)) : 1;
          camera.position.set(0, 21.4 * pScale, 13.4 * pScale);
          controls.target.set(0, 0.0, 0.25);
          controls.update();
        }
        requestRender();
      }
    });
    ro.observe(container);

    requestRender();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (gpuIdleTimer) clearInterval(gpuIdleTimer);
      ro.disconnect();
      controls.removeEventListener('change', onControlChange);
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      envTarget.dispose();
      disposeObject3D(scene);
      renderer.dispose();
      sceneCtxRef.current = null;
    };
  }, []);

  // Apply equipped 3D background environment (sky dome, tabletop texture, lighting, fog, particles)
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    ctx.bgHandle = apply3DBackground(
      ctx.scene,
      ctx.bgGroup,
      ctx.tableMat,
      ctx.rimDir,
      ctx.fillDir,
      backgroundSkinId,
      ctx.maxAnisotropy,
      disposeObject3D
    );
    ctx.requestRender();
  }, [backgroundSkinId]);

  // Rebuild photo-faithful themed 3D board assembly, 40 tiles & buildings when skin/edition/ownership/atlas changes
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    const skinItem = getShopItemById(boardSkinId);
    const uiTheme = getUiTheme(uiThemeId);
    const theme: Board3DTheme = skinItem?.board3D ?? DEFAULT_3D_THEME;
    const accentHex = skinItem?.accentHex ?? uiTheme.accentHex;
    const secondaryHex = skinItem?.secondaryHex ?? uiTheme.secondaryHex;
    const edition = getEdition(gameState.editionId);
    const tiles = getBoardTiles(gameState.editionId);

    ctx.centerLight.color.set(accentHex);

    // Cleanly dispose previous board meshes & textures
    disposeObject3D(ctx.boardGroup);
    ctx.boardGroup.clear();
    ctx.tileMeshes.clear();

    // 1. Photo-faithful themed board slab, outer frame trim, textured court, card decks & centerpiece landmark
    const assembly = buildThemedBoardAssembly(theme, accentHex, secondaryHex, ctx.maxAnisotropy);
    ctx.boardGroup.add(assembly);

    // 2. Edition title plaque positioned cleanly below the dice arena stage
    const logoPlane = createCenterLogoPlane(
      edition.name,
      edition.tagline,
      accentHex,
      edition.currencySymbol,
      ctx.maxAnisotropy,
      `${uiTheme.logoOverline} ${uiTheme.logoTitle}`,
      `${uiTheme.surfaceHex}E8`
    );
    logoPlane.position.set(0, 0.175, 4.15);
    logoPlane.scale.set(0.88, 0.78, 1);
    ctx.boardGroup.add(logoPlane);

    // 3. Build all 40 raised 3D city tiles adapted to the board's palette
    const isLightBoard =
      theme.sculpture === 'bank_dome' ||
      theme.sculpture === 'compass' ||
      theme.sculpture === 'spire';
    const tileSideMat = new THREE.MeshStandardMaterial({
      color: isLightBoard ? '#CBD5E1' : '#1E293B',
      roughness: 0.7,
      metalness: 0.18,
    });
    const tileGeo = new THREE.BoxGeometry(TILE_SIZE, 0.16, TILE_SIZE);

    for (const tile of tiles) {
      const own = gameState.ownership[tile.id];
      const owner = own ? gameState.players.find((p) => p.id === own.ownerId) : null;
      const topTex = createTileFaceTexture(
        tile,
        theme,
        owner ? owner.color : null,
        own?.houses ?? 0,
        own?.mortgaged ?? false,
        atlasCacheRef.current,
        gameState.currencySymbol,
        ctx.maxAnisotropy
      );

      const topMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: topTex,
        emissive: '#FFFFFF',
        emissiveMap: topTex,
        emissiveIntensity: isLightBoard ? 0.22 : 0.36,
        roughness: 0.96,
        metalness: 0.0,
        envMapIntensity: 0.04,
      });

      const materials = [
        tileSideMat,
        tileSideMat,
        topMat,
        tileSideMat,
        tileSideMat,
        tileSideMat,
      ];

      const mesh = new THREE.Mesh(tileGeo, materials);
      const center = getTileWorldCenter(tile);
      mesh.position.set(center.x, BOARD_TOP_Y - 0.08, center.z);
      mesh.receiveShadow = true;
      mesh.userData = { tileId: tile.id };
      ctx.boardGroup.add(mesh);
      ctx.tileMeshes.set(tile.id, mesh);
    }

    // 4. Rebuild 3D houses & hotels on owned tiles with proper disposal
    disposeObject3D(ctx.buildingsGroup);
    ctx.buildingsGroup.clear();
    for (const [tileIdStr, own] of Object.entries(gameState.ownership)) {
      if (own.houses <= 0) continue;
      const tile = tiles[Number(tileIdStr)];
      if (!tile) continue;
      const center = getTileWorldCenter(tile);
      const isHotel = own.houses >= 5;
      const count = isHotel ? 1 : own.houses;

      for (let i = 0; i < count; i++) {
        const bldg = build3DBuilding(isHotel);
        bldg.scale.setScalar(0.84);
        const spread = (i - (count - 1) / 2) * 0.24;
        let bx = center.x;
        let bz = center.z;
        if (tile.side === 'bottom') {
          bx += spread;
          bz -= 0.48;
        } else if (tile.side === 'top') {
          bx += spread;
          bz += 0.48;
        } else if (tile.side === 'left') {
          bx += 0.48;
          bz += spread;
        } else if (tile.side === 'right') {
          bx -= 0.48;
          bz += spread;
        }
        bldg.position.set(bx, BOARD_TOP_Y, bz);
        ctx.buildingsGroup.add(bldg);
      }
    }

    ctx.requestRender();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardSkinId, uiThemeId, gameState.editionId, ownershipSignature, gameState.currencySymbol, atlasVersion]);

  // Sync live 3D engraved dice sitting on the board's inner court
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    const q1 = getDieQuaternionForValue(lastDie1, 0.34);
    const q2 = getDieQuaternionForValue(lastDie2, -0.28);

    if (!ctx.boardDice || ctx.boardDice.skinId !== activeDiceSkin) {
      ctx.diceGroup.clear();
      const d1 = build3DDie(activeDiceSkin, 0.72, ctx.maxAnisotropy);
      d1.position.set(-0.92, 0.52, 2.38);
      d1.quaternion.copy(q1);
      ctx.diceGroup.add(d1);

      const d2 = build3DDie(activeDiceSkin, 0.72, ctx.maxAnisotropy);
      d2.position.set(0.92, 0.52, 2.38);
      d2.quaternion.copy(q2);
      ctx.diceGroup.add(d2);

      ctx.boardDice = {
        d1,
        d2,
        skinId: activeDiceSkin,
        q1,
        q2,
        settleProgress: 1,
      };
    } else {
      ctx.boardDice.q1.copy(q1);
      ctx.boardDice.q2.copy(q2);
      ctx.boardDice.settleProgress = rollingAnim ? 0 : 0.05;
    }

    ctx.requestRender();
  }, [activeDiceSkin, lastDie1, lastDie2, rollingAnim]);

  // Sync smooth sculpted 3D player tokens & trigger parabolic hop animations on movement
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    const tiles = getBoardTiles(gameState.editionId);

    const alivePlayers = gameState.players.filter((p) => !p.bankrupt);
    const activeIds = new Set(alivePlayers.map((p) => p.id));

    for (const [pid, entry] of ctx.tokenObjects.entries()) {
      if (!activeIds.has(pid)) {
        ctx.tokensGroup.remove(entry.group);
        disposeObject3D(entry.group);
        ctx.tokenObjects.delete(pid);
      }
    }

    const playersByTile = new Map<number, string[]>();
    for (const p of alivePlayers) {
      const arr = playersByTile.get(p.position) ?? [];
      arr.push(p.id);
      playersByTile.set(p.position, arr);
    }

    for (const p of alivePlayers) {
      const tile = tiles[p.position] ?? tiles[0];
      const base = getTileWorldCenter(tile);
      const list = playersByTile.get(p.position) ?? [p.id];
      const idx = list.indexOf(p.id);
      const [ox, oz] = getSlotOffset(idx, list.length);
      const targetPos = new THREE.Vector3(base.x + ox, BOARD_TOP_Y, base.z + oz);

      let entry = ctx.tokenObjects.get(p.id);
      if (!entry || entry.tokenId !== p.equipped.token) {
        if (entry) {
          ctx.tokensGroup.remove(entry.group);
          disposeObject3D(entry.group);
        }
        const tokenGroup = build3DToken(p.equipped.token, p.color);
        tokenGroup.scale.setScalar(0.86);
        tokenGroup.position.copy(targetPos);
        ctx.tokensGroup.add(tokenGroup);
        entry = {
          group: tokenGroup,
          tokenId: p.equipped.token,
          currentTile: p.position,
          fromPos: targetPos.clone(),
          toPos: targetPos.clone(),
          hopQueue: [],
          hopStepIdx: 0,
          hopProgress: 1,
        };
        ctx.tokenObjects.set(p.id, entry);
      } else if (entry.currentTile !== p.position) {
        const prevTile = entry.currentTile;
        const forwardSteps = (p.position - prevTile + tiles.length) % tiles.length;
        const isDirectTeleport = (p.inJail && p.position === 10) || forwardSteps === 0 || forwardSteps > 15;
        entry.currentTile = p.position;
        entry.hopStepIdx = 0;
        if (isDirectTeleport || ctx.isSoftwareGl) {
          entry.fromPos.copy(entry.group.position);
          entry.toPos.copy(targetPos);
          entry.hopQueue = [];
          entry.hopProgress = 0;
        } else {
          const waypoints: THREE.Vector3[] = [];
          for (let s = 1; s < forwardSteps; s++) {
            const midTile = tiles[(prevTile + s) % tiles.length];
            const midCenter = getTileWorldCenter(midTile);
            waypoints.push(new THREE.Vector3(midCenter.x, BOARD_TOP_Y, midCenter.z));
          }
          waypoints.push(targetPos.clone());
          entry.fromPos.copy(entry.group.position);
          entry.toPos.copy(waypoints.shift()!);
          entry.hopQueue = waypoints;
          entry.hopProgress = 0;
          soundFX.tokenHop(0);
        }
      } else if (entry.hopQueue.length === 0 && entry.toPos.distanceTo(targetPos) > 0.05) {
        entry.fromPos.copy(entry.group.position);
        entry.toPos.copy(targetPos);
        entry.hopProgress = 0.4;
      }
    }

    if (cameraPresetRef.current === 'follow') {
      const active = gameState.players[gameState.currentPlayerIndex];
      if (active) {
        const tile = tiles[active.position] ?? tiles[0];
        const c = getTileWorldCenter(tile);
        ctx.cameraGoalTarget = new THREE.Vector3(c.x * 0.85, 0.2, c.z * 0.85);
        ctx.cameraGoalPos = new THREE.Vector3(c.x * 0.92, 6.2, c.z * 0.92 + 4.8);
      }
    }

    ctx.requestRender();
  }, [gameState.players, gameState.currentPlayerIndex, gameState.editionId]);

  // Highlight selected tile
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    const tiles = getBoardTiles(gameState.editionId);
    if (selectedTileId !== null && tiles[selectedTileId]) {
      const c = getTileWorldCenter(tiles[selectedTileId]);
      ctx.highlightMesh.position.set(c.x, BOARD_TOP_Y + 0.025, c.z);
      ctx.highlightMesh.visible = true;
    } else {
      ctx.highlightMesh.visible = false;
    }
    ctx.requestRender();
  }, [selectedTileId, gameState.editionId]);

  const applyCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    const tiles = getBoardTiles(gameStateRef.current.editionId);
    if (preset === 'overview') {
      const a = ctx.camera.aspect;
      const pScale = a < 1 ? Math.min(1.66, 1.22 / Math.max(a, 0.62)) : 1;
      ctx.cameraGoalPos = new THREE.Vector3(0, 21.4 * pScale, 13.4 * pScale);
      ctx.cameraGoalTarget = new THREE.Vector3(0, 0.0, 0.25);
    } else if (preset === 'top') {
      const a = ctx.camera.aspect;
      const pScale = a < 1 ? Math.min(1.62, 1.2 / Math.max(a, 0.62)) : 1;
      ctx.cameraGoalPos = new THREE.Vector3(0, 26.2 * pScale, 1.2);
      ctx.cameraGoalTarget = new THREE.Vector3(0, 0, 0);
    } else {
      const active = gameStateRef.current.players[gameStateRef.current.currentPlayerIndex];
      const tile = tiles[active?.position ?? 0] ?? tiles[0];
      const c = getTileWorldCenter(tile);
      ctx.cameraGoalTarget = new THREE.Vector3(c.x * 0.85, 0.2, c.z * 0.85);
      ctx.cameraGoalPos = new THREE.Vector3(c.x * 0.92, 6.2, c.z * 0.92 + 4.8);
    }
    ctx.requestRender();
  };

  return (
    <div className="relative w-full h-full min-h-0 theme-surface overflow-hidden shadow-2xl">
      <div ref={mountRef} className="w-full h-full" />

      {/* Solid (no backdrop-blur over WebGL) camera controls */}
      <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1 theme-surface p-1 shadow-lg">
        <button
          type="button"
          onClick={() => applyCameraPreset('overview')}
          className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition whitespace-nowrap shrink-0 ${
            cameraPreset === 'overview'
              ? 'tab-theme-active'
              : 'theme-muted hover:text-white hover:bg-white/10'
          }`}
          title="3D Обзор"
        >
          <Compass className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Обзор</span>
        </button>
        <button
          type="button"
          onClick={() => applyCameraPreset('follow')}
          className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition whitespace-nowrap shrink-0 ${
            cameraPreset === 'follow'
              ? 'tab-theme-active'
              : 'theme-muted hover:text-white hover:bg-white/10'
          }`}
          title="Камера за игроком"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Игрок</span>
        </button>
        <button
          type="button"
          onClick={() => applyCameraPreset('top')}
          className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition whitespace-nowrap shrink-0 ${
            cameraPreset === 'top'
              ? 'tab-theme-active'
              : 'theme-muted hover:text-white hover:bg-white/10'
          }`}
          title="Вид сверху"
        >
          <Eye className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Сверху</span>
        </button>
      </div>

      {/* Subtle top-left interaction hint */}
      <div className="pointer-events-none hidden md:block absolute top-2.5 left-2.5 z-10 theme-surface px-2.5 py-1.5 text-[10px] font-medium theme-muted">
        40 клеток · Вращайте 3D-доску · Клик по городу — карточка
      </div>
    </div>
  );
};
