import assert from 'node:assert/strict'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
const root=process.argv[2]
const photos=['legacy','fixed','cad'].map(group=>{
 const dir=join(root,group)
 const shots=JSON.parse(readFileSync(join(dir,'cameras.json')))
 return {dir,shots}
})
const width=1280,height=720
const g=createCanvas(width,height).getContext('2d')
async function read({dir,shots},i){
 const {sha256,...camera}=shots[i]
 const png=readFileSync(join(dir,camera.id+'.png'))
 assert.equal(createHash('sha256').update(png).digest('hex'),sha256)
 const frame=await loadImage(png)
 assert.equal(frame.width,width);assert.equal(frame.height,height)
 g.drawImage(frame,0,0)
 return {camera,data:g.getImageData(0,0,width,height).data}
}
function difference(a,b){
 assert.deepEqual(a.camera,b.camera)
 let count=0
 for(let i=0;i<a.data.length;i+=4){
  if(Math.max(Math.abs(a.data[i]-b.data[i]),Math.abs(a.data[i+1]-b.data[i+1]),Math.abs(a.data[i+2]-b.data[i+2]))>12)count++
 }
 return count
}
for(const {shots} of photos)assert.equal(shots.length,12)
console.log('View, distance (m), fixed vs legacy (pixels), CAD vs fixed (pixels)')
for(let i=0;i<photos[0].shots.length;i++){
 const base=await read(photos[0],i),post=await read(photos[1],i),cad=await read(photos[2],i)
 if(base.camera.id.startsWith('22521-'))assert.deepEqual(post.data,cad.data)
 console.log(base.camera.id,base.camera.distance.toFixed(2),difference(base,post),difference(post,cad))
}
