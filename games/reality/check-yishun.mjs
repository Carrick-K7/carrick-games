import assert from 'node:assert/strict'
import {db,route,saveReport,busPose,round} from './qa/service-check.mjs'
import {checkInterchange} from './qa/check-interchange.mjs'
import {onTrack,point,worldStop,inBlock,distTo,drivingDeck} from './dist/sg-net.js'
import {offset} from './dist/sg-rights.js'
import {roadRoute} from './dist/sg-directions.js'
import {yishun} from './dist/sg-yishun.js'

// 812 changes loops at the same interchange, 859 / 860 continue;
// their short workings stop at an alighting berth instead.
const board={
 '803':'B1','812':'B1','852':'B1',
 '39':'B2','85':'B2','85A':'B2','805':'B2','859':'B3','171':'B3',
 '853':'B4','853M':'B4','855':'B4','856':'B4',
 '851':'B5','851e':'B5','854':'B5','854e':'B5','857':'B5','857A':'B5','857B':'B5',
 '103':'B6','806':'B6','811':'B6','811A':'B6',
 '800':'B7','807':'B7','807A':'B7','807B':'B7','860':'B7',
 '801':'B8','804':'B8'
}
const alight={'58991':'A1','59149':'A2','59661':'A2','59161':'A2','59073':'A3','59072':'A4'}
const report=checkInterchange('59009',56,3,(no,dir,i,before,after)=>{
 if(!after)return alight[before]
 if(no==='812'&&before)return 'B3'
 return board[no]
})
assert.equal(report.platforms.length,12)
assert.equal(db.blocks[88350].terminal,'59009')
assert.equal(worldStop('59009').name,'Yishun Int')
assert.deepEqual(report.shifted.map(q=>[q.no,q.index,q.before,q.stand,q.after]),[
 ['812',13,'59072','B3','59091'],['859',25,'59073','B3','59141'],['860',36,'59161','B7','59169']
])
const {entry,face}=yishun
assert(!inBlock(entry.x,entry.z,.15))
assert.equal(yishun.direction('812',0),'东环 · ')
assert.equal(yishun.direction('812',13),'西环 · ')
const movements=[]
function gate(b,i,u,v,a,kind){
 const [x,z]=face.at(u,v)
 const c=onTrack(b.seg,{x,z},b.list[i].d,b.list[i+1].d)
 const p=point(b.seg,c.d)
 assert(c.dist<2.6,b.no+' misses '+kind+' by '+c.dist)
 assert(Math.cos(p.h-face.h-a)>.97,b.no+' direction '+kind)
 movements.push({no:b.no,dir:b.dir,i,kind,gap:round(c.dist)})
}
// Estimate local curvature in metres every 25 cm using an 8 m chord
// across each bend. Include adjacent links and continuing calls.
function radius(a,b,c){
 const area=Math.abs((b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x))
 return area<1e-8?Infinity:distTo(a,b)*distTo(b,c)*distTo(c,a)/(2*area)
}
const turns=[]
let samples=0
for(const {no,dir,index:i,after,before,level} of report.calls){
 const b=route(no,dir),s=b.list[i].stand
 assert(Math.abs(level)<.01&&!inBlock(s.x,s.z,0))
 if(before==='58991')gate(b,i-1,-86.4,57.1,1.35,'south in')
 else if(before)gate(b,i-1,65.8,89.6,1.34,'north in')
 if(after)gate(b,i,-86.8,58.9,-1.8,'south out')
 const from=b.list[before?i-1:i].d,to=b.list[after?i+1:i].d
 let lane=Infinity,coach=Infinity
 for(let d=from+4;d<to-4;d+=.25){
  lane=Math.min(lane,radius(point(b.seg,d-4),point(b.seg,d),point(b.seg,d+4)))
  coach=Math.min(coach,radius(busPose(b,d-4),busPose(b,d),busPose(b,d+4)))
  samples++
 }
 assert(lane>9.5&&coach>11,[no,dir,i,lane,coach].join('/'))
 turns.push({no,dir,i,lane:round(lane),coach:round(coach)})
}
assert.equal(movements.length,59)
assert.equal(movements.filter(r=>r.kind==='south in').length,11)
// The turn into Central 1 and its one-way approaches must still be
// connected in the independent directed road graph for a full-size bus.
const anchor=(x,z,h)=>({x,z,h,lane:0,road:drivingDeck(x,z,0,h).s[0],elev:0})
const trace=roadRoute(anchor(1684.6,-8538.3,.042),anchor(1986.2,-8458.8,-2.695),
 {mode:'bus',now:Date.UTC(2026,11,16,1),maxMetres:2300})
assert(trace&&trace.total>1050&&trace.total<1150)
const roads=trace.legs.map(a=>a.id).filter((v,i,a)=>!i||a[i-1]!==v)
const j=roads.indexOf(53068)
assert(j>0)
assert.deepEqual(roads.slice(j,j+3),[53068,28052,28051])
// The lane planner's default polyline stays in the left through lane
// until the junction node. Follow the signed right-turn lane on 53068.
// On the two sharp corners a 14.2 m fillet misses the square vertex by
// about 5.9 m. Re-check the tangent positions and the entry lane below.
const right=offset(db.roads[53068],0)-offset(db.roads[53068],2)
assert(right>6.4&&right<6.6)
const central=[]
for(const no of ['853','853M']){
 const b=route(no)
 assert.equal(b.list[1].id,'59669')
 let d=0,gap=0
 for(let k=0;k<trace.path.length;k+=2){
  const x=trace.path[k]
  const z=trace.path[k+1]+(x>1830&&x<1896&&trace.path[k+1]<-8888?right:0)
  const p=onTrack(b.seg,{x,z},d,b.list[1].d)
  const junction=z<-8899&&x<1710||z<-8880&&x>1894&&x<1896
  assert(p.dist<(junction?8:3.5),no+' misses Central 1 at '+[k,p.dist])
  d=p.d;gap=Math.max(gap,p.dist)
 }
 assert(d>1200&&d<1340)
 const approach=onTrack(b.seg,{x:1869.8,z:-8889.6+right/2},0,d)
 assert(approach.dist<.3&&Math.cos(point(b.seg,approach.d).h-Math.PI/2)>.99)
 central.push({no,mapped:round(trace.total),operated:round(b.list[1].d),gap:round(gap)})
}
console.log('Yishun',movements.length,'gate movements,',samples,'turn samples, minimum radii',
 Math.min(...turns.map(r=>r.lane)),Math.min(...turns.map(r=>r.coach)),'m')
saveReport({...report,movements,turns,samples,central,roads})
