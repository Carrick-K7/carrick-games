// Derive each distant, instanced silhouette from the issued field model.
// Sample the assembled, visible prop only. The numbers have no role in aim,
// projectile paths, hit testing, or the positions of the actor's hands.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from './framebench.cjs'
import {dress} from '../dist/collection.js'
import {paint} from '../dist/geo.js'
import {galleryItems} from '../dist/loadout.js'
import {viewmodel} from '../dist/models.js'
import {Color,Vector3} from '../dist/vendor/three.core.js'

globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art)
const step=4
const texels=new Map(),v=new Vector3(),c=new Color()
function pigment(mat,{color,uv},i){
 c.fromBufferAttribute(color,i).multiply(mat.color)
 if(mat.userData.atlas){
  const src=mat.map.image
  if(!texels.has(src)){
   const ctx=createCanvas(src.width,src.height).getContext('2d')
   ctx.drawImage(src,0,0)
   texels.set(src,ctx.getImageData(0,0,src.width,src.height).data)
  }
  const bytes=texels.get(src)
  const coord=(v,n)=>Math.max(0,Math.min(n-1,Math.floor(v*n)))
  const x=coord(uv.getX(i),src.width),y=coord(1-uv.getY(i),src.height)
  const j=(y*src.width+x)*4
  c.multiply(new Color(bytes[j]<<16|bytes[j+1]<<8|bytes[j+2]))
 }
 return c.toArray()
}
function slices(id){
 const gun=viewmodel(id,m,true,1),groups=new Map()
 gun.updateMatrixWorld(true)
 gun.traverseVisible(o=>{
  if(!o.isMesh)return
  // Keep side-mounted and moving parts separate so they cannot widen
  // another region (notably the lid above a belt or a bolt above a grip).
  const group=o.parent.name==='addon_link_1'?'belt':['pack','slide','factoryLens','irons','folded'].includes(o.name)?o.name:'receiver'
  if(!groups.has(group))groups.set(group,new Map())
  const planes=groups.get(group)
  const a=o.geometry.attributes,idx=o.geometry.index.array
  const vertices=Array.from({length:a.position.count},(_,i)=>{
   v.fromBufferAttribute(a.position,i).applyMatrix4(o.matrixWorld).multiplyScalar(1000)
   return {x:v.x,y:v.y,z:v.z,rgb:pigment(o.material,a,i)}
  })
  for(let i=0;i<idx.length;i+=3){
   const face=[vertices[idx[i]],vertices[idx[i+1]],vertices[idx[i+2]]]
   const d=face.map(p=>p.z)
   const start=Math.floor(Math.min(...d)/step),end=Math.ceil(Math.max(...d)/step)
   for(let k=start;k<end;k++){
    const z=(k+.5)*step
    let prev=face[2],x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
    const rgb=[0,0,0],corners=[Infinity,Infinity,Infinity,Infinity]
    for(const p of face){
     if((prev.z<z)!==(p.z<z)){
      const t=(z-prev.z)/(p.z-prev.z)
      const x=prev.x+(p.x-prev.x)*t,y=prev.y+(p.y-prev.y)*t
      const diagonal=[x+y,y-x,-x-y,x-y]
      for(let u=0;u<4;u++)corners[u]=Math.min(corners[u],diagonal[u])
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
      for(let u=0;u<3;u++)rgb[u]+=(prev.rgb[u]+(p.rgb[u]-prev.rgb[u])*t)*.5
     }
     prev=p
    }
    if(x1<x0)continue
    const w=Math.hypot(x1-x0,y1-y0)
    if(w<1e-5)continue
    if(!planes.has(k))planes.set(k,[])
    planes.get(k).push({x0,x1,y0,y1,w,corners,rgb:rgb.map(v=>v*w)})
   }
  }
 })
 return [...groups.values()]
}

