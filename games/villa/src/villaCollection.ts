import { VILLA_ROAD_VEHICLES, type VillaRoadVehicle } from './villaFleet.js';

export interface VillaFinish { paint: number; wheels: number; trim: number }
export type VillaFinishField = keyof VillaFinish;
export type VillaCollection = Record<VillaRoadVehicle, VillaFinish>;

const paint = (zh: string, en: string, color: string, metalness: number, roughness: number, coat: number) =>
  ({ zh, en, color, metalness, roughness, coat });
const wheels = (zh: string, en: string, color: string, lip: string, sweep: number, bow = 0) =>
  ({ zh, en, color, lip, sweep, bow });
const trim = (zh: string, en: string, color: string, inset: string, roughness: number) =>
  ({ zh, en, color, inset, roughness });

type Options = {
  paint: readonly ReturnType<typeof paint>[];
  wheels: readonly ReturnType<typeof wheels>[];
  trim: readonly ReturnType<typeof trim>[];
};

// Each list starts with the actual factory stock. Keep indices stable in v1
// saves. The second colour is the turned lip or the recessed seat/door panel.
const catalogue: Record<VillaRoadVehicle, Options> = {
  car: {
    paint: [
      paint('珍珠白', 'Pearl', '#f0f0ed', .28, .222, .10),
      paint('深海蓝', 'Midnight blue', '#163968', .43, .20, .085),
      paint('石榴红', 'Garnet', '#981e34', .36, .19, .095),
      paint('冰川银', 'Glacier silver', '#acbfc9', .44, .26, .16),
      paint('曜石黑', 'Obsidian', '#161a21', .30, .21, .075),
    ],
    wheels: [
      wheels('风刃黑', 'Aero black', '#20292d', '#b7bfc1', 0),
      wheels('铂银五辐', 'Platinum five', '#c9d2d5', '#eef2f2', -.37),
      wheels('涡流钛', 'Titanium swirl', '#707c89', '#2c323c', .16, .085),
      wheels('香槟弧翼', 'Champagne wing', '#c4a77e', '#f3dfbc', -.21, -.12),
    ],
    trim: [
      trim('云白', 'Cloud', '#e2dfd1', '#c4bba8', .86),
      trim('靛蓝灰', 'Indigo', '#293646', '#748492', .68),
      trim('干邑棕', 'Cognac', '#a55c33', '#63392b', .63),
      trim('石墨', 'Graphite', '#28292b', '#53595c', .75),
    ],
  },
  pickup: {
    paint: [
      paint('深湾蓝', 'Harbour blue', '#233747', .39, .23, .11),
      paint('峡谷橙', 'Canyon', '#b85528', .37, .235, .13),
      paint('杉林绿', 'Pine', '#234743', .33, .255, .15),
      paint('荒漠沙', 'Dune', '#c5ad87', .24, .32, .235),
      paint('冰原白', 'Tundra', '#eaebe4', .32, .205, .10),
    ],
    wheels: [
      wheels('原色六辐', 'Cast six', '#b0afa3', '#b0afa3', 0),
      wheels('黑钢', 'Black steel', '#33393b', '#888f8e', -.14, .11),
      wheels('古铜', 'Antique bronze', '#af794a', '#493b30', .21, .105),
      wheels('砂岩银', 'Sandstone', '#dbcdb7', '#8f7558', .04, .235),
    ],
    trim: [
      trim('鞍褐', 'Saddle', '#874e36', '#b88964', .64),
      trim('深苔绿', 'Moss', '#374637', '#82816b', .78),
      trim('烟灰蓝', 'Smoky blue', '#405263', '#a6b0b3', .74),
      trim('亚麻沙', 'Flax', '#dac7aa', '#886950', .80),
    ],
  },
  suv: {
    paint: [
      paint('龙胆蓝', 'Gentian', '#344d67', .43, .205, .104),
      paint('橄榄绿', 'Olive', '#565f40', .39, .23, .135),
      paint('赤霞棕', 'Chestnut', '#70382d', .36, .19, .10),
      paint('珍珠沙', 'Sand pearl', '#d8c8ad', .41, .24, .105),
      paint('玄武岩', 'Basalt', '#343739', .42, .32, .26),
    ],
    wheels: [
      wheels('金铜双辐', 'Bronze twin', '#b89969', '#b7bfc1', 0),
      wheels('墨黑双刃', 'Onyx twin', '#24282c', '#5f6467', -.26),
      wheels('白金扇', 'Platinum fan', '#cbd3d4', '#f1f0e9', .14, .105),
      wheels('烟钛弧', 'Smoked titanium', '#707677', '#c2a483', -.13, -.125),
    ],
    trim: [
      trim('咖啡棕', 'Espresso', '#42362e', '#85705d', .63),
      trim('象牙白', 'Ivory', '#eadfc9', '#b09b84', .71),
      trim('勃艮第红', 'Burgundy', '#742f3d', '#3b242c', .59),
      trim('深杉蓝', 'Petrol', '#25424a', '#718789', .67),
    ],
  },
  roadster: {
    paint: [
      paint('绯红', 'Crimson', '#af1729', .39, .21, .11),
      paint('电光蓝', 'Electric blue', '#174baf', .40, .185, .085),
      paint('极光青', 'Aurora', '#168684', .43, .205, .10),
      paint('日冕橙', 'Solar flare', '#f07218', .31, .195, .08),
      paint('液态银', 'Liquid silver', '#ccd2da', .44, .185, .095),
    ],
    wheels: [
      wheels('黑曜风刃', 'Black blade', '#161c22', '#b7bfc1', 0),
      wheels('锻银六辐', 'Forged six', '#e1e3e1', '#70747c', -.37),
      wheels('旋风金', 'Gold turbine', '#d5a65f', '#44342b', .18, .095),
      wheels('枪灰镰刀', 'Gunmetal', '#7a8494', '#d8e2eb', -.25, -.145),
    ],
    trim: [
      trim('瓷白', 'Porcelain', '#eee9de', '#a49a88', .65),
      trim('黑曜红', 'Black cherry', '#242326', '#a52334', .62),
      trim('海军蓝', 'Navy', '#203652', '#6687a5', .66),
      trim('赭橙', 'Sienna', '#c76a33', '#5e3025', .60),
    ],
  },
  cabriolet: {
    paint: [
      paint('海岸蓝', 'Coastal blue', '#688fa4', .39, .21, .11),
      paint('松石绿', 'Tourmaline', '#165650', .38, .20, .09),
      paint('竞速黄', 'Racing yellow', '#edb82d', .27, .21, .10),
      paint('胭脂红', 'Carmine', '#ae2033', .31, .185, .085),
      paint('月光灰', 'Moonstone', '#b7b1ad', .44, .245, .16),
    ],
    wheels: [
      wheels('黑钻密辐', 'Black diamond', '#161c22', '#b7bfc1', 0),
      wheels('冰银密辐', 'Ice silver', '#dbdddb', '#f1e7d7', -.14),
      wheels('玫瑰金', 'Rose gold', '#c38c66', '#634337', .115, .08),
      wheels('蓝钢螺旋', 'Blued steel', '#526980', '#c2d1df', -.29, -.065),
    ],
    trim: [
      trim('焦糖', 'Caramel', '#c98f5e', '#78442b', .65),
      trim('酒红', 'Merlot', '#732b35', '#381e27', .59),
      trim('奶油白', 'Cream', '#eee0c6', '#988a74', .69),
      trim('深洋蓝', 'Marine', '#1c3555', '#5d7282', .61),
    ],
  },
};

