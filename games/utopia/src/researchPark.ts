import { TorusGeometry } from 'three'
import { custom, type Kit, cream, gold, ink, iron, paper, glass } from './kit.ts'
import { civicPair, thin, stem, shell } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as m } from './houseSurface.ts'

const sides=[-1,1],jade=0x237f78,steel=0xbdc9cf
const angle=.18,sn=Math.sin(angle),cs=Math.cos(angle)
export function arrayMount(k:Kit,x:number,h:number,z:number){
  // Transform each rail in panel space. Legs have different heights at
  // the two ends, but all of the pads land on the terrace at h + .36.
  const layer=(u:number,v:number,w:number,W:number,H:number,D:number,c:number,fx:number|number[])=>{
    k.add('b',x+u,h+.703+cs*v-sn*w,z+sn*v+cs*w,W,H,D,c,fx,0,angle)
  }
  layer(0,0,0,6.812,.116,1.984,steel,e.steel)
  for(let i=-2;i<=2;i++)layer(1.344*i,.061,0,1.316,.031,1.913,0x1b4163,[43,1.316,1.913])
  for(const u of [-2.776,0,2.776]){
    layer(u,-.087,0,.091,.071,1.839,ink,e.dark)
    for(const s of sides){
      const w=.686*s,v=-.112,bottom=h+.36,top=h+.703+cs*v-sn*w
      const d=z+cs*w+sn*v
      k.add(thin,x+u,bottom+.026,d,.259,.052,.251,iron,e.steel)
      k.box(x+u,(bottom+top)/2,d,.068,top-bottom,.074,steel,e.steel)
      k.add(thin,x+u,bottom+.052,d,.105,.023,.105,gold,e.bronze)
    }
    k.rod(x+u,h+.392,z+.631,x+u,h+.702,z-.671,.047,iron,e.steel,stem)
  }
}

export function labDoor(k:Kit,x:number){
  k.add(thin,x,.21,6.074,5.026,.031,1.776,cream,e.stone(5.026,.031,1.776))
  k.box(x,1.143,5.287,4.288,1.853,.172,ink,e.dark)
  for(let j=0;j<4;j++)
    k.box(x+(j-1.5)*1.031,1.105,5.398,.978,1.708,.071,0x366278,[31,1,1,j])
  for(const a of sides){
    k.add(thin,x+a*2.182,1.181,5.393,.189,1.97,.343,steel,e.steel)
    for(const y of [.852,1.449])
      k.rod(x+a*.135,y,5.432,x+a*.135,y,5.53,.032,steel,e.steel,stem)
    k.rod(x+a*.135,.81,5.53,x+a*.135,1.498,5.53,.041,steel,e.steel,stem)
    k.rod(x+a*2.325,2.839,5.263,x+a*2.325,2.287,6.517,.038,steel,e.steel,stem)
    k.box(x+a*2.32,2.238,5.993,.081,.114,1.617,steel,e.steel)
    k.box(x+a*1.65,2.265,5.999,.043,.034,1.552,ink,e.dark)
  }
  k.add(thin,x,2.257,6.751,5.266,.129,.112,steel,e.steel)
  k.box(x,2.269,5.988,5.259,.032,1.531,0x79a7b0,e.balustrade(5.259,1.531))
  k.box(x,2.141,5.607,4.411,.065,.063,cream,9)
  k.box(x,2.169,5.411,4.488,.187,.303,jade,m.oak)
}

const orbital=civicPair(custom(new TorusGeometry(.5,.013,12,168)),custom(new TorusGeometry(.5,.013,6,48)))
export function orbits(k:Kit){
  const z=5.52
  k.add(stem,0,.31,z,4.84,.35,4.84,cream,e.stone(1,1,1))
  k.add(stem,0,.506,z,4.654,.042,4.654,steel,e.steel)
  k.add(stem,0,.542,z,3.964,.041,3.964,0x5c9f9b,14)
  k.add(stem,0,.61,z,1.461,.18,1.461,ink,e.dark)
  for(let i=0;i<3;i++){
    const offset=i*1.04
    const c=[jade,iron,gold][i]
    k.add(orbital,0,2.44,z,3.97,4.39,4.11,c,i===2?e.bronze:e.steel,offset,.53)
    const u=-2.195*Math.sin(.53),x=Math.sin(offset)*u,w=z+Math.cos(offset)*u
    k.add(shell,x,.645,w,.278,.182,.269,c,e.steel)
    k.rod(x,.578,w,x,.719,w,.118,steel,e.steel,stem)
    const a=.196+i*.71,local=1.985*Math.cos(a),dy=2.195*Math.sin(a)
    k.ball(local*Math.cos(offset)+dy*Math.sin(.53)*Math.sin(offset),
      2.44+dy*Math.cos(.53),z-local*Math.sin(offset)+dy*Math.sin(.53)*Math.cos(offset),
      .299,.299,.299,i===2?jade:gold,e.bronze)
  }
}

export function labConnector(k:Kit){
  for(const side of sides){
    const z=.62+1.806*side
    for(let j=-3;j<=3;j++)k.box(j*.958,7.31,z,.073,2.248,.093,steel,e.steel)
    for(const y of [6.407,8.199])k.box(0,y,z,6.793,.087,.121,ink,e.dark)
    for(let j=-3;j<3;j++){
      const y=j%2===0?6.299:8.321
      k.rod(j*.958,y,z,(j+1)*.958,14.62-y,z,.073,steel,e.steel,stem)
    }
    k.add(thin,side*3.119,7.31,z,.207,2.487,.207,jade,e.steel)
  }
  k.box(0,5.99,.62,6.237,.124,3.671,ink,e.dark)
  for(let j=-2;j<=2;j++){
    k.box(j*1.231,5.914,.62,.119,.045,3.805,steel,e.steel)
    k.box(j*1.231,5.887,.62,.046,.017,3.561,paper,9)
  }
}

export function pavilion(k:Kit,x:number){
  for(const s of sides) {
    k.add(thin,x+3.279*s,1.512,14.283,.228,2.834,.249,paper,e.steel)
    k.box(x+s*.371,1.475,14.232,.694,2.372,.094,glass,[31,1,1,22])
  }
  for(let j=-4;j<=4;j++){
    k.box(x+.798*j,1.489,14.248,.064,2.566,.141,ink,e.dark)
    k.rod(x+.978*j,3.626,14.083,x+.978*j,2.964,15.424,.034,ink,e.dark,stem)
  }
  k.box(x,2.846,15.604,8.826,.142,.106,0xc88c55,m.oak)
  k.box(x,.188,14.966,6.842,.093,1.927,cream,e.stone(6.842,.093,1.927))
}
