// Fixed, offline USD comparisons. Dated price sources and units are listed in HANDOFF.md.
export const snapshot = { date: '2025-06-30', goldOz: 3287.45, btc: 107135.33, wti: 66.30 };
const troyGrams = 31.1034768;

export const catalogue = [
  { id: 'ring', name: 'Sterling silver ring', zh: '纯银戒指', price: 120, unit: '枚' },
  { id: 'headphones', name: 'Noise-canceling headphones', zh: '头戴式降噪耳机', price: 550, unit: '副' },
  { id: 'phone', name: 'iPhone 16 Pro Max', zh: 'iPhone 16 Pro Max', price: 1199, unit: '部', msrp: true },
  { id: 'watch', name: 'Diver’s watch', zh: '机械潜水腕表', price: 15000, unit: '枚' },
  { id: 'bag', name: 'Couture handbag', zh: '高定手提包', price: 25000, unit: '只' },
  { id: 'car', name: 'Porsche 911 Carrera', zh: '保时捷 911 Carrera', price: 120100, unit: '辆', msrp: true },
  { id: 'supercar', name: 'V12 supercar', zh: 'V12 超级跑车', price: 400000, unit: '辆' },
  { id: 'luxury', name: 'Luxury limousine', zh: '豪华行政座驾', price: 600000, unit: '辆' },
  { id: 'villa', name: 'Seafront villa', zh: '海滨别墅', price: 3000000, unit: '套' },
  { id: 'yacht', name: 'Luxury yacht', zh: '豪华游艇', price: 10000000, unit: '艘' },
  { id: 'jet', name: 'Private jet', zh: '私人喷气飞机', price: 60000000, unit: '架' },
  { id: 'island', name: 'Tropical island', zh: '私人海岛', price: 100000000, unit: '座' },
  { id: 'arena', name: 'Pro sports franchise', zh: '职业球队', price: 5000000000, unit: '支' },
];

const titles: [number, string, string][] = [
  [0, '初来乍到', 'New arrival'],
  [550, '小有积蓄', 'Saver'],
  [1199, '初露锋芒', 'On the rise'],
  [1e4, '财力渐丰', 'Prosperous'],
  [1e5, '初有身家', 'Rising star'],
  [1e6, '百万富翁', 'Millionaire'],
  [1e7, '千万富翁', 'Multimillionaire'],
  [1e8, '亿万富翁', 'Centimillionaire'],
  [1e9, '十亿富翁', 'Billionaire'],
  [1e10, '商业巨头', 'Tycoon'],
  [1e11, '财富大亨', 'Magnate'],
  [1e12, '万亿富豪', 'Trillionaire'],
  [1e14, '地球首富', 'World’s richest'],
  [1e15, '星际财阀', 'Interstellar magnate'],
];

export function rank(total: number, zh: boolean): string {
  let current = titles[0];
  for (const tier of titles) {
    if (tier[0] > total) break;
    current = tier;
  }
  return current[zh ? 1 : 2];
}

export function equivalentValues(total: number) {
  const grams = total / snapshot.goldOz * troyGrams;
  const notes = Math.floor(total / 100);
  return {
    grams,
    bars: Math.floor(grams / 1000),
    bitcoin: total / snapshot.btc,
    barrels: total / snapshot.wti,
    notes,
    // The gem and paper examples are illustrative assumptions, not market quotes.
    carats: total / 10000,
    stackMm: notes * .11,
    days: total / 10000,
  };
}

export function affordability(total: number, price: number) {
  return Math.floor(total / price);
}
