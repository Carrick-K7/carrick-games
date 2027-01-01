// Run under the repository browser lock on a WebGL 2 device. Compare
// actual resident texels and every generated mip, not only the source.
import {chromium} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const root=fileURLToPath(new URL('../dist/',import.meta.url))
const version=(await readFile(new URL('../VERSION',import.meta.url),'utf8')).trim()
// --pier starts with the packed field maps and replaces all seven crops.
const pier=process.argv.includes('--pier')
const origin='http://127.0.0.1:'+Number(process.env.CG_PREVIEW_PORT||47329)
const browser=await chromium.launch({executablePath:process.env.FPS_CHROME||undefined,headless:true,
 args:['--disable-background-networking','--enable-webgl','--enable-gpu','--disable-software-rasterizer',
  ...process.platform==='win32'?['--use-angle=d3d11']:[]]})
try{
 const page=await browser.newPage({serviceWorkers:'block'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))})
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url())
  if(url.origin!==origin)return route.abort()
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><canvas></canvas>'})
  if(pier&&/^\/art\/(?:field-(?:kit|gear|units|surfaces)\.bin|[a-z0-9-]+\.(?:webp|jpg))$/.test(url.pathname)){
   const type=url.pathname.endsWith('.bin')?'application/octet-stream':url.pathname.endsWith('.webp')?'image/webp':'image/jpeg'
   return route.fulfill({path:join(root,url.pathname.slice(1)),contentType:type})
  }
  const sheet=/^\/art\/(?:ground|ripstop|patina|plumes)\.webp$/.test(url.pathname)
  if(!sheet&&!/^\/(?:vendor\/)?[\w.-]+\.js$/.test(url.pathname))return route.abort()
  return route.fulfill({path:join(root,url.pathname.slice(1)),contentType:sheet?'image/webp':'text/javascript'})
 })
 await page.goto(origin)
 for(const name of pier?['pier']:['ground','ripstop','patina','plumes']){
  const result=await page.evaluate(async ({version,name})=>{
   const {texImage,uploadSurface}=await import('/geo.js?v='+version)
   const {WebGLRenderer}=await import('/vendor/three.module.js')
   const canvas=document.createElement('canvas'),context=canvas.getContext('webgl2')
   if(!context)throw Error('Requires native WebGL 2')
   const gl=new WebGLRenderer({canvas,context}),ext=context.getExtension('WEBGL_debug_renderer_info')
   const caps=gl.capabilities.maxTextureSize
   const clean=step=>{const code=context.getError();if(code!==context.NO_ERROR)throw Error(name+' '+step+' GL '+code)}
   clean('construction')
   const pairs=[]
   if(name==='pier'){
    const {prepare,refineField}=await import('/preparation.js?v='+version)
    const {pierSurfaces}=await import('/port.js?v='+version)
    const art=await prepare('field'),preview=art.pier
    const first={},direct={}
    pierSurfaces(first,preview)
    for(const [tile,{map:stage}] of Object.entries(first)){
     const {width,height}=stage.image
     gl.initTexture(stage)
     pairs.push({tile,stage,width,height,image:stage.image})
    }
    clean('field pack')
    await refineField(14)
    if(art.pier.width<=preview.width)throw Error('Missing pier original')
    pierSurfaces(direct,art.pier)
    for(const pair of pairs){
     if(pair.stage.image===pair.image)throw Error('Stale crop '+pair.tile)
     pair.reference=direct[pair.tile].map
     gl.initTexture(pair.reference)
     gl.initTexture(pair.stage)
     clean(pair.tile)
    }
   }else{
    const response=await fetch('/art/'+name+'.webp')
    const encoded=await response.blob(),master=new Image(),url=URL.createObjectURL(encoded)
    master.src=url
    try{await master.decode()}finally{URL.revokeObjectURL(url)}
    const {width,height}=master
    if(width!==2048||height!==(name==='patina'?1024:2048)||caps<width)throw Error('Unexpected sheet or device size')
    const reference=texImage(master)
    const stage=texImage(document.createElement('canvas'))
    gl.initTexture(reference)
    gl.initTexture(stage)
    clean('reference')
    await uploadSurface(stage,master,encoded,caps,name==='plumes')
    if(!(stage.image instanceof ImageBitmap))throw Error('Bitmap unavailable')
    const before=stage.image
    gl.initTexture(stage)
    if(stage.onUpdate||stage.image!==master||before.width!==0)throw Error('Staging image retained')
    clean('staging')
    pairs.push({stage,reference,width,height})
   }
   const framebuffer=context.createFramebuffer(),target=context.FRAMEBUFFER
   function pixels(map,i,w,h){
    const handle=gl.properties.get(map).__webglTexture,data=new Uint8Array(w*h*4)
    context.bindFramebuffer(target,framebuffer)
    context.framebufferTexture2D(target,context.COLOR_ATTACHMENT0,context.TEXTURE_2D,handle,i)
    if(context.checkFramebufferStatus(target)!==context.FRAMEBUFFER_COMPLETE)throw Error('Cannot attach level '+i)
    context.readPixels(0,0,w,h,context.RGBA,context.UNSIGNED_BYTE,data)
    context.bindFramebuffer(target,null)
    clean('readback '+i)
    return data
   }
   const results=[]
   for(const {tile,stage,reference,width,height} of pairs){
    for(const restore of [false,true]){
     if(restore){
      stage.dispose()
      stage.needsUpdate=true
      gl.initTexture(stage)
     }
     for(let i=0,w=width;w>=1;i++,w>>=1){
      const h=Math.max(1,height>>i)
      const a=pixels(reference,i,w,h),b=pixels(stage,i,w,h)
      let different=0,peak=0,energy=0,partial=0
      for(let j=0;j<a.length;j++){
       const delta=Math.abs(a[j]-b[j])
       if(delta){different++;peak=Math.max(peak,delta)}
       if((j&3)!==3)energy+=a[j]
       else if(a[j]>0&&a[j]<255)partial++
      }
      if(name==='plumes'&&i===0&&!partial)throw Error('Missing partial cloud coverage')
      results.push({tile,restore,w,h,different,peak,energy,partial})
     }
    }
    reference.dispose()
    stage.dispose()
   }
   context.deleteFramebuffer(framebuffer)
   const textures=gl.info.memory.textures
   gl.dispose()
   return {results,textures,renderer:ext?context.getParameter(ext.UNMASKED_RENDERER_WEBGL):'WebGL 2'}
  },{version,name})
  console.log(JSON.stringify({version,name,...result}))
  assert.deepEqual(errors,[])
  assert.equal(result.textures,0)
  if(pier){
   assert.equal(result.results.length,138)
   for(const tile of ['bayWall','bayEnd','traffic','pallet','shutter','drumPaint','hangar']){
    const count=['bayWall','traffic','hangar'].includes(tile)?11:9
    for(const restore of [false,true]){
     const rows=result.results.filter(r=>r.restore===restore&&r.tile===tile)
     assert.equal(rows.length,count,tile)
     assert.equal(rows.at(-1).w,1);assert.equal(rows.at(-1).h,1)
    }
   }
  }else assert.equal(result.results.length,24)
  for(const row of result.results)assert(row.energy>0&&row.different===0,JSON.stringify(row))
 }
}finally{await browser.close()}
