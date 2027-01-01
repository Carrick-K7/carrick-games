// Independently replay the imported triangle order against a decoded
// release archive. Verify primary UV winding, positional and normal error.
// Build inputs are exactly the same owner GLBs used by props/import.mjs.
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {unpack} from '../../dist/collection.js'
import {buildProp} from '../equipment.mjs'

function area(a,b,c){
 return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
}
// Solve the affine map from submitted Float32 UVs to the decoded UVs.
// This is computed from the actual archive, independent of the export pass.
export function chartError(source,current){
 const [a,b,c]=source.map(v=>v.map(Math.fround))
 const [p,q,r]=current,det=area(a,b,c)
 const row=k=>{
  const x=q[k]-p[k],y=r[k]-p[k]
  return [(x*(c[1]-a[1])-y*(b[1]-a[1]))/det,(y*(b[0]-a[0])-x*(c[0]-a[0]))/det]
 }
 const [xx,xy]=row(0),[yx,yy]=row(1)
 return Math.hypot(xx-1,xy,yx,yy-1)
}
function welded(a,b,c){
 const [u,v,w]=b.map((x,k)=>x-a[k]),[r,s,t]=c.map((x,k)=>x-a[k])
 return u*s===v*r&&v*t===w*s&&w*r===u*t
}
function stats(samples){
 samples.sort((a,b)=>a-b)
 return {mean:samples.reduce((sum,n)=>sum+n,0)/samples.length,
  p95:samples[Math.ceil(samples.length*.95)-1],maximum:samples.at(-1)}
}
export function atlasReport(id,level,rows){
 const source=buildProp(id,level)
 const normal=[],distance=[],drift=[],stretch=[],parts=[]
 let singular=0,reversed=0,mirrored=0,triangles=0,adjusted=0,skipped=0
 const relevant=rows.filter(p=>/^(AK|MN)_/.test(p.material))
 for(const part of source.parts.values()){
  if(!/^(AK|MN)_/.test(part.m))continue
  const {v,idx,j,m}=part
  const dst=relevant.find(p=>p.part===j&&p.material===m)
  const g=dst?.g,seen=new Set(),label=source.name+'/'+j+'/'+m
  let cursor=0
  for(let i=0;i<idx.length;i+=3){
   const keys=[idx[i],idx[i+1],idx[i+2]]
   const steps=keys.map(k=>level===1&&!part.portraitGrid?.has(k)?4096:8192)
   const step=steps[0]
   assert(steps.every(v=>v===step),label+' mixed position grids')
   const points=keys.map(k=>v.slice(11*k,11*k+3).map(x=>Math.round(x*step)))
   if(welded(...points)){skipped++;continue}
   assert(g&&cursor<g.index.count,label+' missing face '+i/3)
   const original=[],grid=[],current=[]
   for(let u=0;u<3;u++){
    const offset=keys[u]*11,at=g.index.array[cursor++]
    const expected=v.slice(offset+6,offset+8),round=expected.map(x=>Math.round(x*16384)/16384)
    const scale16=expected.map(x=>Math.round(x*65536)/65536)
    const read=g.attributes.uv.array.subarray(at*2,at*2+2)
    original.push(expected);grid.push(round);current.push(read)
    if(seen.has(keys[u]))continue
    seen.add(keys[u])
    if(read.some((x,k)=>x!==scale16[k])){
     for(let k=0;k<2;k++)assert.equal(read[k],Math.fround(expected[k]),label+' partial UV')
     adjusted++
    }
    drift.push(Math.max(...expected.map((x,k)=>Math.abs(x-read[k])*2048)))
    const position=g.attributes.position.array.subarray(3*at,3*at+3)
    assert(position.every((x,k)=>x*step===points[u][k]),label+' position')
    distance.push(1000*Math.hypot(...position.map((x,k)=>x-v[offset+k])))
    const a=v.slice(offset+3,offset+6),b=g.attributes.normal.array.subarray(3*at,3*at+3)
    const cosine=a.reduce((n,x,k)=>n+x*b[k],0)/(Math.hypot(...a)*Math.hypot(...b))
    assert(Number.isFinite(cosine),label+' zero normal')
    normal.push(Math.acos(Math.max(-1,Math.min(1,cosine)))*180/Math.PI)
   }
   // Count historical 14-bit errors separately from the actual output.
   const sign=Math.sign(area(...original)),unfixed=Math.sign(area(...grid))
   if(!unfixed)singular++
   else if(unfixed!==sign)reversed++
   if(sign<0)mirrored++
   assert(sign&&Math.sign(area(...current))===sign,label+' tangent orientation '+i/3)
   const error=chartError(original,current)
   assert(error<=.125,label+' UV strain '+i/3)
   stretch.push(error)
   triangles++
  }
  assert.equal(cursor,g?.index.count??0,label+' extra face')
  if(cursor)parts.push(label)
 }
 assert.equal(parts.length,relevant.length)
 assert(triangles>0&&adjusted>0)
 return {id,level,triangles,parts:parts.length,vertices:normal.length,skipped,singular,reversed,mirrored,
  adjusted,chartError:stats(stretch),positionMM:stats(distance),normalDegrees:stats(normal),texelError:stats(drift)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const read=key=>unpack(Uint8Array.from(gunzipSync(
  readFileSync(new URL('../../dist/art/'+key+'.bin',import.meta.url)))).buffer)
 const reports=[]
 for(const [pack,ids,level] of [['kit',[0,5],1],['field-kit',[0,5],1],['portrait0',[0],2],['portrait5',[5],2]]){
  const models=read(pack)
  for(const id of ids)reports.push({pack,...atlasReport(id,level,models['gear'+id+'_'+level])})
 }
 console.log(JSON.stringify(reports,null,2))
}
