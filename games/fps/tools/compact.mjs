// Bake the game's existing LODs, texture mip levels and sound takes for a
// bandwidth-limited cold start. No source models, art or recordings are replaced.
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {meshPayload,header} from './packing.mjs'
import {colourMip} from './colour-mip.mjs'
import {restoreGeometry,unpack} from '../dist/collection.js'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {cues} from '../dist/cues.js'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const art='dist/art/'
function save(file,bytes){
 console.log(file,bytes.length)
 if(process.argv.includes('--check'))assert(readFileSync(art+file).equals(bytes),'Stale compact asset '+file)
 else writeFileSync(art+file,bytes)
}
const surfaceOnly=process.argv.includes('--surfaces')
if(process.argv.includes('--check')&&!surfaceOnly&&!process.argv.includes('--models'))throw Error('Use --check with --models or --surfaces')
if(['--models','--surfaces','--opening'].filter(arg=>process.argv.includes(arg)).length>1)throw Error('Choose one compact group')
function geometry(file,archives,accept){
 const source=archives.map(name=>{
  const raw=gunzipSync(readFileSync(art+name+'.bin'))
  return Buffer.from(restoreGeometry(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)))
 })
 // The colour or normal of a small detail does not always resemble
 // its neighbour. Compare literal and differential channels on the
 // real archive, and keep the smallest verified gzip stream.
 let winner,reference
 // Use the same lossless local index and normal encoding for the whole
 // opening set. With multiple source archives, verify the exact filtered
 // layout against the original non-predictive planes before comparing sizes.
 if(file==='field-kit')reference=source[0]
 else{
  const original=meshPayload(source,accept)
  reference=Buffer.from(restoreGeometry(original.buffer.slice(original.byteOffset,original.byteOffset+original.length)))
 }
 for(const [repeat,shared] of [[false,false],[true,false],[true,true]])for(let literal=0;literal<4;literal++){
  const payload=meshPayload(source,accept,literal,true,repeat,{shared})
  const packed=execFileSync('python3',['-B','tools/field_deflate.py',String(payload.length)],{input:payload,timeout:60000,maxBuffer:32<<20})
  const bytes=gunzipSync(packed)
  assert(bytes.equals(payload),'Field mesh mismatch '+file)
  const decoded=Buffer.from(restoreGeometry(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)))
  assert(reference.equals(decoded),'Plane decoding changed '+file)
  if(!winner||packed.length<winner.length)winner=packed
 }
 return [file+'.bin',winner]
}
const openingOnly=process.argv.includes('--opening')
if(!openingOnly&&!surfaceOnly){
 const meshes=[
  geometry('field-kit',['kit'],()=>true),
  geometry('field-units',['atlas','recon','flight'],name=>!name.endsWith('2')),
  geometry('field-gear',['arms','addons'],name=>name.endsWith('1'))
 ]
 for(const [name,bytes] of meshes)save(name,bytes)
 if(process.argv.includes('--models'))process.exit(0)
}

