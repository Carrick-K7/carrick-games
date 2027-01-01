// View approval for 621, Jurong West. Keep the tripod outside the
// footprint. Distances are to the centre of the door, not to the wall.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync,gzipSync} from 'node:zlib'
import {join} from 'node:path'
import {aim} from '../qa/visual/cameras.mjs'

const read=file=>readFileSync(new URL('../'+file,import.meta.url))
const archive=file=>JSON.parse(gunzipSync(read(file+'.json.gz')))
const sites=JSON.parse(read('qa/visual/street-poses.json'))
const [,,x,z]=sites.B3,u=-.9838195801219376,v=.17916203216277257
const place=(a,d)=>[x+u*a-v*d,z+v*a+u*d]
const mail=-1.213,depth=-.5435,d=.36,along=Math.sqrt(1-(d-depth)**2)
const positions={
 slot:[mail+along,d,mail,depth,1.572],
 left:[-1.34,1.34,0,0,1.31],
 right:[1.34,1.34,0,0,1.31]
}
const cameras={}
for(const [name,[a,b,c,e,y]]of Object.entries(positions)){
 const [X,Z]=place(a,b),[T,S]=place(c,e)
 if(name==='slot')assert(Math.abs(Math.hypot(X-T,Z-S)-1)<1e-9)
 else assert(Math.abs(Math.abs(Math.atan2(a,b))-Math.PI/4)<1e-9)
 const cam=aim(X,Z,T,S,y,y)
 for(const mode of [0,1,2])cameras[name+mode]=cam.with(5,mode)
}
const record={city:'sg',group:'entry621',cameras}
const versions=['2.10.0','2.11.0','2.17.1']
const kinds={png:[1920,1080],jpg:[1280,720]}
const fixture='tests/entry-621'
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')

// Keep the original camera distance and angle even if the geometry changes.
// A brightness step on a parcel wall is not evidence of a visible jamb.
const lift=[
 ['left leaf',-.332,1.31,-2.527],['right leaf',.068,1.31,-2.527],
 ['left trim',-.921,1.31,-2.367],['right trim',.657,1.31,-2.367],
 ['button',.892,1.132,-2.407],['indicator',-.106,2.252,-2.392],
 ['sill',-.132,.092,-2.36]
]
const mailbox=[['door',mail,1.572,depth],['slot',mail-.02,1.608,depth]]
async function geometry(){
 const {db}=await import('../qa/service-check.mjs')
 const {onWall}=await import('../dist/sg-frontage.js')
 const {liftOpening}=await import('../dist/sg-vestibule.js')
 const {section,streetMesh,probe}=await import('../qa/visual/rays.mjs')
 const {finish}=await import('../dist/sg-lift-art.js')
 const {LIT}=await import('../dist/render.js')
 const {groundAt}=await import('../dist/sg-relief.js')
 const {inBlock}=await import('../dist/sg-net.js')
 const source=archive('qa/materials/foyer').files.trial
 for(const [file,digest]of Object.entries(source.hash))assert.equal(hash(read('dist/'+file)),digest,file)
 const building=db.blocks[1912],{edge,centre}=liftOpening(building)
 const door=onWall(edge,centre,0)
 assert(Math.hypot(door.x-x,door.z-z,edge.u-u,edge.v-v)<1e-6)
 const front=section(streetMesh(building),edge,centre,[-1.65,0,-2.7],[1.65,2.45,1.43],0)
 assert.equal(groundAt(door.x,door.z),0)
 const output={}
 for(const [id,[a,d,,,y]]of Object.entries(positions)){
  const eye=[a,y,d]
  assert(!inBlock(...place(a,d)))
  const trace=(point,target)=>{
   const ray=point.map((q,i)=>q-eye[i])
   const hit=probe(front,eye,ray)
   assert(hit,id+' '+target)
   const [left,right]=finish.steel
   const material=hit.tex===left?'left leaf':hit.tex===right?'right leaf':
    hit.tex===finish.mail?'mail':hit.tex===LIT?'lit':'other'
   return {point:hit.p,material}
  }
  output[id]=(id==='slot'?mailbox:lift).map(([name,...p])=>trace(p,name))
 }
 return output
}
function checkSight(lines){
 assert.deepEqual(Object.keys(lines),Object.keys(positions))
 for(const [id,rows]of Object.entries(lines)){
  const targets=id==='slot'?mailbox:lift
  assert.equal(rows.length,targets.length)
  for(const [j,{point,material}]of rows.entries()){
   const [target,...q]=targets[j]
   assert.equal(point.length,3)
   assert(Math.hypot(...point.map((v,k)=>v-q[k]))<.003,id+' '+target+' '+point)
   if(id==='slot')assert.equal(material,'mail')
   if(target.endsWith('leaf'))assert.equal(material,target)
   if(target==='button'||target==='indicator')assert.equal(material,'lit')
  }
 }
}

