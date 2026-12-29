import * as T from 'three'
import { type Kit, custom, distantCanopies, horizonCanopies, closeCastings } from './kit.ts'
import { length, rail } from './map.ts'
import { northPoint, railY, lineX } from './northLine.ts'
import { pi } from './math.ts'

// Rail head is the train's rolling datum, including through transitions.
// Cross section coordinates are lateral distance and height below that datum.
type Section = [number,number][]
const rolled:Section=[
  [-.071,-.095],[.071,-.095],[.071,-.083],[.021,-.072],[.014,-.064],
  [.014,-.038],[.036,-.031],[.042,-.019],[.041,-.008],[.034,0],
  [-.034,0],[-.041,-.008],[-.042,-.019],[-.036,-.031],[-.014,-.038],
  [-.014,-.064],[-.021,-.072],[-.071,-.083],
]
const distant:Section=[[-.047,-.095],[.047,-.095],[.037,0],[-.037,0]]
const guard:Section=[[-.036,-.1],[.036,-.1],[.036,-.078],[.016,-.067],[.016,-.026],[-.016,-.026],[-.016,-.067],[-.036,-.078]]

export type Way={loop:boolean,dir:number,from:number,to:number,gauge:number}
const bay:Way={loop:true,dir:1,from:0,to:length,gauge:.68}
const main:Way={loop:false,dir:1,from:-526.5,to:-3.5,gauge:.67}
const branch:Way={loop:false,dir:-1,from:-502,to:-28,gauge:.67}
const stays:Way={...bay,from:94,to:194,gauge:.456}
const lower:Way={...main,from:-298,to:-185,gauge:.456}

// Both branches are swept in increasing chainage. Swap sides when a train
// runs opposite to that direction. Let the second foot fall into the first
// at switch toes to keep the two top planes distinct at the crossover.
function path(q:Way,u:number){
  const p=q.loop?rail(u):northPoint(u,q.dir)
  const a=p.a+(q.dir<0?pi:0)
  const throwAtToe=q.dir<0?Math.abs(p.x-lineX(u)):1.52
  const inset=q.dir<0 && (throwAtToe<.071 || Math.abs(throwAtToe-.67)<.061) ? .001 : 0
  return {x:p.x,z:p.z,y:(q.loop?5.35:railY+.045)-inset,a}
}
function pushSections(q:Way,spacing:number){
  const u=[q.from]
  function span(a:number,b:number) {
    const p=path(q,a),r=path(q,b),m=(b+a)/2,v=path(q,m)
    const err=Math.hypot(.5*(p.x+r.x)-v.x,.5*(p.z+r.z)-v.z)
    const kink=Math.abs(Math.sin(p.a-r.a))
    if(b-a>.035 && (err>spacing || kink>.055 || Math.abs(v.y-r.y)+Math.abs(p.y-v.y)>.0005)){
      span(a,m)
      span(m,b)
    }else u.push(b)
  }
  for(let x=q.from;x<q.to;x+=4)span(x,Math.min(x+4,q.to))
  return u
}
function sweep(q:Way,profile:Section,tolerance:number){
  const d=pushSections(q,tolerance)
  const pos:number[]=[],indices:number[]=[]
  const m=profile.length
  const lid=T.ShapeUtils.triangulateShape(profile.map(([x,y])=>new T.Vector2(x,y)),[])
  for(const side of [-1,1]){
    for(let i=0;i<d.length;i++){
      const {x,z,y,a}=path(q,d[i])
      const add=([l,h]:[number,number])=>{
        const offset=q.gauge*side+l
        pos.push(x+Math.sin(a)*offset,y+h,z+Math.cos(a)*offset)
      }
      for(let j=0;j<m;j++){
        const r=pos.length/3
        add(profile[j])
        add(profile[(j+1)%m])
        if(i){
          const b=r-2*m
          indices.push(b,r,r+1,b,r+1,b+1)
        }
      }
    }
    if(!q.loop||q.to-q.from<length){
      // Unique end normals, independent of the webs. The loop is closed.
      for(const end of [0,1]){
        const {x,y,z,a}=path(q,end?q.to:q.from)
        const base=pos.length/3
        for(const [l,h] of profile){
          const off=q.gauge*side+l
          pos.push(x+Math.sin(a)*off,y+h,z+Math.cos(a)*off)
        }
        for(const [i,j,k] of lid){
          if(end)indices.push(base+i,base+k,base+j)
          else indices.push(base+i,base+j,base+k)
        }
      }
    }
  }
  const g=new T.BufferGeometry().setIndex(indices)
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.computeVertexNormals()
  g.name=q.gauge<.5?'check rail':'running rail'
  return custom(g)
}
function pair(q:Way){
  const id=sweep(q,rolled,.00047)
  const reduced=sweep(q,distant,.0016)
  distantCanopies.set(id,reduced)
  horizonCanopies.set(id,sweep(q,distant,.004))
  return {id,q}
}
export const ways=[pair(bay),pair(main),pair(branch)]
const harborGuide=sweep(stays,guard,.001)
const riverGuide=[sweep(lower,guard,.001),sweep({...lower,dir:-1},guard,.001)]

