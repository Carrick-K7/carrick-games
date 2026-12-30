import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {Pack} from '../dist/geo.js?v=2.22.48'
import {makePort} from '../dist/world.js?v=2.22.48'
import {halls} from '../dist/layout.js?v=2.22.48'
import {spreader,hoist} from '../dist/district.js?v=2.22.48'
import {quayViews} from '../tools/study-views.mjs'

const outline=new Pack(),trim=new Pack()
spreader(outline,trim,0,0,halls[1].h-2.09-.55)
const names=['flat','plate','bayWall','bayEnd','traffic','serial','brand1']
const mats=Object.fromEntries(names.map(k=>[k,new T.MeshBasicMaterial()]))
const top=[outline,trim].map(g=>g.build(mats,true))
const {cargo}=hoist(new T.Group(),mats),b=makePort().find(b=>b.type==='freight')
assert.equal(b.x,halls[1].x-3.65)
assert.equal(b.z,halls[1].z+.35)
assert(Math.abs(b.top-6.3)<1e-9)
for(const a of [...top,cargo])a.updateMatrixWorld(true)
const v=(...a)=>new T.Vector3(...a)
function sample(list,origin,direction){
 const hit=new T.Raycaster(origin,direction,0,10).intersectObjects(list,true)[0]
 assert(hit)
 return hit.point.y
}
const dh=v(0,-1,0),up=v(0,1,0)
let pins=0,minSeat=1,minGap=1,overlaps=0
for(const s of [-1,1])for(const k of [-1,1]){
 const x=s*1.262,z=k*2.74
 const pin=sample(top,v(x,6,z),up)
 const head=sample(top,v(x+.06*s,6,z),up)
 const floor=sample([cargo],v(x,2.8,z),dh)
 const lip=sample([cargo],v(x+s*.102,2.8,z),dh)
 assert(Math.abs(pin-6.291)<.0001)
 assert(Math.abs(floor-2.576)<.0001&&Math.abs(lip-2.62)<.0001)
 assert(pin>b.y+floor&&pin<b.y+lip&&head>b.top)
 const winch=sample(top,v(s*1.25,8,k*2.42),dh)
 assert(Math.abs(winch-7.96)<.0001)
 // Inspect the whole bottom rim of each pin in the tilting box's
 // coordinates. Only count lateral clearance while inside the socket.
 for(let i=0;i<=200;i++){
  const t=.81*i/200,angle=-.064*Math.sin(Math.PI*t/.81),y=Math.max(0,b.y-5.63*t*t)
  const c=Math.cos(angle),d=Math.sin(angle)
  const highest=y+1.474*Math.abs(d)+lip*c
  minGap=Math.min(minGap,head-highest)
  for(let j=0;j<24;j++){
   const phi=Math.PI*j/12,xp=x+.0205*Math.cos(phi),zp=z+.0205*Math.sin(phi)
   const localY=(pin-y)*c-xp*d
   if(localY>lip)continue
   const localX=xp*c+(pin-y)*d
   minSeat=Math.min(minSeat,.083-Math.abs(localX-x),.076-Math.abs(zp-z),localY-floor)
   overlaps++
  }
 }
 pins++
}
assert.equal(pins,4)
assert(overlaps>96)
assert(minGap>.009&&minSeat>.001)
assert.equal(quayViews().filter(v=>v.name.startsWith('quay-lift-')).length,19)
console.log({pins,overlaps,minGap,minSeat})
