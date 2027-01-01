/**
 * The dice of the shop as recipes. The surfaces themselves are pictures in src/assets/dice,
 * all six faces on one sheet (1 2 3 over 4 5 6) and all made from one model per skin:
 * _f the lit face for the flat board; _c colour, _n relief, _m roughness and metal for the 3D one.
 */
export interface DiceSkin {
  id: string;
  /** Radius of the rounded edges, in edges of the die. */
  radius: number;
  /** Colour of the body: fills the corners and stands in until the pictures arrive. */
  body: string;
  /** Light of its own: metal stays bright in a dim room, lava glows. */
  glow: number;
  clearcoat: number;
}

const skin = (id: string, radius: number, body: string, glow: number, clearcoat: number): DiceSkin => ({ id, radius, body, glow, clearcoat });

const DICE_SKINS: Record<string, DiceSkin> = Object.fromEntries(
  [
    skin('dice_ivory', 0.14, '#E6D8B6', 0, 0.5),
    skin('dice_plasma', 0.085, '#2B436B', 0.3, 0.35),
    skin('dice_electro', 0.06, '#A31561', 0.16, 1),
    skin('dice_sakura_ivory', 0.17, '#F3ECE6', 0, 1),
    skin('dice_steampunk_brass', 0.075, '#8F5A22', 0.16, 0.3),
    skin('dice_gold', 0.1, '#C2901F', 0.2, 0.2),
    skin('dice_cryo', 0.15, '#A9DAF0', 0.08, 1),
    skin('dice_imperial_jade', 0.16, '#1C7A52', 0.08, 1),
    skin('dice_obsidian_rune', 0.1, '#2A2220', 0.55, 0.35),
    skin('dice_cosmos', 0.13, '#2C1A6E', 0.16, 1),
  ].map((s) => [s.id, s])
);

export function getDiceSkin(id?: string): DiceSkin {
  return (id && DICE_SKINS[id]) || DICE_SKINS.dice_ivory;
}

type Sheet = 'f' | 'c' | 'n' | 'm';
/** Name of a sheet for imageUrl and the texture loader. */
export const diceSheet = (s: DiceSkin, kind: Sheet) => `dice/${s.id.replace('dice_', '')}_${kind}`;

/** Pictures the die is drawn with in 3D. */
export const dicePhotos = (id?: string): string[] => (['c', 'n', 'm'] as const).map((k) => diceSheet(getDiceSkin(id), k));
