import { clockRate, clamp, rand } from './math.ts'
import { Supply, parseSupply, type GridWorld, batteryMax, units, commodities, priorities, depots } from './supply.ts'
import type { Simulation } from './simulation.ts'

export const scenarios=['常规天气','持续阴雨','游客高峰']
const details=['按固定种子生成海湾天气','第 8–17 天阴雨交替，配送放缓','第 8–17 天增加相当于常住人口 65% 的访客']
const empty=()=>[0,0,0,0,0]
const delta=(a:number[],b:number[])=>a.map((v,i)=>v-b[i])
const sum=(a:number[])=>a.reduce((v,d)=>v+d,0)
const pct=(n:number)=> (100*n).toFixed(n>.999999?0:2)+'%'
const ratio=(n:number,d:number)=>d>0?Math.min(1,n/d):1

// Isolated physical projection. Advance only supply, shifts, charger demand and batches, never the live game.
// The same Supply.step integrates one city minute. Workshops, stocks, limits and dispatch rules are cloned.
export function audit(w:Pick<Simulation,'supply'|'people'|'lots'|'cars'>,kind=0) {
  const model=new Supply()
  const s=model.state=parseSupply(w.supply.state)
  s.support=s.random=false
  for(const b of s.cargo)b.car=-1
  const initial=parseSupply(s)
  const people=w.people.length
  const count=w.cars.length
  const fleet=Array.from({length:Math.min(12,count)},(_,i)=>({
    ev:{soc:s.cells[i]},parking:{phase:s.cells[i]<33?'park':'route'}
  }))
  const cars=new Array(count)
  fleet.forEach((v,i)=>cars[i]=v)
  const sim:GridWorld={t:0,weather:0,minutes:0,people:{length:people},lots:{length:w.lots.length},cars}
  const first=empty(),last=empty(),min=empty().fill(Infinity),daily:number[][]=[]
  const series=rand(8171)
  const debt0=sum(model.backlog)
  let recovered=-1,peakDebt=0,peakVisitors=0,disrupted=false
  const prior=s.store.slice()
  const dt=1/clockRate
  for(let day=0;day<30;day++){
    const active=day>=7&&day<17
    model.guests=kind===2&&active?Math.round(people*.65):0
    peakVisitors=Math.max(peakVisitors,model.guests)
    const mean=empty()
    for(let m=0;m<1440;m++){
      if(m%180===0){
        const dice=series()
        sim.weather=kind===1&&active?(dice<.6?2:3):(dice<.52?0:dice<.78?1:dice<.87?2:dice<.92?3:4)
      }
      sim.minutes=m
      sim.t+=dt
      if(m===360)model.takeFresh(Math.round(people/40))
      model.step(sim,dt)
      for(const c of fleet){
        const a=c.ev
        if(c.parking.phase==='park'){
          a.soc=Math.min(98,a.soc+dt*1.3*model.chargeRate(a.soc))
          if(a.soc>=98)c.parking.phase='route'
        } else {
          const speed=(m<360||m>1300?1.4:4.8)*(model.guests>0?1.2:1)
          a.soc-=speed*dt*.012
          if(a.soc<=32)c.parking.phase='park'
        }
      }
      for(let i=0;i<5;i++){
        const value=i===4?s.energy:s.store[i]
        mean[i]+=value/1440
        min[i]=Math.min(min[i],value)
      }
      if(m%30===0){
        const debt=sum(model.backlog)
        peakDebt=Math.max(peakDebt,debt)
        if(active&&kind&& (debt>1e-6||s.store.some((v,i)=>v<prior[i]*.95)))disrupted=true
        if(day>=17&&kind&&disrupted&&recovered<0&&debt<1e-6&&s.store.every((v,i)=>v>=.95*prior[i]))
          recovered=(day-17)*24+m/60
      }
    }
    if(day===6)for(let i=0;i<4;i++)prior[i]=mean[i]
    daily.push(mean)
    for(let i=0;i<5;i++){
      if(day<7) first[i]+=mean[i]/7
      if(day>=23) last[i]+=mean[i]/7
    }
  }
  const base=s.baseNeed-initial.baseNeed,served=s.baseServed-initial.baseServed
  const need=delta(s.need,initial.need), ontime=delta(s.timely,initial.timely)
  const service=need.map((v,i)=>ratio(ontime[i],v)).concat(ratio(served,base))
  const imports=delta(s.inflow,initial.inflow),importedEnergy=s.outsideEnergy-initial.outsideEnergy
  const output=delta(s.output,initial.output),consumed=delta(s.used,initial.used)
  const generated=s.generation-initial.generation
  const spent=s.spent-initial.spent,spill=s.spill-initial.spill,loss=s.chargingLoss-initial.chargingLoss
  const errors=s.store.map((v,i)=>initial.store[i]+output[i]+imports[i]-consumed[i]-v)
  errors.push(initial.energy+generated+importedEnergy-spent-spill-loss-s.energy)
  errors.push(initial.raw+(s.collected-initial.collected)+(s.recycled-initial.recycled)-output[2]*.66-output[3]*.84-s.raw)
  errors.push((s.purified-initial.purified)+(s.marine-initial.marine)-output[1])
  const ratios=[.99,1,.99,.99,1]
  const debt=model.backlog
  const deficit=delta(first,last)
  const checks=[
    people>0 && w.lots.length>0,
    service.every((r,i)=>r>=ratios[i]-1e-9),
    sum(imports)===0&&importedEnergy===0,
    deficit.every(v=>v<.0001),
    sum(debt)<=debt0+1e-6,
    errors.every(x=>Math.abs(x)<.0001)
  ]
  return {kind,people,count,first,last,min,daily,service,imports,importedEnergy,generated,spent,spill,loss,base,served,need,ontime,
    output,consumed,errors,debt,debt0,checks,disrupted,recovered,peakDebt,peakVisitors,
    passed:checks.every(v=>v),arrived:s.arrived-initial.arrived,initial,closing:s}
}

