import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import {indexData,marks,distTo,parking,busTrip,tiles,inBlock,inside,nearRoad} from './dist/sg-net.js'
import {prepareFlow,stepTraffic} from './dist/sg-flow.js'
import {personalCars,parkingSize} from './dist/sg-cars.js'
import {bounds,groundFloor,lowerWalls,lowerRoof,trimScenery} from './dist/sg-clearance.js'
import {driveSound} from './dist/sg-sound.js'
import {lots,pose,assess} from './dist/parking.js'

globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const {chase}=await import('./dist/sg-chase.js')
const {drive,busPose}=await import('./dist/sg-service.js')
const {serviceFleet}=await import('./dist/sg-traffic.js')
const {saveSingapore,readSingapore}=await import('./dist/sg-journey.js')
const {prepareSGFleet,sgEye}=await import('./dist/sg-fleet.js')
const {setCollector}=await import('./dist/render.js')
const load=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(load),masks,load('streets'),load('volumes'))
db.links=load('links')

// A crossroads through a low building must leave four solid corners.
const a=[-9,-9,9,-9,9,9,-9,9],b=[0,36,0,a,[],0,0]
b.bounds=bounds(a)
const roads=[[3,60]],r=[[0,-12,0,1,0,24,0,0,0,0,0],[0,0,-12,0,1,24,0,0,0,0,0]]
const cut=groundFloor(b,roads,(_x,_z,fn)=>fn({r}),inside,240)
const safe=(x,z)=>Math.abs(x)>3.67&&Math.abs(z)>3.67
for(const [x,z,u,v]of lowerWalls(a,cut,inside))for(const t of [0,.5,1])assert(safe(x+u*t,z+v*t))
let area=0
for(const poly of lowerRoof(a,[0,1,2,0,2,3],cut)){
 let twice=0,p=poly.at(-1)
 for(const [x,z]of poly){assert(safe(x,z));twice+=x*p[1]-z*p[0];p=[x,z]}
 area+=Math.abs(twice)/2
}
assert(Math.abs(area-4*(9-3.68)**2)<1e-6)
// A custom wall on a slope. Preserve its texture, the lower storey and
// the structure overhead, while opening a hole at the deck elevation.
const v=(x,y)=>[x,y,0,(x+6)/12,y/16,1,.9,.8]
const wall=[...v(-6,0),...v(6,0),...v(6,16),...v(-6,0),...v(6,16),...v(-6,16)]
const batch=new Map([[1,wall]]),s=[0,-6,0,1,0,12,4,6]
trimScenery(batch,roads,{size:16,cells:new Map([[0,[s]],[-1,[s]]])})
const verts=batch.get(1)
assert(verts.length>wall.length)
let below=false,above=false
for(let i=0;i<verts.length;i+=24){
 const dy=[i,i+8,i+16].map(j=>{
  assert(Math.abs(verts[j+3]-(verts[j]+6)/12)<1e-6)
  assert(Math.abs(verts[j+4]-verts[j+1]/16)<1e-6)
  return verts[j+1]-(5+verts[j]/6)
 })
 if(Math.min(...dy)>5.71)above=true
 else if(Math.max(...dy)<-.12)below=true
 else assert.fail('Scenery closes a ramp')
}
assert(below&&above)

// Sample the full rendered road network, including service roads and both
// kerbs of each paved ribbon. The separately modelled B1 hubs have own tests.
let strips=0,points=0,raised=0
for(const tile of tiles.values())for(const [id,x,z,u,v,len,lo,hi]of tile.r){
 const w=db.roads[id]
 if(w[0]>6||Math.min(lo,hi)<0&&!w.tunnel)continue
 strips++
 if(hi>0||lo>0)raised++
 const n=Math.ceil(len/3)
 for(let j=0;j<=n;j++){
  const d=len*j/n,y=lo+(hi-lo)*j/n
  for(const k of [-1,0,1]){
   const off=k*(w[1]*.05-.1),X=x+d*u+v*off,Z=z+d*v-u*off
   if(inBlock(X,Z,y))assert.fail('Blocked way '+id+' at '+[X,y,Z])
   points++
  }
 }
}
assert(strips>400000&&raised>10000)
console.log('Singapore pavement clearance',{strips,points,raised})

