import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Compass, Eye, LocateFixed } from 'lucide-react';
import { compute3DCameraPreset, computeRaycasterNDC } from '../game/boardCamera';
import { boardPhotos, getBoardSkin } from '../game/boardSkins';
import { getBoardTiles, getEdition } from '../game/catalog';
import { TABLE_FONTS, createPrintedTileTexture } from '../game/printedTile';
import { tokenPhotoFile } from './IconsAndSprites';
import type { Mover } from '../game/sceneProps';
import { getTableScene, scenePhotos } from '../game/tableScenes';
import { hasPhotos, loadPhotos } from '../game/tablePhotos';
import { buildTableScene, createLightRig, type LightRig } from '../game/threeBackgroundBuilder';
import { BOARD_TOP_Y, TILE_PITCH, build3DToken, disposeObject3D, getTileWorldCenter } from '../game/threeBoardBuilder';
import { buildHouse, buildTableBoard, cellParts, ownerStrip } from '../game/threeTableBoard';
import { DIE_YAW, handPose, planThrow, throwPose, type DiePose, type ThrowPlan } from '../game/diceThrow';
import { DICE_MS, DICE_SHOWN_MS, stepMs } from '../game/pacing';
import { dicePhotos } from '../game/diceSkins';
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
import type { MonopolyGameState } from '../game/types';
import { soundFX } from '../utils/sound';

interface MonopolyBoard3DProps {
  gameState: MonopolyGameState;
  boardSkinId: string;
  backgroundSkinId?: string;
  rollingAnim?: boolean;
  /** Bots are sped up: figures walk faster. */
  fast?: boolean;
  landscapeRotated?: boolean;
  selectedTileId: number | null;
  onSelectTile: (tileId: number) => void;
  canRollDice?: boolean;
  onRoll?: () => void;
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
  /** The dice land first (time of performance.now()). */
  waitUntil: number;
  /** Seconds per cell. */
  stepSec: number;
  /** Scale for the token, smaller when several tokens share a tile */
  baseScale: number;
  /** performance.now() when the token last landed (squash animation), 0 = none */
  landAt: number;
}

/** Height of a die lying on the cloth. */
const DIE_REST_Y = 0.63;
const DIE_EDGE = 0.84;
const DIE_X = [-0.96, 0.96];
const DIE_Z = 2.24;

/** Both dice in the hand, or on their way once the result is known. */
interface DiceMotion {
  since: number;
  from: THREE.Quaternion[];
  plans: ThrowPlan[] | null;
}

/** From the path of the throw (in edges of the die, see diceThrow) to the board and back. */
function placeDie(die: THREE.Object3D, i: 0 | 1, pose: DiePose): void {
  die.quaternion.copy(pose.q);
  die.position.set(DIE_X[i] + pose.p.x * DIE_EDGE, DIE_REST_Y + (pose.p.y - 0.5) * DIE_EDGE, DIE_Z + pose.p.z * DIE_EDGE);
}
function poseOfDie(die: THREE.Object3D, i: 0 | 1): DiePose {
  const { x, y, z } = die.position;
  return {
    q: die.quaternion.clone(),
    p: new THREE.Vector3((x - DIE_X[i]) / DIE_EDGE, (y - DIE_REST_Y) / DIE_EDGE + 0.5, (z - DIE_Z) / DIE_EDGE),
  };
}

/** Close-up on the dice while they are thrown, for the camera that follows a person. */
const DICE_EYE = { position: new THREE.Vector3(0, 9.5, 10.4), target: new THREE.Vector3(0, 0.3, 3) };

