// Compare the spatial cache with the game's original ordered nearest-road scan.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {indexData,nearby,nearRoad} from './dist/sg-net.js'
const load=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(load),[],load('streets'),load('volumes'))
function scan(x,z,r=1,drive=false,last=null,hub=false){
 let cost=Infinity,match
 nearby(x,z,o=>{
  for(const s of o.r){
   const [id,a,b,u,v,l,y0,y1]=s,w=db.roads[id]
   if(hub&&!w.b1)continue
   if(drive&&(w[0]>5||w[3]&16||w[3]&4||w[1]<40))continue
   const t=Math.max(0,Math.min(l,(x-a)*u+(z-b)*v))
   const h=y0+(y1-y0)*t/l
   const c=(x-(a+t*u))**2+(z-(b+t*v))**2+(last==null?0:Math.min(12,Math.abs(last-h)*3)**2)
   if(c<cost){match=s;cost=c}
  }
 },r)
 return match
}
let seed=231
const ran=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const points=[]
for(const s of Object.values(db.stops)){
 let [x,z]=s
 points.push([x,z],[x,z,1,true],[x+100*ran()-50,z+120*ran()-60,1,false,4.85],[Math.floor(x/240)*240,Math.floor(z/30)*30,1,false,0])
}
for(let t=0;t<1800;t++)points.push([22+608*ran(),10215+477*ran(),1,false,-7.2,true])
for(let t=0;t<100;t++)points.push([ran()*46000-23000,ran()*18000-9000,4,true])
for(const p of points)assert.equal(nearRoad(...p)?.s,scan(...p),p.join(','))
console.log('road queries agree',points.length)
const queries=[]
for(let i=0;i<600;i++){
 const p=points[i*28]
 for(let j=0;j<40;j++)queries.push([p[0]+j*.21,p[1]-j*.15,1,true,0])
}
let ref,rev
for(const fn of [scan,nearRoad]){
 const start=performance.now()
 let n=0
 for(const p of queries)if(fn(...p))n++
 const ms=performance.now()-start
 console.log(fn.name,n,ms.toFixed(1),'ms')
 if(fn===scan)ref=ms
 else rev=ms
}
console.log('lookup speed-up', (ref/rev).toFixed(1))
