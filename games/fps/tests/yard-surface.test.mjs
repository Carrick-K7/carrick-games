import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.core.js'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {yardField,tide,waterfront,berth} from '../dist/harbor-water.js?v=2.22.36'
import {linePaint,yardLines,apronTrim,roadRepairs} from '../dist/port.js?v=2.22.36'
import {yardSample} from '../dist/raster.js?v=2.22.36'
import {Pack} from '../dist/geo.js?v=2.22.36'
import {roofs} from '../dist/roofs.js?v=2.22.36'
import {makePort} from '../dist/world.js?v=2.22.36'
import {halls} from '../dist/layout.js?v=2.22.36'
import {variation} from '../tools/finish/inspect.mjs'
import {quayViews} from '../tools/study-views.mjs'
globalThis.document={createElement:()=>createCanvas(1,1)}

const boxes=makePort(),{stripes,drains}=yardLines(boxes)
const blocked=[...halls,...roofs.map(({x,z})=>({x,z,w:16,d:16})),
 ...boxes.filter(b=>!b.y&&['depot','tank','customs'].includes(b.type))]
assert.equal(stripes.length,359)
assert.equal(drains.length,23)
const rows=[...stripes,...drains.map(v=>({...v,w:.62,d:1.56}))]
assert.equal(new Set(rows.map(({x,z,w,d})=>[x,z,w,d].join())).size,rows.length)
let checks=0
for(const {x,z,w,d} of rows)for(const b of blocked){
 const dx=Math.abs(x-b.x)-(w+b.w)*.5,dz=Math.abs(z-b.z)-(d+b.d)*.5
 assert(Math.max(dx,dz)>.31999,'stripe or drain crosses structure at '+x+','+z)
 checks++
}
const road=createCanvas(896,1872).getContext('2d')
road.fillStyle='#fff'
road.fillRect(0,0,896,1872)
road.scale(4,4);road.translate(112,234)
roadRepairs(road)
for(const {x,z,w,d} of blocked.slice(0,6)){
 const u=(x-w*.5+112)*4,v=(z-d*.5+234)*4
 const patch=road.getImageData(u,v,w*4,d*4).data
 assert(patch.every(x=>x===255))
}
assert(road.getImageData(457,1001,1,1).data[0]<243)
const grates=new Pack(),guides=new Pack()
apronTrim(grates,guides,boxes)
assert.equal(grates.bins.get('flat').parts.length,24*drains.length)
const lines=guides.bins.get('yardPaint')
assert.equal(lines.parts.length,stripes.length)
assert.equal(lines.indices,6*stripes.length)
for(const {matrix,g} of lines.parts){
 const v=new T.Vector3().fromBufferAttribute(g.attributes.normal,0).transformDirection(matrix)
 assert(v.y>.999)
}
const paint=linePaint()
assert(paint.alphaTest>0&&!paint.transparent)
const mask=paint.map.image.getContext('2d').getImageData(0,0,512,512).data
let holes=0
for(let i=3;i<mask.length;i+=4){
 assert(mask[i]===0||mask[i]===255)
 if(mask[i]===0)holes++
}
assert(holes>512*512*.05&&holes<512*512*.136)
const a=yardField(),data=a.image.data
assert.equal(a.colorSpace,T.NoColorSpace)
assert.equal(a.wrapS,T.RepeatWrapping)
assert.equal(a.wrapT,T.RepeatWrapping)
assert(a.generateMipmaps&&a.minFilter===T.LinearMipmapLinearFilter)
assert.deepEqual([a.image.width,a.image.height,data.length],[128,128,65536])
for(let i=0;i<4;i++){
 const r=variation(data,128,128,i)
 assert(r.seamU<r.du*1.24&&r.seamV<r.dv*1.24)
 if(i<2)assert(r.mean===128&&r.sd>16&&r.sd<36&&!r.clipped)
 else assert(r.sd>34&&r.sd<61)
 // Signed UVs, both tile directions and the half-texel offset on CPU.
 for(let x=0;x<128;x++)for(let z=0;z<128;z++){
  const u=(x+.5)/128,v=(z+.5)/128
  assert.equal(yardSample(data,u-3,v+5,i),data[(x+(z<<7))*4+i]/255)
 }
}
const ground=await loadImage(new URL('../dist/art/ground.webp',import.meta.url))
assert.deepEqual([ground.width,ground.height],[2048,2048])
const ctx=createCanvas(2048,2048).getContext('2d')
ctx.drawImage(ground,0,0)
const g=variation(ctx.getImageData(0,0,2048,2048).data,2048,2048)
assert(g.mean>79&&g.mean<92&&g.sd>8&&g.sd<15&&!g.clipped)
assert(g.seamU<g.du*1.18&&g.seamV<g.dv*1.18)
let pools=0
for(let j=0;j<400;j++)for(let i=0;i<400;i++){
 const x=(i-200)*.25,z=(j-200)*.25
 const fill=.68*yardSample(data,x/13.5,z/18.7)+.32*yardSample(data,(.88*z-.47*x)/5.73,(.47*z+.88*x)/5.73)
 if(fill>.64)pools++
}
assert(pools>160000*.11&&pools<160000*.24)
const water=tide(null,a)
assert.equal(water.material.uniforms.ripple.value,a)
assert.equal(water.position.y,-1)
assert.equal(water.userData.front,waterfront)
for(let j=0;j<waterfront.lots;j++)assert(berth(j).x-11>waterfront.edge)
assert.equal(new Set(quayViews().map(o=>o.name)).size,64)
console.log(checks,'footprint checks,',holes,'eroded texels,',pools,'wet samples of 160000')
