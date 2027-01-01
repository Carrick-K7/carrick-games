import {pathToFileURL} from 'node:url'
// A comparison never changes captures. Geometry or lighting may move;
// the camera, loadout, rendering mode, pose and time are locked.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {createCanvas,loadImage} from '@napi-rs/canvas'

const keyPattern=/^[a-zA-Z0-9][a-zA-Z0-9_-]+$/
const framePattern=/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/
function directory(label){
 assert(keyPattern.test(label),'Invalid capture name')
 return new URL('../../../.ci/fps-study/'+label+'/',import.meta.url)
}
function digest(bytes){
 return createHash('sha256').update(bytes).digest('hex')
}
export function matchViews(a,b){
 for(const key of ['device','browser','soft','compact','large'])assert.equal(a[key],b[key],key)
 assert.equal(a.quality??2,b.quality??2,'Quality preset differs')
 assert.equal(a.brightness??75,b.brightness??75,'Brightness differs')
 assert.equal(!!a.lens,!!b.lens,'Glass and sight layers differ')
 assert.deepEqual(a.atlas,b.atlas,'Rifle finish or fade differs')
 for(const report of [a,b]){
  assert(report.frames.length>0)
  assert.equal(new Set(report.frames.map(v=>v.name)).size,report.frames.length,'Duplicate frame')
 }
 assert.equal(a.frames.length,b.frames.length,'Capture count')
 const byName=new Map(a.frames.map(x=>[x.name,x]))
 return b.frames.map(y=>{
  const x=byName.get(y.name)
  assert(x&&framePattern.test(y.name),'Unexpected frame '+y.name)
  for(const key of ['size','pose','settle','cook','action','t','gun','optic','fitting','socket','sample','loose','pair','actor','variant','centre','zoom','camera','mask','level','hands'])
   assert.deepEqual(x[key],y[key],y.name+' '+key)
  return {name:y.name,same:x.sha256===y.sha256,drawDelta:y.draws-x.draws,triangleDelta:y.triangles-x.triangles}
 })
}
export function comparePixels(a,b,w,h){
 assert.equal(a.length,w*h*4)
 assert.equal(b.length,w*h*4)
 let changed=0,visible=0,sum=0,maximum=0,clipped=0,recovered=0,x0=w,y0=h,x1=-1,y1=-1
 for(let k=0,y=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
  // Two empty exports can have matching RGB. Every scene frame includes
  // an opaque world pass, even underneath transparent glass or smoke.
  if(a[k+3]!==255||b[k+3]!==255)throw Error('Transparent frame at '+x+','+y)
  const r=Math.abs(a[k]-b[k]),g=Math.abs(a[k+1]-b[k+1]),blue=Math.abs(a[k+2]-b[k+2])
  const high=Math.max(r,g,blue)
  if(!high)continue
  changed++
  maximum=Math.max(maximum,high)
  sum+=r+g+blue
  if(high<4)continue
  visible++
  x0=Math.min(x,x0);x1=Math.max(x,x1)
  y0=Math.min(y,y0);y1=Math.max(y,y1)
  const old=Math.max(a[k],a[k+1],a[k+2]),now=Math.max(b[k],b[k+1],b[k+2])
  if(old<254&&now>=254)clipped++
  if(old>=254&&now<254)recovered++
 }
 return {changed,visible,maximum,mean:sum/(3*(changed||1)),clipped,recovered,
  bounds:visible?[x0,y0,x1,y1]:null}
}
export async function loadFrame(path,frame){
 assert(framePattern.test(frame.name))
 let bytes
 try{bytes=await readFile(new URL(frame.name+'.png',path))}
 catch(e){if(e.code==='ENOENT')return null;throw e}
 assert.equal(digest(bytes),frame.sha256,frame.name+' modified after capture')
 const img=await loadImage(bytes)
 assert.deepEqual([img.width,img.height],frame.size)
 const [w,h]=frame.size,ctx=createCanvas(w,h).getContext('2d')
 ctx.drawImage(img,0,0)
 return ctx.getImageData(0,0,w,h).data
}
export async function compareCaptures(before,after){
 const paths=[before,after].map(directory)
 const [a,b]=await Promise.all(paths.map(async p=>JSON.parse(await readFile(new URL('capture.json',p),'utf8'))))
 const frames=matchViews(a,b)
 for(const row of frames){
  const x=a.frames.find(v=>v.name===row.name),y=b.frames.find(v=>v.name===row.name)
  const [left,right]=await Promise.all([loadFrame(paths[0],x),loadFrame(paths[1],y)])
  row.pixels=left&&right?comparePixels(left,right,...x.size):null
 }
 return {before:a.version,after:b.version,device:a.device,matched:frames.length,
  same:frames.filter(v=>v.same).length,compared:frames.filter(v=>v.pixels).length,frames}
}
// Use a union of the changed pixels in *both* versions so a subject
// disappearing into a wall cannot improve a score by shrinking its mask.
// This is a display-space contrast check, not a gameplay visibility test.
export function panelContrast(before,after,size,window){
 const [w,h]=size,[x0,y0,x1,y1]=window
 assert(x0>=0&&y0>=0&&x1<=w&&y1<=h&&x1>x0&&y1>y0)
 for(const images of [before,after]){
  assert.equal(images.length,2)
  for(const bytes of images)assert.equal(bytes.length,w*h*4)
 }
 const stats=[before,after].map(()=>({delta:0,different:0,clear:0}))
 let n=0
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const k=4*(y*w+x)
  const samples=[before,after].map(([empty,full])=>{
   const r=full[k]-empty[k],g=full[k+1]-empty[k+1],b=full[k+2]-empty[k+2]
   return {luma:Math.abs(.2126*r+.7152*g+.0722*b),peak:Math.max(Math.abs(r),Math.abs(g),Math.abs(b))}
  })
  if(samples.every(s=>s.peak<8))continue
  n++
  for(let i=0;i<2;i++){
   stats[i].delta+=samples[i].luma
   stats[i].different+=Number(samples[i].peak>=8)
   stats[i].clear+=Number(samples[i].luma>=20)
  }
 }
 assert(n,'No model visible in either image')
 return {n,before:stats[0],after:stats[1]}
}
export async function compareSeparation(before,after){
 const paths=[before,after].map(directory)
 const reports=await Promise.all(paths.map(async p=>JSON.parse(await readFile(new URL('capture.json',p),'utf8'))))
 const pairs=matchViews(...reports).filter(v=>v.name.startsWith('pair-'))
 assert(pairs.length&&pairs.length*2===reports[0].frames.length)
 const results=[]
 for(const {name} of pairs){
  const id=name.slice(5)
  const groups=reports.map(r=>['empty-','pair-'].map(prefix=>r.frames.find(f=>f.name===prefix+id)))
  for(const [empty,full] of groups){
   assert.equal(full.action,'line')
   assert.equal(empty.action,'')
   for(const key of ['camera','pose','size','t','gun','level','mask','settle'])assert.deepEqual(full[key],empty[key])
   assert.equal(full.windows.length,2)
  }
  const [[,a],[,b]]=groups
  assert.deepEqual(a.windows,b.windows)
  const data=[]
  for(const [i,group] of groups.entries()){
   const frames=await Promise.all(group.map(f=>loadFrame(paths[i],f)))
   assert(frames.every(Boolean),'A separation comparison requires both full images')
   data.push(frames)
  }
  for(const [team,window] of a.windows.entries())
   results.push({id,team,window,...panelContrast(data[0],data[1],a.size,window)})
 }
 return results
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [before,after]=process.argv.slice(2)
 assert(before&&after,'Usage: node tools/compare-study.mjs <before> <after>')
 const compare=process.argv.includes('--separation')?compareSeparation:compareCaptures
 console.log(JSON.stringify(await compare(before,after),null,1))
}
