import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {indexData,marks,busTrip,parking,point,distTo} from './dist/sg-net.js'
import {createCanvas} from '@napi-rs/canvas'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {busPose,busTick,drive,serviceRoad}=await import('./dist/sg-service.js')
import assert from 'node:assert/strict'
const load=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(load),[],load('streets'))
db.links=load('links')
let served=0,domestic=new Set(),pairs=new Set(),n=0,errors=[],outliers=[],berthFar=0,fallback=0,limit=0,max=0
for(let l of db.lines){
 const b=busTrip(l)
 if(!b){errors.push(l.slice(0,3));continue}
 n++
 for(let i=0;i<b.list.length;i++){
  const o=b.list[i],p=point(b.seg,o.d)
  const r=distTo(p,o)
  if(i){
   const id=b.list[i-1].id+'-'+o.id
   pairs.add(id)
   if(db.links[id])domestic.add(id)
  }
  const stopState={...b,index:i,at:o.d,auto:false}
  const parked={...busPose(b,o.d),v:0,door:1}
  busTick(parked,stopState,.03,()=>{})
  assert.equal(stopState.served,i,b.no+' '+i)
  parked.door=0;busTick(parked,stopState,.03,()=>{})
  assert(stopState.index===i+1||stopState.finished)
  served++
  assert(Number.isFinite(o.d+p.x+p.z))
  if(i>0)assert(o.d>=b.list[i-1].d)
  if(r>42&&o.berth)berthFar++
  if(r>42)outliers.push([b.no,i,o.name,o.id,Math.round(r)])
  max=Math.max(max,r)
 }
 fallback+=b.unmatched
 if(!['95','179','123','199','36'].includes(b.no))continue
 const c={...busPose(b,0),v:0,travel:0,door:1,open:true,steer:0,spec:'bus'}
 Object.assign(b,{auto:true,index:0,wait:4.6,at:0})
 let at=0,visits=1
 const dt=.1
 while(!b.finished&&at<14000){
  c.door+=Math.min(dt*1.6,Math.max(-dt*1.6,(c.open?1:0)-c.door))
  busTick(c,b,dt,s=>{if(s!=='已到终点站')visits++})
  at+=dt;assert(Number.isFinite(c.x+c.z+c.v+c.steer+c.elev))
 }
 assert(b.finished);assert.equal(visits,b.list.length)
 assert(Math.abs(c.travel-b.total)<b.list.length*.2)
 console.log('arrival',b.no,b.dir,visits,Math.round(b.total),Math.round(at),'seconds','fallback',b.unmatched)
}
let taxi=0
for(let t of marks){
 const p=parking(t.x,t.z);assert(p)
 const c={x:p.x,z:p.z,h:p.h,v:0,elev:p.elev+.073,spec:'taxi',steer:0,door:0,travel:0}
 const j=serviceRoad(c,()=>.21);if(j){taxi++;assert(j.seg.total>150)}
 for(let k=0;k<100;k++)drive(c,.01,1,0,false)
 assert(c.v>0&&c.v<4&&c.travel>0,t.slug)
}
console.log({n,stops:Object.keys(db.stops).length,served,taxi,errors,fallback,max,outliers:outliers.length,berthFar,review:outliers.length-berthFar,matched:domestic.size,pairs:pairs.size})
assert.equal(new Set(db.lines.map(l=>l.slice(0,2).join('-'))).size,n)
assert.equal(new Set(db.lines.map(l=>l[0])).size,605)
assert.equal(n,db.lines.length)

