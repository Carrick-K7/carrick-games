// Compare independent first-person rigs in the game lens. No scene colour,
// camera trajectory or weapon motion is allowed to hide a change in profile.
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from './framebench.cjs'
import {Round} from '../dist/sim.js'
import {dress} from '../dist/collection.js'
import {paint} from '../dist/geo.js'
import {Carriage,viewmodel,poseHands} from '../dist/models.js'
import {customize,fullMask,pickAttachment,variantsFor,sockets} from '../dist/attachments.js'
import {galleryItems,groupIndex} from '../dist/loadout.js'
import {Raster} from '../dist/raster.js'
import * as T from '../dist/vendor/three.core.js'

const width=Number(process.argv[2]||1920),height=Math.round(width*9/16)
assert(Number.isInteger(width)&&width>=640&&width<=3840)
globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art)
const cam=new T.PerspectiveCamera(59,width/height,.015,4)
const r=new Round({format:0,team:0,seed:2017}),carrier=new Carriage()
r.time=10;r.swap=0
const raster=new Raster(createCanvas(1,1),null)
raster.setSize(width,height)
function sample(gun){
 poseHands(gun,r,carrier,cam.aspect)
 raster.buf.fill(0);raster.clearDepth();raster.render(gun,cam)
 return raster.buf.slice()
}
// Bidirectional Chebyshev distance to the other occupied silhouette.
// Values above 32 px go in an overflow bin, never counted as a pass.
function compare(a,b){
 const bins=Array(34).fill(0)
 let overlap=0,union=0,worst=-1,where
 function distance(x,y,q){
  for(let k=1;k<=32;k++){
   const l=x-k,r=x+k,u=y-k,v=y+k
   for(let i=Math.max(0,l);i<=Math.min(width-1,r);i++){
    if(u>=0&&q[u*width+i]||v<height&&q[v*width+i])return k
   }
   for(let i=Math.max(0,u+1);i<=Math.min(height-1,v-1);i++){
    if(l>=0&&q[i*width+l]||r<width&&q[i*width+r])return k
   }
  }
  return 33
 }
 for(let i=0;i<a.length;i++){
  if(!a[i]&&!b[i])continue
  union++
  if(a[i]&&b[i])overlap++
  const x=i%width,y=i/width|0
  if(!x||x===width-1||!y||y===height-1)continue
  for(let layer=0;layer<2;layer++){
   const p=layer?a:b,q=layer?b:a
   if(!p[i]||p[i+1]&&p[i-1]&&p[i+width]&&p[i-width])continue
   const d=q[i]?0:distance(x,y,q)
   bins[d]++
   if(d>worst){worst=d;where=[x,y,layer]}
  }
 }
 const total=bins.reduce((sum,x)=>sum+x,0)
 const pct=rank=>{
  let t=total*rank
  for(let i=0;i<bins.length;i++)if((t-=bins[i])<=0)return i
 }
 assert(total>10)
 return {total,overlap:overlap/union,exact:bins[0]/total,within:(bins[0]+bins[1])/total,median:pct(.5),p95:pct(.95),p99:pct(.99),worst,where}
}

const pairs=[],covered=new Set()
for(const id of galleryItems){
 const cases=[['stock',0,0],['built',fullMask(id),0],['vmx',pickAttachment(id,0,1,'vmx'),1]]
 for(const {bit} of sockets[id])for(const {key} of variantsFor(id,bit)){
  if(!key||['factory','iron'].includes(key)||covered.has(key))continue
  covered.add(key);cases.push([key,pickAttachment(id,0,bit,key),0])
 }
 for(const [label,mask,ads] of cases){
  r.items[r.slot=groupIndex(id)]=id
  r.mods[id]=mask;r.arsenal[id]=customize(id,mask);r.ads=ads
  const [low,high]=[1,2].map(level=>viewmodel(id,m,false,level,mask))
  const a=sample(low),b=sample(high)
  assert(low.matrixWorld.equals(high.matrixWorld),'receiver drift '+id)
  for(const key of ['iron','baseLength','L','cy'])assert.equal(low.userData[key],high.userData[key])
  pairs.push({id,label,...compare(a,b)})
 }
}
assert.equal(covered.size,33)
console.log(JSON.stringify({width,height,pairs}))
