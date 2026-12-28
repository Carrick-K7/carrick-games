import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { custom, distantCanopies, marketParts } from './kit.ts'
import { lathe } from './pottery.ts'
import full from './coneStand.json' with { type: 'json' }
import far from './coneStandFar.json' with { type: 'json' }

// Every paired mesh keeps its support point and the same local coordinates.
// A market tile is small enough to keep its high profile within one block.
export function pair(near: string, reduced: string) {
  marketParts.add(near)
  distantCanopies.set(near,reduced)
  return near
}
export const turned=(p:number[][],n=40)=>pair(lathe(p,n),lathe(p,10))
export const rounded=pair(custom(new RoundedBoxGeometry(1,1,1,3,.128)),'chamfer')
export const egg=pair(custom(new T.SphereGeometry(.5,24,15)),'orb')
export const thin=pair(custom(new T.TorusGeometry(.5,.012,8,48)),'lowring')
export function cord(points:number[][],r:number,n=28,closed=false){
  const path=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)),closed)
  return pair(custom(new T.TubeGeometry(path,n,r,8,closed)),
    custom(new T.TubeGeometry(path,Math.max(6,Math.floor(n*.34)),r,4,closed)))
}
function machined(source:typeof full){
  return custom(new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(source.position,3))
    .setAttribute('normal',new T.Int16BufferAttribute(source.normal,3,true))
    .setIndex(source.index))
}
export const rack=pair(machined(full),machined(far))

// A two-sided sheet with independent normals on either side. Preserve
// derivatives at the edge so the light does not jump when a page turns.
export function leaf(profile:(s:number,t:number)=>number[],cols=10,rows=12){
  const mesh=(u:number,v:number)=>{
    const p:number[]=[],uv:number[]=[],tri:number[]=[]
    for(let y=0;y<=v;y++)for(let x=0;x<=u;x++){
      p.push(...profile(x/u,y/v))
      uv.push(x/u,y/v)
      if(x===u || y===v)continue
      const i=y*(u+1)+x
      tri.push(i,i+1,i+u+1,i+1,i+u+2,i+u+1)
    }
    const n=p.length/3
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p.concat(p),3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv.concat(uv),2))
    g.setIndex(tri.concat([...tri].reverse().map(i=>i+n)))
    g.computeVertexNormals()
    return custom(g)
  }
  return pair(mesh(cols,rows),mesh(3,4))
}
export const petal=leaf((s,t)=>{
  const w=.024+.976*Math.pow(Math.sin(Math.PI*t**1.33),.54)
  const fold=2*s-1
  return [fold*.5*w,t*(.68+.205*fold*fold*w)-.071*t**4*Math.cos(6*s),.04+t*.72+.18*Math.sin(t*2.7)]
},7,9)
export const blade=leaf((s,t)=>{
  const w=.011+.989*Math.sin(Math.PI*t)
  return [(s-.5)*w,.383*Math.sin(t*2.74)+.164*w*Math.abs(s*2-1),t]
},6,10)
