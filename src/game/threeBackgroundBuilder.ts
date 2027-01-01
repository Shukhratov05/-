import * as THREE from 'three';
import { TABLE_Y, addSceneProps, type Mover } from './sceneProps';
import type { TableScene } from './tableScenes';
import { disposeObject3D } from './threeBoardBuilder';
import { photoImage, tablePhoto } from './tablePhotos';

/** The scene's lights that a background retunes. */
export interface LightRig {
  hemi: THREE.HemisphereLight;
  rim: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
  /** Side of the shadow map in px; 0 where shadows are off (software renderers). */
  shadowSize: number;
}

export function createLightRig(scene: THREE.Scene, shadowSize: number): LightRig {
  const hemi = new THREE.HemisphereLight();
  const rim = new THREE.DirectionalLight();
  rim.position.set(0, 14, -18);
  const fill = new THREE.DirectionalLight();
  fill.position.set(-14, 14, 14);
  scene.add(hemi, rim, fill);
  return { hemi, rim, fill, shadowSize };
}

/** The strip of sky that is painted: from just under the horizon up, in degrees. */
const SKY_FROM = -4;
const SKY_TO = 50;

/**
 * The sky, or the walls of the room: seen when the view is tilted towards the horizon.
 * Drawn in degrees, x round the table (the far side is 270), y up from the horizon.
 */
