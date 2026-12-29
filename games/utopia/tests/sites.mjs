import assert from 'node:assert/strict'
import { Box3, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { Kit, shapes, distantCanopies } from '../src/kit.ts'
import { districtModel } from '../src/districtModels.ts'
import { siteKeys } from '../src/quarters.ts'
import { cleat } from '../src/jetty.ts'
import { hull, station } from '../src/yacht.ts'
import { eastTiles, westTiles } from '../src/roofTiles.ts'
import { clockCase } from '../src/schoolArtifacts.ts'
import { tyre } from '../src/runningGear.ts'

const close=(a,b,t=.000003)=>assert(Math.abs(a-b)<t,a+' ≠ '+b)
const coarse=(kind,low)=>low && distantCanopies.get(kind)||kind
const mat=new MeshBasicMaterial({side:DoubleSide})
const both=[-1,1]
let rays=0,clearance=Infinity,volumes=[]
for(const low of [false,true]){
  const cast=new Mesh(shapes[coarse(cleat,low)],mat)
  cast.scale.set(798,244,244)
  cast.updateMatrixWorld()
  const box=new Box3().setFromObject(cast,true)
  for(const [axis,min,max] of [['x',-399,399],['z',-122,122],['y',0,244]]){
    close(box.min[axis],min);close(box.max[axis],max)
  }
  // Raycast inside the shank and the socket of all four fixing holes.
  for(const x of [-207,207])for(const z of [-73,73]){
    for(const [y,r,fit] of [[11,13,11],[31,23,20]])for(let i=0;i<60;i++){
      const angle=Math.PI*i/30
      const dir=new Vector3(Math.cos(angle),0,Math.sin(angle))
      const ray=new Raycaster(new Vector3(x,y,z),dir)
      const distance=ray.intersectObject(cast,false)[0]?.distance
      assert(distance>fit && distance<=r+.01,JSON.stringify({low,x,y,z,distance}))
      clearance=Math.min(clearance,distance-fit)
      rays++
    }
    for(const [d,level] of [[0,null],[17,23],[26,38]]){
      const hit=new Raycaster(new Vector3(x+(x<0?-d:d),70,z),new Vector3(0,-1,0)).intersectObject(cast,false)[0]
      if(level)close(hit.point.y,level,.001)
      else assert.equal(hit,undefined)
    }
  }
  for(const id of [westTiles,eastTiles]){
    const g=shapes[coarse(id,low)]
    g.computeBoundingBox()
    assert(g.boundingBox.min.y>.056)
  }
  const boat=shapes[coarse(hull,low)],index=boat.index.array
  const v=i=>new Vector3().fromBufferAttribute(boat.attributes.position,i)
  const edges=new Map()
  let volume=0
  for(let i=0;i<index.length;i+=3){
    const [a,b,c]=index.slice(i,i+3)
    volume+=v(a).dot(v(b).cross(v(c)))/6
    for(const [u,w] of [[a,b],[b,c],[c,a]]){
      const key=Math.min(u,w)+':'+Math.max(u,w)
      const pair=edges.get(key)||[]
      pair.push(Math.sign(u-w))
      edges.set(key,pair)
    }
  }
  for(const p of edges.values()){
    assert.equal(p.length,2)
    assert.equal(p[0],-p[1])
  }
  assert(volume>15 && volume<40,String(volume))
  volumes.push(volume)
  const p=boat.attributes.position
  for(let i=0;i<p.count;i++){
    const {beam,sheer}=station(Math.min(1,(p.getX(i)+4.34)/8.68))
    assert(Math.abs(p.getZ(i))<=beam+.00001)
    assert(p.getY(i)<=sheer+.00001)
  }
}
assert(Math.abs(volumes[0]/volumes[1]-1)<.01)
console.log('PASS cleat millimetres, shanks, seats, tile pitch and closed hulls',{rays,clearance,volumes})

function parts(k,low=false){
  const out=[]
  for(const {kind,mat,fx,near} of k.buckets.values()){
    const g=shapes[coarse(kind,low)]
    if(!g.boundingBox)g.computeBoundingBox()
    for(let i=0;i<mat.length;i+=16){
      const matrix=new Matrix4().fromArray(mat,i)
      const [x,y,z]=matrix.elements.slice(12,15)
      const box=g.boundingBox.clone().applyMatrix4(matrix)
      const size=box.getSize(new Vector3())
      const effect=fx[i/4]
      out.push({kind,x,y,z,near,effect,size,matrix,box})
    }
  }
  return out
}
const same=(a,b)=>Math.abs(a-b)<.000005
const nearY=(array,y)=>array.filter(a=>same(a.y,y))
const fx=(array,effect)=>array.filter(a=>a.effect===effect)
const stage=new Map()
const seeded=()=>{
  let x=194923
  return ()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/2**32)
}
let placements=0
for(const site of siteKeys){
  const k=new Kit(null)
  districtModel(k,site,seeded())
  assert.deepEqual(k.base,new Matrix4())
  assert(!k.near)
  stage.set(site,k)
  const p=parts(k)
  assert(p.length>500)
  const moved=new Kit(null).at(28.2,.33,-71.1,1.23)
  const transform=moved.base.clone()
  districtModel(moved,site,seeded())
  assert.deepEqual(moved.base,transform)
  assert(!moved.near)
  const other=parts(moved)
  assert.equal(other.length,p.length)
  for(let i=0;i<p.length;i++){
    assert.equal(p[i].kind,other[i].kind)
    const expected=transform.clone().multiply(p[i].matrix)
    for(let j=0;j<16;j++)close(other[i].matrix.elements[j],expected.elements[j],.00001)
    placements++
  }
}
let checks=0
for(const low of [false,true]){
  const load=n=>parts(stage.get(n),low)
  const campus=load('campus')
  const columns=fx(campus,42)
  assert.equal(columns.length,14)
  for(const c of columns){
    close(c.box.min.y,.52)
    close(c.box.max.y,2.944)
    const pads=campus.filter(a=>same(a.x,c.x)&&same(a.z,c.z))
    assert(pads.some(a=>same(a.box.max.y,c.box.min.y)))
    assert(pads.some(a=>a.box.min.y<c.box.max.y && a.box.max.y>=2.975 && a.y>2.9))
  }
  assert.equal(fx(campus,40).length,3)
  assert.equal(fx(campus,41).length,1)
  const time=campus.find(a=>a.kind===clockCase)
  close(time.size.x,1.392*1.885)
  close(time.y,9.72)
  const old=load('market')
  assert.equal(fx(old,40).length,2)
  assert.equal(fx(old,93).length,17)
  for(const a of [westTiles,eastTiles])assert.equal(old.filter(p=>p.kind===a).length,8)
  const dim=(a,i,s)=>same(new Vector3().setFromMatrixColumn(a.matrix,i).length(),s)
  const sills=old.filter(a=>dim(a,0,1.805)&&dim(a,2,.265))
  assert.equal(sills.length,56)
  const slats=old.filter(a=>dim(a,0,.193)&&dim(a,1,.103))
  assert.equal(slats.length,216)
  for(const sill of sills){
    const leaves=old.filter(a=>a.effect===31&&same(a.y,sill.y+.71)
      && Math.hypot(a.x-sill.x,a.z-sill.z)<.01)
    assert.equal(leaves.length,1)
    const surround=old.find(a=>dim(a,0,1.524)&&same(a.y,sill.y+.71)
      &&Math.hypot(a.x-sill.x,a.z-sill.z)<.051)
    assert(surround.box.intersectsBox(sill.box))
    assert(surround.box.intersectsBox(leaves[0].box))
  }
  const trays=nearY(old,1.033)
  assert.equal(trays.length,24)
  for(const p of trays){
    close(p.box.min.y,1.01)
    assert(old.some(a=>same(a.y,.968)&&same(a.box.max.y,p.box.min.y)
       &&a.box.min.x<p.box.min.x&&a.box.max.x>p.box.max.x&&a.box.min.z<p.box.min.z&&a.box.max.z>p.box.max.z))
  }
  const posts=nearY(old,1.422)
  assert.equal(posts.length,16)
  for(const p of posts)close(p.box.min.y,.183)
  const lab=load('lab')
  assert.equal(fx(lab,43).length,50)
  for(const h of [10,14]){
    const pads=nearY(lab,h+.386)
    assert.equal(pads.length,30)
    for(const p of pads){
      close(p.box.min.y,h+.36)
      const legs=lab.filter(a=>same(a.x,p.x)&&same(a.z,p.z)&&same(a.size.x,.068))
      assert.equal(legs.length,1)
      const leg=legs[0]
      close(leg.box.min.y,p.box.min.y)
      assert(lab.some(a=>same(a.x,p.x)&&same(a.y,h+.703-.087*Math.cos(.18))&&
        a.box.containsPoint(new Vector3(leg.x,leg.box.max.y,leg.z))))
    }
  }
  const lake=load('lake')
  const porches=nearY(lake,1.271)
  assert.equal(porches.length,10)
  for(const post of porches){
    const slab=lake.find(a=>same(a.y,.241)&&a.box.containsPoint(new Vector3(post.x,post.box.min.y,post.z)))
    assert(slab)
    close(slab.box.min.y,.137)
    const plinth=lake.find(a=>same(a.x,post.x)&&same(a.z,post.z)&&same(a.y,.455))
    assert(plinth.box.min.y<=slab.box.max.y)
  }
  const marina=load('marina')
  assert.equal(marina.filter(a=>a.kind===hull).length,6)
  const fittings=[...lake,...marina].filter(a=>a.kind===cleat)
  assert.equal(fittings.length,18)
  for(const a of fittings){
    const top=a.y
    const on=top>.2?lake:marina
    const boards=on.filter(p=>same(p.box.max.y,top))
    for(const i of both)for(const j of both){
      const x=a.x+i*.1035,z=a.z+j*.0365
      const bolt=on.filter(p=>same(p.x,x)&&same(p.z,z)&&same(p.y,top+.006))
      assert.equal(bolt.length,1)
      const socket=on.find(p=>same(p.x,x)&&same(p.z,z)&&same(p.y,top+.0155))
      close(socket.box.min.y-top,.0115)
      close(bolt[0].box.min.y,top)
      const bearing=new Vector3(x,top-.001,z)
      assert(boards.some(p=>p.box.containsPoint(bearing)),JSON.stringify({top,x,z}))
      checks++
    }
  }
  const port=load('depot')
  const wheels=port.filter(a=>a.kind===tyre)
  assert.equal(wheels.length,12)
  for(const w of wheels){
    close(w.box.min.y,.155)
    assert(port.some(a=>same(a.y,1.186)&&same(a.z,w.z)&&Math.abs(w.x-a.x)<.041&&
      a.box.min.y>=w.box.max.y))
  }
  for(const s of both){
    const anchors=port.filter(a=>same(a.x,9.58*s)&&same(a.size.y,.086))
    assert.equal(anchors.length,6)
    anchors.sort((a,b)=>a.y-b.y)
    for(let j=0;j<3;j++)close(anchors[j*2].box.min.y,.155+j*1.81)
    for(let j=1;j<=2;j++)close(anchors[j*2].box.min.y,anchors[j*2-1].box.max.y)
  }
  for(const x of [-8.66,-4.33,0,4.33,8.66]){
    const door=port.find(p=>same(p.x,x)&&same(p.y,2.018))
    close(door.box.min.y,.155)
    if(Math.abs(x)===4.33){
      const frame=port.find(p=>same(p.x,x)&&same(p.y,2.112))
      assert(frame.box.min.z>door.box.max.z && frame.box.min.x>door.box.min.x && frame.box.max.x<door.box.max.x)
    }
  }
}
console.log('PASS six site transforms, colonnade, trays, roofs, panels, boats, mooring bolts, tyres and stacked freight',{placements,checks})
