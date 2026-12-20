import * as THREE from 'three';

/**
 * Procedural surface detail for token materials, computed in the shader from
 * the object-space position (no textures to load):
 *  - bump: fine relief (fur, silk fibres, scales, stone grain, rubber);
 *  - tint: soft colour mottling;
 *  - veins: marble veins;
 *  - planks: deck boards (dark seams across x);
 *  - glow: emissive taken from the surface colour (fire, embers).
 */

export interface SurfaceDetail {
  /** 'noise' = fbm; 'cells' = round domes like scales or pebbles. */
  kind?: 'noise' | 'cells';
  /** Pattern frequency per object unit, per axis (stretch for fibres). */
  scale?: number | [number, number, number];
  /** Relief strength; 0 turns the bump off. */
  bump?: number;
  /** Brightness variation 0..1 from a low-frequency noise. */
  tint?: number;
  tintScale?: number;
  veins?: { color: string; freq: number; warp: number; width?: number };
  planks?: { freq: number; seam?: number };
  /** Adds the shaded colour times this to the emission. */
  glow?: number;
}

const f = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

const vec3 = (v: number | [number, number, number]) =>
  typeof v === 'number' ? `vec3(${f(v)})` : `vec3(${f(v[0])}, ${f(v[1])}, ${f(v[2])})`;

const vec3c = (hex: string) => {
  const c = new THREE.Color(hex);
  return `vec3(${f(+c.r.toFixed(4))}, ${f(+c.g.toFixed(4))}, ${f(+c.b.toFixed(4))})`;
};

const NOISE_GLSL = /* glsl */ `
varying vec3 vObjPos;
float sdHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float sdNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(sdHash(i), sdHash(i + vec3(1, 0, 0)), f.x), mix(sdHash(i + vec3(0, 1, 0)), sdHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(sdHash(i + vec3(0, 0, 1)), sdHash(i + vec3(1, 0, 1)), f.x), mix(sdHash(i + vec3(0, 1, 1)), sdHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float sdFbm(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * sdNoise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return s;
}
float sdCells(vec3 p) {
  vec3 i = floor(p);
  vec3 fr = fract(p);
  float d = 8.0;
  for (int z = -1; z <= 1; z++)
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec3 o = vec3(float(x), float(y), float(z));
        vec3 r = o + vec3(sdHash(i + o), sdHash(i + o + 11.3), sdHash(i + o + 27.1)) - fr;
        d = min(d, dot(r, r));
      }
  return sqrt(d);
}
`;

/** Adds procedural detail to a standard/physical material (shared program per detail). */
export function withDetail<T extends THREE.MeshStandardMaterial>(mat: T, d: SurfaceDetail): T {
  const scale = vec3(d.scale ?? 60);
  const height =
    d.kind === 'cells'
      ? `(-sdCells(vObjPos * ${scale}) + 0.12 * sdNoise(vObjPos * ${scale} * 3.0))`
      : `sdFbm(vObjPos * ${scale})`;

  let colorCode = '';
  if (d.tint) {
    colorCode += `diffuseColor.rgb *= 1.0 + ${f(d.tint)} * (2.0 * sdFbm(vObjPos * ${f(d.tintScale ?? 18)}) - 1.0);\n`;
  }
  if (d.veins) {
    const w = f(d.veins.width ?? 0.08);
    colorCode += `{
      float vw = sdFbm(vObjPos * ${f(d.veins.freq * 0.6)}) * ${f(d.veins.warp)};
      float vl = abs(sin((vObjPos.x * 0.8 + vObjPos.y * 0.5 + vObjPos.z * 0.3) * ${f(d.veins.freq)} + vw));
      float vm = 1.0 - smoothstep(0.0, ${w}, vl);
      vm += 0.45 * (1.0 - smoothstep(0.0, ${w} * 0.5, abs(sin(vObjPos.y * ${f(d.veins.freq * 1.7)} + vw * 1.6 + 2.0))));
      diffuseColor.rgb = mix(diffuseColor.rgb, ${vec3c(d.veins.color)}, clamp(vm, 0.0, 1.0) * 0.85);
    }\n`;
  }
  if (d.planks) {
    const seam = f(d.planks.seam ?? 0.07);
    colorCode += `{
      float pk = fract(vObjPos.x * ${f(d.planks.freq)});
      float edge = smoothstep(0.0, ${seam}, pk) * smoothstep(1.0, 1.0 - ${seam}, pk);
      float row = sdHash(vec3(floor(vObjPos.x * ${f(d.planks.freq)}), 3.0, 1.0));
      float grain = sdNoise(vec3(vObjPos.x * 160.0, vObjPos.y * 160.0, vObjPos.z * 9.0));
      diffuseColor.rgb *= mix(0.35, 1.0, edge) * (0.85 + 0.25 * row) * (0.88 + 0.22 * grain);
    }\n`;
  }

  const bump = d.bump ?? 0;
  const bumpCode = bump
    ? `{
      float sdH = ${height} * ${f(bump)};
      vec3 sdPx = dFdx(-vViewPosition);
      vec3 sdPy = dFdy(-vViewPosition);
      float sdHx = dFdx(sdH);
      float sdHy = dFdy(sdH);
      vec3 sdR1 = cross(sdPy, normal);
      vec3 sdR2 = cross(normal, sdPx);
      float sdDet = dot(sdPx, sdR1);
      vec3 sdGrad = sign(sdDet) * (sdHx * sdR1 + sdHy * sdR2);
      if (abs(sdDet) > 1e-12) normal = normalize(abs(sdDet) * normal - sdGrad);
    }\n`
    : '';

  const glowCode = d.glow ? `totalEmissiveRadiance += diffuseColor.rgb * ${f(d.glow)};\n` : '';

  const key = `detail:${JSON.stringify(d)}`;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colorCode}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${bumpCode}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glowCode}`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
