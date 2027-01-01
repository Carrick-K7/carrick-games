import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolveObjectURL} from 'node:buffer'
import {gunzipSync} from 'node:zlib'
import {loadImage} from '@napi-rs/canvas'
import {compactStart,slowStart,prepare,refineField} from '../dist/preparation.js?v=2.22.63'
import {cues} from '../dist/cues.js?v=2.22.63'
import {pieces} from '../dist/score.js?v=2.22.63'
import {fieldCues} from '../dist/field-cues.js?v=2.22.63'
import {texImage} from '../dist/geo.js?v=2.22.63'
import {Display} from '../dist/render.js?v=2.22.63'
import {fullMask} from '../dist/attachments.js?v=2.22.63'
import {equipment} from '../dist/loadout.js?v=2.22.63'
import {viewmodel,rover,helicopter} from '../dist/models.js?v=2.22.63'
import {MeshStandardMaterial} from '../dist/vendor/three.module.js'
import {restoreGeometry} from '../dist/collection.js?v=2.22.63'
import {header,packMeshes} from '../tools/packing.mjs'
import {loadArt} from '../tools/framebench.cjs'

assert(!compactStart(350))
assert(!compactStart(250,{downlink:10,effectiveType:'4g'}))
assert(compactStart(1100,{downlink:10,effectiveType:'4g'}))
assert(compactStart(1100))
assert(!compactStart(1100,{downlink:30,effectiveType:'4g'}))
assert(compactStart(4300,{downlink:30,effectiveType:'4g'}))
assert(compactStart(4300))
assert(compactStart(400,{saveData:true}))
assert(compactStart(400,{downlink:3.5}))
assert(compactStart(400,{effectiveType:'3g'}))

assert(!slowStart(950,{downlink:10,effectiveType:'4g'}))
assert(!slowStart(4100,{saveData:true,effectiveType:'2g'}))
assert(slowStart(420,{effectiveType:'3g'}))
assert(slowStart(1600,{downlink:1.5}))
assert(slowStart(3200))

const read=file=>readFileSync(new URL('../dist/art/'+file,import.meta.url))
function skyLevel(file){
 const data=read(file),offset=data.readUInt32LE(0)+4
 const [[key,count]]=JSON.parse(data.subarray(4,offset))
 assert.equal(key,'sky')
 return data.subarray(offset,offset+count)
}
const sky=skyLevel('field-surfaces.bin')
assert(sky.equals(skyLevel('field-mips.bin')))
const cover=read('lobby.webp')
assert.equal((await loadImage(cover)).width,896)
assert(cover.length<read('carrick-fps.webp').length/6)

// Coordinate and index predictors must survive signed wrap-around and
// continue at record boundaries, including padded and high-bit values.
{
 const meta=header([['fixture','left','gear',3,3,0],['fixture','right','gear',3,3,0]])
 const block=n=>{
  const data=Buffer.alloc(60)
  for(let i=0;i<24;i++)data.writeUInt16LE([0,32768,32767,65535,4095,256][(i+n)%6],i*2)
  for(let i=0;i<3;i++)data.writeUInt32LE([0,0xffffffff,0x80000000][(i+n)%3],48+i*4)
  return data
 }
 const source=Buffer.concat([meta,block(0),block(1)])
 const bytes=Uint8Array.from(gunzipSync(packMeshes([source])))
 assert.equal(bytes[3]&0x20,0x20)
 assert(Buffer.from(restoreGeometry(bytes.buffer)).equals(source))
}

