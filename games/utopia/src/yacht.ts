import * as T from 'three'
import { type Kit, custom, paper, cream, iron, gold, glass, ink } from './kit.ts'
import { arc, civicPair, shell, stem, thin } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as m } from './houseSurface.ts'
import { goods } from './goodsSurface.ts'

const sides=[-1,1]
const jade=0x157d7a
// Bow at -X, stern at +X. Cross sections flare towards the deck. The
// beam rises progressively at the bow and retains a flat stern transom.
export function station(t:number){
  const beam=.031+1.294*(1-(1-t)**3.15)*(1-.292*t**4)
  const sheer=.073+.24*(1-t)**5+.074*t**6
  return {x:8.68*t-4.34,beam,sheer}
}

type Point=[number,number,number]
function loft(n:number,profile:number[][]){
  const p:number[]=[],idx:number[]=[],uv:number[]=[],c=profile.length
  for(let i=0;i<=n;i++){
    const {x,beam,sheer}=station(i/n)
    for(const [b,y] of profile){
      p.push(x,sheer+y,beam*b)
      uv.push(i,b/2+.5)
    }
    if(i===n)continue
    for(let j=0;j<c;j++){
      const a=i*c+j,b=i*c+(j+1)%c
      idx.push(a,a+c,b,b,a+c,b+c)
    }
  }
  for(const a of [0,n*c])for(let i=1;i<c-1;i++){
    if(a)idx.push(a,a+i+1,a+i)
    else idx.push(a,a+i,a+i+1)
  }
  const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3))
    .setAttribute('uv',new T.Float32BufferAttribute(uv,2)).setIndex(idx)
  g.computeVertexNormals()
  return custom(g)
}
function pair(profile:number[][]){
  return civicPair(loft(52,profile),loft(13,profile))
}
export const hull=pair([[0,-1.718],[.35,-1.607],[.627,-1.422],[.818,-1.198],
 [.92,-.951],[.977,-.582],[.994,-.235],[1,-.033],[.991,0],[-.991,0],
 [-1,-.033],[-.994,-.235],[-.977,-.582],[-.92,-.951],[-.818,-1.198],
 [-.627,-1.422],[-.35,-1.607]])
const taffrail=pair([[-1.002,-.39],[1.002,-.39],[1.007,-.317],[-1.007,-.317]])
const deck=pair([[-.998,-.014],[.998,-.014],[.998,.045],[.976,.067],[-.976,.067],[-.998,.045]])

// A shallow double-surface sail with stitched battens, attached to both
// the luff and the boom. There is still a narrow head at the halyard.
function point(u:number,t:number):Point{
  return [-1.083+u*(3.692-3.618*t),2.047+7.981*t,
    .508*Math.sin(u*Math.PI)*(1-t)*Math.sin(Math.PI*t*.901)]
}
function membrane(columns:number,rows:number,foot:number,head:number){
  const p:number[]=[],idx:number[]=[],uv:number[]=[]
  for(const side of sides){
    const first=p.length/3
    for(let i=0;i<=rows;i++){
      const t=foot+(head-foot)*i/rows
      for(let j=0;j<=columns;j++){
        const u=j/columns
        const [x,y,z]=point(u,t)
        p.push(x,y,z+side*.009)
        uv.push(u,t)
        if(i<rows&&j<columns){
          const a=first+i*(columns+1)+j,b=a+columns+1
          if(side>0)idx.push(a,a+1,b,a+1,b+1,b)
          else idx.push(a,b,a+1,a+1,b,b+1)
        }
      }
    }
  }
  const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3))
    .setAttribute('uv',new T.Float32BufferAttribute(uv,2)).setIndex(idx)
  g.computeVertexNormals()
  return custom(g)
}
const cloth=civicPair(membrane(32,48,.084,1),membrane(8,11,.084,1))
const strip=civicPair(membrane(32,5,0,.084),membrane(8,2,0,.084))

