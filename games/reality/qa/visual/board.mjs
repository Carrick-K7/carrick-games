// Contact sheet of the actual generated interior maps, before rasterization.
// The label reports code values, not linear light, nits or reflectance.
import {createCanvas,GlobalFonts} from '@napi-rs/canvas'
import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const [site,out]=process.argv.slice(2)
if(!out)throw Error('node qa/visual/board.mjs site outputPrefix')
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC')
globalThis.document={createElement:()=>createCanvas(1,1),getElementById:()=>null}
const {materials}=await import('../../dist/render.js')
async function select(){
 if(site==='foyer'){
  const {prepareFoyer}=await import('../../dist/cloud-foyer-art.js')
  const s=prepareFoyer()
  return ['坂田云谷 3B   ·   首层门厅',[
   ['洞石',s.stone],['对纹背墙',s.slab],['地砖',s.floor],['木饰面',s.walnut],
   ['古铜',s.bronze],['通透玻璃',s.glass],['门楣',s.number],['接待牌',s.register],
   ['嵌入地垫',s.mat],['外廊铺地',s.apron]
  ]]
 }
 if(site==='cloud'){
  const {prepareKitchen}=await import('../../dist/cloud-oven-art.js')
  const s=prepareKitchen()
  return ['坂田云谷 3B   ·   B203 烘焙橱窗',[
   ['橡木',s.oak],['釉砖',s.rear],['地面',s.floor],
   ['橱窗',s.glass],['金属',s.brass],['展示卡',s.labels],['台面',s.quartz]
  ]]
 }
 if(site==='lobby'){
  const {finish,prepareLift}=await import('../../dist/sg-lift-art.js')
  prepareLift()
  return ['裕廊西 621   ·   门厅材料',[
   ['地砖',finish.tile],['顶板',finish.ceiling],['公告栏',finish.board],
   ['左墙',finish.walls[0]],['背墙',finish.walls[1]],['右墙',finish.walls[2]],
   ['左门扇',finish.steel[0]],['右门扇',finish.steel[1]],['信箱',finish.mail]
  ]]
 }
 if(site==='window'){
  const {stock:s,makeWindow}=await import('../../dist/sg-tailor-art.js')
  makeWindow()
  return ['丹戎巴葛路 78   ·   橱窗与陈列',[
   ['墙板',s.panels],['地板',s.floor],['人字呢',s.twill],['衣料',s.bolt],
   ['内衬',s.lining],['胡桃木',s.walnut],['铜饰',s.metal],['台面',s.top],
   ['地垫',s.mat],['门玻璃',s.glass]
  ]]
 }
 if(site==='deck'){
  const {fixtures:s,prepareDeck}=await import('../../dist/sg-jm16-light.js')
  prepareDeck()
  return ['裕廊西 659   ·   停车楼',[
   ['楼板',s.slab],['顶面',s.ceiling],['后墙',s.back],
   ['混凝土',s.concrete],['外饰',s.render],['屋面',s.membrane]
  ]]
 }
 if(site==='medicine'){
  const {envelope:s,prepareCurtain}=await import('../../dist/sg-ntu-light.js')
  prepareCurtain()
  return ['南洋理工大学   ·   医学院幕墙',[
   ['层间带',s.skirt],['压板',s.trim],['遮阳帘',s.blind],
   ['窗洞',s.reveal],['内墙',s.wall],['玻璃',s.glass]
  ]]
 }
 throw Error('Unknown material set '+site)
}
const [title,entries]=await select()
function inspect(map){
 const {c,flags,mips}=map,w=c.width,h=c.height
 const rgba=c.getContext('2d').getImageData(0,0,w,h).data
 const hist=new Uint32Array(256)
 let lo=255,hi=0
 for(let i=0;i<rgba.length;i+=4){
  const luma=Math.round(.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2])
  hist[luma]++
  lo=Math.min(lo,rgba[i+3]);hi=Math.max(hi,rgba[i+3])
 }
 if(flags&4)assert(lo>0&&lo<hi&&hi<255)
 else assert.equal(lo,255)
 const percentile=p=>{
  let sum=0
  for(let i=0;i<256;i++)if((sum+=hist[i])>=p*w*h)return i
 }
 const levels=[.05,.5,.95].map(percentile)
 const hash=createHash('sha256').update(rgba).digest('hex')
 return {hash,w,h,flags,mips,levels,clipped:hist[0]+hist[255],...(flags&4?{alpha:[lo,hi]}:{})}
}
const cols=site==='cloud'?2:entries.length%3===0?3:2
const side=site==='cloud'||site==='foyer'?1024:512,stride=side*2+96
const sheet=createCanvas(96+cols*stride,198+Math.ceil(entries.length/cols)*634),g=sheet.getContext('2d')
const fill=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)}
const label=(x,y,size,color,text)=>{
 g.fillStyle=color
 g.font=size+'px "Noto Sans CJK SC",sans-serif'
 g.fillText(text,x,y)
}
fill(0,0,sheet.width,sheet.height,'#10191f')
label(64,73,40,'#faf3dc',(site==='cloud'||site==='foyer'?'深圳':'新加坡')+'  /  '+title)
label(64,122,24,'#a8c1ce','CARRICK REALITY     /     表面贴图原尺寸 1∶1     /     左为白天，右为夜间     /     Y′ 为 8 位亮度的第 5、50、95 百分位')
const records=entries.map(([name,id],i)=>{
 const x=64+i%cols*stride,y=170+Math.floor(i/cols)*634
 fill(x,y,stride-32,608,'#1e2b32')
 const day=materials[id],night=materials[day.night]
 const pair=[day,night].map((m,k)=>{
  const data=inspect(m)
  assert(data.w<=side&&data.h<=512)
  const u=x+24+(side+16)*k
  const t=y+69
  fill(u,t,side,512,'#152229')
  if(data.alpha){
   for(let a=0;a<data.w;a+=32)for(let b=0;b<data.h;b+=32){
    const even=(a+b)%64===0
    fill(u+(side-data.w)/2+a,t+(512-data.h)/2+b,32,32,even?'#233344':'#626568')
   }
   label(u+22,t+494,20,'#bbcede','透明度通道  '+data.alpha.join(' – ')+' / 255')
  }
  g.drawImage(m.c,u+(side-data.w)/2,t+(512-data.h)/2)
  label(u+(k?0:side-203),y+45,20,k?'#9bc3e7':'#c2d4d7',(k?'夜':'昼')+'  Y′ '+data.levels.join(' / '))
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
