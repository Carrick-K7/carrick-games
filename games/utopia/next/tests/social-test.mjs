import {Simulation} from '../src/simulation.ts'
import {sample} from '../src/city.ts'
import {snapshot,parse} from '../src/save.ts'
const w=new Simulation(sample(),855)
w.supply.state.random=false;w.setTime(855)
if(process.argv[2])while(w.minutes<1340) w.step(.33)
const st=w.social.snapshot()
const b=parse(JSON.stringify(snapshot(w,new Set(),2,true)))
for (const x of [new Simulation(sample(),w.minutes),new Simulation(b.buildings,b.time,b.weather,b.profiles)]){
  x.social.restore(x,st)
  const z=x.social.snapshot()
  for(const k of Object.keys(st)){
    if(JSON.stringify(st[k])!==JSON.stringify(z[k]))console.log(k,st[k].length,z[k].length,st[k].filter((t,i)=>JSON.stringify(z[k][i])!==JSON.stringify(t)).slice(0,6), z[k].filter((t,i)=>JSON.stringify(st[k][i])!==JSON.stringify(t)).slice(0,6))
  }
}
