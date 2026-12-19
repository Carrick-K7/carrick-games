// A bounded curve in display space. Leave pure black and specular white
// fixed. UI, reticles, shadow maps and the reflection probe are separate.
export const defaultBrightness=75
export function daylight(x,strength){
 return x+strength*x*(1-x)*(.8-.5*x)
}
export class Daylight{
 constructor(view){
  this.view=view
  this.strength={value:0}
  this.value=-1
  if(!view.soft){
   const seen=new Set(),amount=this.strength
   const tune=material=>{
    if(!material||seen.has(material))return
    seen.add(material)
    const prepare=material.onBeforeCompile,baseKey=material.customProgramCacheKey()
    material.customProgramCacheKey=()=>baseKey+'-daylight-1'
    material.onBeforeCompile=function(shader,renderer){
     prepare.call(this,shader,renderer)
     shader.uniforms.portLight=amount
     shader.fragmentShader='uniform float portLight;\n'+shader.fragmentShader.replace('#include <colorspace_fragment>',`#include <colorspace_fragment>
      vec3 harborRGB = clamp(gl_FragColor.rgb, 0.0, 1.0);
      gl_FragColor.rgb = harborRGB + portLight * harborRGB * (1.0 - harborRGB) * (0.8 - 0.5 * harborRGB);`)
    }
   }
   for(const scene of [view.s,view.vm])scene.traverse(o=>{
    if(Array.isArray(o.material))o.material.forEach(tune)
    else tune(o.material)
   })
  }
  this.update()
 }
 update(){
  const v=Math.max(0,Math.min(100,this.view.cfg.brightness??defaultBrightness))
  if(this.value===v)return
  this.value=v
  this.strength.value=v/defaultBrightness
  if(this.view.soft){
   this.view.gl.lightTable=v?Uint32Array.from({length:256},(_,i)=>Math.round(255*daylight(i/255,this.strength.value))):null
  }
 }
}
export function lightFrame(buffer,t){
 for(let i=0;i<buffer.length;i++){
  const c=buffer[i]
  buffer[i]=(c&0xff000000)|t[c&255]|t[c>>>8&255]<<8|t[c>>>16&255]<<16
 }
}
