import assert from 'node:assert/strict'
import {db,route,runLoop,saveReport,round} from './qa/service-check.mjs'
import {nearby,point,inBlock} from './dist/sg-net.js'
import {coachPath} from './dist/sg-busway.js'
import {stopLines,busApproach} from './dist/sg-approach.js'
import {signalGroup,signalPhase} from './dist/sg-signals.js'
import {createWorld,visitStreetMeshes} from './dist/sg-world.js'
import {setCollector} from './dist/render.js'

const line=[[1707.6,-8641.1,-3.07],[1698.8,-8486,-1.52],[1685.1,-8487.1,.05],[1690.8,-8641.3,.04]]
const tiles=new Set(),heads=[]
for(const [x,z] of line)nearby(x,z,o=>tiles.add(o))
setCollector(a=>a)
try{
 createWorld()
 visitStreetMeshes(tiles,(mesh,kind,X,Y,Z,h)=>{
  if(kind==='street'||kind==='landmark'){mesh.clear();return}
  if(kind==='signal')heads.push([X,Z,h])
 })
}finally{setCollector(null)}
const group=line.map(([x,z])=>signalGroup(x,z))
assert(group.every(Boolean))
assert.equal(group[0],group[3])
assert.equal(group[1],group[2])
assert.notEqual(group[0],group[1])
const placed=line.map(([x,z,a],j)=>{
 const pole=[...tiles].flatMap(o=>o.lights).find(([, ,h,u,v])=>Math.hypot(x-u,z-v)<.1&&Math.cos(h-a)>.99)
 assert(pole&&heads.some(([u,v,h])=>u===pole[0]&&v===pole[1]&&h===pole[2]),'light '+j)
 assert(!inBlock(pole[0],pole[1],.1)&&!coachPath(pole[0],pole[1],1.74),'post '+j)
 return pole
})
for(let t=0;t<138;t+=.25){
 const [south,out,north,along]=line.map(p=>signalPhase(...p,t))
 assert.equal(south,along)
 assert(!north||!out)
}
const trials=[]
let secondary=0
for(const [no,dir,,ids]of db.lines)for(let i=0;i<ids.length-1;i++){
 if(![ids[i],ids[i+1]].includes('59009'))continue
 const j=ids[i]==='59009'?1:ids[i]==='58991'?2:0
 const test=route(no,dir),tag=[no,dir,i,j].join('/')
 const signals=stopLines(test).filter(p=>p.d>=test.list[i].d&&p.d<=test.list[i+1].d)
 const selected=signals.filter(p=>signalGroup(p.x,p.z)===group[j])
 assert.equal(selected.length,1,tag)
 const [{x,z,h,d,back}]=selected
 assert(Math.hypot(x-line[j][0],z-line[j][1])<.1&&Math.cos(h-line[j][2])>.985,tag)
 assert.equal(back,8.8,tag)
 // Outbound buses continuing north meet the next junction separately.
 if(j===1&&!['59069','59671'].includes(ids[i+1])){
  const next=signals.filter(p=>signalGroup(p.x,p.z)===group[3])
  assert.equal(next.length,1,tag)
  assert(next[0].d>d+145&&Math.cos(next[0].h-line[3][2])>.99,tag)
  secondary++
 }
 const p=point(test.seg,d-10.5-back),head=placed[j]
 assert(Math.cos(Math.atan2(head[0]-p.x,p.z-head[1])-p.h)>.81,tag+' view')
 let stops=0
 for(const offset of [0,11.5,23,34.5]){
  const b=route(no,dir)
  let held=0,restart=false,clear=false,margin=Infinity
  const row=runLoop(b,{auto:true,night:true,dt:1/60,from:i,through:i+1,sample(){},traffic(c,b,time){
   const left=d-b.at
   if(left>70||left<0)return Infinity
   const phase=signalPhase(x,z,h,time+offset)
   assert.equal(signalPhase(x,z,head[2],time+offset),phase,tag)
   const speed=busApproach(c,b,[],time+offset)
   if(!phase&&c.v<.01&&left<24){
    assert.equal(speed,0,tag)
    const C=Math.cos(c.h),S=Math.sin(c.h)
    for(const side of [-1.6,1.6]){
     const X=c.x+6.53*S+side*C,Z=c.z-6.53*C+side*S
     // Nearest edge of the driveway or opposing carriageway, not its centre.
     margin=Math.min(margin,[-8648-Z,X-1704.5,Z+8480][j])
    }
    held+=1/60
   }
   if(held>1&&c.v>.1&&left<19&&!restart){assert.equal(phase,2,tag);restart=true}
   if(left<1.5&&c.v>.1)clear=true
   return speed
  }})
  assert.deepEqual(row.fail,[],tag)
  assert.deepEqual(row.blocked,[],tag)
  assert(clear&&row.calls[1].id===ids[i+1],tag)
  if(held>1){
   stops++
   assert(restart&&margin>1,tag+' '+margin)
  }
  trials.push({tag,offset,held:round(held),restart,margin:held?round(margin):null})
 }
 assert(stops>0,tag+' never held at red')
}
assert.equal(trials.length,236)
assert(secondary>8)
console.log('Yishun',trials.length,'movements,',trials.filter(t=>t.restart).length,'red holds,',
 secondary,'secondary junctions, minimum stop margin',Math.min(...trials.flatMap(t=>t.margin==null?[]:[t.margin])),'m')
saveReport({placed,secondary,trials})
