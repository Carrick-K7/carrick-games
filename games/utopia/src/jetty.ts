import * as T from 'three'
import { type Kit, custom, gold, ink, iron, paper, cream } from './kit.ts'
import { civicPair, stem, thin, turned } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as m } from './houseSurface.ts'
import fine from './cleat.json' with { type: 'json' }
import coarse from './cleatFar.json' with { type: 'json' }

function casting(data:typeof fine){
  return custom(new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(data.position,3))
    .setAttribute('normal',new T.Int16BufferAttribute(data.normal,3,true))
    .setIndex(data.index))
}
export const cleat=civicPair(casting(fine),casting(coarse))
const hex=custom(new T.CylinderGeometry(.5,.5,1,6))
const sides=[-1,1]
const post=turned([[0,0],[.159,0],[.159,1.143],[.188,1.158],[.189,1.186],
  [.179,1.195],[.153,1.2],[.153,1.276],[.139,1.284],[0,1.284]])
const cover=turned([[0,0],[.166,0],[.173,.006],[.173,.038],[.145,.078],
  [.119,.095],[.052,.109],[0,.117]])
const buoy=turned([[0,0],[.063,0],[.097,.051],[.11,.167],[.106,.403],
  [.075,.481],[.055,.504],[.03,.508],[0,.508]])

export function tieDown(k:Kit,x:number,y:number,z:number){
  const near=k.near
  k.near=true
  k.add(cleat,x,y,z,.399,.122,.122,iron,e.steel)
  for(const a of sides)for(const b of sides){
    const u=x+a*.1035,v=z+b*.0365
    k.add(stem,u,y+.006,v,.011,.012,.011,ink,e.dark)
    k.add(hex,u,y+.0155,v,.02,.008,.02,gold,e.bronze)
  }
  k.near=near
}

function postCap(k:Kit,x:number,y:number,z:number){
  k.add(post,x,y-1.192,z,1,1,1,ink,e.dark)
  if(y<1)k.add(stem,x,y-1.728,z,.318,1.08,.318,ink,e.dark)
  k.add(stem,x,y+.064,z,.31,.087,.31,0xfce3a5,9)
  k.add(cover,x,y+.106,z,1,1,1,0xb88646,e.bronze)
}

export function boardwalk(k:Kit,x:number,z:number,width:number,depth:number,top:number,long=false){
  const h=.069
  k.box(x,top-.127,z,width,.121,depth,0x7d4b32,m.oak)
  const n=Math.round((long?depth:width)/.216),pitch=(long?depth:width)/n
  const tint=[0xb47647,0xbe8153,0xc48a5c,0xb67a52,0xb67c4f]
  const near=k.near
  k.near=true
  for(let i=0;i<n;i++){
    const delta=(i-(n-1)*.5)*pitch
    const u=long?x:x+delta,v=long?z+delta:z
    const w=long?width:pitch-.007,d=long?pitch-.007:depth
    k.add(thin,u,top-h/2,v,w,h,d,tint[(i*37+Math.floor(i/3))%tint.length],long?m.oak:m.oak)
    if((i&1)===0)for(const s of sides){
      k.add(stem,u+(long?s*(width/2-.086):0),top+.0005,
        v+(long?0:s*(depth/2-.087)),.021,.004,.021,iron,e.steel)
    }
  }
  k.near=near
  for(const s of sides){
    const u=x+(long?.5*s*(width-.049):0),v=z+(long?0:.5*s*(depth-.049))
    k.box(u,top-.088,v,long?.062:width,.145,long?depth:.062,0x83502b,m.oak)
  }
}

export function finger(k:Kit,z:number,last:boolean){
  for(const s of sides){
    boardwalk(k,7.326*s,z,12.553,1.039,.109)
    postCap(k,s*13.22,.598,z)
    for(const t of [-1,1]){
      const x=s*(6.7+t*3.449)
      tieDown(k,x,.109,z-.279)
      if(!last){
        k.add(buoy,x,-.393,z-.634,1,1,1,cream,e.steel)
        k.rod(x,.146,z-.277,x,.114,z-.634,.017,ink,e.dark,stem)
        k.add(stem,x,-.293,z-.634,.216,.041,.216,0x21556a,e.steel)
      }
    }
    for(const x of [1.385,6.712,12.515])k.cyl(x*s,-.829,z,.227,1.618,ink,e.dark)
  }
}

export function lakePier(k:Kit){
  boardwalk(k,0,10.313,2.597,8.829,.478,true)
  boardwalk(k,0,4.843,8.719,2.103,.491)
  for(const s of sides){
    const x=4*s
    postCap(k,x,1.132,4.844)
    tieDown(k,3.16*s,.491,4.207)
    for(const z of [4.28,5.421])k.cyl(s*2.62,-.13,z,.212,1.01,ink,e.dark)
    for(let i=0;i<5;i++){
      const z=6.25+i*1.948
      k.add(stem,s*1.173,.783,z,.119,.61,.119,0x77523d,m.upright)
      k.add(stem,s*1.173,.022,z,.119,.727,.119,0x77523d,m.upright)
      k.add(stem,s*1.173,1.108,z,.131,.058,.131,iron,e.steel)
      k.add(stem,s*1.173,.53,z,.153,.058,.153,iron,e.steel)
      if(i===4)continue
      for(let j=0;j<6;j++){
        const pt=(t:number)=>.927-.099*Math.sin(t*Math.PI/6)
        k.rod(s*1.173,pt(j),z+j*1.948/6,s*1.173,pt(j+1),z+(j+1)*1.948/6,.033,paper,0,'pole')
      }
    }
  }
}
