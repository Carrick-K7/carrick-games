// The right side of the 179-s13 recording is the medical school. Keep
// the original footprint, collision and boarding corridor on Nanyang Dr.
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {campusDay} from './qa/campus-day.mjs'
import {biologyDay} from './dist/sg-biology.js'
import {busTrip,distTo,drivingDeck,inBlock,inside} from './dist/sg-net.js'
import {atKerb,kerb} from './dist/sg-kerbs.js'

globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const {aligned,busPose}=await import('./dist/sg-service.js')
const {streetDetails}=await import('./dist/sg-streets.js')
const {walkStep}=await import('./dist/sg-walk.js')
const db=campusDay(masks,biologyDay)
const b=db.blocks[40429],a=b[3],roof=b[4]
assert.equal(b.sg.name,'Lee Kong Chian School of Medicine (Yunan Campus)')
assert.deepEqual([b[0],b[1],b[2],b.sg.levels,b[7]],[4,259,0,7,false])
// Source coordinates in decimetres, in the order used by building().
assert.deepEqual(a.map(x=>Math.round(x*10)),[
 -157784,5708,-157733,5842,-157751,5849,-157696,5992,-157641,5972,-157614,6042,
 -157670,6054,-157560,6354,-157502,6330,-157490,6358,-157574,6388,-157467,6678,
 -157389,6645,-157353,6753,-157128,6665,-157251,6362,-157431,5857,-157530,5612
])
assert.equal(roof.length,16*3)
let area=0
for(let k=0;k<roof.length;k+=3){
 const [i,j,l]=roof.slice(k,k+3).map(t=>t*2)
 const cross=(a[j]-a[i])*(a[l+1]-a[i+1])-(a[l]-a[i])*(a[j+1]-a[i+1])
 assert(cross>0)
 area+=cross/2
}
assert(Math.abs(area-3216.075)<.001)
const edges=[[28,30,11,32.701376],[30,32,18,53.612032]]
for(const [j,i,,length] of edges){
 const dx=a[i]-a[j],dz=a[i+1]-a[j+1],w=Math.hypot(dx,dz)
 assert(Math.abs(w-length)<.000001)
 for(const u of [.1,.5,.9]){
  const x=a[j]+dx*u,z=a[j+1]+dz*u
  const front=[x-dz*.65/w,z+dx*.65/w],back=[x+dz*.35/w,z-dx*.35/w]
  assert(!inside(a,...front)&&!inBlock(...front))
  assert(inside(a,...back)&&inBlock(...back)&&inBlock(...back,25.5)&&!inBlock(...back,26))
 }
}
const lobby=streetDetails(b)
assert.equal(lobby.title,b.sg.name)
assert(Math.abs(lobby.edges[0].w-edges[1][3])<.000001)

const trip=busTrip(db.lines.find(l=>l[0]==='179'&&l[1]===0))
const stop=trip.list[13],k=kerb('27111'),p=busPose(trip,stop.d)
assert.equal(stop.id,'27111')
assert(aligned(p,stop)&&distTo(p,{x:-15724.9,z:601.2})<.08)
assert.equal(drivingDeck(p.x,p.z,p.elev-.072,p.h).s[0],142874)
assert.equal(stop.platform,k.wait)
for(const q of [k.wait,k.front,k.exit]){
 assert.equal(atKerb(q),k)
 assert(!inBlock(q.x,q.z,q.y-1.67)&&walkStep({...q},q.x,q.z))
}
for(let m=-12;m<=24;m+=.5){
 const q=busPose(trip,stop.d+m)
 for(const d of [-1.6,0,1.6])assert(!inBlock(q.x+d*Math.cos(q.h),q.z+d*Math.sin(q.h),q.elev))
}

const {facadeColumns,prepareFacade}=await import('./dist/sg-ntu-facade.js')
const {materials}=await import('./dist/render.js')
const textures=prepareFacade(),selected=[]
for(const [id,block] of db.blocks.entries()){
 for(let i=0,j=block[3].length-2;i<block[3].length;j=i,i+=2){
  const n=facadeColumns(block,j,i)
  if(n!==0)selected.push([id,j,i,n])
 }
}
assert.deepEqual(selected,edges.map(([j,i,n])=>[40429,j,i,n]))
const ids=new Set()
for(const [n,w] of [[11,256],[18,512]]){
 const id=textures[n],day=materials[id],night=materials[day.night]
 ids.add(id);ids.add(day.night)
 assert.equal(night.flags,2)
 for(const m of [day,night])assert.deepEqual([m.c.width,m.c.height],[w,256])
 const pixels=m=>m.c.getContext('2d').getImageData(0,0,w,256).data
 assert(!Buffer.from(pixels(day)).equals(Buffer.from(pixels(night))))
}
assert.equal(ids.size,4)
console.log('NTU 40429',selected,'seven storeys, 3216.075 m² roof, day/night materials, 27111 platform and lane')
