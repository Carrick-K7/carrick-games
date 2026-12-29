import { cream, ink, iron, gold, type Kit } from './kit.ts'
import { elevation as m } from './facadeSurface.ts'
import { tideBridge } from './map.ts'
import { sampleAt } from './curves.ts'

const enamel=0x19767b, underside=0x225164
export const pylons=[.36,.64].map(f=>tideBridge.span*f)
const spine=(y:number)=>4.87-(y-.16)/24

// The pylon and cable share a single centreline. Chords on the inside
// of the curve cut the corner, so fix the sockets outboard of the fascia.
export function stay(d:number,side:number,dir:number,index:number) {
  const high=7.24+.411*index,dist=d+dir*(5+2.4*index)
  const top=sampleAt(tideBridge,d,spine(high)*side)
  const foot=sampleAt(tideBridge,dist,5.08*side)
  top.y+=high
  foot.y+=.28
  const dx=top.x-foot.x,dy=top.y-foot.y,dz=top.z-foot.z
  const length=Math.hypot(dx,dy,dz)
  const at=(t:number)=>({x:foot.x+t*dx/length,y:foot.y+t*dy/length,z:foot.z+t*dz/length})
  return {top,foot,length,at}
}

function socket(k:Kit,d:number,s:number,dir:number,i:number) {
  const {foot,at,length}=stay(d,s,dir,i)
  const near=k.near
  k.at(foot.x,foot.y-.28,foot.z,foot.a)
  // The arm spans the gap to the deck. Restrict the outer width below
  // 0.7 so the two innermost anchorages also clear each other at midspan.
  k.box(0,-.281,-.446*s,.545,.247,1.245,underside,m.dark)
  k.rod(0,-.59,-.612*s,0,-.233,.078*s,.189,enamel,m.steel,'b')
  k.add('round',0,-.011,0,.461,.352,.396,cream,m.stone(.461,.352,.396))
  k.box(0,.172,0,.464,.046,.42,enamel,m.steel)
  for(const f of [-1,1]){
    k.add('round',0,.269,f*.128,.338,.195,.048,ink,m.dark)
    k.near=true
    for(const a of [-1,1])k.cyl(a*.193,.207,f*.162,.044,.036,iron,m.steel)
    k.near=near
  }
  k.rod(0,.28,-.174,0,.28,.174,.105,gold,m.bronze)
  k.at()
  function segment(a:number,b:number,dia:number,color:number,rough:number) {
    const p=at(a),q=at(b)
    k.rod(p.x,p.y,p.z,q.x,q.y,q.z,dia,color,[36,rough],'pole')
  }
  segment(0,length,.069,cream,.419)
  segment(-.046,.311,.18,enamel,.324)
  segment(.305,.681,.117,iron,.391)
  segment(length-.549,length,.135,underside,.381)
  k.near=true
  for(const t of [.263,.328,.593,.661,length-.515,length-.345])
    segment(t-.019,t+.019,t<.31?.192:.154,t===.593||t===.263?gold:ink,.309)
  k.near=near
}

export function stayTower(k:Kit,d:number) {
  const p=sampleAt(tideBridge,d)
  k.at(p.x,p.y,p.z,p.a)
  const near=k.near
  for(const s of [-1,1]){
    k.add('round',0,.06,s*4.84,1.34,1.49,.81,enamel,m.steel)
    k.rod(0,.16,s*spine(.16),0,9.52,s*spine(9.52),.436,cream,m.steel,'b')
    k.rod(0,3.31,s*4.66,0,5.78,s*2.26,.295,cream,m.steel,'b')
    k.box(0,1.12,s*4.82,.49,.151,.49,gold,m.bronze)
    k.box(0,.803,s*4.84,1.395,.082,.868,ink,m.dark)
    k.box(0,.877,s*4.84,.784,.081,.751,cream,m.steel)
    k.box(0,8.92,s*4.51,.47,.38,.47,enamel,m.steel)
    k.box(0,9.466,s*4.48,.671,.131,.687,ink,m.dark)
    k.cyl(0,9.58,s*4.48,.405,.135,cream,m.steel)
    k.cyl(0,9.733,s*4.48,.249,.21,0xe2533b,9)
    k.add('orb',0,9.839,s*4.48,.251,.146,.251,0xe2533b,9)
    // Continuous inset on the inner cheek. A maintenance ladder on
    // the seaward face connects the cantilever cap to the top bearing.
    k.rod(0,1.22,s*(spine(1.22)-.219),0,8.899,s*(spine(8.899)-.219),.093,enamel,m.steel,'b')
    for(let i=0;i<4;i++){
      const h=7.24+.411*i
      k.add('round',0,h,s*spine(h),.549,.249,.489,enamel,m.steel)
      k.near=true
      for(const a of [-1,1])for(const b of [-1,1])
        k.rod(a*.257,h,s*spine(h)+.146*b,a*.291,h,s*spine(h)+.146*b,.046,iron,m.steel)
      k.near=near
    }
    k.near=true
    for(const a of [-1,1]){
      k.rod(a*.142,.84,s*(spine(.84)+.302),a*.142,9.46,s*(spine(9.46)+.302),.027,iron,m.steel)
      for(let i=0;i<8;i++){
        const h=1.33+i*1.132
        k.rod(a*.142,h,s*(spine(h)+.19),a*.142,h,s*(spine(h)+.306),.028,enamel,m.steel)
      }
      for(const b of [-1,1])k.cyl(a*.313,.941,s*4.84+b*.297,.079,.064,iron,m.steel)
    }
    for(let j=0;j<46;j++){
      const h=1.017+j*.183,z=s*(spine(h)+.302)
      k.rod(-.152,h,z,.152,h,z,.024,iron,m.steel,'pole')
    }
    k.near=near
  }
  k.box(0,5.73,0,.412,.384,9.14,cream,m.steel)
  k.box(0,5.51,0,.38,.094,5.04,0xffda87,9)
  for(const a of [-1,1]){
    k.box(a*.21,5.803,0,.03,.063,8.777,enamel,m.steel)
    k.box(a*.21,5.623,0,.03,.031,8.806,iron,m.steel)
  }
  for(const s of [-1,1])for(const a of [-1,1])for(let i=0;i<4;i++)socket(k,d,s,a,i)
  k.at()
}

// A crosshead directly beneath each pylon carries the outrigger and twin
// elastomeric bearing stacks. Its lower saddle overlaps the central pier.
export function capBeam(k: Kit,h:number) {
  k.box(0,-.962,0,1.041,.312,10.403,cream,m.stone(1.041,.312,10.403))
  for(const s of [-1,1]){
    k.rod(0,-2.544,s*.446,0,-1.036,s*4.812,.516,enamel,m.steel,'b')
    k.box(0,-.734,s*4.821,1.093,.163,.684,ink,m.dark)
    k.box(0,-.734,s*4.821,1.108,.041,.697,gold,m.bronze)
    k.box(0,-h+1.844,s*1.249,1.226,.167,.065,underside,m.dark)
  }
}
