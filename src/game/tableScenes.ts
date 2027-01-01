import type React from 'react';
import { imageUrl } from './boardSkins';

/**
 * Where the game is played: the backgrounds of the shop as recipes. The cameras look
 * steeply down, so a place is seen mostly as the top of its table and what lies below
 * and behind the table's edge; the sky only shows when the player tilts the view.
 */
export interface TableScene {
  id: string;
  table: {
    photo: string;
    /** Side of one tile of the photo in world units. */
    span: number;
    hex: string;
    /** Colour laid over the photo. */
    tint?: string;
    roughness: number;
    metalness?: number;
    clearcoat?: number;
    /** Half side of the table; without it the table has no edge in sight. */
    half?: number;
    corner?: number;
    rim?: { hex: string; metalness: number; roughness: number; glow?: number };
  };
  /** The ground (or the sky) far below the table. */
  far?: { photo: string; span: number; depth: number; tint: string; drift?: [number, number]; turn?: number };
  /** Where the haze begins and where it hides everything. */
  fog: [near: number, far: number];
  sky: [top: string, middle: string, horizon: string];
  light: {
    sky: string;
    ground: string;
    ambient: number;
    /** Reflections of the room in polished things. */
    room: number;
    lamp: { hex: string; power: number; at: [number, number, number] };
    rim: { hex: string; power: number };
    fill: { hex: string; power: number };
  };
  motes?: { kind: 'petal' | 'snow' | 'ember' | 'dust' | 'car'; count: number; hex: string; glow?: boolean };
  /** Behind the flat board: shade over the photo of the table, strong enough for pale text. */
  flat: { shade: string; light: string; span: number };
}

const LEFT_LAMP: [number, number, number] = [-7.5, 17.5, 6.5];

