// Installed only on an isolated offline study page. Observe the real
// WebGL calls without forcing a driver fence or querying link status.
// The submission timer ends before the canvas is copied to a PNG.
export function installShaderTrace(){
 const target=WebGL2RenderingContext.prototype
 const idle={calls:0,max:0,method:''}
 const labels=new WeakMap(),handles=new WeakMap(),rows=[],links=[]
 let keyBlock='',current=0
 let active='setup',start=0,loaded=0,blocks=0,worst=0
 function watch(key,probe){
  const call=target[key]
  target[key]=function(...args){
   probe(...args)
   return call.apply(this,args)
  }
 }
 watch('shaderSource',(shader,code)=>{
  const features=['USE_MAP','USE_NORMALMAP','USE_ROUGHNESSMAP','USE_AOMAP','USE_SKINNING',
   'USE_INSTANCING','DOUBLE_SIDED','FLIP_SIDED','USE_FOG','USE_ALPHATEST','USE_COLOR']
   .filter(s=>code.includes('#define '+s)).join(' ')
  const name=code.match(/^#define SHADER_NAME (.*?)$/m)?.[1]||''
  const type=code.match(/^#define SHADER_TYPE (.*?)$/m)?.[1]||''
  labels.set(shader,{type,name,features})
 })
 watch('attachShader',(program,shader)=>{
  const label=labels.get(shader)
  if(!handles.has(program))handles.set(program,{id:++loaded,...label})
 })
 watch('linkProgram',program=>{
  const p=handles.get(program)
  if(!p)throw Error('Link without shader')
  p.link=active
  links.push(p)
 })
 watch('useProgram',program=>{
  const p=handles.get(program)
  if(p&&!p.used)p.used=active
 })
 // Three may synchronously ask for active attributes or uniforms when a
 // material is first drawn. Keep the actual driver wait separate from JS.
 for(const key of ['getProgramInfoLog','getShaderInfoLog','getProgramParameter','getActiveUniform','getActiveAttrib','getUniformLocation','getAttribLocation']){
  const read=target[key]
  target[key]=function(...args){
   const a=performance.now(),result=read.apply(this,args)
   const time=performance.now()-a
   if(key==='getProgramInfoLog'){
    const variant=handles.get(args[0])
    if(variant){variant.read=active;variant.delay=time}
   }
   if(active==='idle'){
    idle.calls++
    if(time>idle.max){idle.max=time;idle.method=key}
   }
   blocks+=time
   if(time>worst){worst=time;keyBlock=key;current=handles.get(args[0])?.id||0}
   return result
  }
 }
 window.beginStage=key=>{
  active=key
  keyBlock='';blocks=worst=current=0
  start=performance.now()
 }
 window.endStage=()=>{
  rows.push({name:active,ms:performance.now()-start,blocks,worst,keyBlock,current,programs:links.length})
  // The renderer may link the same GLSL with a distinct light, target or
  // fog key. Read the JS cache only, without requesting compile status.
  for(const p of window.diagnostic?.view?.gl.info.programs??[]){
   const q=handles.get(p.program)
   if(q&&!q.cache)q.cache=p.cacheKey
  }
  active='idle'
 }
 window.shaderTrace={links,rows,idle}
}
export async function settlePrograms({n,alone}){
 const {view,round:r}=window.diagnostic
 if(alone)r.units=[r.p]
 const interval=()=>new Promise(resolve=>requestAnimationFrame(resolve))
 const gaps=[]
 let last
 for(let i=0;i<n;i++){
  await interval()
  const now=performance.now()
  // Exclude the synchronous opening draw. Report it in rows[0].
  // Include queued callbacks, driver work and scheduling gaps before play.
  if(i>1)gaps.push(now-last)
  last=now
  window.beginStage(i===0?'first':'approach')
  view.draw(r,1/60)
  window.endStage()
 }
 await interval()
 window.shaderTrace.gaps=gaps
 return {units:r.units.length,ready:!view.combatShaders&&!view.linkQueued,parallel:view.canPrepare===true}
}