const reports=new WeakMap<Simulation,ReturnType<typeof audit>>()
export function balanceAction(w:Simulation,cmd:string){
 if(!cmd.startsWith('grid-'))return false
 const s=w.supply.state
 if(cmd.startsWith('grid-run')) reports.set(w,audit(w,+cmd.slice(8)))
 if(cmd.startsWith('grid-plan')) {s.priority=clamp(+cmd.slice(9),0,3);reports.delete(w)}
 if(cmd==='grid-support')s.support=!s.support
 return true
}
export function balance(w:Simulation){
 const a=reports.get(w),m=w.supply,s=m.state
 const buttons=(list:string[],key:string,v=-1)=>'<div class="bPills">'+list.map((n,i)=>'<button class="'+(v===i?'on':'')+'" data-nav="grid-'+key+i+'">'+n+'</button>').join('')+'</div>'
 return '<div class="bGrid bDual"><article><h3>独立运行 · 30 日推演</h3>'+buttons(scenarios,'run',a?.kind)+'<p>复制当前库存与策略，关闭外援，按城市分钟模拟供给与短驳。不会改动存档。</p>'+(a?'<h3>'+details[a.kind]+'　'+(a.passed?'达标':'待改善')+'</h3><p>物资　按期满足率　首周 → 末周日均</p>'+commodities.concat('基础供电').map((v,i)=>'<p>'+v+'　'+pct(a.service[i])+'　'+Math.round(a.first[i])+' → '+Math.round(a.last[i])+' '+(units[i]||'kWh')+'</p>').join('')+'<p>外援 '+(sum(a.imports)+a.importedEnergy)+' · 送达 '+a.arrived+' 批 · 积压 '+sum(a.debt).toFixed(1)+'</p>':'')+'</article><article><h3>调度策略</h3>'+buttons(priorities,'plan',s.priority)+'<p>储能 '+Math.round(s.energy)+' / '+batteryMax+' kWh　再生原料 '+s.recycled.toFixed(1)+' kg　回用水 '+s.purified.toFixed(1)+' m³</p><h3>社区仓 · 可供时长</h3>'+m.stockHours.map((v,i)=>'<p>'+depots[i]+'　'+v.toFixed(1)+' 小时</p>').join('')+'<p>在途 '+s.cargo.length+' 批 · 已送达 '+s.arrived+' 批</p><button class="bGo" data-nav="grid-support">应急外援 · '+(s.support?'已开':'已关')+'</button></article></div>'
}
