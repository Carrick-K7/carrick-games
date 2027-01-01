import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.module.js'
import {Raster} from '../dist/raster.js?v=2.22.63'

// A panorama with alternating bright and dark strips makes even a single
// repeated source row obvious. Exercise both field and full-size textures.
const prior=globalThis.document
try{
 globalThis.document={createElement:()=>createCanvas(1,1)}
 for(const scale of [1,4]){
  const sky=createCanvas(2048/scale,768/scale),c=sky.getContext('2d')
  for(let x=0;x<sky.width;x+=8){
   c.fillStyle=x%16?'#88aacc':'#102030'
   c.fillRect(x,0,8,sky.height)
  }
  const art={sky,ground:createCanvas(8,8),plate:createCanvas(8,8)}
  const view=new Raster(createCanvas(1,1),art)
  const w=432,h=240,camera=new T.PerspectiveCamera(66,w/h,.1,600)
  view.setSize(w,h)
  view.f=camera.projectionMatrix.elements[5]*h*.5
  camera.position.y=1.65
  const draw=(pitch,yaw,roll)=>{
   camera.rotation.set(pitch*Math.PI/180,yaw,roll,'YXZ')
   view.groundDepth(camera)
   view.backdrop(camera)
   return view.buf
  }
  // Above the panorama (the central strip), turning must not
  // drag the pattern of the very last texture row through the sky.
  for(const roll of [0,-.12,.12]){
   const up=draw(63,-.08,roll).slice(0,w*16)
   const turned=draw(63,1.73,roll)
   for(let y=0;y<16;y++)for(let x=w/4;x<3*w/4;x++){
    const i=y*w+x
    assert.equal(turned[i],up[i])
    assert.equal(up[i]>>>24,255)
   }
  }
  const skyOnly=draw(63,0,0)
  // Preserve an atmospheric gradient beyond the photograph and the image
  // itself lower down. Never overwrite previously rasterized geometry.
  const at=y=>skyOnly[y*w+w/2]
  assert.notEqual(at(0),at(118))
  assert(new Set(skyOnly.slice(-w)).size>=2)
  view.buf[4]=0xff123456;view.z[4]=.875
  view.backdrop(camera)
  assert.equal(view.buf[4],0xff123456)
  assert.equal(view.z[4],.875)
  const same=new Raster(createCanvas(1,1),art)
  assert.equal(same.sky,view.sky)
  assert.equal(c.getImageData(2,0,1,1).data[0],16)
 }
}finally{
 if(prior===undefined)delete globalThis.document
 else globalThis.document=prior
}
console.log('Sky extends above the panorama with depth, yaw and texture cache preserved.')
