// Show unlit detail and the game's ambient multiplier separately from
// projected shadows and view-dependent sheen. The road stays opaque.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {createCanvas,GlobalFonts} from '@napi-rs/canvas'
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC')
globalThis.document={createElement:()=>createCanvas(1,1),getElementById:()=>null}
const render=await import('../../dist/render.js')
const {exposedLane}=await import('../../dist/sg-aggregate.js')
const {precipitation}=await import('../../dist/sg-atmosphere.js')
const {rainOptions}=await import('../../dist/sg-weather.js')
const output=process.argv[2]
assert(output)
const dry=render.materials[exposedLane()],wet=render.materials[dry.wet]
const sha=data=>createHash('sha256').update(data).digest('hex')
const sheet=createCanvas(5392,2320),g=sheet.getContext('2d')
function caption(x,y,size,ink,content){
 g.fillStyle=ink;g.font=size+'px "Noto Sans CJK SC",sans-serif';g.fillText(content,x,y)
}
g.fillStyle='#0b191e';g.fillRect(0,0,sheet.width,sheet.height)
caption(54,71,45,'#edece6','CARRICK REALITY     /     新加坡    ·    裕廊西 63 街     /     露天沥青')
caption(54,131,26,'#a6c5bd','同一车道 8 米长，原尺寸 1024 × 2048。分别乘以晴天与大雨的昼夜环境色。此处没有投射阴影和随视角变化的反光。最右为独立水膜权重。')
const detail=createCanvas(1024,2048),layer=detail.getContext('2d')
function expose(map,mode,n,title){
 const {c,flags,mips}=map,w=c.width,h=c.height
 assert(map.mineral&&w===1024&&h===2048&&mips===8&&flags===1)
 const data=c.getContext('2d').getImageData(0,0,w,h),p=data.data,source=sha(p)
 const light=render.tones[mode].light
 let low=255,high=0
 const hist=new Uint32Array(256)
 for(let i=0;i<p.length;i+=4){
  const a=p[i+3]
  low=Math.min(low,a);high=Math.max(high,a)
  if(n===4)p[i]=p[i+1]=p[i+2]=(a-148)*255/107
  else for(let j=0;j<3;j++)p[i+j]*=light[j]
  p[i+3]=255
  hist[Math.round(.2126*p[i]+.7152*p[i+1]+.0722*p[i+2])]++
 }
 const levels=[.05,.5,.95].map(t=>{
  let count=0
  for(let i=0;i<256;i++)if((count+=hist[i])>=t*w*h)return i
 })
 const x=56+n*1064
 layer.putImageData(data,0,0)
 g.drawImage(detail,x,212)
 caption(x,186,29,'#edece6',title)
 caption(x+668,186,21,'#b2c4d5','5 / 50 / 95 %      '+levels.join(' / '))
 const result={w,h,mips,flags,levels,source,light,clipped:hist[0]+hist[255],hash:sha(p),range:[low,high]}
 if(map===dry)assert.equal(low,255)
 else assert(low>=148&&low<170&&high>240)
 return result
}
const rows=[{name:'干燥',day:expose(dry,0,0,'晴天'),night:expose(dry,2,1,'晴朗夜间')}]
precipitation(rainOptions.heavy)
rows.push({name:'湿润',day:expose(wet,0,2,'日间大雨'),night:expose(wet,2,3,'夜间大雨')})
expose(wet,0,4,'水膜覆盖')
writeFileSync(output+'.png',sheet.toBuffer('image/png'),{flag:'wx'})
writeFileSync(output+'.json',JSON.stringify(rows,null,1)+'\n',{flag:'wx'})
console.log(rows.map(({name,day,night})=>[name,day.levels,night.levels,day.range]))
