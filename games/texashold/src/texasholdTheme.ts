export type FeltStyle = 'emerald' | 'midnight' | 'burgundy';

// The Latin subset maps digits to tabular figures even on canvas, where the
// CSS font-variant-numeric setting on the controls doesn't apply.
export const TABLE_FONT = '"Holdem Latin", "Holdem SC", system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
export const DISPLAY_FONT = '"Holdem Display", Georgia, "Songti SC", "Noto Serif CJK SC", serif';

export function loadTableFonts(assetUrl: (path: string) => string): FontFace[] {
  if (typeof FontFace === 'undefined' || !document.fonts) return [];
  return [
    ['Holdem Latin', 'table-latin', '200 800'],
    ['Holdem SC', 'table-sc', '100 900'],
    ['Holdem Display', 'display', '665'],
  ].map(([family, file, weight]) => {
    const url = assetUrl(`fonts/${file}.ttf`);
    const face = new FontFace(family, `url(${JSON.stringify(url)})`, { weight, display: 'swap' });
    document.fonts.add(face);
    // Keep the system fallbacks playable on a slow or failed download.
    void face.load().catch(() => {});
    return face;
  });
}

const chips = new Intl.NumberFormat('en-US');

export function chipText(amount: number) {
  return Math.abs(amount) < 1000 ? String(amount) : chips.format(amount);
}

export function tableFont(size: number, weight: number | 'display' = 440) {
  return weight === 'display'
    ? `665 ${Math.round(size)}px ${DISPLAY_FONT}`
    : `${weight} ${Math.round(size)}px ${TABLE_FONT}`;
}

export interface PokerPreferences {
  sound: boolean;
  fourColorDeck: boolean;
  handHint: boolean;
  feltStyle: FeltStyle;
  fastPace: boolean;
}

export const DEFAULT_POKER_PREFS: PokerPreferences = {
  sound: true,
  fourColorDeck: false,
  handHint: true,
  feltStyle: 'emerald',
  fastPace: false,
};

const PREFS_KEY = 'carrick:texashold:prefs:v1';
const FELT_STYLES: readonly FeltStyle[] = ['emerald', 'midnight', 'burgundy'];

export function nextFeltStyle(current: FeltStyle): FeltStyle {
  return FELT_STYLES[(FELT_STYLES.indexOf(current) + 1) % FELT_STYLES.length];
}

export function feltStyleLabel(style: FeltStyle, zh: boolean): string {
  if (style === 'midnight') return zh ? '皇家蓝' : 'Royal Blue';
  if (style === 'burgundy') return zh ? '酒红沙龙' : 'Burgundy';
  return zh ? '祖母绿' : 'Emerald';
}

export function loadPokerPreferences(): PokerPreferences {
  try {
    const raw = window.localStorage?.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_POKER_PREFS };
    const parsed = JSON.parse(raw) as Partial<PokerPreferences>;
    return {
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : DEFAULT_POKER_PREFS.sound,
      fourColorDeck: typeof parsed.fourColorDeck === 'boolean' ? parsed.fourColorDeck : DEFAULT_POKER_PREFS.fourColorDeck,
      handHint: typeof parsed.handHint === 'boolean' ? parsed.handHint : DEFAULT_POKER_PREFS.handHint,
      feltStyle: FELT_STYLES.includes(parsed.feltStyle as FeltStyle) ? (parsed.feltStyle as FeltStyle) : DEFAULT_POKER_PREFS.feltStyle,
      fastPace: typeof parsed.fastPace === 'boolean' ? parsed.fastPace : DEFAULT_POKER_PREFS.fastPace,
    };
  } catch {
    return { ...DEFAULT_POKER_PREFS };
  }
}

export function savePokerPreferences(prefs: PokerPreferences): void {
  try {
    window.localStorage?.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* Storage is optional in private/sandboxed browsing. */
  }
}

