// Compare occupied and empty sightlines. These are display contrasts,
// not a measurement of human recognition speed or colour perception.
import {createCanvas} from '@napi-rs/canvas'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {join,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {matchViews,loadFrame} from './compare-study.mjs'
import {studyFolder} from './review-sheets.mjs'

// Machado, Oliveira & Fernandes, IEEE TVCG 15(6), 2009.
// doi:10.1109/TVCG.2009.113. Severity 1.0 matrices on linear RGB.
// Coefficients checked against https://github.com/njsmith/colorspacious/blob/master/colorspacious/cvd.py
const filters={
 rgb:null,
 grey:[.2126,.7152,.0722,.2126,.7152,.0722,.2126,.7152,.0722],
 protan:[.152286,1.052583,-.204868,.114503,.786281,.099216,-.003882,-.048116,1.051998],
 deutan:[.367322,.860646,-.227968,.280085,.672501,.047413,-.011820,.042940,.968881],
 tritan:[1.255528,-.076749,-.178779,-.078411,.930809,.147602,.004733,.691367,.303900]
}
const linear=Float64Array.from({length:256},(_,i)=>{
 const x=i/255
 return x<=.04045?x/12.92:((x+.055)/1.055)**2.4
})
function display(n){
 const x=Math.min(1,Math.max(0,n))
 return Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055))
}
export function convert(mode,bytes){
 const m=filters[mode]
 assert(m!==undefined&&bytes.length%4===0)
 if(!m)return bytes
 const output=new Uint8ClampedArray(bytes.length)
 for(let i=0;i<bytes.length;i+=4){
  const r=linear[bytes[i]],g=linear[bytes[i+1]],b=linear[bytes[i+2]]
  output[i]=display(r*m[0]+g*m[1]+b*m[2])
  output[i+1]=display(r*m[3]+g*m[4]+b*m[5])
  output[i+2]=display(r*m[6]+g*m[7]+b*m[8])
  output[i+3]=bytes[i+3]
 }
 return output
}

function difference([a,b],i){
 return Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))
}
export function targetContrast(original,candidate,board){
 const length=original[0].length
 assert([original,candidate].every(pair=>pair.length===2&&pair.every(b=>b?.length===length)))
 // Build one mask in native RGB before any of the five display transforms.
 // A vanishing target must still count towards the denominator.
 const mask=[]
 for(let i=0;i<length;i+=4)if(Math.max(difference(original,i),difference(candidate,i))>=8)mask.push(i)
 assert(mask.length,'Neither view includes the target')
 const channels={}
 for(const [column,key] of Object.keys(filters).entries()){
  channels[key]=[original,candidate].map((pair,side)=>{
   const images=pair.map(px=>convert(key,px))
   let clear=0,energy=0
   for(const i of mask){
    const peak=difference(images,i)
    if(peak>=20)clear++
    energy+=peak
   }
   board?.(column,side,images[1])
   return {clear,energy}
  })
 }
 return {pixels:mask.length,channels}
}
function region(px,size,window){
 const [w,h]=size,[left,top,right,bottom]=window
 assert(px&&px.length===w*h*4&&left>=0&&left<right&&right<=w&&top>=0&&top<bottom&&bottom<=h)
 const stride=4*(right-left),target=new Uint8ClampedArray(stride*(bottom-top))
 for(let y=top;y<bottom;y++){
  const offset=4*(y*w+left)
  target.set(px.subarray(offset,offset+stride),(y-top)*stride)
 }
 return target
}
async function inspect(names,out){
 const folders=names.map(k=>pathToFileURL(studyFolder(k)+sep))
 const reports=await Promise.all(folders.map(async f=>JSON.parse(await readFile(new URL('capture.json',f)))))
 matchViews(...reports)
 const shots=reports[0].frames.filter(v=>v.name.startsWith('pair-'))
 assert(shots.length&&shots.length*2===reports[0].frames.length)
 const dst=out?studyFolder(out):null
 if(dst)await mkdir(dst)
 const result=[]
 for(const shot of shots){
  const tag=shot.name.slice(5),windows=shot.windows
  assert.equal(windows.length,shot.centre?1:2)
  const groups=[]
  for(const [i,report] of reports.entries()){
   const pair=['empty-','pair-'].map(prefix=>report.frames.find(f=>f.name===prefix+tag))
   assert.equal(pair[0]?.action,'')
   assert.equal(pair[1]?.action,'line')
   for(const f of pair)for(const k of ['pose','size','camera','gun','t','mask','level','settle','centre','zoom'])
    assert.deepEqual(f[k],shot[k],tag+' '+k)
   assert.deepEqual(pair[1].windows,windows)
   const data=[]
   for(const f of pair){
    const px=await loadFrame(folders[i],f)
    assert(px,f.name+' missing')
    data.push(windows.map(box=>region(px,f.size,box)))
   }
   groups.push(data)
  }
  for(const [subject,window] of windows.entries()){
   const team=shot.centre?1:subject,w=window[2]-window[0],h=window[3]-window[1]
   const board=dst?createCanvas(w*5,h*2):null,ctx=board?.getContext('2d')
   const paint=board?((column,side,bytes)=>{
    const image=ctx.createImageData(w,h)
    image.data.set(bytes)
    ctx.putImageData(image,column*w,side*h)
   }):null
   const [before,after]=groups.map(pair=>pair.map(views=>views[subject]))
   const stats=targetContrast(before,after,paint)
   result.push({tag,team,window,...stats})
   if(board)await writeFile(join(dst,tag+'-'+team+'.png'),await board.encode('png'),{flag:'wx'})
  }
 }
 const summary={captures:names,versions:reports.map(r=>r.version),columns:Object.keys(filters),result}
 if(dst)await writeFile(join(dst,'visibility.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx'})
 return summary
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [before,after,output]=process.argv.slice(2)
 console.log(JSON.stringify(await inspect([before,after],output)))
}
