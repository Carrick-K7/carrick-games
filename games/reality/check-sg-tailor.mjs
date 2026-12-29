// Inspect the actual trimmed arcade, not a standalone render of the shop.
import assert from 'node:assert/strict'
import {db} from './qa/service-check.mjs'
import {floorOf,inBlock,inside} from './dist/sg-net.js'
import {onWall} from './dist/sg-frontage.js'
import {lowerWalls,openFloor} from './dist/sg-clearance.js'
import {windowAt,approachWindow} from './dist/sg-tailor.js'
import {jacket,vertexCount} from './dist/sg-jacket.js'
import {room,stock,jackets} from './dist/sg-tailor-art.js'
import {materials,LIT} from './dist/render.js'
import {section,streetMesh,probe} from './qa/visual/rays.mjs'
import {cameras} from './qa/visual/cameras.mjs'

const close=(a,b,eps=.001)=>assert(Math.abs(a-b)<eps,a+' vs '+b)
const b=db.blocks[18083],outline=b[3].slice(),cut=floorOf(b)
assert.equal(b.sg.number,'78')
assert.equal(b.sg.street,'Tanjong Pagar Road')
assert.equal(cut.ceiling,6.48)
const planes=structuredClone(lowerWalls(outline,cut,inside))
const slots=planes.filter(([x,z,u,v,recess,row])=>recess&&windowAt(b,row,Math.hypot(u,v)))
assert.equal(slots.length,1)
const [x,z,u,v]=slots[0],w=Math.hypot(u,v)
const edge={x:x+u/2,z:z+v/2,w,u:u/w,v:v/w}
close(edge.x,2648.80515)
close(edge.z,7901.15801)
close(w,3.3531)
close(edge.u,.30404)
close(edge.v,-.95266)
assert.deepEqual(db.blocks.flatMap((f,i)=>windowAt(f,31522,w)?[i]:[]),[18083])
assert(!windowAt(b,31522,.881))
assert(!windowAt(b,undefined,w))
for(const s of [-1.25,0,1.25])for(const d of [1,.14,-.06,-1.4,-2.46]){
 const p=onWall(edge,s,d)
 assert(inside(outline,p.x,p.z))
 assert.equal(inBlock(p.x,p.z,1),d<0)
 assert.equal(openFloor(cut,p.x,p.z),d>0)
}
const initial=materials.length
for(let i=0;i<300;i++)approachWindow(-13100,910)
// A long visit to the Bay must leave this distant shop cold. Test all
// four corners of the old square too, independent of the route taken.
for(let i=0;i<500;i++){
 approachWindow(3771.616,7059.757)
 for(const dx of [-990,990])for(const dz of [-990,990])approachWindow(b[5]+dx,b[6]+dz)
}
assert.equal(materials.length,initial)
assert.deepEqual(stock,{})
// Distant traffic should not pay for the wardrobe while parked in
// the outer ring or moving away from it. Check four directions as well
// as the measured bus corridor on service 97.
for(let i=0;i<500;i++)approachWindow(3890,7703)
for(let i=0;i<=500;i++)approachWindow(3890+i*.404,7703+i*.258)
for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
 for(let i=0;i<=600;i++)approachWindow(b[5]+dx*(1020+i*.5),b[6]+dz*(1020+i*.5))
}
assert.equal(materials.length,initial)
assert.deepEqual(stock,{})
for(let i=0;i<72;i++)approachWindow(b[5]+1320-i,b[6])
assert(stock.panels&&!stock.glass)
const mesh=streetMesh(b),t=section(mesh,edge,0,[-1.32,0,-2.67],[1.32,2.47,.32])
const complete=materials.length
for(let i=0;i<220;i++)approachWindow(b[5],b[6])
assert.equal(materials.length,complete)
assert.deepEqual(outline,b[3])
assert.deepEqual(lowerWalls(b[3],floorOf(b),inside),planes)
assert.equal(Object.keys(stock).length,10)
for(const id of Object.values(stock)){
 const day=materials[id],night=materials[day.night]
 assert(day.c&&night.c&&day!==night)
 assert.equal(day.flags,id===stock.glass?12:id===stock.mat?0:2)
 assert.equal(day.flags,night.flags)
 for(const m of [day,night]){
  const {width:w,height:h}=m.c
  assert((w&(w-1))===0&&(h&(h-1))===0)
  const pixels=m.c.data()
  for(let k=3;k<pixels.length;k+=4){
   const alpha=pixels[k]
   assert(id===stock.glass?alpha>3&&alpha<128:alpha===255)
  }
 }
}
const solid=t.filter(q=>!(materials[q.tex].flags&4))
const front=(a,y,triangles=solid)=>probe(triangles,[a,y,.39],[0,0,-1])
for(const s of [-1,1]){
 const at=front(s*.1,1.12,t)
 assert.equal(at.tex,stock.metal)
 close(at.p[2],.188)
 close(front(s*.877,1).p[2],.191)
 for(let j=0;j<20;j++)for(let k=0;k<16;k++){
  const x=s*(.143+.043*k),y=.335+.1*j
  const glass=front(x,y,t),inside=front(x,y)
  assert.equal(glass.tex,stock.glass)
  close(glass.p[2],.108)
  assert(inside&&inside.p[2]<-.08&&inside.p[2]>=-2.47,'Open room or wall in window '+[x,y])
 }
}
for(const [a,y,d]of jackets){
 for(const side of [-1,1]){
  const garment=front(a+side*.124,y+.369)
  assert.equal(garment.tex,stock.twill)
  close(garment.p[2],d+.09,.058)
 }
}
for(const d of [-.068,-.31,-.90]){
 const surface=probe(solid,[.381,.387,d],[0,-1,0])
 assert.equal(surface.tex,stock.floor)
 close(surface.p[1],.164)
}
close(probe(solid,[.381,.39,.296],[0,-1,0]).p[1],.145)
close(probe(solid,[.381,.39,.245],[0,-1,0]).p[1],.138)
close(front(0,1).p[2],.1545)
close(front(.28,.197).p[2],.186)
assert.equal(front(.119,2.296).tex,stock.panels)
assert.equal(probe(t,[0,1.013,-.762],[1,0,0]).tex,stock.bolt)
assert.equal(probe(t,[0,1.013,-.762],[-1,0,0]).tex,stock.bolt)
assert.equal(Object.keys(cameras('tailor')).length,17)
assert.equal(Object.keys(cameras('arcade')).length,50)

const bytes=Buffer.from(jacket,'base64')
assert.equal((bytes.length-vertexCount*6)%10,0)
const points=Array.from({length:vertexCount},(_,i)=>[0,2,4].map(j=>bytes.readInt16LE(i*6+j)*.0005))
const roles=Array(7).fill(0)
for(let k=vertexCount*6;k<bytes.length;k+=10){
 const [a,b,c]=[0,2,4].map(i=>points[bytes.readUInt16LE(k+i)])
 assert(a&&b&&c&&bytes[k+6]<7)
 const p=b.map((x,i)=>x-a[i]),q=c.map((x,i)=>x-a[i])
 assert(Math.hypot(...p.map((x,i)=>x*q[(i+1)%3]-q[i]*p[(i+1)%3]))>1e-10,'Collapsed jacket face '+k)
 roles[bytes[k+6]]++
}
assert(roles.every(n=>n>0))
close(Math.max(...points.map(p=>p[1])),.762)
assert(points.every(([x,y,z])=>Math.abs(x)<.33&&Math.abs(z)<.15&&y>=0))
console.log('78 Tanjong Pagar Road, footprint, 640 glass rays, sill, twill, brass and folds',vertexCount,roles)
