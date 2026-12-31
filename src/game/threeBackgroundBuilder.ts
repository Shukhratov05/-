import * as THREE from 'three';
import { tablePhoto } from './threeTableBoard';

export interface Background3DSpec {
  id: string;
  sceneBgHex: string;
  fogHex: string;
  fogNear: number;
  fogFar: number;
  rimLightHex: string;
  rimIntensity: number;
  fillLightHex: string;
  fillIntensity: number;
  skyTopHex: string;
  skyMidHex: string;
  skyHorizonHex: string;
  tableBaseHex: string;
  tableLineHex: string;
  particleHex: string;
  particleCount: number;
  particleShape: 'mote' | 'petal' | 'ember' | 'snowflake' | 'diamond';
  /** One warm lamp over the table instead of the studio light. */
  lamp?: boolean;
}

/** The scene's lights that a background may retune. */
export interface LightRig {
  hemi: THREE.HemisphereLight;
  key: THREE.DirectionalLight;
  rim: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
  /** False on software renderers: no shadow maps there. */
  shadows: boolean;
}

export const BACKGROUND_3D_SPECS: Record<string, Background3DSpec> = {
  bg_walnut: {
    id: 'bg_walnut',
    sceneBgHex: '#120A06',
    fogHex: '#120A06',
    fogNear: 34,
    fogFar: 78,
    rimLightHex: '#C8D4E8',
    rimIntensity: 0.12,
    fillLightHex: '#FFE2BC',
    fillIntensity: 0.18,
    skyTopHex: '#0B0604',
    skyMidHex: '#1C1009',
    skyHorizonHex: '#2E1A0F',
    tableBaseHex: '#24150C',
    tableLineHex: '#C79A4B',
    particleHex: '#FFC478',
    particleCount: 0,
    particleShape: 'mote',
    lamp: true,
  },
  bg_obsidian: {
    id: 'bg_obsidian',
    sceneBgHex: '#060C1A',
    fogHex: '#071126',
    fogNear: 26,
    fogFar: 64,
    rimLightHex: '#00F0FF',
    rimIntensity: 2.0,
    fillLightHex: '#38BDF8',
    fillIntensity: 1.4,
    skyTopHex: '#040814',
    skyMidHex: '#0A1630',
    skyHorizonHex: '#0E3A5E',
    tableBaseHex: '#070E1E',
    tableLineHex: '#00F0FF',
    particleHex: '#38BDF8',
    particleCount: 44,
    particleShape: 'mote',
  },
  bg_synthwave: {
    id: 'bg_synthwave',
    sceneBgHex: '#180633',
    fogHex: '#250A4A',
    fogNear: 24,
    fogFar: 62,
    rimLightHex: '#FF2A85',
    rimIntensity: 2.6,
    fillLightHex: '#00F0FF',
    fillIntensity: 1.6,
    skyTopHex: '#0C0321',
    skyMidHex: '#3B0A68',
    skyHorizonHex: '#FF2A85',
    tableBaseHex: '#120626',
    tableLineHex: '#FF2A85',
    particleHex: '#FF55AA',
    particleCount: 52,
    particleShape: 'diamond',
  },
  bg_sakura_night: {
    id: 'bg_sakura_night',
    sceneBgHex: '#160B2B',
    fogHex: '#24113F',
    fogNear: 24,
    fogFar: 60,
    rimLightHex: '#FF5DA2',
    rimIntensity: 2.3,
    fillLightHex: '#FDE68A',
    fillIntensity: 1.45,
    skyTopHex: '#0C0820',
    skyMidHex: '#2A144D',
    skyHorizonHex: '#9D2866',
    tableBaseHex: '#19102A',
    tableLineHex: '#FF69B4',
    particleHex: '#FFB3D9',
    particleCount: 58,
    particleShape: 'petal',
  },
  bg_gold_vault: {
    id: 'bg_gold_vault',
    sceneBgHex: '#171005',
    fogHex: '#241808',
    fogNear: 25,
    fogFar: 62,
    rimLightHex: '#FACC15',
    rimIntensity: 2.4,
    fillLightHex: '#F59E0B',
    fillIntensity: 1.55,
    skyTopHex: '#0C0803',
    skyMidHex: '#2B1D0A',
    skyHorizonHex: '#8C6218',
    tableBaseHex: '#140E06',
    tableLineHex: '#EAB308',
    particleHex: '#FDE047',
    particleCount: 48,
    particleShape: 'diamond',
  },
  bg_royal_velvet: {
    id: 'bg_royal_velvet',
    sceneBgHex: '#1D060B',
    fogHex: '#2F0A13',
    fogNear: 24,
    fogFar: 60,
    rimLightHex: '#F5C451',
    rimIntensity: 2.3,
    fillLightHex: '#FB7185',
    fillIntensity: 1.5,
    skyTopHex: '#120307',
    skyMidHex: '#450A19',
    skyHorizonHex: '#8A1C2E',
    tableBaseHex: '#21090E',
    tableLineHex: '#F5C451',
    particleHex: '#FCD34D',
    particleCount: 46,
    particleShape: 'mote',
  },
  bg_magma_forge: {
    id: 'bg_magma_forge',
    sceneBgHex: '#1A0705',
    fogHex: '#310C08',
    fogNear: 23,
    fogFar: 58,
    rimLightHex: '#F97316',
    rimIntensity: 2.8,
    fillLightHex: '#EF4444',
    fillIntensity: 1.75,
    skyTopHex: '#0E0404',
    skyMidHex: '#3B0E08',
    skyHorizonHex: '#EA580C',
    tableBaseHex: '#160908',
    tableLineHex: '#F97316',
    particleHex: '#FB923C',
    particleCount: 56,
    particleShape: 'ember',
  },
  bg_deep_cosmos: {
    id: 'bg_deep_cosmos',
    sceneBgHex: '#070418',
    fogHex: '#11082E',
    fogNear: 28,
    fogFar: 68,
    rimLightHex: '#A855F7',
    rimIntensity: 2.4,
    fillLightHex: '#38BDF8',
    fillIntensity: 1.5,
    skyTopHex: '#03020D',
    skyMidHex: '#1B0C45',
    skyHorizonHex: '#4C1D95',
    tableBaseHex: '#09061C',
    tableLineHex: '#C084FC',
    particleHex: '#E9D5FF',
    particleCount: 64,
    particleShape: 'mote',
  },
  bg_aurora: {
    id: 'bg_aurora',
    sceneBgHex: '#051A2E',
    fogHex: '#092B4A',
    fogNear: 24,
    fogFar: 62,
    rimLightHex: '#38BDF8',
    rimIntensity: 2.5,
    fillLightHex: '#34D399',
    fillIntensity: 1.7,
    skyTopHex: '#031020',
    skyMidHex: '#0A3B54',
    skyHorizonHex: '#14B8A6',
    tableBaseHex: '#082038',
    tableLineHex: '#7DD3FC',
    particleHex: '#E0F2FE',
    particleCount: 62,
    particleShape: 'snowflake',
  },
};

