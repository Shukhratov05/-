/**
 * The boards of the shop as recipes: one palette per board, used by the 3D board
 * (threeTableBoard), its printed cells (printedTile) and the flat board (Board2D).
 * No three.js here, so the flat board stays light.
 */

/** A name with a folder (dice/gold_c) lies beside the images folder. */
export const imageUrl = (file: string) => `/src/assets/${file.includes('/') ? file : `images/${file}`}.webp`;

/** Outline of the frame seen from its end, and what stands on its corners. */
export type FrameShape = 'round' | 'moulding' | 'steps' | 'slim' | 'chamfer';
export type CornerShape = 'dome' | 'gem' | 'star' | 'steps' | 'shards' | 'puck';

export interface BoardSkin {
  id: string;
  frame: {
    shape: FrameShape;
    hex: string;
    /** Texture of the frame, its size along the frame in world units, turned for a grain that runs up the picture. */
    photo?: { file: string; span: number; turned?: boolean };
    /** Colour laid over the photo. */
    tint?: string;
    roughness: number;
    metalness?: number;
    clearcoat?: number;
  };
  corner?: { shape: CornerShape; hex: string; metalness: number; roughness: number; glow?: number };
  /** The thin line round the cells and round the middle. */
  line: { hex: string; metalness: number; glow?: number };
  /** The middle of the board; `maps` packs height, roughness and metal into the colour channels. */
  centre: { hex: string; photo: string; repeat?: number; maps?: string; relief?: number; roughness: number; clearcoat?: number; glow?: number };
  cell: {
    stock: string;
    edge: string;
    ink: string;
    price: string;
    tax: string;
    salary: string;
    rule: string;
    /** Light ground: dark ink and dark icons. */
    light: boolean;
    /** Frame round a tapped cell. */
    pick: string;
    /** Material that shows through the print. */
    photo?: { file: string; strength: number };
    /** Own light of the cell: pale print on a dark ground needs it in a dim room. */
    glow: number;
  };
  print: { hex: string; sub: string; font: 'serif' | 'sans'; shade?: string; framed?: boolean; /** Soft ground under the words of the flat board, where they cross an ornament. */ plate?: string };
  decks: { chance: string; treasury: string; ink: string };
  /** Finish of the houses; their colour is the owner's. */
  houses: { roughness: number; metalness: number; clearcoat: number };
}

const PAPER_INKS = { ink: '#241B12', price: '#54260A', tax: '#A82C1E', salary: '#1B6E45', light: true, glow: 0.05, pick: '#EBCB84' } as const;
const PALE_INKS = { ink: '#FFFFFF', tax: '#FFA79B', salary: '#8FE3B4', light: false, glow: 0.3, pick: '#FFE9B0' } as const;
const PAINTED = { roughness: 0.45, metalness: 0, clearcoat: 0.4 } as const;

