import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import * as T from '../dist/vendor/three.core.js'
import {Round} from '../dist/sim.js?v=2.22.58'
import {terrain} from '../dist/port.js?v=2.22.58'
import {paint} from '../dist/geo.js?v=2.22.58'
import {dress} from '../dist/collection.js?v=2.22.58'
import {trace,impactSurface} from '../dist/world.js?v=2.22.58'
import {Contacts,groundKind} from '../dist/contact.js?v=2.22.58'
import {faceAt} from '../dist/receivers.js?v=2.22.58'
import {radiusOf} from '../dist/tanks.js?v=2.22.58'

Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
const art=await loadArt(),m=dress(paint(art),art),world=new T.Scene()
const r=new Round({format:0,seed:771}),boxes=r.boxes
const map=terrain(world,r,art,m,false)
const group=new Contacts(world,map,false)
const {receivers,stamps}=group
// Independently cast into the owning mesh. A patch which only touches the
// tank at its centre, or spills past a board edge, must fail at its rim.
const tri=new T.Triangle(),closest=new T.Vector3(),point=new T.Vector3()
const local=new T.Matrix4()
let inspected=0,probes=0,maxError=0,fills=0
function seating(a){
 const o=a.owner,g=o.geometry,pos=g.attributes.position,idx=g.index.array
 local.identity()
 if(o.isInstancedMesh)o.getMatrixAt(o.userData.covers.findIndex(b=>b.index===a.b.index),local)
 local.premultiply(o.matrixWorld).invert()
 const seen=new Set()
 for(let i=0;i<a.indices.length;i+=3){
  for(let j=0;j<3;j++){
   const id=a.indices[i+j]
   if(seen.has(id))continue
   seen.add(id)
   const x=a.uv[id*2]*8-a.tile%8,y=(1-a.uv[id*2+1])*4-(a.tile>>3)
   assert(x>.012&&x<.988&&y>.012&&y<.988)
   point.fromArray(a.points,id*3).addScaledVector(a.n,-.00084).applyMatrix4(local)
   let best=Infinity
   const ch=g.userData.chunks
   for(let p=0;p<(ch?ch.length:8);p+=8){
    if(ch&&closest.fromArray(ch,p).distanceToSquared(point)>(ch[p+3]+.001)**2)continue
    const first=ch?ch[p+6]:0,end=ch?first+ch[p+7]:idx.length
    for(let k=first;k<end;k+=3){
     tri.a.fromBufferAttribute(pos,idx[k]);tri.b.fromBufferAttribute(pos,idx[k+1]);tri.c.fromBufferAttribute(pos,idx[k+2])
     best=Math.min(best,tri.closestPointToPoint(point,closest).distanceTo(point))
     if(best<1e-7)break
    }
    if(best<1e-7)break
   }
   assert(best<.00001,['unseated',best,a.b?.type,a.b?.index].join(' '))
   maxError=Math.max(maxError,best)
   inspected++
  }
 }
}
const counts={}
function probe(b,x,y,z,inspect=false){
 const at={x,y,z},e={at,box:b,surface:b?impactSurface(b,y):'dirt'}
 const mark=receivers.stamp(e,.147,.23,probes%32)
 assert(mark,['no contact',b?.type,b?.index,x,y,z].join(' '))
 assert(mark.n.dot(faceAt(e))>.235)
 assert(mark.center.distanceTo(at)<(b?.area!==undefined||b?.type==='block'?.441:.212))
 const key=b?.incline?'ramp':b?.type||'floor'
 counts[key]=(counts[key]||0)+1
 if(inspect)seating(mark)
 fills+=mark.indices.length/3
 probes++
 return mark
}
for(const b of boxes){
 if(b.type==='tank'||b.type==='drum'){
  for(let i=0;i<32;i++){
   const t=i*Math.PI/16,x=Math.cos(t),z=Math.sin(t)
   const rad=b.type==='tank'?radiusOf(b):.425/Math.max(Math.abs(x),Math.abs(z))
   // Start on the simulation's round shell or square drum envelope.
   const h=b.type==='tank'?4.33:.75,at={}
   const depth=trace([b],b.x+x*(rad+.27),h,b.z+z*(rad+.27),-x,0,-z,.6,at)
   assert(at.box===b&&Math.abs(depth-.27)<.0001)
   probe(b,b.x+rad*x,h,b.z+rad*z,i%4===0||b.index===101)
  }
 }else if(b.incline)probe(b,b.x,b.top-Math.abs(b.incline)*.5,b.z,true)
 else if(['crate','block','car','panel','container','depot'].includes(b.type))for(const s of [-1,1]){
  probe(b,b.x,b.y+b.h*.45,b.z+s*b.d*.5,b.index%13===0||b.area!==undefined)
 }
}
assert.deepEqual(counts,{block:176,container:262,depot:56,crate:182,drum:896,car:30,panel:76,tank:352,ramp:87})
const edge=boxes.find(b=>b.type==='crate'&&b.area===undefined)
// The collision bound is 31.5 mm wider than this crate face.
const voidAt={x:edge.maxX-.031,y:1.23,z:edge.maxZ}
assert(!receivers.stamp({at:voidAt,box:edge,surface:'timber'},.147,.23,16))
const corner=probe(edge,edge.maxX-.045,1.23,edge.maxZ,true)
assert(corner.points.every((n,i)=>i%3||n<edge.maxX-.0314))
const barrier=boxes.find(b=>b.type==='block')
for(const y of [.039,.23,.435,.53,.667,.899,1.06])for(const z of [0,barrier.d/2-.041]){
 const mark=probe(barrier,barrier.maxX,y,barrier.z+z,true)
 assert(mark.center.x<=barrier.maxX)
}
const stripe=probe(null,0,0,10)
const levels=new Set(stripe.points.filter((_,i)=>i%3===1).map(y=>Math.round((y-.00084)*1000)))
assert(levels.has(9)&&levels.has(0))
assert(stripe.owner===map.guides.children[0])
probe(null,-20,0,44,true)
assert.equal(groundKind(-20,44,group.yard),'stone')
assert.equal(groundKind(0,10,group.yard),'pool')
assert.equal(groundKind(0,10,null),'dirt')
assert(!receivers.stamp({surface:'metal',at:{x:0,y:1,z:0}},.1,0,0))
const mat=stamps.material
assert(mat.map.colorSpace===T.SRGBColorSpace&&mat.bumpMap.colorSpace===T.NoColorSpace)
assert(mat.bumpMap===mat.roughnessMap&&mat.roughnessMap===mat.metalnessMap)
const shapes=new Set()
for(const tex of [mat.map,mat.bumpMap]){
 const c=tex.image.getContext('2d')
 assert.equal(c.canvas.width,1024);assert.equal(c.canvas.height,512)
 for(let i=0;i<32;i++){
  const bytes=c.getImageData(i%8*128,(i>>3)*128,128,128).data
  let solid=0,steel=0,min=255,max=0
  for(let j=0;j<bytes.length;j+=4){
   if(bytes[j+3]>127)solid++
   if(bytes[j+2]>127)steel++
   min=Math.min(min,bytes[j]);max=Math.max(max,bytes[j])
  }
  if(tex===mat.map){
   assert(solid>450&&solid<9900)
   assert(!bytes[3]&&!bytes.at(-1))
   shapes.add(Buffer.from(bytes).toString('base64'))
  }else{
   assert.equal(steel>0,i<8)
   assert(max-min>72)
  }
 }
}
assert.equal(shapes.size,32)
const shot=(x=0,z=10)=>group.emit(r,{at:{x,y:0,z},surface:'dirt'},()=>{})
Object.assign(r.p,{x:0,z:9})
const state=r.time
shot()
group.draw(state)
assert(stamps.visible&&stamps.geometry.drawRange.count>0&&group.marks[0].tile>=28)
const version=stamps.geometry.index.version
group.draw(state+.1)
assert.equal(stamps.geometry.index.version,version)
group.reset()
assert(!stamps.visible&&!group.spray.length)
group.emit(r,{at:{x:1,y:1.19,z:8},direct:true},()=>{})
assert(group.spray.length&&!group.marks.length)
for(let i=0;i<80;i++)shot(i*.14,10)
group.draw(state+.032)
assert.equal(group.marks.length,52)
assert.equal(stamps.geometry.userData.chunks.length,52*8)
assert(group.spray.length<=147)
for(const row of Object.values(group.batch))for(const mesh of row){
 assert(mesh.count<=60)
 assert(mesh.instanceMatrix.array.every(Number.isFinite))
}
group.draw(state+32)
assert(!stamps.visible&&!group.spray.length&&!group.marks.length)
group.emit(r,{surface:'timber',box:edge,at:{x:edge.x,y:.74,z:edge.maxZ}},()=>{})
group.draw(state+.04)
assert(stamps.visible)
edge.dead=true
group.draw(state+.05)
assert(!stamps.visible&&!group.marks.length)
// Shoot along oblique sight lines. The cast wall narrows substantially
// at shoulder level, and should still lie at the original cursor.
for(const z of [-1.3,-.47,.09,1.81]){
 const at=new T.Vector3(barrier.maxX,.825,barrier.z),eye=at.clone().add(new T.Vector3(1,.07,z))
 const hit=receivers.stamp({at,box:barrier,surface:'stone'},.14,.11,8,eye)
 assert(hit&&hit.center.x<at.x-.2)
 const view=new T.Ray(eye,at.clone().sub(eye).normalize())
 assert(view.distanceToPoint(hit.center)<1e-8)
}

// A shot before release must remain at the same point in the cargo frame.
group.reset()
const cargo=r.load
map.cargo.position.set(cargo.x,cargo.y,cargo.z)
Object.assign(r.p,{x:cargo.x+4,z:cargo.z})
const at={x:cargo.maxX,y:cargo.y+.565,z:cargo.z+.75}
group.emit(r,{surface:'metal',at,box:cargo},()=>{})
group.draw(state)
const mark=group.marks[0]
assert(mark?.attached)
const rest=map.cargo.worldToLocal(mark.center.clone())
for(let i=0;i<=81;i++){
 const t=i/100
 map.cargo.position.y=Math.max(0,3.68-5.63*t*t)
 map.cargo.rotation.z=-.064*Math.sin(Math.PI*t/.81)
 group.draw(state+t)
 assert(stamps.visible)
 const check=map.cargo.worldToLocal(mark.center.clone())
 assert(check.distanceTo(rest)<1e-9)
}
group.reset()
console.log({probes,fills,inspected,maxError,tiles:shapes.size})
