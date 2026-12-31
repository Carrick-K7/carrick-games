// Estimate the constant response of each imported finish before the
// normal/ORM pair is available. Weight physical surface area, not UV
// coverage, vertex count or the unused padding of the baked image.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {unpack} from '../dist/collection.js'
import {Vector3} from '../dist/vendor/three.core.js'

const root=new URL('../dist/art/',import.meta.url)
const data=gunzipSync(readFileSync(new URL('field-kit.bin',root)))
const models=unpack(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
async function sheet(tag){
 const image=await loadImage(readFileSync(new URL(tag+'-orm.jpg',root)))
 const {width:w,height:h}=image
 const c=createCanvas(w,h).getContext('2d')
 c.drawImage(image,0,0)
 const pixels=c.getImageData(0,0,w,h).data
 return (u,v)=>{
  const x=(u-Math.floor(u))*w-.5,y=(1-(v-Math.floor(v)))*h-.5
  const col=Math.floor(x),row=Math.floor(y),dx=x-col,dy=y-row
  const sum=[0,0,0]
  for(let j=0;j<2;j++)for(let i=0;i<2;i++){
   const weight=(j?dy:1-dy)*(i?dx:1-dx)/255
   const p=((row+j+h)%h*w+(col+i+w)%w)*4
   for(let k=0;k<3;k++)sum[k]+=weight*pixels[p+k]
  }
  return sum
 }
}
export async function sampleAtlas(id,density=65536,start=1){
 const tag=id===0?'ak47':'mosin',prefix=id===0?'AK_':'MN_',sample=await sheet(tag)
 const stats=new Map()
 const A=new Vector3(),B=new Vector3(),C=new Vector3()
 let state=10164+start*51503
 const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
 for(const {material:name,g} of models['gear'+id+'_1']){
  if(!name.startsWith(prefix))continue
  const sum=stats.get(name)??{name,area:0,n:0,linear:[0,0,0],second:[0,0,0],fourth:0}
  const {position:p,uv}=g.attributes,idx=g.index.array
  for(let j=0;j<idx.length;j+=3){
   const a=idx[j],b=idx[j+1],c=idx[j+2]
   A.fromBufferAttribute(p,a)
   B.fromBufferAttribute(p,b).sub(A)
   C.fromBufferAttribute(p,c).sub(A)
   const area=B.cross(C).length()*.5
   if(!(area>0))continue
   const n=Math.max(2,Math.ceil(density*area))
   sum.area+=area;sum.n+=n
   for(let i=0;i<n;i++){
    const r=Math.sqrt((i+rand())/n),s=rand()
    const get=method=>uv[method](a)*(1-r)+r*((1-s)*uv[method](b)+s*uv[method](c))
    const data=sample(get('getX'),get('getY'))
    for(let k=0;k<3;k++){
     sum.linear[k]+=area*data[k]/n
     sum.second[k]+=area*data[k]*data[k]/n
    }
    sum.fourth+=area*data[1]**4/n
   }
  }
  stats.set(name,sum)
 }
 return [...stats.values()].map(({name,area,n,linear,second,fourth})=>{
  assert(area>0&&n>0)
  const mean=linear.map(v=>v/area),ms=second.map(v=>v/area)
  return {name,area,n,mean,ms,fourth:fourth/area}
 })
}
export async function fieldResponse(){
 const values={}
 let probes=0
 for(const id of [0,5]){
  const samples=await sampleAtlas(id,2097152,2)
  for(const {name,n,ms,mean} of samples){
   // Three squares perceptual roughness before using the GGX slope.
   values[name]=[Math.round(1000*Math.sqrt(ms[1])),Math.round(1000*mean[2])]
   probes+=n
  }
 }
 return {values,probes}
}
if(import.meta.main){
 const {values,probes}=await fieldResponse()
 if(process.argv.includes('--check')){
  const {openingAlloy}=await import('../dist/collection.js')
  assert.deepEqual(values,openingAlloy)
  console.log(Object.keys(values).length,'materials,',probes,'baked surface samples')
 }else{
  for(const [name,fields] of Object.entries(values))console.log(' '+name+':['+fields.join(',')+'],')
 }

}
