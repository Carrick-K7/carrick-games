import { VILLA_FLIGHT_SCENIC } from './villaFlightRoute.js';

/** World metres. These are game guidance points, at the wheel datum above
 * the estate origin. They are neither camera positions nor teleport targets. */
export interface GrandTour {
  readonly id: string;
  readonly zh: string;
  readonly en: string;
  readonly descriptionZh: string;
  readonly descriptionEn: string;
  readonly posts: typeof VILLA_FLIGHT_SCENIC;
}
const post = (x: number, z: number, y: number, zh: string, en: string) => ({x,z,y,zh,en});

export const GRAND_TOURS: readonly GrandTour[] = [
  {
    id:'valley', zh:'庄园山谷', en:'Estate valley',
    descriptionZh:'沿南牧场回望主宅，掠过果园和北麓雪峰，顺河谷返航。',
    descriptionEn:'Look back at the house from the pasture, then follow the orchard and snowy ridge into the valley.',
    posts:VILLA_FLIGHT_SCENIC,
  },
  {
    id:'golf', zh:'东南果岭', en:'The southern greens',
    descriptionZh:'沿十八洞外缘向西飞，左舷看南侧果岭，转向后从右舷俯瞰发球台和水岸。',
    descriptionEn:'See the outer greens to port on the westbound pass, then the tees and ponds to starboard.',
    posts:[
      post(1090,260,84,'东草甸','East meadow'),
      post(1450,400,126,'东林带','East copse'),
      post(1570,745,119,'十七洞水岸','Seventeenth pond'),
      post(1510,1070,117,'后九洞','Back nine'),
      post(1280,1240,121,'十六洞果岭','Sixteenth green'),
      post(890,1240,131,'南侧果岭','Southern greens'),
      post(535,1220,129,'前九洞','Front nine'),
      post(260,1170,119,'七洞果岭','Seventh green'),
      post(83,890,106,'西林带','West copse'),
      post(98,520,104,'南苑林荫道','South drive'),
      post(400,450,108,'九洞果岭','Ninth green'),
      post(1050,429,124,'发球台','Tee boxes'),
      post(1620,400,135,'东丘','East hill'),
      post(2100,80,132,'跑道外侧','Runway shoulder'),
    ],
  },
  {
    id:'circuit', zh:'上海赛道', en:'Shanghai circuit',
    descriptionZh:'从北侧切入西南赛道，沿长直道和连弯盘旋，再从主宅南侧返场。',
    descriptionEn:'Circle the Shanghai circuit from the north, taking in the long straight and linked bends before turning home.',
    posts:[
      post(1090,260,96,'东草甸','East meadow'),
      post(1390,70,130,'北转弯','North turn'),
      post(1230,-200,141,'雪岭前坡','Snow foothills'),
      post(670,-130,140,'北麓','North ridge'),
      post(90,64,121,'主宅','Main house'),
      post(-400,264,116,'西南林道','Southwest drive'),
      post(-680,480,119,'赛道入口','Circuit entrance'),
      post(-772,730,120,'北发卡弯','Northern hairpin'),
      post(-785,1014,120,'起终点','Start and finish'),
      post(-670,1239,128,'连弯','Linked bends'),
      post(-375,1250,130,'主直道','Main straight'),
      post(-243,990,122,'东侧弯道','Eastern bend'),
      post(-292,670,116,'北弯出口','Hairpin exit'),
      post(-70,412,103,'南苑','South park'),
      post(510,220,115,'机坪南侧','South of the apron'),
      post(1600,-20,127,'东向河谷','Eastbound valley'),
      post(2180,-140,120,'山谷尽头','Valley end'),
    ],
  },
];

export function getGrandTour(flight: {tour?: string}) {
  return GRAND_TOURS.find(t => t.id === flight.tour) ?? GRAND_TOURS[0];
}
