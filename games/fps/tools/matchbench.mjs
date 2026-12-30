// Run through tests/with-browser-lock.mjs, after generating match-tapes.mjs.
// The test hook exists only in the loopback response. No production hooks,
// external URLs, saved games or manually advanced browser time.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile,writeFile} from 'node:fs/promises'
import {extname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {chromium} from '@playwright/test'
import {fieldLoad} from './field-load.mjs'

const args=process.argv.slice(2)
const full=args.includes('--full'),team=args.includes('--team=1')?1:0,software=args.includes('cpu')
const weak=args.includes('--opening'),slow=weak||args.includes('--slow')
assert(!slow||!software&&!full,'The slow-load probe uses WebGL and live input')
const uhd=args.includes('--4k')
assert(!uhd||!software&&!slow,'Use --4k with a WebGL match replay')
const viewport=uhd?{width:3840,height:2160}:{width:2560,height:1440}
const modes=(args.find(a=>a.startsWith('--modes='))?.slice(8)??(full?'0,1,2,3':'0,3,apc')).split(',')
assert(modes.every(id=>(full?['0','1','2','3']:['0','3','apc']).includes(id))&&(full||!team))
const directory=fileURLToPath(new URL('../../../.ci/fps-matches/',import.meta.url))
const root=fileURLToPath(new URL('../dist/',import.meta.url))
const hook=`
;window.probe={startup:{compact,opening,startMs},get view(){return view},get round(){return round},get mode(){return mode},
 get step(){return position},play:(cfg,frames)=>play(new Tape(cfg,frames))}
`
const types={'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css',
 '.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.webp':'image/webp','.svg':'image/svg+xml',
 '.mp3':'audio/mpeg','.jpg':'image/jpeg','.png':'image/png'}
const files=new Map()
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1')
  if(!url.pathname.startsWith('/fps/'))throw Error()
  const path=url.pathname.slice(5)||'index.html'
  const file=resolve(root,path)
  if(!file.startsWith(root)||path.split('/').some(part=>part.startsWith('.')))throw Error()
  const ext=extname(file),zip=['.js','.html','.css','.svg'].includes(ext)
  if(!files.has(file)){
   let raw=await readFile(file)
   if(path==='app.js')raw=Buffer.concat([raw,Buffer.from(hook)])
   files.set(file,zip?gzipSync(raw,{level:5}):raw)
  }
  const bytes=files.get(file)
  res.setHeader('Content-Type',types[ext]||'application/octet-stream')
  if(zip)res.setHeader('Content-Encoding','gzip')
  res.setHeader('Content-Length',bytes.length)
  res.end(bytes)
 }catch{res.writeHead(404);res.end()}
})

