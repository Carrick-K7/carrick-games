import { VILLA_ELEVATOR } from './villaElevator.js';

export type LandingShelfId = 'landing-shelf-verse' | 'landing-shelf-field';
type Point = { x: number; y: number; z: number };
export interface LandingBook {
  titleZh: string; title: string; authorZh: string; author: string; noteZh: string; note: string;
  /** One case binding for every part actually on the shelf. Empty string = single volume. */
  parts: readonly string[]; extent?: readonly [zh: string, en: string];
}
const book = (titleZh: string, title: string, authorZh: string, author: string, noteZh: string, note: string,
  parts: readonly string[] = [''], extent?: readonly [string,string]): LandingBook => ({ titleZh, title, authorZh, author, noteZh, note, parts, extent });

export interface LandingShelf {
  id: LandingShelfId; name: string; zh: string; x: number; z: number; yaw: number;
  width: number; depth: number; height: number; decks: readonly number[]; faceX: number; books: readonly LandingBook[];
}
/** The west return flight and the lift both discharge south. A taller writing-room press and a
 * low, turned companion stand in the former family room, not the existing library east of x=17.
 * Local +Z is the reader's side; deck heights are the TOPS of the actual housed boards. */
export const VILLA_LANDING_SHELVES: Readonly<Record<LandingShelfId, LandingShelf>> = {
  'landing-shelf-verse': {
    id: 'landing-shelf-verse', zh: '诗文与日常', name: 'Verse & daily life', x: 5.85, z: 3.68, yaw: Math.PI,
    width: 1.24, depth: .40, height: 1.58, decks: [.485, .790, 1.161], faceX: .210,
    books: [
      book('唐诗三百首', 'Three Hundred Tang Poems', '蘅塘退士（孙洙）选编', 'Selected by Sun Zhu', '读一首五言绝句，看看二十个字能装下多远的山水。', 'Try a five-character quatrain: a whole landscape can fit into twenty characters.', ['五古','七古','五律','七律','五绝','七绝','乐府'], ['家藏按诗体分装 · 七册','Seven house-bound booklets, arranged by verse form']),
      book('诗经', 'The Book of Songs', '先秦诗歌，多为无名氏作', 'Various early Chinese poets, mostly anonymous', '从《国风》听起：芦苇、采菜和水边的人，都曾入歌。', 'Begin with the Airs: reeds, gathered greens and people beside the water all find their way into song.', ['风','雅','颂'], ['风、雅、颂','Airs, Odes, Hymns']),
      book('论语', 'The Analects', '孔子弟子及再传弟子辑录', 'Recorded by disciples of Confucius and their pupils', '留意师生说话的口气，有时一句反问比答案更有意思。', 'Listen for the voices in each exchange; sometimes a teacher’s question is the best line.', ['上论','下论'], ['上论、下论','First and second halves']),
      book('浮生六记', 'Six Records of a Floating Life', '沈复', 'Shen Fu', '看沈复与芸娘怎样把一顿家常饭、一瓶插花过成趣事。', 'Join Shen Fu and Yun as an everyday meal or a vase of flowers becomes an occasion.'),
      book('声律启蒙', 'A Primer of Chinese Prosody', '车万育', 'Che Wanyu', '把相对的两句念给自己听，云和雨、花和鸟会互相应答。', 'Read a pair of lines aloud: clouds answer rain, and flowers answer birds.', ['上','下']),
    ],
  },
  'landing-shelf-field': {
    id: 'landing-shelf-field', zh: '自然与故事', name: 'Nature & stories', x: 8.22, z: 3.25, yaw: -5 * Math.PI / 6,
    width: 1.04, depth: .42, height: 1.22, decks: [.196, .476, .831], faceX: -.224,
    books: [
      book('瓦尔登湖', 'Walden', '亨利·戴维·梭罗', 'Henry David Thoreau', '先翻到写湖的篇章，跟着冰面、微风和倒影辨认季节。', 'Start at the pond and follow the changing ice, breeze and reflections through the seasons.'),
      book('昆虫记', 'Entomological Memories', '让-亨利·法布尔', 'Jean-Henri Fabre', '和法布尔一起蹲下来，看小居民怎样搬土、卷叶，给自己造家。', 'Crouch beside Fabre to watch tiny neighbours shift soil and roll leaves into homes.', ['一','二','三','四','五','六','七','八','九','十'], ['全十集','All ten series']),
      book('绿山墙的安妮', 'Anne of Green Gables', '露西·莫德·蒙哥马利', 'Lucy Maud Montgomery', '陪安妮给熟悉的树和路起新名字，再走一遍就像第一次来。', 'Let Anne rename a familiar tree or road; the next walk feels like the first.'),
      book('小王子', 'The Little Prince', '安托万·德·圣埃克苏佩里', 'Antoine de Saint-Exupéry', '读读那朵玫瑰：浇过的水、挡过的风，让一朵花与众不同。', 'Stay a while with the rose. Watering a flower and sheltering it from the wind make it one of a kind.'),
      book('小妇人', 'Little Women', '路易莎·梅·奥尔科特', 'Louisa May Alcott', '从姐妹们自己排的戏读起，小小客厅也能成为剧场。', 'Begin with the sisters’ homemade play: a sitting room is quite enough for a theatre.', ['上','下']),
    ],
  },
};
export function isLandingShelfId(id: string): id is LandingShelfId {
  return id === 'landing-shelf-verse' || id === 'landing-shelf-field';
}
export const LANDING_LIBRARY_FLOOR = VILLA_ELEVATOR.floors[1];
export function landingShelfPoint(s: LandingShelf, u: number, h: number, v: number): Point {
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
  return { x: s.x + c*u + n*v, y: LANDING_LIBRARY_FLOOR + h, z: s.z - n*u + c*v };
}
const browseDepth = .78, browseRadius = .86;
export const VILLA_LANDING_LIBRARY_HOTSPOTS = Object.values(VILLA_LANDING_SHELVES).map(s => ({
  id: s.id, ...landingShelfPoint(s, 0, 0, browseDepth), radius: browseRadius,
  name: `Browse ${s.name.toLowerCase()}`, zh: `翻看「${s.zh}」`,
  // Outside the recessed name ticket on the front lipping, *not* a floating label over the titles.
  anchor: landingShelfPoint(s, s.faceX, s.decks[2]! - .020, s.depth/2 - .0014),
}));
/** Only the actual front reading apron. A radial hotspot alone can cross the timber back or
 * fire around the end cheek. No dependence on a renderer, a yaw, or the current HUD mode. */
export function landingShelfReachable(id: LandingShelfId, feet: Point): boolean {
  const s = VILLA_LANDING_SHELVES[id], dx = feet.x-s.x, dz=feet.z-s.z, c=Math.cos(s.yaw), n=Math.sin(s.yaw);
  const along = c*dx-n*dz, front = n*dx+c*dz;
  return Math.abs(feet.y-LANDING_LIBRARY_FLOOR) < .32 && front >= s.depth/2 &&
    Math.abs(along) <= s.width/2+.17 && Math.hypot(along,front-browseDepth) < browseRadius;
}
