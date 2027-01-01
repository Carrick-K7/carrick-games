// Compare the CAD control and packed wheel under the two actual renderers.
// Results include complete histograms. Do not infer literal equality from
// the absence of shape changes. The RMG RGB field is linear UNORM16.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gzipSync,gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {master} from './mount.mjs'
import {compare} from './roundtrip.mjs'

const sha=b=>createHash('sha256').update(b).digest('hex')
const inputs=['mount.mjs','mesh-rig.mjs','mesh-codec.mjs','frame.mjs',
 '../visual/swatch-bench.mjs','../visual/swatch-run.cjs','sections.json.gz']
const hashes=inputs.map(f=>sha(read(new URL(f,import.meta.url))))
globalThis.document={createElement:()=>createCanvas(1,1),getElementById:()=>null}
const {views}=await import('./mesh-rig.mjs')
const assignments=views()
const {model}=master(),summary=compare(model)
const expected=assignments.map(row=>({row,triangles:45672,meta:[11,2,.555,.775]}))

async function collect(dir){
 const {device,metadata}=JSON.parse(read(join(dir,'shots.json')))
 assert.deepEqual(metadata,expected)
 const {w,h}=device
 const g=createCanvas(w,h).getContext('2d')
 const rows=[]
 for(let i=0;i<metadata.length;i+=2){
  const shots=metadata.slice(i,i+2).map(r=>read(join(dir,r.row.name+'.png')))
  const pixels=[]
  for(const b of shots){
   const img=await loadImage(b)
   assert.deepEqual([img.width,img.height],[w,h])
   g.clearRect(0,0,w,h)
   g.drawImage(img,0,0)
   pixels.push(g.getImageData(0,0,w,h).data)
  }
  const [a,b]=pixels
  const hist=new Uint32Array(256)
  const probes=[]
  const silhouette=[0,0]
  let contour=0,transparent=0,border=0
  // A neutral grey rim against the keyed orange wall. The stripe inside
  // every aperture is drawn before the metal so that a filled hole fails.
  const orange=(p,j)=>p[j]>p[j+1]+58&&p[j]>155
  for(let j=0;j<a.length;j+=4){
   for(let k=j;k<j+4;k++)hist[Math.abs(a[k]-b[k])]++
   const u=orange(a,j),v=orange(b,j)
   // Agreement alone is insufficient if both passes miss the wall.
   if(a[j+3]!==255||b[j+3]!==255)transparent++
   if(!u||!v){
    const x=(j/4)%w
    if(x===0||x===w-1||j<w*4||j>=a.length-w*4)border++
   }
   if(!u)silhouette[0]++
   if(!v)silhouette[1]++
   if(u!==v)contour++
  }
  const key=metadata[i].row.name
  if(key.startsWith('face')){
   const f=h*.5/Math.tan(.775/2),c=Math.cos(.03242),s=Math.sin(.03242)
   for(const node of model.nodes){
    const [x,y,z]=node.at
    const depth=(.555-z)*c-(y-.018)*s
    const u=Math.round(w/2+f*x/depth),v=Math.round(h/2-f*((y-.018)*c+(.555-z)*s)/depth)
    probes.push([u,v,...pixels.map(p=>{
     let holes=0,metal=0
     const d=Math.round(h*.041)
     for(let k=-3;k<=3;k++)for(let l=-3;l<=3;l++){
      if(orange(p,4*((v+l)*w+u+k)))holes++
      if(!orange(p,4*((v+l)*w+u+k+(node.mesh?d:Math.round(h*.138)))))metal++
     }
     return [holes,metal]
    })])
   }
  }
  rows.push({key,hash:shots.map(sha),silhouette,contour,transparent,border,probes,hist:[...hist].slice(0,hist.findLastIndex(n=>n>0)+1)})
 }
 return {device,metadata,rows}
}

export function verify(data=JSON.parse(gunzipSync(read(new URL('rig.json.gz',import.meta.url))))){
 assert.deepEqual(data.hashes,hashes)
 assert.deepEqual(data.summary,summary)
 for(const [i,capture]of [data.gpu,data.wasm].entries()){
  const {device,metadata,rows}=capture,{w,h}=device
  assert.deepEqual([w,h],i?[1280,720]:[1920,1080])
  assert(i?device.gl==='WASM':device.gl.includes('RTX 5070'))
  assert.deepEqual(expected,metadata)
  assert.equal(rows.length,8)
  let extreme=0
  for(const [j,r]of rows.entries()){
   assert.equal(r.key,metadata[j*2].row.name)
   assert.equal(r.hash.length,2)
   assert(r.hash.every(h=>/^[0-9a-f]{64}$/.test(h)))
   assert(r.hist.every(q=>Number.isSafeInteger(q)&&q>=0))
   assert.equal(r.hist.reduce((a,b)=>a+b,0),w*h*4)
   assert(r.hist.at(-1)>0&&r.hist.length<=2,r.key)
   assert.equal(r.contour,0)
   assert.equal(r.transparent,0,r.key+' transparent background')
   assert.equal(r.border,0,r.key+' silhouette touching image border')
   assert.equal(r.silhouette[0],r.silhouette[1])
   assert(r.silhouette[0]>w*h*.1&&r.silhouette[0]<w*h*.35,r.key)
   assert.equal(r.probes.length,j<2?11:0)
   for(const [u,v,a,b]of r.probes){
    assert(u>0&&u<w&&v>0&&v<h)
    assert.deepEqual(a,b)
    assert.deepEqual(a,[49,49],r.key+' at '+u+','+v)
   }
   extreme=Math.max(extreme,r.hist.length-1)
  }
  console.log(w,h,rows.length,'geometry pairs, 22 hole probes, maximum',extreme,'/ 255, matching edges, opaque backdrop')
 }
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const [gpu,cpu,output]=process.argv.slice(2)
 if(!gpu)verify()
 else{
  const data={hashes,summary,gpu:await collect(gpu),wasm:await collect(cpu)}
  verify(data)
  write(output,gzipSync(JSON.stringify(data),{level:9}),{flag:'wx'})
 }
}