async function record({cfg,frames}){
 const start=performance.now(),events=[],rows=[],banners=[]
 // Browser-only instrumentation. Separate the time between two frames
 // from time spent drawing, focus loss and main-thread scheduling.
 const long=[],focus=[],slowFrames=[]
 const supported=PerformanceObserver.supportedEntryTypes
 for(const type of ['longtask','long-animation-frame'])if(supported.includes(type)){
  const observer=new PerformanceObserver(batch=>{
   for(const e of batch.getEntries())long.push({
    type,t:e.startTime,ms:e.duration,blocked:e.blockingDuration,
    scripts:e.scripts?.map(s=>[s.sourceURL.split('/').at(-1),s.sourceFunctionName,s.startTime,s.duration,s.pauseDuration])
   })
  })
  observer.observe({type})
 }
 const attention=e=>focus.push([performance.now(),e.type,document.hidden])
 document.addEventListener('visibilitychange',attention)
 for(const key of ['blur','focus'])window.addEventListener(key,attention)
 const banner=document.querySelector('#verdict')
 new MutationObserver(()=>{
  if(probe.round?.over)banners.push([performance.now(),banner.hidden,banner.dataset.result,probe.round.time])
 }).observe(banner,{attributeFilter:['hidden']})
 await probe.play(cfg,frames)
 const when=performance.now(),v=probe.view,r=probe.round
 if(!v||probe.mode!=='fight'||document.querySelector('#loading').hidden===false)throw Error('Failed to enter match')
 const canvas=document.querySelector('#view'),initial=[canvas.width,canvas.height],draw=v.draw.bind(v),event=r.event
 const buffers=[]
 const track=new Set(['switch','landed','respawn','death','boom','release','deploy','vehicleHit','hurt','end'])
 r.event=(kind,e)=>{
  if(track.has(kind))events.push([probe.step,kind,!!e?.destroyed])
  event(kind,e)
 }
 let last=when
 v.draw=(state,dt)=>{
  const t=performance.now()
  draw(state,dt)
  const cost=performance.now()-t
  // Check the internal render target on every frame. A 4K viewport
  // alone would not detect a smaller canvas scaled up by the browser.
  const previous=buffers.at(-1)
  if(!previous||previous.width!==canvas.width||previous.height!==canvas.height)
   buffers.push({step:probe.step,width:canvas.width,height:canvas.height})
  if(t-last>50)slowFrames.push({step:probe.step,from:last,until:t,priorDraw:rows.at(-1)?.[2],draw:cost})
  let nearby=0
  for(const a of r.units)if(a.i&&a.hp>0&&Math.hypot(a.x-r.p.x,a.z-r.p.z)<20)nearby++
  rows.push([probe.step,t-last,cost,v.soft?null:v.drawCount,v.soft?null:v.triangles,v.diagnostics?.gpuMs??-1,
   canvas.width,canvas.height,nearby,r.p.deaths,r.visualKit,r.p.hp,r.p.x,r.p.z])
  last=t
 }
 window.readReport=()=>({
  ms:when-start,when,events,rows,banners,focus,long,slowFrames,screen:[innerWidth,innerHeight],quality:v.cfg.quality,
  initial,buffers,pixels:[canvas.width,canvas.height],soft:v.soft,gpu:v.soft?'CPU':v.diagnostics.device,
  outcome:{shots:r.shots,kills:r.p.kills,deaths:r.p.deaths,units:r.units.length,steps:probe.step},
  result:[+!!r.over,+!!r.win,+!!r.draw,r.scores,r.phase,r.tickets,r.p.captures,
   r.p.deaths,r.p.kills,r.p.assists,r.shots,r.p.x,r.p.z,r.time,r.boxes.filter(b=>b.dead).length],
  played:JSON.parse(localStorage.getItem('breakwater-career-v1'))?.played||0,
  resources:performance.getEntriesByType('resource').map(e=>[e.name.split('/').at(-1),e.startTime,e.responseEnd,e.encodedBodySize])
 })
 return Math.round(when-start)
}
function reportFrames(rows){
 if(!rows.length)return null
 const ms=rows.map(row=>row[1]).sort((a,b)=>a-b)
 const avg=i=>rows.reduce((sum,row)=>sum+row[i],0)/rows.length
 const round=n=>Math.round(n*10)/10
 return {frames:rows.length,fps:round(1000/avg(1)),p95:round(ms[Math.ceil(ms.length*.95)-1]),
  slow:ms.filter(v=>v>50).length,over100:ms.filter(v=>v>100).length,over500:ms.filter(v=>v>500).length,
  p99:round(ms[Math.ceil(ms.length*.99)-1]),max:round(ms.at(-1)),calls:software?null:Math.round(avg(3)),tris:software?null:Math.round(avg(4))}
}

