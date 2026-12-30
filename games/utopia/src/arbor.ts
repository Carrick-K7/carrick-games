import * as T from 'three'
import { custom, shapes, distantCanopies, woodyDetail } from './kit.ts'
import { TAU, cos, sin } from './math.ts'

type V=T.Vector3
type Twig={start:V,elbow:V,end:V,base:number,tip:number}
export const branchFrames=new Map<string,Twig[]>()

// Place each terminal at the centre used by the corresponding spray,
// including asymmetric blossom clusters. The spine overlaps the standing
// trunk above the last collar. Pine limbs sweep down from a higher node.
export function ramify(crown:string,column:boolean,habit:number){
  const p=shapes[crown].attributes.position
  const block=shapes.soft.attributes.position.count
  const count=p.count/block
  const v=new T.Vector3()
  const bottom=column?-.089:-.229
  const start=new T.Vector3(0,bottom,0),top=new T.Vector3(.017,.366,-.014)
  const centre=new T.Vector3(-.023,.079,.031)
  const mast=new T.QuadraticBezierCurve3(start,centre,top)
  const branches:Twig[]=[{start,elbow:centre,end:top,base:.047,tip:.009}]
  for(let j=0;j<count;j++){
    const end=new T.Vector3()
    for(let n=0;n<block;n++)end.add(v.fromBufferAttribute(p,j*block+n))
    end.multiplyScalar(1/block)
    const t=column?.788-.702*j/(count-1):.057+.79*Math.pow(1-j/(count-1),1.57)
    const base=mast.getPoint(t)
    const reach=end.clone().sub(base)
    const len=reach.length()
    const elbow=base.clone().lerp(end,.526)
    const arc=.084*sin(j*2.82+.387)
    elbow.x-=reach.z*arc
    elbow.z+=reach.x*arc
    elbow.y+=(column?.27:habit?-.263:-.143)*len
    branches.push({start:base,elbow,end,base:.012+(.017+.002*habit)*(1-t),tip:.0068})
  }
  const near=custom(boughs(branches,true)),far=custom(boughs(branches,false))
  distantCanopies.set(near,far)
  woodyDetail.add(near)
  branchFrames.set(near,branches)
  return near
}

function boughs(paths:Twig[],detail:boolean){
  const xyz:number[]=[],uv:number[]=[],idx:number[]=[]
  const axis=new T.Vector3(),side=new T.Vector3(),normal=new T.Vector3(),p=new T.Vector3()
  const z=new T.Vector3(0,0,1),x=new T.Vector3(1,0,0)
  for(const [j,limb] of paths.entries()){
    const arc=new T.QuadraticBezierCurve3(limb.start,limb.elbow,limb.end)
    // Keep the main stem and the endpoints of every twig at both scales.
    // Opposite the street a limb needs its elbow but not all eight rings.
    const n=detail?(j?10:16):(j?5:6),steps=detail?(j?8:12):(j?2:4)
    const first=xyz.length/3
    arc.getTangent(0,axis)
    side.crossVectors(axis,Math.abs(axis.z)>.87?x:z).normalize()
    for(let i=0;i<=steps;i++){
      const t=i/steps
      arc.getPoint(t,p)
      arc.getTangent(t,axis)
      normal.crossVectors(axis,side).normalize()
      side.crossVectors(normal,axis).normalize()
      const shoulder=1+.226*Math.exp(-t*9)+.056*Math.exp(-185*(t-.29)**2)
      const radius=(limb.tip+(limb.base-limb.tip)*(1-t)**1.23)*shoulder
      for(let h=0;h<n;h++){
        const a=h*TAU/n
        const r=radius*(1+.037*cos(a*3+t*2.83+j))
        const u=cos(a)*r,v=sin(a)*r
        xyz.push(p.x+u*side.x+v*normal.x,p.y+u*side.y+v*normal.y,p.z+u*side.z+v*normal.z)
        uv.push(h/n,t)
        if(i){
          const b=first+i*n+h,c=first+i*n+(h+1)%n
          idx.push(b-n,c-n,b,c-n,c,b)
        }
      }
    }
    for(const end of [false,true]){
      const offset=first+(end?n*steps:0)
      const at=end?limb.end:limb.start,cap=xyz.length/3
      xyz.push(at.x,at.y,at.z)
      uv.push(.5,end?1:0)
      for(let i=0;i<n;i++){
        const a=offset+i,b=offset+(i+1)%n
        if(end)idx.push(cap,a,b)
        else idx.push(cap,b,a)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
