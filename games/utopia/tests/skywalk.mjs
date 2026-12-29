import assert from 'node:assert/strict'
import { Box3, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { Kit, shapes, distantCanopies } from '../src/kit.ts'
import { louvre, liftHead, girder, carriage } from '../src/skywalk.ts'
import { corner, deck, width, bridges } from '../src/bridges.ts'
import { liftY } from '../src/stationAccess.ts'
import { overpasses, bridgeCars } from '../src/bridgeModels.ts'
import { visor } from '../src/signalHead.ts'
import { signalMast } from '../src/avenues.ts'
import { BlockGrid } from '../src/street.ts'
const close=(a,b,t=.000003)=>assert(Math.abs(a-b)<t,a+' ≠ '+b)
const mat=new MeshBasicMaterial({side:DoubleSide})
const geometry=(kind,low)=>shapes[(low&&distantCanopies.get(kind))||kind]
const sides=[-1,1]
let bolts=0,slot=0,min=Infinity
for(const low of [false,true]){
  const m=new Mesh(geometry(louvre,low),mat)
  m.scale.set(1096,476,48)
  m.updateMatrixWorld()
  const box=new Box3().setFromObject(m,true)
  for(const [axis,w] of [['x',1096],['y',476]]){
    close(box.min[axis],-w/2)
    close(box.max[axis],w/2)
  }
  close(box.min.z,0)
  close(box.max.z,48)
  const down=(x,y)=>new Raycaster(new Vector3(x,y,75),new Vector3(0,0,-1)).intersectObject(m,false)[0]
  for(const x of [-494,494])for(const y of [-181,181]){
    assert(!down(x,y))
    close(down(x+18,y).point.z,31,.001)
    for(const [z,r,bolt]of [[16,15,12],[38,27,24]])for(let i=0;i<48;i++){
      const a=i*Math.PI/24
      const ray=new Raycaster(new Vector3(x,y,z),new Vector3(Math.cos(a),Math.sin(a),0))
      const d=ray.intersectObject(m,false)[0]?.distance
      assert(d>bolt && d<=r+.01,JSON.stringify({low,x,y,z,d}))
      min=Math.min(min,d-bolt)
      bolts++
    }
  }
  for(const y of [-138,-46,46,138])for(let x=-410;x<=410;x+=10){
    assert(!down(x,y))
    for(const s of sides){
      const ray=new Raycaster(new Vector3(x,y,24),new Vector3(0,s,0))
      close(ray.intersectObject(m,false)[0]?.distance,30.5,.001)
      close(down(x,y+s*39).point.z,48,.001)
      slot++
    }
  }
  for(const kind of [louvre,visor])assert(geometry(kind,true).index.count<geometry(kind,false).index.count/2)
}
console.log('PASS lift grille width, bore, counterbore, clear slots and both detail levels',{bolts,slot,min})

function parts(k,low=false){
  let out=[]
  for(const {kind,mat,fx}of k.buckets.values()){
    const g=geometry(kind,low)
    if(!g.boundingBox)g.computeBoundingBox()
    for(let j=0;j<mat.length;j+=16){
      const t=new Matrix4().fromArray(mat,j),[x,y,z]=t.elements.slice(12,15)
      out.push({kind,x,y,z,t,box:g.boundingBox.clone().applyMatrix4(t),effect:fx[j/4]})
    }
  }
  return out
}
let samples=0,sweeps=0,slots=0,space=Infinity
for(const low of [false,true]){
  for(const x of sides)for(const z of sides){
    const k=new Kit(null)
    liftHead(k,x,z)
    assert(k.base.equals(new Matrix4())&&!k.near)
    assert.equal(new BlockGrid(k).cells.size,0)
    const p=parts(k,low)
    const cab=new Kit(null)
    carriage(cab,x,z)
    const car=parts(cab,low)
    for(const a of car){
      const vertex=new Vector3()
      const points=geometry(a.kind,low).attributes.position
      for(let i=0;i<points.count;i++){
        vertex.fromBufferAttribute(points,i).applyMatrix4(a.t)
        assert(Math.abs(vertex.x)+Math.abs(vertex.z)<1.215)
        assert(Math.max(Math.abs(vertex.x),Math.abs(vertex.z))<.681)
        assert(vertex.y<=1.555)
      }
    }
    const vents=p.filter(o=>o.kind===louvre)
    assert.equal(vents.length,2)
    for(const a of vents){
      const pose=new Matrix4().makeRotationY(Math.atan2(a.x,a.z)).setPosition(a.x,a.y,a.z).invert()
      const found=p.map(o=>new Vector3(o.x,o.y,o.z).applyMatrix4(pose))
      for(const u of sides)for(const v of sides){
        for(const dz of [.007,.02]){
          const d=found.filter(o=>o.distanceTo(new Vector3(u*.247,v*.0905,dz))<.00001)
          assert.equal(d.length,1)
          samples++
        }
      }
      for(const dy of [-.069,-.023,.023,.069]){
        const fin=p.find((_,i)=>found[i].distanceTo(new Vector3(0,dy,.018))<.00001)
        const b=geometry(fin.kind,low).boundingBox.clone().applyMatrix4(pose.clone().multiply(fin.t))
        assert(b.min.y>dy-.01525 && b.max.y<dy+.01525)
        assert(b.min.x>-.212 && b.max.x<.212)
        slots++
      }
    }
    for(const o of p){
      if(o.box.min.x<.68&&o.box.max.x>-.68&&o.box.min.z<.68&&o.box.max.z>-.68){
        space=Math.min(space,o.box.min.y-(deck+1.554))
        assert(o.box.min.y>=deck+1.57,JSON.stringify(o.box))
      }
    }
  }
  for(const plate of [3.42,4.39]){
    const k=new Kit(null)
    girder(k,plate)
    assert(!k.near&&k.base.equals(new Matrix4()))
    assert.equal(new BlockGrid(k).cells.size,0)
    for(const a of parts(k,low)){
      assert(a.box.min.y>=deck-.301)
      if(a.box.max.y>deck+.018)assert(Math.abs(a.z-corner)>width/2-.085)
    }
  }
  const k=new Kit(null)
  signalMast(k)
  const shells=parts(k,low).filter(a=>a.kind===visor)
  assert.equal(shells.length,3)
  for(const hood of shells){
    const g=geometry(visor,low)
    const v=g.attributes.position
    for(let i=0;i<v.count;i++){
      const r=Math.hypot(v.getY(i),v.getZ(i))
      assert(r>.058&&r<.071)
    }
    const m=new Mesh(g,mat)
    m.matrixWorld.copy(hood.t)
    for(let i=0;i<48;i++){
      const a=i*Math.PI/24
      const origin=new Vector3(4,hood.y+.052*Math.cos(a),hood.z+.052*Math.sin(a))
      assert.equal(new Raycaster(origin,new Vector3(-1,0,0)).intersectObject(m,false).length,0)
    }
  }
}
for(const b of bridges)for(const l of b.lifts)for(let t=0;t<90;t+=.125){
  const y=liftY(l,t)
  assert(y>=l.base-.00001&&y<=deck+.00001)
  sweeps++
}
const scene=new Kit(null)
overpasses(scene)
const installed=parts(scene).filter(p=>p.kind===louvre)
assert.equal(installed.length,bridges.length*8)
for(const {n,lifts} of bridges){
  const t=n.id+.573
  const cars=new Kit(null)
  bridgeCars(cars,t,n.center)
  for(const l of lifts){
    const foot=parts(cars).find(p=>p.effect===46&&Math.hypot(p.x-l.x,p.z-l.z)<.01)
    close(foot.box.max.y,liftY(l,t))
  }
}
console.log('PASS paired motor panels, fasteners, lift headroom, guard clearances and unobstructed signal lenses',
  {samples,sweeps,slots,space,installed:installed.length})
