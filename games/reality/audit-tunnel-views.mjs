// Sample the actual chase camera in both directions. In addition to the
// driving plane check against the independently baked portal, liner and
// light positions. Run in Node without a browser or network requests.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import {indexData,tiles,roadPitch} from './dist/sg-net.js'
import {tunnelHeight} from './dist/sg-grades.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {chase}=await import('./dist/sg-chase.js')
const {sgEye}=await import('./dist/sg-fleet.js')
const {intersects}=await import('./qa/coach-clearance.mjs')
const {prepareTunnels,openPortals,tunnelStrip,trimTunnels}=await import('./dist/sg-tunnels.js')
const {edgeIndex}=await import('./dist/sg-road.js')
const {setCollector}=await import('./dist/render.js')
const {model,plane}=await import('./dist/geo.js')
const {masks}=await import('./dist/sg-world.js')
const read=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const db=indexData(...['roads','blocks','land','transit','places'].map(read),masks,read('streets'),read('volumes'))
db.links=read('links')
const {min,max,ceil,floor,atan2}=Math
const grid=new Map(),issues=new Map(),names=new Set()
const cell=x=>floor(x/5),key=(i,j)=>i+j*65536
let ramps=0,deep=0,turns=0,cameras=0,cab=0,triangles=0,probes=0,views=0
function problem(k,v){if(!issues.has(k))issues.set(k,v)}
function add(x,y,z,c,id,pan){
 const k=key(cell(x),cell(z))
 if(!grid.has(k))grid.set(k,[])
 grid.get(k).push({x,y,z,c,id,pan})
}
for(const w of db.roads){
 if(!w.tunnel)continue
 const id=w[8],name=db.names[w[4]]
 const off=w[2]===1?0:(w[1]*.05)*(1-1/w[2])
 for(const s of w.deck){
  const [,x,z,u,v,l,lo,hi]=s
  if(min(lo,hi)>=0)continue
  if(name&&w[0]<6)names.add(name)
  if(max(lo,hi)<=-tunnelHeight(w,s))deep++
  else ramps++
  if(w[3]&8)turns++
  for(const sign of w[3]&1?[1]:[1,-1]){
   const h=atan2(sign*u,-sign*v),pitch=roadPitch(s,h)
   const count=ceil(l/4)
   for(let k=0;k<count;k++){
    const t=(k+.5)/count
    const c={x:x+l*u*t+v*off*sign,z:z+l*v*t-u*off*sign,h,elev:lo+(hi-lo)*t+.073,pitch,spec:'e200'}
    for(const [pan,zoom,high] of [[0,1,false],[.88,1.3,false],[Math.PI,1.48,true]]){
     let eye=chase(c,pan,0,zoom,0,high,[])
     cameras++
     if(eye.cabin){cab++;eye=sgEye(c,0,0,zoom)}
     assert(eye.every(Number.isFinite))
     add(...eye.slice(0,3),c,id,pan)
     views++
    }
   }
  }
 }
}
function inspect(batch,kind){
 const r=.049
 for(const data of batch.values())for(let i=0;i<data.length;i+=24){
  triangles++
  const a=data.slice(i,i+3),b=data.slice(i+8,i+11),d=data.slice(i+16,i+19)
  const x0=min(a[0],b[0],d[0])-r,x1=max(a[0],b[0],d[0])+r
  const y0=min(a[1],b[1],d[1])-r,y1=max(a[1],b[1],d[1])+r
  const z0=min(a[2],b[2],d[2])-r,z1=max(a[2],b[2],d[2])+r
  for(let u=cell(x0);u<=cell(x1);u++)for(let v=cell(z0);v<=cell(z1);v++){
   const list=grid.get(key(u,v))
   if(!list)continue
   for(const p of list){
    const {x,y,z}=p
    if(x<x0||x>x1||z<z0||z>z1||y<y0||y>y1)continue
    probes++
    if(intersects([a,b,d],[x-r,x+r,y-r,y+r,z-r,z+r]))problem(p.id+'/'+kind,{p,a,b,d})
   }
  }
 }
}
setCollector(batch=>batch)
try{
 prepareTunnels(0)
 const terrain=new Set()
 for(const tile of tiles.values()){
  const below=tile.r.filter(s=>db.roads[s[0]].tunnel&&min(s[6],s[7])<0)
  if(!below.length)continue
  const neighbours=edgeIndex(tile)
  for(const s of below){
   const mesh=model(()=>{tunnelStrip(s,true,neighbours);trimTunnels(null,neighbours)})
   inspect(mesh,s[0])
   if(max(s[6],s[7])< -6.1)continue
   for(let i=floor((s[1]-36)/32);i<=floor((s[1]+36)/32);i++)for(let j=floor((s[2]-36)/32);j<=floor((s[2]+36)/32);j++){
    const k=key(i,j)
    if(terrain.has(k))continue
    terrain.add(k)
    const ground=model(()=>{
     for(const y of [-.48,-.047,.022])plane((i+.5)*32,y,(j+.5)*32,32,32,0xffffff)
     openPortals()
    })
    inspect(ground,'ground')
   }
  }
 }
}finally{setCollector(null)}
export const summary={ramps,deep,turns,cameras,cab,views,triangles,probes,names:names.size,failures:issues.size}
console.log(summary)
console.log([...issues.keys()].slice(0,25))
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({summary,issues:Object.fromEntries(issues),roads:[...names].sort()},null,1)+'\n')
if(issues.size)process.exitCode=2
