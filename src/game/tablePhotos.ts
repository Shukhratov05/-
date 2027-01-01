import * as THREE from 'three';
import { imageUrl } from './boardSkins';

/** Pictures of wood, stone and cloth for the table and the boards, loaded once each. */
const photos = new Map<string, THREE.Texture>();
const loading = new Map<string, Promise<void>>();

/** Until they arrive (or if they never do) everything is drawn in plain colours. */
export function loadPhotos(files: string[]): Promise<void> {
  return Promise.all(
    files.map((file) => {
      let job = loading.get(file);
      if (!job) {
        job = new Promise<void>((done) => {
          const img = new Image();
          img.onload = () => {
            photos.set(file, new THREE.Texture(img));
            done();
          };
          img.onerror = () => {
            loading.delete(file); // a later board may ask again
            done();
          };
          img.src = imageUrl(file);
        });
        loading.set(file, job);
      }
      return job;
    })
  ).then(() => undefined);
}

export const hasPhotos = (files: string[]) => files.every((f) => photos.has(f));

export function photoImage(file: string): HTMLImageElement | null {
  return (photos.get(file)?.image as HTMLImageElement | undefined) ?? null;
}

/** A picture laid over a surface; the clones share one upload to the GPU. */
export function tablePhoto(
  file: string,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  kind: 'colour' | 'data' = 'colour'
): THREE.Texture | null {
  const base = photos.get(file);
  if (!base) return null;
  const tex = base.clone();
  tex.colorSpace = kind === 'colour' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  // the house walnut is a plain photo: mirrored, its planks have no visible seam
  tex.wrapS = tex.wrapT = file.startsWith('kvartal_') ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

export function canvasTexture(canvas: HTMLCanvasElement, maxAnisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
  return tex;
}
