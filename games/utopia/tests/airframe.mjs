import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { Kit, shapes, distantCanopies } from '../src/kit.ts'
import { fuselage, rudder, wings, skin, turn } from '../src/aeroLoft.ts'
import { spinner, reducedSpinner } from '../src/turbofan.ts'
import { gearAxis, pavement, shoe, gear, rim, brake } from '../src/undercarriage.ts'
import { flightAt, scheduled } from '../src/flights.ts'
import { profile } from '../src/airframeTrim.ts'
import { cushions } from '../src/concourse.ts'
import { windscreen } from '../src/airside.ts'
import { aircraft } from '../src/aircraft.ts'

const V=(...q)=>new T.Vector3(...q),p=V(),m=new T.Matrix4()
const same=(a,b,d=.0001)=>assert(Math.abs(a-b)<d,a+' != '+b)
let faces=0,bores=0,gap=Infinity
for(const kind of [fuselage,wings,rudder,shoe,rim,brake,windscreen,...cushions]){
  for(const k of [kind,distantCanopies.get(kind)]){
    const g=shapes[k],v=g.attributes.position,n=g.attributes.normal
    const edge=new Set()
    const a=V(),b=V(),c=V(),cross=V()
    let volume=0
    for(let j=0;j<v.count;j++)same(p.fromBufferAttribute(n,j).length(),1)
    for(let j=0;j<g.index.count;j+=3){
      const [A,B,C]=g.index.array.subarray(j,j+3)
      a.fromBufferAttribute(v,A);b.fromBufferAttribute(v,B);c.fromBufferAttribute(v,C)
      cross.crossVectors(b.sub(a),c.sub(a))
      assert(cross.length()>1e-10,g.name)
      volume+=cross.dot(a)/6
      for(const [from,to] of [[A,B],[B,C],[C,A]]){
        assert(!edge.has(from*v.count+to))
        edge.add(from*v.count+to)
      }
      faces++
    }
    for(const key of edge)assert(edge.has(key%v.count*v.count+Math.floor(key/v.count)),g.name)
    assert(volume>0,g.name+' winding')
  }
}
const ray=new T.Raycaster()
for(const [i,key] of [spinner,reducedSpinner].entries()){
  const raw=JSON.parse(readFileSync(new URL('../src/inletHub'+(i?'Far':'')+'.json',import.meta.url)))
  const grp=shapes[key],{position,normal}=grp.attributes
  assert.equal(grp.name,'spinner-flange')
  assert(position.count>raw.position.length/3)
  assert.deepEqual([...grp.index.array.slice(0,raw.index.length)],raw.index)
  for(let j=0;j<position.count;j++){
    same(p.fromBufferAttribute(normal,j).length(),1)
    const {x,y,z}=p.fromBufferAttribute(position,j)
    if(j*3<raw.position.length){
      same(x,raw.position[j*3],1e-6);same(y,raw.position[j*3+1],1e-6);same(z,raw.position[j*3+2],1e-6)
    }else{
      const r=Math.hypot(x,y)*676
      if(r>211){
        const a=Math.round(Math.atan2(y,x)*10/turn)*turn/10
        const d=Math.hypot(x*676-296*Math.cos(a),y*676-296*Math.sin(a))
        assert(d<(z*106<30.99?11:22))
      }else assert(r<(z*106<73.99?184:211))
    }
  }
  const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(raw.position,3)).setIndex(raw.index)
  const part=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide}))
  part.scale.set(676,676,106);part.updateMatrixWorld()
  for(let j=0;j<=10;j++){
    const centre=j===10
    const x=centre?0:296*Math.cos(j*turn/10),y=centre?0:296*Math.sin(j*turn/10)
    const rr=centre?[181,207,218]:[10,20,25]
    for(let v=0;v<24;v++){
      const dx=Math.cos(v*turn/24),dy=Math.sin(v*turn/24)
      for(const [n,r] of rr.entries()){
        ray.set(V(x+r*dx,y+r*dy,155),V(0,0,-1))
        const hit=ray.intersectObject(part,false)[0]
        if(n)same(hit.point.z,(centre?[0,74,106]:[0,31,44])[n])
        else assert(!hit)
        bores++
      }
      for(const [n,z] of (centre?[19,92]:[19,38]).entries()){
        ray.set(V(x,y,z),V(dx,dy,0))
        gap=Math.min(gap,ray.intersectObject(part,false)[0].distance-rr[n])
        bores++
      }
    }
  }
}
assert(gap>.63)
console.log('PASS sealed fuselage, foils, tyres, slotted rims, brake plates, tug glass and cushions plus fan flange counterbores', {faces,bores,gap})


