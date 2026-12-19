import {C,S,T,PI,face,blob,box,clamp} from './geo.js'
import {surface,LIT} from './render.js'
import {txt} from './paint.js'

// Z223. Ornament, wheel caps and horn pad share the same three-dimensional star proportions.
export function star(g,x,y,d,ink){
 g.save();g.translate(x,y);g.scale(d/100,d/100);g.strokeStyle=g.fillStyle=ink
 g.lineWidth=4.8;g.beginPath();g.arc(0,0,47,0,T);g.stroke()
 for(let j=0;j<3;j++){
  g.beginPath();g.moveTo(0,-47);g.lineTo(6,2);g.lineTo(0,6);g.lineTo(-6,2);g.fill()
  g.rotate(T/3)
 }
 g.restore()
}
export function ornament(x,y,z,r=.037){
 const p=(a,b,d=0)=>[x+b*S(a),y+b*C(a),z+d]
 const plinth=y-r-.018
 blob(x,plinth,z,.028,.008,.032,0x60666c,20,5)
 blob(x,plinth+.004,z,.023,.006,.027,0xe2dbcc,20,5)
 box(x,plinth+.011,z,.01,.022,.008,0xc3b7a2)
 for(let i=0;i<48;i++){
  const a=i*T/48,b=(i+1)*T/48
  face(p(a,r),p(b,r),p(b,r*.912),p(a,r*.912),0xf4f5ff,0,.9+.28*C(a*2))
  face(p(a,r),p(b,r),p(b,r,.0034),p(a,r,.0034),0x7c858d)
 }
 for(let i=0;i<3;i++){
  const a=i*T/3
  for(let s of [-1,1])face(p(a,r*.953,.001),p(a+s*1.3,r*.13),p(0,0,.003),null,s===1?0xfffcf1:0x9da9af)
 }
}
export function pillarMark(){
 return surface(128,128,g=>{
  g.lineJoin='round';g.lineWidth=9;g.strokeStyle='#4b4542';g.fillStyle='#28282d'
  g.beginPath();g.moveTo(64,5);g.quadraticCurveTo(12,25,7,93);g.quadraticCurveTo(64,130,121,93);g.quadraticCurveTo(116,25,64,5)
  g.fill();g.stroke();g.strokeStyle='#fbf1db';g.lineWidth=5;g.stroke()
  for(let [h,w] of [[37,44],[62,30]]){
   g.beginPath();g.moveTo(64-w,94);g.lineTo(64-w*.55,h);g.lineTo(64,h+32);g.lineTo(64+w*.55,h);g.lineTo(64+w,94);g.stroke()
  }
 })
}
export function limoSkin(m,front){
 return surface(1024,512,g=>{
  const grad=(a,b,cols)=>{
   const f=g.createLinearGradient(0,a,0,b)
   cols.forEach((k,i)=>f.addColorStop(i/(cols.length-1),k));return f
  }
  const box2=(x,y,w,h,r,c)=>{g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
  const poly=(v,c,line,w)=>{
   g.beginPath();v.forEach(([x,y])=>g.lineTo(x,y));g.closePath()
   g.fillStyle=c;g.fill();if(line){g.strokeStyle=line;g.lineWidth=w;g.stroke()}
  }
  g.lineJoin='round';g.lineCap='round'
  box2(0,0,1024,512,0,grad(0,512,['#e4cfb4','#b9a48c','#806955','#131824','#414652','#131922','#080b10','#2d3138','#505663','#11141b']))
  const chrome=grad(25,310,['#fffdf6','#777b81','#eef4ff','#abb6c7','#434651','#f2e5ce','#a69d92'])
  box2(0,66,1024,285,0,grad(66,347,['#202430','#363943','#1c2027','#0b0e18','#262930']))
  box2(0,65,1024,2,0,'#edcfad')
  for(let s of [1,-1]){
   g.save();if(s===-1){g.translate(1024,0);g.scale(-1,1)}
   if(front){
    const lamp=[[764,75],[796,54],[942,22],[1006,30],[999,82],[972,116],[834,134],[781,126]]
    poly(lamp,'#07131f',chrome,6)
    poly([[780,83],[815,64],[961,34],[988,41],[966,93],[821,112]],grad(34,120,['#193549','#88b2cb','#1b2738','#142030']))
    poly([[761,348],[814,322],[948,295],[978,309],[968,406],[807,425],[755,408]],'#060a10',chrome,9)
    for(let i=0;i<7;i++)box2(797+i*23,357-i*4,7,47+i*1.7,2,'#343a42')
   }else{
    poly([[573,142],[649,116],[842,64],[981,38],[1018,54],[997,144],[941,167],[804,160],[651,149]],grad(67,166,['#65111f','#ef1836','#711025','#250b13']),'#3d141a',5)
    for(let i=0;i<16;i++){
     let y=143-i*4.5
     for(let j=0;j<Math.min(6,1+Math.floor(i/2));j++)box2(648+i*21,y+j*10,14,6,3,j===0?'#ffe5dd':'#ff5260')
    }
    box2(724,397,221,56,24,chrome);box2(734,404,199,41,19,'#13151b');box2(836,400,5,49,2,chrome)
   }
   g.restore()
  }
  if(front){
   poly([[268,51],[293,31],[731,31],[756,51],[774,264],[756,292],[268,292],[250,264]],'#0c1017',chrome,14)
   for(let i=-17;i<=17;i++){
    box2(509+i*13.6,49,5,223,2,chrome)
    box2(509+i*13.6,52,1,218,1,'#f9fcf9')
   }
   box2(509,50,7,240,0,chrome)
   box2(367,20,290,32,5,chrome)
   txt(g,'M A Y B A C H',512,37,20,'#1e2025',239,700)
   box2(266,344,492,93,17,'#07090f')
   for(let j=-15;j<=15;j++)box2(509+15*j,347,7,89,2,chrome)
  }else{
   star(g,512,78,65,chrome)
   txt(g,'M A Y B A C H',317,92,23,'#e4e9f4',164,700);txt(g,'S  6 8 0',717,92,23,'#eef3fe',115,600)
   poly([[259,165],[764,165],[684,289],[340,289]],'#12171e')
   box2(325,170,374,5,2,chrome)
  }
  const y=front?276:229
  box2(381,y-45,262,90,6,'#080b13');box2(392,y-39,240,78,4,'#d8e9ff')
  box2(395,y-36,234,72,3,'#113570')
  txt(g,'粤B·S680M',512,y+1,46,'#fff',211,700)
  box2(40,467,944,6,2,chrome)
 })
}
// Raised chrome ribs, optical modules, intake edges and diamond emitters on the actual curved nose/tail.
export function limoDetail(dir,stroke,disc){
 const silver=0xdce2e7,chrome=0xf8f7f1,dark=0x343842
 if(dir<0){
  for(let j=-17;j<=17;j++){
   const u=j*.02657
   for(const [offset,col] of [[0,0x595e6b],[.004,0xe8eaf5]]){
    const x=u+offset
    for(let i=0;i<12;i++){
     const y=.102+i*.036
     if(Math.abs(x)<.251&&y>.424)continue
     stroke([[x-.003,y],[x+.002,y]],.037,col,.007+offset)
    }
   }
  }
  for(let s of [-1,1]){
   stroke([[s*.235,.066],[s*.39,.067],[s*.458,.08],[s*.48,.125],[s*.5,.483],[s*.467,.556],[s*.261,.564]],.022,silver,.011)
   stroke([[s*.518,.152],[s*.603,.105],[s*.845,.061],[s*.946,.063]],.016,0xe9faff,.014,LIT)
   for(let i=0;i<3;i++){
    const x=s*(.612+i*.114),y=.193-.022*i
    for(let [r,b,col,glow] of [[1,.009,0x72828d,0],[.84,.012,0x182338,0],[.51,.015,0x96baca,0],[.28,.018,0xe0faff,LIT]])
     disc(x,y,.047*r,.046*r,b,col,glow,22)
   }
   stroke([[s*.489,.83],[s*.576,.831],[s*.888,.788],[s*.923,.63]],.012,silver,.009)
   stroke([[s*.52,.683],[s*.59,.632],[s*.881,.588]],.015,chrome,.007)
   for(let u of [.37,.845])disc(u*s,.605,.014,.017,.006,dark)
  }
  disc(0,.179,.028,.034,.013,dark);disc(0,.179,.02,.026,.014,0x111820)
 }else{
  for(let s of [-1,1]){
   stroke([[0,.276],[s*.291,.253],[s*.67,.144],[s*.928,.085]],.014,silver,.01)
   stroke([[s*.217,.274],[s*.781,.136],[s*.973,.119]],.012,0xff162f,.014,LIT)
   stroke([[s*.319,.288],[s*.784,.297],[s*.918,.263]],.012,0xff3131,.015,LIT)
   stroke([[s*.469,.719],[s*.839,.705]],.018,0xba1922,.012)
   stroke([[0,.89],[s*.341,.887],[s*.895,.844]],.01,chrome,.011)
   for(let i=0;i<12;i++)disc(s*(.37+i*.047),.265-i*.007,.01,.009,.013,0xff4930,LIT,8)
  }
 }
}
export function forgedWheel(pt,ring,d,u){
 const bands=[[.03,.023,0x474e58],[.057,.025,0xe9edf0],[.072,.024,0xf8f9f4],[.076,.023,0x494d58],[.079,.021,0xdfddd3],[.138,.015,0xc4c2be],[.174,.013,0x8b8f98],[.189,.013,0xfaf0e5],[.193,.011,0x8e96a6],[.196,.009,0xf8fbfc]]
 for(let i=1;i<bands.length;i++){
  const [a,x]=bands[i-1],[b,y,col]=bands[i]
  for(let j=0;j<96;j++){
   const k=j*T/96,q=k+T/96,sheen=.84+.17*S(k*2+.6)+.09*C(k*4)
   face(pt(k,a,d+x),pt(q,a,d+x),pt(q,b,d+y),pt(k,b,d+y),col,0,sheen)
  }
 }
 for(let j=0;j<24;j++){
  const a=T*j/24
  for(let [l,r,col,h] of [[-.087,.044,0xdbdbd9,0],[.044,.08,0xffffff,.001],[-.119,-.087,0x505764,-.003]])
   face(pt(a+l,.195,d+.009),pt(a+r,.195,d+.009),pt(a+r,u-.01,d+.009+h),pt(a+l,u-.01,d+.009+h),col,0,.87+.18*S(a*3))
 }
 ring(d+.01,u-.012,d+.013,u-.009,0xd3d9dd)
}