export interface PokerPalette {
  dark: boolean;
  feltStyle: FeltStyle;
  /** Room backdrop outer & center glow. */
  bg: string;
  bgInner: string;
  /** Outer hardwood rim. */
  woodOuter: string;
  woodMid: string;
  woodHighlight: string;
  /** Padded leather armrest rail. */
  railOuter: string;
  railMid: string;
  railHighlight: string;
  railStitch: string;
  /** Baize felt gradient + inlay line. */
  felt: string;
  feltCenter: string;
  feltEdge: string;
  feltWeave: string;
  inlayLine: string;
  inlayAccent: string;
  watermark: string;
  /** Seat plaque & HUD surfaces. */
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  borderStrong: string;
  /** Typography & accents. */
  primary: string;
  gold: string;
  goldSoft: string;
  text: string;
  textOnFelt: string;
  muted: string;
  mutedOnFelt: string;
  /** Card stock & inks. */
  cardFace: string;
  cardFaceShade: string;
  cardBorder: string;
  cardBack: string;
  cardBackMid: string;
  cardBackAccent: string;
  cardBackAlt: string;
  /** Suit colors: [hearts, diamonds, clubs, spades]. */
  suits: readonly [string, string, string, string];
  red: string;
  black: string;
  /** Semantic action badges. */
  badgeCheckBg: string;
  badgeCheckText: string;
  badgeCallBg: string;
  badgeCallText: string;
  badgeRaiseBg: string;
  badgeRaiseText: string;
  badgeAllInBg: string;
  badgeAllInText: string;
  badgeFoldBg: string;
  badgeFoldText: string;
  badgeWinBg: string;
  badgeWinText: string;
  shadow: string;
}

const FELT_SPECS: Record<FeltStyle, {
  dark: {
    bg: string; bgInner: string;
    felt: string; feltCenter: string; feltEdge: string;
    woodOuter: string; woodMid: string; woodHighlight: string;
    railOuter: string; railMid: string; railHighlight: string; railStitch: string;
    cardBack: string; cardBackMid: string; cardBackAccent: string;
  };
  light: {
    bg: string; bgInner: string;
    felt: string; feltCenter: string; feltEdge: string;
    woodOuter: string; woodMid: string; woodHighlight: string;
    railOuter: string; railMid: string; railHighlight: string; railStitch: string;
    cardBack: string; cardBackMid: string; cardBackAccent: string;
  };
}> = {
  emerald: {
    dark: {
      bg: '#0c1113', bgInner: '#192422',
      felt: '#104c41', feltCenter: '#226653', feltEdge: '#09221f',
      woodOuter: '#211912', woodMid: '#36281d', woodHighlight: '#544032',
      railOuter: '#0c1213', railMid: '#1b2322', railHighlight: '#343c38', railStitch: 'rgba(213, 195, 156, 0.24)',
      cardBack: '#152528', cardBackMid: '#243a3d', cardBackAccent: '#d6bc8c',
    },
    light: {
      bg: '#efeee9', bgInner: '#fcfbf7',
      felt: '#13584b', feltCenter: '#276e5b', feltEdge: '#0d302b',
      woodOuter: '#3d2b21', woodMid: '#634735', woodHighlight: '#79573f',
      railOuter: '#192322', railMid: '#303a36', railHighlight: '#44504a', railStitch: 'rgba(236, 216, 177, 0.30)',
      cardBack: '#152528', cardBackMid: '#243a3d', cardBackAccent: '#d6bc8c',
    },
  },
  midnight: {
    dark: {
      bg: '#080c12', bgInner: '#101a28',
      felt: '#143350', feltCenter: '#1d4970', feltEdge: '#0b1e31',
      woodOuter: '#1d1613', woodMid: '#3a2a22', woodHighlight: '#5f4638',
      railOuter: '#131720', railMid: '#222938', railHighlight: '#374259', railStitch: 'rgba(202, 186, 146, 0.3)',
      cardBack: '#162844', cardBackMid: '#223d66', cardBackAccent: '#d8c08b',
    },
    light: {
      bg: '#ebeef3', bgInner: '#f7f8fb',
      felt: '#1c466b', feltCenter: '#265c8a', feltEdge: '#122f4a',
      woodOuter: '#473121', woodMid: '#6b4b34', woodHighlight: '#946c4e',
      railOuter: '#202836', railMid: '#2e3a4d', railHighlight: '#475873', railStitch: 'rgba(230, 212, 170, 0.36)',
      cardBack: '#1a3254', cardBackMid: '#274978', cardBackAccent: '#e2ca90',
    },
  },
  burgundy: {
    dark: {
      bg: '#110a0c', bgInner: '#211317',
      felt: '#4a1b24', feltCenter: '#662632', feltEdge: '#2e1016',
      woodOuter: '#1f130d', woodMid: '#3d2417', woodHighlight: '#663e28',
      railOuter: '#1b1416', railMid: '#2d2124', railHighlight: '#47363a', railStitch: 'rgba(222, 190, 128, 0.32)',
      cardBack: '#261f29', cardBackMid: '#382c3d', cardBackAccent: '#dfbf80',
    },
    light: {
      bg: '#f2ece9', bgInner: '#faf7f5',
      felt: '#632632', feltCenter: '#7d3341', feltEdge: '#431820',
      woodOuter: '#4a2e1d', woodMid: '#6e462d', woodHighlight: '#966544',
      railOuter: '#2e2124', railMid: '#402e32', railHighlight: '#5c4449', railStitch: 'rgba(236, 210, 158, 0.38)',
      cardBack: '#2b2430', cardBackMid: '#403447', cardBackAccent: '#e6c989',
    },
  },
};