// Follow actual meshes along normals to each side of the fuselage. The
// clear aperture must remain in front of its dark backing, the rolled rim
// must be in front of that, and the last row must join the straight web.
const casing=name=>{
  const g=Object.values(shapes).find(s=>s.name===name)
  assert(g,name)
  return new T.Mesh(g)
}
const profiles=[.224,.202,.178]
let maxSag=0
for(const w of profiles){
  const r=w===.178?.083:w===.202?.09:.092
  const h=w===.178?.251:w===.202?.28:.302
  for(let j=0;j<8;j++){
    const a=profile(w,h,r,8,2,j),b=profile(w,h,r,8,2,j+1)
    const x=(a[0]+b[0])*.5-w*.5+r,y=(a[1]+b[1])*.5+h*.5-r
    maxSag=Math.max(maxSag,r-Math.hypot(x,y))
  }
}
assert(maxSag<.00045)
let sight=0,margin=Infinity
for(const end of ['','-far']){
  const dark=casing('window-surround'+end),clear=casing('cabin-glazing'+end),seal=casing('lap-joints'+end)
  for(let j=0;j<25;j++){
    const x=(j-10)*.374
    if([-4,.66,5.71].some(d=>Math.abs(d-x)<=.349))continue
    for(const s of [-1,1]){
      const probe=(dx,a)=>{
        const eye=V(...skin(x+dx,a,s,.4)),axis=V(0,-Math.sin(a),-s*Math.cos(a))
        const ray=new T.Raycaster(eye,axis,0,.61)
        const hits=ray.intersectObjects([dark,clear,seal],false)
        assert(hits.length)
        return hits
      }
      for(const delta of [-.085,0,.085]){
        const glass=probe(0,.304+delta)
        assert(glass[0].object===clear,'blocked cabin pane')
        const back=glass.find(p=>p.object===dark)
        assert(back)
        margin=Math.min(margin,back.distance-glass[0].distance)
        sight++
      }
      for(const edge of [-.096,.096]){
        const rim=probe(edge,.304)
        assert(rim[0].object===seal,'missing reveal')
        sight++
      }
    }
  }
}
assert(margin>.004)
console.log('PASS two cabin shells, rounded aperture deviation and unobstructed glazing',{sight,maxSag,margin})

let holes=0
for(const fine of [true,false]){
  const plate=new T.Mesh(shapes[fine?brake:distantCanopies.get(brake)])
  const metal=new T.Mesh(shapes[fine?rim:distantCanopies.get(rim)])
  for(let j=0;j<8;j++){
    // One sample on every web, vent and fastener. Probe both chamfers
    // as well as the axial cap on the same outward-facing side.
    for(const [offset,r,target,z] of [
      [0,.33,metal,.958],[.5,.33,plate,.788],[.5,.182,plate,1.019],
      [.5,.488,metal,1.016],[.5,.07,metal,1.044],
    ]){
      const a=turn*(j+offset)/8
      ray.set(V(r*Math.cos(a),r*Math.sin(a),2),V(0,0,-1))
      const hit=ray.intersectObjects([plate,metal],false)[0]
      assert(hit&&hit.object===target,[fine,j,r,hit?.object.geometry.name])
      same(hit.point.z,z,.004)
      holes++
    }
  }
}
console.log('PASS bearing cap, ring, web, vent and lug against the brake plate',holes)
const kit=new Kit(null,true)
let land=0,fold=0,down=0,clearance=Infinity,lowest=Infinity,rimVertices=0,rimGap=Infinity
for(let i=0;i<20000;i++)for(const id of [0,1]){
  const f=flightAt(i*.01,id)
  if(f.gear===1){
    for(const front of [true,false]){
      const {x,y,r}=gearAxis(f,front)
      const h=f.y+Math.cos(f.pitch)*y+Math.sin(f.pitch)*x-r
      if(f.phase<=62.87||f.phase>=134){
        same(h,pavement+(front?7.41*Math.sin(f.pitch):0),.000001)
        land++
      }
      assert(h>=pavement-1e-6)
    }
  }
  if((i%10||f.gear===0) && (i%100||!f.visible))continue
  kit.reset()
  aircraft(kit,f,scheduled[id])
  let wheels=0,hubs=0
  for(const {mat,kind} of kit.buckets.values()){
    if(kind===spinner)hubs+=mat.length/16
    if(kind!==shoe)continue
    for(let j=0;j<mat.length;j+=16){
      m.fromArray(mat,j)
      const bottom=m.elements[13]-Math.hypot(m.elements[1],m.elements[5])-.372*Math.abs(m.elements[9])
      assert(bottom>=pavement-.00001)
      lowest=Math.min(bottom,lowest)
      wheels++
    }
  }
  assert.equal(wheels,f.gear?6:0)
  assert.equal(hubs,2)
  down+=wheels
}
for(let j=0;j<=100;j++){
  kit.reset()
  gear(kit,{...flightAt(0,0),pitch:0,gear:j===100?.000001:1-j/100})
  let wheels=0,rims=0
  for(const {mat,kind} of kit.buckets.values()){
    if(kind===rim||kind===brake){
      for(let i=0;i<mat.length;i+=16){
        m.fromArray(mat,i)
        rims++
        if(j===100){
          for(const shape of [kind,distantCanopies.get(kind)]){
            const v=shapes[shape].attributes.position
            for(let t=0;t<v.count;t++){
              const {x,y,z}=p.fromBufferAttribute(v,t).applyMatrix4(m)
              const [_,center,r]=skin(x,0,1)
              rimGap=Math.min(rimGap,r-Math.hypot(y-center,z))
              rimVertices++
            }
          }
        }
      }
    }
    if(kind!==shoe)continue
    for(let n=0;n<mat.length;n+=16){
      m.fromArray(mat,n)
      const gap=Math.abs(m.elements[14])-.372*m.elements[10]
      assert(gap>0)
      if(j===100){
        const v=shapes[kind].attributes.position
        for(let t=0;t<v.count;t++){
          const {x,y,z}=p.fromBufferAttribute(v,t).applyMatrix4(m)
          const r=skin(x,0,1)[2],h=skin(x,0,1)[1]
          clearance=Math.min(clearance,r-Math.hypot(y-h,z))
        }
      }
      wheels++
    }
  }
  assert.equal(wheels,6)
  assert.equal(rims,12)
  fold+=wheels
}
assert(rimGap>.012,rimGap)
console.log('PASS fully folded brake and lug clearance',{rimGap,rimVertices})
assert(clearance>.012)
console.log('PASS ground roll, flare, retract and stow',{land,down,lowest,fold,clearance})