function skyTexture(scene: TableScene): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const up = canvas.height / (SKY_TO - SKY_FROM);
  ctx.setTransform(canvas.width / 360, 0, 0, -up, 0, canvas.height + SKY_FROM * up);
  const [top, middle, horizon] = scene.sky;
  const air = ctx.createLinearGradient(0, 0, 0, SKY_TO);
  air.addColorStop(0, horizon);
  air.addColorStop(0.36, middle);
  air.addColorStop(1, top);
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, 360, SKY_TO);
  ctx.fillStyle = horizon;
  ctx.fillRect(0, SKY_FROM, 360, -SKY_FROM + 0.05);

  const rough = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
  const glow = (x: number, y: number, r: number, rgb: string, a: number, core = 0) => {
    const g = ctx.createRadialGradient(x, y, r * core, x, y, r);
    g.addColorStop(0, `rgba(${rgb}, ${a})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, Math.max(0, y - r), r * 2, r * 2);
  };
  const disc = (x: number, y: number, r: number, hex: string) => {
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const stars = (count: number) => {
    for (let i = 0; i < count; i++) {
      ctx.globalAlpha = 0.25 + rough(i + 7) * 0.7;
      disc(rough(i) * 360, rough(i + 400) * SKY_TO, i % 13 === 0 ? 0.24 : 0.12, '#FFFFFF');
    }
    ctx.globalAlpha = 1;
  };
  /** A row of hills: smooth where `jag` is small, rocks where it is large. */
  const hills = (hex: string, seed: number, low: number, high: number, jag: number) => {
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.moveTo(0, -1);
    for (let x = 0; x <= 360; x += 1) {
      const a = (x * Math.PI) / 180;
      const wave = 0.5 + 0.25 * Math.sin(a * 5 + seed) + 0.17 * Math.sin(a * 11 + seed * 2.3) + 0.08 * Math.sin(a * 23 + seed * 4);
      ctx.lineTo(x, low + (high - low) * wave + (rough(x % 360 + seed * 50) - 0.5) * jag);
    }
    ctx.lineTo(360, -1);
    ctx.fill();
  };
  /** House blocks with lit windows between two bearings. */
  const city = (from: number, to: number, base: number, tall: number, hex: string) => {
    for (let x = from, i = Math.round(from * 7); x < to; i++) {
      const w = Math.min(to - x, 1.6 + rough(i) * 2.6);
      const h = tall * (0.3 + 0.7 * rough(i + 60) ** 2);
      ctx.fillStyle = hex;
      ctx.fillRect(x, base, w - 0.15, h);
      for (let k = 0; k < w * h * 1.5; k++) {
        ctx.fillStyle = rough(i * 9 + k) > 0.3 ? 'rgba(255, 206, 130, 0.85)' : 'rgba(178, 212, 255, 0.75)';
        ctx.fillRect(x + 0.2 + Math.floor(rough(i + k * 3) * ((w - 0.6) / 0.4)) * 0.4, base + 0.3 + Math.floor(rough(i * 3 + k) * (h / 0.45)) * 0.45, 0.2, 0.2);
      }
      x += w;
    }
  };

  switch (scene.id) {
    case 'bg_walnut':
      // a dim room: a few lamps far out of focus
      for (const [x, y, r, a] of [[44, 9, 8, 0.2], [72, 15, 5, 0.13], [132, 7, 7, 0.15], [188, 14, 9, 0.12], [232, 9, 5.5, 0.24], [262, 15, 7.5, 0.17], [296, 8, 8, 0.2], [325, 13, 6, 0.18]]) {
        glow(x, y, r, '255, 184, 104', a, 0.6);
      }
      break;
    case 'bg_obsidian':
      stars(160);
      glow(270, 0, 70, '255, 166, 92', 0.34);
      glow(90, 0, 70, '255, 166, 92', 0.25);
      city(0, 360, -0.5, 9, '#1A2742');
      city(0, 360, -0.5, 4.6, '#0D1526');
      break;
    case 'bg_synthwave': {
      glow(284, 3, 46, '255, 236, 170', 0.9);
      disc(284, 3.4, 5.2, '#FFF3C9');
      hills('#C4567F', 3, 0.4, 3.4, 0.2);
      // palms along the far side of the terrace
      ctx.strokeStyle = ctx.fillStyle = '#5B2450';
      for (const [x, h] of [[226, 15], [235, 20], [251, 12], [307, 17], [316, 23], [20, 18], [64, 14], [120, 19], [171, 16]]) {
        ctx.lineWidth = 0.45;
        ctx.beginPath();
        ctx.moveTo(x, -1);
        ctx.quadraticCurveTo(x + 1.4, h * 0.6, x + 0.3, h);
        ctx.stroke();
        for (let i = 0; i < 9; i++) {
          const a = -0.5 + (i / 8) * 4.14;
          const ex = x + 0.3 + Math.cos(a) * 5.2;
          const ey = h + Math.sin(a) * 3 - 1.4;
          ctx.beginPath();
          ctx.moveTo(x + 0.3, h);
          ctx.quadraticCurveTo(x + 0.3 + Math.cos(a) * 3, h + Math.sin(a) * 3 + 1.9, ex, ey);
          ctx.quadraticCurveTo(x + 0.3 + Math.cos(a) * 2.4, h + Math.sin(a) * 2.2 + 0.5, x + 0.3, h);
          ctx.fill();
        }
      }
      break;
    }
    case 'bg_sakura_night':
      stars(220);
      glow(284, 11, 24, '255, 228, 206', 0.55);
      disc(284, 11, 3, '#FFF4DE');
      hills('#4A3A68', 1, 2, 8, 0.1);
      hills('#332B55', 5, 1.5, 7, 0.2);
      hills('#201D3E', 9, 0.5, 4, 0.9);
      break;
    case 'bg_gold_vault':
      // a panelled wall with tall windows over the evening city
      ctx.fillStyle = '#4A2C14';
      ctx.fillRect(0, 0, 360, 26);
      for (let i = 0; i < 20; i++) {
        const x = i * 18 + 3;
        const night = ctx.createLinearGradient(0, 2, 0, 22);
        night.addColorStop(0, '#6E4A5E');
        night.addColorStop(1, '#141C38');
        ctx.fillStyle = night;
        ctx.fillRect(x, 1.6, 12, 20.4);
        city(x + 0.1, x + 11.9, 1.6, 9, '#10162A');
        ctx.strokeStyle = '#E2B050';
        ctx.lineWidth = 0.5;
        ctx.strokeRect(x, 1.6, 12, 20.4);
        ctx.lineWidth = 0.22;
        ctx.strokeRect(x + 4, 1.6, 4, 20.4);
        glow(x + 15, 13, 5, '255, 214, 140', 0.75);
      }
      ctx.fillStyle = '#D9A441';
      ctx.fillRect(0, 0, 360, 0.5);
      ctx.fillRect(0, 24.6, 360, 0.5);
      break;
    case 'bg_royal_velvet':
      // gilded arches, candle light on the walls between them
      ctx.fillStyle = '#4E1018';
      ctx.fillRect(0, 0, 360, 30);
      for (let i = 0; i < 15; i++) {
        const x = i * 24 + 12;
        glow(x + 12, 11, 8, '255, 186, 96', 0.8);
        for (const [grow, hex] of [[0.9, '#C98F3A'], [0.45, '#5E2A12'], [0, '#1A070C']] as const) {
          ctx.fillStyle = hex;
          ctx.beginPath();
          ctx.moveTo(x - 7 - grow, 0);
          ctx.lineTo(x - 7 - grow, 13);
          ctx.arc(x, 13, 7 + grow, Math.PI, 0, true);
          ctx.lineTo(x + 7 + grow, 0);
          ctx.fill();
        }
        glow(x, 15, 6, '255, 196, 110', 0.4);
      }
      ctx.fillStyle = '#C98F3A';
      ctx.fillRect(0, 0, 360, 0.5);
      ctx.fillRect(0, 24, 360, 0.6);
      break;
    case 'bg_magma_forge':
      for (const x of [30, 100, 190, 250, 300]) glow(x, 2, 40, '255, 120, 40', 0.55);
      hills('#5A1C0E', 2, 4, 15, 1.1);
      hills('#2C0F0A', 7, 1, 8, 1.4);
      break;
    case 'bg_deep_cosmos':
      glow(236, 24, 40, '128, 88, 230', 0.42);
      glow(304, 18, 44, '56, 130, 220', 0.36);
      glow(80, 22, 50, '200, 80, 140', 0.28);
      stars(900);
      {
        const moon = photoImage('bg_deep_cosmos_planet');
        if (moon) {
          ctx.save();
          ctx.translate(257, 16);
          ctx.scale(1, -1); // the y axis points up here, pictures expect it down
          ctx.drawImage(moon, -8, -8, 16, 16);
          ctx.restore();
        }
      }
      break;
    case 'bg_aurora':
      stars(260);
      for (const [rgb, foot, amp, n] of [['178, 140, 255', 12, 3, 4], ['90, 205, 235', 8, 2.4, 5], ['110, 245, 185', 4.5, 1.6, 3]] as const) {
        for (let x = 0; x < 360; x += 0.35) {
          // curtains of thin rays, each with its own height
          const a = (x * Math.PI) / 180;
          const y = foot + Math.sin(a * n) * amp + Math.sin(a * n * 3 + 1) * 0.8;
          const tall = 9 + 7 * Math.sin(a * (n + 3)) + 4 * rough(Math.floor(x / 0.7));
          const g = ctx.createLinearGradient(0, y, 0, y + tall);
          g.addColorStop(0, `rgba(${rgb}, 0)`);
          g.addColorStop(0.14, `rgba(${rgb}, 0.55)`);
          g.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = g;
          ctx.fillRect(x, y, 0.37, tall);
        }
      }
      hills('#2B6078', 2, 1, 5, 0.4);
      hills('#17405A', 6, 0.5, 2.6, 0.5);
      break;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

function skyDome(scene: TableScene): THREE.Mesh {
  const geo = new THREE.SphereGeometry(118, 48, 36);
  const { uv } = geo.attributes;
  // the picture covers the strip over the horizon; its ends stretch to the poles
  for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * 180 - 90 - SKY_FROM) / (SKY_TO - SKY_FROM));
  // not tone mapped, like the haze: the two must meet without a seam
  const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: skyTexture(scene), side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }));
  // the painted horizon stands on the ground, wherever that lies
  dome.position.y = TABLE_Y - (scene.far?.depth ?? 2);
  return dome;
}

/** A square plate with rounded corners; its picture is laid in world units. */
function plate(half: number, corner: number, thick: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const h = half;
  s.moveTo(-h + corner, -h);
  s.lineTo(h - corner, -h);
  s.absarc(h - corner, -h + corner, corner, -Math.PI / 2, 0);
  s.lineTo(h, h - corner);
  s.absarc(h - corner, h - corner, corner, 0, Math.PI / 2);
  s.lineTo(-h + corner, h);
  s.absarc(-h + corner, h - corner, corner, Math.PI / 2, Math.PI);
  s.lineTo(-h, -h + corner);
  s.absarc(-h + corner, -h + corner, corner, Math.PI, Math.PI * 1.5);
  const geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 10 });
  geo.clearGroups();
  return geo.rotateX(-Math.PI / 2).translate(0, -thick, 0) as THREE.ExtrudeGeometry;
}

/**
 * Sets the table with everything round it: lights, table, the ground below, sky, things.
 * Returns what has to be called on every frame for the small movements.
 */
export function buildTableScene(scene3: THREE.Scene, group: THREE.Group, rig: LightRig, scene: TableScene, maxAnisotropy: number): Mover[] {
  disposeObject3D(group);
  group.clear();

  const { light, table, far, fog } = scene;
  const haze = scene.sky[2]; // the ground fades into the foot of the sky
  scene3.background = new THREE.Color(haze);
  scene3.fog = new THREE.Fog(haze, fog[0], fog[1]);
  scene3.environmentIntensity = light.room;
  rig.hemi.color.set(light.sky);
  rig.hemi.groundColor.set(light.ground);
  rig.hemi.intensity = light.ambient;
  rig.rim.color.set(light.rim.hex);
  rig.rim.intensity = light.rim.power;
  rig.fill.color.set(light.fill.hex);
  rig.fill.intensity = light.fill.power;

  // the one light that throws shadows: a pool that fades towards the edges
  const lamp = new THREE.SpotLight(light.lamp.hex, light.lamp.power, 0, 0.74, 0.8, 2);
  lamp.position.set(...light.lamp.at);
  lamp.target.position.set(0.4, 0, 0.6);
  if (rig.shadowSize > 0) {
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(rig.shadowSize, rig.shadowSize);
    lamp.shadow.camera.near = 6;
    lamp.shadow.camera.far = 42;
    lamp.shadow.bias = -0.0004;
    lamp.shadow.normalBias = 0.02;
    lamp.shadow.radius = 5;
  }
  group.add(lamp, lamp.target);

  const map = tablePhoto(table.photo, 1 / table.span, 1 / table.span, maxAnisotropy);
  const top = new THREE.Mesh(
    table.half ? plate(table.half, table.corner ?? 0.3, 0.5) : plate(28, 27.9, 0.35),
    new THREE.MeshPhysicalMaterial({
      map,
      color: map ? table.tint ?? '#FFFFFF' : table.hex,
      roughness: table.roughness,
      metalness: table.metalness ?? 0,
      clearcoat: table.clearcoat ?? 0,
      clearcoatRoughness: 0.12,
    })
  );
  top.position.y = TABLE_Y;
  top.receiveShadow = true;
  group.add(top);
  if (table.half && table.rim) {
    const { hex, metalness, roughness } = table.rim;
    const rim = new THREE.Mesh(
      plate(table.half + 0.16, (table.corner ?? 0.3) + 0.16, 0.7),
      new THREE.MeshStandardMaterial({ color: hex, metalness, roughness })
    );
    rim.position.y = TABLE_Y - 0.03;
    group.add(rim);
  }

  const movers: Mover[] = [];
  if (far) {
    const ground = tablePhoto(far.photo, 1, 1, maxAnisotropy);
    const disc = new THREE.CircleGeometry(112, 48);
    // laid in world units with the middle of the picture under the table; the haze hides the end
    const { position, uv } = disc.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / far.span + 0.5, position.getY(i) / far.span + 0.5);
    // lit by its own picture: cheap, and the lamp over the table does not reach it
    const below = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ map: ground, color: ground ? far.tint : table.hex }));
    below.rotation.set(-Math.PI / 2, 0, far.turn ?? 0);
    below.position.y = TABLE_Y - far.depth;
    group.add(below);
    const { drift } = far;
    if (ground && drift) {
      const from = ground.offset.clone();
      movers.push((t) => ground.offset.set(from.x + t * drift[0], from.y + t * drift[1]));
    }
  }

  group.add(skyDome(scene));

  movers.push(...addSceneProps(scene, group, rig, maxAnisotropy));
  return movers;
}
