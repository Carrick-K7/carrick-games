import { civicBed, daisy, rosette } from '../src/civicBeds.ts'
import assert from 'node:assert/strict'
import { Box3, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { closeCastings, distantCanopies, Kit, labels, shapes } from '../src/kit.ts'
import { civicKinds, makeLot } from '../src/city.ts'
import { civicBuilding } from '../src/civicArt.ts'
import { civicInside } from '../src/civicInside.ts'
import { civicParts } from '../src/civicObjects.ts'
import { clockCase, clockRim } from '../src/schoolArtifacts.ts'
import { schoolClock } from '../src/civicDetails.ts'

const mat=new MeshBasicMaterial({side:DoubleSide})
const almost=(a,b,tolerance=.000005)=>assert(Math.abs(a-b)<tolerance,a+' ≠ '+b)
let rays=0, clearance=Infinity
for(const kind of [clockCase,distantCanopies.get(clockCase)]){
  const m=new Mesh(shapes[kind],mat)
  m.scale.set(2784,2784,152)
  m.updateMatrixWorld()
  const q=new Box3().setFromObject(m,true)
  for(const v of ['x','y']){almost(q.max[v],1392); almost(q.min[v],-1392)}
  almost(q.min.z,0); almost(q.max.z,152)
  const d=1308/Math.SQRT2
  for(const [x,y] of [[0,0],[d,d],[d,-d],[-d,d],[-d,-d]]){
    for(const [z,r,object] of x?[[61,36,30],[127,54,48]]:[[98,1224,1214]]){
      for(let i=0;i<48;i++){
        const t=i*Math.PI/24
        const ray=new Raycaster(new Vector3(x,y,z),new Vector3(Math.cos(t),Math.sin(t),0))
        const hit=ray.intersectObject(m,false)[0]
        assert(hit && hit.distance>object && hit.distance<=r+.02,JSON.stringify([x,y,z,r,hit?.distance]))
        rays++
        clearance=Math.min(clearance,hit.distance-object)
      }
    }
    const start=new Vector3(x+41,y,190)
    const socket=new Raycaster(start,new Vector3(0,0,-1)).intersectObject(m,false)[0]
    if(x)almost(socket.point.z,110,.003)
    else assert(!socket)
  }
}
console.log('PASS clock rim, bore, four counterbores, face and shanks, both meshes',{rays,clearance})

function parts(k,low=false){
  const all=[]
  for(const {kind,mat,fx,col,near} of k.buckets.values()){
    const g=shapes[(low&&distantCanopies.get(kind))||kind]
    if(!g.boundingBox)g.computeBoundingBox()
    for(let i=0;i<mat.length;i+=16){
      const transform=new Matrix4().fromArray(mat,i)
      const [x,y,z]=transform.elements.slice(12,15)
      const bounds=g.boundingBox.clone().applyMatrix4(transform)
      all.push({kind,x,y,z,near,color:col.slice(i/16*3,i/16*3+3),fx:fx.slice(i/4,i/4+4),bounds})
    }
  }
  return all
}
const dial=new Kit(null)
clockRim(dial)
const fixed=parts(dial)
// The game uses one unit per two metres. Validate the assembled enamel
// and bezel at their actual world scale as well as the raw CAD parts.
for(const low of [false,true]){
  const build=parts(dial,low)
  const face=build.find(p=>p.fx[0]===39&&p.z===2.94)
  const housing=build.find(p=>p.kind===clockCase)
  for(const [part,diameter,depth] of [[face,2428,104],[housing,2784,152]]){
    for(const axis of ['x','y'])almost((part.bounds.max[axis]-part.bounds.min[axis])*2000,diameter,.001)
    almost((part.bounds.max.z-part.bounds.min.z)*2000,depth,.001)
    almost(part.x,0)
    almost(part.y,4.6)
  }
  almost(face.bounds.max.z,2.966)
  almost(housing.bounds.max.z,2.976)
}
const studs=fixed.filter(p=>p.z===2.955)
assert.equal(studs.length,4)
for(const p of studs)almost(Math.hypot(p.x,p.y-4.6),.654)
const indices=fixed.filter(p=>p.z===2.973)
assert.equal(indices.length,12)
for(let i=0;i<12;i++){
  const p=indices[i]
  almost(Math.hypot(p.x,p.y-4.6),.529)
  almost(p.bounds.max.z,2.98)
}
const moving=new Kit(null,true)
const school=makeLot('school',0,0,101,0)
for(let minute=0;minute<720;minute++){
  moving.reset()
  schoolClock(moving,school,minute)
  const hands=parts(moving)
  assert.equal(hands.length,2)
  for(const p of hands){
    assert(p.bounds.min.z>2.98)
    assert(p.bounds.max.z<3.035)
    assert(!indices.some(mark=>p.bounds.intersectsBox(mark.bounds)))
  }
}
console.log('PASS minute and hour hands at every minute, dial and fasteners',1440)

const k=new Kit(null,false,true), used=new Set(),nearby=new Box3(new Vector3(-.7,.226,1.99),new Vector3(.7,2.02,4.29))
const names={school:'社区学校',hospital:'综合医院',fire:'消防救援站',police:'街区警局'}
const lots=new Box3(new Vector3(-4.301,-.011,-4.301),new Vector3(4.301,6.001,4.301))
let count=0, transitions=0
// Contrast of the unlit design swatches. The shader mixes warm paper
// glyphs over the supplied panel, so a white panel loses the inscription.
function luminance(rgb){
  const [r,g,b]=rgb.map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
  return .2126*r+.7152*g+.0722*b
}
for(const title of civicKinds){
  const lot=makeLot(title,0,0,102,0)
  k.reset()
  civicBuilding(k,lot,title)
  for(const low of [false,true]){
    const all=parts(k,low)
    assert.deepEqual(all.filter(p=>p.fx[0]===5).map(p=>labels[p.fx[1]]),[names[title]])
    const sign=all.find(p=>p.fx[0]===5)
    assert((luminance([1,.99,.9])+.05)/(luminance(sign.color)+.05)>7)
    for(const p of all){
      assert(lots.containsBox(p.bounds),title+' '+p.kind+' '+JSON.stringify(p.bounds))
      assert(!nearby.intersectsBox(p.bounds),title+' entry '+p.kind)
      if(civicParts.has(p.kind)){assert(p.near);used.add(p.kind)}
      count++
    }
    const open=new Kit(null), cut=new Kit(null)
    civicInside(open,title)
    civicInside(cut,title,true)
    const full=parts(open,low), short=parts(cut,low)
    for (const room of [full,short]) {
      const desks=room.filter(p=>p.y===.635 && p.z===1.35)
      assert.equal(desks.length,2)
      for(const top of desks)assert.deepEqual(top.fx.slice(0,2),[97,8], 'wooden desks')
      assert(!room.some(p=>p.fx[0]===97 && p.fx[1]===18),'unexpected monitor image')
    }
    const nearBoard=p=>p.x>=-2.56&&p.x<=.78&&p.y>1.1&&p.z< -1.88
    assert(full.some(nearBoard)&&!short.some(nearBoard))
    if(title==='hospital'){
      const wheels=full.filter(p=>p.y===.304&&p.bounds.min.y<.228)
      assert.equal(wheels.length,4)
      for(const wheel of wheels)almost(wheel.bounds.min.y,.22,.00001)
    }
    if(title==='fire'){
      for(const p of full.filter(p=>p.x>2&&p.z< -1.2)) assert(p.bounds.max.z< -1.35)
    }
  }
  k.flush()
  for(const b of k.buckets.values()){
    if(!b.mat.length||!civicParts.has(b.kind))continue
    assert(closeCastings.has(b.kind)&&b.full&&b.reduced)
    const {center,radius}=b.mesh.boundingSphere
    for(const step of [-.01,.01,-.01,.01]){
      k.detail(center.clone().add(new Vector3(0,0,radius+9+step)),150)
      assert(b.mesh.visible)
      assert(b.mesh.geometry===(step>0?b.reduced:b.full))
      transitions++
    }
  }
}
assert(used.size>=20)
console.log('PASS all civic entries, parcel bounds, signs, cutaway mounts and LOD',{count,transitions,used:used.size})

const {libraryLamp,readingStation,stacks}=await import('../src/readingRoom.ts')
const {clinic}=await import('../src/living.ts')
const {library}=await import('../src/interiors.ts')
const hall=new Kit(null)
library(hall,makeLot('library',0,0,574,0))
for(const low of [false,true]){
  const surface=parts(hall,low).find(p=>p.y===.634 && p.z===-1.76)
  assert.deepEqual(surface.fx.slice(0,2),[97,8],'wooden circulation desk')
}
console.log('PASS wooden counter, reading desks and civic desks in both meshes and cutaways')
let packs=0,spines=0,legs=0
for(const low of [false,true]){
  for(const short of [false,true]){
    const fixtures=new Kit(null)
    clinic(fixtures,short)
    const pieces=parts(fixtures,low)
    for(const side of [-1,1]){
      for(let r=0;r<(short?1:5);r++){
        const base=.452+r*.341
        const shelf=pieces.find(p=>p.y===base&&p.x===1.89*side)
        almost(shelf.bounds.max.y,.469+r*.341)
        for(let n=0;n<8;n++){
          const x=1.89*side-.616+n*.173
          const bodies=pieces.filter(p=>p.x===x&&p.z===-1.724&&p.y>base&&p.y<base+.26)
          assert.equal(bodies.length,(n+r)%4===1?2:1)
          almost(Math.min(...bodies.map(p=>p.bounds.min.y)),shelf.bounds.max.y)
          for(const body of bodies){
            assert(body.bounds.min.x>shelf.bounds.min.x&&body.bounds.max.x<shelf.bounds.max.x)
            assert(body.bounds.max.y<base+.324)
          }
          packs++
        }
      }
      for(const offset of [-1,0,1]){
        const chair=pieces.filter(p=>p.x===side*1.87+offset*.51&&p.z>.84&&p.z<.9)
        almost(Math.max(...chair.map(p=>p.bounds.max.y)),.48)
        almost(Math.min(...chair.map(p=>p.bounds.min.y)),.22)
      }
    }
  }
  for(const x of [-4.41,-2.16,2.16,4.41]){
    const fixtures=new Kit(null)
    readingStation(fixtures,x,4.97)
    libraryLamp(fixtures,x,4.769,3.12)
    const pieces=parts(fixtures,low)
    const seat=pieces.find(p=>p.y===.422)
    almost(seat.bounds.max.y,.452)
    const top=pieces.find(p=>p.y===.635)
    almost(top.bounds.max.y,.6755)
    assert.deepEqual(top.fx.slice(0,2),[97,8],'wooden reading table')
    const book=pieces.filter(p=>p.y>=.6755&&p.y<.9&&p.z>4.66)
    assert(book.length>=10)
    for(const p of book){
      assert(p.bounds.min.x>=top.bounds.min.x&&p.bounds.max.x<=top.bounds.max.x)
      assert(p.bounds.min.y>=top.bounds.max.y-.00001)
    }
    for(const p of pieces.filter(p=>p.y===.37125||p.y===.306)){
      almost(p.bounds.min.y,.22)
      almost(p.bounds.max.y,p.y===.306?seat.bounds.min.y:.5225)
      legs++
    }
    assert.equal(pieces.filter(p=>p.fx[0]===10&&p.y===3.12-.71).length,1)
  }
  for(const rows of [1,4]){
    const cabinet=new Kit(null)
    stacks(cabinet,0,0,5.24,rows,3159)
    const pieces=parts(cabinet,low)
    const books=pieces.filter(p=>p.fx[0]===39&&p.fx[1]===5)
    assert(books.length>=54*rows)
    for(const b of books){
      const plank=pieces.find(p=>Math.abs(p.bounds.max.y-b.bounds.min.y)<.000001&&p.x===0&&p.z===0)
      assert(plank)
      assert(b.bounds.min.z>=plank.bounds.min.z&&b.bounds.max.z<=plank.bounds.max.z)
      assert(b.bounds.max.y<plank.bounds.max.y+.33)
      spines++
    }
  }
}
assert.equal(legs,32)
console.log('PASS packages and reading stacks seated on shelves, chair tops, lamps and folded pages',{packs,spines,legs})

const {pillow,seam}=await import('../src/bedroom.ts')
const {waitingSeat,clinicCot,wardFurniture}=await import('../src/wardObjects.ts')
for(const low of [false,true]){
  const seat=new Kit(null)
  waitingSeat(seat,0,0xffffff)
  const pieces=parts(seat,low)
  const [foot,mount,base,cushion,back]=[.22,.389,.421,.455,.636].map(y=>pieces.find(p=>p.y===y))
  almost(foot.bounds.min.y,.22)
  assert(foot.bounds.max.y>=mount.bounds.min.y)
  assert(mount.bounds.max.y>=base.bounds.min.y)
  assert(base.bounds.max.y>=cushion.bounds.min.y)
  almost(cushion.bounds.max.y,.48)
  assert(cushion.bounds.intersectsBox(back.bounds))
  for(const [fn,top] of [[clinicCot,.6935],[wardFurniture,.768]]){
    const bed=new Kit(null)
    fn(bed,0xffffff)
    const pieces=parts(bed,low)
    const cushion=pieces.find(p=>p.kind===pillow)
    const edge=pieces.find(p=>p.kind===seam)
    almost(Math.min(...pieces.map(p=>p.bounds.min.y)),.22)
    almost(cushion.bounds.min.y,top)
    assert(pieces.some(p=>Math.abs(p.bounds.max.y-top)<1e-6&&p.bounds.max.z>edge.bounds.max.z&&p.bounds.min.z<edge.bounds.min.z))
    assert(cushion.bounds.intersectsBox(edge.bounds))
  }
}
console.log('PASS ward and clinic support chain, wheel and seat heights')

let blades = 0, rooted = 0, sealed = 0
for (const kind of [daisy, rosette]) for (const key of [kind, distantCanopies.get(kind)]) {
  const g = shapes[key], edges = new Map(), point = i => new Vector3().fromBufferAttribute(g.attributes.position, i)
  const groups = kind === daisy ? 8 : 6
  const size = g.attributes.position.count / groups
  const vols = new Array(groups).fill(0)
  const edge = (a, b) => {
    const key = a < b ? a + ':' + b : b + ':' + a
    const ref = edges.get(key)
    if (ref) {
      assert.deepEqual(ref, [b, a])
      edges.set(key, [])
    } else edges.set(key, [a, b])
  }
  assert(Number.isInteger(size))
  for (let i = 0; i < g.index.count; i += 3) {
    const [a, b, c] = g.index.array.slice(i, i + 3)
    const first = point(a), second = point(b), third = point(c)
    const area = second.clone().sub(first).cross(third.clone().sub(first)).length()
    assert(area > 1e-8)
    const j = Math.floor(a / size)
    assert.equal(j, Math.floor(b / size))
    assert.equal(j, Math.floor(c / size))
    vols[j] += first.dot(second.cross(third)) / 6
    edge(a,b)
    edge(b,c)
    edge(c,a)
  }
  assert(vols.every(v => v > 0))
  assert([...edges.values()].every(v => v.length === 0))
  sealed += edges.size
  blades += groups
}
for (const type of ['school', 'hospital', 'police']) for (const side of [-1,1]) {
  const k = new Kit(null)
  const x = side * 2.52
  civicBed(k, type, x)
  assert(!k.near)
  for (const low of [true,false]) {
    const arr = parts(k, low)
    const soil = arr.find(p => Math.abs(p.y - .518) < 1e-6)
    const daisies = arr.filter(p => p.kind === daisy)
    assert.equal(daisies.length, 9)
    assert.equal(arr.filter(p => p.kind === rosette).length, 18)
    for (const p of arr) {
      assert(!p.bounds.intersectsBox(nearby))
      if (p.kind === daisy) {
        const stalk = arr.find(q => q.x === p.x && q.z === p.z && q.y < p.y && q.y > .55)
        assert(stalk && stalk.bounds.intersectsBox(soil.bounds))
        almost(stalk.bounds.max.y, p.y)
        rooted++
      }
      if (p.kind === rosette) {
        assert(soil.bounds.containsPoint(new Vector3(p.x, p.y, p.z)))
        rooted++
      }
    }
  }
}
console.log('PASS sealed petals and leaves, earthing and support in both detail levels', {blades, rooted, sealed})