export const TABLE_SCENES: Record<string, TableScene> = {
  bg_walnut: {
    id: 'bg_walnut',
    table: { photo: 'kvartal_walnut', span: 17, hex: '#5A3A24', tint: '#E8D8C8', roughness: 0.62 },
    fog: [34, 78],
    sky: ['#1C1009', '#2A180E', '#120A06'],
    light: {
      sky: '#FFE9CC', ground: '#3A2314', ambient: 0.24, room: 0.24,
      lamp: { hex: '#FFD9A6', power: 1240, at: LEFT_LAMP },
      rim: { hex: '#C8D4E8', power: 0.12 },
      fill: { hex: '#FFE2BC', power: 0.18 },
    },
    flat: { shade: 'rgba(8, 4, 2, 0.1)', light: 'rgba(255, 200, 130, 0.22)', span: 576 },
  },
  bg_obsidian: {
    id: 'bg_obsidian',
    table: {
      photo: 'bg_obsidian', span: 9, hex: '#10151F', tint: '#FFFFFF', roughness: 0.1, clearcoat: 1,
      half: 9.75, corner: 0.5, rim: { hex: '#8FA3BC', metalness: 1, roughness: 0.25 },
    },
    far: { photo: 'bg_obsidian_far', span: 60, depth: 15, tint: '#FFFFFF' },
    fog: [60, 126],
    sky: ['#04060D', '#0B1530', '#2B3A5C'],
    light: {
      sky: '#DCE8FF', ground: '#2A2218', ambient: 0.4, room: 0.34,
      lamp: { hex: '#F3EEE6', power: 1200, at: LEFT_LAMP },
      rim: { hex: '#7FA8FF', power: 0.5 },
      fill: { hex: '#FFC98E', power: 0.22 },
    },
    motes: { kind: 'car', count: 40, hex: '#FFF1D6', glow: true },
    flat: { shade: 'rgba(4, 7, 14, 0.15)', light: 'rgba(150, 185, 255, 0.16)', span: 420 },
  },
  bg_synthwave: {
    id: 'bg_synthwave',
    table: {
      photo: 'bg_synthwave', span: 8, hex: '#E29A8A', tint: '#E8C4BA', roughness: 0.42, clearcoat: 0.25,
      half: 10, corner: 0.9, rim: { hex: '#FFF3E4', metalness: 0, roughness: 0.35 },
    },
    far: { photo: 'bg_synthwave_far', span: 38, depth: 5, tint: '#E3D2D8', drift: [0.004, 0.0026] },
    fog: [60, 124],
    sky: ['#5A3A92', '#EE6F92', '#FFC896'],
    light: {
      sky: '#FFD9E4', ground: '#B0505E', ambient: 0.52, room: 0.3,
      lamp: { hex: '#FFC496', power: 1180, at: [-12, 13, -3] },
      rim: { hex: '#FF7FB0', power: 0.5 },
      fill: { hex: '#8FDCE8', power: 0.3 },
    },
    flat: { shade: 'rgba(74, 20, 48, 0.62)', light: 'rgba(255, 170, 120, 0.34)', span: 380 },
  },
  bg_sakura_night: {
    id: 'bg_sakura_night',
    table: {
      photo: 'bg_sakura_night', span: 9.5, hex: '#4A3024', tint: '#FFE9DC', roughness: 0.5, clearcoat: 0.15,
      half: 9.9, corner: 0.15, rim: { hex: '#2B1B14', metalness: 0, roughness: 0.6 },
    },
    far: { photo: 'bg_sakura_night_far', span: 54, depth: 6, tint: '#D9DCEA' },
    fog: [50, 118],
    sky: ['#0B0E24', '#262653', '#7B4A78'],
    light: {
      sky: '#D6DAFF', ground: '#4A2E38', ambient: 0.38, room: 0.22,
      lamp: { hex: '#FFD0A8', power: 1180, at: [-8, 16.5, -2] },
      rim: { hex: '#9FB4FF', power: 0.6 },
      fill: { hex: '#FFB3CF', power: 0.3 },
    },
    motes: { kind: 'petal', count: 54, hex: '#FFC3D6' },
    flat: { shade: 'rgba(22, 14, 34, 0.38)', light: 'rgba(255, 170, 200, 0.24)', span: 460 },
  },
  bg_gold_vault: {
    id: 'bg_gold_vault',
    table: {
      photo: 'bg_gold_vault', span: 15, hex: '#C58A35', tint: '#D9BE96', roughness: 0.14, clearcoat: 1,
      half: 10, corner: 1.6, rim: { hex: '#E6B655', metalness: 1, roughness: 0.2 },
    },
    far: { photo: 'bg_gold_vault_far', span: 30, depth: 7, tint: '#F2DDBC' },
    fog: [50, 122],
    sky: ['#1C110A', '#2A190D', '#3A2412'],
    light: {
      sky: '#FFEFD2', ground: '#6B4318', ambient: 0.36, room: 0.42,
      lamp: { hex: '#FFE2B4', power: 1200, at: LEFT_LAMP },
      rim: { hex: '#FFD58A', power: 0.5 },
      fill: { hex: '#FFE9C8', power: 0.25 },
    },
    motes: { kind: 'dust', count: 36, hex: '#FFE3A0', glow: true },
    flat: { shade: 'rgba(38, 20, 6, 0.66)', light: 'rgba(255, 214, 130, 0.30)', span: 520 },
  },
  bg_royal_velvet: {
    id: 'bg_royal_velvet',
    table: {
      photo: 'bg_royal_velvet', span: 6.4, hex: '#7A1420', tint: '#FFFFFF', roughness: 0.95,
      half: 10.5, corner: 0.5, rim: { hex: '#E0AC4C', metalness: 1, roughness: 0.3 },
    },
    far: { photo: 'bg_royal_velvet_far', span: 32, depth: 7, tint: '#C79A78', turn: Math.PI / 4 },
    fog: [50, 120],
    sky: ['#16070B', '#2A0A12', '#3A1610'],
    light: {
      sky: '#FFE0C0', ground: '#5A1620', ambient: 0.28, room: 0.26,
      lamp: { hex: '#FFCF98', power: 1240, at: [-5, 17.5, -5] },
      rim: { hex: '#FFB45E', power: 0.45 },
      fill: { hex: '#FFD9B0', power: 0.22 },
    },
    flat: { shade: 'rgba(28, 4, 8, 0.30)', light: 'rgba(255, 190, 110, 0.26)', span: 300 },
  },
  bg_magma_forge: {
    id: 'bg_magma_forge',
    table: {
      photo: 'bg_magma_forge', span: 13, hex: '#332A26', tint: '#FFF1EA', roughness: 0.85,
      half: 9.8, corner: 0.35, rim: { hex: '#2A1E1A', metalness: 0.1, roughness: 0.7 },
    },
    far: { photo: 'bg_magma_forge_far', span: 36, depth: 13, tint: '#FFD9C4', drift: [0.0011, 0.0016] },
    fog: [56, 124],
    sky: ['#120504', '#4A1208', '#9C3410'],
    light: {
      sky: '#FFD8C0', ground: '#B8380E', ambient: 0.42, room: 0.2,
      lamp: { hex: '#FFD3AC', power: 1180, at: LEFT_LAMP },
      rim: { hex: '#FF6A1E', power: 1.0 },
      fill: { hex: '#FF8A4A', power: 0.35 },
    },
    motes: { kind: 'ember', count: 54, hex: '#FFA24A', glow: true },
    flat: { shade: 'rgba(16, 6, 3, 0.30)', light: 'rgba(255, 110, 40, 0.34)', span: 480 },
  },
  bg_deep_cosmos: {
    id: 'bg_deep_cosmos',
    table: {
      photo: 'bg_deep_cosmos', span: 10.5, hex: '#1A2340', tint: '#FFFFFF', roughness: 0.3, metalness: 0.35, clearcoat: 0.6,
      half: 9.6, corner: 2.2, rim: { hex: '#D9B877', metalness: 1, roughness: 0.22 },
    },
    far: { photo: 'bg_deep_cosmos_far', span: 65, depth: 34, tint: '#FFFFFF', drift: [0.0005, 0.0003] },
    fog: [90, 160],
    sky: ['#04050E', '#0B0A20', '#08081A'],
    light: {
      sky: '#DDE4FF', ground: '#35245E', ambient: 0.4, room: 0.36,
      lamp: { hex: '#FFF0DC', power: 1220, at: LEFT_LAMP },
      rim: { hex: '#8C9CFF', power: 0.7 },
      fill: { hex: '#C79BFF', power: 0.25 },
    },
    motes: { kind: 'dust', count: 40, hex: '#D9E4FF', glow: true },
    flat: { shade: 'rgba(5, 6, 20, 0.20)', light: 'rgba(150, 120, 255, 0.24)', span: 460 },
  },
  bg_aurora: {
    id: 'bg_aurora',
    table: {
      photo: 'bg_aurora', span: 13, hex: '#1D5C77', tint: '#E6F4FA', roughness: 0.12, clearcoat: 1,
      half: 10.1, corner: 2.6, rim: { hex: '#E4F2FA', metalness: 0, roughness: 0.8 },
    },
    far: { photo: 'bg_aurora_far', span: 38, depth: 3.2, tint: '#7FA3C4' },
    fog: [50, 120],
    sky: ['#041024', '#0B3350', '#3C7E92'],
    light: {
      sky: '#CFEFFF', ground: '#2B5C78', ambient: 0.46, room: 0.3,
      lamp: { hex: '#F2F4FF', power: 1120, at: LEFT_LAMP },
      rim: { hex: '#5CF0B8', power: 0.8 },
      fill: { hex: '#A58CFF', power: 0.3 },
    },
    motes: { kind: 'snow', count: 60, hex: '#FFFFFF' },
    flat: { shade: 'rgba(4, 26, 44, 0.42)', light: 'rgba(92, 240, 184, 0.24)', span: 480 },
  },
};

export function getTableScene(bgId?: string): TableScene {
  return (bgId && TABLE_SCENES[bgId]) || TABLE_SCENES.bg_walnut;
}

/** Pictures a place is drawn with in 3D. */
export function scenePhotos(scene: TableScene): string[] {
  return [scene.table.photo, ...(scene.far ? [scene.far.photo] : []), ...(scene.id === 'bg_deep_cosmos' ? ['bg_deep_cosmos_planet'] : [])];
}

/** The same table behind the flat board and the menus of a match. */
export function flatTableStyle(bgId?: string): React.CSSProperties {
  const { flat, table, id } = getTableScene(bgId);
  // the walnut behind text is the calm, darker cut of the photo
  const photo = id === 'bg_walnut' ? 'kvartal_slab' : table.photo;
  return {
    background: [
      `radial-gradient(110% 60% at 50% 30%, ${flat.light}, transparent 66%)`,
      'radial-gradient(130% 90% at 50% 40%, transparent 42%, rgba(4, 2, 2, 0.6))',
      `linear-gradient(${flat.shade}, ${flat.shade})`,
      `url(${imageUrl(photo)}) center / ${flat.span}px`,
      table.hex,
    ].join(', '),
  };
}
