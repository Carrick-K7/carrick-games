// A shared display curve after the linear highlight rolloff. The lowest
// values retain shadow detail. Black and display white remain fixed.
// Reticles, overlays, depth maps and the reflection probe are separate.
export const defaultBrightness=75
export function daylight(x,strength){
 const t=Math.min(1,x/.415),toe=Math.min(1,x/.145)
 return x+strength*x*(1-x)*(.48+.37*t*t*(3-2*t)-.60*x+.35*(1-toe*toe*(3-2*toe)))
}
export class Daylight{
 constructor(view){
  this.view=view
  this.strength={value:0}
  this.value=-1
  if(!view.soft){
   const seen=new WeakSet(),amount=this.strength
   const tune=material=>{
    if(!material||seen.has(material))return
    seen.add(material)
    const prepare=material.onBeforeCompile,baseKey=material.customProgramCacheKey()
    // A single gain preserves the hue of bright metal, clouds and
    // painted surfaces. Leave unlit signals and additive effects alone.
    const shoulder=material.isMeshBasicMaterial||material.isSpriteMaterial?'':`
      float harborPeak=max(max(gl_FragColor.r,gl_FragColor.g),gl_FragColor.b);
      float over=max(0.,harborPeak-.5);
      float compressed=over*inversesqrt(1.+4.*over*over);
      gl_FragColor.rgb*=1.-(over-compressed)/max(.5,harborPeak);
    `
    material.customProgramCacheKey=()=>baseKey+'-daylight-2'
    material.onBeforeCompile=function(shader,renderer){
     prepare.call(this,shader,renderer)
     shader.uniforms.portLight=amount
     shader.fragmentShader='uniform float portLight;\n'+shader.fragmentShader.replace('#include <colorspace_fragment>',shoulder+`\n      #include <colorspace_fragment>
      vec3 harborRGB = clamp(gl_FragColor.rgb, 0.0, 1.0);
      vec3 harborLift = .48 + .37 * smoothstep(0.,.415,harborRGB) - .60 * harborRGB;
      harborLift += .35 * (1. - smoothstep(0.,.145,harborRGB));
      gl_FragColor.rgb = harborRGB + portLight * harborRGB * (1.0 - harborRGB) * harborLift;`)
    }
   }
   // The first rig, high-detail replacements, dropped equipment, and
   // mission props can be built after the world has been installed.
   this.include=root=>root.traverse(o=>{
    if(Array.isArray(o.material))o.material.forEach(tune)
    else tune(o.material)
   })
   for(const scene of [view.s,view.vm]){
    this.include(scene)
    scene.addEventListener('childadded',({child})=>this.include(child))
   }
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
// Elevation in panorama UVs. The last source row lies 61.3° above
// the horizon. Give it one colour at every azimuth, then continue the
// same atmospheric gradient in the sky, wet apron, water and probe.
const edge=[51,83,114],zenith=[35,66,99]
export function highAir(t){
 const q=t*t*(3-2*t)
 return edge.map((c,i)=>Math.round(c+(zenith[i]-c)*q))
}
export const skyShader=`
vec3 skyRadiance(vec3 sampleColour,float height){
 float at=smoothstep(1.,1.437,height);
 return mix(sampleColour,vec3(.0168074,.0544803,.1247718),at);
}
`

// One panorama for the sky and its reflection. The bright strip under
// the waterline is the wet apron reflecting the sky at grazing angles.
// Fade it into a rough concrete bounce before reaching the lower pole.
export function paintProbe(ctx,belt){
 const height=512/2.74,top=256-height*.933
 ctx.fillStyle='#4d6e89';ctx.fillRect(0,0,1024,512)
 // A single analytic high-sky gradient. Keep its end at exactly
 // the latitude of the uppermost texel, including in compressed mips.
 const dome=ctx.createLinearGradient(0,0,0,top)
 for(const t of [0,.125,.25,.375,.5,.625,.75,.875,1])
  dome.addColorStop(1-t,'rgb('+highAir(t)+')')
 ctx.fillStyle=dome;ctx.fillRect(0,0,1024,Math.ceil(top)+1)
 ctx.drawImage(belt,0,top,1024,height)
 ctx.save()
 ctx.translate(0,512);ctx.scale(1,-1)
 ctx.beginPath();ctx.rect(0,0,1024,256);ctx.clip()
 ctx.drawImage(belt,0,top,1024,height)
 ctx.restore()
 const dock=ctx.createLinearGradient(0,256,0,512)
 dock.addColorStop(0,'#202b3799');dock.addColorStop(.064,'#40484f9c')
 dock.addColorStop(.18,'#606975be');dock.addColorStop(.44,'#696861f5')
 dock.addColorStop(.72,'#505051');dock.addColorStop(1,'#414347')
 ctx.fillStyle=dock;ctx.fillRect(0,256,1024,256)
}

// The supplied panorama covers a half turn. Preserve that half at full
// detail. On the reverse side join the two cloudy wings, leaving the single
// sun at the direction used by the port, shadows and weapon light.
const panoramas=new WeakMap()
export function skyBelt(image){
 let belt=panoramas.get(image)
 if(belt)return belt
 belt=document.createElement('canvas')
 const w=Math.min(2048,image.width),h=image.height
 belt.width=2*w;belt.height=h
 const c=belt.getContext('2d')
 c.imageSmoothingQuality='high'
 c.drawImage(image,0,0,w,h)
 c.save()
 c.translate(2*w,0);c.scale(-1,1)
 c.drawImage(image,image.width*.425,0,image.width*.575,h,0,0,w,h)
 const blend=c.createLinearGradient(w*.31,0,w*.47,0)
 blend.addColorStop(0,'#000');blend.addColorStop(1,'#0000')
 c.globalCompositeOperation='destination-out'
 c.fillStyle=blend;c.fillRect(0,0,w,h)
 c.globalCompositeOperation='destination-over'
 c.drawImage(image,0,0,image.width*.43,h,0,0,w,h)
 c.restore()
 // Feather the top of the photograph before its edge is clamped.
 // One opaque pixel alone is not enough when sampling mipmaps.
 const end=Math.max(3,h*.211),pad=Math.max(2,h*.012)
 const band=c.createLinearGradient(0,pad,0,Math.max(pad+1,end))
 for(const t of [0,.125,.25,.375,.5,.625,.75,.875,1])
  band.addColorStop(t,'rgba('+edge+','+(1-t*t*(3-2*t))+')')
 c.fillStyle=band;c.fillRect(0,0,2*w,Math.ceil(end))
 panoramas.set(image,belt)
 return belt
}
export function lightFrame(buffer,t){
 for(let i=0;i<buffer.length;i++){
  const c=buffer[i]
  buffer[i]=(c&0xff000000)|t[c&255]|t[c>>>8&255]<<8|t[c>>>16&255]<<16
 }
}
