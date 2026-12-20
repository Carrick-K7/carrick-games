// Kent Ridge Terminal. OSM ways 75044402, 528511496, 173767948.
// The stop pole on the other side of the layover strip is not a second
// passenger bay. All departures share the same covered boarding point.
import {finishPlan,stand,turns} from './sg-stand-plan.js'
const id='16009'
const s=stand(id,'KRT','10 33 33A 95 95B 151 200 200A 201',-5585,6161.8,-2.765,{shared:true})
const path=[[-5581.19,6169.01],[-5572.19,6146.94]]
s.access=[[s.wait.x,s.wait.z],path[0]]
const entry={x:path[1][0],z:path[1][1],h:-2.754,eye:1.82,walk:true,name:'肯特岗总站 · 东北步道'}
function link(stand,raw,links,no,dir,arrival,from,to){
 if(arrival){
  const i=raw.lastIndexOf(-55968)
  if(i<0)return raw
  const a=raw.slice(0,i+2).concat([-56045,60991,-56010,61004,-55950,61019,-55899,61071,
   -55791,61183,-55742,61344,-55850,61618])
  return turns(a,[[-57996,63644,17],[-56139,59549,12],[-55920,59560,12],
   [-56045,60991,14],[-55791,61183,18],[-55742,61344,17]])
 }
 if(to.id==='16199'||to.id==='16131'){
  const a=links['95/0/0']
  const end=to.id==='16131'?a.indexOf(-56258):a.length
  const road=[-55850,61618,...a.slice(0,end)]
  if(to.id==='16131')road.push(...raw.slice(-2))
  return turns(road,[[-55993,61980,14],[-56638,61888,15],[-56139,59549,15]])
 }
 const a=links[to.id==='16089'?'10/1/0':'201/0/0']
 return turns(a,[[-55993,61980,14],[-56468,62027,14],[-57703,63646,13],[-57816,63793,18]])
}
export const kent=finishPlan({
 id,stands:[s],entry,paths:[path],radius:117,link,halls:[],through:true,
 title:'肯特岗总站',english:'Kent Ridge Terminal',towards:'Clementi Rd   •   Boarding',
 note:'总站只有一处有盖上下客点。请沿黄色引导带往返东北侧步道。中间停车区及南侧休息室不载客。',
 source:'https://landtransportguru.net/kent-ridge-bus-terminal/'
})