const expected=[[4949,1880,1468,2961],[4542,1852,1302,2450],[4095,1725,1567,2531]]
assert.deepEqual(personalCars.map(c=>c.dim),expected)
const shells=[]
setCollector(batch=>{
 let lo=Infinity,hi=-Infinity,top=0
 for(const a of batch.values())for(let j=0;j<a.length;j+=8){
  lo=Math.min(lo,a[j+2]);hi=Math.max(hi,a[j+2]);top=Math.max(top,a[j+1])
 }
 shells.push([Math.round((hi-lo)*1000),Math.round(top*1000)])
 batch.clear()
})
prepareSGFleet()
const mark=marks.find(m=>m.slug==='bay')
const velocities=[]
for(const p of personalCars){
 const c={...parking(mark.x,mark.z),spec:p.id,v:0,steer:0,travel:0,door:0}
 c.elev+=.073
 assert(shells.some(([length,height])=>length===p.dim[0]&&height===p.dim[2]),p.name)
 assert.equal(Math.round((p.axles[1].z-p.axles[0].z)*1000),p.dim[3])
 assert(sgEye({...c,x:0,z:0,h:0})[0]>0)
 for(const lot of lots.sg)for(const front of [true,false]){
  const parked={...c,...pose(lot,2,false,front)}
  assert(assess('sg',parked,parkingSize(parked)).fits,p.name)
 }
 for(let i=0;i<60;i++)drive(c,1/60,1,0,false)
 velocities.push(c.v)
 const state={car:c,level:43,mouse:true,sensitivity:125,sound:false}
 let text
 const slot={write:s=>{text=s;return true},read:()=>text}
 assert(saveSingapore(slot,state))
 const saved=readSingapore(slot)
 assert.equal(saved.car.spec,p.id);assert.equal(saved.car.v,0)
 for(const key of ['level','mouse','sensitivity','sound'])assert.equal(saved[key],state[key])
 text=JSON.stringify({car:c,mouse:false})
 const old=readSingapore(slot)
 assert.equal(old.level,78);assert.equal(old.sensitivity,100);assert.equal(old.mouse,false)
}
assert(velocities[1]>velocities[0]&&velocities[0]>velocities[2]&&velocities[2]>0)
const diesel={spec:'bus',model:'A95',v:0}
assert(driveSound(diesel).combustion>0)
assert(driveSound({...diesel,v:6,throttle:1}).rpm>driveSound(diesel).rpm)
for(const model of ['BC12A04','LCK6126EVG']){
 const voice=driveSound({...diesel,model})
 assert(voice.motor>0&&!voice.combustion)
}

// A smooth height profile alone would also pass a bus that stayed below
// every flyover. Check real lane positions and both levels in Braddell.
const route=(no,dir)=>db.lines.find(l=>l[0]===no&&l[1]===dir)
for(const [no,dir,at,way,deck]of [
 ['7',1,1456,15866,4.39], // Outer lane, Clementi Road
 ['193',0,14600,14235,0], // Tuas Crescent
 ['67',0,4990,5686,0], // Hillview
 // The new Kent Ridge exit shortens the first leg by 8.665 m.
 // Keep the original Keppel Road probe at x=1436.11, z=8550.79.
 ['10',1,8771.335,2809,0],
 ['30',1,22700,14393,5.5], // MCE ramp
 ['13',0,6110,54589,0],['28',1,2840,36717,5.5]
]){
 const c=busPose(busTrip(route(no,dir)),at)
 if(no==='10')assert(Math.hypot(c.x-1436.11,c.z-8550.79)<.05)
 const s=nearRoad(c.x,c.z,1,false,deck)
 assert.equal(s.w[8],way,no)
 assert(s.d<s.w[1]*.05&&Math.abs(c.elev-.072-deck)<.13,no)
 assert(!inBlock(c.x,c.z,deck))
}
// A coarse service shape ran down the gap between Punggol Way's two
// decks. Check the direction-specific lanes as well as their elevation.
for(const [no,dir]of [['104',0],['104',1],['381',0],['381',1]]){
 const b=busTrip(route(no,dir)),out=b.list[0].id==='69009'
 const start=out?0:b.list.at(-2).d
 // The Heritage Trail under the westbound deck is closer in plan view.
 const c=busPose(b,start+(out?440:344)),s=nearRoad(c.x,c.z,1,false,c.elev-.072)
 assert.equal(s.w[8],out?135115:135116)
 assert(s.d<2&&Math.abs(c.elev-5.572)<.02)
 if(out){
  const old=busTrip(route(no,dir),{...db.links})
  const car={...busPose(old,0),spec:'bus'}
  const initial={no,dir,index:0,auto:true,at:0,wait:2,rev:26,stopId:'69009'}
  const restored=readSingapore({read:()=>JSON.stringify({car,b:initial})})
  assert.equal(restored.bus.at,0)
  assert(distTo(restored.car,busPose(b,0))<.01)
 }
}
// The old 193 took a long detour. Restore the call at MSD without
// consuming the following stops, including saves already at the bay.
const old193=busTrip(route('193',0),{...db.links})
const index=old193.list.findIndex(o=>o.id==='26209')
for(const wait of [0,3]){
 const at=old193.list[index].d-(wait?0:42)
 const car={...busPose(old193,at),spec:'bus'}
 const b={no:'193',dir:0,auto:true,wait,at,index,rev:26,stopId:'26209'}
 const restored=readSingapore({read:()=>JSON.stringify({car,b})})
 const next=restored.bus.list[index]
 assert.equal(restored.bus.index,index)
 assert(next.d<at-1000)
 assert(Math.abs(next.d-restored.bus.at-(wait?0:42))<.2)
 assert(distTo(restored.car,car)<.2)
}

