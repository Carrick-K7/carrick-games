/** Ordered once-only awards. The grant is always 5% of the threshold. */
export const HONORS = [
  { target: 10_000, zh: '白银新贵', en: 'Silver Star' },
  { target: 50_000, zh: '黄金名流', en: 'Gold Elite' },
  { target: 100_000, zh: '翡翠大亨', en: 'Jade Tycoon' },
  { target: 500_000, zh: '蓝钻巨擘', en: 'Diamond Baron' },
  { target: 1_000_000, zh: '百万富翁', en: 'Millionaire' },
  { target: 10_000_000, zh: '千万巨富', en: 'Multimillionaire' },
  { target: 100_000_000, zh: '亿万传奇', en: 'Living Legend' },
].map(tier => ({ ...tier, bonus: tier.target / 20 }));
