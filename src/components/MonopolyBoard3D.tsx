import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Compass, Eye, LocateFixed, ScrollText } from 'lucide-react';
import { compute3DCameraPreset, computeRaycasterNDC } from '../game/boardCamera';
import { getBoardTiles, getEdition, getShopItemById } from '../game/catalog';
import { GAME_NAME, getUiTheme } from '../game/themes';
import {
  apply3DBackground,
  type Background3DHandle,
  type LightRig,
} from '../game/threeBackgroundBuilder';
import {
  BOARD_TOP_Y,
  TILE_PITCH,
  TILE_SIZE,
  build3DBuilding,
  build3DToken,
  buildThemedBoardAssembly,
  createCenterLogoPlane,
  createOwnerCrestTexture,
  createTileFaceTexture,
  disposeObject3D,
  getTileWorldCenter,
} from '../game/threeBoardBuilder';
import { TABLE_FONTS, loadTableTextures, ownerStrip } from '../game/threeTableBoard';
import { build3DDie, getDieQuaternionForValue } from '../game/threeDiceBuilder';
import {
  ActiveTurnMarker,
  BoardFxLayer,
  createMoneyPopup,
  createPopIn,
  createRingBurst,
  createSparkles,
  createTextStamp,
} from '../game/boardFx';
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
  canRollDice?: boolean;
  onRoll?: () => void;
  onOpenChronicle?: () => void;
}

type CameraPreset = 'overview' | 'follow' | 'top';

/**
 * Close-up on the active player's tile. Tile faces are drawn to be read from
 * the +Z side, so the camera always looks from there. A narrow (portrait)
 * view keeps the tile itself in the middle; a wide one leans toward the
 * board centre.
 */
function followCameraPose(c: THREE.Vector3, aspect: number): { target: THREE.Vector3; position: THREE.Vector3 } {
  const narrow = aspect < 1;
  // portrait: a wider view (about a third of the board), leaning inwards so the screen
  // shows the board and not the table beside it
  const k = narrow ? 0.62 : 0.85;
  // the far side is seen at a flatter angle: lean in more there
  const z = c.z * (narrow && c.z < 0 ? 0.4 : k);
  return {
    target: new THREE.Vector3(c.x * k, 0.2, z),
    position: new THREE.Vector3(c.x * (k + 0.03), narrow ? 13 : 6.2, z + c.z * 0.03 + (narrow ? 9.4 : 4.8)),
  };
}

