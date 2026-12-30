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

// The camera and input stay in CSS pixels. Only scale the backing store.
// Keep the old high-quality ceiling if the device cannot report its limits.
// A portrait display has the same pixel budget as a landscape display.
export function displayLimits(renderer){
 if(!renderer.getContext||!renderer.capabilities)return
 const gl=renderer.getContext()
 const viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS)
 const side=Math.min(renderer.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
 if(!(side>0&&viewport?.[0]>0&&viewport[1]>0))return
 return {w:Math.min(side,viewport[0]),h:Math.min(side,viewport[1])}
}
export function backingScale(w,h,density,quality,software,dynamic,limit){
 const ratio=Number.isFinite(density)?Math.max(1,density):1
 let pixels=quality===2?2560*1440:1810000
 let scale=dynamic
 if(software){
  const columns=quality===2?1152:quality===0?560:920
  scale=Math.min(columns*Math.min(1,dynamic*1.44)/w,1)
 }else if(limit){
  if(quality===2){
   // At least the existing supersampling on ordinary monitors. Only
   // spend a larger budget when there are physical pixels to display.
   pixels=Math.min(3840*2160,Math.max(pixels,w*h*ratio*ratio))
   scale=Math.max(dynamic,ratio)
  }else if(quality===1){
   // Leave headroom for the resolution controller on dense, small
   // viewports. Never multiply the quality floor by the full phone DPR.
   const room=Math.max(1,Math.sqrt(pixels/(w*h)))
   scale*=Math.min(room,ratio,1.75)
  }
  scale=Math.min(scale,limit.w/w,limit.h/h)
 }
 return Math.min(scale,Math.sqrt(pixels/(w*h)))
}
