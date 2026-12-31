import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.core.js'
import {loadArt} from '../tools/framebench.cjs'
import {paint} from '../dist/geo.js?v=2.22.54'
import {dress} from '../dist/collection.js?v=2.22.54'
import {finish} from '../dist/finish.js?v=2.22.54'
import {helicopter,rover} from '../dist/models.js?v=2.22.54'
import {objectAt} from '../dist/showcase.js?v=2.22.54'

Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
const art=await loadArt(),m=dress(paint(art),art)
finish(m)
const cast=new T.Raycaster()
function first(objects,from,dir){
 cast.set(new T.Vector3(...from),new T.Vector3(...dir))
 return cast.intersectObjects(objects,false)[0]?.object
}

const {airframe:image}=art,{width:w,height:h}=image
assert.equal(w,2172);assert.equal(h,724)
const c=createCanvas(w,h).getContext('2d')
c.drawImage(image,0,0)
const data=c.getImageData(0,0,w,h).data
// Flood fill only from the neutral background of this source sheet.
// A grey screw or inlet inside the airframe is a legitimate paint sample.
const matte=new Uint8Array(w*h),queue=new Uint32Array(w*h)
let count=0
function visit(i){
 if(matte[i])return
 const j=i*4
 if(Math.abs(data[j]-91)>4||Math.abs(data[j+1]-91)>4||Math.abs(data[j+2]-91)>4)return
 matte[i]=1;queue[count++]=i
}
visit(0)
for(let k=0;k<count;k++){
 const p=queue[k],x=p%w
 if(x)visit(p-1)
 if(x+1<w)visit(p+1)
 if(p>=w)visit(p-w)
 if(p+w<w*h)visit(p+w)
}
assert(count>900000&&count<1020000)
function chart(meshes){
 let taps=0
 for(const {geometry:g,material:mat} of meshes){
  if(mat!==m.airframe)continue
  const index=g.index.array,{uv}=g.attributes
  for(let i=0;i<index.length;i+=3){
   const a=index[i],b=index[i+1],d=index[i+2]
   // A triangle can bridge two painted islands even if all its
   // corners are valid. Include edges and internal barycentric taps.
   for(let u=0;u<=8;u++)for(let v=0;v<=8-u;v++){
    const x=Math.floor((uv.getX(a)*u+uv.getX(b)*v+uv.getX(d)*(8-u-v))*w/8)
    const y=Math.floor((1-(uv.getY(a)*u+uv.getY(b)*v+uv.getY(d)*(8-u-v))/8)*h)
    assert(x>=0&&x<w&&y>=0&&y<h)
    if(matte[y*w+x])assert.fail('Airframe samples outside paint at '+[x,y])
    taps++
   }
  }
 }
 return taps
}

rover(m,false)
const stats=[]
for(const level of [0,2]){
 const {heli,blades,tail}=helicopter(m,level)
 const body=heli.userData.parts.body.children
 const deck=m.flightDeck
 assert(deck.userData.canopy&&deck.userData.laminate&&deck.depthWrite)
 assert.notEqual(deck,m.ballisticGlass)
 assert.equal(deck.map,m.ballisticGlass.map)
 assert.notEqual(deck.customProgramCacheKey(),m.ballisticGlass.customProgramCacheKey())
 const windows=body.filter(o=>o.material===deck)
 assert.equal(windows.length,1)
 const {uv}=windows[0].geometry.attributes
 assert(uv.count>100&&uv.array.every(v=>v>0&&v<1))
 const taps=chart(body)
 assert(taps>10000)
 const hubs=[blades,tail],sweep=[0,0]
 const pos=new T.Vector3(),q=new T.Vector3(),origin=new T.Vector3()
 for(let j=0;j<32;j++){
  blades.rotation.y=2*Math.PI*j/32;tail.rotation.x=2*Math.PI*j/32
  heli.updateMatrixWorld(true)
  for(const [k,hub] of hubs.entries()){
   const axis=k?new T.Vector3(1,0,0):new T.Vector3(0,1,0)
   origin.copy(hub.position).addScaledVector(axis,.122)
   cast.set(origin,axis.clone().negate())
   const hit=cast.intersectObjects(body,false)[0]
   assert(hit&&hit.distance<.124,'rear of rotor separated')
   let radius=0
   for(const part of hub.children){
    const p=part.geometry.attributes.position
    for(let i=0;i<p.count;i++){
     pos.fromBufferAttribute(p,i).applyMatrix4(part.matrixWorld).sub(hub.position)
     radius=Math.max(radius,q.copy(pos).addScaledVector(axis,-pos.dot(axis)).length())
    }
   }
   if(j===0)sweep[k]=radius
   assert(Math.abs(radius-sweep[k])<1e-7)
  }
 }
 assert(Math.abs(sweep[0]-7.434)<.01&&Math.abs(sweep[1]-1.19)<.004)
 const sole=[1,1,1,1]
 for(const part of body){
  const p=part.geometry.attributes.position
  for(let i=0;i<p.count;i++){
   const y=p.getY(i)
   if(y> -1.98)continue
   const k=Number(p.getX(i)>0)+(p.getZ(i)>0?2:0)
   sole[k]=Math.min(y,sole[k])
  }
 }
 assert(sole.every(y=>Math.abs(y+2.05)<.003),sole)
 assert(Math.max(...sole)-Math.min(...sole)<.001)
 let glass=0,total=0
 function check(a,b){
  const part=first(body,a,b)
  assert(part,'no cabin behind glass at '+a)
  glass+=Number(part.material===deck);total++
 }
 for(const s of [-1,1]){
  // Above the inspection strip the digits run from nose to tail on
  // the port side. Their order reverses in world space on the other.
  let previous
  for(let j=0;j<=9;j++){
   cast.set(new T.Vector3(s*3,.43,2.71+j*.126),new T.Vector3(-s,0,0))
   const hit=cast.intersectObjects(body,false)[0]
   assert.equal(hit?.object.material,m.airframe)
   if(previous!==undefined)assert((previous-hit.uv.x)*s>.003,'mirrored serial')
   previous=hit.uv.x
  }
  for(const y of [.405,.511,.617,.723]){
   for(const x of [.24,.368,.492,.63])check([s*x,y,-7],[0,0,1])
  }
  for(const z of [-2.623,-1.578,-.205,1.168]){
   for(const d of [-.108,0,.108])for(const y of [.171,.33,.49,.553])
    check([s*3.66,y,z+d],[-s,0,0])
  }
 }
 assert.equal(glass,total)
 if(level===2){
  const catalogue=objectAt(2,m)
  const shell=catalogue.userData.parts.body.children
  assert.deepEqual(shell.map(o=>o.geometry.uuid),body.map(o=>o.geometry.uuid))
  assert(shell.some(o=>o.material===deck))
 }
 stats.push({level,taps,glass,total,sole,sweep})
}
console.log(stats)