async function measure(browser,url,id){
 const name=(full?'long'+team:'tape')+id
 const prefix=directory+name+(software?'-cpu':uhd?'-gpu-4k':'-gpu')
 const tape=JSON.parse(await readFile(directory+name+'.json','utf8'))
 const p=await browser.newPage({viewport,deviceScaleFactor:1})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,220))})
 try{
  await p.addInitScript(settings=>{
   localStorage.setItem('breakwater-settings-v1',JSON.stringify(settings))
   performance.setResourceTimingBufferSize(1200)
  },{format:tape.cfg.format,team,kit:14,secondary:9,quality:software?1:2,mute:true,music:0,volume:0,fps:1})
  const landing=await p.goto(url)
  assert.equal(landing.status(),200)
  // A deferred import may still be resolving after the document loads.
  // Start the replay from the same ready lobby that a player can use.
  await p.waitForFunction(()=>window.probe?.mode==='home'&&document.getElementById('startup').hidden)
  const ready=await p.evaluate(record,tape)
  console.log(name,ready,'ms to field')
  const progress=full&&setInterval(()=>{
   p.evaluate(()=>probe.step).then(i=>console.log(name,i,'/',tape.frames.length,'steps'),()=>{})
  },60000)
  try{
   await p.waitForFunction(()=>probe.mode==='end',null,{timeout:165000+tape.frames.length*42})
  }finally{
   if(progress)clearInterval(progress)
  }
  if(full){
   // The result begins at zero opacity. Sample after both the shade and
   // the headline have entered, before the three-second hold finishes.
   await p.waitForFunction(()=>{
    const banner=document.querySelector('#verdict'),title=banner.querySelector('strong')
    return !banner.hidden&&Number(getComputedStyle(banner).opacity)>.99&&
     Number(getComputedStyle(title).opacity)>.99&&title.getBoundingClientRect().width>0
   },null,{timeout:3000})
   const result=tape.result[2]?'平局':tape.result[1]?'胜利':'失败'
   assert.equal(await p.locator('#verdict strong').textContent(),result)
   assert(await p.locator('#matchBar').isHidden())
   assert(await p.locator('#observe').isHidden())
   if(tape.cfg.format){
    const score=(await p.locator('#verdict span').textContent()).match(/[0-9]+/g)
    assert.deepEqual(score.map(Number),[tape.result[3][team],tape.result[3][1-team]])
   }
   await p.screenshot({path:prefix+'-verdict.jpg',quality:92})
   await p.waitForSelector('.afterActions button[data-do="again"]',{timeout:12000})
   await p.waitForFunction(()=>Number(getComputedStyle(document.querySelector('#dialogBody')).opacity)>.99)
   const [minutes,seconds]=(await p.locator('.operation time').textContent()).split(':').map(Number)
   assert.equal(minutes*60+seconds,Math.floor(tape.frames.length/60))
   const score=await p.locator(tape.cfg.format?'.teamScore b':'.sectorScore b').allTextContents()
   if(tape.cfg.format)assert.deepEqual(score.map(Number),[tape.result[3][team],tape.result[3][1-team]])
   else assert.equal(parseInt(score[0],10),tape.result[4])
   await p.screenshot({path:prefix+'-end.jpg',quality:92})
  }
  const report=await p.evaluate(()=>readReport())
  report.browser=browser.version()
  const {rows,outcome,result,events,banners}=report
  const windowAt=(k,length)=>rows.filter(row=>events.some(([i,event])=>event===k&&row[0]>=i&&row[0]<i+length))
  // A weapon change is requested before the rig in the player's hands
  // actually changes. Keep both half-second windows for comparison.
  const visibleSteps=[]
  for(let i=1;i<rows.length;i++)if(rows[i][10]!==rows[i-1][10])visibleSteps.push(rows[i][0])
  report.metrics={
   all:reportFrames(rows),near:reportFrames(rows.filter(a=>a[8]>4)),
   swap:reportFrames(windowAt('switch',30)),respawn:reportFrames(windowAt('respawn',90)),
   visibleSwap:reportFrames(rows.filter(r=>visibleSteps.some(i=>r[0]>=i&&r[0]<i+30))),
   blast:reportFrames(windowAt('boom',12)),cargo:reportFrames(windowAt('landed',30)),
   armor:reportFrames(windowAt('vehicleHit',45))
  }
  await writeFile(prefix+'.json',JSON.stringify(report))
  console.log(name,report.gpu,report.pixels,JSON.stringify(report.metrics),outcome)
  assert.deepEqual(errors,[])
  assert.equal(report.soft,software)
  if(uhd){
   const size=[viewport.width,viewport.height]
   assert.deepEqual(report.screen,size)
   assert.deepEqual(report.pixels,size)
   assert.equal(report.buffers.length,1,JSON.stringify(report.buffers))
   assert.deepEqual([report.buffers[0].width,report.buffers[0].height],size)
  }
  if(id==='apc')assert.deepEqual(events.filter(e=>e[1]==='vehicleHit').map(e=>e[2]),[false,true])
  assert.equal(report.played,0)
  assert.equal(outcome.steps,tape.frames.length)
  assert(rows.length&&rows.every(row=>row.slice(0,3).every(Number.isFinite)))
  if(full){
   const [first,last]=banners
   assert.equal(banners.length,2)
   assert(!first[1]&&last[1]&&last[0]-first[0]>=2990&&last[3]===first[3])
   assert.equal(first[2],result[2]?'draw':result[1]?'victory':'loss')
   assert.deepEqual(result.slice(0,11),tape.result.slice(0,11))
   for(const i of [11,12,13])assert(Math.abs(result[i]-tape.result[i])<.001)
   assert.equal(result[14],tape.result[14])
   console.log('Frozen',Math.round(last[0]-first[0]),'ms',first[2])
  }
 }finally{await p.close()}
}

let browser
try{
 await new Promise((ok,fail)=>server.once('error',fail).listen(Number(process.env.CG_PREVIEW_PORT||0),'127.0.0.1',ok))
 browser=await chromium.launch({executablePath:process.env.FPS_CHROME||undefined,headless:true,
  args:['--disable-background-networking','--window-size='+viewport.width+','+viewport.height,'--mute-audio',
   ...software?['--disable-webgl']:['--enable-gpu','--disable-software-rasterizer','--enable-webgl',
    ...process.platform==='win32'?['--use-angle=d3d11']:[]]]})
 console.log('Browser',browser.version(),software?'CPU':'WebGL 2')
 const url='http://127.0.0.1:'+server.address().port+'/fps/'
 if(slow)await fieldLoad(browser,url,directory+(weak?'opening':'slow'),weak)
 else for(const mode of modes)await measure(browser,url,mode)
}finally{
 await browser?.close()
 server.close()
}
