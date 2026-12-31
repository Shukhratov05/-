import * as THREE from 'three';

/**
 * Short-lived 3D board effects: floating money numbers, purchase ring bursts,
 * build sparkles, plus the persistent "whose turn" marker.
 * Every effect owns its geometry/material/texture and disposes them itself.
 */

export interface BoardEffect {
  object: THREE.Object3D;
  /** Returns false once the effect has finished. t is seconds since start. */
  update(t: number): boolean;
  dispose(): void;
}

interface ScheduledEffect {
  effect: BoardEffect;
  startAt: number;
}

/** Holds running effects; supports delayed starts (e.g. after a token finishes hopping). */
export class BoardFxLayer {
  readonly group = new THREE.Group();
  private items: ScheduledEffect[] = [];

  add(effect: BoardEffect, delaySec = 0, now = performance.now()): void {
    effect.object.visible = delaySec <= 0;
    this.group.add(effect.object);
    this.items.push({ effect, startAt: now + delaySec * 1000 });
    // Cap simultaneous effects so a burst of events can't flood the scene
    while (this.items.length > 40) {
      this.remove(this.items[0]);
    }
  }

  /** Advances all effects; returns true while any effect is still running. */
  update(now = performance.now()): boolean {
    for (const item of [...this.items]) {
      const t = (now - item.startAt) / 1000;
      if (t < 0) continue;
      item.effect.object.visible = true;
      if (!item.effect.update(t)) this.remove(item);
    }
    return this.items.length > 0;
  }

  clear(): void {
    for (const item of [...this.items]) this.remove(item);
  }

