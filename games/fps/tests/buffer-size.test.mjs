import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {Display} from '../dist/render.js?v=2.22.55'
import {backingScale,displayLimits,createResolutionController} from '../dist/resolution-controller.js?v=2.22.55'

const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:key=>key===1?[8192,7680]:8192}
const full=displayLimits({getContext:()=>gl,capabilities:{maxTextureSize:16384}})
assert.deepEqual(full,{w:8192,h:7680})
assert.equal(displayLimits({}),undefined)
assert.deepEqual(displayLimits({getContext:()=>gl,capabilities:{maxTextureSize:2048}}),{w:2048,h:2048})
const captures=[],rig=Object.assign(Object.create(Display.prototype),{
 cfg:{quality:2},soft:false,limit:full,gl:{shadowMap:{},setSize:(...args)=>captures.push(args)},
 resolution:createResolutionController(),cam:new T.PerspectiveCamera(),lens:new T.PerspectiveCamera()
})
const resize=(width,height,dpr,expect)=>{
 Object.assign(globalThis,{innerWidth:width,innerHeight:height,devicePixelRatio:dpr})
 rig.resize()
 const n=captures.length
 rig.resize()
 assert.equal(captures.length,n)
 assert.deepEqual(captures.at(-1),[...expect,false])
 assert.equal(rig.cam.aspect,Math.max(1,width)/Math.max(1,height))
 assert.equal(rig.lens.aspect,rig.cam.aspect)
 assert.equal(rig.lens.fov,rig.cam.aspect<1?73:59)
}
resize(1920,1080,1,[2419,1361])
resize(1920,1080,2,[3840,2160])
resize(1920,1080,1.5,[2880,1620])
resize(2560,1440,1,[2560,1440])
resize(3840,2160,1,[3840,2160])
resize(7680,4320,1,[3840,2160])
resize(390,844,3,[1170,2532])
resize(844,390,3,[2532,1170])
resize(0,0,3,[3,3])
rig.limit={w:2048,h:2048}
resize(3840,2160,1,[2048,1152])
rig.limit=undefined
resize(3840,2160,1,[2560,1440])
rig.limit=full
rig.cfg.quality=1
resize(2560,1440,2,[1794,1009])
resize(390,844,3,[642,1388])
rig.cfg.quality=0
resize(390,844,3,[265,574])
let pairs=0
for(const quality of [0,1,2])for(const w of [360,844,1280,1920,2560,3440,3840,7680]){
 for(const h of [390,810,1080,1440,2160,4320])for(const dpr of [.8,1,1.25,1.5,2,3,4]){
  const d=[.68,.94,1.26][quality]
  const s=backingScale(w,h,dpr,quality,false,d,full)
  assert(s>0&&w*s<=full.w+1e-6&&h*s<=full.h+1e-6)
  assert(w*h*s*s<=(quality===2?3840*2160:1810000)+1e-6)
  const soft=backingScale(w,h,dpr,quality,true,d,null)
  assert.equal(soft,backingScale(w,h,1,quality,true,d,null))
  assert(soft<=1&&w*soft<=[560,920,1152][quality]+1e-7)
  pairs++
 }
}
console.log(pairs,'paired pixel budgets. Checked viewport limits, CSS projection, rotation, DPR-only changes and stable render targets.')
