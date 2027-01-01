// Offline review of production rack, score portraits and catalog in Chrome.
// Use tests/with-browser-lock.mjs. No rendering hooks, save files or external
// hosts. This records the real canvas and optionally the surrounding layout.
import {chromium} from '@playwright/test'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join,extname} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {equipment,blades} from '../dist/loadout.js'
import {sockets,variantsFor} from '../dist/attachments.js'
import {inspectionBuilds,inspectionKits} from './review-views.mjs'

const [label,...args]=process.argv.slice(2)
assert(/^[a-zA-Z0-9][a-zA-Z0-9_-]+$/.test(label||''),'Specify a new name for this capture')
const option=(name,def)=>args.find(a=>a.startsWith('--'+name+'='))?.split('=').at(-1)??def
const [width,height]=option('screen','1600x900').split('x').map(Number)
assert(width>=320&&width<=4096&&height>=360&&height<=2560)
const scale=Number(option('scale','1'))
assert([1,1.25,1.5,2,3].includes(scale))
const kind=option('page','rack')
assert(['rack','catalog','bench','scores','matrix','orbit'].includes(kind))
const orbit=kind==='orbit',gallery=kind==='catalog'||orbit,select=option('only','')
const show=select?select.split(',').map(Number):gallery?Array.from({length:equipment.length+3},(_,i)=>i):
 kind==='rack'?equipment:equipment.filter(id=>!blades.includes(id))
const root=fileURLToPath(new URL('../dist/',import.meta.url))
const version=(await readFile(new URL('../VERSION',import.meta.url),'utf8')).trim()
const directory=fileURLToPath(new URL('../../../.ci/fps-study/',import.meta.url))
const out=join(directory,label)
await mkdir(directory,{recursive:true})
await mkdir(out)
const origin='http://127.0.0.1:'+Number(process.env.CG_PREVIEW_PORT||47329)
const mime={'.js':'text/javascript','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png',
 '.html':'text/html','.css':'text/css','.woff':'font/woff','.woff2':'font/woff2','.mp3':'audio/mpeg','.svg':'image/svg+xml','.json':'application/json'}
const browser=await chromium.launch({executablePath:process.env.FPS_CHROME||undefined,headless:true,
 // Repeated readback can cause a GPU-to-CPU switch halfway through
 // an orbit and change the rounding of translucent contact shadows.
 // Keep one 2D backend for the entire offline capture, including reset.
 args:['--disable-background-networking','--mute-audio','--disable-webgl','--disable-accelerated-2d-canvas']})
