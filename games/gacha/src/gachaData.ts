// Keep the five original storage keys so historic tier counts survive the new vault.
export type GachaTierId = 'milspec' | 'restricted' | 'classified' | 'covert' | 'rarespecial';

export interface GachaTier {
  id: GachaTierId;
  name: string;
  nameZh: string;
  color: string;
  glow: string;
  odds: number;
}

export interface GachaItem {
  id: string;
  name: string;
  nameZh: string;
  reward: number;
  hue: number;
  cut: 'brilliant' | 'octagon' | 'pear' | 'oval' | 'kite';
}

export const GACHA_TIERS: GachaTier[] = [
  { id: 'milspec', name: 'Crystal', nameZh: '晶石', color: '#519cff', glow: '#519cff44', odds: .55 },
  { id: 'restricted', name: 'Rare', nameZh: '珍稀', color: '#a574ff', glow: '#a574ff55', odds: .35 },
  { id: 'classified', name: 'Fine', nameZh: '典藏', color: '#f45ad2', glow: '#f45ad255', odds: .09 },
  { id: 'covert', name: 'Royal', nameZh: '御藏', color: '#ff5458', glow: '#ff545866', odds: .0099 },
  { id: 'rarespecial', name: 'Legend', nameZh: '传世', color: '#ffca53', glow: '#ffca5377', odds: .0001 },
];
export const GACHA_TIER_MAP = new Map(GACHA_TIERS.map(t => [t.id, t]));
export const GACHA_TIER_ORDER = GACHA_TIERS.map(t => t.id);

function gem(id: string, name: string, nameZh: string, reward: number, hue: number, cut: GachaItem['cut']): GachaItem {
  return { id, name, nameZh, reward, hue, cut };
}

// Every stone within a grade is equally likely. Values are simulated prizes.
export const GACHA_POOL: Record<GachaTierId, GachaItem[]> = {
  milspec: [
    gem('quartz', 'Ice quartz', '冰晶石', 5, 194, 'kite'),
    gem('rose', 'Rose quartz', '蔷薇石英', 15, 341, 'oval'),
    gem('citrine', 'Citrine', '黄水晶', 25, 38, 'octagon'),
    gem('amethyst', 'Amethyst', '紫水晶', 35, 272, 'brilliant'),
    gem('peridot', 'Peridot', '橄榄石', 45, 90, 'pear'),
  ],
  restricted: [
    gem('topaz', 'Blue topaz', '蓝托帕石', 50, 203, 'octagon'),
    gem('tourmaline', 'Tourmaline', '碧玺', 55, 168, 'kite'),
    gem('garnet', 'Garnet', '石榴石', 60, 355, 'oval'),
    gem('aquamarine', 'Aquamarine', '海蓝宝石', 65, 187, 'brilliant'),
  ],
  classified: [
    gem('tanzanite', 'Tanzanite', '坦桑石', 75, 240, 'pear'),
    gem('spinel', 'Pink spinel', '粉尖晶石', 90, 323, 'kite'),
    gem('emerald', 'Emerald', '祖母绿', 110, 151, 'octagon'),
  ],
  covert: [
    gem('ruby', 'Royal ruby', '鸽血红宝石', 160, 348, 'pear'),
    gem('sapphire', 'Royal sapphire', '皇家蓝宝石', 340, 223, 'oval'),
  ],
  rarespecial: [
    gem('sunburst', 'Solar diamond', '日冕金钻', 3000, 46, 'brilliant'),
    gem('aurora', 'Aurora diamond', '极光蓝钻', 20000, 183, 'brilliant'),
  ],
};
export const CASE_EXPECTED = GACHA_TIERS.reduce((sum, tier) => {
  const pool = GACHA_POOL[tier.id];
  return sum + tier.odds * pool.reduce((n, item) => n + item.reward, 0) / pool.length;
}, 0);

export interface GachaRoll { tier: GachaTier; item: GachaItem }

export function rollGachaTier(rng = Math.random): GachaTierId {
  // Use integer cumulative boundaries so a roll at 0.9999 enters the final grade.
  const value = rng() * 10000;
  let cursor = 0;
  for (const tier of GACHA_TIERS) {
    cursor += Math.round(tier.odds * 10000);
    if (value < cursor) return tier.id;
  }
  return 'rarespecial';
}

export function rollGachaItem(rng = Math.random): GachaRoll {
  const tier = GACHA_TIER_MAP.get(rollGachaTier(rng))!;
  const pool = GACHA_POOL[tier.id];
  return { tier, item: pool[Math.min(pool.length - 1, Math.floor(Math.max(0, rng()) * pool.length))] };
}

export function gachaOddsAreValid() {
  return GACHA_TIERS.every(t => t.odds > 0 && t.odds === Math.round(t.odds * 10000) / 10000) &&
    GACHA_TIERS.reduce((sum, t) => sum + Math.round(t.odds * 10000), 0) === 10000;
}
