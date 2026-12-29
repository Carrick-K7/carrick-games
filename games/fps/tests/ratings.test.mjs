import assert from 'node:assert/strict'
import {galleryItems,kits} from '../dist/world.js?v=2.22.29'
import {aimRate,customize,pickAttachment,sockets,variantsFor} from '../dist/attachments.js?v=2.22.29'
import {loadPlan} from '../dist/handling.js?v=2.22.29'
import {ratingNames,weaponRatings} from '../dist/ratings.js?v=2.22.29'

assert.deepEqual(ratingNames,['单发威力','射速','弹量','后坐控制','换弹速度','开镜速度','放大能力'])
const m4=galleryItems.find(id=>kits[id].name==='M4A1')
assert.deepEqual(weaponRatings(m4,customize(m4)),[43,72,50,54,61,50,50])
assert.deepEqual(weaponRatings(m4,customize(m4,86719)),[43,72,50,60,79,83,50])
assert.deepEqual(weaponRatings(m4,customize(m4,86655)),[43,72,50,60,79,43,71])

// A single pass gathers every distinct value and score for each stat.
const factory=ratingNames.map(()=>[]),scores=ratingNames.map(()=>new Map())
let count=0
for(const id of galleryItems){
 let masks=[0]
 for(const {bit} of sockets[id]){
  const parts=variantsFor(id,bit).map(({key})=>pickAttachment(id,0,bit,key))
  if(bit!==1)parts.unshift(0) // Sight choices already include factory sights.
  masks=masks.flatMap(mask=>parts.map(part=>mask|part))
 }
 for(const mask of masks){
  const g=customize(id,mask),ratings=weaponRatings(id,g)
  const values=[g.damage,1/g.interval,g.mag,1/g.kick,1/loadPlan(id,g).span,aimRate(g),g.scope?g.zoom:1]
  values.forEach((value,i)=>{
   if(!mask)factory[i].push(value)
   const column=scores[i]
   if(column.has(value))assert.equal(ratings[i],column.get(value))
   else column.set(value,ratings[i])
  })
  count++
 }
}
assert.equal(count,48312)
for(const [i,name] of ratingNames.entries()){
 assert.equal(factory[i].length,17)
 const mid=factory[i].sort((a,b)=>a-b)[8]
 const samples=[...scores[i]].sort(([a],[b])=>a-b)
 const best=samples.at(-1)[0]
 assert.equal(scores[i].get(mid),50,name)
 assert.equal(scores[i].get(best),100,name)
 let previous=0
 for(const [value,score] of samples){
  assert(Number.isInteger(score)&&previous<=score&&score<=100,name)
  const fraction=value<=mid?value/mid:1+(value-mid)/(best-mid)
  assert.equal(score,Math.round(50*fraction),name+' '+value)
  previous=score
 }
}
console.log('Weapon ratings verified for',count,'loadouts')