// A basement departure must travel on T1 Basement Drive and follow its
// exit before approaching T2. Never cut across the building to departures.
let changi=0
for(const l of db.lines){
 const i=l[3].indexOf('95029')
 if(i<0)continue
 const t=busTrip(l),start=t.list[i].d
 assert.equal(t.list[i+1].id,'95129')
 for(let d=100;d<220;d+=2){
  const p=busPose(t,start+d),q=nearRoad(p.x,p.z)
  assert.equal(q.w[8],11386,l[0]+' T1 driveway')
  assert(Math.abs(p.elev-q.elev-.072)<.12&&q.d<1.96)
 }
 const old=busTrip(l,{...db.links}),at=old.list[i+1].d
 const car={...busPose(old,at),spec:'bus'}
 const b={no:l[0],dir:l[1],auto:true,wait:4,at,index:i+1,rev:27,stopId:'95129'}
 const migrated=readSingapore({read:()=>JSON.stringify({car,b})})
 assert.equal(migrated.bus.at,t.list[i+1].d)
 assert.equal(migrated.bus.index,i+1)
 assert(distTo(migrated.car,car)<.05)
 changi++
}
assert.equal(changi,12)
const cte=busPose(busTrip(route('650',0)),19204)
assert(Math.abs(cte.elev-.072-6.12)<.04)
const trip=busTrip(route('179',0))
const bus={...busPose(trip,0),spec:'bus'}
for(let i=0;i<120;i++){
 const fleet=serviceFleet(bus,i/5,trip,Date.UTC(2026,11,19,12)+200*i)
 const camera=chase(bus,0,0,1,0,false,fleet)
 if(!i)assert(fleet.some(c=>c.route==='199'))
 for(const c of fleet){
  assert(distTo(bus,c)>15.4,'Coach ran through the waiting 179')
  assert(Math.hypot(camera[0]-c.x,camera[2]-c.z)>6.25,'Camera inside following coach')
 }
}
// Exercise the same population at the portal, a branch inside the KPE,
// in the full-depth bore and at the return to the surface.
const positions=marks.filter(p=>!p.slug?.startsWith('bl')).map(({x,z})=>parking(x,z)).filter(Boolean)
for(const [id,at] of [[58508,128],[93122,100],[2409,12],[8351,55]]){
 const w=db.roads[id]
 const s=w.deck.find(s=>s[8]+s[5]>=at)
 const [,x,z,u,v,len,lo,hi,start]=s
 positions.push({x:x+u*(at-start),z:z+v*(at-start),h:Math.atan2(u,-v),
  elev:lo+(hi-lo)*(at-start)/len+.073,spec:'e200',v:0})
}
let steps=0,flyovers=0,underground=0
for(const p of positions){
 prepareFlow()
 let previous=new Map()
 for(let i=0;i<600;i++){
  const current=new Map()
  for(const c of stepTraffic(p,i/5)){
   const prev=previous.get(c.id)
   if(prev){
    steps++
    assert(distTo(c,prev)<6,'Traffic position jump')
    assert(Math.abs(c.elev-prev.elev)<.6,'Traffic elevation jump on '+c.w[8])
    if(c.elev>.13)flyovers++
    if(c.elev< -2)underground++
   }
   previous.delete(c.id)
   current.set(c.id,{x:c.x,z:c.z,elev:c.elev})
  }
  for(const c of previous.values())assert(distTo(p,c)>=380,'Nearby car disappeared')
  previous=current
 }
}
console.log('Singapore vehicle continuity',{steps,flyovers,underground,velocities})
assert(steps>500000&&flyovers>20000&&underground>1000)
