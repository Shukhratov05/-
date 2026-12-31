/** The name of the game, the same in every style. */
export const GAME_NAME = 'Квартал';

export type UiThemeId =
  | 'theme_kvartal'
  | 'theme_dynasty'
  | 'theme_medieval'
  | 'theme_anime'
  | 'theme_cyberpunk'
  | 'theme_steampunk'
  | 'theme_noir';

export interface UiThemeDefinition {
  id: UiThemeId;
  name: string;
  shortName: string;
  eraTag: string;
  heroImage: string;
  /** Hero for upright screens; without one the wide picture is cropped. */
  heroImageTall?: string;
  bgHex: string;
  surfaceHex: string;
  surfaceAltHex: string;
  borderHex: string;
  accentHex: string;
  secondaryHex: string;
  textHex: string;
  mutedHex: string;
  sceneBgHex: string;
  tableHex: string;
  scrimLeft: string;
  scrimMid: string;
  scrimRight: string;
  displayFont: 'serif' | 'sans';
}

export const UI_THEMES: Record<UiThemeId, UiThemeDefinition> = {
  theme_kvartal: {
    id: 'theme_kvartal',
    name: 'Квартал',
    shortName: 'Квартал',
    eraTag: 'Орех · Сукно · Бумага',
    heroImage: '/src/assets/images/kvartal_table_wide.webp',
    heroImageTall: '/src/assets/images/kvartal_table_tall.webp',
    bgHex: '#1B100A',
    surfaceHex: '#2A1A10',
    surfaceAltHex: '#3B2618',
    borderHex: 'rgba(212, 168, 96, 0.36)',
    accentHex: '#DDB05A',
    secondaryHex: '#1C4A37',
    textHex: '#F7ECD6',
    mutedHex: '#C9B292',
    sceneBgHex: '#120A06',
    tableHex: '#3B2416',
    scrimLeft: 'rgba(18, 10, 6, 0.94)',
    scrimMid: 'rgba(18, 10, 6, 0.62)',
    scrimRight: 'rgba(18, 10, 6, 0)',
    displayFont: 'serif',
  },
  theme_dynasty: {
    id: 'theme_dynasty',
    name: 'Императорская Династия',
    shortName: 'Династия',
    eraTag: 'Золотой Дворец · Лак и Шёлк',
    heroImage: '/src/assets/images/theme_dynasty_bg_1795857398008.jpg',
    bgHex: '#120809',
    surfaceHex: '#1B0D0F',
    surfaceAltHex: '#251215',
    borderHex: 'rgba(245, 196, 81, 0.34)',
    accentHex: '#F5C451',
    secondaryHex: '#DC2626',
    textHex: '#FBF5E6',
    mutedHex: '#C9B39B',
    sceneBgHex: '#13090A',
    tableHex: '#1E0E10',
    scrimLeft: 'rgba(18, 8, 9, 0.96)',
    scrimMid: 'rgba(18, 8, 9, 0.78)',
    scrimRight: 'rgba(18, 8, 9, 0.16)',
    displayFont: 'serif',
  },
  theme_medieval: {
    id: 'theme_medieval',
    name: 'Королевское Средневековье',
    shortName: 'Средневековье',
    eraTag: 'Цитадель · Кованая Бронза',
    heroImage: '/src/assets/images/theme_medieval_bg_1795857400613.jpg',
    bgHex: '#100E0C',
    surfaceHex: '#1A1613',
    surfaceAltHex: '#241E19',
    borderHex: 'rgba(217, 155, 67, 0.36)',
    accentHex: '#E8A84C',
    secondaryHex: '#9F1239',
    textHex: '#F7EFE2',
    mutedHex: '#B8AA96',
    sceneBgHex: '#110F0D',
    tableHex: '#1D1814',
    scrimLeft: 'rgba(16, 14, 12, 0.96)',
    scrimMid: 'rgba(16, 14, 12, 0.80)',
    scrimRight: 'rgba(16, 14, 12, 0.18)',
    displayFont: 'serif',
  },
  theme_anime: {
    id: 'theme_anime',
    name: 'Токио Аниме',
    shortName: 'Аниме',
    eraTag: 'Сакура · Сёнэн Поп-Арт',
    heroImage: '/src/assets/images/theme_anime_bg_1795857400313.jpg',
    bgHex: '#0D0B1E',
    surfaceHex: '#161233',
    surfaceAltHex: '#201A47',
    borderHex: 'rgba(255, 62, 138, 0.55)',
    accentHex: '#FF3E8A',
    secondaryHex: '#FFE600',
    textHex: '#FFFFFF',
    mutedHex: '#C4B5FD',
    sceneBgHex: '#0D0B1E',
    tableHex: '#171333',
    scrimLeft: 'rgba(13, 11, 30, 0.94)',
    scrimMid: 'rgba(13, 11, 30, 0.72)',
    scrimRight: 'rgba(13, 11, 30, 0.12)',
    displayFont: 'sans',
  },
  theme_cyberpunk: {
    id: 'theme_cyberpunk',
    name: 'Киберпанк 2099',
    shortName: 'Киберпанк',
    eraTag: 'Мегаполис · Неон-Контур',
    heroImage: '/src/assets/images/title_bg_1795851827304.jpg',
    bgHex: '#07090F',
    surfaceHex: '#0D1322',
    surfaceAltHex: '#131C31',
    borderHex: 'rgba(0, 240, 255, 0.35)',
    accentHex: '#00F0FF',
    secondaryHex: '#FF2A85',
    textHex: '#F1F5F9',
    mutedHex: '#94A3B8',
    sceneBgHex: '#070B16',
    tableHex: '#0B1222',
    scrimLeft: 'rgba(7, 9, 15, 0.96)',
    scrimMid: 'rgba(7, 9, 15, 0.80)',
    scrimRight: 'rgba(7, 9, 15, 0.20)',
    displayFont: 'sans',
  },
  theme_steampunk: {
    id: 'theme_steampunk',
    name: 'Викторианский Стимпанк',
    shortName: 'Стимпанк',
    eraTag: 'Латунь · Часовой Механизм',
    heroImage: '/src/assets/images/theme_steampunk_bg_1795857402612.jpg',
    bgHex: '#130D09',
    surfaceHex: '#1F150E',
    surfaceAltHex: '#2A1D13',
    borderHex: 'rgba(245, 158, 11, 0.40)',
    accentHex: '#F59E0B',
    secondaryHex: '#EA580C',
    textHex: '#FEF3C7',
    mutedHex: '#C7A987',
    sceneBgHex: '#140E09',
    tableHex: '#21160E',
    scrimLeft: 'rgba(19, 13, 9, 0.96)',
    scrimMid: 'rgba(19, 13, 9, 0.78)',
    scrimRight: 'rgba(19, 13, 9, 0.16)',
    displayFont: 'serif',
  },
  theme_noir: {
    id: 'theme_noir',
    name: 'Ар-Деко Нуар',
    shortName: 'Ар-Деко',
    eraTag: '1920-е · Шампань и Мрамор',
    heroImage: '/src/assets/images/theme_noir_bg_1795857404533.jpg',
    bgHex: '#0A0B0D',
    surfaceHex: '#131518',
    surfaceAltHex: '#1C1F24',
    borderHex: 'rgba(226, 194, 117, 0.42)',
    accentHex: '#E2C275',
    secondaryHex: '#10B981',
    textHex: '#F8F6F0',
    mutedHex: '#A6A299',
    sceneBgHex: '#0A0B0D',
    tableHex: '#14161A',
    scrimLeft: 'rgba(10, 11, 13, 0.96)',
    scrimMid: 'rgba(10, 11, 13, 0.78)',
    scrimRight: 'rgba(10, 11, 13, 0.14)',
    displayFont: 'serif',
  },
};

export const UI_THEME_LIST: UiThemeDefinition[] = [
  UI_THEMES.theme_kvartal,
  UI_THEMES.theme_dynasty,
  UI_THEMES.theme_medieval,
  UI_THEMES.theme_anime,
  UI_THEMES.theme_cyberpunk,
  UI_THEMES.theme_steampunk,
  UI_THEMES.theme_noir,
];

/**
 * A seat colour as text. Mixed with the text colour of its surroundings, so it stays
 * readable on dark wood and on paper alike.
 */
export function seatInk(hex: string): string {
  return `color-mix(in srgb, ${hex} 58%, var(--t-text))`;
}

export function getUiTheme(id?: string): UiThemeDefinition {
  if (id && id in UI_THEMES) {
    return UI_THEMES[id as UiThemeId];
  }
  return UI_THEMES.theme_kvartal;
}
