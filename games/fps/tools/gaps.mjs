// Offline geometry benchmark. Reuse the same starts on each revision.
// Usage: node tools/gaps.mjs [numberOfRuns] [firstRunIndex]
import {Round} from '../dist/sim.js'
const batch=[],dt=1/60
const runs=Number(process.argv[2]||20),offset=Number(process.argv[3]||0)
if(!Number.isInteger(runs)||runs<1||!Number.isInteger(offset)||offset<0)throw Error('Expected a positive run count and nonnegative start')
for(let i=offset;i<offset+runs;i++){
 const seed0=2437+i*971
 const gaps=[],actors=new Map(),starts=new Map()
 const r=new Round({team:0,level:1,kit:0,seed:seed0},(key,e)=>{
  if(key==='break'&&e.box?.type==='panel'&&r.time<=30.000001){
   let {x,z,w,index}=e.box
   gaps.push({x,z,w,index,t:r.time,area:e.box.area,pass:null,actor:null,team:null,distance:null,count:0})
  }
 })
 for(let j=0;j<42*60&&!r.over;j++){
  r.update(dt,{})
  for(const a of r.units){
   if(!a.i)continue
   const prev=actors.get(a.i)
   if(prev&&prev.alive&&a.hp>0&&prev.deaths===a.deaths&&Math.hypot(a.x-prev.x,a.z-prev.z)<.5){
    for(const g of gaps){
     if(g.t>=r.time||r.time-g.t>12.000001)continue
     const key=g.index+'|'+a.i+'|'+a.deaths,side=a.z-g.z
     const stored=starts.get(key)
     const wid=g.w*.5-.31,depth=.46
     const ok=Math.abs(a.x-g.x)<=wid
     if(!ok){starts.delete(key);continue}
     if(Math.abs(side)>=depth){
      if(stored && Math.sign(side)!==stored.side && r.time-stored.t<4){
       if(g.pass===null){g.pass=r.time-g.t;g.actor=a.i;g.team=a.team;g.distance=a.x-g.x}
       g.count++
      }
      starts.set(key,{t:r.time,side:Math.sign(side)})
     }
    }
   }
   actors.set(a.i,{x:a.x,z:a.z,alive:a.hp>0,deaths:a.deaths})
  }
 }
 batch.push({seed:seed0,seconds:r.time,phase:r.phase,shots:r.shots,gaps})
}
const gaps=batch.flatMap(b=>b.gaps)
const entered=gaps.filter(g=>g.count>0)
const crossings=entered.reduce((s,g)=>s+g.count,0)
const panels=new Set(entered.map(g=>g.index)).size
console.log(JSON.stringify({runs,offset,opened:gaps.length,entered:entered.length,crossings,panels,perRun:batch.map(b=>[b.seed,b.gaps.length,b.gaps.filter(g=>g.count>0).length])}))