export function villaFinishOptions<K extends VillaFinishField>(id: VillaRoadVehicle, field: K): Options[K] {
  return catalogue[id][field];
}

// Independent records keep one car's preview out of another car's save and
// avoid overwriting other tabs' choices or the house artwork collection.
export const villaFinishKey = (id: VillaRoadVehicle) => 'carrick:villa:vehicle-finish:v1:' + id;
type Reader = Pick<Storage, 'getItem'> | null;
type Writer = Pick<Storage, 'setItem'> | null;
function localStore() {
  try { return window.localStorage; } catch { return null; }
}
const factory = (): VillaFinish => ({ paint: 0, wheels: 0, trim: 0 });
const fields = ['paint', 'wheels', 'trim'] as const;
const valid = (id: VillaRoadVehicle, field: VillaFinishField, n: number) =>
  Number.isInteger(n) && n >= 0 && n < villaFinishOptions(id, field).length;

function read(id: VillaRoadVehicle, store: Reader) {
  const result = factory();
  try {
    const raw = store?.getItem(villaFinishKey(id));
    if (raw && raw.length < 512) {
      const value = JSON.parse(raw);
      if (value?.v === 1) for (const field of fields) {
        if (valid(id, field, value[field])) result[field] = value[field];
      }
    }
  } catch { /* A damaged or unavailable record leaves this car stock. */ }
  return result;
}

export function createVillaCollection(store: Reader = localStore()): VillaCollection {
  return Object.fromEntries(VILLA_ROAD_VEHICLES.map(id => [id, read(id, store)])) as VillaCollection;
}

export function previewVillaFinish(c: VillaCollection, id: VillaRoadVehicle, field: VillaFinishField, n: number) {
  if (!valid(id, field, n) || c[id][field] === n) return false;
  c[id][field] = n;
  return true;
}

export function resetVillaFinish(c: VillaCollection, id: VillaRoadVehicle) {
  Object.assign(c[id], factory());
}

export function restoreVillaFinish(c: VillaCollection, id: VillaRoadVehicle, store: Reader = localStore()) {
  Object.assign(c[id], read(id, store));
}

export function saveVillaFinish(c: VillaCollection, id: VillaRoadVehicle, store: Writer = localStore()) {
  if (!store || !fields.every(field => valid(id, field, c[id][field]))) return false;
  const { paint, wheels, trim } = c[id];
  try {
    store.setItem(villaFinishKey(id), JSON.stringify({ v: 1, paint, wheels, trim }));
    return true;
  } catch { return false; }
}
