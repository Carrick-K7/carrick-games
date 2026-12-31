// Two projections of one offline volume. No per-frame texture allocation,
// UV repacking or renderer-specific random state.
import * as T from './vendor/three.core.js'
import {palette,mip} from './plume-mip.js?v=2.22.52'
import {texture,uploadSurface} from './geo.js?v=2.22.52'
import {plumeSource} from './preparation.js?v=2.22.52'

export function launchMip(){
 return texture(256,256,ctx=>{
  const out=ctx.createImageData(256,256)
  const bytes=atob(mip)
  for(let i=0;i<65536;i++){
   const k=(bytes.charCodeAt(i>>1)>>((i&1)*4))&15
   const j=(i>>14)*64+k*4
   for(let c=0;c<4;c++)out.data[i*4+c]=palette[j+c]
  }
  ctx.putImageData(out,0,0)
 })
}
function tune(air,frag){
 frag.uniforms.cloudMip=air.sheets.low
 frag.uniforms.fieldBlend=air.sheets.blend
 frag.uniforms.cloudCell={value:air.cell}
 frag.uniforms.cloudBox={value:air.box}
 frag.uniforms.cloudRadii={value:air.radii}
 frag.vertexShader='varying vec3 portWorld;varying vec3 dimensions;\n'+frag.vertexShader
  .replace('mvPosition.xy += rotatedPosition;',`
   mvPosition.xy += rotatedPosition;
   portWorld = modelMatrix[3].xyz + vec3(
    dot(rotatedPosition,viewMatrix[0].xy),
    dot(rotatedPosition,viewMatrix[1].xy),
    dot(rotatedPosition,viewMatrix[2].xy));
   dimensions = vec3(-mvPosition.z,scale.xy);
  `)
 frag.fragmentShader=`
  varying vec3 portWorld;
  varying vec3 dimensions;
  uniform sampler2D cloudMip;
  uniform float fieldBlend;
  uniform vec3 cloudCell;
  uniform vec3 cloudBox;
  uniform vec3 cloudRadii;
 `+frag.fragmentShader
 frag.fragmentShader=frag.fragmentShader.replace('void main() {',`
  vec4 vapor(float k){
   vec2 base=vec2(mod(k,8.),7.-floor(k/8.));
   vec2 at=(base+vMapUv)*.125;
   vec4 full=texture2D(map,at);
   if(fieldBlend<1.)full=mix(texture2D(cloudMip,at),full,fieldBlend);
   return full;
  }
  void main() {`).replace('#include <map_fragment>',`
   vec4 a=vapor(cloudCell.x),b=vapor(cloudCell.y);
   float weight=mix(a.a,b.a,cloudCell.z);
   diffuseColor.rgb*=mix(a.rgb*a.a,b.rgb*b.a,cloudCell.z)/max(weight,.0001);
   float ground=smoothstep(-.006,.069+dimensions.z*.073,portWorld.y);
   vec3 extent=abs(portWorld-cloudBox)-cloudRadii;
   float hull=smoothstep(-.22,.17,max(max(extent.x,extent.y),extent.z));
   float nearFade=smoothstep(.48,1.54,dimensions.x);
   diffuseColor.a*=weight*ground*hull*nearFade;
  `)
}
export function vapor(scene,sheets){
 const air={sheets,cell:new T.Vector3(),box:new T.Vector3(),radii:new T.Vector3(-1,-1,-1)}
 const m=new T.SpriteMaterial({map:sheets.low.value,depthWrite:false,transparent:true})
 m.onBeforeCompile=shader=>tune(air,shader)
 m.customProgramCacheKey=()=>'port-volume-1'
 m.userData.air=air
 sheets.materials.push(m)
 const s=new T.Sprite(m)
 s.visible=false
 scene.add(s)
 return s
}
export function frame(o,index,next,mix,x,y,z,w,h,rotation,opacity,box){
 o.visible=opacity>.005
 if(!o.visible)return
 const m=o.material,air=m.userData.air
 air.cell.set(index,next,mix)
 if(box){
  air.box.set(box.x,box.y+box.h*.5,box.z)
  air.radii.set(box.w*.46,box.h*.396,box.d*.469)
 }else air.radii.set(-1,-1,-1)
 m.opacity=opacity;m.rotation=rotation
 o.position.set(x,y,z);o.scale.set(w,h,1)
}

export function sheets(){
 const low={value:launchMip()},blend={value:1},materials=[]
 let high
 return {
  low,blend,materials,
  async refine(img,limit=0){
   if(!img||img.width!==2048||img.height!==2048||high)return
   high=new T.Texture(img)
   high.colorSpace=T.SRGBColorSpace
   // Keep drawing the embedded mip until the whole atlas is ready.
   // Switch every sprite and start its existing fade on the same frame.
   if(limit>=img.width)await uploadSurface(high,img,plumeSource(img),limit,true)
   else high.needsUpdate=true
   for(const m of materials)m.map=high
   blend.value=0
  },
  warm(dt){
   blend.value=Math.min(1,blend.value+Math.min(dt,.05)*2.72)
  }
 }
}
