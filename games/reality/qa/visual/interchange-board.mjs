// Full-size day and night samples from the installed Boon Lay finish sheets.
import {writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createCanvas,GlobalFonts} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
globalThis.document={createElement:()=>createCanvas(1,1),getElementById:()=>null}
const {materials,tones}=await import('../../dist/render.js')
const {hallSurfaces}=await import('../../dist/sg-boon-fixtures.js')
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC')
const out=process.argv[2]
assert(out)
const master=createCanvas(4296,2352),g=master.getContext('2d')
const ink=(x,y,size,color,s)=>{
 g.fillStyle=color;g.font=size+'px "Noto Sans CJK SC",sans-serif';g.fillText(s,x,y)
}
const sha=p=>createHash('sha256').update(p).digest('hex')
g.fillStyle='#182d32';g.fillRect(0,0,master.width,master.height)
ink(56,89,49,'#f7edcd','新加坡     /     文礼换乘站与等候区')
ink(56,142,26,'#afcdd0','CARRICK REALITY      /      左右两组均为实际贴图原尺寸。灯具与地面反射沿同一组轴线排列。')
const {floor,ceiling,tactile,back,screen,metal,slab,louvre,glazing}=hallSurfaces()
const proof=[]
for(const [name,id,x0,y0,col=0xffffff]of [
 ['地面',floor,0,234],['顶板',ceiling,1056,234],['隔屏',screen,1599,234],
 ['孔板',back,0,1353],['扶手',metal,560,1353],['导盲砖',tactile,1138,1353,0xf5c639],
 ['车道顶板',slab,0,1784],['回风百叶',louvre,1056,1784],
 ['站台玻璃',glazing,1582,938]
]){
 const map=mode=>{
  const {c,flags,mips}=materials[mode===2?materials[id].night??id:id]
  const w=c.width,h=c.height,raw=c.getContext('2d').getImageData(0,0,w,h).data
  const image=g.createImageData(w,h),p=image.data,bins=new Uint32Array(256)
  const alpha=[255,0],pass=flags&4
  let clear=0
  const tint=[col>>16,col>>8&255,col&255]
  for(let k=0;k<p.length;k+=4){
   for(let j=0;j<3;j++)p[k+j]=raw[k+j]*(flags&2?1:tones[mode].light[j])*tint[j]/255
   if(pass){
    const a=raw[k+3],i=(k>>>2)%w,j=(k>>>2)/w|0
    alpha[0]=Math.min(alpha[0],a);alpha[1]=Math.max(alpha[1],a)
    if(a<96)clear++
    const grey=(((i>>6)+(j>>6))&1)?174:83
    for(let ch=0;ch<3;ch++)p[k+ch]=(p[k+ch]*a+(255-a)*grey)/255
   }else assert.equal(raw[k+3],255)
   p[k+3]=255
   bins[Math.round(.2126*p[k]+.7152*p[k+1]+.0722*p[k+2])]++
  }
  const levels=[.05,.5,.95].map(u=>{
   let n=0
   for(let i=0;i<256;i++)if((n+=bins[i])>=u*w*h)return i
  })
  const x=(mode===0?56:2192)+x0
  ink(x,y0-23,26,'#eeeada',(mode?'夜间':'日间')+'     /     '+name+'     '+w+' × '+h)
  g.putImageData(image,x,y0)
  return {w,h,flags,mips,tint,levels,...(pass?{alpha,clear}:{}),source:sha(raw),hash:sha(p),clipped:bins[0]+bins[255]}
 }
 proof.push({name,day:map(0),night:map(2)})
}
ink(1660,2098,29,'#afcdd0','西厅六组月台，东厅九组。')
ink(1660,2157,29,'#afcdd0','导盲砖以 B3 区为例。')
ink(1660,2216,29,'#afcdd0','玻璃下铺灰格，便于检查透光。')
writeFileSync(out+'.json',JSON.stringify(proof,null,1)+'\n',{flag:'wx'})
writeFileSync(out+'.png',master.toBuffer('image/png'),{flag:'wx'})
for(const row of proof)console.log(row.name,row.day.levels,row.night.levels,row.day.clipped,row.night.clipped)