function rig(k:Kit,x:number,z:number){
  k.rod(x-1.14,.093,z,x-1.14,10.32,z,.112,iron,e.steel,stem)
  k.rod(x-1.14,2.02,z,x+2.75,2.02,z,.104,ink,e.dark,stem)
  k.rod(x-4.17,.345,z,x-1.14,10.28,z,.036,ink,e.dark,stem)
  k.rod(x+4.11,.208,z,x-1.14,10.28,z,.039,cream,e.steel,stem)
  k.add(cloth,x,0,z,1,1,1,paper,goods.canvas)
  k.add(strip,x,0,z,1,1,1,jade,goods.canvas)
  k.rod(x+2.609,2.047,z,x-1.009,10.028,z,.036,0x9c7b46,m.edge,stem)
  k.rod(x-1.071,10.028,z,x-1.147,10.219,z,.039,ink,e.dark,stem)
  k.add(stem,x-1.14,10.329,z,.195,.077,.195,gold,e.bronze)
  for(const s of sides){
    k.rod(x-1.174,.21,z+s*.932,x-1.14,8.588,z,.023,steel,e.steel,stem)
    k.add(thin,x-1.174,.174,z+s*.932,.213,.072,.133,iron,e.steel)
  }
  const prev=k.near
  k.near=true
  for(const v of [.084,.317,.586,.818]){
    for(let j=0;j<12;j++){
      const a=point(j/12,v),b=point((j+1)/12,v)
      k.rod(x+a[0],a[1],z+a[2],x+b[0],b[1],z+b[2],.028,v===.084?gold:0xd2c7a8,m.edge,'pole')
    }
  }
  k.near=prev
}
const steel=0xb7c2c8
export function yacht(k:Kit,x:number,z:number,sail:boolean){
  k.add(hull,x,0,z,1,1,1,paper,e.steel)
  k.add(taffrail,x,0,z,1,1,1,jade,e.steel)
  k.add(deck,x,0,z,1,1,1,0xb37445,m.oak)
  k.add(shell,x+.851,.461,z,4.196,.656,1.839,cream,e.steel)
  k.add(shell,x+.963,.929,z,3.501,.417,1.691,glass,[31,4,1,7])
  k.add(shell,x+1.052,1.179,z,3.721,.167,1.826,paper,e.steel)
  k.add(shell,x+1.076,1.279,z,1.853,.053,1.136,jade,e.steel)
  for(const s of sides){
    for(let i=-1;i<=2;i++){
      k.rod(x+.581+i*.786,.761,z+s*.847,x+.702+i*.786,1.132,z+s*.823,.073,iron,e.steel,stem)
      k.rod(x+.197+i*.792,.511,z+s*.859,x+.197+i*.792,.511,z+s*.945,.216,ink,e.dark,stem)
      k.rod(x+.197+i*.792,.511,z+s*.945,x+.197+i*.792,.511,z+s*.951,.155,glass,e.steel,stem)
    }
    for(let j=0;j<12;j++){
      const a=station(j/12),b=station((j+1)/12)
      const u=x+a.x,w=z+s*(a.beam-.022)
      k.rod(u,a.sheer+.05,w,u,a.sheer+.423,w,.034,steel,e.steel,stem)
      k.rod(u,a.sheer+.423,w,x+b.x,b.sheer+.423,z+s*(b.beam-.022),.032,steel,e.steel,stem)
    }
    const stern=station(1)
    k.rod(x+stern.x,stern.sheer+.05,z+s*(stern.beam-.022),x+stern.x,stern.sheer+.423,z+s*(stern.beam-.022),.034,steel,e.steel,stem)
  }
  k.add(shell,x+3.654,.328,z,1.037,.318,1.56,jade,m.seat(1.037,1.56))
  if(sail)rig(k,x,z)
  else {
    k.add(stem,x+.655,1.441,z,.093,.302,.093,iron,e.steel)
    k.add(shell,x+.655,1.621,z,.876,.125,.14,cream,e.steel)
    k.add(stem,x+1.644,1.687,z,.026,.888,.026,ink,e.dark)
  }
}

// Each yacht faces west. The same two horn centres are used on both
// fingers of the pier. The lines clear the outer rail and the fenders.
const leads=sides.map(s=>{
  const a=station(.5+s*3.449/8.68)
  const b=a.beam+.014,h=a.sheer+.135
  return {x:3.449*s,b,h,line:arc([
    [0,h,b],[.031,h-.037,b+.153],[.138,.114,1.89],[.117,.144,2.557],
    [.102,.167,2.697],[.09,.164,2.753],[.018,.164,2.779],
    [-.087,.166,2.769],[-.091,.164,2.715],[-.043,.163,2.705],
    [.048,.161,2.714],[.112,.173,2.748],
  ],.014)}
})
export function mooring(k:Kit,x:number,z:number){
  const near=k.near
  k.near=true
  for(const {x:dx,b,h,line} of leads){
    k.add(thin,x+dx,h-.037,z+b-.08,.137,.112,.271,iron,e.steel)
    k.add(line,x+dx,0,z,1,1,1,0xe7cd94,m.edge)
  }
  k.near=near
}