export function createPokerPalette(dark: boolean, feltStyle: FeltStyle, fourColorDeck: boolean): PokerPalette {
  const spec = FELT_SPECS[feltStyle][dark ? 'dark' : 'light'];
  const red = '#b3283c';
  const black = '#192326';
  const suits: readonly [string, string, string, string] = fourColorDeck
    ? [red, '#1d5fb8', '#167547', black]
    : [red, red, black, black];

  return {
    dark,
    feltStyle,
    bg: spec.bg,
    bgInner: spec.bgInner,
    woodOuter: spec.woodOuter,
    woodMid: spec.woodMid,
    woodHighlight: spec.woodHighlight,
    railOuter: spec.railOuter,
    railMid: spec.railMid,
    railHighlight: spec.railHighlight,
    railStitch: spec.railStitch,
    felt: spec.felt,
    feltCenter: spec.feltCenter,
    feltEdge: spec.feltEdge,
    feltWeave: dark ? 'rgba(255, 255, 255, 0.025)' : 'rgba(255, 255, 255, 0.032)',
    inlayLine: 'rgba(238, 217, 173, 0.22)',
    inlayAccent: dark ? 'rgba(218, 192, 134, 0.42)' : 'rgba(244, 224, 174, 0.5)',
    watermark: dark ? 'rgba(255, 255, 255, 0.045)' : 'rgba(255, 255, 255, 0.065)',
    surface: dark ? 'rgba(14, 24, 21, 0.88)' : 'rgba(252, 253, 252, 0.94)',
    surfaceElevated: dark ? 'rgba(21, 35, 30, 0.94)' : 'rgba(255, 255, 255, 0.97)',
    surfaceMuted: 'rgba(0, 12, 14, 0.085)',
    border: dark ? 'rgba(165, 206, 189, 0.22)' : 'rgba(20, 44, 34, 0.16)',
    borderStrong: dark ? 'rgba(222, 196, 138, 0.45)' : 'rgba(182, 142, 68, 0.45)',
    primary: dark ? '#efdab2' : '#765323',
    gold: dark ? '#e9cca0' : '#a56a26',
    goldSoft: dark ? 'rgba(232, 196, 116, 0.22)' : 'rgba(201, 147, 46, 0.2)',
    text: dark ? '#f6f4ee' : '#192624',
    textOnFelt: '#f4f8f5',
    muted: dark ? '#b1b9b7' : '#535f5d',
    mutedOnFelt: '#cedbd5',
    cardFace: '#fffefa',
    cardFaceShade: '#f6f3eb',
    cardBorder: '#d3cec2',
    cardBack: spec.cardBack,
    cardBackMid: spec.cardBackMid,
    cardBackAccent: spec.cardBackAccent,
    cardBackAlt: spec.cardBackAccent,
    suits,
    red,
    black,
    // Both modes use dark felt. Keep action text equally legible on all three cloths.
    badgeCheckBg: '#09171b73',
    badgeCheckText: '#edf3ef',
    badgeCallBg: '#09171b73',
    badgeCallText: '#edf3ef',
    badgeRaiseBg: '#09171b8a',
    badgeRaiseText: '#ffdda6',
    badgeAllInBg: '#411d26ce',
    badgeAllInText: '#ffcfca',
    badgeFoldBg: '#09171b73',
    badgeFoldText: '#bfcac6',
    badgeWinBg: '#281f17c9',
    badgeWinText: '#ffe5b2',
    shadow: 'rgba(0, 0, 0, 0.34)',
  };
}
