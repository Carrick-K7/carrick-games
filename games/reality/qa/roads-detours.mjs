// Deliberately miss every exit from every ineligible lane. Use the game
// planner from just before the fork to the first few metres of the arm.
// Preserve the exact lane track so the evidence can be verified offline.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import {db} from './vehicles-scene.mjs'
import {roadGraph,roadRoute,nextArcs} from '../dist/sg-directions.js'
import {openLanes,wayOpen,advanceTurn,routeOptions,offset} from '../dist/sg-rights.js'
const {atan2,min,round}=Math
const file=process.argv[2]
assert(file)
const g=roadGraph(),now=Date.UTC(2026,11,21,12)
const plans=['car','taxi','bus'].map(mode=>routeOptions({mode,now}))
const {nodes}=JSON.parse(gunzipSync(readFileSync('qa/roads-motorway-nodes.json.gz')))
const targets=nodes.flatMap(([node,,,,ways])=>ways.filter(w=>w[1]).map(([id,j])=>[node,id,j]))
const adjacent=[[397,12],[9304,8],[14383,8],[17699,6],[29672,2],[34834,6],[56576,4],
 [63099,2],[91599,4],[98106,8],[100147,2],[141691,2]]
targets.push(...adjacent.map(([id,j])=>[0,id,j]))
function point(a,t,lane){
 const r=offset(a.w,lane)
 return {x:a.x+t*a.u+a.v*r,z:a.z+t*a.v-a.u*r,h:atan2(a.u,-a.v),road:a.id,lane}
}
const routes=[],runs=[],keys=new Map(),zero=[]
function keep(path){
 if(!path)return -1
 const route=path.legs.slice(1).map(s=>s.arc*16+s.lane)
 const key=route.join()
 if(!keys.has(key)){
  keys.set(key,routes.length)
  routes.push(route)
 }
 return keys.get(key)
}
for(const [node,id,j]of targets){
 for(const o of plans){
  const a=g.arc(g.base[id]+j-2),exits=[]
  if(!wayOpen(a.w,1,o))continue
  nextArcs(g,a,advanceTurn(0,id),o,(b,ctx,mask)=>exits.push([b,mask]))
  if(exits.length!==2)continue
  for(const [b,mask]of exits){
   const first=openLanes(b.w,b.m,o)
   const to=point(b,min(2.5,b.l*.425),31-Math.clz32(first&-first))
   for(let lane=0;lane<a.w[2];lane++){
    if(mask&1<<lane||!(openLanes(a.w,a.m,o)&1<<lane))continue
    const from=point(a,a.l-min(2.5,a.l*.425),lane)
    const path=roadRoute(from,to,{now,mode:o.mode,radius:.1})
    if(path){
     assert.equal(path.legs[0].arc,a.i)
     assert.equal(path.legs[0].lane,lane)
     assert.notEqual(path.legs[1].arc,b.i)
     assert.equal(path.legs.at(-1).arc,b.i)
    }else zero.push([node,o.mode,id,lane,b.id])
    runs.push([node,o.bit,a.i,lane,b.i,keep(path),path?round(1000*path.total):0])
   }
  }
 }
 if(runs.length&&runs.length%200<4)console.log('tested',runs.length)
}
const lengths=runs.map(r=>r.at(-1)).filter(Boolean)
console.log({runs:runs.length,paths:routes.length,zero,low:Math.min(...lengths),high:Math.max(...lengths)})
writeFileSync(join(file,'roads-detours.json.gz'),gzipSync(JSON.stringify({now,runs,routes}),{level:9}))
