import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {indexData,marks,busTrip,parking,point,distTo,nearby,nearRoad,lowRoof} from './dist/sg-net.js'
import {createCanvas} from '@napi-rs/canvas'
import {depot} from './dist/sg-depots.js'
import {departureState} from './dist/sg-dispatch.js'
import {groundAt} from './dist/sg-relief.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {busPose,busTick,drive,serviceRoad}=await import('./dist/sg-service.js')
import assert from 'node:assert/strict'
const load=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(load),[],load('streets'),load('volumes'))
db.links=load('links')
let emptyStarts=0,emptyReturns=0,served=0,domestic=new Set(),pairs=new Set(),n=0,errors=[],outliers=[],berthFar=0,fallback=0,limit=0,max=0
// Check the rendered road strips independently of the service's fitted
// profile. At stacked crossings any surface at the right level is valid.
function matchesDeck(q){
 let found=false
 nearby(q.x,q.z,t=>{
  if(found)return
  for(const [id,x,z,u,v,len,lo,hi]of t.r){
   const w=db.roads[id]
   if(w[0]>6)continue
   const d=(q.x-x)*u+(q.z-z)*v
   if(d< -1||d>len+1)continue
   const k=Math.min(len,Math.max(0,d))
   if((q.x-x-u*k)**2+(q.z-z-v*k)**2>(w[1]*.05+1.2)**2)continue
   if(Math.abs(q.elev-.072-lo-(hi-lo)*k/len)<.55){found=true;break}
  }
 })
 return found
}
let samples=0,high=0,peak=0,crossings=0,woodlandsTurns=0
for(let l of db.lines){
 const b=busTrip(l)
 if(!b){errors.push(l.slice(0,3));continue}
 n++
 // The 4 m sweep can step over the short bend above the Woodlands hub.
 if(l[3][0]==='47009'){
  let samples=0
  for(let d=0;d<b.list[1].d;d+=.1){
   const q=busPose(b,d)
   if(Math.hypot(q.x+3886.7,q.z+9497.5)>24)continue
   assert(Math.abs(q.elev-.072)<.1&&matchesDeck(q),b.no+' Woodlands Square at '+d)
   samples++
  }
  assert(samples>400,b.no+' missing Woodlands Square turn')
  woodlandsTurns++
 }
 let height=busPose(b,0).elev
 for(let d=0;d<b.total;d+=4){
  const q=busPose(b,d),delta=Math.abs(q.elev-height)
  if(lowRoof(q.x,q.z,q.elev,1.3))assert.fail('Low clearance on service '+b.no+'/'+b.dir+' at '+d)
  if(!(delta<.85))assert.fail('Discontinuous deck on service '+b.no+'/'+b.dir+' at '+d)
  if(Math.abs(q.elev-.072)>=.1||Math.abs(nearRoad(q.x,q.z)?.elev||0)>=.25){
   if(!matchesDeck(q))assert.fail('No supporting deck on service '+b.no+'/'+b.dir+' at '+d)
   crossings++
  }
  peak=Math.max(peak,delta);height=q.elev;samples++
  if(height>5)high++
 }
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
  const calls=[]
  busTick(parked,stopState,.03,s=>calls.push(s))
  if(depot(o.id)){
   // Depot endpoints are dispatch movements. Opening the passenger
   // doors must never serve them, even at the exact recorded position.
   assert.notEqual(stopState.served,i)
   assert.deepEqual(calls,[])
   assert(!stopState.finished)
   if(i===0){
    const driver=departureState(b,0,false,null)
    assert(driver.at===0&&driver.index===1&&!depot(b.list[1].id))
    emptyStarts++
   }else{
    assert.equal(i,b.list.length-1)
    parked.door=0;busTick(parked,stopState,.03,s=>calls.push(s))
    assert(stopState.finished&&!parked.open)
    assert.deepEqual(calls,['空车回场完成'])
    emptyReturns++
   }
  }else{
   assert.equal(stopState.served,i,b.no+' '+i)
   assert.deepEqual(calls,[o.name])
   parked.door=0;busTick(parked,stopState,.03,()=>{})
   assert(stopState.index===i+1||stopState.finished)
   served++
  }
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
assert.equal(woodlandsTurns,9)
let taxi=0
assert(high>50000)
console.log('Singapore bus elevations',{samples,crossings,high,peak})
for(let t of marks){
 const p=parking(t.x,t.z);assert(p)
 const c={x:p.x,z:p.z,h:p.h,v:0,elev:p.elev+.073,spec:'taxi',steer:0,door:0,travel:0}
 const j=serviceRoad(c,()=>.21);if(j){taxi++;assert(j.seg.total>150)}
 for(let k=0;k<100;k++)drive(c,.01,1,0,false)
 assert(c.v>0&&c.travel>0,t.slug)
 // Estimate the gravitational component independently from the observed
 // change in absolute elevation (including the Esplanade Drive bridge).
 const rise=groundAt(c.x,c.z)-groundAt(p.x,p.z)+c.elev-.073-p.elev
 const grade=Math.atan2(rise,c.travel)
 const flatSpeed=c.v+9.81*Math.sin(grade)
 if(Math.abs(rise)<.02)assert(c.v<4,t.slug)
 assert(flatSpeed>3.09&&flatSpeed<3.74,t.slug+' level-equivalent speed '+flatSpeed)
 if(t.slug==='merlion'||t.slug==='fullerton')assert(grade<-.07&&c.v>4.1,t.slug)
}
assert.deepEqual([emptyStarts,emptyReturns],[15,11])
assert.equal(served+emptyStarts+emptyReturns,db.lines.reduce((n,l)=>n+l[3].length,0))
console.log({n,emptyStarts,emptyReturns,stops:Object.keys(db.stops).length,served,taxi,errors,fallback,max,outliers:outliers.length,berthFar,review:outliers.length-berthFar,matched:domestic.size,pairs:pairs.size})
assert.equal(new Set(db.lines.map(l=>l.slice(0,2).join('-'))).size,n)
assert.equal(new Set(db.lines.map(l=>l[0])).size,605)
assert.equal(n,db.lines.length)