// Merge tiny seams inside each section, but leave open stocks and the
// space below optics hollow. Match runs by the four bounds of each slice.
function runs(planes){
 const lines=[]
 for(const [z,edges] of [...planes].sort(([a],[b])=>a-b)){
  const islands=[]
  for(const p of edges.sort((a,b)=>a.y0-b.y0)){
   const q=islands.at(-1)
   if(!q||p.y0-q.y1>6){islands.push(p);continue}
   q.x0=Math.min(q.x0,p.x0);q.x1=Math.max(q.x1,p.x1);q.y1=Math.max(q.y1,p.y1)
   for(let i=0;i<4;i++)q.corners[i]=Math.min(q.corners[i],p.corners[i])
   q.w+=p.w
   for(let i=0;i<3;i++)q.rgb[i]+=p.rgb[i]
  }
  for(const {x0,x1,y0,y1,rgb,w,corners} of islands){
   const diagonal=[x0+y0,y0-x1,-x1-y1,x0-y1]
   const cut=corners.map((v,i)=>Math.min(v-diagonal[i],.48*(x1-x0),.48*(y1-y0)))
   const row={z,cut,b:[x0,x1,y0,y1],rgb:rgb.map(v=>v/w)}
   if(x1-x0<1||y1-y0<1)continue
   let near=26,found
   for(const line of lines){
    const last=line.at(-1)
    if(last.z!==z-1)continue
    const d=Math.max(...row.b.map((x,i)=>Math.abs(x-last.b[i])))
    if(d<near){near=d;found=line}
   }
   if(found)found.push(row)
   else lines.push([row])
  }
 }
 return lines
}
// Approximate a strip of sections using a sequence of linear
// segments that pass the error check, including abrupt width changes.
function reduce(line){
 const endpoints=[]
 function visit(i,j){
  let max=4,split
  for(let k=i+1;k<j;k++){
   const t=(k-i)/(j-i)
   for(let u=0;u<4;u++){
    const d=Math.abs(line[i].b[u]*(1-t)+line[j].b[u]*t-line[k].b[u])
    if(d>max){max=d;split=k}
   }
  }
  if(split){visit(i,split);visit(split,j)}
  else endpoints.push(line[i])
 }
 if(line.length>1)visit(0,line.length-1)
 else endpoints.push(line[0])
 endpoints.push({...line.at(-1),z:line.at(-1).z+1})
 return endpoints
}
const byte=x=>{assert(Number.isInteger(x)&&0<=x&&x<=255,'out of range '+x);return x}
const baked={}
for(const id of galleryItems){
 const bytes=[]
 let tris=0
 for(const strip of slices(id).flatMap(runs)){
  const sections=reduce(strip)
  let start=strip[0].z
  const bevel=sections.every(({b})=>Math.min(b[1]-b[0],b[3]-b[2])>=3.5)&&
   sections.some(s=>s.cut.some(v=>v>16))
  assert(sections.length<128)
  bytes.push(sections.length+(bevel?128:0),start&255,(start>>8)&255)
  tris+=(bevel?16:8)*(sections.length-1)+(bevel?12:4)
  for(const s of sections){
   const offset=s.z-start
   start=s.z
   const bounds=s.b.map(v=>Math.round(v)+256)
   for(const j of [1,3])bounds[j]=Math.max(bounds[j],bounds[j-1]+1)
   const rgb=new Color(...s.rgb).getHex()
   const cut=s.cut.map(v=>Math.max(0,Math.min(15,Math.round(v*.5))))
   assert(bounds.every(v=>v>=0&&v<512))
   const high=bounds.reduce((bits,v,i)=>bits|((v>>8)<<i),0)
   bytes.push(byte(offset),high,...bounds.map(v=>v&255),rgb>>16,(rgb>>8)&255,rgb&255)
   if(bevel)bytes.push(cut[0]|cut[1]<<4,cut[2]|cut[3]<<4)
  }
 }
 baked[id]=Buffer.from(bytes).toString('base64')
 console.log(id,tris,bytes.length)
}
const data='const profiles={\n'+Object.entries(baked).map(([k,x])=>" "+k+":'"+x+"'").join(',\n')+'\n}'
const file=new URL('../dist/squad.js',import.meta.url)
const src=await readFile(file,'utf8')
const updated=src.replace(/const profiles=\{[\s\S]*?\n\}/,data)
assert(updated.includes(data))
if(process.argv[2]==='--write')await writeFile(file,updated)
else{
 assert.equal(process.argv[2],'--check')
 assert.equal(src,updated)
}
