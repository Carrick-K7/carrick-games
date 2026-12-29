// A neutral inspection stage for both cities. Geometry comes from the live
// game builders. The fit envelopes are fixed at the 2.10.0 dimensions, so
// changes in mesh size cannot be hidden by refitting the camera.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {createCanvas,ImageData,GlobalFonts} from '@napi-rs/canvas'
const [city,out,...only]=process.argv.slice(2)
if(!['sg','sz'].includes(city)||!out)throw Error('node qa/visual/studio.mjs sg|sz outputDir [ids]')
mkdirSync(out,{recursive:true})
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC')
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','Microsoft YaHei')
const elements=new Map()
let tick=1000,seed=603
Object.defineProperty(performance,'now',{value:()=>tick})
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
globalThis.ImageData=ImageData
globalThis.document={documentElement:{dataset:{region:city}},getElementById(id){
 if(!elements.has(id))elements.set(id,createCanvas(1,1))
 return elements.get(id)
},createElement:()=>createCanvas(1,1),body:{classList:{add(){}}}}
globalThis.location={search:'cpu'}
globalThis.fetch=async()=>({arrayBuffer:async()=>readFileSync('dist/render.wasm')})
const {init,resize,startFrame,finish,view,sky,upload}=await import('../../dist/render.js')
const {initPaint}=await import('../../dist/paint.js')
await init()
const w=1280,h=720
resize(w,h);sky.width=w;sky.height=h
const image=createCanvas(w,h),g=image.getContext('2d')
const rigs=new Map()
function vehicle(key,label,draw,prepare=()=>{}){
 const id=city+'-'+key
 rigs.set(id,{label,draw,prepare})
}
const car={x:0,z:0,h:0,elev:0,v:0,rpm:660,travel:0,steer:0,clock:'12:35',studio:true,gear:1,door:0}
initPaint(city==='sg')
if(city==='sg'){
 const {personalCars}=await import('../../dist/sg-cars.js')
 const {fleetSpecs}=await import('../../dist/sg-coaches.js')
 const {prepareSGFleet,drawSGVehicle}=await import('../../dist/sg-fleet.js')
 prepareSGFleet()
 for(const {id,name} of [...personalCars,{id:'taxi',name:'Prius'}])
  vehicle(id,name,()=>drawSGVehicle({...car,spec:id,model:id}))
 for(const model of Object.keys(fleetSpecs)){
  const c={...car,spec:'bus',model,operator:'SBST',route:'179',dest:'Boon Lay Int'}
  vehicle(model,model,()=>drawSGVehicle(c))
 }
}else{
 const {fleet,makeFleet,paintCar}=await import('../../dist/motors.js')
 const {assignments}=await import('../../dist/bus-fleet.js')
 const {prepareBusModel,updateBusSigns,drawBusModel}=await import('../../dist/bus-model.js')
 makeFleet()
 for(const {id,title} of fleet)vehicle(id,title,()=>paintCar({...car,model:id}))
 for(const [route,choices] of Object.entries(assignments))for(const spec of choices){
  if(rigs.has('sz-'+spec.code))continue
  prepareBusModel(spec,route)
  const c={...car,model:5,bus:{spec,front:0,rear:0}}
  vehicle(spec.code,spec.model,()=>drawBusModel(c,false,true),
   ()=>updateBusSigns(c,route,'天安云谷','富豪花园','手动',0,null,null))
 }
}
upload(new Uint8Array(4096*4096))
const fit=JSON.parse(readFileSync(new URL('studio-mm.json',import.meta.url)))
assert.deepEqual([...rigs.keys()].sort(),Object.keys(fit).filter(k=>k.startsWith(city+'-')).sort())
for(const id of only)assert(rigs.has(id),id)
const {sin,cos,abs,tan,atan2,PI}=Math
function frame(id,i){
 const [l,b,top]=fit[id].map(n=>n*.001)
 const a=PI-i*PI/4,y=l>6?2.84:1.56,half=b/2+(l>6?.5:.26)
 // The S7 mirror is 678 mm ahead of the body. Use the same reserve for
 // every coach, including models with more compact mirror arms.
 const nose=l*.5+(l>6?.7:.12)
 const fov=.51
 // Include both mirrors and roof equipment in the turntable envelope.
 for(let d=l*.5;d<42;d+=.1){
  const pitch=atan2(y-top*.5,d)
  let fits=true
  for(const x of [-half,half])for(const z of [-nose,l*.5])for(const ry of [-.1,top+.12]){
   const along=d+x*sin(a)-z*cos(a),dy=ry-y,depth=along*cos(pitch)-dy*sin(pitch)
   const sx=abs(x*cos(a)+z*sin(a)),sy=abs(dy*cos(pitch)+along*sin(pitch))
   if(Math.max(sx*h/w,sy)>depth*tan(fov/2)*.89)fits=false
  }
  if(fits)return [-sin(a)*d,y,cos(a)*d,a,pitch,0,fov,0]
 }
 throw Error('Cannot fit '+id)
}
const manifest={}
for(const [id,{label,draw,prepare}] of rigs){
 if(only.length&&!only.includes(id))continue
 prepare()
 const rows=[]
 for(let i=0;i<8;i++){
  tick+=100
  const cam=frame(id,i)
  startFrame(cam);draw();finish()
  const data=view.getContext('2d').getImageData(0,0,w,h).data
  let x0=w,x1=0,y0=h,y1=0,n=0
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(data[(j*w+i)*4+3]>127){
   n++;if(i<x0)x0=i;if(i>x1)x1=i;if(j<y0)y0=j;if(j>y1)y1=j
  }
  const bounds=[x0,y0,x1,y1]
  assert(n>w*h*.038&&x0>3&&y0>3&&x1<w-4&&y1<h-4,id+' '+i+' '+bounds+' '+n)
  g.fillStyle='#aebac0';g.fillRect(0,0,w,h);g.drawImage(view,0,0)
  const file=id+'-'+i+'.jpg',jpg=image.toBuffer('image/jpeg',96)
  writeFileSync(join(out,file),jpg)
  rows.push({file,cam,bounds,n,sha256:createHash('sha256').update(jpg).digest('hex')})
 }
 manifest[id]={label,rows}
 console.log(id,label,rows.length)
}
writeFileSync(join(out,city+'-studio.json'),JSON.stringify(manifest,null,1)+'\n')
