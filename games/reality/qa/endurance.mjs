// Run via tests/with-browser-lock.mjs with the single-file HTML and a path
// for the report. --smoke exercises the same controls without the long soak.
import {chromium} from 'playwright'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {biologyDay} from '../dist/sg-biology.js'
import {localNow} from '../dist/sg-dispatch.js'

const [, ,file,out,flag]=process.argv,smoke=flag==='--smoke'
assert(file?.endsWith('.html')&&out?.endsWith('.json')&&(!flag||smoke))
const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).version
const sha256=createHash('sha256').update(readFileSync(file)).digest('hex')
const browser=await chromium.launch({args:['--disable-webgl']})
const log={version,sha256,smoke,browser:browser.version(),renderer:'cpu',offline:true,
 started:new Date().toISOString(),seconds:0,switches:0,parked:[],resumed:[],memory:[],ride:[],progress:[],errors:[]}
const previous={}
const start=performance.now(),elapsed=()=>Math.round((performance.now()-start)/100)/10
function record(){
 log.seconds=elapsed()
 writeFileSync(out,JSON.stringify(log,null,1)+'\n')
}
try{
 const context=await browser.newContext({offline:true,viewport:{width:1080,height:690}})
 const page=await context.newPage()
 page.on('pageerror',e=>log.errors.push(e.message.slice(0,160)))
 page.on('crash',()=>log.errors.push('page crashed'))
 page.on('request',r=>{if(/^https?:/.test(r.url()))log.errors.push('unexpected network request')})
 const cdp=await context.newCDPSession(page)
 const game=page.frameLocator('iframe')
 const press=key=>page.keyboard.press(key)
 await page.goto(pathToFileURL(resolve(file)).href)
 assert.equal(await page.evaluate(()=>navigator.onLine),false)
 assert((await page.locator('.stamp').textContent()).includes(version))
 const state=city=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),'carrick.reality.'+city+'.1')
 async function sample(city,stage,collect=true){
  if(collect)await cdp.send('HeapProfiler.collectGarbage')
  const heap=await cdp.send('Runtime.getHeapUsage'),dom=await cdp.send('Memory.getDOMCounters')
  const row={at:elapsed(),city,stage,collected:collect,heap:heap.usedSize,buffers:heap.backingStorageSize,
   documents:dom.documents,nodes:dom.nodes,listeners:dom.jsEventListeners}
  console.log(row.at,city,stage,Math.round((row.heap+row.buffers)/1048576)+' MiB',row.documents+' docs',row.nodes+' nodes')
  log.memory.push(row);record()
  assert.deepEqual(log.errors,[])
  assert.equal(await game.locator('#retry').isVisible(),false)
 }
 async function park(city,lot,bay){
  await press('m')
  await game.locator('#openLots').click()
  await game.locator('#lotList').selectOption(lot)
  await game.locator('#bays button').nth(bay-1).click()
  await game.locator('#parkNow').click()
  const code=lot+'-0'+bay
  await game.locator('#parkHint strong').filter({hasText:code}).waitFor()
  const car=(await state(city)).car
  assert.equal(car.parked,code)
  assert(Number.isFinite(car.x+car.z+car.h))
  log.parked.push({at:elapsed(),city,code})
  previous[city]=car
 }
 async function waitUntil(target){
  while(elapsed()<target){
   await page.waitForTimeout(Math.min(30000,Math.ceil(1000*(target-elapsed()))))
   assert.deepEqual(log.errors,[])
   assert.equal(await game.locator('#retry').isVisible(),false)
   record()
  }
 }
 async function ride(){
  await press('5')
  await game.locator('#search').fill('179')
  await game.locator('#rows .row em').filter({hasText:/^179$/}).first().click()
  await game.locator('.routeAct button').filter({hasText:'搭乘'}).click()
  const since=elapsed()
  let next=0,index=-1,stops
  while(true){
   const {b}=await state('sg')
   assert(b?.auto&&b.no==='179'&&!b.paused)
   if(!stops){
    // Follow the original departure even when the trip crosses midnight.
    const day=b.departure?.day??localNow()
    const file=day<biologyDay?'coach-179.json':'coach-27111.json'
    const ref=new URL('../dist/validation/'+file,import.meta.url)
    stops=JSON.parse(readFileSync(ref)).runs[0].calls.map(c=>c.id)
    assert.equal(stops.length,day<biologyDay?24:25)
    assert.equal(stops.indexOf('27111'),day<biologyDay?-1:13)
    log.reference=file
   }
   if(index!==b.index||b.finished){
    assert(b.index===index+1||b.finished&&b.index===index)
    assert.equal(b.stopId,stops[b.index])
    log.ride.push({at:elapsed(),index:b.index,stop:b.stopId,metres:Math.round(b.at),done:b.finished})
    console.log('179',b.index+1,b.stopId,Math.round(b.at)+' m',elapsed()+' s')
    index=b.index
    record()
   }
   if(b.finished||smoke&&b.at>8)break
   if(elapsed()>=next){
    const metres=Math.round(b.at)
    log.progress.push({at:elapsed(),stop:b.stopId,metres})
    console.log('Approaching',b.stopId,metres,'m')
    await sample('sg','ride',false);next=elapsed()+120
   }
   assert(elapsed()-since<(smoke?80:3300),'The coach is no longer progressing')
   await waitUntil(elapsed()+(smoke?1:4))
  }
  if(!smoke)assert.equal(index,stops.length-1)
  await press('2')
  await game.locator('#task strong').filter({hasText:'179'}).waitFor({state:'hidden'})
 }
 const visits=smoke?5:12
 for(let i=0;i<visits;i++){
  const sg=i%2===0,city=sg?'sg':'sz',since=elapsed()
  const pick=page.locator('.choice').nth(sg?1:0)
  if(previous[city])assert((await pick.textContent()).includes(previous[city].parked))
  await pick.click();await page.locator('.start').click()
  await game.locator(sg?'#loader':'#boot').waitFor({state:'attached',timeout:50000})
  await game.locator(sg?'#loader':'#boot').waitFor({state:'hidden',timeout:90000})
  assert(await game.locator('body').evaluate(el=>el.classList.contains('cpu')))
  if(i)log.switches++
  if(previous[city]){
   const car=(await state(city)).car
   assert.equal(car.parked,previous[city].parked)
   for(const k of ['x','z','h'])assert(Math.abs(car[k]-previous[city][k])<.001)
   log.resumed.push({at:elapsed(),city,code:car.parked})
  }
  if(i===2)await ride()
  else{
   await park(city,sg?'BNL':'VAN',1)
   await press('f')
   await press('w')
   if(!smoke)await waitUntil(since+100)
   await press('k')
  }
  await park(city,sg?'WDL':'CLD',sg?2:3)
  await sample(city,'parked')
  if(!smoke&&i!==2){
   await waitUntil(since+178)
   await press('v')
   await waitUntil(Math.max(since+268,i===visits-1?5402:0))
  }
  await sample(city,'before switch',false)
  await press('m');await game.locator('#mapSwitch').click()
  await page.locator('iframe').waitFor({state:'detached'})
  await sample(city,'selector')
 }
 assert.deepEqual(log.errors,[])
 if(!smoke){
  assert(elapsed()>=5400&&log.switches>=10)
  assert.equal(log.resumed.length,visits-2)
  for(const city of ['sg','sz']){
   const usage=log.memory.filter(r=>r.stage==='parked'&&r.city===city).map(r=>r.heap+r.buffers)
   assert(usage.at(-1)<Math.max(...usage.slice(0,2))+32*1048576,city+' retained over 32 MiB across visits')
  }
 }
 log.complete=true
}catch(e){
 log.errors.push(e.message.slice(0,250));throw e
}finally{
 record();await browser.close()
}
