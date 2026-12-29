import { type Kit, cream, gold, ink, iron, glass, paper } from './kit.ts'
import { arc, stem, thin } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as m } from './houseSurface.ts'
import { hipTiles } from './roofTiles.ts'
import { sash } from './academy.ts'
import { pi } from './math.ts'

const wood=0x8d482e, tile=0x546e77, sides=[-1,1]
export function cottage(k:Kit,x:number,i:number){
  const color=[0xfff0d2,0xe6cead,0xffefdf,0xe6e2d9,0xf6e5cd][i+2]
  const door=[0x38705d,0x974839,0x376384,0x287d71,0x99522e][i+2]
  const z=-14.93
  k.box(x,1.858,z,5.66,3.442,4.68,color,63)
  k.box(x,.307,z,5.739,.34,4.786,0xbeb19b,e.stone(5.739,.34,4.786))
  k.add('wedge',x,4.21,z,6.26,1.41,5.4,tile)
  k.box(x,3.47,z,6.302,.161,5.439,cream,e.stone(6.302,.161,5.439))
  k.box(x,3.354,z,5.898,.096,4.993,wood,m.oak)
  for(const s of sides){
    for(const a of sides)
      k.rod(x,4.931,z,x+s*3.138,3.532,z+a*2.705,.098,ink,e.dark,stem)
    for(const a of [-1,0,1])sash(k,x+a*1.784,2.797,z+s*2.341,.959,.681,22+i+a,s<0?pi:0)
    for(const a of sides){
      for(const y of [1.363,2.783])sash(k,x+s*2.83,y,z+a*1.093,1.209,y>2?.776:1.193,11+i+a,s*pi/2)
      sash(k,x+a*1.755,1.352,z+s*2.341,.985,1.13,17+i-a,s<0?pi:0)
    }
  }
  k.add(stem,x,4.977,z,.169,.169,.169,gold,e.bronze)
  k.ball(x,5.092,z,.169,.178,.169,ink,e.steel)
  const near=k.near
  k.near=true
  k.add(hipTiles,x,4.216,z,6.26,1.41,5.4,tile,[93,0,2,14+i])
  k.near=near
  k.add(thin,x,.241,-11.76,4.276,.208,1.73,cream,e.stone(4.276,.208,1.73))
  k.add(thin,x,.194,-10.724,2.39,.114,.367,0xc5ae8a,e.stone(2.39,.114,.367))
  k.add(thin,x,2.247,-12.147,4.356,.121,1.071,wood,m.oak)
  k.box(x,2.334,-12.147,4.466,.061,1.149,tile,e.steel)
  k.box(x,1.268,-12.54,2.096,1.849,.17,wood,m.upright)
  for(const s of sides){
    const u=x+s*.477
    k.add(thin,x+1.92*s,1.271,-11.893,.126,1.87,.129,wood,m.upright)
    k.add(thin,x+1.92*s,.455,-11.893,.218,.224,.217,cream,e.stone(.218,.224,.217))
    k.rod(x+1.92*s,1.832,-11.893,x+1.503*s,2.212,-11.893,.087,wood,m.upright,stem)
    k.add(thin,u,1.223,-12.433,.931,1.749,.088,door,e.steel)
    k.box(u,1.51,-12.372,.814,.994,.046,glass,[31,2,2,201+i])
    k.box(u,1.51,-12.348,.834,.037,.039,paper)
    k.box(u,1.51,-12.348,.039,1.011,.039,paper)
    k.add(thin,u,.657,-12.388,.765,.404,.064,wood,m.upright)
    k.rod(x+s*.118,.929,-12.349,x+s*.118,1.181,-12.349,.041,gold,e.bronze,stem)
    for(const y of [.948,1.167])
      k.rod(x+s*.118,y,-12.397,x+s*.118,y,-12.349,.031,iron,e.steel,stem)
  }
}

const neck=arc([[.12,.507,0],[.202,.598,0],[.198,.831,0],[.31,.901,0]],.079)
export function swan(k:Kit,x:number,z:number){
  k.ball(x,.476,z,.791,.409,.49,paper)
  k.add(neck,x,0,z,1,1,1,cream)
  k.ball(x+.338,.894,z,.253,.218,.202,cream)
  k.ball(x+.483,.851,z,.239,.073,.098,0xef9842)
  k.ball(x+.437,.875,z,.078,.049,.115,ink)
  for(const s of sides){
    k.ball(x+.381,.922,z+s*.085,.039,.038,.036,ink)
    for(let i=0;i<3;i++)
      k.add('orb',x-.142-i*.033,.465+i*.053,z+s*(.193-i*.029),
        .58,.119,.132,i===1?0xfaf1d6:paper,0,0,-.173-.067*i)
  }
  for(let j=0;j<2;j++)
    k.add('lowring',x,.295,z,1.043+.205*j,.719+.179*j,.71,0x87c8cb,0,0,pi/2)
}
