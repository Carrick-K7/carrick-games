import assert from 'node:assert/strict'
import {openingAlloy} from '../dist/collection.js?v=2.22.49'
import {sampleAtlas} from '../tools/alloy-study.mjs'

// Use fresh, stratified locations. Score surface area, so a heavily
// tessellated screw and a long receiver each contribute their fair share.
const studied=new Set()
for(const id of [0,5]){
 const records=await sampleAtlas(id,524288,3)
 const err=[0,0,0,0]
 let area=0,count=0
 for(const {name,area:w,n,mean,ms,fourth} of records){
  studied.add(name)
  const [r,metal]=openingAlloy[name].map(v=>v/1000)
  assert(r>=0&&r<=1&&metal>=0&&metal<=1)
  const wood=name.includes('_Wood_'),dark=name.endsWith('_Dark')||name.endsWith('Gap')
  const polished=name.endsWith('Bright')||name.endsWith('Brass')||name.endsWith('Copper')
  const old=dark?.76:wood?.41:polished?.328:.46
  const slope=x=>fourth-2*x*x*ms[1]+x**4
  const mix=x=>ms[2]-2*x*mean[2]+x*x
  assert(Math.abs(metal-mean[2])<.016)
  assert(Math.abs(r-Math.sqrt(ms[1]))<.012)
  err[0]+=w*slope(old)
  err[1]+=w*slope(r)
  err[2]+=w*mix(!wood&&!dark?.74:.02)
  err[3]+=w*mix(metal)
  count+=n;area+=w
 }
 const [s0,s1,m0,m1]=err.map(v=>Math.sqrt(v/area))
 assert(s1<s0&&m1<m0)
 console.log(id,count,'samples. GGX slope',s0,s1,'metal',m0,m1)
}
assert.equal(studied.size,20)
assert.deepEqual(studied,new Set(Object.keys(openingAlloy)))