  private remove(item: ScheduledEffect): void {
    this.items = this.items.filter((i) => i !== item);
    this.group.remove(item.effect.object);
    item.effect.dispose();
  }
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

function formatAmount(amount: number): string {
  return Math.abs(Math.round(amount)).toLocaleString('ru-RU').replace(/\u00A0/g, ' ');
}

/** "+1 200 M" (green) or "−350 M" (red) text that rises from a token and fades. */
/** A stamp-like word over a tile ("КУПЛЕНО"), in the given colour; pops, holds, fades. */
export function createTextStamp(text: string, color: string, position: THREE.Vector3): BoardEffect {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '800 92px "Bitter", "Manrope", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(18, 10, 6, 0.92)';
  ctx.strokeText(text, 256, 82);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 22;
  ctx.fillText(text, 256, 82);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 21;
  const base = position.clone().add(new THREE.Vector3(0, 0.7, 0));
  sprite.position.copy(base);
  const duration = 1.5;
  return {
    object: sprite,
    update(t) {
      if (t >= duration) return false;
      const p = t / duration;
      // slam in from large, settle, then fade
      const slam = t < 0.16 ? 1.6 - (t / 0.16) * 0.6 : 1;
      sprite.scale.set(3.2 * slam, 1 * slam, 1);
      mat.rotation = -0.12;
      mat.opacity = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
      return true;
    },
    dispose() {
      tex.dispose();
      mat.dispose();
    },
  };
}

export function createMoneyPopup(
  amount: number,
  currencySymbol: string,
  position: THREE.Vector3
): BoardEffect {
  const gain = amount > 0;
  const text = `${gain ? '+' : '−'}${formatAmount(amount)} ${currencySymbol}`;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '700 80px "PT Sans", "Manrope", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(18, 10, 6, 0.92)';
  ctx.strokeText(text, 256, 66);
  ctx.fillStyle = gain ? '#4ADE80' : '#F87171';
  ctx.shadowColor = gain ? 'rgba(74, 222, 128, 0.9)' : 'rgba(248, 113, 113, 0.9)';
  ctx.shadowBlur = 18;
  ctx.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 20;
  const base = position.clone().add(new THREE.Vector3(0, 0.95, 0));
  sprite.position.copy(base);
  const duration = 1.9;

  return {
    object: sprite,
    update(t) {
      if (t >= duration) return false;
      const p = t / duration;
      const pop = Math.min(1, t / 0.18);
      const scale = 0.95 * (0.6 + 0.4 * easeOutCubic(pop));
      sprite.scale.set(scale * 4, scale, 1);
      sprite.position.set(base.x, base.y + easeOutCubic(p) * 0.9, base.z);
      mat.opacity = p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35;
      return true;
    },
    dispose() {
      tex.dispose();
      mat.dispose();
    },
  };
}

/** Expanding glowing ring on the board surface (purchase, landing). */
export function createRingBurst(
  colorHex: string,
  position: THREE.Vector3,
  options: { maxRadius?: number; duration?: number; thickness?: number } = {}
): BoardEffect {
  const { maxRadius = 1.1, duration = 0.9, thickness = 0.12 } = options;
  const geo = new THREE.RingGeometry(1 - thickness, 1, 48);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const ring = new THREE.Mesh(geo, mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(position).add(new THREE.Vector3(0, 0.03, 0));
  ring.renderOrder = 6;

  return {
    object: ring,
    update(t) {
      if (t >= duration) return false;
      const p = t / duration;
      const r = 0.15 + easeOutCubic(p) * maxRadius;
      ring.scale.set(r, r, r);
      mat.opacity = 0.9 * (1 - p);
      return true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** Burst of glowing particles rising and spreading (building, purchase). */
export function createSparkles(colorHex: string, position: THREE.Vector3, count = 18): BoardEffect {
  const geo = new THREE.OctahedronGeometry(0.045, 0);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.position.copy(position);
  mesh.renderOrder = 7;
  mesh.frustumCulled = false;
  const seeds = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    return { a, speed: 0.6 + Math.random() * 0.7, lift: 0.9 + Math.random() * 0.9, spin: Math.random() * 6 };
  });
  const dummy = new THREE.Object3D();
  const duration = 1.0;

  return {
    object: mesh,
    update(t) {
      if (t >= duration) return false;
      const p = t / duration;
      for (let i = 0; i < count; i++) {
        const s = seeds[i];
        const d = easeOutCubic(p) * s.speed * 0.7;
        dummy.position.set(Math.cos(s.a) * d, 0.1 + s.lift * p - 0.7 * p * p, Math.sin(s.a) * d);
        dummy.rotation.set(s.spin * t, s.spin * t * 0.7, 0);
        dummy.scale.setScalar(1 - p * 0.7);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mat.opacity = 1 - p * p;
      return true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      mesh.dispose();
    },
  };
}

/** Scales an object up from nothing with a springy overshoot (new houses/hotels). */
export function createPopIn(object: THREE.Object3D, targetScale: number, duration = 0.55): BoardEffect {
  // The object is owned by its own group (buildings); this effect only animates it.
  const proxy = new THREE.Object3D();
  object.scale.setScalar(0.001);
  return {
    object: proxy,
    update(t) {
      if (t >= duration) {
        object.scale.setScalar(targetScale);
        return false;
      }
      const p = t / duration;
      const spring = 1 + Math.sin(p * Math.PI * 2.2) * Math.exp(-p * 4.5) * 0.35;
      object.scale.setScalar(targetScale * Math.min(1, p * 2.4) * spring);
      return true;
    },
    dispose() {},
  };
}

/** Floating, spinning gem above the active player's token with a pulsing floor ring. */
export class ActiveTurnMarker {
  readonly group = new THREE.Group();
  private gemMat: THREE.MeshStandardMaterial;
  private ringMat: THREE.MeshBasicMaterial;
  private gem: THREE.Mesh;
  private ring: THREE.Mesh;

  constructor() {
    this.gemMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#FFFFFF',
      emissiveIntensity: 1.1,
      roughness: 0.15,
      metalness: 0.3,
      transparent: true,
      opacity: 0.95,
    });
    this.gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), this.gemMat);
    this.gem.scale.set(0.8, 1.35, 0.8);
    this.group.add(this.gem);

    this.ringMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 48), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 5;
    this.group.add(this.ring);
    this.group.visible = false;
  }

  /** On the plain wooden board the marker is painted; on the others it is a light. */
  setColor(hex: string, plain = false): void {
    this.gemMat.color.set(hex);
    this.gemMat.emissive.set(hex);
    this.gemMat.emissiveIntensity = plain ? 0.35 : 1.1;
    this.ringMat.color.set(hex);
    const blending = plain ? THREE.NormalBlending : THREE.AdditiveBlending;
    if (this.ringMat.blending !== blending) {
      this.ringMat.blending = blending;
      this.ringMat.needsUpdate = true;
    }
  }

  /** Follows the token; tokenTop is the height of the token's head above its base. */
  update(elapsed: number, tokenPos: THREE.Vector3 | null, tokenTop: number, animate: boolean): void {
    if (!tokenPos) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    this.group.position.set(tokenPos.x, 0, tokenPos.z);
    const bob = animate ? Math.sin(elapsed * 3.2) * 0.07 : 0;
    this.gem.position.y = tokenPos.y + tokenTop + 0.32 + bob;
    this.gem.rotation.y = animate ? elapsed * 1.8 : 0.4;
    this.ring.position.y = tokenPos.y + 0.02;
    const pulse = animate ? 0.5 + 0.5 * Math.sin(elapsed * 4) : 0.6;
    const s = 1 + pulse * 0.12;
    this.ring.scale.set(s, s, s);
    this.ringMat.opacity = 0.35 + pulse * 0.4;
  }

  dispose(): void {
    this.gem.geometry.dispose();
    this.ring.geometry.dispose();
    this.gemMat.dispose();
    this.ringMat.dispose();
  }
}