const DEFAULT_3D_THEME: Board3DTheme = {
  slabHex: '#4A2D1B',
  innerHex: '#1C4A37',
  tileBgHex: '#F3E8D0',
  trimHex: '#C79A4B',
  sculpture: 'table',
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

interface TokenEntry {
  group: THREE.Group;
  tokenId: string;
  color: string;
  currentTile: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  hopQueue: THREE.Vector3[];
  hopStepIdx: number;
  hopProgress: number;
  /** Scale for the token, smaller when several tokens share a tile */
  baseScale: number;
  /** performance.now() when the token last landed (squash animation), 0 = none */
  landAt: number;
}

/** Short hops between neighbouring tiles run at this many steps per second */
const HOP_STEPS_PER_SEC = 7.2;

/** Seconds until a token finishes its current hop sequence */
function remainingHopSec(entry: TokenEntry | undefined): number {
  if (!entry || entry.hopProgress >= 1) return 0;
  return (entry.hopQueue.length + (1 - entry.hopProgress)) / HOP_STEPS_PER_SEC;
}

/** Rotation so a token (modelled facing +Z) looks along the direction of travel */
function travelFacing(tile: { id: number; side: string }): number {
  let side = tile.side;
  if (side === 'corner') {
    // Corners take the direction of the side that starts there
    side = ['bottom', 'left', 'top', 'right'][Math.floor(tile.id / 10) % 4];
  }
  if (side === 'bottom') return -Math.PI / 2; // moving towards -X
  if (side === 'left') return Math.PI; // moving towards -Z
  if (side === 'top') return Math.PI / 2; // moving towards +X
  return 0; // right side: moving towards +Z
}

/** Bigger tokens when alone on a tile, smaller when they have to share */
function tokenScaleForCount(count: number): number {
  if (count <= 1) return 1.75;
  if (count === 2) return 1.18;
  return 0.96;
}

function getSlotOffset(indexInTile: number, totalInTile: number): [number, number] {
  if (totalInTile <= 1) return [0, 0];
  const radius = totalInTile === 2 ? 0.3 : 0.36;
  const angle = (indexInTile / totalInTile) * Math.PI * 2 + Math.PI / 4;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}

function createDiceGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(195, 248, 255, 0.85)');
  grad.addColorStop(0.62, 'rgba(0, 240, 255, 0.36)');
  grad.addColorStop(1, 'rgba(0, 240, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const MonopolyBoard3D: React.FC<MonopolyBoard3DProps> = ({
  gameState,
  boardSkinId,
  backgroundSkinId = 'bg_walnut',
  uiThemeId,
  rollingAnim = false,
  landscapeRotated = false,
  selectedTileId,
  onSelectTile,
  canRollDice = false,
  onRoll,
  onOpenChronicle,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const chronicleOverlayRef = useRef<HTMLDivElement | null>(null);

  // On a phone held upright the whole board is too small to read: start
  // with the camera close to the active player instead.
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 && window.innerHeight > window.innerWidth
      ? 'follow'
      : 'overview'
  );
  const [atlasVersion, setAtlasVersion] = useState(0);
  /** Photos of wood and cloth have arrived: the table and the board are drawn with them. */
  const [photosReady, setPhotosReady] = useState(false);
  useEffect(() => {
    let mounted = true;
    void loadTableTextures().then(() => {
      if (mounted) setPhotosReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Tile faces are drawn on canvases: redraw them once the web fonts arrive,
  // or the first board keeps the browser's fallback font.
  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts) return;
    let cancelled = false;
    Promise.all(
      ['800 32px "Manrope"', '700 32px "JetBrains Mono"', '800 32px "Unbounded"', ...TABLE_FONTS].map((f) =>
        // Cyrillic comes in a file of its own: ask for it by a sample
        document.fonts.load(f, 'Квартал 1').catch(() => [])
      )
    ).then(() => {
      if (!cancelled) setAtlasVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const [contextLost, setContextLost] = useState(false);

  const onSelectTileRef = useRef(onSelectTile);
  onSelectTileRef.current = onSelectTile;

  const onRollRef = useRef(onRoll);
  onRollRef.current = onRoll;

  const canRollRef = useRef(canRollDice);
  canRollRef.current = canRollDice;

  const cameraPresetRef = useRef<CameraPreset>(cameraPreset);
  cameraPresetRef.current = cameraPreset;

  const gameStateRef = useRef<MonopolyGameState>(gameState);
  gameStateRef.current = gameState;

  const rollingRef = useRef<boolean>(rollingAnim);
  rollingRef.current = rollingAnim;

  const landscapeRotatedRef = useRef<boolean>(landscapeRotated);
  landscapeRotatedRef.current = landscapeRotated;

  const atlasCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const ownerCrestTexturesRef = useRef<THREE.Texture[]>([]);
  /** Drawn cell faces, kept between rebuilds: a purchase redraws one cell, not forty. */
  const cellFacesRef = useRef(new Map<number, { key: string; tex: THREE.CanvasTexture }>());
  // Previous balances / ownership, to animate what changed between game states
  const prevMoneyRef = useRef<Map<string, number> | null>(null);
  const prevOwnersRef = useRef<Map<number, string> | null>(null);
  const prevHousesRef = useRef<Map<number, number> | null>(null);

  // Compute deterministic ownership+color+token+name signature so tile textures & owner sprites rebuild cleanly
  const ownershipSignature = useMemo(() => {
    const playerMap = new Map(gameState.players.map((p) => [p.id, p]));
    return Object.entries(gameState.ownership)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([tid, own]) => {
        const pl = playerMap.get(own.ownerId);
        return `${tid}:${own.ownerId}:${pl?.color || ''}:${pl?.equipped.token || ''}:${pl?.name || ''}:${own.houses}:${own.mortgaged ? 1 : 0}`;
      })
      .join('|');
  }, [gameState.ownership, gameState.players]);

  const activePlayer = gameState.players[gameState.currentPlayerIndex];
  const activeDiceSkin = activePlayer?.equipped.dice || 'dice_ivory';
  const lastDie1 = gameState.lastDice?.[0] ?? 5;
  const lastDie2 = gameState.lastDice?.[1] ?? 6;
  const latestLog = gameState.logs[0];

  // Mutable scene handles created once on mount
  const sceneCtxRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    isSoftwareGl: boolean;
    maxAnisotropy: number;
    viewportSize: { w: number; h: number };
    bgGroup: THREE.Group;
    bgHandle: Background3DHandle | null;
    boardGroup: THREE.Group;
    tileMeshes: Map<number, THREE.Mesh>;
    ownerBadgesGroup: THREE.Group;
    tokensGroup: THREE.Group;
    tokenObjects: Map<
      string,
      TokenEntry
    >;
    buildingsGroup: THREE.Group;
    fx: BoardFxLayer;
    turnMarker: ActiveTurnMarker;
    diceGroup: THREE.Group;
    dicePadRing: THREE.Mesh;
    diceHitProxy: THREE.Mesh;
    diceGlowLight: THREE.PointLight;
    d1Aura: THREE.Sprite;
    d2Aura: THREE.Sprite;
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
    rig: LightRig;
    /** The house board: a real thing on a table, so nothing on it glows. */
    plain: boolean;
    /** Frame, middle and monument: rebuilt only when the board itself changes. */
    assembly: { key: string; group: THREE.Group } | null;
    tableMat: THREE.MeshStandardMaterial;
    requestRender: () => void;
    cameraGoalPos: THREE.Vector3 | null;
    cameraGoalTarget: THREE.Vector3 | null;
  } | null>(null);

  /** The house board has printed cells: no city photos to download for it. */
  const printedBoard = (getShopItemById(boardSkinId)?.board3D ?? DEFAULT_3D_THEME).sculpture === 'table';

  // Preload all city photo atlases once
  useEffect(() => {
    if (printedBoard) return;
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
  }, [printedBoard]);

  // Mount Three.js scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(container.clientWidth, 280);
    const height = Math.max(container.clientHeight, 260);
    const aspect = width / height;
    const initialPose = compute3DCameraPreset(aspect, 'overview');

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060C1A');
    scene.fog = new THREE.Fog('#071126', 30, 70);

    const camera = new THREE.PerspectiveCamera(initialPose.fov, aspect, 0.5, 140);
    camera.position.set(...initialPose.position);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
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

    let restoreTimer: number | null = null;
    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      setContextLost(true);
      // The browser does not always give the context back by itself: ask for it
      if (restoreTimer) clearTimeout(restoreTimer);
      restoreTimer = window.setTimeout(() => {
        try {
          renderer.forceContextRestore();
        } catch {
          /* extension missing: the overlay stays */
        }
      }, 1200);
    };
    const handleContextRestored = () => {
      if (restoreTimer) clearTimeout(restoreTimer);
      setContextLost(false);
      sceneCtxRef.current?.requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // PMREM RoomEnvironment for crisp metallic/clearcoat highlights on 3D figurines, dice & boards
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // Balanced, luminous studio + background-tinted lighting rig for crisp mobile readability
    const hemi = new THREE.HemisphereLight('#E6F0FF', '#1E293B', 0.96);
    scene.add(hemi);

    const dirKey = new THREE.DirectionalLight('#FFF8EC', 1.52);
    dirKey.position.set(14, 24, -9);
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

    const fillDir = new THREE.DirectionalLight('#60A5FA', 0.78);
    fillDir.position.set(-14, 14, 14);
    scene.add(fillDir);

    const rimDir = new THREE.DirectionalLight('#00F0FF', 0.78);
    rimDir.position.set(0, 14, -18);
    scene.add(rimDir);

    // Tight local accent on the centerpiece monument & dice tray
    const centerLight = new THREE.PointLight('#00F0FF', 1.25, 11, 2);
    centerLight.position.set(0, 3.0, 0.2);
    scene.add(centerLight);

    // Wide themed tabletop surface underneath board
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
    const ownerBadgesGroup = new THREE.Group();
    const tokensGroup = new THREE.Group();
    const buildingsGroup = new THREE.Group();
    const diceGroup = new THREE.Group();
    scene.add(bgGroup);
    scene.add(boardGroup);
    scene.add(buildingsGroup);
    scene.add(ownerBadgesGroup);
    scene.add(tokensGroup);
    scene.add(diceGroup);
    const fx = new BoardFxLayer();
    scene.add(fx.group);
    const turnMarker = new ActiveTurnMarker();
    scene.add(turnMarker.group);

    // Glowing interactive pad beneath the 3D dice on the inner court
    const dicePadRing = new THREE.Mesh(
      new THREE.RingGeometry(1.42, 1.7, 36),
      new THREE.MeshBasicMaterial({
        color: '#00F0FF',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      })
    );
    dicePadRing.rotation.x = -Math.PI / 2;
    dicePadRing.scale.set(1.38, 0.82, 1);
    dicePadRing.position.set(0, 0.175, 2.24);
    scene.add(dicePadRing);

    // Additive glowing halos & local spotlight on 3D dice when it's player's turn to roll
    const diceGlowTex = createDiceGlowTexture();
    diceGlowTex.userData.sharedTexture = true;
    const d1Aura = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: diceGlowTex,
        color: '#00F0FF',
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      })
    );
    d1Aura.position.set(-0.96, 0.56, 2.24);
    d1Aura.scale.set(2.2, 2.2, 1);
    d1Aura.renderOrder = 3;
    d1Aura.visible = false;
    scene.add(d1Aura);

    const d2Aura = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: diceGlowTex,
        color: '#00F0FF',
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      })
    );
    d2Aura.position.set(0.96, 0.56, 2.24);
    d2Aura.scale.set(2.2, 2.2, 1);
    d2Aura.renderOrder = 3;
    d2Aura.visible = false;
    scene.add(d2Aura);

    const diceGlowLight = new THREE.PointLight('#00F0FF', 0, 6.2, 1.4);
    diceGlowLight.position.set(0, 1.72, 2.24);
    scene.add(diceGlowLight);

    // Generous invisible raycast proxy wrapping both 3D dice for reliable tap-to-roll
    const diceHitProxy = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 1.65, 2.05),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    diceHitProxy.position.set(0, 0.68, 2.24);
    diceHitProxy.userData = { isDiceHit: true };
    scene.add(diceHitProxy);

    // Selected tile glowing outline frame
    const hlGeo = new THREE.RingGeometry(0.6, 0.74, 4);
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
    controls.maxDistance = 44;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI / 2.25;
    controls.target.set(...initialPose.target);
    controls.update();

    const gl = renderer.getContext();
    let framePending = false;
    let rafId = 0;
    let disposed = false;
    let lastClock = performance.now();
    let elapsed = 0;
    const particleDummy = new THREE.Object3D();
    const scratchLogProj = new THREE.Vector3();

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
      viewportSize: { w: width, h: height },
      bgGroup,
      bgHandle: null as Background3DHandle | null,
      boardGroup,
      tileMeshes: new Map<number, THREE.Mesh>(),
      ownerBadgesGroup,
      tokensGroup,
      tokenObjects: new Map<
        string,
        TokenEntry
      >(),
      buildingsGroup,
      fx,
      turnMarker,
      diceGroup,
      dicePadRing,
      diceHitProxy,
      diceGlowLight,
      d1Aura,
      d2Aura,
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
      rig: { hemi, key: dirKey, rim: rimDir, fill: fillDir, shadowSize: isSoftwareGl ? 0 : Math.min(window.innerWidth, window.innerHeight) < 600 ? 1024 : 2048 } satisfies LightRig,
      plain: false,
      assembly: null as { key: string; group: THREE.Group } | null,
      tableMat,
      cameraGoalPos: null as THREE.Vector3 | null,
      cameraGoalTarget: null as THREE.Vector3 | null,
      requestRender: () => {},
    };

    const syncProjectedOverlays = () => {
      const { w, h } = ctxObj.viewportSize;
      if (w <= 0 || h <= 0) return;

      // Project clickable Chronicle plaque inside the lower inner court below the 3D dice
      const chronBtn = chronicleOverlayRef.current;
      if (chronBtn) {
        scratchLogProj.set(0, 0.22, 3.72).project(camera);
        if (scratchLogProj.z >= -1 && scratchLogProj.z <= 1) {
          const rawX = (scratchLogProj.x * 0.5 + 0.5) * w;
          const rawY = (-scratchLogProj.y * 0.5 + 0.5) * h;
          const cx = Math.max(w * 0.28, Math.min(w * 0.72, rawX));
          const minTop = h * 0.56;
          const maxTop = Math.max(minTop, h - 98);
          const topY = Math.max(minTop, Math.min(maxTop, rawY));
          chronBtn.style.left = `${cx}px`;
          chronBtn.style.top = `${topY}px`;
          chronBtn.style.opacity = '1';
        } else {
          chronBtn.style.opacity = '0';
        }
      }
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
          const speed = isShortStep ? HOP_STEPS_PER_SEC : 2.6;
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
          } else if (!isSoftwareGl) {
            // Final landing: squash the token and ripple the tile
            entry.landAt = now;
            ctxObj.fx.add(
              createRingBurst(entry.color, entry.group.position, { maxRadius: 0.75, duration: 0.55, thickness: 0.2 }),
              0,
              now
            );
            needsMoreFrames = true;
          }
        }
        // Landing squash & stretch
        const sinceLand = entry.landAt ? (now - entry.landAt) / 1000 : 1;
        if (sinceLand < 0.32) {
          const p = sinceLand / 0.32;
          const squash = Math.sin(p * Math.PI) * Math.exp(-p * 1.5);
          entry.group.scale.set(
            entry.baseScale * (1 + squash * 0.14),
            entry.baseScale * (1 - squash * 0.2),
            entry.baseScale * (1 + squash * 0.14)
          );
          needsMoreFrames = true;
        } else if (entry.group.scale.y !== entry.baseScale) {
          entry.group.scale.setScalar(entry.baseScale);
          entry.landAt = 0;
        }
      }

      // Short-lived effects (money popups, bursts, pop-ins) and the turn marker
      if (ctxObj.fx.update(now)) needsMoreFrames = true;
      {
        const gs = gameStateRef.current;
        const active = gs.phase === 'game_over' ? null : gs.players[gs.currentPlayerIndex];
        const activeEntry = active ? ctxObj.tokenObjects.get(active.id) : undefined;
        if (active && activeEntry) ctxObj.turnMarker.setColor(active.color, ctxObj.plain);
        ctxObj.turnMarker.update(
          elapsed,
          activeEntry ? activeEntry.group.position : null,
          0.62 * (activeEntry?.baseScale ?? 1),
          !isSoftwareGl
        );
      }

      // 2. Live 3D engraved dice tumbling & settling right inside the 3D board court
      if (ctxObj.boardDice) {
        const bd = ctxObj.boardDice;
        if (rollingRef.current) {
          bd.d1.rotation.x += dt * 13.5;
          bd.d1.rotation.y += dt * 10.5;
          bd.d1.position.y = 0.62 + Math.abs(Math.sin(elapsed * 15)) * 0.92;
          bd.d2.rotation.x -= dt * 11.8;
          bd.d2.rotation.z += dt * 13.2;
          bd.d2.position.y = 0.62 + Math.abs(Math.cos(elapsed * 14)) * 0.92;
          bd.settleProgress = 0;
          needsMoreFrames = true;
        } else if (bd.settleProgress < 1) {
          bd.settleProgress = Math.min(1, bd.settleProgress + (isSoftwareGl ? 1 : dt * 4.5));
          bd.d1.quaternion.slerp(bd.q1, bd.settleProgress);
          bd.d2.quaternion.slerp(bd.q2, bd.settleProgress);
          const restY = ctxObj.plain ? 0.68 : 0.56; // on the cloth, not sunk into it
          bd.d1.position.y = THREE.MathUtils.lerp(bd.d1.position.y, restY, bd.settleProgress);
          bd.d2.position.y = THREE.MathUtils.lerp(bd.d2.position.y, restY, bd.settleProgress);
          if (bd.settleProgress < 1) needsMoreFrames = true;
        }
      }

      // Make 3D dice unmistakably glow & pulse when it is the player's turn to roll
      const padMat = ctxObj.dicePadRing.material as THREE.MeshBasicMaterial;
      const a1Mat = ctxObj.d1Aura.material as THREE.SpriteMaterial;
      const a2Mat = ctxObj.d2Aura.material as THREE.SpriteMaterial;
      if (ctxObj.boardDice) {
        ctxObj.d1Aura.position.copy(ctxObj.boardDice.d1.position);
        ctxObj.d2Aura.position.copy(ctxObj.boardDice.d2.position);
      }

      if (ctxObj.plain) {
        // a brass ring on the cloth breathes under dice that wait for a tap, nothing else
        const waiting = canRollRef.current && !rollingRef.current;
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.4);
        padMat.opacity = waiting ? 0.45 + pulse * 0.5 : 0;
        ctxObj.diceGlowLight.intensity = 0;
        ctxObj.d1Aura.visible = false;
        ctxObj.d2Aura.visible = false;
        if (ctxObj.boardDice) {
          const s = waiting ? 1 + 0.05 * pulse : 1;
          ctxObj.boardDice.d1.scale.setScalar(s);
          ctxObj.boardDice.d2.scale.setScalar(s);
        }
      } else if (canRollRef.current && !rollingRef.current) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.2);
        padMat.opacity = 0.56 + pulse * 0.4;
        ctxObj.diceGlowLight.intensity = 2.6 + pulse * 2.2;
        const auraScale = 2.15 + pulse * 0.42;
        const auraOpacity = 0.58 + pulse * 0.34;
        ctxObj.d1Aura.visible = true;
        ctxObj.d2Aura.visible = true;
        ctxObj.d1Aura.scale.set(auraScale, auraScale, 1);
        ctxObj.d2Aura.scale.set(auraScale, auraScale, 1);
        a1Mat.opacity = auraOpacity;
        a2Mat.opacity = auraOpacity;
        if (ctxObj.boardDice) {
          const s = 1 + 0.055 * pulse;
          ctxObj.boardDice.d1.scale.setScalar(s);
          ctxObj.boardDice.d2.scale.setScalar(s);
        }
      } else if (rollingRef.current) {
        padMat.opacity = 0.92;
        ctxObj.diceGlowLight.intensity = 3.2;
        ctxObj.d1Aura.visible = true;
        ctxObj.d2Aura.visible = true;
        ctxObj.d1Aura.scale.set(2.1, 2.1, 1);
        ctxObj.d2Aura.scale.set(2.1, 2.1, 1);
        a1Mat.opacity = 0.65;
        a2Mat.opacity = 0.65;
        if (ctxObj.boardDice) {
          ctxObj.boardDice.d1.scale.setScalar(1);
          ctxObj.boardDice.d2.scale.setScalar(1);
        }
      } else {
        padMat.opacity = 0.18;
        ctxObj.diceGlowLight.intensity = 0;
        ctxObj.d1Aura.visible = false;
        ctxObj.d2Aura.visible = false;
        if (ctxObj.boardDice) {
          ctxObj.boardDice.d1.scale.setScalar(1);
          ctxObj.boardDice.d2.scale.setScalar(1);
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
      syncProjectedOverlays();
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

    // Raycast click/tap on 3D dice FIRST (for tap-to-roll) and then on 3D tiles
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
      if (dist > 8) return;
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

      // 1. Check 3D dice hit proxy & dice meshes first
      const diceTargets: THREE.Object3D[] = [ctxObj.diceHitProxy];
      if (ctxObj.boardDice) {
        diceTargets.push(ctxObj.boardDice.d1, ctxObj.boardDice.d2);
      }
      const diceHits = raycaster.intersectObjects(diceTargets, false);
      if (diceHits.length > 0) {
        if (canRollRef.current && !rollingRef.current && onRollRef.current) {
          onRollRef.current();
        }
        return;
      }

      // 2. Otherwise inspect tapped city tile
      const meshes = Array.from(ctxObj.tileMeshes.values());
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const hitTileId = hits[0].object.userData?.tileId;
        if (typeof hitTileId === 'number') {
          onSelectTileRef.current(hitTileId);
        }
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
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

      if (canRollRef.current && !rollingRef.current) {
        const diceTargets: THREE.Object3D[] = [ctxObj.diceHitProxy];
        if (ctxObj.boardDice) {
          diceTargets.push(ctxObj.boardDice.d1, ctxObj.boardDice.d2);
        }
        if (raycaster.intersectObjects(diceTargets, false).length > 0) {
          renderer.domElement.style.cursor = 'pointer';
          return;
        }
      }

      const meshes = Array.from(ctxObj.tileMeshes.values());
      if (raycaster.intersectObjects(meshes, false).length > 0) {
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
      renderer.domElement.style.cursor = 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 280);
        const h = Math.max(Math.floor(entry.contentRect.height), 260);
        ctxObj.viewportSize = { w, h };
        const nextAspect = w / h;
        const pose = compute3DCameraPreset(
          nextAspect,
          cameraPresetRef.current === 'top' ? 'top' : 'overview'
        );
        camera.aspect = nextAspect;
        camera.fov = pose.fov;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (cameraPresetRef.current === 'overview' || cameraPresetRef.current === 'top') {
          camera.position.set(...pose.position);
          controls.target.set(...pose.target);
          controls.update();
        }
        // setSize clears the canvas: draw at once so a resize never leaves the board black
        try {
          renderer.render(scene, camera);
        } catch {
          /* context may be lost; the watchdog below restores it */
        }
        requestRender();
      }
    });
    ro.observe(container);

    requestRender();

    return () => {
      disposed = true;
      fx.clear();
      turnMarker.dispose();
      if (rafId) cancelAnimationFrame(rafId);
      if (gpuIdleTimer) clearInterval(gpuIdleTimer);
      ro.disconnect();
      controls.removeEventListener('change', onControlChange);
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      if (restoreTimer) clearTimeout(restoreTimer);
      controls.dispose();
      envTarget.dispose();
      diceGlowTex.dispose();
      for (const tex of ownerCrestTexturesRef.current) {
        tex.dispose();
      }
      ownerCrestTexturesRef.current = [];
      for (const face of cellFacesRef.current.values()) face.tex.dispose();
      cellFacesRef.current.clear();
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
      ctx.rig,
      backgroundSkinId,
      ctx.maxAnisotropy,
      disposeObject3D,
      printedBoard
    );
    ctx.requestRender();
  }, [backgroundSkinId, printedBoard, photosReady]);

  // Rebuild photo-faithful themed 3D board assembly, 40 tiles, owner crest sprites & buildings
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

    const plain = printedBoard;
    ctx.plain = plain;
    ctx.centerLight.intensity = plain ? 0 : 1.25;
    (ctx.highlightMesh.material as THREE.MeshBasicMaterial).color.set(plain ? '#EBCB84' : '#FACC15');
    ctx.centerLight.color.set(accentHex);
    (ctx.dicePadRing.material as THREE.MeshBasicMaterial).color.set(accentHex);
    ctx.diceGlowLight.color.set(accentHex);
    (ctx.d1Aura.material as THREE.SpriteMaterial).color.set(accentHex);
    (ctx.d2Aura.material as THREE.SpriteMaterial).color.set(accentHex);

    // Cleanly dispose previous board meshes, owner crest sprites & textures
    const assemblyKey = [boardSkinId, uiThemeId, gameState.editionId, atlasVersion, photosReady].join('|');
    const keptAssembly = ctx.assembly?.key === assemblyKey ? ctx.assembly.group : null;
    if (keptAssembly) ctx.boardGroup.remove(keptAssembly);
    disposeObject3D(ctx.boardGroup);
    ctx.boardGroup.clear();
    ctx.tileMeshes.clear();

    disposeObject3D(ctx.ownerBadgesGroup);
    ctx.ownerBadgesGroup.clear();
    for (const tex of ownerCrestTexturesRef.current) {
      tex.dispose();
    }
    ownerCrestTexturesRef.current = [];

    // 1. Photo-faithful themed board slab, outer frame trim, textured court & centerpiece landmark
    const assembly =
      keptAssembly ?? buildThemedBoardAssembly(theme, accentHex, secondaryHex, ctx.maxAnisotropy, edition.name);
    ctx.assembly = { key: assemblyKey, group: assembly };
    ctx.boardGroup.add(assembly);

    // 2. Edition plaque positioned cleanly behind centerpiece landmark so Chronicle & dice stay unobstructed
    // (the house board has the name printed on its cloth)
    if (!plain && !keptAssembly) {
      const logoPlane = createCenterLogoPlane(
        edition.name,
        edition.tagline,
        accentHex,
        edition.currencySymbol,
        ctx.maxAnisotropy,
        GAME_NAME,
        `${uiTheme.surfaceHex}E8`
      );
      logoPlane.position.set(0, 0.175, -3.25);
      logoPlane.scale.set(0.80, 0.68, 1);
      assembly.add(logoPlane);
    }

    // 3. Build 1 cached owner crest CanvasTexture per player who owns at least 1 property
    const ownerTexByPlayerId = new Map<string, THREE.CanvasTexture>();
    for (const p of plain ? [] : gameState.players) {
      const tex = createOwnerCrestTexture(
        p.equipped.token,
        p.color,
        p.name,
        ctx.maxAnisotropy
      );
      tex.userData.sharedTexture = true;
      ownerTexByPlayerId.set(p.id, tex);
      ownerCrestTexturesRef.current.push(tex);
    }

    // 4. Build all 40 raised 3D city tiles + camera-facing Owner Crest Sprites above owned tiles
    const isLightBoard =
      theme.sculpture === 'bank_dome' ||
      theme.sculpture === 'compass' ||
      theme.sculpture === 'spire';
    const tileSideMat = new THREE.MeshStandardMaterial({
      color: plain ? '#E4D3B2' : isLightBoard ? '#CBD5E1' : '#1E293B',
      roughness: 0.7,
      metalness: plain ? 0 : 0.18,
    });
    // printed cells lie edge to edge, the others are raised plates with gaps
    const tileSide = plain ? TILE_PITCH - 0.012 : TILE_SIZE;
    const tileGeo = new THREE.BoxGeometry(tileSide, 0.16, tileSide);
    // Owned tiles: glowing side walls + neon underglow in the owner's colour
    const ownerSideMats = new Map<string, THREE.MeshStandardMaterial>();
    const ownerSideMat = (hex: string, mortgaged: boolean) => {
      const key = `${hex}|${mortgaged ? 1 : 0}`;
      let m = ownerSideMats.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: mortgaged ? 0.12 : 0.75,
          roughness: 0.4,
          metalness: 0.3,
        });
        ownerSideMats.set(key, m);
      }
      return m;
    };
    const ownerBandGeo = new THREE.BoxGeometry(TILE_SIZE * 0.96, 0.05, 0.12);
    const glowGeo = new THREE.PlaneGeometry(TILE_SIZE + 0.22, TILE_SIZE + 0.22);
    glowGeo.rotateX(-Math.PI / 2);

    for (const tile of tiles) {
      const own = gameState.ownership[tile.id];
      const owner = own ? gameState.players.find((p) => p.id === own.ownerId) : null;
      const faceKey = [
        boardSkinId,
        gameState.editionId,
        gameState.currencySymbol,
        atlasVersion,
        owner?.color,
        own?.houses,
        own?.mortgaged,
      ].join('|');
      let face = cellFacesRef.current.get(tile.id);
      if (face?.key !== faceKey) {
        face?.tex.dispose();
        const tex = createTileFaceTexture(
          tile,
          theme,
          owner ? owner.color : null,
          own?.houses ?? 0,
          own?.mortgaged ?? false,
          atlasCacheRef.current,
          gameState.currencySymbol,
          ctx.maxAnisotropy
        );
        tex.userData.sharedTexture = true; // disposed here and on unmount, not with the meshes
        face = { key: faceKey, tex };
        cellFacesRef.current.set(tile.id, face);
      }
      const topTex = face.tex;

      const topMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: topTex,
        emissive: '#FFFFFF',
        emissiveMap: topTex,
        emissiveIntensity: plain ? 0.05 : isLightBoard ? 0.30 : 0.44,
        roughness: plain ? 0.62 : 0.94,
        metalness: 0.0,
        envMapIntensity: 0.04,
      });

      const sideMat = owner && !plain ? ownerSideMat(owner.color, !!own?.mortgaged) : tileSideMat;
      const materials = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];

      const mesh = new THREE.Mesh(tileGeo, materials);
      const center = getTileWorldCenter(tile);
      // Owned tiles sit a touch higher, so they read as "claimed"
      mesh.position.set(center.x, BOARD_TOP_Y - 0.08 + (owner && !own?.mortgaged && !plain ? 0.03 : 0), center.z);
      if (owner && !own?.mortgaged && !plain) {
        const glow = new THREE.Mesh(
          glowGeo,
          new THREE.MeshBasicMaterial({
            color: owner.color,
            transparent: true,
            opacity: 0.32,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          })
        );
        glow.position.set(center.x, BOARD_TOP_Y - 0.135, center.z);
        glow.renderOrder = 1;
        ctx.boardGroup.add(glow);
      }
      mesh.receiveShadow = true;
      mesh.userData = { tileId: tile.id };
      ctx.boardGroup.add(mesh);
      ctx.tileMeshes.set(tile.id, mesh);

      // Solid owner-colour band along the tile's inner edge: ownership reads at a glance
      if (owner) {
        const band = plain ? ownerStrip(own?.mortgaged ? '#8B7A66' : owner.color, TILE_PITCH * 0.92) : new THREE.Mesh(
          ownerBandGeo,
          new THREE.MeshStandardMaterial({
            color: own?.mortgaged ? '#475569' : owner.color,
            emissive: own?.mortgaged ? '#000000' : owner.color,
            emissiveIntensity: 0.85,
            roughness: 0.4,
          })
        );
        // just inside the board, next to the tile: covers neither the colour group nor the price
        const inset = TILE_SIZE / 2 + 0.11;
        let bx = center.x;
        let bz = center.z;
        if (tile.side === 'bottom') bz -= inset;
        else if (tile.side === 'top') bz += inset;
        else if (tile.side === 'left') bx += inset;
        else if (tile.side === 'right') bx -= inset;
        if (tile.side === 'left' || tile.side === 'right') band.rotation.y = Math.PI / 2;
        band.position.set(bx, BOARD_TOP_Y - 0.05, bz);
        band.userData = { tileId: tile.id };
        ctx.boardGroup.add(band);
      }

      // Floating camera-facing Owner Crest Sprite placed on the inner board-facing rim of each bought property
      if (owner) {
        const crestTex = ownerTexByPlayerId.get(owner.id);
        if (crestTex) {
          const spriteMat = new THREE.SpriteMaterial({
            map: crestTex,
            transparent: true,
            depthWrite: false,
            toneMapped: false,
          });
          const sprite = new THREE.Sprite(spriteMat);
          let ox = center.x;
          let oz = center.z;
          if (tile.side === 'bottom') {
            oz = center.z - 0.96;
          } else if (tile.side === 'top') {
            oz = center.z + 0.96;
          } else if (tile.side === 'left') {
            ox = center.x + 0.96;
          } else if (tile.side === 'right') {
            ox = center.x - 0.96;
          }
          sprite.position.set(ox, BOARD_TOP_Y + 0.34, oz);
          sprite.scale.set(0.6, 0.6, 1);
          sprite.renderOrder = 4;
          ctx.ownerBadgesGroup.add(sprite);
        }
      }
    }

    // 5. Rebuild 3D houses & hotels on owned tiles with proper disposal
    disposeObject3D(ctx.buildingsGroup);
    ctx.buildingsGroup.clear();
    const prevHouses = prevHousesRef.current;
    const nextHouses = new Map<number, number>();
    for (const [tileIdStr, own] of Object.entries(gameState.ownership)) {
      nextHouses.set(Number(tileIdStr), own.houses);
      if (own.houses <= 0) continue;
      const tile = tiles[Number(tileIdStr)];
      if (!tile) continue;
      const center = getTileWorldCenter(tile);
      const isHotel = own.houses >= 5;
      const count = isHotel ? 1 : own.houses;
      const ownerColor = gameState.players.find((pl) => pl.id === own.ownerId)?.color;
      const before = prevHouses?.get(tile.id) ?? 0;
      // Houses face the street (outwards), like a real board
      const facing =
        tile.side === 'bottom' ? 0 : tile.side === 'top' ? Math.PI : tile.side === 'left' ? -Math.PI / 2 : Math.PI / 2;

      for (let i = 0; i < count; i++) {
        const bldg = build3DBuilding(isHotel, ownerColor, plain);
        // Big enough to read from the overview camera
        const targetScale = isHotel ? 1.35 : 1.32;
        bldg.scale.setScalar(targetScale);
        bldg.rotation.y = plain ? 0 : facing;
        const isNew = prevHouses !== null && (isHotel ? before < 5 : i >= before || before >= 5);
        const spread = (i - (count - 1) / 2) * 0.3;
        let bx = center.x;
        let bz = center.z;
        if (plain) {
          // every printed cell has its colour band at the far edge: houses stand on it
          bx += spread;
          bz -= 0.53;
        } else if (tile.side === 'bottom') {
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
        if (isNew && !ctx.isSoftwareGl) {
          ctx.fx.add(createPopIn(bldg, targetScale), i * 0.08);
          ctx.fx.add(createSparkles(ownerColor ?? '#FACC15', bldg.position, 14), i * 0.08);
        }
      }
    }
    prevHousesRef.current = nextHouses;

    ctx.requestRender();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardSkinId, uiThemeId, gameState.editionId, ownershipSignature, gameState.currencySymbol, atlasVersion, photosReady]);

  // Sync live 3D engraved dice sitting on the board's inner court
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    const q1 = getDieQuaternionForValue(lastDie1, 0.34);
    const q2 = getDieQuaternionForValue(lastDie2, -0.28);

    if (!ctx.boardDice || ctx.boardDice.skinId !== activeDiceSkin) {
      disposeObject3D(ctx.diceGroup);
      ctx.diceGroup.clear();
      const d1 = build3DDie(activeDiceSkin, 0.84, ctx.maxAnisotropy);
      const restY = ctx.plain ? 0.68 : 0.56;
      d1.position.set(-0.96, restY, 2.24);
      d1.quaternion.copy(q1);
      ctx.diceGroup.add(d1);

      const d2 = build3DDie(activeDiceSkin, 0.84, ctx.maxAnisotropy);
      d2.position.set(0.96, restY, 2.24);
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
  }, [activeDiceSkin, lastDie1, lastDie2, rollingAnim, boardSkinId]);

  useEffect(() => {
    sceneCtxRef.current?.requestRender();
  }, [canRollDice, gameState.turnNumber, gameState.logs, gameState.lastCard]);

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

      const baseScale = tokenScaleForCount(list.length);
      let entry = ctx.tokenObjects.get(p.id);
      if (!entry || entry.tokenId !== p.equipped.token) {
        if (entry) {
          ctx.tokensGroup.remove(entry.group);
          disposeObject3D(entry.group);
        }
        const tokenGroup = build3DToken(p.equipped.token, p.color);
        tokenGroup.scale.setScalar(baseScale);
        tokenGroup.position.copy(targetPos);
        ctx.tokensGroup.add(tokenGroup);
        entry = {
          group: tokenGroup,
          tokenId: p.equipped.token,
          color: p.color,
          baseScale,
          landAt: 0,
          currentTile: p.position,
          fromPos: targetPos.clone(),
          toPos: targetPos.clone(),
          hopQueue: [],
          hopStepIdx: 0,
          hopProgress: 1,
        };
        ctx.tokenObjects.set(p.id, entry);
      } else if (entry.currentTile !== p.position) {
        entry.baseScale = baseScale;
        entry.color = p.color;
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
        entry.baseScale = baseScale;
        entry.fromPos.copy(entry.group.position);
        entry.toPos.copy(targetPos);
        entry.hopProgress = 0.4;
      } else {
        entry.baseScale = baseScale;
      }
      // Tokens look ahead along the direction of travel (profile view from the camera)
      entry.group.rotation.y = travelFacing(tile);
    }

    // Floating +/- money numbers over each token whose balance changed
    const prevMoney = prevMoneyRef.current;
    const nextMoney = new Map<string, number>();
    for (const p of gameState.players) nextMoney.set(p.id, p.money);
    if (prevMoney && !ctx.isSoftwareGl) {
      const stacked = new Map<string, number>();
      for (const p of alivePlayers) {
        const before = prevMoney.get(p.id);
        if (before === undefined || before === p.money) continue;
        const entry = ctx.tokenObjects.get(p.id);
        if (!entry) continue;
        const delay = remainingHopSec(entry) + (stacked.get(p.id) ?? 0);
        stacked.set(p.id, (stacked.get(p.id) ?? 0) + 0.25);
        ctx.fx.add(
          createMoneyPopup(p.money - before, gameState.currencySymbol || 'M', entry.toPos),
          delay
        );
      }
    }
    prevMoneyRef.current = nextMoney;

    if (cameraPresetRef.current === 'follow') {
      const active = gameState.players[gameState.currentPlayerIndex];
      if (active?.isBot) {
        // Bots' turns: the whole board; a person's turn: the close-up on their token
        const pose = compute3DCameraPreset(ctx.camera.aspect, 'overview');
        ctx.cameraGoalPos = new THREE.Vector3(...pose.position);
        ctx.cameraGoalTarget = new THREE.Vector3(...pose.target);
      } else if (active) {
        const tile = tiles[active.position] ?? tiles[0];
        const pose = followCameraPose(getTileWorldCenter(tile), ctx.camera.aspect);
        ctx.cameraGoalTarget = pose.target;
        ctx.cameraGoalPos = pose.position;
      }
    }

    ctx.requestRender();
  }, [gameState.players, gameState.currentPlayerIndex, gameState.editionId]);

  // Purchase bursts: ring + sparkles in the new owner's colour when a city changes hands
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    const tiles = getBoardTiles(gameState.editionId);
    const prev = prevOwnersRef.current;
    const next = new Map<number, string>();
    for (const [tileIdStr, own] of Object.entries(gameState.ownership)) {
      next.set(Number(tileIdStr), own.ownerId);
    }
    if (prev && !ctx.isSoftwareGl) {
      for (const [tileId, ownerId] of next) {
        if (prev.get(tileId) === ownerId) continue;
        const tile = tiles[tileId];
        const owner = gameState.players.find((p) => p.id === ownerId);
        if (!tile || !owner) continue;
        const c = getTileWorldCenter(tile);
        const pos = new THREE.Vector3(c.x, BOARD_TOP_Y, c.z);
        const delay = remainingHopSec(ctx.tokenObjects.get(ownerId));
        ctx.fx.add(createRingBurst(owner.color, pos, { maxRadius: 1.25, duration: 0.95 }), delay);
        ctx.fx.add(createRingBurst('#FFFFFF', pos, { maxRadius: 0.9, duration: 0.7, thickness: 0.06 }), delay + 0.12);
        ctx.fx.add(createSparkles(owner.color, pos, 20), delay);
        ctx.fx.add(createTextStamp('КУПЛЕНО', owner.color, pos), delay + 0.05);
      }
    }
    prevOwnersRef.current = next;
    ctx.requestRender();
  }, [gameState.ownership, gameState.players, gameState.editionId]);

  // Highlight selected tile
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    const tiles = getBoardTiles(gameState.editionId);
    // The street being offered for sale is highlighted too, so the buyer sees it
    const hlId =
      selectedTileId ?? (gameState.phase === 'awaiting_buy' ? gameState.pendingTileId : null);
    if (hlId !== null && tiles[hlId]) {
      const c = getTileWorldCenter(tiles[hlId]);
      ctx.highlightMesh.position.set(c.x, BOARD_TOP_Y + 0.025, c.z);
      ctx.highlightMesh.visible = true;
    } else {
      ctx.highlightMesh.visible = false;
    }
    ctx.requestRender();
  }, [selectedTileId, gameState.editionId, gameState.phase, gameState.pendingTileId]);

  const applyCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    const tiles = getBoardTiles(gameStateRef.current.editionId);
    if (preset === 'overview' || preset === 'top') {
      const pose = compute3DCameraPreset(ctx.camera.aspect, preset);
      if (ctx.camera.fov !== pose.fov) {
        ctx.camera.fov = pose.fov;
        ctx.camera.updateProjectionMatrix();
      }
      ctx.cameraGoalPos = new THREE.Vector3(...pose.position);
      ctx.cameraGoalTarget = new THREE.Vector3(...pose.target);
    } else {
      const active = gameStateRef.current.players[gameStateRef.current.currentPlayerIndex];
      const tile = tiles[active?.position ?? 0] ?? tiles[0];
      const pose = followCameraPose(getTileWorldCenter(tile), ctx.camera.aspect);
      ctx.cameraGoalTarget = pose.target;
      ctx.cameraGoalPos = pose.position;
    }
    ctx.requestRender();
  };

  return (
    <div
      data-testid="board-3d-stage"
      data-can-roll={canRollDice ? 'true' : 'false'}
      className="relative w-full h-full min-h-0 theme-surface overflow-hidden shadow-2xl"
    >
      <div ref={mountRef} className="relative z-0 w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center theme-surface-deep text-[13px] p-4 text-center">
          Восстанавливаем 3D-сцену доски...
        </div>
      )}

      {/* Dedicated HUD & In-Board Overlay Layer strictly above WebGL canvas */}
      <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
        {/* Solid (no backdrop-blur over WebGL) camera preset controls */}
        <div className="pointer-events-auto absolute top-2 right-2 flex items-center gap-1 theme-surface p-1 shadow-lg">
          <button
            type="button"
            onClick={() => applyCameraPreset('overview')}
            className={`flex items-center justify-center gap-1 rounded-md min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 px-2 py-1 text-[11px] font-semibold transition whitespace-nowrap shrink-0 ${
              cameraPreset === 'overview'
                ? 'tab-theme-active'
                : 'theme-muted hover:text-white hover:bg-white/10'
            }`}
            title="3D Обзор"
          >
            <Compass className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline [@media(max-height:520px)]:hidden">Обзор</span>
          </button>
          <button
            type="button"
            onClick={() => applyCameraPreset('follow')}
            className={`flex items-center justify-center gap-1 rounded-md min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 px-2 py-1 text-[11px] font-semibold transition whitespace-nowrap shrink-0 ${
              cameraPreset === 'follow'
                ? 'tab-theme-active'
                : 'theme-muted hover:text-white hover:bg-white/10'
            }`}
            title="Камера за игроком"
          >
            <LocateFixed className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline [@media(max-height:520px)]:hidden">Игрок</span>
          </button>
          <button
            type="button"
            onClick={() => applyCameraPreset('top')}
            className={`flex items-center justify-center gap-1 rounded-md min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 px-2 py-1 text-[11px] font-semibold transition whitespace-nowrap shrink-0 ${
              cameraPreset === 'top'
                ? 'tab-theme-active'
                : 'theme-muted hover:text-white hover:bg-white/10'
            }`}
            title="Вид сверху"
          >
            <Eye className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline [@media(max-height:520px)]:hidden">Сверху</span>
          </button>
        </div>

        {/* Clickable Chronicle text inside 3D board center (opens Chronicle drawer/tab!) */}
        {onOpenChronicle && (
          <div
            ref={chronicleOverlayRef}
            style={{ left: '50%', top: '64%', opacity: 1 }}
            className="pointer-events-auto absolute -translate-x-1/2 w-[56%] max-w-[235px] sm:max-w-[275px] hidden sm:block [@media(max-height:700px)]:hidden"
          >
            <button
              type="button"
              onClick={onOpenChronicle}
              data-testid="board-3d-chronicle-btn"
              aria-label="Открыть хронику партии"
              className="pb-card w-full px-2.5 py-1.5 text-left transition-transform active:scale-[0.98]"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold leading-none">
                <span className="inline-flex items-center gap-1 min-w-0 flex-1">
                  <ScrollText className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {gameState.lastCard
                      ? `${gameState.lastCard.deck === 'chance' ? 'Шанс' : 'Казна'} · ${gameState.lastCard.title}`
                      : `Хроника · Ход ${gameState.turnNumber}`}
                  </span>
                </span>
                <span className="text-[10.5px] text-[var(--pb-card-muted)] shrink-0">Открыть ›</span>
              </div>
              <div className="text-[11.5px] line-clamp-2 leading-tight mt-1">
                {gameState.lastCard
                  ? gameState.lastCard.description
                  : latestLog?.text || 'Нажмите, чтобы открыть хронику партии'}
              </div>
            </button>
          </div>
        )}

        {/* Subtle top-left interaction hint on desktop */}
        <div className="pointer-events-none hidden lg:block absolute top-2 left-2 theme-surface px-2.5 py-1 text-[10px] font-medium theme-muted">
          Нажмите на кубики — бросок · на улицу — карточка
        </div>
      </div>
    </div>
  );
};
