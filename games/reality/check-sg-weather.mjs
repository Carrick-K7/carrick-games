import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {campusDay} from './qa/campus-day.mjs'
import {biologyDay} from './dist/sg-biology.js'
import {rainOptions,weather,signLight,validRain} from './dist/sg-weather.js'
import {runningLights,stepWipers,wiperState} from './dist/sg-wipers.js'
import {garages,sitePoint} from './dist/sg-garages.js'
import {world} from './dist/sg-boon.js'
import {acoustics} from './dist/sg-acoustics.js'

globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const {precipitation,spaceAt}=await import('./dist/sg-atmosphere.js')
const {materials,clearTones}=await import('./dist/render.js')
const render=await import('./dist/render.js')
const db=campusDay(masks,biologyDay)
const street={x:-14648.08,z:566.82,elev:.073}
const [x,z]=world(2.5,8)
assert.equal(spaceAt(street),'street')
assert.equal(spaceAt({x,z,y:1.67}),'hall')
assert.equal(spaceAt({x:-3749,z:-9610,elev:-5.2}),'hall')
const g=id=>({...sitePoint(garages[id],2,46),garage:{id},elev:garages[id].height+.073})
assert.equal(spaceAt(g('PGL')),'garage')
assert.equal(spaceAt({...g('PGL'),mall:true,y:1.67}),'hall')
assert.equal(spaceAt(g('W57')),'garage')
assert.equal(spaceAt(g('BAY')),'street')
const w=db.roads.find(w=>w.tunnel&&w.deck&&w.deck.some(s=>s[6]<-4&&s[7]<-4&&s[5]>5)&&db.names[w[4]]==='Kallang-Paya Lebar Expressway')
const [,a,b,u,v,len,lo,hi]=w.deck.find(s=>s[6]<-4&&s[7]<-4&&s[5]>5)
const bore={x:a+u*len/2,z:b+v*len/2,elev:(lo+hi)*.5+.073}
assert.equal(spaceAt(bore),'tunnel')
assert.equal(spaceAt({...bore,elev:3.9}),'street')
const times=Object.values(acoustics).map(r=>r.first)
assert.equal(new Set(times).size,4)
for(const r of Object.values(acoustics))assert(r.first>0&&r.first<r.late&&r.decay<1&&r.send>0)
const sign={x:0,z:-45,h:0},cam=[0,1.64,0,0,0,2]
assert.equal(signLight(sign,[0,2,0,0,0,0],false),1)
assert(signLight(sign,cam,true)>signLight(sign,cam,false)+.25)
assert(signLight(sign,cam,true)>signLight({...sign,x:48},cam,true)+.22)
assert(signLight(sign,cam,true)>signLight({...sign,z:-230},cam,true)+.19)
for(const v of [undefined,null,1,NaN,'heavy',-1])assert.equal(validRain(v),0)
const c={...street,spec:'e200'}
const samples=[]
for(const value of [rainOptions.light,rainOptions.heavy,0]){
 precipitation(value)
 assert.equal(weather.rain,value)
 const prior=wiperState(c)?.cycles||0
 for(let i=0;i<300;i++)stepWipers(c,1/60)
 samples.push(wiperState(c).cycles-prior)
 assert.equal(!!runningLights(c),!!value)
 if(value)render.tones.forEach((tone,i)=>{
  assert(tone.fogK>clearTones[i].fogK&&tone.shade<clearTones[i].shade)
  assert(tone.wet&&tone.overcast>0&&tone.overcast<1)
 })
}
assert(samples[0]>0&&samples[1]>samples[0]&&samples[2]<=1)
assert.equal(wiperState(c).wet,0)
assert.equal(render.tones,clearTones)
assert(runningLights({...c,dusk:true})&&runningLights({...c,night:true})&&runningLights(bore))
assert(materials.length>0)
console.log('SG exposure, 4 spaces, vertical KPE split, reflective signs, dry reset and 5 s wiper counts',samples)