/** Seconds until a token finishes its current hop sequence */
function remainingHopSec(entry: TokenEntry | undefined): number {
  if (!entry || entry.hopProgress >= 1) return 0;
  const wait = Math.max(0, entry.waitUntil - performance.now()) / 1000;
  return wait + (entry.hopQueue.length + (1 - entry.hopProgress)) * entry.stepSec;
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

export const MonopolyBoard3D: React.FC<MonopolyBoard3DProps> = ({
  gameState,
  boardSkinId,
  backgroundSkinId = 'bg_walnut',
  rollingAnim = false,
  fast = false,
  landscapeRotated = false,
  selectedTileId,
  onSelectTile,
  canRollDice = false,
  onRoll,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // On a phone held upright the whole board is too small to read: start
  // with the camera close to the active player instead.
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 && window.innerHeight > window.innerWidth
      ? 'follow'
      : 'overview'
  );
  const skin = getBoardSkin(boardSkinId);
  const tableScene = getTableScene(backgroundSkinId);
  /** Grows when the web fonts arrive: what is printed on canvases is drawn again. */
  const [fontsVersion, setFontsVersion] = useState(0);
  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts) return;
    let cancelled = false;
    // Cyrillic comes in a file of its own: ask for it by a sample
    Promise.all(TABLE_FONTS.map((f) => document.fonts.load(f, 'Квартал 1').catch(() => []))).then(() => {
      if (!cancelled) setFontsVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Pictures of the board and of the table; until they arrive both are drawn in plain colours
  const [, setPhotosVersion] = useState(0);
  const boardReady = hasPhotos(boardPhotos(skin));
  const sceneReady = hasPhotos(scenePhotos(tableScene));
  // the dice of everyone at the table: they change hands with every turn
  const diceKey = [...new Set(gameState.players.map((p) => p.equipped.dice))].join();
  // figures of the owners, printed on their cells
  const figureKey = gameState.players.map((p) => tokenPhotoFile(p.equipped.token, p.color)).join();
  const figuresReady = hasPhotos(figureKey.split(','));
  useEffect(() => {
    let mounted = true;
    const done = () => {
      if (mounted) setPhotosVersion((v) => v + 1);
    };
    if (!boardReady) void loadPhotos(boardPhotos(skin)).then(done);
    if (!sceneReady) void loadPhotos(scenePhotos(tableScene)).then(done);
    const dice = diceKey.split(',').flatMap(dicePhotos);
    if (!hasPhotos(dice)) void loadPhotos(dice).then(done);
    if (!figuresReady) void loadPhotos(figureKey.split(',')).then(done);
    return () => {
      mounted = false;
    };
  }, [skin, tableScene, boardReady, sceneReady, diceKey, figureKey, figuresReady]);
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
  const diceReady = hasPhotos(dicePhotos(activeDiceSkin));
  const lastDie1 = gameState.lastDice?.[0] ?? 5;
  const lastDie2 = gameState.lastDice?.[1] ?? 6;
  const rollSeq = gameState.lastDiceRollSeq ?? 0;
  const diceSeqRef = useRef(rollSeq);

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
    movers: Mover[];
    boardGroup: THREE.Group;
    tileMeshes: Map<number, THREE.Mesh>;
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
    boardDice: {
      d1: THREE.Mesh;
      d2: THREE.Mesh;
      look: string;
      motion: DiceMotion | null;
    } | null;
    highlightMesh: THREE.Mesh;
    rig: LightRig;
    /** Frame, middle and decks: rebuilt only when the board itself changes. */
    assembly: { key: string; group: THREE.Group } | null;
    requestRender: () => void;
    cameraGoalPos: THREE.Vector3 | null;
    cameraGoalTarget: THREE.Vector3 | null;
  } | null>(null);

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

    const camera = new THREE.PerspectiveCamera(initialPose.fov, aspect, 0.5, 170);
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

    // the background tunes these and brings its own lamp, see tableScenes
    const rig = createLightRig(scene, isSoftwareGl ? 0 : Math.min(window.innerWidth, window.innerHeight) < 600 ? 1024 : 2048);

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
    const fx = new BoardFxLayer();
    scene.add(fx.group);
    const turnMarker = new ActiveTurnMarker();
    scene.add(turnMarker.group);

    // A ring on the cloth under the dice, lit while they wait for a tap
    const dicePadRing = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 1.7, 48),
      new THREE.MeshBasicMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    dicePadRing.rotation.x = -Math.PI / 2;
    dicePadRing.scale.set(1.3, 0.62, 1);
    dicePadRing.position.set(0, 0.205, 2.24);
    scene.add(dicePadRing);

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
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
      movers: [] as Mover[],
      boardGroup,
      tileMeshes: new Map<number, THREE.Mesh>(),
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
      boardDice: null as {
        d1: THREE.Mesh;
        d2: THREE.Mesh;
        look: string;
        motion: DiceMotion | null;
      } | null,
      highlightMesh,
      rig,
      assembly: null as { key: string; group: THREE.Group } | null,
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
        if (entry.hopProgress < 1 && now < entry.waitUntil) {
          needsMoreFrames = true;
        } else if (entry.hopProgress < 1) {
          const isShortStep = entry.hopQueue.length > 0 || entry.fromPos.distanceTo(entry.toPos) < 2.2;
          const speed = isShortStep ? 1 / entry.stepSec : 2.6;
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
        if (active && activeEntry) ctxObj.turnMarker.setColor(active.color);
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
        const m = bd.motion;
        if (m) {
          const ms = now - m.since;
          [bd.d1, bd.d2].forEach((die, i) => {
            const plan = m.plans?.[i];
            placeDie(die, i as 0 | 1, plan ? throwPose(plan, ms) : handPose(m.from[i], i as 0 | 1, ms));
          });
          // the result may be late over the network, but not lost for good
          if (ms > (m.plans ? DICE_SHOWN_MS : 4000)) bd.motion = null;
          needsMoreFrames = true;
        }
      }

      {
        // the ring breathes under dice that wait for a tap, nothing else
        const waiting = canRollRef.current && !rollingRef.current && !ctxObj.boardDice?.motion;
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.4);
        (ctxObj.dicePadRing.material as THREE.MeshBasicMaterial).opacity = waiting ? 0.45 + pulse * 0.5 : 0;
        if (ctxObj.boardDice) {
          const s = waiting ? 1 + 0.05 * pulse : 1;
          ctxObj.boardDice.d1.scale.setScalar(s);
          ctxObj.boardDice.d2.scale.setScalar(s);
        }
      }

      // 3. Smooth camera preset transitions; first the dice, close enough
      // to read, then the figure on its way
      const person = !gameStateRef.current.players[gameStateRef.current.currentPlayerIndex]?.isBot;
      if (ctxObj.boardDice?.motion) {
        if (person && cameraPresetRef.current === 'follow') {
          camera.position.set(
            THREE.MathUtils.damp(camera.position.x, DICE_EYE.position.x, 7, dt),
            THREE.MathUtils.damp(camera.position.y, DICE_EYE.position.y, 7, dt),
            THREE.MathUtils.damp(camera.position.z, DICE_EYE.position.z, 7, dt)
          );
          controls.target.set(
            THREE.MathUtils.damp(controls.target.x, DICE_EYE.target.x, 7, dt),
            THREE.MathUtils.damp(controls.target.y, DICE_EYE.target.y, 7, dt),
            THREE.MathUtils.damp(controls.target.z, DICE_EYE.target.z, 7, dt)
          );
        }
      } else if (ctxObj.cameraGoalPos && ctxObj.cameraGoalTarget) {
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

      // 4. Petals, embers, water: only where the GPU is real and the player has not asked for calm
      if (!isSoftwareGl && !calm) for (const move of ctxObj.movers) move(elapsed);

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
      for (const face of cellFacesRef.current.values()) face.tex.dispose();
      cellFacesRef.current.clear();
      disposeObject3D(scene);
      renderer.dispose();
      sceneCtxRef.current = null;
    };
  }, []);

  // The place where the table stands
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    ctx.movers = buildTableScene(ctx.scene, ctx.bgGroup, ctx.rig, tableScene, ctx.maxAnisotropy);
    ctx.requestRender();
  }, [tableScene, sceneReady]);

  // The board, its 40 printed cells, the owners' strips and houses
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    const edition = getEdition(gameState.editionId);
    const tiles = getBoardTiles(gameState.editionId);
    (ctx.highlightMesh.material as THREE.MeshBasicMaterial).color.set(skin.cell.pick);
    (ctx.dicePadRing.material as THREE.MeshBasicMaterial).color.set(skin.line.hex);

    const assemblyKey = [skin.id, gameState.editionId, fontsVersion, boardReady].join('|');
    const keptAssembly = ctx.assembly?.key === assemblyKey ? ctx.assembly.group : null;
    if (keptAssembly) ctx.boardGroup.remove(keptAssembly);
    disposeObject3D(ctx.boardGroup);
    ctx.boardGroup.clear();
    ctx.tileMeshes.clear();

    const assembly = keptAssembly ?? buildTableBoard(skin, TILE_PITCH * 11, TILE_PITCH * 9, edition.name, ctx.maxAnisotropy);
    ctx.assembly = { key: assemblyKey, group: assembly };
    ctx.boardGroup.add(assembly);

    const parts = cellParts(skin, TILE_PITCH);
    for (const tile of tiles) {
      const own = gameState.ownership[tile.id];
      const owner = own ? gameState.players.find((p) => p.id === own.ownerId) : null;
      const faceKey = [
        skin.id,
        boardReady,
        gameState.editionId,
        gameState.currencySymbol,
        fontsVersion,
        owner?.color,
        owner?.equipped.token,
        figuresReady,
        own?.mortgaged,
      ].join('|');
      let face = cellFacesRef.current.get(tile.id);
      if (face?.key !== faceKey) {
        face?.tex.dispose();
        const tex = createPrintedTileTexture(tile, skin, owner?.color ?? null, owner ? tokenPhotoFile(owner.equipped.token, owner.color) : null, own?.mortgaged ?? false, gameState.currencySymbol, ctx.maxAnisotropy);
        tex.userData.sharedTexture = true; // disposed here and on unmount, not with the meshes
        face = { key: faceKey, tex };
        cellFacesRef.current.set(tile.id, face);
      }
      const mesh = new THREE.Mesh(parts.geometry, [parts.side, parts.face(face.tex, tile.kind === 'chance' || tile.kind === 'treasury')]);
      const center = getTileWorldCenter(tile);
      mesh.position.set(center.x, BOARD_TOP_Y - 0.08, center.z);
      mesh.receiveShadow = true;
      mesh.userData = { tileId: tile.id };
      ctx.boardGroup.add(mesh);
      ctx.tileMeshes.set(tile.id, mesh);

      // A strip in the owner's colour lies next to the cell: ownership reads at a glance
      if (owner) {
        const band = ownerStrip(own?.mortgaged ? '#8B7A66' : owner.color, TILE_PITCH * 0.92, skin);
        const inset = TILE_PITCH / 2 + 0.085;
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

    }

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
      for (let i = 0; i < count; i++) {
        const bldg = buildHouse(isHotel, ownerColor ?? '#2F8F57', skin);
        // Big enough to read from the overview camera
        const targetScale = isHotel ? 1.35 : 1.32;
        bldg.scale.setScalar(targetScale);
        const isNew = prevHouses !== null && (isHotel ? before < 5 : i >= before || before >= 5);
        const spread = (i - (count - 1) / 2) * 0.3;
        // every cell has its colour band at the far edge: houses stand on it
        bldg.position.set(center.x + spread, BOARD_TOP_Y, center.z - 0.53);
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
  }, [skin, gameState.editionId, ownershipSignature, gameState.currencySymbol, fontsVersion, boardReady, figuresReady]);

  // The two dice on the cloth
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    const faces = [lastDie1, lastDie2].map((v) => getDieQuaternionForValue(v));
    const rest = (i: 0 | 1) => ({
      q: getDieQuaternionForValue([lastDie1, lastDie2][i], DIE_YAW[i]),
      p: new THREE.Vector3(0, 0.5, 0),
    });
    const thrown = rollSeq !== diceSeqRef.current;
    diceSeqRef.current = rollSeq;

    const look = `${activeDiceSkin}|${diceReady}`;
    const fresh = !ctx.boardDice || ctx.boardDice.look !== look;
    if (fresh) {
      const old = ctx.boardDice;
      disposeObject3D(ctx.diceGroup);
      ctx.diceGroup.clear();
      const [d1, d2] = [0, 1].map(() => build3DDie(activeDiceSkin, DIE_EDGE, ctx.maxAnisotropy));
      ctx.diceGroup.add(d1, d2);
      placeDie(d1, 0, rest(0));
      placeDie(d2, 1, rest(1));
      // the pictures may arrive while the dice roll: the new pair goes on from there
      ctx.boardDice = { d1, d2, look, motion: old?.motion ?? null };
    }
    const dice = ctx.boardDice!;
    const meshes = [dice.d1, dice.d2];
    const still = ctx.isSoftwareGl || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (thrown && !still) {
      const plans = meshes.map((die, i) => planThrow(poseOfDie(die, i as 0 | 1), faces[i], i as 0 | 1));
      dice.motion = { since: performance.now(), from: [], plans };
    } else if (rollingAnim && !still) {
      if (!dice.motion) dice.motion = { since: performance.now(), from: meshes.map((die) => die.quaternion.clone()), plans: null };
    } else if (!dice.motion) {
      meshes.forEach((die, i) => placeDie(die, i as 0 | 1, rest(i as 0 | 1)));
    }

    ctx.requestRender();
  }, [activeDiceSkin, diceReady, lastDie1, lastDie2, rollSeq, rollingAnim]);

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
          waitUntil: 0,
          stepSec: stepMs(fast) / 1000,
        };
        ctx.tokenObjects.set(p.id, entry);
      } else if (entry.currentTile !== p.position) {
        entry.baseScale = baseScale;
        entry.color = p.color;
        const prevTile = entry.currentTile;
        const forwardSteps = (p.position - prevTile + tiles.length) % tiles.length;
        const isDirectTeleport = (p.inJail && p.position === 10) || forwardSteps === 0 || forwardSteps > 15;
        entry.currentTile = p.position;
        entry.waitUntil = ctx.isSoftwareGl ? 0 : (ctx.boardDice?.motion?.plans ? ctx.boardDice.motion.since + DICE_SHOWN_MS : 0);
        entry.stepSec = stepMs(fast) / 1000;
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
        <div className="pointer-events-auto absolute top-2 right-2 flex items-center gap-1 pb-tabs p-[3px]">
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
      </div>
    </div>
  );
};
