// Resolve the physical control *after* the drivetrain and brake interlocks.
// The reverse command decelerates first, then engages the accelerator in R.
const towards=(v,goal,d)=>v+Math.max(-d,Math.min(d,goal-v))
export function updateControls(c,dt,{f=0,hand=false}={}){
 const p=c.controls??={gas:0,brake:0,transfer:0,signal:0,gear:c.bus?'D':'P'}
 const locked=c.bus&&(c.bus.frontCmd||c.bus.rearCmd||c.bus.front>.01||c.bus.rear>.01)
 const stopping=!hand&&(c.brake||c.shiftTime>.168||c.stopped||c.taxi?.transfer||locked)
 const shifting=c.shiftTime>0,reverse=c.v<-.001||(!shifting&&!stopping&&f<0&&c.v<=.001)
 let gas=0,brake=0
 if(stopping){
  brake=(c.stopped||locked||c.taxi?.transfer) ? .67 : 1
 }else if(!hand&&!shifting){
  if(f)gas=Math.abs(c.throttle||0)
 }
 // Release one pedal before engaging the other.
 p.gas=towards(p.gas,p.transfer===0?gas:0,dt*(gas?8:21))
 p.brake=towards(p.brake,p.transfer===1?brake:0,dt*(brake?12:21))
 if(!p.gas&&!p.brake)p.transfer=towards(p.transfer,brake?1:0,dt*10)
 p.signal=towards(p.signal,c.blink||0,dt*12)
 p.gear=locked?'N':shifting?p.gear:reverse?'R':c.bus||c.stopped||c.v>.001||gas?'D':'P'
 return p
}
