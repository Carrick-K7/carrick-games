import assert from 'node:assert/strict'
import { Matrix4, Ray, Vector3 } from 'three'
import { hills, headland } from '../src/map.ts'
import { ridgeY } from '../src/places.ts'
import { Kit, shapes, groundCover, distantCanopies, mapCanopies, horizonCanopies } from '../src/kit.ts'
import { woodland } from '../src/botany.ts'
import { highlands } from '../src/heights.ts'
import { reliefGrid, triangularHeight } from '../src/landform.ts'

const downward=new Ray(new Vector3(),new Vector3(0,-1,0))
const a=new Vector3(),b=a.clone(),c=a.clone(),point=a.clone(),root=a.clone()
function project(grid,x,z){
  const {width,height,widthSegments:n,heightSegments:m}=grid.parameters
  x=Math.min(width*.5-.000001,Math.max(-width*.5+.000001,x))
  z=Math.min(height*.5-.000001,Math.max(-height*.5+.000001,z))
  let i=6*(Math.floor((z/height+.5)*m)*n+Math.floor((x/width+.5)*n))
  downward.origin.set(x,128,z)
  const ids=grid.index.array,p=grid.attributes.position
  for(let j=0;j<2;j++,i+=3){
    a.fromBufferAttribute(p,ids[i])
    b.fromBufferAttribute(p,ids[i+1])
    c.fromBufferAttribute(p,ids[i+2])
    if(downward.intersectTriangle(a,b,c,true,point))return point.y
  }
  assert.fail('gap in terrain at '+x+' '+z)
}

const roots=new Map(),pose=new Matrix4()
let checks=0,stands=0,nearest=Infinity,shared=0,total=0,error=0,baseline=0,localWorst=0
for(let id=0;id<=hills.length;id++){
  const k=new Kit(null,false,true)
  const ridge=id===hills.length
  const [x,z,w,,d]=ridge?[-192,-118,84,0,78]:hills[id]
  const fn=ridge?ridgeY:(u,v)=>headland(id,(u-x)/w,(v-z)/d)
  let grid
  if(ridge){
    highlands(k)
    const places=[...k.buckets.values()].filter(b=>b.fx[0]===17&&shapes[b.kind]?.parameters?.width===168)
    assert.equal(places.length,1)
    grid=places[0].kind
  }else{
    const slope=reliefGrid(x,z,2*w,2*d,Math.ceil(1.36*w),Math.ceil(1.36*d),fn)
    grid=slope.id
    woodland(k,x,z,w,d,(u,v)=>headland(id,u,v),slope.ground)
  }
  const high=shapes[grid],mid=shapes[horizonCanopies.get(grid)],far=shapes[mapCanopies.get(grid)]
  const {widthSegments:n,heightSegments:m}=mid.parameters
  const surface=triangularHeight(high,x,z),before=triangularHeight(mid,x,z)
  const rx=high.parameters.widthSegments/n,rz=high.parameters.heightSegments/m
  assert(Number.isInteger(rx)&&Number.isInteger(rz)&&rx>=2&&rz>=2)
  assert(high.index.count===rx*rz*mid.index.count&&far.index.count<mid.index.count)
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const a=j*(n+1)+i,b=rz*j*(rx*n+1)+rx*i
    for(const key of ['normal','position']){
      const p=high.attributes[key],q=mid.attributes[key]
      assert.equal(p.getX(b),q.getX(a))
      assert.equal(p.getY(b),q.getY(a))
      assert.equal(p.getZ(b),q.getZ(a))
    }
    shared++
  }
  for(let j=0;j<67;j++)for(let i=0;i<119;i++){
    const u=w*(2*(i+.3021)/119-1),v=d*(2*(j+.5937)/67-1)
    const y=fn(x+u,z+v)
    const actual=project(high,u,v)
    const sample=surface(x+u,z+v)
    assert(Math.abs(sample-actual)<.00009,[sample,actual])
    if(y<-.87)continue
    baseline+=Math.abs(before(x+u,z+v)-y)
    error+=Math.abs(actual-y)
    total++
    localWorst=Math.max(localWorst,Math.abs(actual-y))
  }
  for(const patch of k.buckets.values()){
    if(!groundCover.has(patch.kind))continue
    const ids=[patch.kind,distantCanopies.get(patch.kind)]
    for(let j=0;j<patch.mat.length;j+=16){
      pose.fromArray(patch.mat,j)
      if(ridge&&pose.elements[1]===0&&pose.elements[9]===0)continue
      assert(pose.determinant()>0)
      stands++
      for(const key of ids){
        if(!roots.has(key)){
          const p=shapes[key].attributes.position
          roots.set(key,Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i)).filter(v=>v.y<0))
        }
        for(const v of roots.get(key)){
          root.copy(v).applyMatrix4(pose)
          const cover=project(high,root.x-x,root.z-z)-root.y
          nearest=Math.min(nearest,cover)
          assert(cover>.002,[id,patch.kind,root.x,root.z,cover])
          checks++
        }
      }
    }
  }
}
assert(error<baseline*.082&&localWorst<.08,[error,baseline,localWorst])
assert(stands>500&&checks>50000)
console.log('PASS actual terrain intersection, matched mid-distance normals and planted roots',
  {shared,total,before:baseline/total,after:error/total,localWorst,stands,checks,nearest})
