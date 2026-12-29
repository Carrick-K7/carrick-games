import { BufferGeometry, Float32BufferAttribute } from 'three'
import { type FX, type Kit, custom, cream, ink, iron } from './kit.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing } from './houseSurface.ts'
import { districtShore } from './planning.ts'

type Section = [number,number][] // inset from sea edge, height
type Batch = [string, number, FX]
const stages = new Map<number,Batch[]>()
const jade = 0x19767b

// Walk the whole waterfront from one bridge apron to the other. A point
// carries a mitre vector per unit inset, shared by the two adjacent runs.
// Project the longitudinal texture coordinate from the actual quay length.
export function seaEdge(stage: number) {
  const shore = districtShore(stage)
  const path = [[340,-490], shore[7], ...shore.slice(0,7), [340,-474.5]]
  let distance = 0
  const normal = (i: number) => {
    const dx = path[i+1][0]-path[i][0], dz = path[i+1][1]-path[i][1]
    const len = Math.hypot(dx,dz)
    return {x:-dz/len,z:dx/len,len}
  }
  return path.map(([x,z],i)=>{
    const a = normal(Math.max(i-1,0)), b = normal(Math.min(i,path.length-2))
    const m = 1+a.x*b.x+a.z*b.z
    if(i) distance+=a.len
    return {x,z,dx:(a.x+b.x)/m,dz:(a.z+b.z)/m,distance}
  })
}

function shoreline(stage: number) {
  const path=seaEdge(stage), parts: Batch[]=[]
  // Each cross section follows the outside surface clockwise in (inset,Y).
  // Preserve sharp normals across joints. Both terminal faces are closed.
  function run(points:Section,color:number,fx:FX) {
    const pos:number[]=[], uv:number[]=[], indices:number[]=[]
    function vertex(i:number,j:number) {
      const p=path[i], [z,y]=points[j]
      pos.push(p.x+p.dx*z,y,p.z+p.dz*z)
      uv.push(p.distance,z)
    }
    for(let i=1;i<path.length;i++)for(let j=0;j<points.length;j++){
      const b=(j+1)%points.length,n=pos.length/3
      vertex(i-1,j);vertex(i-1,b);vertex(i,b);vertex(i,j)
      indices.push(n,n+1,n+2,n,n+2,n+3)
    }
    for(const end of [false,true]){
      const n=pos.length/3
      for(let j=0;j<points.length;j++)vertex(end?path.length-1:0,j)
      for(let j=2;j<points.length;j++){
        if(end)indices.push(n,n+j-1,n+j)
        else indices.push(n,n+j,n+j-1)
      }
    }
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(pos,3))
    g.setAttribute('uv',new Float32BufferAttribute(uv,2))
    g.setIndex(indices)
    g.computeVertexNormals()
    parts.push([custom(g),color,fx])
  }
  const slab=(from:number,to:number,low:number,high:number,color:number,fx:FX,lip=0)=>{
    const edge:Section = lip?[[from,high-lip],[from+lip,high],[to-lip,high],[to,high-lip]]:[[from,high],[to,high]]
    run([...edge,[to,low],[from,low]],color,fx)
  }
  slab(-.48,.48,-1.52,.078,0xbfb8a4,[46,1,0,4],.047)
  slab(.021,3.225,.001,.093,0xe0ccaa,[46,0,0,4])
  slab(3.075,3.225,.09,.135,cream,[46,2,0,4],.014)
  slab(-.298,.162,.064,.379,0x9da6a2,[46,1,0,4],.019)
  slab(-.363,.227,.366,.454,cream,[46,2,0,4],.021)
  slab(-.507,-.469,-.238,-.107,jade,e.steel,.009)
  slab(-.066,.066,.756,.835,jade,e.steel,.021)
  slab(-.024,.024,.564,.593,iron,e.steel,.008)
  slab(.576,.703,.091,.096,cream,[46,2,0,4])
  slab(.728,.769,.091,.096,jade,e.steel)
  return parts
}

export function seaWall(k:Kit,stage:number) {
  if(!stages.has(stage))stages.set(stage,shoreline(stage))
  k.at()
  for(const [key,color,fx] of stages.get(stage)!)k.add(key,0,0,0,1,1,1,color,fx)
}

export function baluster(k: Kit,x:number,beacon:boolean) {
  k.box(x,.61,0,.071,.42,.071,iron,e.steel)
  const near=k.near
  k.near=true
  k.box(x,.467,0,.167,.028,.156,ink,e.dark)
  k.box(x,.496,0,.113,.042,.108,jade,e.steel)
  k.box(x,.743,0,.131,.028,.11,jade,e.steel)
  k.near=near
  if(beacon){
    k.box(x,.828,0,.187,.031,.155,ink,e.dark)
    k.add('round',x,.878,0,.148,.079,.132,0xffd485,9)
    k.box(x,.92,0,.174,.022,.156,jade,e.steel)
  }

}

export function seaSeat(k:Kit,x:number) {
  // The planted wall begins at 3.27. Two cast shoes stand on the promenade
  // behind the walking line, with their own shoulders under the teak battens.
  for(const s of [-1,1]){
    const u=x+s*.785
    k.box(u,.116,2.961,.197,.046,.184,ink,e.dark)
    k.rod(u,.126,2.944,u,.396,3.065,.099,jade,e.steel,'b')
    k.box(u,.397,3.092,.098,.061,.469,iron,e.steel)
    k.rod(u,.396,3.292,u,.834,3.406,.072,iron,e.steel,'pole')
  }
  for(let i=0;i<4;i++)k.add('round',x,.463,2.919+i*.119,2.14,.074,.11,0xae7952,furnishing.oak)
  // Same backrest dimensions as the original, preserving its footprint.
  k.box(x,.669,3.33,2.14,.373,.095,0xad7250,furnishing.oak)
  const near=k.near
  k.near=true
  for(let i=0;i<3;i++){
    const y=.552+i*.12
    k.add('round',x,y,3.269,2.163,.112,.047,0xd09562,furnishing.oak)
    for(const s of [-1,1]) k.rod(x+s*.785,y,3.241,x+s*.785,y,3.249,.028,iron,e.steel)
  }
  k.near=near
}
