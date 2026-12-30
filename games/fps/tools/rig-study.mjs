// Compare independent first-person rigs in the game lens. No scene colour,
// camera trajectory or weapon motion is allowed to hide a change in profile.
import {profileError} from './profile-error.mjs'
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
  pairs.push({id,label,...profileError(a,b,width,height)})
 }
}
assert.equal(covered.size,33)
console.log(JSON.stringify({width,height,pairs}))