// Project fixed local coordinates with a level camera. The mail slot
// occupies UV (27,23) to (229,48) on a 256 by 128 map. Aim through its
// clear opening and compare with the door below it, not the metal lip.
function samples(id,w,h,read){
 const [x0,z0,xt,zt,y]=positions[id.slice(0,-1)]
 const size=Math.hypot(xt-x0,zt-z0),dx=(xt-x0)/size,dz=(zt-z0)/size
 const k=h*.5/Math.tan(.54)
 const project=(a,b,d)=>{
  const x=a-x0,z=d-z0,range=x*dx+z*dz
  assert(range>0)
  return [w*.5+k*(z*dx-x*dz)/range,h*.5-k*(b-y)/range]
 }
 if(id.startsWith('slot')){
  const patch=(a,b)=>{
   const [px,py]=project(mail,y+.162*(.5-b),depth+.324*(.5-a))
   return read(Math.floor(px),Math.floor(py))
  }
  return [.31,.4,.5,.6,.69].map(a=>[.245,.28,.315,.46,.50,.54].map(b=>patch(a,b)))
 }
 // Both leaves have a 715 mm face. Sweep across the steel returns and
 // centre joint at hardware-pixel spacing. No search for the best row.
 return [-.906,-.132,.642].map(a=>{
  const [cx,cy]=project(a,y,-2.527)
  const r=Math.round(w/80)
  return Array.from({length:2*r+1},(_,i)=>read(Math.floor(cx)-r+i,Math.floor(cy)))
 })
}

async function measure(dir){
 const {loadImage,createCanvas}=await import('@napi-rs/canvas')
 const frames=[],sources=[]
 for(const version of versions){
  const info=readFileSync(join(dir,version,'webgl.log'),'utf8').trim().split('\n').map(s=>JSON.parse(s))
  const source=JSON.parse(readFileSync(join(dir,version,'source.json')))
  for(const [type,[w,h]]of Object.entries(kinds)){
   const ctx=createCanvas(w,h).getContext('2d')
   for(const id of Object.keys(cameras)){
    const bytes=readFileSync(join(dir,version,id+'.'+type)),img=await loadImage(bytes)
    assert.deepEqual([img.width,img.height],[w,h])
    ctx.drawImage(img,0,0)
    const line=samples(id,w,h,(x,y)=>{
     assert(x>0&&y>0&&x<w-1&&y<h-1)
     const rgb=ctx.getImageData(x,y-1,1,3).data
     let sum=0
     for(let i=0;i<12;i+=4)sum+=54*rgb[i]+183*rgb[i+1]+19*rgb[i+2]
     return Math.round(sum/768)
    })
    frames.push({version,type,id,hash:hash(bytes),line})
   }
  }
  if(info.length!==4)throw Error(version+' missing capture pass')
  sources.push({info,source})
 }
 return {record,frames,sources,sight:await geometry()}
}

function verify({record:used,frames,sources,sight}){
 checkSight(sight)
 assert.deepEqual(used,record)
 const {files,device}=archive('qa/materials/lobby')
 const releases=[files.base,files.trial,archive('qa/materials/foyer').files.trial]
 assert.equal(sources.length,versions.length)
 for(const [i,{info,source}]of sources.entries()){
  assert.deepEqual(source,{version:versions[i],...releases[i]})
  assert.deepEqual(info[0],device)
  assert.deepEqual(info.slice(1).map(r=>[r.group,r.j,r.w,r.h,r.err,r.samples,r.msaa,r.renderer]),
   [0,4,8].map(j=>[record.group,j,1920,1080,0,4,true,device.gl]))
 }
 const rows=new Map(),contrast=[]
 for(const {version,type,id,hash:digest,line}of frames){
  assert(versions.includes(version)&&Object.hasOwn(kinds,type)&&Object.hasOwn(cameras,id))
  const key=[version,type,id].join('/')
  assert(!rows.has(key))
  assert.match(digest,/^[0-9a-f]{64}$/)
  rows.set(key,digest)
  const [w,h]=kinds[type]
  assert.deepEqual(line.map(row=>row.length),samples(id,w,h,()=>0).map(row=>row.length))
  assert(line.flat().every(y=>Number.isInteger(y)&&y>=0&&y<=255))
  if(version===versions[0])continue
  if(id.startsWith('slot')){
   const delta=line.map(([a,b,c,l,m,n])=>(l+m+n-a-b-c)/3)
   assert(delta.filter(d=>d>=10).length>=4,key+' insufficient slot separation '+delta)
   contrast.push(delta.toSorted((a,b)=>a-b)[2])
  }else{
   const ranges=line.map(row=>Math.max(...row)-Math.min(...row))
   assert(ranges.filter(v=>v>=12).length>=2,key+' flat returns '+ranges)
  }
 }
 assert.equal(rows.size,versions.length*Object.keys(kinds).length*Object.keys(cameras).length)
 for(const type of Object.keys(kinds))for(const id of Object.keys(cameras)){
  const [before,first,now]=versions.map(v=>rows.get([v,type,id].join('/')))
  assert.notEqual(first,before)
  // The approved 2.17.1 and 2.11.0 captures at 621 match in both paths.
  assert.equal(now,first,type+' '+id+' archived 621 comparison')
 }
 console.log('621',rows.size,'frames, one metre, two 45 degree approaches, lowest median slot contrast',
  Math.min(...contrast).toFixed(1))
}
const [mode,dir,out]=process.argv.slice(2)
if(mode==='--geometry'){
 assert(!dir)
 const lines=await geometry()
 console.log(JSON.stringify(lines))
 checkSight(lines)
}else if(mode==='--camera'){
 assert(dir&&!out)
 writeFileSync(dir,JSON.stringify(record),{flag:'wx'})
}else if(mode==='--measure'){
 assert(dir&&out)
 const data=await measure(dir)
 verify(data)
 writeFileSync(out,gzipSync(JSON.stringify(data),{level:9}),{flag:'wx'})
}else{
 assert(!mode)
 verify(archive(fixture))
}