const ffmpeg=(args,input)=>execFileSync('ffmpeg',['-loglevel','error','-nostdin','-threads','1',...args],{maxBuffer:32<<20,input})
if(!openingOnly&&!surfaceOnly)save('lobby.webp',ffmpeg(['-i',art+'carrick-fps.webp','-vf','scale=896:-2:flags=lanczos','-frames:v','1','-c:v','libwebp','-quality','67','-f','image2pipe','pipe:1']))
// Keep the entire sheet. The renderer still extracts the individual facade tiles.
// Use every rig, including the full model which can arrive before its image.
const crew=gunzipSync(readFileSync(art+'recon.bin'))
const models=unpack(crew.buffer.slice(crew.byteOffset,crew.byteOffset+crew.byteLength))
async function surfaces(small){
 const early={ripstop:416,pier:512,cement:144,ground:320,recovery:192,'ak47-base':320,'mosin-base':256}
 const images=[],table=[]
 for(const key of ['sky','ground','plate','graphite','cement','ripstop','oxide','hide','alloy','grain','patina',
                    'airframe','pier','operator','recovery','ak47-base','mosin-base']){
  const gun=key.endsWith('-base')
  const standard=key==='ripstop'?448:key==='pier'?768:key==='cement'?240:key==='sky'||gun?512:['ground','recovery'].includes(key)?384:192
  // WebGL prefilters the sky for both scenes once, during construction.
  // Keep the exact same sky to avoid rebaking reflections during a match.
  const reduced=small&&key!=='sky'
  const width=reduced?early[key]??128:standard
  const src=art+key+(gun?'.jpg':'.webp')
  const bytes=await colourMip(key,src,width,small,models)??ffmpeg(['-i',src,'-vf','scale='+width+':-2:flags=lanczos','-frames:v','1','-c:v','libwebp','-quality',reduced?'58':'68','-f','image2pipe','pipe:1'])
  // image2pipe writes one complete frame, even when stdout is not seekable.
  assert.equal(bytes.toString('ascii',0,4),'RIFF')
  assert.equal(bytes.toString('ascii',8,12),'WEBP')
  assert.equal(bytes.readUInt32LE(4)+8,bytes.length)
  assert.equal(bytes.readUInt32LE(16)+20,bytes.length)
  table.push([key,bytes.length])
  images.push(bytes)
 }
 save(small?'field-mips.bin':'field-surfaces.bin',Buffer.concat([header(table),...images]))
}
await surfaces(true)
if(!openingOnly)await surfaces(false)
if(surfaceOnly)process.exit(0)

// A single complete take per event, including each footstep, reload and
// confirmation. Leave a gap so resampling and MP3 priming cannot leak across takes.
const rate=44100,channels=2,stride=channels*2
const pcm=ffmpeg(['-i',art+'harbor.mp3','-ar',String(rate),'-ac','2','-f','s16le','pipe:1'])
const takes=[],entries={}
let size=0,effectCount=0
for(const [name,[[at,length]]] of Object.entries(cues.entries)){
 // The smaller bank stops before the four result cues. Match the original
 // cue offsets so playing sources can finish normally when the full bank arrives.
 if(name==='victory'){
  effectCount=takes.length
  if(openingOnly)break
 }
 const from=Math.round(at*rate)*stride,count=Math.round(length*rate)*stride
 assert(from+count<=pcm.length)
 const gap=Buffer.alloc(Math.round(rate*.04)*stride)
 takes.push(gap,pcm.subarray(from,from+count))
 entries[name]=[[(size+gap.length)/stride/rate,length]]
 size+=gap.length+count
}
const encode=(file,args,input)=>{
 ffmpeg([...args,'-map_metadata','-1','-codec:a','libmp3lame','-write_xing','1','-y',art+file],input)
 console.log(file,readFileSync(art+file).length)
}
assert(effectCount>0&&entries.bladeImpact)
const effectTakes=takes.slice(0,effectCount)
encode('field-fx.mp3',['-ar',String(rate),'-ac','2','-f','s16le','-i','pipe:0','-ar','16000','-ac','1','-b:a','24k'],Buffer.concat(effectTakes))
if(openingOnly)process.exit(0)
encode('field-bank.mp3',['-ar',String(rate),'-ac','2','-f','s16le','-i','pipe:0','-ar','32000','-ac','1','-b:a','64k'],Buffer.concat(takes))
writeFileSync('dist/field-cues.js','// Generated by tools/compact.mjs\nexport const fieldCues='+JSON.stringify(entries)+'\n')
// Four bars for the lobby and the peak. The first three bars of Tide cover both
// the entrance and the shorter results cue. Manual playback retains full tracks.
for(const [name,seconds] of [['mist',10],['tide',9],['surge',12]]){
 encode(name+'-cue.mp3',['-i',art+name+'.mp3','-t',String(seconds),'-af','afade=t=out:st='+(seconds-1)+':d=1','-b:a','96k'])
}
await import('./intro.mjs')
