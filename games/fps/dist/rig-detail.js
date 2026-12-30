import * as T from './vendor/three.core.js'
// The hand and attachment archives arrive independently. The asset table
// replaces each temporary alias only once, including after a visit to the
// rack. Compare identities instead of retaining another reference to a pack.
export function rigState(assets){
 return (assets.hands0_2!==assets.hands0_1?1:0)|(assets.addon_vmx_2!==assets.addon_vmx_1?2:0)
}
export function holdPose(r){
 return !!(r&&(r.ads>.015||r.aim||r.actionTime||r.cycling||r.reload||r.inspectTime||
  r.throwTime||r.swap||r.cool>0||r.scopeMix>.01||r.cook))
}
// Geometry shared by the field, both views and the rack remains owned by
// the model pack. Only deformed sleeves and per-knife finishes are private.
export function releaseRig(gun){
 gun.visible=false
 gun.removeFromParent()
 const privateMaterials=new Set()
 gun.traverse(o=>{
  if(o.userData.flexSleeve)o.geometry.dispose()
  if(o.material?.userData.knife)privateMaterials.add(o.material)
 })
 for(const mat of privateMaterials)mat.dispose()
}

// Do not interpolate vertices between unrelated topologies. Resolve both
// poses against *this frame's* world, with the same transform and lighting.
// The world is not re-rendered, and nothing from a previous camera survives.
export function blendRig(before,after,amount){
 const k=Math.round(256*amount),h=256-k
 for(let i=0;i<after.length;i++){
  const a=before[i],b=after[i]
  if(a===b)continue
  const rb=(((a&0xff00ff)*h+(b&0xff00ff)*k+0x800080)>>>8)&0xff00ff
  const g=((a&0xff00)*h+(b&0xff00)*k+0x8000)>>>8&0xff00
  after[i]=0xff000000|rb|g
 }
}

// A shared, display-space compositor lives with this renderer. Driver
// program creation can overlap the ordinary field preparation. The two
// framebuffer copies remain local to a transition, including on resize.
function plate(view){
 if(view.rigPlate)return view.rigPlate
 const uniforms={photo:{value:null},weight:{value:1}}
 // Both copies are already in display space. A pixel-aligned passthrough
 // avoids tone-mapping the field twice, including with MSAA and HiDPI.
 const material=new T.ShaderMaterial({
  uniforms,depthTest:false,depthWrite:false,transparent:true,toneMapped:false,
  vertexShader:'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader:`uniform sampler2D photo;
  uniform float weight;
  void main(){ gl_FragColor=vec4(texelFetch(photo,ivec2(gl_FragCoord.xy),0).rgb,weight); }`
 })
 const plane=new T.Mesh(new T.PlaneGeometry(2,2),material)
 plane.frustumCulled=false
 view.rigPlate=plane
 return plane
}
export function primeRig(view){
 if(!view.soft&&view.cfg.quality!==0&&!view.rigPlate&&
    view.gl.extensions.has('KHR_parallel_shader_compile'))
  view.gl.compile(plate(view),view.lens)
}

// Link completion and the first uniform lookup are separate in Three.
// Try once before submitting the first large map draw. In particular,
// don't force the driver to flush that draw on the first blend frame.
export function resolveRig(view){
 const material=view.rigPlate?.material
 if(!material)return
 const program=view.gl.properties.get(material).currentProgram
 if(program?.isReady?.())program.getUniforms()
}

function buffers(view,width,height){
 if(view.soft){
  const base=new Uint32Array(width*height),first=new Uint32Array(width*height)
  const gl=view.gl
  return {width,height,save(){base.set(gl.buf)},reset(){first.set(gl.buf);gl.buf.set(base)},
   mix(t){blendRig(first,gl.buf,t);gl.ctx.putImageData(gl.image,0,0)},release(){}}
 }
 const base=new T.FramebufferTexture(width,height)
 const first=new T.FramebufferTexture(width,height)
 // WebGL forbids copying an RGB back buffer into an RGBA texture.
 // The game requests an opaque canvas. Match it even at odd resolutions.
 for(const texture of [base,first]){
  texture.format=T.RGBFormat
  texture.internalFormat='RGB8'
  texture.unpackAlignment=1
 }
 const plane=plate(view),gl=view.gl,uniforms=plane.material.uniforms
 function put(texture,weight){
  uniforms.photo.value=texture
  uniforms.weight.value=weight
  gl.render(plane,view.lens)
  view.drawCount+=gl.info.render.calls;view.triangles+=gl.info.render.triangles
 }
 return {width,height,save(){gl.copyFramebufferToTexture(base)},
  reset(){gl.copyFramebufferToTexture(first);put(base,1)},mix(t){put(first,1-t)},
  release(){
   // Also relinquish the material's last reference to the previous frame.
   uniforms.photo.value=null
   base.dispose();first.dispose()
  }}
}

export function startRig(view,old,gun,r){
 const a=old?.userData,b=gun.userData
 if(a&&old.parent===view.vm&&a.id===b.id&&(a.mask??0)===(b.mask??0)&&view.cfg.quality!==0&&!holdPose(r)){
  const retired=view.guns.get(a.id*10+a.level)!==old
  view.change={old,gun,retired,age:0}
 }
}

export function advanceRig(view,gun,dt){
 const c=view.change
 if(!c)return
 // Limit the temporal step even on a missed refresh. Stop immediately on
 // an actual selection change or if the view has left first person.
 if(c.gun===gun&&view.cfg.quality!==0&&c.gun.userData.mask===c.old.userData.mask){
  c.age+=Math.max(0,Math.min(1/30,dt))
  if(c.age<.24)return c.old
 }
 c.buffers?.release()
 if(c.retired)releaseRig(c.old)
 view.change=null
}

export function drawRig(view){
 const c=view.change
 const gl=view.gl
 const w=view.soft?gl.w:gl.domElement.width,h=view.soft?gl.h:gl.domElement.height
 if(c.buffers?.width!==w||c.buffers.height!==h){
  c.buffers?.release()
  c.buffers=buffers(view,w,h)
 }
 const a=c.age/.24
 c.buffers.save()
 c.old.visible=true;c.gun.visible=false
 try{
  gl.clearDepth();gl.render(view.vm,view.lens)
  if(!view.soft){
   view.drawCount+=gl.info.render.calls;view.triangles+=gl.info.render.triangles
   if(view.quality>0)gl.shadowMap.needsUpdate=true
  }
 }finally{
  c.old.visible=false;c.gun.visible=true
 }
 c.buffers.reset()
 gl.clearDepth();gl.render(view.vm,view.lens)
 if(!view.soft){
  view.drawCount+=gl.info.render.calls;view.triangles+=gl.info.render.triangles
 }
 c.buffers.mix(a*a*(3-2*a))
}
