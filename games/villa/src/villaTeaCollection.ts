/** The six Chinese processing families, not six levels of oxidation. A caddy is
 * identified by its tea, never by an index in the UI. The timings are this
 * house's suggested *first* infusion in a small lidded bowl, not universal rules. */
export const TEA_FAMILIES = {
  green: { name: 'Green', zh: '绿茶', ink: '#426947' }, white: { name: 'White', zh: '白茶', ink: '#626f67' },
  yellow: { name: 'Yellow', zh: '黄茶', ink: '#8b6929' }, oolong: { name: 'Oolong', zh: '青茶（乌龙茶）', ink: '#5a6756' },
  black: { name: 'Black (hong cha)', zh: '红茶', ink: '#934f38' }, dark: { name: 'Dark (hei cha)', zh: '黑茶', ink: '#614a44' },
} as const;
export type TeaFamily = keyof typeof TEA_FAMILIES;
export type TeaLeafForm = 'blade' | 'curl' | 'bud' | 'sprig' | 'twist' | 'pearl' | 'flake' | 'brick';
export interface TeaLeaf {
  id: string; family: TeaFamily; name: string; zh: string; origin: string; originZh: string;
  dry: string; dryZh: string; liquor: string; liquorZh: string;
  form: TeaLeafForm; dryColour: number; colour: number; celsius: number; seconds: number;
}
function leaf(id: string, family: TeaFamily, zh: string, name: string, originZh: string, origin: string,
  form: TeaLeafForm, dryZh: string, dry: string, dryColour: number, liquorZh: string, liquor: string,
  colour: number, celsius: number, seconds: number): TeaLeaf {
  return { id, family, name, zh, origin, originZh, dry, dryZh, liquor, liquorZh, form, dryColour, colour, celsius, seconds };
}
/** Each sequence of three occupies one physical bay, low to high. */
export const TEA_COLLECTION: readonly TeaLeaf[] = [
  leaf('xihu-longjing','green','明前西湖龙井','Pre-Qingming West Lake Longjing','浙江 · 杭州西湖','West Lake, Hangzhou · Zhejiang',
    'blade','扁平的嫩叶，炒豆香','Flat pressed blades; toasted bean',0x89954b,'嫩黄绿','Pale chartreuse',0xc4ce76,80,55),
  leaf('dongting-biluochun','green','洞庭碧螺春','Dongting Biluochun','江苏 · 苏州太湖洞庭山','Dongting Hills, Taihu · Jiangsu',
    'curl','细芽卷曲披毫，清花香','Downy little spirals; spring blossom',0x829771,'浅碧绿','Light jade',0xb6cd8b,80,45),
  leaf('huangshan-maofeng','green','黄山毛峰','Huangshan Maofeng','安徽 · 黄山','Huangshan · Anhui',
    'sprig','细长芽叶微翘，兰香','Slender upturned shoots; orchid',0x7e903e,'浅杏绿','Apricot green',0xc9ce82,85,50),

  leaf('fuding-yinzhen','white','福鼎白毫银针','Fuding Silver Needle','福建 · 福鼎','Fuding · Fujian',
    'bud','肥壮银芽，鲜笋香','Plump silvery buds; fresh bamboo',0xb1ad8f,'淡象牙黄','Pale ivory straw',0xe1d89b,90,70),
  leaf('zhenghe-mudan','white','政和白牡丹','Zhenghe White Peony','福建 · 政和','Zhenghe · Fujian',
    'sprig','一芽连叶，清甜花香','Buds with open leaves; sweet flowers',0x8e8c60,'杏黄','Apricot gold',0xdac486,90,55),
  leaf('aged-shoumei','white','陈年寿眉','Aged Shou Mei','福建 · 福鼎','Fuding · Fujian',
    'flake','舒展褐叶带梗，枣香','Broad russet leaves and stems; dried date',0x7e6049,'琥珀橙','Amber orange',0xcf9556,98,65),

  leaf('junshan-yinzhen','yellow','君山银针','Junshan Silver Needle','湖南 · 岳阳君山','Junshan Island, Yueyang · Hunan',
    'bud','紧直金芽，甜玉米香','Straight golden buds; sweet corn',0xb3a45f,'清亮鹅黄','Clear primrose',0xe1cc74,85,65),
  leaf('mengding-huangya','yellow','蒙顶黄芽','Mengding Huangya','四川 · 雅安蒙顶山','Mengding Mountain, Ya’an · Sichuan',
    'blade','扁直嫩芽，熟栗香','Flat yellow buds; sweet chestnut',0xa7a151,'麦秆黄','Wheat straw',0xdaca71,85,50),
  leaf('huoshan-huangya','yellow','霍山黄芽','Huoshan Huangya','安徽 · 霍山','Huoshan · Anhui',
    'sprig','雀舌形芽叶，嫩谷香','Sparrow-tongue shoots; tender grain',0x959749,'淡蜜黄','Light honey',0xd7be69,85,60),

  leaf('wuyi-dahongpao','oolong','武夷大红袍','Wuyi Da Hong Pao','福建 · 武夷山','Wuyi Mountains · Fujian',
    'twist','深色长条，焙火与岩韵','Dark, twisted strips; roast and mineral notes',0x634939,'深橙金','Burnished orange',0xbb7938,100,25),
  leaf('anxi-tieguanyin','oolong','安溪铁观音','Anxi Tieguanyin','福建 · 安溪','Anxi · Fujian',
    'pearl','蜻蜓头状卷叶，兰花香','Tightly rolled green knots; orchid',0x626e3e,'明亮金绿','Luminous green-gold',0xc4bb60,95,30),
  leaf('fenghuang-milanxiang','oolong','凤凰单丛·蜜兰香','Fenghuang Milanxiang Dancong','广东 · 潮州凤凰山','Fenghuang Mountain, Chaozhou · Guangdong',
    'twist','细长褐条，蜜兰香','Long, wiry strips; honey and orchid',0x5d4a34,'橘蜜色','Tangerine honey',0xc08d47,98,20),

  leaf('tongmu-jinjunmei','black','桐木金骏眉','Tongmu Jin Jun Mei','福建 · 武夷山桐木','Tongmu, Wuyi Mountains · Fujian',
    'bud','金黑相间细芽，蜜香','Fine dark buds with gold tips; honey',0x886141,'金铜色','Golden copper',0xc28a49,90,30),
  leaf('qimen-gongfu','black','祁门工夫','Keemun Gongfu','安徽 · 祁门','Qimen · Anhui',
    'twist','紧细乌润，花果香','Fine, glossy strands; flowers and stone fruit',0x4f4336,'透红铜色','Bright red copper',0xb66736,90,35),
  leaf('fengqing-dianhong','black','凤庆滇红金针','Fengqing Dianhong Golden Needle','云南 · 凤庆','Fengqing · Yunnan',
    'bud','金毫粗芽，麦芽与可可香','Large golden buds; malt and cocoa',0xb18949,'红琥珀','Red amber',0xb6733c,95,40),

  leaf('menghai-shupu','dark','勐海熟普洱','Menghai Ripe Pu’er','云南 · 勐海','Menghai · Yunnan',
    'brick','饼中撬下的褐条，柔和木香','Loosened dark cake leaves; mellow wood',0x503a30,'深枣红','Deep date red',0x82452f,100,25),
  leaf('wuzhou-liubao','dark','梧州六堡茶','Wuzhou Liu Bao','广西 · 梧州六堡','Liubao, Wuzhou · Guangxi',
    'twist','粗壮乌褐条，陈木香','Coarse dark strands; aged timber',0x584739,'栗红','Chestnut red',0x965333,100,35),
  leaf('anhua-fuzhuan','dark','安化茯砖茶','Anhua Fu Zhuan','湖南 · 安化','Anhua · Hunan',
    'brick','带金花的砖片，谷物甜香','Flecked brick flakes; sweet grain',0x746047,'褐橙色','Deep burnt orange',0xa46737,100,45),
];
const leavesById = new Map(TEA_COLLECTION.map(item => [item.id, item]));
export function teaLeaf(id: string | null): TeaLeaf | undefined { return id === null ? undefined : leavesById.get(id); }
/** All recipes use the same documented scale. 20–70 real seconds → 4–14 simulation seconds. */
export const TEA_TIME_SCALE = 5;
export const teaSteepSeconds = (recipe: TeaLeaf) => recipe.seconds / TEA_TIME_SCALE;