// Match every retained row and the exact source bytes of all vertices,
// indices and culling bounds, including multi-archive boundaries.
function blocks(raw){
 let offset=4+raw.readUInt32LE()
 const result=JSON.parse(raw.subarray(4,offset)).map(row=>{
  const [,,,v,i,c]=row
  return {row,data:raw.subarray(offset,offset+=v*16+(i+c)*4)}
 })
 assert.equal(offset,raw.length)
 return result
}
function checkPack(file,sources,include){
 const original=sources.flatMap(name=>{
  const raw=Uint8Array.from(gunzipSync(read(name+'.bin'))).buffer
  return blocks(Buffer.from(restoreGeometry(raw)))
 }).filter(({row})=>include(row[0]))
 const packed=gunzipSync(read('field-'+file+'.bin'))
 const raw=restoreGeometry(Uint8Array.from(packed).buffer)
 assert.equal(restoreGeometry(raw),raw)
 const actual=blocks(Buffer.from(raw))
 assert.equal(actual.length,original.length)
 for(const [i,{row,data}] of actual.entries()){
  assert.deepEqual(row,original[i].row)
  assert(data.equals(original[i].data),row[0]+' '+row[1])
 }
 assert.throws(()=>restoreGeometry(Uint8Array.from(packed.subarray(0,-1)).buffer),/mesh/)
}
checkPack('kit',['kit'],()=>true)
checkPack('gear',['arms','addons'],name=>name.endsWith('1'))
// Storage order is independent of the on-demand request priorities.
checkPack('units',['atlas','recon','flight'],name=>!name.endsWith('2'))
const full=await loadArt()
assert(full.meshes.recon2?.length&&full.meshes.gear0_2?.length)
assert(full['ak47-base'].width>512)
assert.deepEqual(Object.keys(fieldCues),Object.keys(cues.entries))
let last=0
for(const [name,regions] of Object.entries(fieldCues)){
 const [[offset,duration]]=regions
 assert.equal(regions.length,1)
 assert(offset-last>.039&&offset-last<.041)
 assert.equal(duration,cues.entries[name][0][1])
 last=offset+duration
}
assert(Math.abs(read('field-bank.mp3').length/8000-last)<.15)
const intro=read('intro.mp3')
assert(Math.abs(intro.length/6000-34.3)<.15)
assert(intro.length<210000)
assert(intro.length<read('mist-cue.mp3').length+read('tide-cue.mp3').length)
for(const {file,lead,join} of pieces){
 const data=read(file+'.mp3')
 assert.equal(data.readUInt16BE(join.byte)&0xfffe,0xfffa)
 assert(lead-join.at>.48&&lead-join.at<.55)
 // Parse the Info frame and each MPEG-1 Layer III frame up to the cut.
 let p=data.indexOf(Buffer.from('Info'))-36,frame=-1
 while(p<join.byte){
  assert.equal(data[p],255)
  p+=Math.floor(144*160000/44100)+((data[p+2]>>1)&1);frame++
 }
 assert.equal(p,join.byte)
 assert.equal(join.at,(frame*1152-1105)/44100)
}
for(const [piece,seconds] of [['mist',10],['tide',9],['surge',12]]){
 const data=read(piece+'-cue.mp3')
 assert(Math.abs(data.length/12000-seconds)<.15)
 assert(data.length<read(piece+'.mp3').length/10)
}

