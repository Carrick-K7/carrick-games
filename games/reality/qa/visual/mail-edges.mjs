// Fixed cross-sections in millimetres, local to a 324 x 162 mm door.
// Each station samples the bright bevel, front face and adjacent return.
// These coordinates are independent of the CAD triangulation.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {projection} from './lobby-frame.mjs'
import {cameras} from './cameras.mjs'

const profiles=[
 ['hood',-124,124, [57,18],[53.5,19],[60,12.5]],
 ['frameTop',-124,-40, [-16.1,4.4],[-18,5],[-19.9,4.4]],
 ['frameBottom',-124,-40, [-44.1,4.4],[-46,5],[-47.9,4.4]]
]
export function inspectEdges(sample){
 return profiles.map(([name,start,end,...section])=>{
  const rows=[]
  for(let x=start;x<=end;x++){
   rows.push(section.map(([y,z])=>sample(x,y,z)))
  }
  return {name,rows}
 })
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [png,jpg]=process.argv.slice(2)
 assert(png&&jpg,'Pass the original WebGL 4x PNG and WASM JPEG folders')
 const {createCanvas,loadImage}=await import('@napi-rs/canvas')
 for(const [ext,name,folder]of [['png','display',png],['jpg','images',jpg]]){
  const file=new URL('./geometry-'+name+'.json.gz',import.meta.url)
  const {proofs}=JSON.parse(gunzipSync(readFileSync(file)))
  const {hashes,w,h}=proofs[ext]
  const g=createCanvas(w,h).getContext('2d')
  for(const id of ['macro0','macro2']){
   const data=readFileSync(join(folder,id+'.'+ext))
   assert.equal(createHash('sha256').update(data).digest('hex'),hashes.find(row=>row[0]===id)[2])
   const image=await loadImage(data)
   assert.deepEqual([image.width,image.height],[w,h])
   g.drawImage(image,0,0)
   const pixels=g.getImageData(0,0,w,h).data
   const project=projection(w,h,cameras('mail')[id])
   const lines=inspectEdges((x,y,z)=>{
    // Sixth row, leftmost door. Read a single pixel at the projected centre.
    const [u,v]=project(-1.213+z/1000,1.572+y/1000,-.5435-x/1000).map(Math.floor)
    assert(u>=0&&u<w&&v>=0&&v<h)
    const i=4*(v*w+u)
    assert.equal(pixels[i+3],255)
    return Math.round(.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2])
   })
   for(const {name,rows}of lines){
    const delta=rows.map(([lit,front,back])=>lit-Math.max(front,back))
    let good=0,run=0,longest=0
    for(const d of delta){
     if(d>=12){good++;run=0}
     else longest=Math.max(longest,++run)
    }
    console.log(ext,id,name,good,'of',rows.length,'min contrast',Math.min(...delta),'max gap',longest)
    assert(good>=.95*rows.length&&longest<=2,id+' '+name+' interrupted highlight')
   }
  }
 }
}
