// The upstream arrows belong to the later stop line. A confirmed early
// pocket must retain the parallel approach, not consume every lane.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db} from './qa/vehicles-scene.mjs'
import {roadGraph,nextArcs,roadRoute} from './dist/sg-directions.js'
import {advanceTurn,slipApproach,laneCount,offset,openLanes,routeOptions,wayOpen} from './dist/sg-rights.js'
const {abs,sign,min,atan2,cos,sin,hypot,PI}=Math
const now=Date.UTC(2026,11,21,12),g=roadGraph()
const plans=['car','taxi','bus'].map(mode=>routeOptions({mode,now,local:true}))
const inventory=JSON.parse(gunzipSync(readFileSync('qa/roads-inventory.json.gz')))
const observed=new Map(inventory.lta.Arrow)
// Incoming road, first branch from the left, through road, through mask,
// optional corroborating LTA arrow (may be on the newly opened lane).
const exits=[
 [93004,4184,17570,3,2907333],[105144,12445,51158,7,2919279],[72506,14488,45303,3,2858258],
 [111596,16622,51167,3],[37240,16968,33358,3,2849807],[125718,19750,40868,3],
 [56392,19888,55866,3,2881948],[57184,20057,20418,7],[-63186,23238,-26985,1],
 [103020,23533,103019,3],[66258,23781,113688,3,2830610],[-83318,24191,-69280,3],
 [-38223,24456,-621,3,2873386],[-71084,24464,-66035,1],[-68719,24491,-38215,3,2864073],
 [78787,24547,24300,3],[98646,27764,53705,3,2847243],[63624,34185,63549,3,2909754],
 [120127,34523,120128,1,2923804],[54087,36048,54090,3,2842188],[-100533,36144,-61981,1,2928696],
 [119208,43781,119207,1,2905410],[63972,44731,14993,3,2897326],[31852,110233,117200,3,2917938],
 [109722,130359,119620,7],[135190,135365,130962,3,2922110],[139611,138809,106330,7,2925466]
]
const splits=[
 [63378,92191,1,437,14],[38874,55957,3,2567,12],[4826,26044,3,27971,12],
 [92502,27847,3,28996,2],[54022,53474,7,54028,4],[138145,138149,1,138148,2],
 [11310,137825,1,143372,2]
]
const at=(a,t,lane)=>{
 const v=offset(a.w,lane)
 return {x:a.x+a.u*t+a.v*v,z:a.z+a.v*t-a.u*v,road:a.id,h:atan2(a.u,-a.v),lane}
}
const key=a=>a.id*a.m
function moves(a,o){
 const result=new Map()
 nextArcs(g,a,advanceTurn(0,a.id),o,(b,ctx,mask,angle)=>result.set(key(b),{b,ctx,mask,angle}))
 return result
}
let right=0,wrong=0,measured=0
for(const [id,arm,through,mask,oid]of exits){
 assert.equal(slipApproach(abs(id)),sign(id))
 if(oid){assert(observed.has(oid));measured++}
 const a=g.arc(id>0?g.base[id+1]-2:g.base[-id]+1)
 assert(a.l>0)
 for(const o of plans){
  const b=db.roads[arm]
  if(!wayOpen(a.w,a.m,o)||!wayOpen(b,1,o))continue
  const q=moves(a,o),p=q.get(arm),main=q.get(through)
  assert(p&&p.angle<-.05,'missing entrance '+[id,arm,o.mode])
  assert.equal(p.mask,1)
  assert.equal(main?.mask,mask&openLanes(a.w,a.m,o),[id,o.mode])
  assert(p.angle<main.angle)
  const ahead=min(2,a.l*.42),after=min(2,p.b.l*.42)
  for(let lane=0;lane<laneCount(a.w,a.m);lane++){
   const from=at(a,a.l-ahead,lane),to=at(p.b,after,0)
   const plan=roadRoute(from,to,{mode:o.mode,now,local:true,radius:.08,maxMetres:ahead+after+.001})
   if(!lane){
    assert.deepEqual(plan?.legs.map(l=>l.arc),[a.i,p.b.i],[o.mode,id])
    right++
   }else{
    assert(!plan,'late cut into '+arm)
    wrong++
   }
  }
 }
}
for(const [id,left,l,right,r]of splits)for(const o of plans){
 const a=g.arc(g.base[id+1]-2),q=moves(a,o)
 assert.equal(q.get(left)?.mask,l,id)
 assert.equal(q.get(right)?.mask,r,id)
 assert(q.get(left).angle<q.get(right).angle)
 assert.equal(l|r,openLanes(a.w,1,o))
}
// Signed U-turns from LTA 3008. Last four fields are OBJECTID_1,
// X and Z in decimetres and orientation in tenths of a degree.
const uturns=[
 [12347,4,-2661,18045,6849282,62775,-21965,1900],
 [67314,6,-40792,61467,6833782,-105976,23018,3577],
 [31973,2,98525,113505,6894314,-55956,37905,465],
 [93006,4,118386,49755,6824136,-38386,65356,3070],
 [125628,2,138678,125626,6941910,12783,-104025,1500],
 [25294,2,140510,126191,6959521,123988,-6509,1160]
]
for(const [id,j,turn,end,oid,x,z,h]of uturns){
 const a=g.arc(g.base[id]+j-2)
 assert(hypot(a.w[5][j]-x/10,a.w[5][j+1]-z/10)<43,oid)
 assert(a.u*sin(h*PI/1800)-a.v*cos(h*PI/1800)>.96,oid)
 for(const o of plans){
  const p=moves(a,o).get(turn)
  assert.equal(p?.mask,1<<(laneCount(a.w,1)-1),id)
  let q=p
  for(let i=0;i<20&&q?.b.id===abs(turn);i++){
   const outgoing=new Map()
   nextArcs(g,q.b,q.ctx,o,(b,ctx,mask)=>outgoing.set(key(b),{b,ctx,mask}))
   q=outgoing.get(end)||outgoing.get(turn)
  }
  assert.equal(q?.b.id,end)
  assert(q.b.u*a.u+q.b.v*a.v<-.83)
 }
}
console.log('Additional street forks',{pockets:exits.length,measured,splits:splits.length,uturns:uturns.length,right,wrong})
