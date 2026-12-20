export const library = [
  [
    'fps',
    'FPS',
    {
      zh: {
        genre: '第一人称射击',
        feature: '四种战斗模式',
        description: '在东岬港打响 16 对 16 的占领战。突袭转运大厅，或从二层回廊掩护 AI 队友。',
      },
      en: {
        genre: 'First-person shooter',
        feature: '4 modes',
        description:
          'Fight for East Cape Harbour in a 16v16 battle. Storm the transit hall or cover your AI squad from the upper gallery.',
      },
    },
  ],
  [
    'villa',
    'Villa',
    {
      zh: {
        genre: '生活模拟',
        feature: '私人庄园',
        description: '喂饱宠物，泡一壶茶，再开车穿过庄园。黄昏时分，驾驶私人飞机迎着落日起飞。',
      },
      en: {
        genre: 'Life sim',
        feature: 'Private estate',
        description:
          'Feed your pets and brew a pot of tea. At dusk, drive across the estate and fly your own plane into the sunset.',
      },
    },
  ],
  [
    'reality',
    'Reality',
    {
      zh: {
        genre: '城市驾驶',
        feature: '深圳 · 新加坡',
        description: '在深圳坂田自由驾驶，找个车位倒车入库。也可以前往新加坡文礼，搭上 79 路公交。',
      },
      en: {
        genre: 'Driving sim',
        feature: 'Shenzhen & Singapore',
        description:
          'Drive through Bantian in Shenzhen and reverse into a parking space, or head to Boon Lay in Singapore and catch bus 79.',
      },
    },
  ],
  [
    'utopia',
    'Utopia',
    {
      zh: {
        genre: '城市建造',
        feature: '晴屿湾',
        description: '从一片空地开始，规划晴屿湾的街道。跟着冷链车过桥，看看早餐能否准时送达。',
      },
      en: {
        genre: 'City builder',
        feature: 'Qingyu Bay',
        description:
          'Build a coastal city from an empty plot. Follow the morning delivery truck across the bridge to see if breakfast arrives on time.',
      },
    },
  ],
  [
    'snooker',
    'Snooker',
    {
      zh: {
        genre: '台球竞技',
        feature: '斯诺克',
        description: '在私人包间摆球，练习加塞和走位。再到赛场挑战电脑对手，试试能否一杆清台。',
      },
      en: {
        genre: 'Cue sports',
        feature: 'Snooker',
        description:
          'Practise spin and position in a private room. Then face the computer in the arena and try to clear the table in one break.',
      },
    },
  ],
  [
    'poker',
    'Poker',
    {
      zh: {
        genre: '无限注德州扑克',
        feature: '2 至 10 人桌',
        description: '从单挑到十人满桌，自选筹码和 AI 难度。观察对手的下注，决定跟注、加注还是弃牌。',
      },
      en: {
        genre: 'Texas Hold’em',
        feature: '2–10 seats',
        description:
          'Play no-limit Hold’em heads-up or at a full table of ten. Set the stacks and AI difficulty, then read the bets and call, raise or fold.',
      },
    },
  ],
  [
    'fortune',
    'Fortune',
    {
      zh: {
        genre: '开箱与竞猜',
        feature: '身家里程碑',
        description: '宝石转轮会停在哪一格？刮一张奖券，猜一把骰子，看看你的虚拟身家能点亮几枚勋章。',
      },
      en: {
        genre: 'Games of chance',
        feature: 'Wealth milestones',
        description:
          'Where will the gem reel stop? Scratch a ticket, call the dice and see how many medals your virtual balance can unlock.',
      },
    },
  ],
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
