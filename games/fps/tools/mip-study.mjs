import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {loadImage,createCanvas} from '@napi-rs/canvas'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {de00,lab,srgb} from './colour-difference.mjs'
import {resize} from './colour-mip.mjs'

const current=new URL('../dist/art/',import.meta.url)
async function archive(name,read){
 const b=await read(name+'.bin')
 let offset=b.readUInt32LE(0)+4
 const files=new Map()
 for(const [key,size] of JSON.parse(b.subarray(4,offset))){
  assert(!files.has(key))
  files.set(key,b.subarray(offset,offset+=size))
 }
 assert.equal(offset,b.length)
 return files
}
// Integrate each patch in linear light. Fractional pixel edges make a
// 320-wide source and a 2048-wide source cover exactly the same UV area.
function decode(img){
 const {width:w,height:h}=img
 const c=createCanvas(w,h).getContext('2d')
 c.drawImage(img,0,0)
 return {w,h,px:c.getImageData(0,0,w,h).data}
}
function patches({w,h,px},nx,ny){
 const values=[]
 for(let row=0;row<ny;row++)for(let col=0;col<nx;col++){
  const x0=col*w/nx,x1=(col+1)*w/nx,y0=row*h/ny,y1=(row+1)*h/ny
  let r=0,g=0,b=0,sum=0
  for(let y=Math.floor(y0);y<y1;y++){
   const dy=Math.min(y+1,y1)-Math.max(y,y0)
   for(let x=Math.floor(x0);x<x1;x++){
    const i=(y*w+x)*4,a=dy*(Math.min(x+1,x1)-Math.max(x,x0))*px[i+3]
    r+=a*srgb[px[i]];g+=a*srgb[px[i+1]];b+=a*srgb[px[i+2]];sum+=a
   }
  }
  assert(sum>0)
  values.push(lab(r/sum,g/sum,b/sum))
 }
 return {w,h,values}
}
function residual(source,target){
 const a=source.values.map((p,i)=>de00(p,target.values[i])).sort((a,b)=>a-b)
 const count=a.length,half=count>>1
 return {count,median:count%2?a[half]:(a[half-1]+a[half])/2,p95:a[Math.ceil(count*.95)-1],peak:a[count-1]}
}
// Project detail onto the size of the requested mip. A large isolated
// glint should not outweigh thousands of edge samples. Compare luminance
// derivatives in sRGB display coordinates after a linear-light downsample.
function edges(raw,nx,ny,reference,tile){
 const luma=i=>(raw[i]*.2126+raw[i+1]*.7152+raw[i+2]*.0722)
 const target=i=>(reference[i]*.0722+reference[i+1]*.7152+reference[i+2]*.2126)
 let dot=0,a=0,b=0,abs=0
 for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){
  const i=4*(y*nx+x)
  for(const stride of [4,4*nx]){
   const old=target(i+stride)-target(i-stride)
   const now=luma(i+stride)-luma(i-stride)
   dot+=old*now;a+=old*old;b+=now*now
   abs+=Math.abs(old-now)
  }
 }
 // A tile edge can cross a real colour boundary. Compare the signed
 // luminance step with the source at this footprint, on each axis.
 const edge=(length,step,span)=>{
  let contrast=0,base=0,error=0
  for(let i=0;i<length;i++){
   const left=i*step,right=left+span
   const ideal=target(left)-target(right),actual=luma(left)-luma(right)
   contrast+=Math.abs(actual);base+=Math.abs(ideal)
   error+=Math.abs(ideal-actual)
  }
  return {ratio:contrast/base,loss:error/length}
 }
 const result={energy:Math.sqrt(b/a),alignment:dot/Math.sqrt(a*b),loss:abs/(2*(ny-2)*(nx-2))}
 if(tile)result.seams=[edge(ny,4*nx,4*(nx-1)),edge(nx,4,4*nx*(ny-1))]
 return result
}

export async function inspect(root=current){
 const read=file=>readFile(new URL(file,root))
 const starter=await archive('field-mips',read),medium=await archive('field-surfaces',read)
 assert.deepEqual([...starter.keys()],[...medium.keys()])
 const result=[]
 for(const [name,block] of starter){
  const original=decode(await loadImage(await read(name+(name.endsWith('-base')?'.jpg':'.webp'))))
  const maps=[24,64].map(n=>patches(original,n,n))
  for(const [level,data] of [['opening',block],['field',medium.get(name)]]){
   const test=decode(await loadImage(data)),{w,h}=test
   const tile=name==='ripstop'
   const ideal=resize(original.px,original.w,original.h,w,h,3,tile)
   const colour=maps.map((ref,i)=>residual(patches(test,[24,64][i],[24,64][i]),ref))
   result.push({name,level,w,h,bytes:data.length,colour,...edges(test.px,w,h,ideal,tile)})
  }
 }
 return result
}

// Evaluate rendered colour using locked cameras and identical compact geometry.
// Reuse the same linear-light integration used to audit the texture archives.
export async function compareLevels(reference,sample){
 const {matchViews}=await import('./compare-study.mjs')
 const capture=async name=>{
  assert(/^[a-zA-Z0-9][a-zA-Z0-9_-]+$/.test(name),'Invalid capture label')
  const root=new URL('../../../.ci/fps-study/'+name+'/',import.meta.url)
  const data=JSON.parse(await readFile(new URL('capture.json',root)))
  assert.equal(data.compact,true,'Use --field for both captures')
  return {data,root}
 }
 const [a,b]=await Promise.all([capture(reference),capture(sample)])
 assert.equal(a.data.surface,'original')
 assert(['opening','field'].includes(b.data.surface))
 const load=async({root,data},name)=>{
  const bytes=await readFile(new URL(name+'.png',root))
  const frame=data.frames.find(f=>f.name===name)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),frame.sha256)
  const img=await loadImage(bytes)
  assert.deepEqual([img.width,img.height],frame.size)
  return patches(decode(img),Math.ceil(img.width/32),Math.ceil(img.height/32)).values
 }
 const report=values=>{
  values.sort((a,b)=>a-b)
  const count=values.length
  return {count,mean:values.reduce((s,x)=>s+x,0)/count,median:values[Math.ceil(count/2)-1],
   p95:values[Math.ceil(.95*count)-1],over3:values.filter(v=>v>3).length}
 }
 const frames=[],all=[]
 for(const {name,drawDelta,triangleDelta} of matchViews(a.data,b.data)){
  assert.equal(drawDelta,0,name+' draw count')
  assert.equal(triangleDelta,0,name+' triangle count')
  const src=await load(a,name),dst=await load(b,name)
  const values=src.map((p,i)=>de00(p,dst[i]))
  assert(values.every(Number.isFinite))
  all.push(...values)
  frames.push({name,...report(values)})
 }
 return {reference,sample,surface:b.data.surface,summary:report(all),frames}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [reference,sample]=process.argv.slice(2)
 assert(reference&&sample,'Usage: node tools/mip-study.mjs <original> <opening-or-field>')
 console.log(JSON.stringify(await compareLevels(reference,sample),null,1))
}