export function rails(k:Kit,loop:boolean){
  k.at()
  for(const {id,q} of ways)if(q.loop===loop)k.add(id,0,0,0,1,1,1,0x929f9f,49)
  for(const id of loop?[harborGuide]:riverGuide)k.add(id,0,0,0,1,1,1,0x746256,49)
}

// A bent clip shanks into the shoulder on both sides of the stud. Its
// front return bears on the sloping top of the rail foot. Millimetre
// details are local to the fastener and repeat along both lines.
function clip(fine:boolean){
  const p:number[]=[],n:number[]=[],faces:number[]=[]
  const add=(g:T.BufferGeometry,x:number,y:number,z:number)=>{
    const first=p.length/3
    const a=g.getAttribute('position'),b=g.getAttribute('normal')
    for(let i=0;i<a.count;i++) {
      p.push(x+a.getX(i),y+a.getY(i),z+a.getZ(i))
      n.push(b.getX(i),b.getY(i),b.getZ(i))
    }
    for(const i of g.index!.array)faces.push(first+i)
  }
  if(fine){
    const points=[
      [-.025,-.085,.13],[-.032,-.062,.13],[-.051,-.059,.127],
      [-.047,-.053,.089],[-.035,-.055,.063],[-.019,-.071,.061],
      [0,-.073342,.06],[.019,-.071,.061],[.035,-.055,.063],
      [.047,-.053,.089],[.051,-.059,.127],[.032,-.062,.13],[.025,-.085,.13],
    ]
    const path=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)))
    add(new T.TubeGeometry(path,40,.0072,10),0,0,0)
    add(new T.CylinderGeometry(.022,.022,.008,24),0,-.076,.106)
    add(new T.CylinderGeometry(.009,.009,.007,16),0,-.049,.106)
  }else {
    const shoe=new T.BoxGeometry(.091,.019,.078)
    add(shoe,0,-.071,.096)
  }
  add(new T.CylinderGeometry(.016,.017,.02,6),0,-.062,.106)
  const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3))
    .setAttribute('normal',new T.Float32BufferAttribute(n,3)).setIndex(faces)
  g.name='elastic-rail-clip'
  return custom(g)
}
export const fastener=clip(true)
distantCanopies.set(fastener,clip(false))
closeCastings.add(fastener)

export function bearer(k:Kit,top:number,gauge:number){
  const near=k.near
  k.near=true
  k.box(0,top-.125,0,.186,.048,2.142,0x797b78)
  for(const s of [-1,1]){
    k.box(0,top-.1,gauge*s,.158,.014,.309,0x404b56,50)
    for(const u of [-1,1]){
      k.box(0,top-.086,gauge*s+.113*u,.123,.014,.067,0x62544b,49)
      k.add(fastener,0,top,gauge*s,1,1,1,0xb0784a,49,u<0?pi:0)
    }
  }
  k.near=near
}
