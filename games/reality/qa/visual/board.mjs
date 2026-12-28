// Contact sheet of the actual generated interior maps, before rasterization.
// The label reports code values, not linear light, nits or reflectance.
import {createCanvas,GlobalFonts} from '@napi-rs/canvas'
import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const [site,out]=process.argv.slice(2)
if(site!=='lobby'||!out)throw Error('node qa/visual/board.mjs lobby outputPrefix')
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC')
globalThis.document={createElement:()=>createCanvas(1,1),getElementById:()=>null}
const {materials}=await import('../../dist/render.js')
const {finish,prepareLift}=await import('../../dist/sg-lift-art.js')
prepareLift()
const entries=[
 ['地砖',finish.tile],['顶板',finish.ceiling],['公告栏',finish.board],
 ['左墙',finish.walls[0]],['背墙',finish.walls[1]],['右墙',finish.walls[2]],
 ['左门扇',finish.steel[0]],['右门扇',finish.steel[1]],['信箱',finish.mail]
]
function inspect(map){
 const {c,flags,mips}=map,w=c.width,h=c.height
 const rgba=c.getContext('2d').getImageData(0,0,w,h).data
 const hist=new Uint32Array(256)
 for(let i=0;i<rgba.length;i+=4){
  const luma=Math.round(.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2])
  hist[luma]++
  assert.equal(rgba[i+3],255)
 }
 const percentile=p=>{
  let sum=0
  for(let i=0;i<256;i++)if((sum+=hist[i])>=p*w*h)return i
 }
 const levels=[.05,.5,.95].map(percentile)
 const hash=createHash('sha256').update(rgba).digest('hex')
 return {hash,w,h,flags,mips,levels,clipped:hist[0]+hist[255]}
}
const sheet=createCanvas(3456,2100),g=sheet.getContext('2d')
const fill=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)}
const label=(x,y,size,color,text)=>{
 g.fillStyle=color
 g.font=size+'px "Noto Sans CJK SC",sans-serif'
 g.fillText(text,x,y)
}
fill(0,0,sheet.width,sheet.height,'#10191f')
label(64,73,40,'#faf3dc','新加坡  /  裕廊西 621   ·   门厅材料')
label(64,122,24,'#a8c1ce','CARRICK REALITY     /     表面贴图原尺寸 1∶1     /     左为白天，右为夜间     /     Y′ 为 8 位亮度的第 5、50、95 百分位')
const records=entries.map(([name,id],i)=>{
 const x=64+i%3*1120,y=170+Math.floor(i/3)*634
 fill(x,y,1088,608,'#1e2b32')
 const day=materials[id],night=materials[day.night]
 const pair=[day,night].map((m,k)=>{
  const data=inspect(m)
  assert(data.w<=512&&data.h<=512)
  const u=x+24+528*k
  const t=y+69
  fill(u,t,512,512,'#152229')
  g.drawImage(m.c,u+(512-data.w)/2,t+(512-data.h)/2)
  label(u+(k?0:309),y+45,20,k?'#9bc3e7':'#c2d4d7',(k?'夜':'昼')+'  Y′ '+data.levels.join(' / '))
  return data
 })
 label(x+24,y+45,27,'#f2ebda',name+'    '+pair[0].w+' × '+pair[0].h)
 assert.equal(pair[0].w,pair[1].w)
 assert.equal(pair[0].h,pair[1].h)
 assert.notEqual(pair[0].hash,pair[1].hash)
 return {name,day:pair[0],night:pair[1]}
})
writeFileSync(out+'.png',sheet.toBuffer('image/png'),{flag:'wx'})
writeFileSync(out+'.json',JSON.stringify(records,null,1)+'\n',{flag:'wx'})
console.log(records.length,'pairs at 1:1,',records.map(r=>r.day.clipped+r.night.clipped).reduce((a,b)=>a+b,0),'black or white pixels')
