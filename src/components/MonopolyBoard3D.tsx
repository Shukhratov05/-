import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Compass, Eye, LocateFixed } from 'lucide-react';
import { getBoardTiles, getEdition, getShopItemById } from '../game/catalog';
import { getUiTheme } from '../game/themes';
import {
  BOARD_TOP_Y,
  TILE_SIZE,
  build3DBuilding,
  build3DToken,
  buildBoardCenterSculpture,
  createCenterLogoPlane,
  createTileFaceTexture,
  getTileWorldCenter,
} from '../game/threeBoardBuilder';
import type { Board3DTheme, MonopolyGameState } from '../game/types';

interface MonopolyBoard3DProps {
  gameState: MonopolyGameState;
  boardSkinId: string;
  uiThemeId?: string;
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
  uiThemeId,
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

  const atlasCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  // Mutable scene handles created once on mount
  const sceneCtxRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    isSoftwareGl: boolean;
    maxAnisotropy: number;
    boardGroup: THREE.Group;
    tileMeshes: Map<number, THREE.Mesh>;
    tileTopMaterials: Map<number, THREE.MeshStandardMaterial>;
    tokensGroup: THREE.Group;
    tokenObjects: Map<
      string,
      {
        group: THREE.Group;
        tokenId: string;
        currentTile: number;
        fromPos: THREE.Vector3;
        toPos: THREE.Vector3;
        hopProgress: number;
      }
    >;
    buildingsGroup: THREE.Group;
    sculptureGroup: THREE.Group;
    highlightMesh: THREE.Mesh;
    rimLight: THREE.PointLight;
    tableMat: THREE.MeshStandardMaterial;
    requestRender: () => void;
    cameraGoalPos: THREE.Vector3 | null;
    cameraGoalTarget: THREE.Vector3 | null;
  } | null>(null);

  // Preload all 6 city photo atlases once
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
    scene.background = new THREE.Color('#070B16');
    scene.fog = new THREE.FogExp2('#070B16', 0.0055);

    const aspect = width / height;
    const camera = new THREE.PerspectiveCamera(38, aspect, 0.5, 120);
    const portraitScale = aspect < 1 ? Math.min(1.66, 1.22 / Math.max(aspect, 0.62)) : 1;
    camera.position.set(0, 21.4 * portraitScale, 13.0 * portraitScale);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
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

    // PMREM RoomEnvironment for crisp metallic/crystal highlights on 3D tokens & centerpiece
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // Balanced glare-free lighting rig: angled away from camera reflection vector
    const hemi = new THREE.HemisphereLight('#DCEBFF', '#1E293B', 0.72);
    scene.add(hemi);

    const dirKey = new THREE.DirectionalLight('#FFF6E8', 1.3);
    dirKey.position.set(14, 20, -10);
    if (!isSoftwareGl) {
      dirKey.castShadow = true;
      dirKey.shadow.mapSize.set(1024, 1024);
      dirKey.shadow.camera.near = 2;
      dirKey.shadow.camera.far = 42;
      const d = 11;
      dirKey.shadow.camera.left = -d;
      dirKey.shadow.camera.right = d;
      dirKey.shadow.camera.top = d;
      dirKey.shadow.camera.bottom = -d;
      dirKey.shadow.bias = -0.0005;
      dirKey.shadow.normalBias = 0.02;
    }
    scene.add(dirKey);

    const fillDir = new THREE.DirectionalLight('#93C5FD', 0.42);
    fillDir.position.set(-12, 12, 10);
    scene.add(fillDir);

    // Tight local accent strictly on the centerpiece sculpture (does not wash out city tiles)
    const rimLight = new THREE.PointLight('#00F0FF', 0.75, 9, 2);
    rimLight.position.set(0, 2.4, -0.55);
    scene.add(rimLight);

    // Ambient studio tabletop plane underneath board
    const tableMat = new THREE.MeshStandardMaterial({
      color: '#1E0E10',
      roughness: 0.82,
      metalness: 0.12,
    });
    const tableMesh = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 0.3, 48), tableMat);
    tableMesh.position.y = -0.58;
    tableMesh.receiveShadow = true;
    scene.add(tableMesh);

    const boardGroup = new THREE.Group();
    const tokensGroup = new THREE.Group();
    const buildingsGroup = new THREE.Group();
    const sculptureGroup = new THREE.Group();
    scene.add(boardGroup);
    scene.add(buildingsGroup);
    scene.add(tokensGroup);
    scene.add(sculptureGroup);

    // Selected tile glowing outline frame sized for 11x11 40-tile cells
    const hlGeo = new THREE.RingGeometry(0.60, 0.72, 4);
    const hlMat = new THREE.MeshBasicMaterial({
      color: '#FACC15',
      side: THREE.DoubleSide,
    });
    const highlightMesh = new THREE.Mesh(hlGeo, hlMat);
    highlightMesh.rotation.x = -Math.PI / 2;
    highlightMesh.rotation.z = Math.PI / 4;
    highlightMesh.position.y = BOARD_TOP_Y + 0.02;
    highlightMesh.visible = false;
    scene.add(highlightMesh);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 6.2;
    controls.maxDistance = 36;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI / 2.25;
    controls.target.set(0, 0.1, 0.2);
    controls.update();

    const gl = renderer.getContext();
    let framePending = false;
    let rafId = 0;
    let disposed = false;
    let lastClock = performance.now();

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
      boardGroup,
      tileMeshes: new Map<number, THREE.Mesh>(),
      tileTopMaterials: new Map<number, THREE.MeshStandardMaterial>(),
      tokensGroup,
      tokenObjects: new Map<
        string,
        {
          group: THREE.Group;
          tokenId: string;
          currentTile: number;
          fromPos: THREE.Vector3;
          toPos: THREE.Vector3;
          hopProgress: number;
        }
      >(),
      buildingsGroup,
      sculptureGroup,
      highlightMesh,
      rimLight,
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

      let needsMoreFrames = false;

      // Smooth token parabolic hops
      for (const entry of ctxObj.tokenObjects.values()) {
        if (entry.hopProgress < 1) {
          entry.hopProgress = Math.min(1, entry.hopProgress + (isSoftwareGl ? 0.5 : dt * 2.4));
          const t = entry.hopProgress;
          const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          entry.group.position.lerpVectors(entry.fromPos, entry.toPos, ease);
          const arc = Math.sin(t * Math.PI) * 1.15;
          entry.group.position.y = BOARD_TOP_Y + arc;
          if (entry.hopProgress < 1) needsMoreFrames = true;
        }
      }

      // Smooth camera preset transitions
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

      // Subtle centerpiece spin only on hardware GPU
      if (!isSoftwareGl && sculptureGroup.children.length > 0) {
        sculptureGroup.rotation.y += dt * 0.12;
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

    // On real GPU, keep gentle sculpture animation alive; on software WebGL, strictly on-demand!
    let gpuIdleTimer: number | null = null;
    if (!isSoftwareGl) {
      gpuIdleTimer = window.setInterval(() => {
        if (!disposed) requestRender();
      }, 33);
    }

    const onControlChange = () => requestRender();
    const onControlStart = () => {
      // User took manual orbit control — cancel camera preset glide
      ctxObj.cameraGoalPos = null;
      ctxObj.cameraGoalTarget = null;
    };
    controls.addEventListener('change', onControlChange);
    controls.addEventListener('start', onControlStart);

    // Raycast click/tap on 3D tiles (ignore drags > 6px)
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
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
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

    // ResizeObserver for crisp responsive aspect ratio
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
          camera.position.set(0, 21.4 * pScale, 13.0 * pScale);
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
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && 'map' in m && m.map) (m.map as THREE.Texture).dispose();
            m?.dispose();
          }
        }
      });
      renderer.dispose();
      sceneCtxRef.current = null;
    };
  }, []);

  // Rebuild board slab, centerpiece sculpture & 40 raised 3D city tiles when skin/edition/theme/ownership/atlas changes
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

    ctx.scene.background = new THREE.Color(uiTheme.sceneBgHex);
    ctx.scene.fog = new THREE.FogExp2(uiTheme.sceneBgHex, 0.0052);
    ctx.tableMat.color.set(uiTheme.tableHex);
    ctx.rimLight.color.set(accentHex);

    // Clear previous board meshes cleanly
    while (ctx.boardGroup.children.length > 0) {
      const child = ctx.boardGroup.children[0];
      ctx.boardGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (m && 'map' in m && m.map) (m.map as THREE.Texture).dispose();
          m.dispose();
        }
      }
    }
    ctx.tileMeshes.clear();
    ctx.tileTopMaterials.clear();

    // Sculpted outer tabletop slab (11x11 official 40-tile dimensions) + matte finish
    const slabMat = new THREE.MeshStandardMaterial({
      color: theme.slabHex,
      roughness: 0.86,
      metalness: 0.12,
      envMapIntensity: 0.22,
    });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.42, 16.6), slabMat);
    slab.position.y = -0.11;
    slab.receiveShadow = true;
    ctx.boardGroup.add(slab);

    // Rim border around outer edge
    const trimMat = new THREE.MeshStandardMaterial({
      color: theme.trimHex,
      emissive: theme.trimHex,
      emissiveIntensity: 0.5,
      roughness: 0.35,
      metalness: 0.35,
    });
    const rimThickness = 0.14;
    const rimLength = 16.72;
    const rimN = new THREE.Mesh(new THREE.BoxGeometry(rimLength, 0.12, rimThickness), trimMat);
    rimN.position.set(0, 0.08, -8.32);
    ctx.boardGroup.add(rimN);
    const rimS = rimN.clone();
    rimS.position.z = 8.32;
    ctx.boardGroup.add(rimS);
    const rimW = new THREE.Mesh(new THREE.BoxGeometry(rimThickness, 0.12, rimLength), trimMat);
    rimW.position.set(-8.32, 0.08, 0);
    ctx.boardGroup.add(rimW);
    const rimE = rimW.clone();
    rimE.position.x = 8.32;
    ctx.boardGroup.add(rimE);

    // Inner recessed court slab (matte anti-glare)
    const innerMat = new THREE.MeshStandardMaterial({
      color: theme.innerHex,
      roughness: 0.88,
      metalness: 0.08,
      envMapIntensity: 0.18,
    });
    const innerSlab = new THREE.Mesh(new THREE.BoxGeometry(13.0, 0.12, 13.0), innerMat);
    innerSlab.position.y = 0.08;
    innerSlab.receiveShadow = true;
    ctx.boardGroup.add(innerSlab);

    // Center edition title plaque
    const logoPlane = createCenterLogoPlane(
      edition.name,
      edition.tagline,
      accentHex,
      edition.currencySymbol,
      ctx.maxAnisotropy,
      `${uiTheme.logoOverline} ${uiTheme.logoTitle}`,
      `${uiTheme.surfaceHex}E8`
    );
    ctx.boardGroup.add(logoPlane);

    // Side material for 3D tiles
    const tileSideMat = new THREE.MeshStandardMaterial({
      color: '#1E293B',
      roughness: 0.72,
      metalness: 0.2,
      envMapIntensity: 0.25,
    });

    // Build all 28 raised 3D city tiles with matte glare-free printed tops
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

      // Matte printed card surface: zero specular glare, balanced self-lit clarity for photos & text
      const topMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: topTex,
        emissive: '#FFFFFF',
        emissiveMap: topTex,
        emissiveIntensity: 0.36,
        roughness: 0.98,
        metalness: 0.0,
        envMapIntensity: 0.04,
      });

      const materials = [
        tileSideMat,
        tileSideMat,
        topMat, // +Y face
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
      ctx.tileTopMaterials.set(tile.id, topMat);
    }

    // Centerpiece 3D sculpture
    while (ctx.sculptureGroup.children.length > 0) {
      ctx.sculptureGroup.remove(ctx.sculptureGroup.children[0]);
    }
    const sculpture = buildBoardCenterSculpture(theme, accentHex, secondaryHex);
    sculpture.position.set(0, 0.14, -0.55);
    ctx.sculptureGroup.add(sculpture);

    // Rebuild 3D houses & hotels on owned tiles
    while (ctx.buildingsGroup.children.length > 0) {
      ctx.buildingsGroup.remove(ctx.buildingsGroup.children[0]);
    }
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
  }, [boardSkinId, uiThemeId, gameState.editionId, gameState.ownership, gameState.currencySymbol, atlasVersion]);

  // Sync 3D player tokens & trigger parabolic hop animations on movement
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    const tiles = getBoardTiles(gameState.editionId);

    const alivePlayers = gameState.players.filter((p) => !p.bankrupt);
    const activeIds = new Set(alivePlayers.map((p) => p.id));

    // Remove bankrupt/removed tokens
    for (const [pid, entry] of ctx.tokenObjects.entries()) {
      if (!activeIds.has(pid)) {
        ctx.tokensGroup.remove(entry.group);
        ctx.tokenObjects.delete(pid);
      }
    }

    // Group alive players by tile for neat non-overlapping offsets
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
        if (entry) ctx.tokensGroup.remove(entry.group);
        const tokenGroup = build3DToken(p.equipped.token, p.color);
        tokenGroup.scale.setScalar(0.84);
        tokenGroup.position.copy(targetPos);
        ctx.tokensGroup.add(tokenGroup);
        entry = {
          group: tokenGroup,
          tokenId: p.equipped.token,
          currentTile: p.position,
          fromPos: targetPos.clone(),
          toPos: targetPos.clone(),
          hopProgress: 1,
        };
        ctx.tokenObjects.set(p.id, entry);
      } else if (entry.currentTile !== p.position) {
        entry.fromPos.copy(entry.group.position);
        entry.toPos.copy(targetPos);
        entry.currentTile = p.position;
        entry.hopProgress = 0;
      } else if (entry.toPos.distanceTo(targetPos) > 0.05) {
        entry.fromPos.copy(entry.group.position);
        entry.toPos.copy(targetPos);
        entry.hopProgress = 0.4;
      }
    }

    // Follow active player if 'follow' preset is active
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
      ctx.cameraGoalPos = new THREE.Vector3(0, 21.4 * pScale, 13.0 * pScale);
      ctx.cameraGoalTarget = new THREE.Vector3(0, 0.0, 0.25);
    } else if (preset === 'top') {
      const a = ctx.camera.aspect;
      const pScale = a < 1 ? Math.min(1.62, 1.20 / Math.max(a, 0.62)) : 1;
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
    <div className="relative w-full h-full min-h-[340px] theme-surface overflow-hidden shadow-2xl">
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

      {/* Subtle top-left interaction hint (solid bg, sits in open space above board trapezoid) */}
      <div className="pointer-events-none hidden md:block absolute top-2.5 left-2.5 z-10 theme-surface px-2.5 py-1.5 text-[10px] font-medium theme-muted">
        40 клеток · Вращайте 3D-доску · Клик по городу — карточка
      </div>
    </div>
  );
};
