import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {Interface,chart} from '../dist/hud.js?v=2.22.65'
import {Round} from '../dist/sim.js?v=2.22.65'
import {roofs} from '../dist/roofs.js?v=2.22.65'

globalThis.Path2D=Path2D
const view={project:()=>[0,0,false]}
const field=new Interface(createCanvas(1,1),false)
const c=field.c,{rect,fillRect,createLinearGradient,getTransform}=c
const maps=[],panels=[]
let plate
const device=(m,[x,y,w,h])=>[m.e+m.a*x,m.f+m.d*y,m.e+m.a*(x+w),m.f+m.d*(y+h)]
c.rect=function(...box){
 if(box[2]>100&&box[3]>100)maps.push([getTransform.call(this),box])
 rect.apply(this,box)
}
c.createLinearGradient=function(...args){
 const g=createLinearGradient.apply(this,args)
 if(args[0]===-228){
  assert.deepEqual(args,[-228,0,0,0])
  plate=g
 }
 return g
}
c.fillRect=function(...box){
 if(this.fillStyle===plate)panels.push([getTransform.call(this),box])
 fillRect.apply(this,box)
}
let edges=0
function check([transform,box],original){
 const expected=device(transform,original)
 for(const [i,actual] of device(transform,box).entries()){
  assert(Math.abs(actual-Math.round(expected[i]))<.001)
  assert(Math.abs(actual-expected[i])<=.501)
  edges++
 }
}
const modes=[0,1,2,3].map(format=>new Round({format,seed:157,kit:14}))
for(const [width,height,dpr,touch] of [
 [2560,1440,1,false],[1330,820,1,false],[1365,768,1.25,false],
 [1024,640,1.5,false],[509,874,2,false],[932,430,2,true],[390,844,3,true]
]){
 Object.assign(globalThis,{innerWidth:width,innerHeight:height,devicePixelRatio:dpr})
 field.touch=touch
 for(const r of modes)for(const climbing of [false,true]){
  maps.length=panels.length=0
  r.p.climb=climbing?{ladder:roofs[0].ladder,blend:1}:null
  const before=[r.time,r.p.x,r.p.z,r.p.yaw]
  field.draw(r,view,16,{})
  assert.deepEqual([r.time,r.p.x,r.p.z,r.p.yaw],before)
  assert.equal(panels.length,1)
  assert.equal(maps.length,touch?0:1)
  if(!touch){
   const m=maps[0][0],factor=m.a/Math.min(1.5,dpr),side=width/factor<770?130:180
   check(maps[0],[30,height/factor-31-side,side,side])
  }
  const top=climbing?0:-76
  check(panels[0],[-228,top,228,(r.format===2?26:0)-top])
  r.p.climb=null
 }
}
// A transformed full-size map and a legacy canvas must keep their input bounds.
for(const kind of ['full','rotated','legacy']){
 maps.length=0
 c.save()
 c.setTransform(1.25,0,0,1.25,13.3,2.7)
 if(kind==='rotated')c.rotate(.4)
 if(kind==='legacy')c.getTransform=undefined
 const box=[3.5,7.1,184.5,181.7]
 chart(c,modes[0],...box,kind==='full')
 assert.deepEqual(maps[0][1],box)
 c.restore()
}
assert.equal(edges,384)
console.log('HUD panel edges in physical pixels',edges,'across 4 modes, desktop, touch, climbing and fractional DPR')
