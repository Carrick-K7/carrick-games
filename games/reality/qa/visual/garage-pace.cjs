'use strict'
// Measure a stationary player at JM16 after parking through the normal picker.
// The controller timer is outside Chrome. Its scheduling gaps are observations,
// not grounds to remove any long frame from the game sample.
const assert=require('node:assert/strict')
const {readFileSync:read,writeFileSync:write}=require('node:fs')
const {join}=require('node:path')
const {gzipSync,gunzipSync}=require('node:zlib')
const {createHash}=require('node:crypto')
const route='time=day'
const order=['pair1-base','pair1-trial','pair2-trial','pair2-base','pair3-base','pair3-trial']
const fingerprint=b=>createHash('sha256').update(b).digest('hex')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function drive({ask,run,root,details,duration}){
 const nav=await ask('Page.navigate',{url:root+route})
 assert(!nav.errorText,nav.errorText)
 const start=Date.now()
 // The map picker navigates again. Ignore only the disposal of the picker
 // execution context, before the first measurement or any input.
 while(true){
  if(Date.now()-start>180000)throw Error('Singapore loading')
  await wait(250)
  try{
   const ready=await run(()=>{
    if(window.realityRecovery?.failed)throw Error('Singapore recovery')
    return location.pathname==='/reality/singapore.html'&&document.getElementById('loader')?.hidden&&document.getElementById('settings')?.offsetWidth>0
   })
   if(ready)break
  }catch(e){
   if(!/Inspected target navigated or closed|Execution context was destroyed|Cannot find context with specified id/.test(e.message))throw e
  }
 }
 async function press(key){
  const code='Key'+key.toUpperCase(),payload={key,code,windowsVirtualKeyCode:code.charCodeAt(3)}
  await ask('Input.dispatchKeyEvent',{type:'keyDown',...payload})
  await wait(85)
  await ask('Input.dispatchKeyEvent',{type:'keyUp',...payload})
  await wait(500)
 }
 await wait(1300)
 await press('k')
 await run(()=>{
  const find=id=>document.getElementById(id),lot=find('lotList')
  if(!find('lots').open||!lot?.offsetWidth)throw Error('parking not open')
  lot.value='JM16'
  lot.dispatchEvent(new Event('change',{bubbles:true}))
  if(!find('parkGate').textContent.includes('2.15 m'))throw Error('missing clearance')
  find('bays').querySelectorAll('button')[1].click()
  find('parkNow').click()
 })
 await press('f')
 await wait(5000)
 const gaps=[]
 let last=performance.now()
 const timer=setInterval(()=>{
  const now=performance.now()
  gaps.push(Math.round((now-last)*1000))
  last=now
 },20)
 try{
  const sample=await run(async seconds=>{
   const status=()=>{
    const park=document.getElementById('parkHint'),canvas=document.getElementById('city')
    const gl=canvas.getContext('webgl')||canvas.getContext('webgl2')
    const car=JSON.parse(localStorage.getItem('carrick.reality.sg.1')).car
    if(!park.textContent.includes('我的车 · L1 JM16-02'))throw Error('not on foot at the parked car')
    return {parked:car.parked,x:car.x,z:car.z,visible:document.visibilityState,
     renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
     width:canvas.width,height:canvas.height}
   }
   const before=status(),frame=()=>new Promise(requestAnimationFrame),start=await frame(),dt=[]
   let last=start
   while(last-start<seconds*1000){
    const t=await frame()
    if(t>last)dt.push(Math.round((t-last)*1000))
    last=t
   }
   return {before,after:status(),elapsed:last-start,dt}
  },duration)
  const rest=Math.round((performance.now()-last)*1000)
  if(rest>0)gaps.push(rest)
  assert.equal(sample.after.renderer,details.gl)
  console.log(JSON.stringify({route,duration,...sample,gaps}))
 }finally{clearInterval(timer)}
}
module.exports=drive

function collect(root){
 return {script:fingerprint(read(__filename)),runs:order.map(key=>{
  const file=join(root,key)
  const lines=read(file+'.log','utf8').trim().split('\n')
  assert.equal(lines.length,2)
  const [hardware,row]=lines.map(s=>JSON.parse(s))
  const server=read(file+'-server.log','utf8')
  assert(!server.includes('MISS'))
  const {variant,digest,hash}=JSON.parse(server.split('\n')[0])
  assert.equal(variant,key.split('-')[1])
  assert.equal(fingerprint(JSON.stringify(hash)),digest)
  return {key,hardware,digest,...row}
 })}
}
function audit(data,reference){
 assert.equal(data.script,fingerprint(read(__filename)))
 assert.deepEqual(data.runs.map(s=>s.key),order)
 const medians={base:[],trial:[]},slow={base:[],trial:[]}
 const sum=xs=>xs.reduce((a,b)=>a+b,0)
 const middle=xs=>xs.toSorted((a,b)=>a-b)[1]
 const round=v=>Number(v.toFixed(1))
 for(const {key,digest,hardware,route:q,duration,before,after,elapsed,dt,gaps}of data.runs){
  const side=key.split('-')[1]
  assert.equal(digest,reference.files[side].digest)
  assert.deepEqual(hardware,reference.device)
  assert.deepEqual([q,duration,before.parked,before.visible,before.width,before.height,before.renderer],
   [route,60,'JM16-02','visible',1920,1080,hardware.gl])
  assert(Number.isFinite(before.x)&&Number.isFinite(before.z))
  assert.deepEqual(before,after)
  assert.deepEqual(before,data.runs[0].before)
  assert(dt.length>0&&gaps.length>0&&[...dt,...gaps].every(t=>Number.isSafeInteger(t)&&t>0))
  assert(elapsed>=duration*1000&&Math.abs(sum(dt)/1000-elapsed)<1)
  assert(sum(gaps)/1000>=elapsed-1000)
  const sorted=dt.toSorted((a,b)=>a-b),tail=sorted.slice(-Math.ceil(dt.length*.01))
  const fps=1e6/sorted[Math.ceil(dt.length*.5)-1],low=tail.length*1e6/sum(tail)
  medians[side].push(fps)
  slow[side].push(low)
  console.log(key,dt.length,round(fps),round(low),round(sorted.at(-1)/1000),round(Math.max(...gaps)/1000))
 }
 const [base,trial]=['base','trial'].map(side=>[middle(medians[side]),middle(slow[side])])
 const retained=trial[0]>=base[0]*.95&&trial[1]>=base[1]*.90
 console.log('JM16-02',base.map(round),trial.map(round),{goal:trial[0]>=60&&trial[1]>=30,retained})
 return trial[0]>=60&&trial[1]>=30&&retained
}
if(require.main===module){
 const [folder,out,paired='interchange']=process.argv.slice(2)
 assert(/^[a-z-]+$/.test(paired))
 const get=name=>JSON.parse(gunzipSync(read(join(__dirname,name+'.json.gz'))))
 const data=folder?collect(folder):get(paired+'-garage')
 const passed=audit(data,get('../materials/'+paired))
 if(folder&&out)write(out,gzipSync(JSON.stringify(data),{level:9}),{flag:'wx'})
 if(!passed)process.exitCode=1
}
