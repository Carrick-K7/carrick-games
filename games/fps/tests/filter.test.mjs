import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.module.js'
import {Raster} from '../dist/raster.js?v=2.22.14'

// The four texels around the wrap seam have distinct green levels. Exercise
// the actual software draw path on both sides and across repeated tiles.
const prior=globalThis.document
try{
 globalThis.document={createElement:()=>createCanvas(1,1)}
 const image=createCanvas(512,512),ctx=image.getContext('2d')
 for(const [x,y,g] of [[511,511,0],[0,511,64],[511,0,128],[0,0,192]]){
  ctx.fillStyle='rgb(0,'+g+',0)'
  ctx.fillRect(x,y,1,1)
 }
 const raster=new Raster(createCanvas(1,1),null)
 raster.setSize(64,64)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.01,10)
 camera.position.z=1
 const geometry=new T.PlaneGeometry(1,1)
 scene.add(new T.Mesh(geometry,new T.MeshBasicMaterial({map:new T.Texture(image)})))
 const uv=geometry.attributes.uv
 for(const tile of [-512,0,512])for(const x of [0,1,7,16,31])for(const y of [0,13,31]){
  // Mid-bin positions avoid ambiguity from float32 UV quantization.
  const u=(tile-1+(x+.5)/32)/511,v=1-(tile-1+(y+.5)/32)/511
  for(let i=0;i<uv.count;i++)uv.setXY(i,u,v)
  raster.buf.fill(0);raster.clearDepth()
  raster.render(scene,camera)
  const green=(raster.buf[31*64+32]>>>8)&255
  assert.equal(green,Math.floor((x*2+y*4)*1.04),[tile,x,y].join('/'))
 }
}finally{
 if(prior===undefined)delete globalThis.document
 else globalThis.document=prior
}
console.log('Filtered materials preserve 1/32 texel interpolation across signed UV seams.')
