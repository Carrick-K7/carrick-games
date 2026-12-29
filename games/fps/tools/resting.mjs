// Run with --write after changing a field mesh, then node tools/resting.mjs --check.
// Offline display convention only. Keep the field rig, the magazine and
// the visible factory parts exactly as the game assembles them.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {loadArt} from './framebench.cjs'
import {dress} from '../dist/collection.js'
import {handShadows,paint,V} from '../dist/geo.js'
import {galleryItems} from '../dist/loadout.js'
import {viewmodel} from '../dist/models.js'
import {Box3,Vector3} from '../dist/vendor/three.core.js'
globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art)
function vertices(gun){
 const v=new Vector3(),unique=new Map()
 gun.updateMatrixWorld(true)
 gun.traverseVisible(o=>{
  if(!o.isMesh)return
  const xyz=o.geometry.attributes.position
  for(let i=0;i<xyz.count;i++){
   v.fromBufferAttribute(xyz,i).applyMatrix4(o.matrixWorld)
   unique.set(v.toArray().join(','),v.clone())
  }
 })
 return [...unique.values()]
}
// Resolve a supporting triangle whose projection contains the balance point.
// Working in the barrel / stock plane keeps the search on the chosen side.
function settle(points,side){
 const bounds=new Box3().setFromPoints(points),size=bounds.getSize(new Vector3())
 const center=bounds.getCenter(new Vector3())
 const mean=points.reduce((p,q)=>p.add(q),new Vector3()).multiplyScalar(1/points.length)
 center.y=mean.y
 center.z=(mean.z+center.z)*.5
 const edge=(a,b)=>(a.y-center.y)*(b.z-center.z)-(a.z-center.z)*(b.y-center.y)
 let face=[new Vector3(5*side,-5,-5),new Vector3(5*side,5,-5),new Vector3(5*side,0,5)]
 for(let step=0;step<128;step++){
  const [a,b,c]=face
  const n=new Vector3().subVectors(b,a).cross(new Vector3().subVectors(c,a))
  n.multiplyScalar(side/n.x)
  const hit=points.reduce((p,q)=>n.dot(p)<n.dot(q)?p:q)
  if(n.dot(a)-n.dot(hit)<1e-9){
   n.normalize()
   const lowest=n.dot(hit)
   const touch=points.filter(p=>n.dot(p)-lowest<=.0004)
   const contact=new Box3().setFromPoints(touch).getSize(new Vector3())
   return {dir:[side,n.y/Math.abs(n.x),n.z/Math.abs(n.x)].map(p=>+p.toFixed(6)),count:touch.length,length:+contact.z.toFixed(3),width:+contact.y.toFixed(3),ratio:+(contact.z/size.z).toFixed(2),height:+(n.dot(center)-lowest).toFixed(3)}
  }
  // At least one of the three sub-triangles contains the balance point.
  const choices=face.map((_,i)=>face.map((q,j)=>i===j?hit:q)).map(tri=>{
   const edges=tri.map((p,j)=>edge(p,tri[(j+1)%3]))
   const area=edges.reduce((a,b)=>a+b)
   return {tri,area,valid:edges.every(e=>e>=-1e-13)}
  })
  face=choices.filter(c=>c.valid).sort((a,b)=>b.area-a.area)[0].tri
 }
 throw Error('Degenerate support triangle')
}
// A shallow contact is dark and narrow under a rest point. Project the
// actual triangles so light can pass through a stock or a trigger guard.
// The site only samples this bake. Never rasterize mesh triangles on a drop.
function contactPatch(parts,box,size){
 const width=size.x+.116,length=size.z+.116
 const w=2**Math.ceil(Math.log2(width*144)),h=2**Math.ceil(Math.log2(length*144))
 const dx=w/width,dz=h/length,origin=box.getCenter(V())
 const shade=new Float32Array(w*h)
 for(const {points,index} of parts){
  for(const p of points){
   p.x=(p.x-origin.x)*dx+w/2-.5
   p.z=(p.z-origin.z)*dz+h/2-.5
   p.y-=box.min.y
  }
  const n=index?index.count:points.length
  for(let i=0;i<n;i+=3){
   const a=points[index?index.getX(i):i],b=points[index?index.getX(i+1):i+1],c=points[index?index.getX(i+2):i+2]
   const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z,det=bx*cz-bz*cx
   if(Math.abs(det)<1e-7)continue
   const x0=Math.ceil(Math.min(a.x,b.x,c.x)),x1=Math.floor(Math.max(a.x,b.x,c.x))
   const z0=Math.ceil(Math.min(a.z,b.z,c.z)),z1=Math.floor(Math.max(a.z,b.z,c.z))
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    const u=((x-a.x)*cz-(z-a.z)*cx)/det,v=((z-a.z)*bx-(x-a.x)*bz)/det
    if(u<0||v<0||u+v>1)continue
    const y=a.y+u*(b.y-a.y)+v*(c.y-a.y)
    const k=z*w+x
    shade[k]=Math.max(shade[k],1/(1+y*32))
   }
  }
 }
 // Two penumbra widths in world units. Power-of-two maps work with both
 // WebGL mipmaps and the nearest / filtered software texture samplers.
 const tmp=new Float32Array(w*h)
 function blur(input,output,rows,cols,step,jump,radius){
  const r=Math.max(1,Math.round(radius))
  for(let j=0;j<rows;j++){
   const base=j*jump
   let sum=0
   for(let i=-r;i<cols;i++){
    if(i+r<cols)sum+=input[base+(i+r)*step]
    if(i>r)sum-=input[base+(i-r-1)*step]
    if(i>=0)output[base+i*step]=sum/(r*2+1)
   }
  }
 }
 function diffuse(radius){
  blur(shade,tmp,h,w,1,w,dx*radius)
  blur(tmp,shade,w,h,w,1,dz*radius)
 }
 diffuse(.007)
 const near=shade.slice()
 diffuse(.019);diffuse(.023)
 const canvas=createCanvas(w,h),ctx=canvas.getContext('2d')
 const pixels=ctx.createImageData(w,h)
 for(let i=0;i<w*h;i++){
  pixels.data.fill(255,i*4,i*4+3)
  pixels.data[i*4+3]=Math.round(255*(near[i]*.57+shade[i]*.43))
 }
 ctx.putImageData(pixels,0,0)
 return canvas
}
function bake(id){
 const mesh=viewmodel(id,m,true,1)
 // Keep the drum, ejection port and feet clear of the supporting face.
 const side=[3,6,7,8,20].includes(id)?-1:1
 const fit=settle(vertices(mesh),side)
 assert(fit.count>=3&&fit.ratio>.11&&fit.height<.1)
 mesh.quaternion.setFromUnitVectors(V(...fit.dir).normalize(),V(0,1,0))
 handShadows(mesh)
 mesh.updateMatrixWorld(true)
 const box=new Box3(),parts=[]
 mesh.traverseVisible(o=>{
  if(!o.isMesh)return
  const xyz=o.geometry.attributes.position,points=[]
  for(let i=0;i<xyz.count;i++){
   const p=V().fromBufferAttribute(xyz,i).applyMatrix4(o.matrixWorld)
   box.expandByPoint(p);points.push(p)
  }
  if(o.castShadow)parts.push({points,index:o.geometry.index})
 })
 const position=box.getCenter(V()).negate(),size=box.getSize(V())
 position.y=-box.min.y
 const image=contactPatch(parts,box,size)
 return {id,fit,image,pose:position.toArray().concat(size.toArray()).map(p=>Math.round(p*1e6))}
}

