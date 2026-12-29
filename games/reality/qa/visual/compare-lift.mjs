// Measure the illuminated floor indicator in rendered PNGs, rather than
// inferring parallax from a geometry file. Supply two separate folders.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {cameras} from './cameras.mjs'

const [base,trial]=process.argv.slice(2)
const shots={...cameras('street'),...cameras('hall'),...cameras('slide')}
const same=[],changed=[],hashes=[]
const context=createCanvas(1920,1080).getContext('2d')
const tracks={day:[[],[]],night:[[],[]]},periphery={}
const round=x=>Math.round(x*100)/100
function marker(cam,s,installed){
 const f=540/Math.tan(cam[6]/2),p=cam[4]
 // Original illustrated indicator, or the amber numeral on the new display.
 const [u,y,z]=installed?[-.106,2.252,-2.392]:[-.10227,1.817,.128]
 const v=y-cam[1],d=2.44-z,depth=d*Math.cos(p)-v*Math.sin(p)
 const cx=960+f*(u-s)/depth,cy=540-f*(v*Math.cos(p)+d*Math.sin(p))/depth
 const x=Math.round(cx)-8,t=Math.round(cy)-12
 const pixels=context.getImageData(x,t,16,24).data
 let count=0,sum=0
 for(let j=0;j<24;j++)for(let i=0;i<16;i++){
  const k=(i+16*j)*4,r=pixels[k],g=pixels[k+1],b=pixels[k+2]
  if(r>g*1.07&&g>b*1.11&&r>64){count++;sum+=x+i+.5}
 }
 assert(count>=7,'Indicator lost at '+[installed,s,cam[5],cx,cy,count])
 const actual=sum/count
 assert(Math.abs(actual-cx)<2,'Marker centroid '+actual+' expected '+cx)
 return round(actual)
}
for(const [name,cam] of Object.entries(shots)){
 const pair=[]
 for(const [k,folder] of [base,trial].entries()){
  const png=readFileSync(join(folder,name+'.png'))
  pair.push(createHash('sha256').update(png).digest('hex'))
  if(!name.startsWith('walk')&&!/^B3[02]$/.test(name))continue
  const img=await loadImage(png)
  assert.deepEqual([img.width,img.height],[1920,1080])
  context.drawImage(img,0,0)
  if(name.startsWith('B3')){
   const pixels=context.getImageData(0,0,1920,1080).data
   if(!k){periphery[name]=pixels;continue}
   const previous=periphery[name]
   let max=0,changed=0
   for(let p=0;p<pixels.length;p+=4){
    const x=p/4%1920
    if(x>=640&&x<1280)continue
    const diff=Math.max(...[0,1,2].map(i=>Math.abs(pixels[p+i]-previous[p+i])))
    max=Math.max(max,diff)
    if(diff)changed++
   }
   assert(max<=5,'Outside centre third of B3 '+max)
   periphery[name]={max,changed}
   continue
  }
  tracks[cam[5]?'night':'day'][k].push(marker(cam,(+name.slice(4,6)-12)/12,k))
 }
 hashes.push([name,...pair])
 const group=pair[0]===pair[1]?same:changed
 group.push(name)
}
assert.equal(same.length,12)
assert(same.every(id=>/^[AC]/.test(id)))
const travel={}
for(const [mode,paths] of Object.entries(tracks)){
 const delta=paths.map(xs=>{
  assert.equal(xs.length,25)
  const steps=xs.slice(1).map((x,i)=>xs[i]-x)
  assert(Math.min(...steps)>10&&Math.max(...steps)-Math.min(...steps)<3)
  return round(xs[0]-xs[24])
 })
 assert(delta[0]>760&&delta[0]<820&&delta[1]>360&&delta[1]<393)
 travel[mode]=delta
}
console.log(JSON.stringify({same,changed:changed.length,periphery,travel,tracks,hashes},null,1))
