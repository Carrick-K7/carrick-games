'use strict'
// Disposable local CDP target. Only the rig server serves this path.
const {mkdirSync,writeFileSync}=require('node:fs')
const {join}=require('node:path')
module.exports=async function swatches({ask,run,root,details}){
 const output=process.argv[4]
 if(!output)throw Error('Pass an unused output directory')
 const page=new URL('/qa/visual/swatch.html',root).href
 const {errorText}=await ask('Page.navigate',{url:page})
 if(errorText)throw Error(errorText)
 for(let i=0;i<100;i++){
  await new Promise(resolve=>setTimeout(resolve,100))
  if(await run(page=>location.href===page&&document.readyState==='complete',page))break
  if(i===99)throw Error('Rig page unavailable')
 }
 const rows=await run(async assembly=>{
  const {makeRig,views}=await import(assembly?'../production/mesh-rig.mjs':'./swatch.mjs')
  globalThis.paint=await makeRig(1920,1080)
  return views()
 },process.argv[5]==='--mesh')
 mkdirSync(output)
 const metadata=[]
 for(const row of rows){
  const {base64,triangles,meta,renderer,err,w,h}=await run(row=>{
   const {view,triangles,meta,software}=globalThis.paint(row)
   if(software)throw Error('Missing WebGL')
   const gl=view.getContext('webgl')
   return {base64:view.toDataURL().split(',')[1],triangles,meta,w:view.width,h:view.height,
    renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),err:gl.getError()}
  },row)
  if(err||renderer!==details.gl||w!==1920||h!==1080)throw Error('Unexpected GPU or size')
  writeFileSync(join(output,row.name+'.png'),Buffer.from(base64,'base64'),{flag:'wx'})
  metadata.push({row,triangles,meta})
 }
 writeFileSync(join(output,'shots.json'),JSON.stringify({device:details,metadata}),{flag:'wx'})
 console.log(metadata.length,'material shots')
}
