import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {indexData,busTrip,nearRoad,point,distTo} from './dist/sg-net.js'
import {woodLinks,woodBerths} from './dist/sg-wood-data.js'
import {aprons} from './dist/sg-aprons.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {busPose}=await import('./dist/sg-service.js')
const load=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(load),[],load('streets'),load('volumes'))
db.links=load('links')
let peak=0,off=0,count=0,stats=0,out=0,berths=0,sections=0,drift=0
const errors=new Set()
const services=new Set()
for(const line of db.lines){
 const b=busTrip(line)
 for(const stop of b.list){
  if(stop.stand){
   assert(!['46009','46008'].includes(stop.id))
   assert(Math.abs(busPose(b,stop.d).elev-.072)<.15)
   continue
  }
  if(distTo(stop,stop.bay)>42){
   stats++
   if(stop.berth&&stop.id!=='22009')out++
  }
  if(!stop.berth||stop.id==='22009')continue
  assert(['46009','46008'].includes(stop.id))
  const [[x,z],which]=woodBerths[stop.berth.slice(1)]
  assert(which.split(' ').includes(b.no))
  if(b.no==='169A')assert.equal(stop.berth,'B2')
  if(b.no==='960e')assert.equal(stop.berth,'B14')
  const p=busPose(b,stop.d)
  assert(p.elev<-7,b.no+' '+p.elev)
  drift=Math.max(drift,Math.hypot(p.x-x/10,p.z-z/10))
  berths++;services.add(b.no)
 }
 for(const [from,to] of b.wood){
  sections++
  let prev=null
  for(let k=Math.max(0,from-6);k<=Math.min(to+6,b.total);k+=.5){
   const p=busPose(b,k)
   const r=nearRoad(p.x,p.z,1,false,p.elev-.072,true)
   const jump=prev?Math.abs(prev.elev-p.elev):0
   if(jump>.1&&errors.size<9)errors.add([b.no,b.dir,Math.round(k),Math.round(p.x),Math.round(p.z),r?.s[0],jump.toFixed(3)].join('/'))
   if(k>=from&&k<=to&&r?.d>2.7)off++
   prev=p;peak=Math.max(peak,jump);count++
  }
 }
}
console.log({aprons:aprons.length,sections,services:services.size,berths,stats,out,count,peak,off,drift,errors})
assert.equal(aprons.length,24)
assert.equal(sections,Object.keys(woodLinks).length)
assert.equal(berths,42)
assert(peak<.1&&off===0&&drift<1.1)

// Sample the level section where glass screens, columns and signs meet the lanes.
const {setCollector}=await import('./dist/render.js'),{prepareWoodlands}=await import('./dist/sg-woodlands.js')
const scene=[]
setCollector(b=>scene.push(b));prepareWoodlands()
const [interior]=scene
const obstacles=[]
const plan=(x,z)=>[.936*(x+3777.8)-.352*(z+9579.5),.352*(x+3777.8)+.936*(z+9579.5)].map(q=>+q.toFixed(1))
for(const [tex,data]of interior){
 for(let i=0;i<data.length;i+=24){
  const tri=[0,8,16].map(k=>data.slice(i+k,i+k+3))
  const ys=tri.map(p=>p[1])
  if(Math.min(...ys)>-2.76||Math.max(...ys)<-7)continue
  for(let j=0;j<3;j++){
   const [x,y,z]=tri[j],[u,h,v]=tri[(j+1)%3]
   if(Math.hypot(u-x,v-z)<.05||Math.min(h,y)>-2.76||Math.max(h,y)<-7)continue
   obstacles.push([x,z,u-x,v-z])
  }
 }
}
const bad=new Set()
for(const no of ['169A','960e','161']){
 const b=busTrip(db.lines.find(l=>l[0]===no&&l[3][0]==='46009'))
 for(let at=0;at<b.wood[0][1];at+=1){
  const p=busPose(b,at)
  if(p.elev>-7.09)continue
  for(let [x,z,u,v]of obstacles){
   if((x-p.x>1.45&&x+u-p.x>1.45)||(x-p.x< -1.45&&x+u-p.x< -1.45))continue
   let t=Math.min(1,Math.max(0,((p.x-x)*u+(p.z-z)*v)/(u*u+v*v)))
   if(Math.hypot(p.x-x-t*u,p.z-z-t*v)<1.43)bad.add([plan(x,z),plan(x+u,z+v)].join(' / '))
  }
 }
}
console.log('wall conflicts',bad.size,[...bad].slice(0,45))
assert.equal(bad.size,0)
