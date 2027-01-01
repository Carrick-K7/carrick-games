import assert from 'node:assert/strict'
import {makePort,trace} from '../dist/world.js'
import {convert,targetContrast} from '../tools/visibility-study.mjs'
import {targetViews} from '../tools/review-views.mjs'

const black=new Uint8ClampedArray([0,0,0,255,1,1,1,255])
const white=new Uint8ClampedArray([255,255,255,255,0,0,0,255])
const grey=new Uint8ClampedArray([11,11,11,117,135,135,135,255])
const red=new Uint8ClampedArray([255,0,0,135])
for(const mode of ['grey','rgb','protan','deutan','tritan']){
 for(const source of [black,white,grey])assert.deepEqual(convert(mode,source),source)
}
assert.deepEqual([...convert('grey',red)],[127,127,127,135])
assert.deepEqual([...convert('protan',red)],[109,95,0,135])
assert.deepEqual([...convert('deutan',red)],[163,144,0,135])
assert.deepEqual([...convert('tritan',red)],[255,0,15,135])
const gone=targetContrast([black,white],[white,white])
assert.equal(gone.pixels,1)
for(const [a,b] of Object.values(gone.channels)){
 assert.deepEqual(a,{clear:1,energy:255})
 assert.deepEqual(b,{clear:0,energy:0})
}
assert.throws(()=>targetContrast([black,white],[red,red]))
assert.throws(()=>targetContrast([white,white],[black,black]))
const views=targetViews(),boxes=makePort()
assert.equal(views.length,48)
assert.equal(new Set(views.map(v=>v.name)).size,48)
for(let i=0;i<views.length;i+=2){
 const {name,action,...a}=views[i]
 const {name:next,action:state,...b}=views[i+1]
 assert.equal(next,'pair-'+name.slice(6))
 assert.equal(action,'')
 assert.equal(state,'line')
 assert.deepEqual(a,b)
 const [x,z,u,w,tilt]=a.pose,depth=Math.hypot(x-u,z-w)
 assert(depth===35||depth===54)
 const length=depth/Math.cos(tilt),hit={}
 trace(boxes,x,1.61,z,(u-x)/length,Math.sin(tilt),(w-z)/length,length,hit)
 assert(!hit.box,name+' blocked')
}
console.log('24 target/empty pairs on two open approaches, five colour transforms and union visibility.')