export const BOARD_SKINS: Record<string, BoardSkin> = {
  board_kvartal: {
    id: 'board_kvartal',
    frame: { shape: 'round', hex: '#4A2D1B', tint: '#9C6B48', photo: { file: 'kvartal_walnut', span: 17, turned: true }, roughness: 0.36, clearcoat: 0.6 },
    line: { hex: '#C79A4B', metalness: 1 },
    centre: { hex: '#1C4A37', photo: 'kvartal_felt', repeat: 2.4, roughness: 0.96 },
    cell: { ...PAPER_INKS, stock: '#F3E8D0', edge: '#E4D3B2', rule: '#3A2A1C' },
    print: { hex: '#F0D494', sub: '#F0D494', font: 'serif', framed: true },
    decks: { chance: '#86180F', treasury: '#27507F', ink: '#F3E8D0' },
    houses: PAINTED,
  },
  board_neon_city: {
    id: 'board_neon_city',
    frame: { shape: 'slim', hex: '#3A4454', roughness: 0.36, metalness: 0.85 },
    corner: { shape: 'puck', hex: '#8DF0FF', metalness: 0, roughness: 0.4, glow: 0.9 },
    line: { hex: '#6FE3F5', metalness: 0, glow: 0.85 },
    centre: { hex: '#141C2B', photo: 'board_neon_city', roughness: 0.78, clearcoat: 0.06, glow: 0.55 },
    cell: { ...PALE_INKS, stock: '#1F2A3D', edge: '#4A5870', rule: '#5F7594', price: '#8DE9F7' },
    print: { hex: '#E9FBFF', sub: '#8DE9F7', font: 'sans', shade: '#04101A' },
    decks: { chance: '#8A1524', treasury: '#144F69', ink: '#F2FBFF' },
    houses: { roughness: 0.3, metalness: 0.35, clearcoat: 0.5 },
  },
  board_emerald_classic: {
    id: 'board_emerald_classic',
    frame: { shape: 'moulding', hex: '#17110E', roughness: 0.22, clearcoat: 1 },
    corner: { shape: 'dome', hex: '#E0B050', metalness: 1, roughness: 0.24 },
    line: { hex: '#E0B050', metalness: 1 },
    centre: { hex: '#0C5A43', photo: 'board_emerald_classic', maps: 'board_emerald_classic_m', roughness: 1, clearcoat: 0.3 },
    cell: { ...PAPER_INKS, stock: '#E4EBD3', edge: '#CFDCC0', rule: '#1D4A39', price: '#0F4631', ink: '#12291F' },
    print: { hex: '#FBE3A4', sub: '#F3DCA0', font: 'serif', shade: '#03241A' },
    decks: { chance: '#7C1519', treasury: '#14523E', ink: '#FBE9BE' },
    houses: { roughness: 0.28, metalness: 0, clearcoat: 0.9 },
  },
  board_cyber_tokyo: {
    id: 'board_cyber_tokyo',
    frame: { shape: 'slim', hex: '#1A0F2B', roughness: 0.16, clearcoat: 1 },
    corner: { shape: 'puck', hex: '#FF5CA6', metalness: 0, roughness: 0.4, glow: 0.8 },
    line: { hex: '#FF5CA6', metalness: 0, glow: 0.7 },
    centre: { hex: '#1A0F2C', photo: 'board_cyber_tokyo', roughness: 0.8, clearcoat: 0.06, glow: 0.6 },
    cell: { ...PALE_INKS, stock: '#2B1B45', edge: '#584080', rule: '#8265AE', price: '#FFD27A' },
    print: { hex: '#FFFFFF', sub: '#FF9DCB', font: 'sans', shade: '#0B0516' },
    decks: { chance: '#A3235E', treasury: '#125C74', ink: '#FFFFFF' },
    houses: { roughness: 0.2, metalness: 0.1, clearcoat: 1 },
  },
  board_imperial_marble: {
    id: 'board_imperial_marble',
    frame: { shape: 'moulding', hex: '#E9ECEF', photo: { file: 'board_marble_slab', span: 5 }, roughness: 0.2, clearcoat: 0.8 },
    corner: { shape: 'gem', hex: '#2450A0', metalness: 0.1, roughness: 0.08 },
    line: { hex: '#D9AE58', metalness: 1 },
    centre: { hex: '#DDE2E8', photo: 'board_imperial_marble', maps: 'board_imperial_marble_m', roughness: 1, clearcoat: 0.25 },
    cell: { ...PAPER_INKS, stock: '#E6E9EC', edge: '#CCD4DD', rule: '#22406E', ink: '#14233D', price: '#163E78', pick: '#F0A93C', photo: { file: 'board_marble_slab', strength: 0.5 } },
    print: { hex: '#1D3763', sub: '#94692A', font: 'serif', shade: '#FFFFFF', plate: '#F3F4F5' },
    decks: { chance: '#80161C', treasury: '#1B3359', ink: '#FBF3DD' },
    houses: { roughness: 0.16, metalness: 0, clearcoat: 1 },
  },
  board_solar_desert: {
    id: 'board_solar_desert',
    frame: { shape: 'moulding', hex: '#CFA468', photo: { file: 'board_sand_slab', span: 4 }, tint: '#F2DDBB', roughness: 0.85 },
    corner: { shape: 'star', hex: '#17A09B', metalness: 0, roughness: 0.14 },
    line: { hex: '#E2B04E', metalness: 1 },
    centre: { hex: '#C89B5F', photo: 'board_solar_desert', maps: 'board_solar_desert_m', relief: 1.6, roughness: 1, clearcoat: 0.25 },
    cell: { ...PAPER_INKS, stock: '#F0DDB6', edge: '#D2AE76', rule: '#0E6668', ink: '#2F1D0E', price: '#07494C', photo: { file: 'board_sand_slab', strength: 0.24 } },
    print: { hex: '#0C5F63', sub: '#8A4F17', font: 'serif', shade: '#FFF0CE', plate: '#E6C998' },
    decks: { chance: '#9A2A10', treasury: '#0B565C', ink: '#FFF3D8' },
    houses: { roughness: 0.2, metalness: 0, clearcoat: 1 },
  },
  board_obsidian_lava: {
    id: 'board_obsidian_lava',
    frame: { shape: 'chamfer', hex: '#2A2320', photo: { file: 'bg_magma_forge', span: 7 }, tint: '#D8CCC6', roughness: 0.8 },
    corner: { shape: 'shards', hex: '#15100F', metalness: 0.2, roughness: 0.06 },
    line: { hex: '#FF7A22', metalness: 0, glow: 1 },
    centre: { hex: '#241814', photo: 'board_obsidian_lava', maps: 'board_obsidian_lava_m', relief: 3, roughness: 1, glow: 0.75 },
    cell: { ...PALE_INKS, stock: '#332925', edge: '#16100E', rule: '#8C5A3E', price: '#FFB066', photo: { file: 'bg_magma_forge', strength: 0.35 } },
    print: { hex: '#FFE3BE', sub: '#FF9C4A', font: 'serif', shade: '#0C0604' },
    decks: { chance: '#8C1C08', treasury: '#2C394B', ink: '#FFEFD9' },
    houses: { roughness: 0.34, metalness: 0.1, clearcoat: 0.6 },
  },
  board_gold_syndicate: {
    id: 'board_gold_syndicate',
    frame: { shape: 'steps', hex: '#D9A441', roughness: 0.26, metalness: 1 },
    corner: { shape: 'steps', hex: '#EBBE62', metalness: 1, roughness: 0.2 },
    line: { hex: '#F2C868', metalness: 1 },
    centre: { hex: '#151112', photo: 'board_gold_syndicate', maps: 'board_gold_syndicate_m', roughness: 1, clearcoat: 0.15, glow: 0.14 },
    cell: { ...PALE_INKS, stock: '#221C18', edge: '#C0913C', rule: '#B98B3A', ink: '#FFF4DA', price: '#F4CB6E' },
    print: { hex: '#FBDD93', sub: '#DDB05A', font: 'serif', shade: '#050303' },
    decks: { chance: '#700F12', treasury: '#162D49', ink: '#F8DC9A' },
    houses: { roughness: 0.2, metalness: 0.45, clearcoat: 0.8 },
  },
  board_arctic_neon: {
    id: 'board_arctic_neon',
    frame: { shape: 'round', hex: '#BFE0EE', photo: { file: 'bg_aurora', span: 6 }, tint: '#FFFFFF', roughness: 0.14, clearcoat: 1 },
    corner: { shape: 'shards', hex: '#BDEBFA', metalness: 0, roughness: 0.08, glow: 0.25 },
    line: { hex: '#E8F4FA', metalness: 1 },
    centre: { hex: '#1D6685', photo: 'board_arctic_neon', maps: 'board_arctic_neon_m', relief: 1.2, roughness: 1, clearcoat: 0.3, glow: 0.06 },
    cell: { ...PAPER_INKS, stock: '#D9E8F1', edge: '#A9CFE2', rule: '#2C6C8E', ink: '#0F2A3C', price: '#0D486A', pick: '#F0A93C' },
    print: { hex: '#FFFFFF', sub: '#CFF0FB', font: 'serif', shade: '#06283C' },
    decks: { chance: '#881A1E', treasury: '#164A76', ink: '#F4FCFF' },
    houses: { roughness: 0.12, metalness: 0, clearcoat: 1 },
  },
};

