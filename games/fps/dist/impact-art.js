import * as T from './vendor/three.module.js'
import {texture} from './geo.js?v=2.22.50'

// One atlas for every receiver. The second sheet packs relief, roughness
// and exposed metal in linear RGB. Both sheets use the same contours.
const tau=Math.PI*2
function etch(a,b,tile){
 let seed=0x31f4a76+tile*739
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
 const range=(l,h)=>l+(h-l)*rnd()
 const row=tile>>3,metal=row===0,wood=row===2,yard=row===3,wet=tile>=28
 const pair=b?[a,b]:[a]
 for(const c of pair){
  c.save();c.translate(64+(tile%8)*128,64+row*128)
  c.beginPath();c.rect(-61,-61,122,122);c.clip()
 }
 function ink(points,color,surface='#80ef00'){
  for(const c of pair){
   c.beginPath()
   for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
   c.closePath();c.fillStyle=c===a?color:surface;c.fill()
  }
 }
 function rock(x,y,w,h,count,rough=.25){
  const p=[],offset=rnd()*tau
  for(let i=0;i<count;i++){
   const theta=offset+tau*i/count,r=range(1-rough,1+rough)
   p.push(x+Math.cos(theta)*w*r,y+Math.sin(theta)*h*r)
  }
  return p
 }
 function stroke(x,y,l,t,w,color,surface){
  const u=l*Math.cos(t),v=l*Math.sin(t),m=w*Math.sin(t),n=w*Math.cos(t)
  ink([x,y,x+.22*u-m,y+.22*v+n,x+u,y+v,x+.42*u+m*.6,y+.42*v-n*.6],color,surface)
 }
 if(wood){
  // The grain lies along the board, even when the contact is on a side.
  for(let i=0;i<37;i++){
   const x=range(-13,13),y=range(-18,18),t=range(-.085,.085)+(i%2?Math.PI:0)
   stroke(x,y,range(11,51),t,range(.33,2.6),'#473224','#508900')
   stroke(x,y+.8,range(10,46),t,range(.31,1.2),i%4?'#cd975c':'#f3c689','#a7b600')
  }
  ink(rock(0,1,26,14,25,.45),'#956034','#48cc00')
  for(let i=0;i<21;i++){
   const x=range(-22,4),y=range(-12,12)
   stroke(x,y,range(11,39),range(-.063,.063),range(.46,2.4),['#5d3719','#f4c48c','#d59354'][i%3],'#cbb800')
  }
 }else if(metal){
  // Paint torn along a short tangent, separated from the exposed alloy.
  const t=range(-.26,.26)
  ink(rock(4,0,26,16,25,.31),'#464446','#7b9e46')
  for(let i=0;i<24;i++){
   const y=range(-13,13),x=range(-11,6)
   stroke(x,y,range(16,51),t+range(-.22,.22),range(.4,2.7),i%2?'#999c98':'#272822','#606ba8')
   stroke(x,y+1,range(14,44),t,.57,'#e1e4e1','#b642f0')
  }
  ink(rock(3,0,18,12,21,.24),'#c8ceca','#be4ce5')
  ink(rock(2,-1,14,10,17,.16),'#727878','#493896')
 }else{
  if(!yard){
   for(let i=0;i<7;i++){
    const t=tau*(i+rnd())/7,x=22*Math.cos(t),y=22*Math.sin(t)
    stroke(x*.67,y*.67,18,t,1.18,'#46433b','#3eff00')
    stroke(x*1.36,y*1.36,range(7,29),t+range(-.56,.56),.72,'#625d56','#58ff00')
   }
  }
  const sides=yard?36:13+tile%6
  ink(rock(0,0,34,31,sides,.26),wet?'#444541':yard?'#68635b':'#78746a',wet?'#794800':'#6be400')
  ink(rock(1,1,27,23,17,.31),wet?'#353532':yard?'#847259':'#c2b9a5',wet?'#4e3700':'#9dd800')
  for(let i=0;i<73;i++){
   const t=tau*rnd(),r=13+38*rnd()**2,x=r*Math.cos(t),y=r*Math.sin(t)
   const size=range(1.1,6.1)*(1.23-r*.013)
   const shade=wet?['#75878d','#31322c','#555651']:yard?['#aa9676','#433e34','#7e7463']:['#ece6d6','#504e45','#9e9787']
   ink(rock(x,y,size,size*.73,5,.36),shade[i%3],wet?'#942e00':i%3?'#6ce300':'#bfee00')
  }
  ink(rock(0,0,18,16,15,.29),wet?'#161c21':yard?'#483d31':'#635e56',wet?'#371500':'#37c700')
  if(wet){
   ink(rock(-1,-1,12,11,19,.062),'#343e40','#312000')
   stroke(-11,4,18,.088,1.74,'#97a4a5','#420f00')
  }
 }
 if(!wet){
  ink(rock(0,0,metal?10:12,wood?8:10,18,.27),wood?'#452d1e':'#353533','#219900')
  ink(rock(0,-1,8,7,17,.19),wood?'#291810':yard?'#31251d':'#121415','#0bb600')
  stroke(-6,6,11,.037,1,metal?'#f2e9d3':wood?'#ce8b53':'#a19d91',metal?'#dd39fe':'#95cf00')
 }
 for(const c of pair)c.restore()
}


