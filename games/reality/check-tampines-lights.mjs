import assert from 'node:assert/strict'
import {route,runLoop,saveReport,round} from './qa/service-check.mjs'
import {nearby,point} from './dist/sg-net.js'
import {stopLines,busApproach} from './dist/sg-approach.js'
import {signalGroup,signalPhase} from './dist/sg-signals.js'
import {createWorld,visitStreetMeshes} from './dist/sg-world.js'
import {setCollector} from './dist/render.js'
import {tampines} from './dist/sg-tampines.js'

const {face}=tampines
const line=[[13669.9,-579.5],[13675.6,-572.9],[13676.2,-585.6],[13682,-579.2]]
const angles=[0,-1,1,2].map(i=>face.h+i*Math.PI/2)
const tiles=new Set(),heads=[],signs=[]
nearby(...line[0],o=>tiles.add(o))
setCollector(a=>a)
try{
 createWorld()
 visitStreetMeshes(tiles,(mesh,kind,X,Y,Z,h)=>{
  if(kind==='street'||kind==='landmark'){mesh.clear();return}
  if(kind==='signal')heads.push([X,Z,h])
 })
 for(const o of tiles)for(const s of o.labels){
  const [u,v]=face.uv(s.x,s.z)
  if(u<20||u>65||v<106||v>157)continue
  signs.push([s.name,round(u),round(v)])
  assert(!(u>38.7&&u<53.6&&v>141.24&&v<144.33),'A4 north '+s.name)
  assert(!(v>121.2&&v<140.2&&u>32.93&&u<36.05),'A4 west '+s.name)
 }
}finally{setCollector(null)}
assert(signs.some(([name])=>name==='Tampines Concourse'))
const group=signalGroup(...line[0])
assert(group)
const placed=line.map(([x,z],i)=>{
 assert.equal(signalGroup(x,z),group)
 const pole=[...tiles].flatMap(o=>o.lights).find(([, ,h,u,v])=>Math.hypot(x-u,z-v)<.1&&Math.cos(h-angles[i])>.99)
 assert(pole&&heads.some(([a,b,h])=>a===pole[0]&&b===pole[1]&&h===pole[2]))
 return pole
})
for(let time=0;time<138;time+=.25){
 const [along,across,opposite,back]=line.map(([x,z],j)=>signalPhase(x,z,angles[j],time))
 assert.equal(along,back)
 assert.equal(across,opposite)
 assert(!along||!across)
}
// Four entry directions are signed. Buses use three of them, with
// several different turns over the same pair of pedestrian crossings.
const trials=[]
for(const [no,dir,i,j]of [
 ['4',0,0,1],['23',0,0,1],['68',0,19,2],['68',0,20,1],
 ['69',0,0,1],['69',0,33,0],['293',0,18,0],['460',0,0,1],['460',0,8,2],['969',1,0,0]
]){
 let holds=0
 for(const offset of [0,11.5,23,34.5]){
  const b=route(no,dir)
  const list=stopLines(b).filter(p=>p.d>=b.list[i].d&&p.d<=b.list[i+1].d&&signalGroup(p.x,p.z)===group)
  assert.equal(list.length,1)
  const [{x,z,h,d}]=list
  assert(Math.hypot(x-line[j][0],z-line[j][1])<.1&&Math.cos(h-angles[j])>.986)
  const head=placed[j],p=point(b.seg,d-19.3)
  assert(Math.cos(Math.atan2(head[0]-p.x,p.z-head[1])-p.h)>.83)
  let held=0,restart=false,clear=false,margin=Infinity
  const tag=[no,dir,i,offset].join('/')
  const row=runLoop(b,{auto:true,night:true,dt:1/60,from:i,through:i+1,sample(){},traffic(c,b,time,dt){
   const left=d-b.at
   if(left>70||left<0)return Infinity
   const phase=signalPhase(x,z,angles[j],time+offset)
   assert.equal(signalPhase(x,z,h,time+offset),phase)
   const speed=busApproach(c,b,[],time+offset)
   if(!phase&&c.v<.01&&left<24){
    assert.equal(speed,0,tag)
    for(const side of [-1.6,1.6]){
     const C=Math.cos(c.h),S=Math.sin(c.h)
     const [u,v]=face.uv(c.x+6.53*S+side*C,c.z-6.53*C+side*S)
     // Nearest painted A4 edges, including the south approach.
     margin=Math.min(margin,[32.93-u,118.8-v,v-144.32][j])
    }
    held+=dt
   }
   if(held>1&&c.v>.1&&left<19&&!restart){assert.equal(phase,2,tag);restart=true}
   if(left<1.5&&c.v>.1)clear=true
   return speed
  }})
  assert.deepEqual(row.fail,[],tag)
  assert.deepEqual(row.blocked,[],tag)
  assert(clear&&row.calls[1].id===b.list[i+1].id,tag)
  if(held>1){
   holds++
   assert(restart&&margin>1,tag+' '+margin)
  }
  trials.push({no,dir,i,j,offset,held:round(held),restart,margin:held?round(margin):null})
 }
 assert(holds>0,no+' never stopped')
}
console.log('Tampines Central 1',trials.length,'crossings,',trials.filter(t=>t.restart).length,'red holds, margin',
 Math.min(...trials.flatMap(t=>t.margin==null?[]:[t.margin])),'m')
saveReport({placed,signs,trials})
