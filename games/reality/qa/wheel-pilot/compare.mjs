// Input is two sets of unscaled views from views.mjs. Keep the full image
// for the pixel comparison. Contact sheets are additional review copies.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createCanvas,loadImage} from '@napi-rs/canvas'
const [before,after,output]=process.argv.slice(2).map(x=>resolve(x))
mkdirSync(output,{recursive:true})
const w=1280,h=720,photo=createCanvas(w*2,h),ctx=photo.getContext('2d')
const summary={}
for(const id of ['platform','boarding','night','bus','rim','roll','left','right','other-side','cab','rear','B9TL']){
 for(const [k,folder] of [before,after].entries()){
  const image=await loadImage(folder+'/'+id+'.png')
  assert.equal(image.width,w)
  assert.equal(image.height,h)
  ctx.drawImage(image,k*w,0)
 }
 const pixels=x=>new Uint32Array(ctx.getImageData(x,0,w,h).data.buffer)
 const a=pixels(0),b=pixels(w)
 let count=0,x0=w,x1=0,y0=h,y1=0
 for(let i=0;i<a.length;i++)if(a[i]!==b[i]){
  const x=i%w,y=Math.floor(i/w)
  count++
  x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
 }
 const control=['cab','rear','B9TL'].includes(id)
 if(control)assert.equal(count,0,id)
 else{
  assert(count>0,id)
  writeFileSync(output+'/'+id+'.png',photo.toBuffer('image/png'))
 }
 summary[id]={count,box:count?[x0,y0,x1,y1]:null}
}
console.log(summary)
writeFileSync(output+'/delta.json',JSON.stringify(summary,null,1)+'\n')
