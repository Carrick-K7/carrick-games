// Attribute distant, very small software-image differences in lossless
// colour before JPEG. Do not infer a 3D surface from 8x8 JPEG blocks.
import assert from 'node:assert/strict'
import {readFileSync as read,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {details} from './lane-probe.mjs'

const [folder,target]=process.argv.slice(2)
assert.equal(!!folder,!!target)
const load=path=>JSON.parse(gunzipSync(read(path)))
const here=file=>load(new URL(file+'.json.gz',import.meta.url))
const get=(site,sub)=>join(folder,'tarmac-sg-jpg-'+site,sub)
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const w=1280,h=720
const input=folder?JSON.parse(read(join(folder,'tarmac-sg-jpg.json'))):
 here('tarmac-boundary').find(r=>r.label==='tarmac-sg-jpg').data
assert.deepEqual([input.group,input.ext,input.w,input.h,input.total],['sg','jpg',w,h,200])
const rows=new Map(input.rows.map(r=>[r.id,r]))
assert.deepEqual(input.rows.filter(r=>r.count>0&&r.count<500).map(r=>r.id),details.slice(0,-2))
for(const id of details.slice(-2))assert.equal(rows.get(id).count,0)
async function capture(id){
 const sample=load(get('trial',id+'.mask.gz'))
 const images=[]
 for(const side of ['base','trial']){
  const raw=read(get(side,id+'.png'))
  const jpg=read(get(side,id+'.jpg'))
  assert.equal(sha(jpg),rows.get(id)[side==='base'?'before':'after'])
  const image=await loadImage(raw)
  assert.deepEqual([image.width,image.height],[w,h])
  const g=createCanvas(w,h).getContext('2d')
  g.drawImage(image,0,0)
  images.push({sha:sha(raw),rgba:g.getImageData(0,0,w,h).data})
 }
 const [{rgba:a,sha:before},{rgba:b,sha:after}]=images
 const diff=[]
 for(let i=0;i<a.length;i+=4){
  assert(a[i+3]===255&&b[i+3]===255)
  if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]){
   diff.push([i>>2,...a.subarray(i,i+3),...b.subarray(i,i+3)])
  }
 }
 return {id,before,after,sample,diff}
}

const cases=[]
if(folder){
 for(const id of details)cases.push(await capture(id))
}else cases.push(...here('tarmac-lossless'))
assert.deepEqual(cases.map(q=>q.id),details)
const valid=hash=>assert.match(hash,/^[a-f0-9]{64}$/)
const pop=i=>i?(i&1)+pop(i>>1):0
let total=0,leak=0
for(const {id,sample,before,after,diff}of cases){
 const {draws,roadCalls,levels,covered,full,restored}=sample
 assert.deepEqual([sample.id,sample.w,sample.h,sample.sha],[id,w,h,after])
 for(const hash of [before,after,full,restored])valid(hash)
 assert.equal(full,restored)
 assert(draws>0&&roadCalls>=0&&roadCalls<draws)
 assert.equal(levels,roadCalls?8:0)
 const mask=Buffer.from(sample.mask,'base64')
 assert.equal(mask.length,w*h/8)
 assert.equal(mask.reduce((n,c)=>n+pop(c),0),covered)
 assert.equal(diff.length===0,before===after)
 assert.equal(diff.length===0,rows.get(id).count===0)
 let last=-1,outside=0,peak=0
 const box=[w,h,0,0]
 for(const [p,r,g,b,u,v,t]of diff){
  assert(Number.isInteger(p)&&p>last&&p<w*h)
  last=p
  assert([r,g,b,u,v,t].every(n=>Number.isInteger(n)&&n>=0&&n<=255))
  const d=Math.max(Math.abs(r-u),Math.abs(g-v),Math.abs(b-t))
  assert(d>0)
  peak=Math.max(peak,d)
  const x=p%w,y=Math.floor(p/w)
  box[0]=Math.min(x,box[0]);box[1]=Math.min(y,box[1])
  box[2]=Math.max(x,box[2]);box[3]=Math.max(y,box[3])
  if(!(mask[p>>3]&(1<<(p&7))))outside++
 }
 total+=diff.length;leak+=outside
 console.log(id,'JPEG',rows.get(id).count,'PNG',diff.length,'peak',peak,
  'replay',covered,'outside',outside,'bounds',diff.length?box:'none')
}
console.log('Changed samples',total,'outside the asphalt response',leak)
assert.equal(leak,0)
if(target)writeFileSync(target,gzipSync(JSON.stringify(cases),{level:9}),{flag:'wx'})
