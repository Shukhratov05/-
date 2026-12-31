import * as THREE from 'three';
import { Clay, type FigureDef } from './figures/kit';
import { car } from './figures/car';
import { crown } from './figures/crown';
import { crystal } from './figures/crystal';
import { dragon } from './figures/dragon';
import { drone } from './figures/drone';
import { kabuto } from './figures/kabuto';
import { knight } from './figures/knight';
import { phoenix } from './figures/phoenix';
import { rocket } from './figures/rocket';
import { tophat } from './figures/tophat';
import { wolf } from './figures/wolf';
import { yacht } from './figures/yacht';

/**
 * Player tokens, built as collectible miniatures: each one is modelled in its
 * own file under figures/, from the tools in figures/kit.ts and sdfSculpt.ts.
 *
 * They are seen mostly at 40-60 px, so every figure is designed from the
 * outline inwards: one clear silhouette, two or three strong values, and only
 * then detail for those who zoom in. The player's colour lives on the stand
 * and, where it is natural, on the figure: car paint, hat ribbon, wolf collar,
 * rotor guards, jib, rocket fins, crown cushion, helmet lacing.
 */

/** Top of the shared stand (see build3DToken). */
const BASE_Y = 0.09;

const FIGURES: Record<string, FigureDef> = {
  token_crystal: crystal,
  token_tophat: tophat,
  token_classic_car: car,
  token_chess_knight: knight,
  token_wolf: wolf,
  token_drone: drone,
  token_yacht: yacht,
  token_rocket: rocket,
  token_crown: crown,
  token_katana_helm: kabuto,
  token_dragon: dragon,
  token_phoenix: phoenix,
};

const fused = new Map<FigureDef, Map<string, THREE.BufferGeometry>>();

/** Builds the figure (without stand) for a token id. */
export function buildTokenFigure(tokenId: string, colorHex: string): THREE.Group {
  const def = FIGURES[tokenId] ?? crystal;
  let parts = fused.get(def);
  if (!parts) {
    const clay = new Clay();
    def.sculpt(clay);
    parts = clay.fuse();
    fused.set(def, parts);
  }
  const materials = def.materials(new THREE.Color(colorHex));
  const g = new THREE.Group();
  g.position.y = BASE_Y;
  parts.forEach((geo, name) => {
    const material = materials[name];
    material.vertexColors = geo.hasAttribute('color');
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // the same meshes serve every player: they must outlive this one figure
    mesh.userData.sharedGeometry = true;
    g.add(mesh);
  });
  return g;
}
