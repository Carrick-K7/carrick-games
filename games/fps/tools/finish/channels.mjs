// Shared offline colour and linear field helpers for Carrick FPS.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const N=1024
export const digest=a=>createHash('sha256').update(a).digest('hex')
export async function channel(root,name){
 const source=readFileSync(join(root,name+'_orm.png')),im=await loadImage(source)
 assert.deepEqual([im.width,im.height],[N,N])
 const c=createCanvas(N,N).getContext('2d')
 c.drawImage(im,0,0)
 const p=c.getImageData(0,0,N,N).data
 let sum=0,square=0
 const a=new Float32Array(N*N)
 for(let i=0;i<a.length;i++){
  const v=p[i*4+1]
  a[i]=v;sum+=v;square+=v*v
 }
 const mid=sum/a.length,std=Math.sqrt(square/a.length-mid*mid)
 assert(std>25&&std<80&&mid>48&&mid<190,name+' range')
 for(let i=0;i<a.length;i++)a[i]=(a[i]-mid)/std
 console.log(name,digest(source),mid.toFixed(2),std.toFixed(2))
 return a
}
// This neutral sheet is opaque sRGB. Use the same single-frame container as
// the field pack. The canvas encoder also writes an optional sRGB ICC chunk.
// Copy the original VP8 bitstream without a second encoding pass.
export function frame(source){
 assert.equal(source.toString('ascii',8,12),'WEBP')
 assert.equal(source.readUInt32LE(4)+8,source.length)
 let start=12
 while(start<source.length){
  const type=source.toString('ascii',start,start+4),n=source.readUInt32LE(start+4)
  if(type==='VP8 '){
   assert.equal(start+8+n,source.length)
   const raw=Buffer.concat([source.subarray(0,12),source.subarray(start)])
   raw.writeUInt32LE(raw.length-8,4)
   return raw
  }
  assert(type==='VP8X'||type==='ICCP','Unexpected WebP chunk '+type)
  if(type==='VP8X')assert.equal(source[start+8],32)
  start+=8+n+(n&1)
 }
 throw Error('Missing frame')
}
export function tile(a,n,gain){
 const bytes=Buffer.alloc(n*n/2),step=N/n
 const bins=new Set()
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  let value=0
  for(let j=0;j<step;j++)for(let i=0;i<step;i++)value+=a[(y*step+j)*N+x*step+i]
  const v=Math.max(0,Math.min(15,Math.round(7.5+gain*value/(step*step))))
  bins.add(v);bytes[(y*n+x)>>1]|=v<<((x%2)*4)
 }
 assert(bins.size>=12)
 console.log(n,bins.size,digest(bytes))
 return bytes.toString('base64')
}
