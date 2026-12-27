import assert from 'node:assert/strict'
import {linkage,bladeAt,runningLights,stepWipers,sweptAt,wiperMode,wiperState} from './dist/sg-wipers.js'
import {weather} from './dist/sg-weather.js'

for(const c of [{},{rain:0},{studio:true,night:true},{elev:.072}]){
 assert(!runningLights(c))
 assert.equal(wiperMode(c),0)
}
for(const c of [{rain:.1},{night:true},{dusk:true},{elev:-5.1}])assert(runningLights(c))
weather.rain=1
assert(runningLights({}))
assert(!runningLights({rain:0}))
weather.rain=0

for(const dt of [1/12,1/30,1/60,.028,.413]){
 for(const [mode,rain,cycles] of [[0,0,0],[0,.11,3],[0,.5,6],[0,1,11],[1,0,6],[2,0,11],[3,1,0]]){
  const c={rain,wipers:mode}
  for(let t=0;t<10;t+=dt)stepWipers(c,Math.min(dt,10-t))
  const s=wiperState(c)
  assert.equal(s.cycles,cycles,'cycle count at dt='+dt+', mode='+mode+', rain='+rain)
  assert(s.sweep>=0&&s.sweep<=1)
  if(s.turn){
   // Switching off mid-stroke must neither freeze nor snap a blade.
   const current=s.sweep
   c.wipers=3
   stepWipers(c,.001)
   assert(Math.abs(s.sweep-current)<.004)
   stepWipers(c,2)
   assert.equal(s.sweep,0)
   assert.equal(s.power,0)
  }
  assert.deepEqual(Object.keys(c),['rain','wipers'])
 }
}
const samples=[]
// Sample the driver's horizontal sightline on the sloping screen. A
// measurement on the glass is longer than the vertical rise in the cab.
for(const [id,bus,w,rise,run,x,eye] of [['bus',true,1.232,1.274,.028,.644,.546],
 ['Wright / A22',true,1.207,1.274,.028,.644,.546],
 ['taxi',false,.815,.552,.725,.387,.362],['e200',false,.879,.564,.820,.408,.315],
 ['carrera',false,.865,.516,.747,.371,.292],['jazz',false,.8015,.566,.854,.374,.315]]){
 const h=Math.hypot(rise,run),y=eye*h/rise
 const p=linkage(bus,w,h)
 let count=0,clean=0
 for(let i=0;i<=100;i++){
  const phase=.005*i,sweep=(1-Math.cos(2*Math.PI*phase))*.5
  for(const side of [0,1]){
   const blade=bladeAt(p,side,sweep)
   for(const r of [.02,.5,.99]){
    const u=blade.x+(blade.X-blade.x)*r,v=blade.y+(blade.Y-blade.y)*r
    const taper=bus||id==='taxi'?.91:.837
    assert(Math.abs(u)<w*(1-(1-taper)*v/h)&&v>=0&&v<h,id+' blade beyond windshield')
    const t=sweptAt(p,u,v,side)
    if(i>0&&i<100)assert(t!=null&&Math.abs(phase-t)<1e-7,id+' water mask detached from blade')
   }
  }
 }
 assert(sweptAt(p,x,y)!=null,id+' driver sight line missed')
 assert.equal(sweptAt(p,w-.01,h-.01),null)
 for(let i=-20;i<=20;i++)for(let k=-10;k<=10;k++){
  const u=x+i*w*.012,v=y+k*h*.01
  count++
  if(sweptAt(p,u,v)!=null)clean++
 }
 samples.push({id,clean,count})
 assert.equal(clean,count,id+' missed part of the window in front of the driver')
}
console.log('Dashboard wiper geometry, park stroke and cadence',samples)
