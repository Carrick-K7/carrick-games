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
 assert.equal(!!a.lens,!!b.lens,'Glass and sight layers differ')
 for(const report of [a,b]){
  assert(report.frames.length>0)
  assert.equal(new Set(report.frames.map(v=>v.name)).size,report.frames.length,'Duplicate frame')
 }
 assert.equal(a.frames.length,b.frames.length,'Capture count')
 const byName=new Map(a.frames.map(x=>[x.name,x]))
 return b.frames.map(y=>{
  const x=byName.get(y.name)
  assert(x&&framePattern.test(y.name),'Unexpected frame '+y.name)
  for(const key of ['size','pose','settle','action','t','gun','optic','fitting','socket','camera','mask','level','hands'])
   assert.deepEqual(x[key],y[key],y.name+' '+key)
  return {name:y.name,same:x.sha256===y.sha256,drawDelta:y.draws-x.draws,triangleDelta:y.triangles-x.triangles}
 })
}
export function comparePixels(a,b,w,h){
 assert.equal(a.length,w*h*4)
 assert.equal(b.length,w*h*4)
 let changed=0,visible=0,sum=0,maximum=0,clipped=0,recovered=0,x0=w,y0=h,x1=-1,y1=-1
 for(let k=0,y=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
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
async function loadFrame(path,frame){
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
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [before,after]=process.argv.slice(2)
 assert(before&&after,'Usage: node tools/compare-study.mjs <before> <after>')
 console.log(JSON.stringify(await compareCaptures(before,after),null,1))
}
