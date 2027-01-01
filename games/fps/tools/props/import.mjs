// Vertex-space adaptation of the owner's GLBs. This build step keeps the
// viewer and the two game renderers on the very same rig and asset format.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Sculpt} from '../mesh.mjs'
// Blender's decimation can break ties differently with different worker
// counts. Direct builds and pre-extracted data must use the same two meshes.
export function readAtlasGeometry(bytes){
 const actual=createHash('sha256').update(bytes).digest('hex')
 if(actual!=='0f16fe2b6325f907f07217067cb0288bddaef2d78c8c4bdf23abad5fe64d44b1'){
  throw Error('Unexpected FPS GLB extraction '+actual+'. Re-run tools/props/read.py with Blender 5.2.1 --threads 20. See tools/props/README.md.')
 }
 return JSON.parse(bytes)
}
let cache
function extract(){
 if(cache)return cache
 if(process.env.FPS_GLB_DATA)return cache=readAtlasGeometry(readFileSync(process.env.FPS_GLB_DATA))
 const dir=mkdtempSync(join(tmpdir(),'carrick-'))
 try{
  const out=join(dir,'meshes.json')
  execFileSync(process.env.BLENDER||'blender',['--background','--factory-startup','--disable-autoexec','--threads','20','--python-exit-code','1','--python','tools/props/read.py','--',out],{stdio:'inherit'})
  return cache=readAtlasGeometry(readFileSync(out))
 }finally{rmSync(dir,{recursive:true,force:true})}
}
function group(id,name){
 if(name==='Case_Spent')return 'brass'
 if(name==='Trigger_Blade')return 'trigger'
 if(id===0){
  if(name.startsWith('Magazine_'))return 'pack'
  if(name.startsWith('Rounds_'))return 'topRound'
  if(/^(Carrier_|Bolt_)/.test(name))return 'action'
  if(name==='MuzzleBrake')return 'cap'
  if(name.startsWith('Selector_'))return 'selector'
 }else{
  if(name.startsWith('Magazine_'))return 'pack'
  if(name.startsWith('Clip_'))return 'bridge'
  if(name.startsWith('Round_'))return 'round'
  if(name.startsWith('Bolt_'))return 'slide'
  if(name.startsWith('Cock_'))return 'cock'
  if(name==='Follower_Plate')return 'follower'
 }
 return 'body'
}
function adapt(id,name,joint,v,i){
 const s=id===0?1060:1000
 let x=-v[i+1]*s,y=v[i+2]*s+(id===0?13:36),z=(id===0?55:53)-v[i]*s
 if(joint==='brass'){y=v[i+2]*s;z=(id===0?20.5:26.8)-v[i]*s}
 if(joint==='bridge'){y-=71.3;z+=92.5}
 if(joint==='round'){y+=18.5-36;z+=92.5}
 // Preserve the notch and post as geometry. Lower the high centre of the
 // AK leaf so the tip is visible down the game's unmodified camera axis.
 if(id===0&&name.startsWith('RearSight_'))y-=name==='RearSight_Notch'?1.1:name==='RearSight_Leaf'?4.4:3.55
 // Retain the exports' rounded inner edges. Give the open gap enough
 // screen coverage that it survives downsampling on small viewports.
 if(name==='RearSight_Notch'){
  const u=Math.abs(x)
  x+=Math.sign(x)*Math.min(1,u)*Math.max(0,Math.min(1,(6.4-u)/4.6))*(id===0?.73:.93)
  const top=id===0?64.7:58.3
  y-=Math.min(1,Math.max(0,(top-y-.35)/1.9))*Math.max(0,1-Math.abs(top-y-2.6)/5)*1.57
 }
 if(id===5&&name==='RearSight_Slider')y-=2.36
 if(name==='FrontSight_Post')x*=1.19
 return [x,y,z,-v[i+4],v[i+5],-v[i+3],v[i+6],v[i+7],1,1,1]
}
export function append(g,j,m,I,adaptPoint,band=0,keepShape=false){
  const key=j+'|'+m
  if(!I.length)return
  if(!g.parts.has(key))g.parts.set(key,{j,m,v:[],idx:[],pieces:[]})
  const dst=g.parts.get(key)
  // Each compact block is culled independently. Reserve scratch vertices
  // for near-plane clipping in the CPU renderer, even on a long stock.
  for(let k=0;k<I.length;){
   const start=dst.v.length/11,first=dst.idx.length,lookup=new Map()
   const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
   while(k<I.length&&lookup.size<3584){
    const tri=[I[k++],I[k++],I[k++]]
    const pts=tri.map(i=>adaptPoint(i))
    // Remove redundant faces which collapse at the game's quantization.
    const q=pts.map(p=>p.slice(0,3).map(x=>Math.round(x*8.192)))
    const a=q[1].map((v,i)=>v-q[0][i]),b=q[2].map((v,i)=>v-q[0][i])
    if(a.every((v,i)=>v*b[(i+1)%3]===b[i]*a[(i+1)%3]))continue
    for(let t=0;t<3;t++){
     const src=tri[t],p=pts[t]
     if(!lookup.has(src)){
      if(keepShape)(dst.portraitGrid??=new Set()).add(dst.v.length/11)
      lookup.set(src,dst.v.length/11);dst.v.push(...p)
      for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],p[a]);hi[a]=Math.max(hi[a],p[a])}
     }
     dst.idx.push(lookup.get(src))
    }
   }
   if(lookup.size){
    const center=lo.map((v,i)=>(v+hi[i])*.5)
    if(band)(dst.bands??=[])[dst.pieces.length/8]=band
    dst.pieces.push(...center,Math.hypot(...lo.map((v,i)=>v-hi[i]))*.502+.25,start,lookup.size,first,dst.idx.length-first)
   }
  }
}
// These surfaces fill the centre of the frame in the AK iron-sight view.
// Keep whole source objects so the cover, lip and ribs stay aligned.
const sightLine=new Set([
 'Receiver','Cover_Button','DustCover','DustCover_Rib_L','DustCover_Rib_R',
 'DustCover_RibT1','DustCover_RibT2','DustCover_RibT3',
 'RearSight_Notch','FrontSight_Post','RearSight_Leaf','RearSight_Pivot',
 'RearSight_Slider','RearSight_SliderBtn_L','RearSight_SliderBtn_R'
])
export function imported(id,level,optics){
 const g=new Sculpt('gear'+id+'_'+level,level)
 const source=extract()
 const near=id===0&&level===1?new Map(source['0_2'].filter(([name])=>sightLine.has(name)).map(r=>[r[0],r])):null
 if(near&&near.size!==sightLine.size)throw Error('Missing AK sight-line surface')
 for(const row of source[id+'_'+level]){
  const detail=near?.get(row[0])
  const [name,m,V,I]=detail??row
  if(m!==row[1])throw Error('AK material changed at '+name)
  const j=group(id,name)
  append(g,j,m,I,i=>adapt(id,name,j,V,i*8),0,!!detail)
  if(detail)near.delete(name)
 }
 if(near?.size)throw Error('Unmatched AK sight-line surface')
 // The supplied Mosin is iron-sighted. Keep the removable game scope.
 if(id===5)for(const [k,p] of optics().parts)if(p.j==='factoryLens')g.parts.set(k,p)
 const rail=(x,y,z,w,h,d)=>g.use('blued',[.34,.367,.405],([a,b,c])=>[c*.003,(a+b)*.004]).box(x,y,z,w,h,d,1.4)
 g.joint('rail')
 if(id===0){
  rail(0,52,-76,27,8,118)
  for(const z of [-125,-27])rail(0,46,z,27,10,14)
 }else{
  rail(0,62,-329,27,8,138)
  for(const z of [-371,-279])rail(0,54,z,26,16,14)
  g.joint('factoryLens')
  rail(-19,42,-91,8,25,152)
  for(const z of [-149,-20])rail(-15,44,z,17,12,27)
 }
 // Build a clamped rail with machined cross grooves visible in inspection.
 // The textured receiver, furniture and sights retain the supplied UVs.
 if(level===2){
  const y=id===0?57.2:67.2,z=id===0?-76:-329
  g.joint('rail')
  for(let i=-5;i<=5;i++)rail(0,y,z+i*10,30,3,6)
  for(const side of [-1,1])for(const gap of [-43,43]){
   const x=side*14
   rail(x,y-8,z+gap,4,12,20)
   g.use('blued',0x93989b).tube([[x,y-9,z+gap],[x*1.25,y-9,z+gap]],3.8,14)
   g.use('blued',0x23272a).tube([[x*1.25,y-9,z+gap],[x*1.28,y-9,z+gap]],2.2,6)
  }
  if(id===5){
   g.joint('factoryLens')
   for(const a of [-129,-91,-40]){
    g.use('blued',0x6b7478).tube([[-22,43,a],[-25,43,a]],5,18)
    g.use('blued',0x272a28).tube([[-25,43,a],[-25.5,43,a]],2.6,6)
   }
  }
 }
 return g
}
