import { shops, shopStyle } from './shops.ts'
import { built, plans, type Kind, type Lot } from './city.ts'

// The style follows the property ID rather than its coordinates. Moving an office or
// growing its next floor should never replace the character of the building.
export const styles: Partial<Record<Kind, readonly string[]>> = {
  shop: shops.map((s) => s.name),
  tower: ['蓝湾环塔', '金穗大厦', '云门双座', '潮旋中心', '棱光大厦', '森屿办公园'],
  flats: ['晴海联排', '青藤联排', '赤陶联排', '月湾联排'],
  hotel: ['湾景酒店', '白鹭度假酒店', '珊瑚湾旅馆'],
}
const curated: Record<number, number> = {
  8: 1,
  9: 5,
  11: 0,
  12: 2,
  13: 4,
  15: 3,
  40: 0,
  41: 3,
  46: 1,
  57: 5,
  598: 2,
  624: 4,
  21: 3,
  24: 0,
  26: 2,
  28: 1,
  30: 2,
  36: 3,
  37: 0,
  39: 1,
  42: 2,
  45: 0,
  47: 3,
  48: 2,
  50: 1,
  51: 0,
  52: 1,
  53: 3,
  56: 3,
  68: 1,
  10: 1,
  16: 2,
  29: 0,
  67: 1,
  600: 2,
}
export const designCount = (kind: Kind) => styles[kind]?.length ?? 1
export const design = (l: Lot) =>
  l.design ??
  (l.kind === 'shop'
    ? shopStyle(l.id)
    : (curated[l.id] ?? l.id * 17 + Math.floor(l.seed / 53)) % designCount(l.kind))
export const isCoffee = (l: Lot) => l.kind === 'shop' && design(l) === 0 && built(l)
export const titleOf = (l: Lot) => styles[l.kind]?.[design(l)] ?? plans[l.kind][0]
export const category: Record<Kind, string> = {
  spire: '地标',
  twin: '地标',
  needle: '地标',
  shell: '地标',
  wheel: '地标',
  tower: '办公',
  flats: '住宅',
  villa: '住宅',
  shop: '商业',
  hotel: '商业',
  mall: '商业',
  bikes: '公共',
  library: '公共',
  clinic: '公共',
  hospital: '公共',
  fire: '公共',
  police: '公共',
  school: '公共',
  park: '公园',
  garden: '公园',
  campus: '公共',
  lab: '办公',
  market: '商业',
  lake: '公园',
  marina: '商业',
  depot: '交通',
}
export const numberOf = (l: Lot) => '#' + String(l.id).padStart(3, '0')
