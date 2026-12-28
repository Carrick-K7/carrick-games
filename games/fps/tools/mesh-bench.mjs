// Offline CPU cost of the shipping browser decoder. Never time file I/O.
// Use the same Chrome and checkout-relative route for each version.
import {chromium} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const root=fileURLToPath(new URL('../dist/',import.meta.url))
const origin='https://decode.test'
const version=(await readFile(join(root,'../VERSION'),'utf8')).trim()
const browser=await chromium.launch({executablePath:process.env.FPS_CHROME||undefined,
 args:['--disable-background-networking','--mute-audio']})
try{
 const page=await browser.newPage({serviceWorkers:'block'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url())
  if(url.origin!==origin)return route.abort()
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>FPS mesh decode</title>'})
  if(!/^\/(vendor\/|art\/)?[\w.-]+\.(js|bin)$/.test(url.pathname))return route.abort()
  return route.fulfill({path:join(root,url.pathname.slice(1)),contentType:url.pathname.endsWith('.js')?'text/javascript':'application/octet-stream'})
 })
 await page.goto(origin)
 const groups=await page.evaluate(async()=>{
  const {decodeModels}=await import('/collection.js')
  const samples={}
  for(const [name,files] of Object.entries({
   start:['field-kit','field-gear','field-units'],
   operator:['recon'],vehicles:['atlas','flight'],equipment:['arms','addons'],rifle:['portrait14']
  })){
   const inputs=await Promise.all(files.map(file=>fetch('/art/'+file+'.bin').then(r=>r.arrayBuffer())))
   const times=[]
   let layouts
   for(let pass=0;pass<17;pass++){
    const start=performance.now(),result=[]
    for(const data of inputs)result.push(await decodeModels(data))
    const delta=performance.now()-start
    let vertices=0,indices=0,models=0
    for(const archive of result)for(const rows of Object.values(archive)){
     models++
     for(const {g} of rows){
      vertices+=g.attributes.position.count
      indices+=g.index.count
      g.dispose()
     }
    }
    const layout=[models,vertices,indices]
    if(layouts&&String(layouts)!==String(layout))throw Error('Unstable layout on '+name)
    layouts=layout
    if(pass>=2)times.push(delta)
    await new Promise(resolve=>setTimeout(resolve,0))
   }
   const sorted=[...times].sort((a,b)=>a-b)
   samples[name]={files,bytes:inputs.reduce((a,b)=>a+b.byteLength,0),layouts,
    median:sorted[7],max:sorted.at(-1),runs:times}
  }
  return samples
 })
 assert.deepEqual(errors,[])
 console.log(JSON.stringify({version,browser:browser.version(),groups},null,1))
}finally{await browser.close()}