try{
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:scale,serviceWorkers:'block',reducedMotion:'reduce'})
 const errors=[],frames=[],files=new Set()
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,350))})
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url())
  if(url.origin!==origin)return route.abort()
  const name=url.pathname==='/'?'index.html':url.pathname.slice(1)
  if(!/^(?:art\/|vendor\/)?[\w.-]+\.[a-z0-9]+$/.test(name))return route.abort()
  files.add(name)
  await route.fulfill({path:join(root,name),contentType:mime[extname(name)]||'application/octet-stream'})
 })
 await page.goto(origin+(gallery?'/#models':'/#armory/m4a1'),{waitUntil:'domcontentloaded'})
 const selector=gallery?'#orbit':'#kitStage'
 const kits=kind==='matrix'?inspectionKits():null
 const click=async selector=>page.locator(selector).first().evaluate(button=>button.click())
 await page.waitForSelector(gallery?'[data-pick="0"][aria-pressed=true]':'#kitStage[title]',{timeout:60000})
 // Fetch the same detail assets a user would get by paging through the list.
 // Keep the study independent of debounce and the order in which files arrive.
 await page.evaluate(async({show,version,gallery})=>{
  const load=name=>import('./'+name+'.js?v='+version)
  const [{prepare,detailFor,refinePreview},{equipment}]=await Promise.all([load('preparation'),load('loadout')])
  const subjects=gallery?show.map(i=>i<3?['recon','atlas','flight'][i]:equipment[i-3]):show
  const ids=subjects.filter(Number.isInteger)
  await prepare(gallery?'catalog':'rack',ids)
  for(const id of subjects){
   await detailFor(id)
   await refinePreview(id,()=>true,()=>{})
  }
  await document.fonts.ready
 },{show,version,gallery})
 const frame=async(name,target=selector)=>{
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const {image,...stats}=await page.locator(target).evaluate(canvas=>{
   const w=canvas.width,h=canvas.height,c=canvas.getContext('2d')
   const {data}=c.getImageData(0,0,w,h)
   let xmin=w,xmax=-1,ymin=h,ymax=-1,count=0,light=0,black=0,white=0
   for(let i=0;i<w*h;i++)if(data[4*i+3]>=128){
    const x=i%w,y=i/w|0
    const l=data[4*i]*.2126+data[4*i+1]*.7152+data[4*i+2]*.0722
    xmin=Math.min(xmin,x);xmax=Math.max(xmax,x)
    ymin=Math.min(ymin,y);ymax=Math.max(ymax,y)
    count++;light+=l;white+=l>245;black+=l<18
   }
   return {image:canvas.toDataURL(),w,h,count,light:light/count,white,black,
    detail:canvas.dataset.detail,margins:[xmin,ymin,w-xmax-1,h-ymax-1]}
  })
  assert(stats.count>500,name+' missing model')
  const payload=Buffer.from(image.split(',')[1],'base64')
  frames.push({name,...stats,hash:createHash('sha256').update(payload).digest('hex')})
  if(!args.includes('--stats'))await writeFile(join(out,name+'.png'),payload)
  if(args.includes('--layout'))await page.screenshot({animations:'disabled',path:join(out,name+'-page.png')})
 }
 for(const id of show){
  if(gallery){
   if(orbit){
    // Stop automatic breathing and bolt cycling in the selection task, before
    // either can advance by a frame. Use the real keyboard handler to orbit.
    const pick=page.locator('[data-pick="'+id+'"]')
    await pick.evaluate(button=>{
     button.click()
     document.querySelector('[data-toggle][aria-label="暂停动作"]')?.click()
    })
    assert.equal(await pick.getAttribute('aria-pressed'),'true')
    assert.equal(await page.locator('[data-toggle]').getAttribute('aria-label'),'播放动作')
    const step=steps=>page.locator(selector).evaluate((canvas,steps)=>{
     for(let i=0;i<(steps||1);i++){
      const key=steps?'ArrowRight':'0'
      const event=new KeyboardEvent('keydown',{key,cancelable:true,bubbles:true})
      if(canvas.dispatchEvent(event))throw Error('Orbit key ignored')
     }
    },steps)
    await frame('item-'+id)
    const first=frames.at(-1)
    first.steps=0
    let last=0
    for(const steps of [9,18,28]){
     await step(steps-last)
     await frame('orbit-'+id+'-'+steps)
     frames.at(-1).steps=steps
     last=steps
    }
    assert.equal(new Set(frames.slice(-4).map(r=>r.hash)).size,4,'Missing azimuth for '+id)
    await step(0)
    await frame('reset-'+id)
    assert.equal(frames.at(-1).hash,first.hash,'Orbit did not reset for '+id)
   }else{
    await click('[data-pick="'+id+'"]')
    await frame('item-'+id)
   }
   await click('[data-step="2"]')
   await frame('detail-'+id)
   continue
  }
  await click('.pick[data-do="kit'+id+'"]')
  await page.waitForSelector('.rack[data-model="'+id+'"] #kitStage[title]')
  if(kind==='rack'){
   await frame('arm-'+id)
   continue
  }
  await click('[data-upgrade]')
  if(kits){
   for(const {kind:preset,mask,parts} of inspectionBuilds(id,kits.get(id))){
    // Select the same four real configurations as the field views.
    // Drive only the visible workflow. Checking the selected part on
    // every card catches a stale preview or leaked choice on a new gun.
    await click('[data-fit="clear"]')
    for(const [bit,key] of parts){
     const slot='[data-mod="'+bit+'"]'
     if(await page.locator(slot).getAttribute('data-piece')===key)continue
     await click(slot)
     await click('[data-rail="'+bit+'"] [data-piece="'+key+'"]')
     await click('[data-apply]')
    }
    const active=await page.locator('[data-mod]').evaluateAll(list=>
     list.map(b=>[+b.dataset.mod,b.dataset.piece]))
    const base=variantsFor(id,1).find(v=>v.code===0).key
    assert.deepEqual(active,sockets[id].map(({bit})=>
     [bit,parts.find(p=>p[0]===bit)?.[1]??(bit===1?base:'')]))
    await click('[data-back]')
    await frame('inspect-'+id+'-'+preset)
    const row=frames.at(-1)
    assert.equal(row.detail,'studio')
    row.mask=mask
    row.parts=active
    if(preset!=='kit')await click('[data-upgrade]')
   }
   continue
  }
  await click('[data-fit="fill"]')
  await frame('build-'+id)
  for(const {bit} of sockets[id]){
   await click('[data-mod="'+bit+'"]')
   if(kind==='bench')await frame('socket-'+id+'-'+bit)
   else{
    await click('.compareFit [data-performance]')
    await frame('score-'+id+'-'+bit,'dialog.performance canvas')
    await click('dialog.performance [data-dismiss]')
   }
   await click('[data-back]')
  }
  await click('[data-back]')
 }
 const report={label,kind,version,width,height,scale,browser:browser.version(),files:[...files].sort(),errors,frames}
 assert.deepEqual(errors,[])
 assert(!files.has('vendor/three.module.js'))
 await writeFile(join(out,'capture.json'),JSON.stringify(report,null,2)+'\n')
 console.log(label,version,frames.length,'studio stills')
}finally{await browser.close()}