// Fracture the clean cut lines at three length scales. Both the paint
// break and the relief move by the same amount. Small aggregate catches
// the light. Fibres are much longer along the grain than across it.
function grain(c,plate){
 const w=1024,h=512
 const copy=c.getImageData(0,0,w,h),base=copy.data
 const response=plate?.getImageData(0,0,w,h),rgb=response?.data
 const original=base.slice(),mask=rgb?.slice()
 const noise=new Float32Array(128*128)
 let seed=75621
 for(let i=0;i<noise.length;i++)noise[i]=((seed=Math.imul(seed,1664525)+1013904223)>>>8)/8388608-1
 for(let y=3;y<h-3;y++){
  const v=y&127,row=y>>7,wood=row===2,steel=!row
  const dy=(y&127)<<7
  if(v<4||v>123)continue
  for(let x=4;x<w-4;x++){
   const u=x&127
   if(u<4||u>123)continue
   const i=(y*w+x)*4
   if(!(original[i+3]||original[i-5]||original[i+11]||original[i+8195]||original[i-8189]))continue
   const big=noise[(((y>>2)*128+(x>>(wood?4:2)))+13)&16383]
   const mid=noise[((((x+(y>>2))>>(wood?3:1))*128+(y>>1))+734)&16383]
   const dust=noise[(dy+u+(x>>7)*2113+row*691)&16383]
   const split=noise[(dy+(wood?u>>2:u)+row*1271)&16383]
   const amp=steel?.61:wood?.83:1.48
   const dx=Math.round(amp*(1.3*big+split+.98*dust))
   const dz=Math.round((wood?.51:amp)*(mid*1.51+split-dust))
   const j=i+(dx+w*dz)*4
   if(!original[j+3]){base[i+3]=0;continue}
   const light=(wood?split:dust)*(steel?33:37)+big*21+mid*15
   for(let k=0;k<3;k++){
    const main=original[j+k],near=original[j+k+(x&1?4:-4)]
    const b=(main*7+near)/8
    base[i+k]=b+light*(.27+.004*b)
   }
   base[i+3]=original[j+3]<70?0:original[j+3]
   if(rgb){
    rgb[i]=mask[j]+light*.56
    rgb[i+1]=mask[j+1]+split*21-mid*9
    rgb[i+2]=mask[j+2]
   }
  }
 }
 c.putImageData(copy,0,0)
 if(plate)plate.putImageData(response,0,0)
}

export function impressions(software){
 const plate=software?null:texture(1024,512,c=>{c.fillStyle='#80fa00';c.fillRect(0,0,1024,512)})
 const data=plate?.image.getContext('2d')
 const map=texture(1024,512,c=>{
  for(let i=0;i<32;i++)etch(c,data,i)
  grain(c,data)
 })
 map.anisotropy=4
 if(plate)plate.anisotropy=4
 const opts={map,alphaTest:.28,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}
 if(plate)plate.colorSpace=T.NoColorSpace
 const mat=software?new T.MeshLambertMaterial(opts):new T.MeshStandardMaterial({
  ...opts,bumpMap:plate,bumpScale:.00167,roughnessMap:plate,metalnessMap:plate,metalness:1,roughness:1
 })
 mat.userData.long=true
 return mat
}
