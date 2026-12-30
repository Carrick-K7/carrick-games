// Full old/new frames. Track the gold safety band in rendered pixels,
// not the mesh. Compare its travel with both the near and the next post.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {cameras} from './cameras.mjs'

const [base,trial,ext='png']=process.argv.slice(2)
assert(base&&trial&&['jpg','png'].includes(ext))
const w=ext==='png'?1920:1280,h=w*9/16
const g=createCanvas(w,h).getContext('2d')
const poses={...cameras('boon'),...cameras('rail')}
const {max,round,abs,ceil,floor,tan}=Math
const hashes=[],regions=[],bands=[],travel=[],panels=[]
const sha=b=>createHash('sha256').update(b).digest('hex')
const q=x=>round(x*100)/100
const level=(p,k)=>(54*p[k]+183*p[k+1]+19*p[k+2])/256
function quality(data,rect){
 const [l,t,r,b]=rect
 let n=0,light=0,ink=0,edge=0,sum=0,sq=0
 for(let y=ceil(t*h);y<b*h;y++)for(let x=ceil(l*w);x<r*w;x++){
  const k=4*(y*w+x),v=level(data,k)
  const sharp=abs(v-level(data,k+4))
  if(v<70)ink++
  if(v>195)light++
  edge+=sharp;sum+=v;sq+=v*v;n++
 }
 return {ink,light,n,mean:q(sum/n),dev:q(Math.sqrt(max(0,sq/n-(sum/n)**2))),edge:q(edge/n)}
}
for(const [id,cam]of Object.entries(poses)){
 const images=[],row=[id]
 for(const dir of [base,trial]){
  const bytes=readFileSync(join(dir,id+'.'+ext))
  const frame=await loadImage(bytes)
  assert.deepEqual([frame.width,frame.height],[w,h])
  g.drawImage(frame,0,0)
  images.push(g.getImageData(0,0,w,h).data)
  row.push(sha(bytes))
 }
 hashes.push(row)
 const [a,b]=images
 let changed=0,clipped=0
 for(let k=0;k<b.length;k+=4){
  const d=max(abs(a[k]-b[k]),abs(a[k+1]-b[k+1]),abs(a[k+2]-b[k+2]))
  if(d<(ext==='jpg'?12:4))continue
  changed++
  const v=level(b,k)
  if(v<1||v>254)clipped++
 }
 regions.push({id,changed,clipped})
 // Include both faces of the old entrance, even when masked by the
 // pavement corridor. Keep all rectangles fixed in both renderers.
 const crop=id.includes('-sign-')?[.083,.137,.945,.615]:
  id.includes('-line-')?[.288,.19,.708,.322]:
  id.includes('-seat-')?[.315,.404,.714,.681]:
  /^from-(high|bend|throat)-/.test(id)?[.267,.363,.733,.542]:
  id.startsWith('from-paving-')?[.606,.335,.928,.861]:null
 if(crop)panels.push({id,samples:images.map(data=>quality(data,crop))})
 if(!id.startsWith('sweep'))continue
 const i=Number(id.slice(5,7)),f=h/2/tan(cam[6]/2),z=1.79
 const px=w/2+(12-i)*.064*f/z,py=h/2
 const r=f/z
 let n=0,sx=0,sy=0
 // At mid-height the next post's band merges with the near band for
 // four frames as they cross. Its projected half-height at the near
 // plane is only .0525 * 1.79 / (3.25 - .0387) m. Sample both shoulders
 // outside that envelope but inside the 105 mm near band in every frame.
 for(let j=floor(py-.043*r);j<ceil(py+.043*r);j++)for(let u=floor(px-.061*r);u<ceil(px+.061*r);u++){
  const dy=abs(j+.5-py)/r
  if(dy<.034||dy>.043)continue
  const k=(u+j*w)*4
  if(b[k]<113||b[k+1]<86||b[k]-b[k+1]<16||b[k+1]-b[k+2]<54)continue
  n++;sx+=u+.5;sy+=j+.5
 }
 assert(n>0,id)
 bands.push({id,mode:cam[5],x:q(sx/n),y:q(sy/n),px:q(px),py:q(py),n})
}
for(const mode of [0,2]){
 const path=bands.filter(p=>p.mode===mode)
 const f=h*.5/tan(.868*.5)
 travel.push({mode,measured:q(path[0].x-path.at(-1).x),near:q(f*1.536/1.79),next:q(f*1.536/3.25)})
}
console.log(JSON.stringify({w,h,hashes,regions,bands,travel,panels}))
