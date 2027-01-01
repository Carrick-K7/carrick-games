import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.core.js'
import {Raster} from '../dist/raster.js?v=2.22.59'
import {Pack} from '../dist/geo.js?v=2.22.59'
import {customize,pickAttachment} from '../dist/attachments.js?v=2.22.59'
import {makePort,trace} from '../dist/world.js?v=2.22.59'
import {coast} from '../dist/harbour.js?v=2.22.59'
import {roofAt,roofFloor} from '../dist/roofs.js?v=2.22.59'
import {horizonViews} from '../tools/study-views.mjs'
import {structureStudy} from '../tools/structure-study.mjs'

const boxes=makePort(),views=horizonViews()
assert.equal(new Set(views.map(q=>q.name)).size,24)
for(const {name,pose:[x,z,a,b,p,y],zoom,gun,optic} of views){
 assert(Math.abs(x)<coast.x&&Math.abs(z)<coast.z,name)
 if(y)assert.equal(roofFloor(roofAt(x,z),x,z),y)
 if(optic)assert.equal(customize(gun,pickAttachment(gun,0,1,optic)).zoom,zoom)
 else assert.equal(zoom,1)
 const d=Math.hypot(a-x,b-z)/Math.cos(p),target={}
 trace(boxes,x,y+1.615,z,(a-x)/d,Math.sin(p),(b-z)/d,d,target)
 assert(!target.box,name+' blocked')
}

// A 24 cm feature across the water must come back through an 8x sight
// even though it is too small for this unaided view.
const gl=new Raster(createCanvas(1,1),null)
gl.setSize(512,288)
const camera=new T.PerspectiveCamera(66,512/288,.065,450)
function visible(size,d,zoom){
 const pack=new Pack()
 pack.box(0,0,-d,size,size,size,0xda9042)
 const mesh=pack.build({flat:new T.MeshBasicMaterial({vertexColors:true})})
 camera.zoom=zoom
 camera.updateProjectionMatrix()
 gl.buf.fill(0);gl.clearDepth();gl.render(mesh,camera)
 return gl.buf.reduce((n,p)=>n+Number(!!p),0)
}
assert.equal(visible(.24,161,1),0)
assert(visible(.24,161,8)>=4)
assert(visible(17,330,1)>68)
assert.equal(visible(10,481,8),0)
const {cuts}=structureStudy({all:true,software:true,spot:true})
assert.equal(cuts.length,60)
assert(cuts.every(v=>v.drawn>0&&v.outside===0))
console.log(views.length,'unobstructed sightlines,',cuts.length,'software profiles')