const baked=galleryItems.map(bake).sort((a,b)=>b.image.height-a.image.height||b.image.width-a.image.width||a.id-b.id)
const sheet=createCanvas(512,512),ctx=sheet.getContext('2d')
const slots=new Set()
for(const a of baked){
 const {width:w,height:h}=a.image
 for(let y=0;y+h<=512&&!a.cell;y+=h)for(let x=0;x+w<=512&&!a.cell;x+=w){
  const cells=[]
  for(let v=y;v<y+h;v+=32)for(let u=x;u<x+w;u+=32)cells.push(v*512+u)
  if(cells.some(c=>slots.has(c)))continue
  for(const c of cells)slots.add(c)
  a.cell=[x,y,w,h]
  ctx.drawImage(a.image,x,y)
 }
 assert(a.cell,'No room for '+a.id)
}
// A 1:8 mip is small enough to keep with the transforms. It works on
// data saver, during the first visible frame and if the optional map fails.
function firstMip({image}){
 const {width:w,height:h}=image,rgba=image.getContext('2d').getImageData(0,0,w,h).data
 const bytes=Buffer.alloc(w*h/128)
 let k=0
 for(let z=0;z<h;z+=8)for(let x=0;x<w;x+=8){
  let sum=0
  for(let j=z;j<z+8;j++)for(let i=x;i<x+8;i++)sum+=rgba[(j*w+i)*4+3]
  bytes[k>>1]|=Math.round(sum/(64*17))<<(4*(k%2));k++
 }
 return bytes.toString('base64')
}
const path=name=>new URL('../dist/'+name,import.meta.url)
const file=path('squad.js'),source=readFileSync(file,'utf8')
const rows=baked.sort((a,b)=>a.id-b.id).map(a=>{
 const vectors=[a.fit.dir,a.pose,a.cell].map(q=>'['+q.join(',')+']').join(',')
 return ' '+a.id+':['+vectors+",'"+firstMip(a)+"']"
})
const data='const seats={\n'+rows.join(',\n')+'\n}'
const bytes=sheet.toBuffer('image/webp',90)
const decoded=await loadImage(bytes),copy=createCanvas(512,512).getContext('2d')
copy.drawImage(decoded,0,0)
const alpha=c=>c.getImageData(0,0,512,512).data.filter((_,i)=>i%4===3)
const raw=alpha(copy)
assert(alpha(ctx).every((v,i)=>v===raw[i]))
console.log(baked.length,'field shadows,',bytes.length,'bytes, exact alpha')
if(process.argv.includes('--write')){
 const updated=source.replace(/const seats=\{[\s\S]*?\n\}/,()=>data)
 assert(updated.includes(data),'Missing seat table')
 writeFileSync(file,updated)
 writeFileSync(path('art/gear-contact.webp'),bytes)
}else if(process.argv.includes('--check')){
 assert(source.includes(data),'Stale seat table')
 assert(readFileSync(path('art/gear-contact.webp')).equals(bytes),'Stale contact atlas')
}else console.log(data)
