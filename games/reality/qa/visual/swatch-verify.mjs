// Retain the actual central colour probes as well as whole-image digests.
// All sample positions follow the camera and the nominal object centres.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {join} from 'node:path'

globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {shapes,views,distances,catalogue}=await import('./swatch.mjs')
const sha=x=>createHash('sha256').update(x).digest('hex')
const source=sha(read(new URL('swatch.mjs',import.meta.url)))
const [gpu,cpu,out,revision]=process.argv.slice(2)
// A scene is tied to the exact renderer and material bytes it used. Later
// game editions can still inspect a historical receipt without rewriting it.
const dependencies=['geo.js','render.js','render.wasm','sg-lift-art.js','sg-interior.js',
 'paint.js','geodata.js','sg-slab.js','sg-brushed.js','sg-tailor-art.js']
const inputs=()=>Object.fromEntries(dependencies.map(f=>[f,sha(read(new URL('../../dist/'+f,import.meta.url)))]))
const rows=views()
assert.deepEqual(distances,[.5,1,3,10,30,100])
assert.deepEqual(shapes,['sphere','face','barrel','block','ramp'])
assert.deepEqual(catalogue,['tile','plaster','steel','brass','walnut','twill','mat','glass'])
assert.equal(rows.length,42)
function probes({d,cam},w,h){
 const f=h*.5/Math.tan(cam[6]*.5)
 const targets=[]
 for(const [i,shape]of shapes.entries()){
  const x=(i-2)*1.08-cam[0]
  if(d!==3&&x!==0)continue
  const z=d+[.383,0,.383,.41,.383][i],y=.392-cam[1]-(i===4?.1915:0)
  const a=cam[4],depth=z*Math.cos(a)-y*Math.sin(a)
  const u=w*.5+x*f/depth,v=h*.5-(y*Math.cos(a)+z*Math.sin(a))*f/depth
  const r=Math.max(1,.087*f/depth)
  const xy=[]
  for(let j=0;j<16;j++)for(let k=0;k<16;k++){
   const l=Math.floor(u+(k-7.5)*r/8),t=Math.floor(v+(j-7.5)*r/8)
   assert(l>=0&&l<w&&t>=0&&t<h)
   xy.push((w*t+l)*4)
  }
  targets.push({shape,xy})
 }
 return targets
}
async function collect(folder){
 const {device,metadata}=JSON.parse(read(join(folder,'shots.json')))
 assert.deepEqual(metadata.map(m=>m.row),rows)
 const {w,h}=device,ctx=createCanvas(w,h).getContext('2d')
 const images=[]
 for(const row of rows){
  const bytes=read(join(folder,row.name+'.png')),image=await loadImage(bytes)
  assert.deepEqual([image.width,image.height],[w,h])
  ctx.clearRect(0,0,w,h);ctx.drawImage(image,0,0)
  const pixels=ctx.getImageData(0,0,w,h).data
  const samples=probes(row,w,h).map(({shape,xy})=>{
   const rgb=Buffer.alloc(xy.length*3)
   for(const [i,k]of xy.entries()){
    assert.equal(pixels[k+3],255,row.name+' '+shape)
    for(let c=0;c<3;c++)rgb[i*3+c]=pixels[k+c]
   }
   return {shape,rgb:rgb.toString('base64')}
  })
  images.push({sha:sha(bytes),samples})
 }
 return {device,metadata,images}
}
const q=gpu?{source,revision,inputs:inputs(),gpu:await collect(gpu),cpu:await collect(cpu)}:
 JSON.parse(gunzipSync(read(new URL('swatch.json.gz',import.meta.url))))
assert.match(q.revision,/^[a-f0-9]{40}$/)
assert.deepEqual(Object.keys(q.inputs),dependencies)
for(const digest of Object.values(q.inputs))assert.match(digest,/^[a-f0-9]{64}$/)
if(process.env.REALITY_SWATCH_REPLAY==='1')assert.deepEqual(inputs(),q.inputs)
assert.equal(q.source,source)
assert(q.gpu.device.gl.includes('RTX 5070'))
assert.equal(q.cpu.device.gl,'WASM')
assert.deepEqual(q.gpu.metadata,q.cpu.metadata)
const output=[]
function verify(label,w,h){
 const {device,metadata,images}=q[label]
 assert.deepEqual([device.w,device.h],[w,h])
 assert.deepEqual(metadata.map(m=>m.row),rows)
 assert.equal(images.length,rows.length)
 const samples=[]
 const fixtures=new Map()
 for(const [i,row]of rows.entries()){
  const {triangles,meta}=metadata[i]
  assert.equal(triangles,6256)
  assert(meta[0]>=128&&meta[1]>=64&&meta[2]>=4&&meta[4])
  const {sha:sum,samples:values}=images[i]
  assert(/^[a-f0-9]{64}$/.test(sum))
  assert.deepEqual(values.map(m=>m.shape),probes(row,w,h).map(m=>m.shape))
  if(row.light===0)fixtures.set(row.name.slice(0,-1),sum)
  else assert.notEqual(fixtures.get(row.name.slice(0,-1)),sum,row.name)
  for(const {shape,rgb}of values){
   const raw=Buffer.from(rgb,'base64')
   assert.equal(raw.length,16*16*3)
   const mean=[0,0,0]
   let clipping=0
   for(let j=0;j<raw.length;j+=3){
    for(let c=0;c<3;c++)mean[c]+=raw[j+c]/256
    const level=(54*raw[j]+183*raw[j+1]+19*raw[j+2])/256
    if(level<1||level>254)clipping++
   }
   assert(clipping<=3,label+' '+row.name+' '+shape+' '+clipping)
   samples.push({id:row.name+'/'+shape,mean})
  }
 }
 console.log(label,images.length,'frames,',samples.length,'swatches',device.gl)
 return samples
}
const a=verify('gpu',1920,1080),b=verify('cpu',1280,720)
assert.deepEqual([a.length,b.length],[106,106])
for(const [i,{id,mean}]of a.entries()){
 assert.equal(id,b[i].id)
 const delta=Math.max(...mean.map((v,c)=>Math.abs(v-b[i].mean[c])))
 output.push({id,delta})
}
const worst=(ids)=>output.filter(v=>ids(v.id)).sort((a,b)=>b.delta-a.delta)[0]
const common=worst(id=>id.includes('-row-3-')&&!id.startsWith('glass-'))
const glass=worst(id=>id.startsWith('glass-'))
const detail=worst(id=>!id.includes('-row-'))
console.log('Maximum channel mean differences at 3 m for opaque, glass and at both detail distances',common,glass,detail)
assert(common.delta<12&&glass.delta<22&&detail.delta<12)
if(out)write(out,gzipSync(JSON.stringify(q),{level:9}),{flag:'wx'})
