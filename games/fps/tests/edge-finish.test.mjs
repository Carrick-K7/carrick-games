import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import {edgeWear,burnished} from '../tools/edge-finish.mjs'
import {viewmodel} from '../dist/models.js?v=2.22.53'
import {paint} from '../dist/geo.js?v=2.22.53'
import {dress} from '../dist/collection.js?v=2.22.53'
import {galleryItems} from '../dist/loadout.js?v=2.22.53'
import {finish} from '../dist/finish.js?v=2.22.53'

const studio={name:'gear13_2',l:2}
const sample=(x,y,b=0,u=0)=>[x,y,0,b,0,Math.sqrt(1-b*b),u,.5,.28,.27,.26]
function strip(size=.001,bend=.8){
 return {m:'blued',j:'body',v:[sample(0,0),sample(size,0,bend),sample(0,size)].flat(),idx:[0,1,2]}
}
const part=strip(),ref=edgeWear(studio,part)
assert(ref[0]>.3&&Math.max(...ref)<.7)
assert.equal(edgeWear({l:1,name:'gear13_1'},part),null)
assert.equal(edgeWear({l:2,name:'addon_vmx_2'},part),null)
assert.equal(edgeWear(studio,{...part,m:'AK_Wood'}),null)
assert.equal(edgeWear(studio,{...part,j:'factoryLens'}),null)
assert(edgeWear(studio,strip(.012)).every(x=>x===0))
assert(edgeWear(studio,strip(.001,-.8)).every(x=>x===0))
assert(edgeWear(studio,strip(.001,0)).every(x=>x===0))
assert(edgeWear(studio,part,[1,1,1,.1,.2,.1],3).every(x=>x===0))
const white=strip()
for(let j=8;j<white.v.length;j+=11)white.v[j]=1
assert(edgeWear(studio,white).every(x=>x===0))
assert(burnished(studio,part))
assert(!burnished(studio,{...part,m:'MN_Steel_Worn'}))
assert(!burnished(studio,{...part,j:'rail'}))

// UV cuts cannot change the curve. Sharing one point with a wide plane
// must also suppress interpolation into the plane on both sides.
part.v.push(...sample(0,0,0,.98),...sample(0,-.001),...sample(-.001,0))
part.idx.push(3,5,4)
const split=edgeWear(studio,part)
assert.equal(split[0],ref[0])
assert.equal(split[3],ref[0])
part.v[4*11+1]=-.012;part.v[5*11]=-.012
const broad=edgeWear(studio,part)
assert(broad[0]===0&&broad[3]===0&&broad[1]>0)

globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art)
finish(m)
let affected=0,studios=0
for(const id of galleryItems)for(const level of [1,2]){
 const model=viewmodel(id,m,false,level)
 let count=0
 model.traverse(o=>{
  const channel=o.geometry?.attributes.wear
  if(!channel)return
  assert.equal(level,2)
  assert(channel.normalized&&channel.itemSize===1&&channel.array instanceof Uint8Array)
  assert.equal(channel.count,o.geometry.attributes.position.count)
  const mat=o.material
  assert(!mat.userData.atlas&&mat.userData.phase,id+'/'+o.parent.name)
  assert.deepEqual(mat.defaultAttributeValues.wear,[0])
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <roughnessmap_fragment>'}
  mat.onBeforeCompile(shader)
  assert(shader.vertexShader.includes('attribute float wear;'))
  assert(shader.fragmentShader.includes('vFinishBand.w'))
  let n=0
  for(const b of channel.array){assert.equal(b%17,0);if(b)n++}
  assert(n>0)
  count+=n
 })
 if(level===2&&![0,5].includes(id)){
  assert(count>0,id)
  studios++
 }else assert.equal(count,0)
 affected+=count
}
console.log(studios,'studio finishes with',affected,'polished vertices. Authored UVs and field channels preserved.')
