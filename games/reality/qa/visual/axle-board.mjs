// One shared tyre atlas, shown at native resolution under the clear-day
// and night multipliers. Exclude unused padding from the pixel statistics.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {createCanvas,GlobalFonts} from '@napi-rs/canvas'

GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC')
globalThis.document={createElement:()=>createCanvas(1,1),getElementById:()=>null}
const {materials,setCollector,tones}=await import('../../dist/render.js')
const {buildA22Gear}=await import('../../dist/sg-a22-running.js')
const output=process.argv[2]
assert(output)
setCollector(batch=>batch)
const {near}=buildA22Gear([-1,1])
setCollector(null)
const [id]=near[0][0].keys()
const {c,flags,mips}=materials[id]
const w=c.width,h=c.height
const sha=data=>createHash('sha256').update(data).digest('hex')
const source=sha(c.getContext('2d').getImageData(0,0,w,h).data)
const sheet=createCanvas(2240,1360),g=sheet.getContext('2d')
function caption(x,y,size,ink,content){
 g.font=size+'px "Noto Sans CJK SC",sans-serif';g.fillStyle=ink;g.fillText(content,x,y)
}
g.fillStyle='#0f171d';g.fillRect(0,0,2240,1360)
caption(64,80,43,'#f4ead5','新加坡  /  MAN A22     ·     轮胎与钢盘的共享贴图')
caption(64,132,25,'#a5bcc7','CARRICK REALITY     /     原尺寸 1024 × 1024     /     只乘晴天、夜间的环境色，不含顶点着色和街区阴影')
function lit(mode){
 const light=tones[mode].light,im=c.getContext('2d').getImageData(0,0,w,h),p=im.data
 const bins=new Uint32Array(256)
 let samples=0
 for(let i=0;i<p.length;i+=4){
  const x=i/4%w,y=Math.floor(i/4/w)
  assert.equal(p[i+3],255)
  if(abs(y-48)>30&&(x-w/2)**2+(y-h/2)**2>(462*1024/1248)**2){
   p[i+3]=0
   continue
  }
  for(let j=0;j<3;j++)p[i+j]*=light[j]
  bins[Math.round(.2126*p[i]+.7152*p[i+1]+.0722*p[i+2])]++
  samples++
 }
 const levels=[.05,.5,.95].map(t=>{
  let count=0
  for(let i=0;i<256;i++)if((count+=bins[i])>=samples*t)return i
 })
 const left=64+mode*544
 g.fillStyle='#192631';g.fillRect(left-14,185,1053,1136)
 const layer=createCanvas(w,h)
 layer.getContext('2d').putImageData(im,0,0)
 g.drawImage(layer,left,240)
 caption(left+14,224,26,'#e1e6e3',mode?'夜间':'白天')
 caption(left+690,224,23,'#e1e6e3','Y′   5 / 50 / 95 %       '+levels.join(' / '))
 caption(left+14,1290,21,'#94acba','上方为胎面展开纹理，轮胎侧面与轮毂沿同一轴心取样')
 return {w,h,flags,mips,samples,source,light,clipped:bins[0]+bins[255],hash:sha(p),levels}
}
const {abs}=Math
const record=[{name:'A22',day:lit(0),night:lit(2)}]
writeFileSync(output+'.png',sheet.toBuffer('image/png'),{flag:'wx'})
writeFileSync(output+'.json',JSON.stringify(record,null,1)+'\n',{flag:'wx'})
console.log(record[0].day.samples,record[0].night.levels)
