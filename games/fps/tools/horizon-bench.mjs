// CPU-only replay of the same world pass, away from dynamic resolution,
// input, HUD and AI. Measure process CPU time and wall time separately.
import {createCanvas,GlobalFonts,Path2D} from '@napi-rs/canvas'
import {writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {Round} from '../dist/sim.js'
import {Display} from '../dist/render.js'
import {horizonViews,groundViews} from './study-views.mjs'
import {bayViews} from './review-views.mjs'
import {loadArt} from './framebench.cjs'
import assert from 'node:assert/strict'

globalThis.Path2D=Path2D;globalThis.document={createElement:()=>createCanvas(1,1)}
globalThis.innerWidth=1360;globalThis.innerHeight=900;globalThis.devicePixelRatio=1
GlobalFonts.registerFromPath(fileURLToPath(new URL('../dist/art/BarlowCondensed_700Bold.ttf',import.meta.url)),'Barlow')
const tmp=process.argv.find(v=>v.startsWith('--proof='))?.slice(8)
const art=await loadArt()
let seed=20261213
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const cfg={format:3,quality:1,shake:1,fov:66,kit:0,level:1,seed:20261213}
const r=new Round(cfg),canvas=createCanvas(1,1),v=new Display(canvas,null,art,r,cfg)
const {cam,s,gl}=v
for(let i=0;i<3;i++)v.draw(r,1/60)
assert(v.soft)
const frames=process.argv.includes('--quick')?4:16
gl.deferPresent=false
// Sample doors, bay edges and the feet of round, rectangular and raised
// objects in the same software pass as the long views. No HUD or AI.
function loadingViews(){
 const sites=['drums','barrel','garage','steps','timber','stack-west','clearance','entrance-1','apron-2']
 const near=groundViews().filter(v=>sites.includes(v.name))
 const bays=bayViews().filter((_,i)=>[0,16,27,36,41,45,56,61,71].includes(i))
 assert.equal(near.length,sites.length)
 return [...near,...bays]
}
const frameset=process.argv.includes('--yard')?loadingViews():horizonViews()
const angles=frameset.map(({name,zoom=1,pose:[x,z,u,w,pitch,y=0]})=>{
 const eye=y+1.615
 return [name,x,eye,z,u,eye+Math.tan(pitch)*Math.hypot(x-u,z-w),w,zoom]
})
function stats(ms){
 const sorted=ms.toSorted((a,b)=>a-b)
 return [.5,.95].map(q=>+sorted[Math.ceil(q*ms.length)-1].toFixed(2))
}
const rows=[]
for(const width of [480,896]){
 const height=width*9/16
 gl.setSize(width,height)
 for(const [tag,x,y,z,a,b,c,zoom] of angles){
  cam.aspect=width/height
  cam.position.set(x,y,z)
  cam.lookAt(a,b,c);cam.fov=2*Math.atan(Math.tan(66*Math.PI/360)/zoom)*180/Math.PI
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  v.map.details.update(cam,height)
  const cpu=[],wall=[]
  for(let t=-4;t<frames;t++){
   const start=performance.now(),base=process.cpuUsage()
   gl.clear()
   gl.render(s,cam)
   const {system,user}=process.cpuUsage(base)
   if(t<0)continue
   cpu.push((system+user)/1000);wall.push(performance.now()-start)
  }
  const [p50,p95]=stats(cpu)
  rows.push({tag,width,zoom,p50,p95,elapsed:stats(wall),n:frames})
  if(tmp)writeFileSync(resolve(tmp,tag+'-'+width+'.png'),canvas.toBuffer('image/png'),{flag:'wx'})
 }
}
console.log(JSON.stringify(rows))