const requests=[],events=[]
const originalFetch=globalThis.fetch,originalImage=globalThis.Image
try{
 globalThis.fetch=async(url,options)=>{
  const file=url.split('?')[0].slice(4),data=read(file)
  requests.push({file,bytes:data.length,priority:options.priority})
  return new Response(data,{headers:{'content-type':file.endsWith('.bin')?'application/octet-stream':'image/webp'}})
 }
 globalThis.Image=class{
  async decode(){
   const blob=resolveObjectURL(this.src)
   assert.match(blob.type,/^image\//)
   assert(blob.size>100)
   const bytes=Buffer.from(await blob.arrayBuffer())
   if(bytes.toString('ascii',0,4)==='RIFF'){
    assert.equal(bytes.toString('ascii',8,12),'WEBP')
    assert.equal(bytes.readUInt32LE(4)+8,blob.size)
    assert.equal(bytes.readUInt32LE(16)+20,blob.size)
   }
   const img=await loadImage(bytes)
   assert(img.width>0&&img.height>0)
   this.bytes=blob.size
   this.width=img.width;this.height=img.height
  }
 }
 const [art,again]=await Promise.all([prepare('field'),prepare('field',[],(_p,_n,_r,kb)=>events.push(kb))])
 assert.equal(art,again)
 assert.equal(requests.length,4)
 assert(requests.every(r=>r.priority==='high'))
 assert(requests.reduce((sum,r)=>sum+r.bytes,0)<=951884)
 assert.equal(art.ripstop.width,448)
 const uniform=art.operator,dress=texImage(uniform)
 assert.deepEqual([uniform.width,uniform.height],[1672,941])
 let exchanged=0
 dress.addEventListener('dispose',()=>exchanged++)
 assert.equal(events.at(-1),requests.reduce((sum,r)=>sum+Math.floor(r.bytes/1024),0))
 assert.equal(Object.values(art).filter(value=>value instanceof Image).length,17)
 const m={assets:art.meshes}
 for(const {material} of Object.values(m.assets).flat())m[material]??=new MeshStandardMaterial({name:material})
 for(const id of equipment){
  const gun=viewmodel(id,m,false,1,fullMask(id)||0)
  assert(gun.children.length>0)
 }
 assert.equal(rover(m,false).levels.length,3)
 assert(helicopter(m).blades)
 assert.equal(m.assets.recon1,m.assets.recon2)
 assert.equal(m.assets.hands1_1,m.assets.hands1_2)
 const before=art['ak47-base'],tex=texImage(before)
 let released=0
 tex.addEventListener('dispose',()=>released++)
 await refineField(0)
 assert.equal(released,1)
 assert.equal(requests[4].file,'ak47-base.jpg')
 assert.equal(requests.length,4+17)
 assert.notEqual(tex.image,before)
 assert.equal(tex.image,art['ak47-base'])
 assert(tex.image.bytes>before.bytes)
 // Same dimensions do not mean the full original is already present.
 assert.equal(exchanged,1)
 assert.notEqual(dress.image,uniform)
 assert.equal(dress.image,art.operator)
 assert.equal(art.operator.bytes,read('operator.webp').length)
 assert(uniform.bytes<art.operator.bytes)
 // The full armory and a later compact launch must not replace any HD assets
 // that are already present. Re-entering a match also reuses the first transfer.
 await prepare('play')
 assert(!requests.some(r=>r.file==='kit.bin'))
 assert.notEqual(m.assets.recon1,m.assets.recon2)
 assert.notEqual(m.assets.hands1_1,m.assets.hands1_2)
 const high=m.assets.recon2
 const n=requests.length
 await prepare('field')
 assert.equal(m.assets.recon2,high)
 assert.equal(requests.length,n)

 // Browsing the catalog or scrolling past a gun should not request every
 // portrait. A single upgrade is shared between rack and catalog.
 await prepare('rack',[14],undefined,{deferPortrait:true})
 await prepare('catalog')
 assert.equal(requests.length,n)
 assert(!m.assets.gear14_2)
 const [rack,catalog]=await Promise.all([prepare('rack',[14]),prepare('catalog',[14])])
 assert.equal(rack,catalog)
 assert.equal(requests.length,n+1)
 assert.equal(requests.at(-1).file,'portrait14.bin')
 assert(m.assets.gear14_2?.length)
 assert.equal(m.assets.gear18_2,undefined)

 // The low quality option takes effect on WebGL too. It must not request
 // the other portrait or the normal/ORM maps even after visiting the rack.
 const screen=Object.assign(Object.create(Display.prototype),{
  cfg:{quality:0},soft:false,saveData:false,materials:m,guns:new Map(),
  upgradeFinish(){assert.fail('Inactive finish download')},triedDetail:new Set(),mods:{},vm:{add(){}}
 })
 assert.equal(screen.equip(14).userData.level,1)
 assert.equal(screen.equip(0).userData.level,1)
 assert.equal(screen.equip(18).userData.level,1)
 assert(!screen.triedDetail.size)
 assert.equal(requests.length,n+1)
 screen.cfg.quality=1
 assert.equal(screen.equip(14).userData.level,2)
 assert.equal(requests.length,n+1)

 const serve=globalThis.fetch
 // The match and the rack can meet while either one is still opening.
 // Reuse the set in flight, regardless of which one got there first.
 {
  const fast=await import('../dist/preparation.js?v=2.22.63#rack-first')
  const weak=await import('../dist/preparation.js?v=2.22.63#field-first')
  const rackFirst={compactPreview:true},launch={opening:true}
  for(const [loader,first] of [[fast,false],[weak,true]]){
   requests.length=0
   const field=()=>loader.prepare('field',[],undefined,launch)
   const rack=()=>loader.prepare('rack',[0],undefined,rackFirst)
   const [a,b]=await Promise.all(first?[field(),rack()]:[rack(),field()])
   assert.equal(a,b)
   assert.deepEqual(requests.map(r=>r.file).sort(),[
    'field-gear.bin','field-kit.bin',first?'field-mips.bin':'field-surfaces.bin','field-units.bin'
   ])
   assert.equal(a.ground.width,first?320:384)
   assert.equal(a.ripstop.width,first?416:448)
   if(!first)continue
   assert(requests.reduce((n,r)=>n+r.bytes,0)+read('field-fx.mp3').length<=952525)
   const keys=Object.keys(a).filter(k=>a[k] instanceof Image)
   assert.equal(keys.length,17)
   assert.equal(a.pier.width,512)
   assert.equal(a.sky.width,512)
   assert.equal(a.sky.bytes,sky.length)
   const uniform=a.operator
   assert.deepEqual([uniform.width,uniform.height],[1672,941])
   assert(uniform.bytes<read('operator.webp').length)
   const swaps=new Map(),staged=[]
   const copied=Promise.withResolvers(),copyStarted=Promise.withResolvers()
   const discarded=weak.onFullSize(a.ground,()=>staged.push('discarded'))
   discarded()
   weak.onFullSize(a.ground,()=>{copyStarted.resolve();return copied.promise})
   for(const k of keys)weak.onFullSize(a[k],(next,source)=>{
    if(source){assert.equal(source.size,next.bytes);staged.push(k)}
    swaps.set(k,next)
   })
   const gate=Promise.withResolvers()
   const pending=Promise.withResolvers()
   globalThis.fetch=async(url,opts)=>{
    if(url.startsWith('art/portrait0.bin?')){pending.resolve();await gate.promise}
    return serve(url,opts)
   }
   const jobs=[weak.detailFor(0),weak.propDetail(0),weak.refineField(0)]
   await pending.promise
   await new Promise(done=>setImmediate(done))
   assert.equal(requests.length,4)
   gate.resolve()
   await copyStarted.promise
   await new Promise(done=>setImmediate(done))
   const held=!requests.some(r=>r.file==='ripstop.webp')
   copied.resolve()
   const [portrait,finished]=await Promise.all(jobs)
   assert(held,'Keep only a single large surface decode in flight')
   assert(portrait.gear0_2)
   assert.equal(finished,a)
   assert.equal(requests[4].file,'portrait0.bin')
   assert.equal(requests[5].file,'ak47-base.jpg')
   assert.equal(requests.length,4+1+17+2)
   assert.equal(swaps.size,17)
   assert.notEqual(swaps.get('operator'),uniform)
   assert.equal(swaps.get('operator').bytes,read('operator.webp').length)
   assert.deepEqual(staged.sort(),['ground','patina','ripstop'])
   for(const k of keys){
    assert.equal(a[k],swaps.get(k))
    assert.equal(a[k].bytes,art[k].bytes)
   }
   await field()
   assert.equal(requests.length,24)
   globalThis.fetch=serve
  }
 }
 // Even a valid empty table is unusable. The regular compact pack must
 // replace the broken starter once without re-fetching the three models.
 {
  const {prepare}=await import('../dist/preparation.js?v=2.22.63#bad-first')
  const seen=[],warn=console.warn,errors=[]
  requests.length=0
  globalThis.fetch=(url,opts)=>{
   seen.push(url.split('?')[0])
   return url.startsWith('art/field-mips.bin?')?new Response(header([])):serve(url,opts)
  }
  console.warn=(message,error)=>errors.push([message,error.cause?.message])
  try{
   const [a,b]=await Promise.all([0,1].map(()=>prepare('field',[],undefined,{opening:true})))
   assert.equal(a,b)
   assert.equal(a.ground.width,384)
   assert.equal(a.ripstop.width,448)
   assert.equal(seen.length,5)
   assert.equal(seen.filter(f=>f==='art/field-surfaces.bin').length,1)
   assert.deepEqual(errors[0],['Using field surface archive','Missing surface textures'])
  }finally{globalThis.fetch=serve;console.warn=warn}
 }

 // Failure in any one group must not re-fetch other groups at full size.
 const missing=new Set(['field-gear.bin'])
 globalThis.fetch=(url,opts)=>missing.has(url.split('?')[0].slice(4))?new Response(null,{status:404}):serve(url,opts)
 const {prepare:recover}=await import('../dist/preparation.js?v=2.22.63#fallback')
 const warn=console.warn,warnings=[]
 console.warn=(...args)=>warnings.push(args[0])
 try{
  requests.length=0
  const restored=await recover('field')
  assert(restored.meshes.addon_case_2.length)
  assert.equal(restored.meshes.atlas1,restored.meshes.atlas2)
  const originals=()=>requests.map(r=>r.file).filter(f=>!f.startsWith('field-')).sort()
  assert.deepEqual(originals(),['addons.bin','arms.bin'])
  assert.deepEqual(warnings,['Using original models for field-gear'])
  missing.clear()
  missing.add('field-units.bin')
  const {prepare:units}=await import('../dist/preparation.js?v=2.22.63#units')
  requests.length=0
  const squad=await units('field')
  assert.notEqual(squad.meshes.atlas1,squad.meshes.atlas2)
  assert.equal(squad.meshes.hands1_1,squad.meshes.hands1_2)
  assert.deepEqual(originals(),['atlas.bin','flight.bin','recon.bin'])
  missing.clear()
  missing.add('field-surfaces.bin')
  const {prepare:maps}=await import('../dist/preparation.js?v=2.22.63#surfaces')
  requests.length=0
  const field=await maps('field')
  assert(field['ak47-base'].bytes===read('ak47-base.jpg').length)
  assert.equal(originals().length,17)
  assert(originals().every(file=>/\.(webp|jpg)$/.test(file)))
  requests.length=0
  await maps('field')
  assert.equal(requests.length,0)

  missing.clear()
  missing.add('field-kit.bin')
  const {prepare:kitFallback}=await import('../dist/preparation.js?v=2.22.63#kit')
  requests.length=0
  const rescued=await kitFallback('field')
  assert(rescued.meshes.gear0_1?.length)
  assert.equal(requests.length,4)
  assert(requests.some(r=>r.file==='kit.bin'))
  const {prepare:broken}=await import('../dist/preparation.js?v=2.22.63#missing')
  missing.add('kit.bin')
  requests.length=0
  await assert.rejects(broken('field'),/kit.bin.*404/)
  assert.equal(requests.length,3)
  assert.deepEqual(warnings.slice(1),[
   'Using original models for field-units','Using original textures for field-surfaces',
   'Using original models for field-kit','Using original models for field-kit'
  ])
 }finally{console.warn=warn}
}finally{
 globalThis.fetch=originalFetch
 if(originalImage===undefined)delete globalThis.Image
 else globalThis.Image=originalImage
}
console.log('Four compact requests, 17 refinable texture levels, vehicle and weapon rigs, audio coverage and reuse passed.')
