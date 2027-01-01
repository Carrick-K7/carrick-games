// Pair the opening and fully populated rigs at identical physical pixels.
// Never write a capture directory or update a reference in tests.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFile,mkdir,lstat,writeFile} from 'node:fs/promises'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {inspectionViews,partViews} from './review-views.mjs'
import {galleryItems} from '../dist/loadout.js'
import {pickAttachment} from '../dist/attachments.js'

const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const root=fileURLToPath(new URL('../../../.ci/fps-study/',import.meta.url))
const proofSize=[3840,2160]
const sameFields=['pose','action','gun','t','optic','pair','sample','fitting','socket','zoom']
export function plates(kind){
 if(kind==='guns'){
  const views=inspectionViews()
  return galleryItems.flatMap(gun=>['stock','iron','vmx','kit'].map(kind=>{
   const name='gun-'+gun+'-'+kind
   return {name,views:views.filter(v=>v.name.startsWith('inspect-'+gun+'-'+kind+'-'))}
  }))
 }
 if(kind==='parts'){
  const views=partViews()
  const groups=views.filter(v=>v.sample||v.name.startsWith('angle-'))
  return groups.map(v=>{
   const key=v.sample?.[0]??v.optic
   const mount=views.find(q=>q.name==='fit-'+key)
   return {name:'part-'+key,views:mount?[v,mount]:[v]}
  })
 }
 throw Error('Specify guns or parts')
}
export function reviewPair(a,b,views){
 for(const field of ['device','browser','version','brightness'])assert.equal(a[field],b[field],field)
 assert(a.device&&a.browser&&a.version)
 assert.equal(a.brightness,75)
 assert.equal(a.compact,true)
 assert.equal(b.compact,false)
 for(const r of [a,b]){
  assert(r.large&&r.lens&&!r.soft&&r.quality===2)
  assert.equal(r.frames.length,views.length)
  assert.equal(new Set(r.frames.map(v=>v.name)).size,views.length)
 }
 return views.map(v=>{
  const {gun,optic,fitting,socket,pair}=v
  const mask=pair?pair.reduce((n,[bit,key])=>pickAttachment(gun,n,bit,key),0):
   fitting?pickAttachment(gun,0,socket,fitting):optic?pickAttachment(gun,0,1,optic):0
  const frames=[a,b].map((r,i)=>{
   const f=r.frames.find(p=>p.name===v.name)
   assert(f,v.name)
   for(const field of sameFields)assert.deepEqual(f[field],v[field],v.name+' '+field)
   assert.deepEqual(f.size,proofSize)
   assert.equal(f.mask,mask,v.name)
   // Full-screen scopes deliberately hide the foreground rig.
   if(v.zoom)assert.equal(f.level,undefined)
   else assert.equal(f.level,1+i)
   assert.equal(f.hands,1+i)
   assert(f.exposure?.port>0&&(v.zoom?f.exposure.near===0:f.exposure.near>0))
   assert.match(f.sha256,/^[a-f0-9]{64}$/)
   return f
  })
  for(const field of ['camera','lightPosition','probeRotation','roofAmount','sunBlock']){
   assert(frames[0][field]!==undefined,v.name+' missing '+field)
   assert.deepEqual(frames[0][field],frames[1][field],v.name+' '+field)
  }
  return {name:v.name,gun,mask,source:frames.map(f=>f.sha256)}
 })
}
export function studyFolder(name){
 assert(/^[a-z0-9][a-z0-9_-]{1,79}$/i.test(name||''),'Choose a local capture name')
 return join(root,name)
}
async function file(path){
 const stat=await lstat(path)
 assert(stat.isFile()&&!stat.isSymbolicLink())
 return readFile(path)
}
async function inspect(kind,left,right,output){
 const sets=plates(kind),names=[left,right],folders=names.map(studyFolder)
 for(const dir of [root,...folders])assert((await lstat(dir)).isDirectory())
 const captures=await Promise.all(folders.map(async dir=>JSON.parse(await file(join(dir,'capture.json')))))
 const pairs=reviewPair(...captures,sets.flatMap(s=>s.views))
 const target=studyFolder(output)
 await mkdir(target)
 const index=[]
 const save=async(name,canvas)=>{
  const bytes=await canvas.encode('png')
  await writeFile(join(target,name+'.png'),bytes,{flag:'wx'})
  return {width:canvas.width,height:canvas.height,sha256:digest(bytes)}
 }
 const w=1280,h=720
 for(const {name,views} of sets){
  const board=createCanvas(w*2,h*views.length),ctx=board.getContext('2d')
  ctx.imageSmoothingQuality='high'
  const sight=kind==='guns'?createCanvas(w*2,h):null
  const data=[]
  for(const [row,view] of views.entries()){
   const f=pairs.find(p=>p.name===view.name)
   for(const [column,dir] of folders.entries()){
    const bytes=await file(join(dir,f.name+'.png'))
    assert.equal(digest(bytes),f.source[column],f.name)
    const img=await loadImage(bytes)
    assert.deepEqual([img.width,img.height],proofSize)
    ctx.drawImage(img,column*w,row*h,w,h)
    if(sight&&view.action==='aim'){
     sight.getContext('2d').drawImage(img,(img.width-w)/2,(img.height-h)/2,w,h,column*w,0,w,h)
    }
   }
   data.push(f)
  }
  index.push({name,data,sheet:await save(name,board),
   centre:sight?await save(name+'-centre',sight):undefined})
 }
 const summary={version:captures[0].version,browser:captures[0].browser,device:captures[0].device,
  names,columns:['opening','full'],centreRows:kind==='guns'?['aim']:undefined,index}
 await writeFile(join(target,'index.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx'})
 console.log(kind,sets.length,'plates,',pairs.length,'verified 4K pairs')
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await inspect(...process.argv.slice(2))
