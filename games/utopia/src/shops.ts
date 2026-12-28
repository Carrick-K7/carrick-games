export const hotelNames = ['湾景酒店', '白鹭度假酒店', '珊瑚湾旅馆'] as const
export const towerNames = ['蓝湾环塔', '金穗大厦', '云门双座', '潮旋中心', '棱光大厦', '森屿办公园'] as const
export const shops = [
  { name: '海风咖啡', color: 0xac5341, tags: '咖啡馆 露台' },
  { name: '晨汐烘焙', color: 0xbb7030, tags: '面包 蛋糕' },
  { name: '浅湾花舍', color: 0x985872, tags: '花店 鲜花' },
  { name: '潮声书店', color: 0x3d5267, tags: '图书 阅读' },
  { name: '青禾果铺', color: 0x58813a, tags: '水果 生鲜' },
  { name: '南巷面馆', color: 0xa23e27, tags: '餐厅 餐饮' },
  { name: '山岚茶室', color: 0x2a7059, tags: '茶馆 饮品' },
  { name: '回声唱片', color: 0x534769, tags: '音乐 黑胶' },
  { name: '白帆冰室', color: 0x218298, tags: '冰淇淋 甜点' },
]
const otherStores = [
  17, 18, 20, 23, 27, 31, 43, 54, 58, 66, 70, 73, 578, 584, 589, 597, 601, 606, 610, 613, 616, 619, 623,
]
// Only the named seaside location gets the cafe by default, including in older saves.
export function shopStyle(id: number) {
  const i = otherStores.indexOf(id)
  return id === 19 ? 0 : 1 + ((i < 0 ? id : i) % (shops.length - 1))
}
