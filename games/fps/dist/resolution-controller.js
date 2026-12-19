// Compare frame cadence before/after each meaningful reduction. A CPU/driver
// bottleneck or browser frame cap must not drive image quality to the floor.
export function createResolutionController(){
 let probe=null,cooldown=0;
 return {
  reset(){probe=null;cooldown=0;},
  next(scale,meanSeconds,windowSeconds,budget){
   if(!Number.isFinite(meanSeconds)||meanSeconds<=0)return scale;
   const clamp=value=>Math.max(budget.min,Math.min(budget.max,value));
   if(probe){
    if(probe.settle){probe.settle=false;return clamp(scale);}
    probe.sum+=meanSeconds;probe.samples++;
    if(probe.samples<2)return clamp(scale);
    const improved=probe.sum/probe.samples<probe.before*.92,restore=probe.scale;probe=null;
    if(!improved){cooldown=8;return clamp(restore);}
   }
   cooldown=Math.max(0,cooldown-windowSeconds);
   if(cooldown>0)return clamp(scale);
   if(meanSeconds>.020&&scale>budget.min+.015){
    const next=clamp(scale*(meanSeconds>.030?.80:.90));
    probe={before:meanSeconds,scale,settle:true,sum:0,samples:0};return next;
   }
   if(meanSeconds<.014)return clamp(scale+.025);
   return clamp(scale);
  }
 };
}
