export const library = [
  ['fps', 'FPS', '在东岬港集结，选择阵营、装备与战术。', 'Choose a side, gear up and fight for East Cape Harbour.'],
  ['villa', 'Villa', '漫步庄园，照料宠物，驾驶私人飞机。', 'Explore your estate, care for pets and take to the skies.'],
  ['reality', 'Reality', '沿真实街道穿行深圳坂田与新加坡。', 'Drive the streets of Shenzhen and Singapore.'],
  ['utopia', 'Utopia', '建造晴屿湾，走进居民的一天。', 'Build a coastal city and follow its residents through a day.'],
  ['snooker', 'Snooker', '练习走位，挑战一杆清台。', 'Practise position play and build a break.'],
  ['poker', 'Poker', '选择牌桌，开始一局无限注德州扑克。', 'Take a seat for a game of No-Limit Hold’em.'],
  ['fortune', 'Fortune', '开启箱子，收集心仪的藏品。', 'Open cases and build your collection.'],
] as const;

const aliases = new Map([
  ['texashold', 'poker'],
  ['gacha', 'fortune'],
  ['breakwater', 'fps'],
  ['city', 'reality'],
  ['metropolis', 'utopia'],
]);

export function destination(hash: string, query = '') {
  const match = /^#\/?([a-z0-9-]+)\/?$/i.exec(hash);
  if (!match) return;
  const key = match[1].toLowerCase();
  const id = aliases.get(key) ?? key;
  if (library.some(([slug]) => slug === id)) return '/' + id + '/' + query;
  // The frozen API-1 host retains authority over old IDs, including delists.
  return '/legacy/' + query + '#/' + key;
}

export function versionLabel(data: unknown, id: string) {
  if (!data || typeof data !== 'object') return;
  const row = data as Record<string, unknown>;
  if (
    row.schema !== 2 ||
    row.id !== id ||
    typeof row.version !== 'string' ||
    !/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(row.version) ||
    typeof row.revision !== 'string' ||
    !/^[a-f0-9]{40}$/.test(row.revision) ||
    row.base !== `/${id}/releases/${row.version}/${row.revision}/`
  )
    return;
  return 'v' + row.version;
}