export function getBackground3DSpec(bgId?: string): Background3DSpec {
  if (bgId && bgId in BACKGROUND_3D_SPECS) {
    return BACKGROUND_3D_SPECS[bgId];
  }
  return BACKGROUND_3D_SPECS.bg_walnut;
}

function createSkyDomeTexture(spec: Background3DSpec): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, spec.skyTopHex);
  skyGrad.addColorStop(0.42, spec.skyMidHex);
  skyGrad.addColorStop(0.56, spec.skyHorizonHex);
  skyGrad.addColorStop(0.75, spec.tableBaseHex);
  skyGrad.addColorStop(1, '#04060D');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Add distinctive sky art per background
  if (spec.id === 'bg_walnut') {
    // a dim room: a few lamps far out of focus
    for (const [x, y, r, a] of [
      [0.12, 0.44, 46, 0.2], [0.2, 0.39, 30, 0.13], [0.37, 0.46, 38, 0.15], [0.52, 0.4, 54, 0.12],
      [0.63, 0.45, 32, 0.2], [0.78, 0.41, 44, 0.15], [0.9, 0.46, 36, 0.18],
    ]) {
      const g = ctx.createRadialGradient(w * x, h * y, r * 0.2, w * x, h * y, r);
      g.addColorStop(0, `rgba(255, 196, 120, ${a})`);
      g.addColorStop(0.8, `rgba(255, 176, 96, ${a * 0.7})`);
      g.addColorStop(1, 'rgba(255, 176, 96, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(w * x, h * y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (spec.id === 'bg_synthwave') {
    // Glowing striped retro-wave sun at horizon
    const sunX = w * 0.5;
    const sunY = h * 0.49;
    const sunR = 115;
    const sunGrad = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
    sunGrad.addColorStop(0, '#FFE600');
    sunGrad.addColorStop(0.5, '#FF6B00');
    sunGrad.addColorStop(1, '#FF1E8E');
    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fillStyle = sunGrad;
    ctx.fill();
    // Horizontal scanline stripes across lower half of sun
    ctx.fillStyle = spec.skyMidHex;
    for (let i = 0; i < 6; i++) {
      const sy = sunY + 12 + i * 16;
      ctx.fillRect(sunX - sunR - 5, sy, sunR * 2 + 10, 4 + i * 1.1);
    }
    ctx.restore();

    // Neon mountain horizon ridge
    ctx.fillStyle = '#12042B';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.57);
    const peaks = [0.06, 0.16, 0.25, 0.34, 0.43, 0.58, 0.68, 0.78, 0.88, 0.96];
    peaks.forEach((p, idx) => {
      ctx.lineTo(w * p, h * (0.52 - (idx % 3) * 0.032));
      ctx.lineTo(w * (p + 0.05), h * 0.56);
    });
    ctx.lineTo(w, h * 0.57);
    ctx.lineTo(w, h * 0.68);
    ctx.lineTo(0, h * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#00F0FF';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (spec.id === 'bg_aurora') {
    // Sweeping emerald/cyan/violet aurora curtains
    const ribbons = [
      { y: h * 0.28, amp: 34, c1: 'rgba(16, 185, 129, 0.72)', c2: 'rgba(56, 189, 248, 0.08)' },
      { y: h * 0.36, amp: 28, c1: 'rgba(56, 189, 248, 0.68)', c2: 'rgba(168, 85, 247, 0.08)' },
      { y: h * 0.22, amp: 22, c1: 'rgba(168, 85, 247, 0.52)', c2: 'rgba(56, 189, 248, 0.05)' },
    ];
    for (const r of ribbons) {
      const grad = ctx.createLinearGradient(0, r.y - 60, 0, r.y + 70);
      grad.addColorStop(0, r.c2);
      grad.addColorStop(0.5, r.c1);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, r.y + 60);
      for (let x = 0; x <= w; x += 32) {
        const y = r.y + Math.sin((x / w) * Math.PI * 6) * r.amp;
        ctx.lineTo(x, y - 35);
      }
      ctx.lineTo(w, r.y + 75);
      ctx.closePath();
      ctx.fill();
    }
    // Crisp polar stars
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < 140; i++) {
      const sx = (i * 197) % w;
      const sy = (i * 89) % (h * 0.45);
      ctx.globalAlpha = 0.4 + (i % 5) * 0.12;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  } else if (spec.id === 'bg_deep_cosmos') {
    // Swirling nebula clouds + dense multi-hue starfield
    const clouds = [
      { x: w * 0.25, y: h * 0.34, r: 190, c: 'rgba(168, 85, 247, 0.45)' },
      { x: w * 0.68, y: h * 0.38, r: 210, c: 'rgba(56, 189, 248, 0.38)' },
      { x: w * 0.48, y: h * 0.26, r: 160, c: 'rgba(236, 72, 153, 0.32)' },
    ];
    for (const c of clouds) {
      const g = ctx.createRadialGradient(c.x, c.y, 12, c.x, c.y, c.r);
      g.addColorStop(0, c.c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 260; i++) {
      const sx = (i * 251 + 17) % w;
      const sy = (i * 137 + 9) % (h * 0.62);
      const sz = i % 11 === 0 ? 3.2 : i % 4 === 0 ? 2 : 1.3;
      ctx.fillStyle = i % 7 === 0 ? '#7DD3FC' : i % 9 === 0 ? '#F9A8D4' : '#FFFFFF';
      ctx.globalAlpha = 0.45 + (i % 6) * 0.09;
      ctx.fillRect(sx, sy, sz, sz);
    }
    ctx.globalAlpha = 1;
  } else if (spec.id === 'bg_sakura_night') {
    // Full glowing harvest moon + soft cherry blossom silhouettes
    const mx = w * 0.5;
    const my = h * 0.34;
    const mg = ctx.createRadialGradient(mx, my, 24, mx, my, 150);
    mg.addColorStop(0, 'rgba(255, 244, 214, 0.95)');
    mg.addColorStop(0.35, 'rgba(255, 190, 220, 0.45)');
    mg.addColorStop(1, 'rgba(255, 62, 138, 0)');
    ctx.fillStyle = mg;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(mx, my, 52, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF7E0';
    ctx.fill();
    // Soft glowing floating sakura mist clouds at horizon
    for (let i = 0; i < 12; i++) {
      const cx = (i / 12) * w + 40;
      const cy = h * 0.53 + Math.sin(i * 1.4) * 14;
      const cg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 75);
      cg.addColorStop(0, 'rgba(255, 110, 175, 0.42)');
      cg.addColorStop(1, 'rgba(255, 110, 175, 0)');
      ctx.fillStyle = cg;
      ctx.fillRect(cx - 80, cy - 80, 160, 160);
    }
  } else if (spec.id === 'bg_gold_vault') {
    // Art-Deco golden searchlight beams radiating upward from horizon
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const x = (i / 16) * w;
      const g = ctx.createLinearGradient(x, h * 0.56, x + 60, h * 0.1);
      g.addColorStop(0, 'rgba(250, 204, 21, 0.28)');
      g.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 12, h * 0.58);
      ctx.lineTo(x + 12, h * 0.58);
      ctx.lineTo(x + 75, h * 0.08);
      ctx.lineTo(x + 25, h * 0.08);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (spec.id === 'bg_royal_velvet') {
    // Palace gilded arch silhouettes & warm golden lantern glow
    ctx.strokeStyle = 'rgba(245, 196, 81, 0.35)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const ax = (i + 0.5) * (w / 8);
      ctx.beginPath();
      ctx.arc(ax, h * 0.46, 52, Math.PI, 0);
      ctx.lineTo(ax + 52, h * 0.62);
      ctx.moveTo(ax - 52, h * 0.46);
      ctx.lineTo(ax - 52, h * 0.62);
      ctx.stroke();

      const lg = ctx.createRadialGradient(ax, h * 0.46, 4, ax, h * 0.46, 46);
      lg.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
      lg.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = lg;
      ctx.fillRect(ax - 50, h * 0.46 - 50, 100, 100);
    }
  } else if (spec.id === 'bg_magma_forge') {
    // Fierce volcanic caldera glow + dark jagged rock ridge
    for (let i = 0; i < 6; i++) {
      const vx = (i + 0.5) * (w / 6);
      const vg = ctx.createRadialGradient(vx, h * 0.55, 12, vx, h * 0.5, 145);
      vg.addColorStop(0, 'rgba(251, 146, 60, 0.72)');
      vg.addColorStop(0.5, 'rgba(220, 38, 38, 0.35)');
      vg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = vg;
      ctx.fillRect(vx - 150, h * 0.25, 300, 260);
    }
    ctx.fillStyle = '#120606';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.58);
    for (let i = 0; i <= 16; i++) {
      const px = (i / 16) * w;
      const py = h * (0.51 + (i % 2 === 0 ? 0.05 : -0.025));
      ctx.lineTo(px, py);
    }
    ctx.lineTo(w, h * 0.7);
    ctx.lineTo(0, h * 0.7);
    ctx.closePath();
    ctx.fill();
  } else {
    // bg_obsidian: crisp horizon neon glow & subtle studio stars
    const hg = ctx.createLinearGradient(0, h * 0.42, 0, h * 0.62);
    hg.addColorStop(0, 'rgba(0, 240, 255, 0)');
    hg.addColorStop(0.5, 'rgba(0, 240, 255, 0.28)');
    hg.addColorStop(1, 'rgba(0, 240, 255, 0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, h * 0.42, w, h * 0.2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createTabletopTexture(spec: Background3DSpec, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  const baseGrad = ctx.createRadialGradient(cx, cy, 80, cx, cy, size * 0.54);
  baseGrad.addColorStop(0, spec.skyMidHex);
  baseGrad.addColorStop(0.55, spec.tableBaseHex);
  baseGrad.addColorStop(1, '#04060D');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  if (spec.id === 'bg_synthwave') {
    // High-contrast 80s neon laser grid
    ctx.strokeStyle = 'rgba(255, 42, 133, 0.48)';
    ctx.lineWidth = 2.5;
    const step = 48;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 340, 0, Math.PI * 2);
    ctx.stroke();
  } else if (spec.id === 'bg_gold_vault') {
    // Art-Deco sunburst golden floor inlay
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.38)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 140, cy + Math.sin(a) * 140);
      ctx.lineTo(cx + Math.cos(a) * 510, cy + Math.sin(a) * 510);
      ctx.stroke();
    }
    for (const r of [240, 340, 440]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (spec.id === 'bg_royal_velvet') {
    // Imperial wood & gold inlay rings
    ctx.strokeStyle = 'rgba(245, 196, 81, 0.36)';
    ctx.lineWidth = 5;
    for (const r of [270, 360, 450]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.25)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, 315, 0, Math.PI * 2);
    ctx.stroke();
  } else if (spec.id === 'bg_magma_forge') {
    // Glowing lava river fissures across dark basalt floor
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.2;
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.65)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 170, cy + Math.sin(a) * 170);
      ctx.lineTo(cx + Math.cos(a + 0.14) * 320, cy + Math.sin(a + 0.14) * 320);
      ctx.lineTo(cx + Math.cos(a - 0.08) * 490, cy + Math.sin(a - 0.08) * 490);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  } else if (spec.id === 'bg_deep_cosmos') {
    // Celestial observatory rings & constellation arcs
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.45)';
    ctx.lineWidth = 3;
    for (const r of [250, 355, 455]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([8, 12]);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    ctx.beginPath();
    ctx.arc(cx, cy, 405, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (spec.id === 'bg_aurora') {
    // Fractured glacial ice floor with shimmering cyan veins
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 160, cy + Math.sin(a) * 160);
      ctx.lineTo(cx + Math.cos(a + 0.1) * 330, cy + Math.sin(a + 0.1) * 330);
      ctx.lineTo(cx + Math.cos(a - 0.12) * 500, cy + Math.sin(a - 0.12) * 500);
      ctx.stroke();
    }
  } else if (spec.id === 'bg_sakura_night') {
    // Zen stone ripples & scattered pink blossom petals on floor
    ctx.strokeStyle = 'rgba(255, 110, 175, 0.32)';
    ctx.lineWidth = 3;
    for (const r of [250, 310, 370, 430]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 150, 200, 0.42)';
    for (let i = 0; i < 65; i++) {
      const a = i * 2.399;
      const dist = 230 + ((i * 53) % 240);
      ctx.beginPath();
      ctx.ellipse(
        cx + Math.cos(a) * dist,
        cy + Math.sin(a) * dist,
        7,
        4,
        a,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  } else {
    // bg_obsidian: crisp technical studio grid + subtle cyan perimeter halo
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.2)';
    ctx.lineWidth = 2;
    const step = 64;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.42)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 355, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

export interface Background3DHandle {
  particles: THREE.InstancedMesh | null;
  particleSeeds: Array<{ angle: number; radius: number; baseY: number; speed: number; phase: number; scale: number }>;
  orbitRings: THREE.Object3D[];
}

/**
 * Applies the selected background skin to the 3D scene:
 * 360-degree procedural sky dome, themed tabletop surface, fog, rim/fill light colors,
 * and floating ambient 3D particles/rings around the board perimeter.
 */
export function apply3DBackground(
  scene: THREE.Scene,
  bgGroup: THREE.Group,
  tableMat: THREE.MeshStandardMaterial,
  rig: LightRig,
  bgId: string,
  maxAnisotropy: number,
  disposeGroupFn: (obj: THREE.Object3D) => void,
  /** The board on the table is paper and wood: the studio light meant for dark boards would bleach it. */
  paperBoard = false
): Background3DHandle {
  const spec = getBackground3DSpec(bgId);

  // Clean previous background meshes & textures
  disposeGroupFn(bgGroup);
  bgGroup.clear();

  // 1. Scene background, fog, and lighting tint
  scene.background = new THREE.Color(spec.sceneBgHex);
  scene.fog = new THREE.Fog(spec.fogHex, spec.fogNear, spec.fogFar);
  rig.rim.color.set(spec.rimLightHex);
  rig.rim.intensity = spec.rimIntensity;
  rig.fill.color.set(spec.fillLightHex);
  rig.fill.intensity = spec.fillIntensity;
  const lamp = Boolean(spec.lamp);
  rig.hemi.color.set(lamp ? '#FFE9CC' : '#E6F0FF');
  rig.hemi.groundColor.set(lamp ? '#3A2314' : '#1E293B');
  const dim = paperBoard ? 0.5 : 1;
  rig.hemi.intensity = lamp ? 0.24 : 0.96 * dim;
  rig.key.intensity = lamp ? 0.12 : 1.52 * dim;
  rig.rim.intensity *= dim;
  rig.fill.intensity *= dim;
  rig.key.castShadow = rig.shadows && !lamp;
  scene.environmentIntensity = lamp ? 0.24 : dim;
  if (lamp) {
    // a lamp over the player's left shoulder: a pool of light that fades towards the edges
    const spot = new THREE.SpotLight('#FFD9A6', 1240, 0, 0.74, 0.8, 2);
    spot.position.set(-7.5, 17.5, 6.5);
    spot.target.position.set(0.4, 0, 0.6);
    if (rig.shadows) {
      spot.castShadow = true;
      spot.shadow.mapSize.set(2048, 2048);
      spot.shadow.camera.near = 6;
      spot.shadow.camera.far = 42;
      spot.shadow.bias = -0.0004;
      spot.shadow.normalBias = 0.02;
      spot.shadow.radius = 5;
    }
    bgGroup.add(spot, spot.target);
  }

  // 2. Textured tabletop
  if (tableMat.map) {
    tableMat.map.dispose();
  }
  const wood = lamp ? tablePhoto('walnut', 3.3, 3.3, maxAnisotropy) : null;
  // mirrored, so the planks have no visible seam
  if (wood) wood.wrapS = wood.wrapT = THREE.MirroredRepeatWrapping;
  tableMat.map = lamp ? wood : createTabletopTexture(spec, maxAnisotropy);
  tableMat.color.set(lamp ? (wood ? '#E8D8C8' : '#5A3A24') : '#FFFFFF');
  tableMat.roughness = spec.id === 'bg_gold_vault' || spec.id === 'bg_aurora' ? 0.35 : 0.62;
  tableMat.metalness = spec.id === 'bg_gold_vault' || spec.id === 'bg_synthwave' ? 0.32 : 0.14;
  if (lamp) {
    tableMat.roughness = 0.62;
    tableMat.metalness = 0;
  }
  tableMat.needsUpdate = true;

  // 3. 360-degree procedural sky dome
  const skyTex = createSkyDomeTexture(spec);
  const skyGeo = new THREE.SphereGeometry(56, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.position.y = -2;
  bgGroup.add(skyDome);

  // 4. Optional dramatic perimeter architectural halo rings for cosmos / synthwave / aurora / gold_vault
  const orbitRings: THREE.Object3D[] = [];
  if (
    spec.id === 'bg_deep_cosmos' ||
    spec.id === 'bg_synthwave' ||
    spec.id === 'bg_aurora' ||
    spec.id === 'bg_gold_vault'
  ) {
    const ringMat = new THREE.MeshBasicMaterial({
      color: spec.tableLineHex,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(14.8, 0.06, 8, 72), ringMat);
    r1.rotation.x = Math.PI / 2;
    r1.position.y = 0.05;
    bgGroup.add(r1);
    orbitRings.push(r1);

    const r2 = new THREE.Mesh(new THREE.TorusGeometry(17.5, 0.045, 8, 72), ringMat);
    r2.rotation.x = Math.PI / 2 + 0.08;
    r2.position.y = 1.6;
    bgGroup.add(r2);
    orbitRings.push(r2);
  }

  if (spec.particleCount === 0) return { particles: null, particleSeeds: [], orbitRings };

  // 5. Floating ambient 3D particles around the board perimeter (never obscuring board tiles)
  let pGeo: THREE.BufferGeometry;
  if (spec.particleShape === 'petal') {
    pGeo = new THREE.CircleGeometry(0.16, 6);
  } else if (spec.particleShape === 'diamond') {
    pGeo = new THREE.OctahedronGeometry(0.14, 0);
  } else if (spec.particleShape === 'snowflake') {
    pGeo = new THREE.OctahedronGeometry(0.11, 0);
  } else if (spec.particleShape === 'ember') {
    pGeo = new THREE.TetrahedronGeometry(0.12, 0);
  } else {
    pGeo = new THREE.SphereGeometry(0.09, 8, 6);
  }

  const pMat = new THREE.MeshBasicMaterial({
    color: spec.particleHex,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const particles = new THREE.InstancedMesh(pGeo, pMat, spec.particleCount);
  const particleSeeds: Background3DHandle['particleSeeds'] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < spec.particleCount; i++) {
    const angle = (i / spec.particleCount) * Math.PI * 2 + (i % 5) * 0.21;
    const radius = 11.4 + ((i * 37) % 100) * 0.11; // strictly outside board (half-extent ~8.6)
    const baseY = 0.8 + ((i * 53) % 100) * 0.085;
    const speed = 0.25 + ((i * 19) % 100) * 0.006;
    const phase = i * 1.13;
    const scale = 0.65 + ((i * 29) % 100) * 0.008;
    particleSeeds.push({ angle, radius, baseY, speed, phase, scale });

    dummy.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    dummy.rotation.set(phase, angle, phase * 0.5);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    particles.setMatrixAt(i, dummy.matrix);
  }
  particles.instanceMatrix.needsUpdate = true;
  particles.computeBoundingSphere();
  bgGroup.add(particles);

  return { particles, particleSeeds, orbitRings };
}
