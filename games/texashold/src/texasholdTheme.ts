export type FeltStyle = 'emerald' | 'midnight' | 'burgundy';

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
      bg: '#070e12', bgInner: '#243537',
      felt: '#0c5146', feltCenter: '#20816a', feltEdge: '#061f20',
      woodOuter: '#22150d', woodMid: '#442817', woodHighlight: '#6b4228',
      railOuter: '#141a18', railMid: '#242e2a', railHighlight: '#49443c', railStitch: 'rgba(214, 184, 124, 0.28)',
      cardBack: '#112634', cardBackMid: '#25465b', cardBackAccent: '#d6b87c',
    },
    light: {
      bg: '#d6cbb9', bgInner: '#fff8e7',
      felt: '#126753', feltCenter: '#299576', feltEdge: '#072f2c',
      woodOuter: '#4c321e', woodMid: '#724d30', woodHighlight: '#9b7049',
      railOuter: '#23302b', railMid: '#31423c', railHighlight: '#4b6159', railStitch: 'rgba(232, 208, 155, 0.36)',
      cardBack: '#142632', cardBackMid: '#2a4a5b', cardBackAccent: '#e4c785',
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
  const red = '#c72840';
  const black = '#142331';
  const suits: readonly [string, string, string, string] = fourColorDeck
    ? ['#c72840', '#1d5fb8', '#167547', '#142331']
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
    inlayLine: dark ? 'rgba(218, 192, 134, 0.24)' : 'rgba(236, 216, 168, 0.32)',
    inlayAccent: dark ? 'rgba(218, 192, 134, 0.42)' : 'rgba(244, 224, 174, 0.5)',
    watermark: dark ? 'rgba(255, 255, 255, 0.045)' : 'rgba(255, 255, 255, 0.065)',
    surface: dark ? 'rgba(14, 24, 21, 0.88)' : 'rgba(252, 253, 252, 0.94)',
    surfaceElevated: dark ? 'rgba(21, 35, 30, 0.94)' : 'rgba(255, 255, 255, 0.97)',
    surfaceMuted: dark ? 'rgba(10, 22, 18, 0.42)' : 'rgba(10, 32, 24, 0.28)',
    border: dark ? 'rgba(165, 206, 189, 0.22)' : 'rgba(20, 44, 34, 0.16)',
    borderStrong: dark ? 'rgba(222, 196, 138, 0.45)' : 'rgba(182, 142, 68, 0.45)',
    primary: dark ? '#70ecd4' : '#005e53',
    gold: dark ? '#e8c474' : '#c9932e',
    goldSoft: dark ? 'rgba(232, 196, 116, 0.22)' : 'rgba(201, 147, 46, 0.2)',
    text: dark ? '#f2f7f4' : '#142620',
    textOnFelt: '#f4f8f5',
    muted: dark ? '#a1b8ad' : '#4f665c',
    mutedOnFelt: 'rgba(228, 240, 234, 0.78)',
    cardFace: '#fdfcf8',
    cardFaceShade: '#efeae0',
    cardBorder: '#d3cec2',
    cardBack: spec.cardBack,
    cardBackMid: spec.cardBackMid,
    cardBackAccent: spec.cardBackAccent,
    cardBackAlt: spec.cardBackAccent,
    suits,
    red,
    black,
    badgeCheckBg: dark ? 'rgba(42, 68, 60, 0.86)' : 'rgba(236, 243, 239, 0.95)',
    badgeCheckText: dark ? '#cde2d8' : '#254237',
    badgeCallBg: dark ? 'rgba(15, 118, 110, 0.34)' : 'rgba(215, 244, 238, 0.96)',
    badgeCallText: dark ? '#8ef5e4' : '#0d5e57',
    badgeRaiseBg: dark ? 'rgba(180, 125, 32, 0.36)' : 'rgba(254, 241, 214, 0.96)',
    badgeRaiseText: dark ? '#f6d58e' : '#8a580e',
    badgeAllInBg: dark ? 'rgba(176, 40, 56, 0.48)' : 'rgba(253, 224, 228, 0.98)',
    badgeAllInText: dark ? '#ffb4bd' : '#9b1c2c',
    badgeFoldBg: dark ? 'rgba(30, 38, 36, 0.65)' : 'rgba(226, 232, 229, 0.85)',
    badgeFoldText: dark ? '#8d9e96' : '#5f7068',
    badgeWinBg: dark ? 'rgba(214, 168, 64, 0.32)' : 'rgba(255, 246, 214, 0.98)',
    badgeWinText: dark ? '#fbe098' : '#7a520a',
    shadow: 'rgba(0, 0, 0, 0.34)',
  };
}