export function getBoardSkin(boardId: string): BoardSkin {
  return BOARD_SKINS[boardId] ?? BOARD_SKINS.board_kvartal;
}

/** Pictures a board is drawn with in 3D. */
export function boardPhotos(skin: BoardSkin): string[] {
  return [skin.frame.photo?.file, skin.centre.photo, skin.centre.maps, skin.cell.photo?.file].filter((f): f is string => Boolean(f));
}

/**
 * Cells that are not streets are printed on coloured plates, so the eye finds them
 * at once: the decks in the colour of their cards, airports in steel, power in gold.
 */
export interface SpecialPlate {
  ground: string;
  ink: string;
  icon: string;
  /** Light round the cell: a card waits there. */
  glow?: string;
}

export function specialPlate(kind: string, skin: BoardSkin): SpecialPlate | null {
  const { light } = skin.cell;
  switch (kind) {
    case 'chance':
    case 'treasury': {
      const ground = skin.decks[kind];
      return { ground, ink: '#FFFFFF', icon: '#FFD77A', glow: kind === 'chance' ? '#FF8A5C' : '#6FB6FF' };
    }
    case 'station':
      // against the cells around it: dark steel on paper, light steel on a dark board
      return light ? { ground: '#33425B', ink: '#FFFFFF', icon: '#FFFFFF' } : { ground: '#8DA3C2', ink: '#060C16', icon: '#0E2347' };
    case 'utility':
      return { ground: light ? '#EDBE45' : '#CF9A2C', ink: '#1E1302', icon: light ? '#7A3D00' : '#4A2200' };
    default:
      return null;
  }
}
