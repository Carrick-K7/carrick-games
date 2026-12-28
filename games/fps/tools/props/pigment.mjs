import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'

const bound=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const digest=buf=>createHash('sha256').update(buf).digest('hex')
const luma=a=>a[0]*.2126+a[1]*.7152+a[2]*.0722

// The two LODs share the colour centre. Only the full-resolution export
// has the exact corner correspondence needed for local changes.
export function colours(id,level,rows,folder,origin,mesh){
 const {source,geometry,samples,quantiles}=JSON.parse(readFileSync(join(folder,id+'-base.json')))
 if(!origin||source!==origin||!quantiles||![1,2].includes(level))throw Error('Colour source '+id)
 const bytes=level===2?readFileSync(join(folder,id+'-base.rgb')):null
 const offsets=new Map()
 let count=0
 for(const [,,label,data] of rows){
  if(!data.length||data.length%6||offsets.has(data))throw Error('Colour vertices '+label)
  offsets.set(data,count)
  count+=data.length/2
 }
 if(bytes&&(geometry!==digest(mesh)||samples!==digest(bytes)||bytes.length!==count))
  throw Error('Colour correspondence '+id)
 return (label,material,j,c,data)=>{
  const base=offsets.get(data)
  if(base===undefined)throw Error('Colour offset '+label)
  if(!['blued','walnut','shellac'].includes(material)||/_(Mark|Lens|Scope_Lens|Mag_Smoke|Mag_Polymer)/.test(label)||
     ['drum','support','footL','footR','factoryLens','irons'].includes(j))return ()=>c
  const q=quantiles[label]
  if(!Array.isArray(q)||q.length!==3||q.some((row,n)=>!Array.isArray(row)||row.length!==3||
    row.some((x,k)=>!Number.isInteger(x)||x<0||x>255||n&&x<q[n-1][k])))throw Error('Colour profile '+label)
  const [lo,mid,hi]=q,wood=material==='walnut',polymer=material==='shellac'
  // Work in the same sRGB convention as the original tint. Separate
  // brightness from hue so dark coatings retain readable surface relief.
  const original=luma(mid),paint=255*luma(c)
  const calibrated=original+(1-original/255)*(wood?65:polymer?19:25)
  const floor=wood?-11:polymer?-4:paint>150&&original>100?-38:-5
  const target=paint+bound(calibrated-paint,floor,wood?13:polymer?11:30)*(wood?.45:polymer?.56:.63)
  const accent=Math.max(...c)-Math.min(...c)>.15
  const ref=c.map((value,k)=>{
   const hue=value*255-paint
   return target+hue+(mid[k]-original-hue)*(wood?.25:polymer?.31:accent?.33:.69)
  })
  return i=>ref.map((value,channel)=>{
   let variation=0
   if(bytes){
    const sample=bound(bytes[base+3*i+channel],lo[channel]-4,hi[channel]+4)
    variation=bound((sample-mid[channel])*.66,-14,20)*(wood?.45:polymer?.64:.78)
   }
   return bound(value+variation,14,242)/255
  })
 }
}
