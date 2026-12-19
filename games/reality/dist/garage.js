import {surfaces} from './dynamics.js'
import {fleet} from './motors.js'
import {approaching,advisory,speedLimits} from './signals.js'
import {nearRoad} from './city.js'
import {$} from './hud.js'
export {setupGarage,refreshGarage,showSettings,updateTimeFace} from './settings.js'
const write=(id,txt)=>{if($(id).textContent!==txt)$(id).textContent=txt};
export function instruments(c,time,drive,view){
 let near=drive&&!c.patch?approaching(c,time,(c.bus?c.bus.spec.L:fleet[c.model].L)):null
 let cabin=drive&&view===1;document.body.classList.toggle('incar',cabin);
 $('trafficReadout').hidden=!near;
 let info=drive?c.patch?surfaces[c.patch].name+(c.patch>1?' · 低附着力':''):advisory(c,nearRoad(c.x,c.z,c.h)):'';
 if(drive&&c.edge<68)info='片区边界 · '+Math.max(0,Math.round(c.edge-(c.bus?c.bus.spec.L:fleet[c.model].L)))+' m'+(c.edge<25?'　请掉头':'');
 if(c.blink&&drive)info=(c.blink<0?'◀ 左转灯':'右转灯 ▶')+(info?'　'+info:'');
 $('advisory').hidden=!info;write('advisory',info);
 write('viewName',view===1?'跟随':view===0?'俯瞰':drive?'驾驶位':'第一人称')
 if(near){
  let {sig,d,status,sec,left}=near;
  $('trafficReadout').style.setProperty('--phase',['#49ffac','#ffc044','#ff5053'][status]);
  write('sigIcon',left?'←':'↑');write('sigSec',''+sec);
  write('lightTitle',sig.hub.name);
  write('lightDesc',(left?'左转':'直行')+['绿灯','黄灯','红灯'][status]+' · '+Math.max(0,Math.round(d))+' m')
 }
 return near
}

// Project in the forward sightline. The combiner stays fixed to the car as the eye rotates.
export function projection(c,cam,dash,pan,tilt){
 const hud=$('windHud'),ls=c.model===2
 const on=dash&&!c.bus&&(ls||c.model===0)&&Math.abs(pan)<.31&&Math.abs(tilt)<.17
 hud.hidden=!on
 if(!on)return
 const scale=innerHeight/(2*Math.tan(cam[6]/2)),px=-Math.tan(pan+.09)*scale,py=Math.tan(-.052-tilt-(c.seatLift||0)*.3)*scale
 hud.style.transform='translate(-50%,-50%) translate('+px.toFixed(1)+'px,'+py.toFixed(1)+'px) scale('+clampScale(scale/730)+')'
 hud.classList.toggle('hybrid',ls)
 const v=Math.round(Math.abs(c.v)*3.6)
 write('windV',v+'');write('windGear',c.stopped?'HOLD':c.controls?.gear||'P')
 const limit=c.patch?0:speedLimits[nearRoad(c.x,c.z,c.h)?.way.id]
 $('windLimit').hidden=!limit
 if(limit)write('windLimit',String(limit))
}
function clampScale(s){return Math.max(.65,Math.min(1.56,s))}
