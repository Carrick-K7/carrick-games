import assert from 'node:assert/strict'
import { Box3, Matrix4, MeshBasicMaterial, Mesh, Raycaster, Vector3 } from 'three'
import { seaEdge, seaSeat, seaWall } from '../src/quay.ts'
import { pylons, stay, stayTower } from '../src/stays.ts'
import { cycleShelter, tyre, rim, spokes } from '../src/bicycles.ts'
import { Kit, distantCanopies, shapes } from '../src/kit.ts'
import { tideBridge } from '../src/map.ts'
import { nearest } from '../src/curves.ts'
import { quayInset } from '../src/districtArt.ts'

const close=(a,b,eps=.00001)=>assert(Math.abs(a-b)<eps,a+' vs '+b)
const cols = new MeshBasicMaterial()
function parts(k,low=false){
  const result=[]
  for(const {kind,mat,fx,near} of k.buckets.values()){
    if(low&&near)continue
    const shape=shapes[(low&&distantCanopies.get(kind))||kind]
    for(let j=0;j<mat.length;j+=16){
      const matrix=new Matrix4().fromArray(mat,j),mesh=new Mesh(shape,cols)
      mesh.matrixAutoUpdate=false
      mesh.matrix.copy(matrix)
      mesh.updateMatrixWorld()
      result.push({mesh,kind,box:new Box3().setFromObject(mesh,true),
        effect:fx.slice(j/4,j/4+4),x:mat[j+12],y:mat[j+13],z:mat[j+14]})
    }
  }
  return result
}
let corners=0,rays=0
for(const stage of [0,1,2]){
  const k=new Kit(null),path=seaEdge(stage)
  assert.equal(path.length,10)
  seaWall(k,stage)
  const partsOfWall=parts(k)
  assert.equal(partsOfWall.length,10)
  const floor=partsOfWall.find(o=>o.effect[0]===46&&o.effect[1]===0)
  assert(floor)
  const mesh=floor.mesh
  for(const [i,b] of path.entries()){
    if(!i)continue
    const a=path[i-1]
    if(i!==path.length-1)corners++
    for(const inset of [.552,.89,1.105,1.608,2.529,3.049]){
      const u=a.x+a.dx*inset,v=a.z+a.dz*inset
      const w=b.x+b.dx*inset,h=b.z+b.dz*inset
      const length=b.distance-a.distance
      for(const at of [.0005,.02,.204,.523,1.673,length*.5,length-.23,length-.001]){
        const x=u+(w-u)*at/length,z=v+(h-v)*at/length
        close(quayInset({x,z},stage),inset)
        const ray=new Raycaster(new Vector3(x,1,z),new Vector3(0,-1,0))
        const hits=ray.intersectObject(mesh,false)
        assert(hits.length,'open mitre at '+[x,z])
        for(const hit of hits){
          close(hit.point.y,.093)
          close(hit.uv.y,inset,.00006)
        }
        rays++
      }
    }
  }
  const count=Object.keys(shapes).length
  for(let i=0;i<32;i++){k.reset();seaWall(k,stage)}
  assert.equal(Object.keys(shapes).length,count)
}
const seat=new Kit(null)
seaSeat(seat,0)
const feet=parts(seat).filter(p=>Math.abs(p.box.min.y-.093)<1e-5)
assert.equal(feet.length,2)
assert(feet[0].x*feet[1].x<0)
let cables=0,checks=0,min=Infinity,rail=Infinity
const towers=new Kit(null)
for(const d of pylons){
  stayTower(towers,d)
  for(const s of [-1,1])for(const dir of [-1,1])for(let j=0;j<4;j++){
    const {length,at,top,foot}=stay(d,s,dir,j)
    close(nearest(foot,tideBridge).gap,5.08,.014)
    const p=at(length)
    for(const axis of ['x','y','z'])close(p[axis],top[axis])
    for(let i=0;i<=192;i++){
      const q=at(length*i/192)
      const {gap,y}=nearest(q,tideBridge)
      const r=i*length/192<.7?.098:.0345
      const h=q.y-y
      if(h<2)min=Math.min(min,gap-r-4.31)
      if(h<.84)rail=Math.min(rail,gap-r-4.596)
      checks++
    }
    cables++
  }
}
assert.equal(cables,32)
assert(min>.42&&rail>.26)
assert.equal(parts(towers).filter(p=>p.kind==='pole'&&p.box.max.y-p.box.min.y>5).length,cables)
const bikes=new Kit(null)
cycleShelter(bikes)
let wheels=0,spokesCount=0
for(const low of [true,false]){
  const set=parts(bikes,low),tyres=set.filter(p=>p.kind===tyre)
  assert.equal(tyres.length,10)
  for(const t of tyres){
    close(t.box.min.y,.189)
    close(t.box.max.y-t.box.min.y,.692)
    const center=p=>p.x===t.x&&p.y===t.y&&p.z===t.z
    const bead=set.find(p=>p.kind===rim&&center(p))
    assert(bead&&t.box.containsBox(bead.box))
    const lace=set.find(p=>p.kind===spokes&&center(p))
    if(!low){
      assert(lace&&bead.box.containsBox(lace.box.clone().expandByVector(new Vector3(-.026,0,0))))
      spokesCount+=lace.mesh.geometry.index.count/(5*6)
    }else assert(!lace)
    wheels++
  }
}
assert.equal(spokesCount,240)
console.log('PASS continuous promenade, planted bench feet, anchored stays and grounded wheels',
  {corners,rays,cables,checks,min,rail,wheels,spokesCount})
