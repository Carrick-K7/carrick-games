import {surface} from './render.js'
import {face,patch,S,C,PI,WHITE} from './geo.js'
let front,side,back
// Physical panes sit beyond the interior trim and in front of the outside mirror.
// Ceramic borders, heat tint, dashboard reflection and very fine laminated edges.
export function glassTexture(kind=0){
 return surface(1024,512,g=>{
  const paint=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
  let tint=g.createLinearGradient(0,0,0,512)
  for(let [p,k] of [[0,'#08283c98'],[.07,'#16405d65'],[.25,'#29748b24'],[.59,'#49859415'],[.82,'#34727b20'],[1,'#16273957']])tint.addColorStop(p,k)
  paint(0,0,1024,512,tint)
  if(kind)paint(0,0,1024,512,kind===2?'#09203336':'#13465a18')
  for(let [x,y,w,a] of [[0,0,38,.15],[152,0,125,.066],[205,0,8,.088],[760,0,82,.065],[933,0,18,.14],[966,0,8,.13]]){
   g.save();g.transform(1,0,-.32,1,x,y)
   const f=g.createLinearGradient(0,0,w,0)
   f.addColorStop(0,'#d1f4ff00');f.addColorStop(.7,'rgba(209,244,255,'+a+')');f.addColorStop(1,'#e2faff03')
   paint(0,0,w,512,f);g.restore()
  }
  if(!kind){
   // Slight dashboard double image, kept below the sightline.
   for(const [dy,w,c] of [[0,26,'#192a3831'],[12,2,'#e4f6ff30'],[17,1,'#91f1ff33'],[34,12,'#e1faff10']]){
    g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(-40,390+dy)
    g.bezierCurveTo(156,442+dy,298,415+dy,520,419+dy);g.quadraticCurveTo(910,433+dy,1080,366+dy);g.stroke()
   }
   for(let s of [-1,1])for(let i=0;i<8;i++)paint(480+s*357+i*9,398-i*1.8*s,6,13,'#23394e21')
   g.save();g.translate(125,412);g.scale(1,.5);g.strokeStyle='#dbf4fb38';g.lineWidth=1.7
   g.beginPath();g.arc(0,0,8,0,2*PI);g.stroke();g.font='9px monospace';g.fillStyle='#d6ecff4f';g.fillText('E1   43R',-5,3);g.restore()
  }
  if(kind===2)for(let j=1;j<14;j++)paint(11,j*36,1002,1.25,'#663a2e8a')
  let w=kind?5:11
  g.lineWidth=w;g.strokeStyle='#0a1119eb';g.strokeRect(0,0,1024,512)
  g.strokeStyle='#9bd7d990';g.lineWidth=1.4;g.strokeRect(w/2,w/2,1024-w,512-w)
  for(let j=0;j<(kind?2:5);j++){
   let y=w/2+3+j*4;g.fillStyle='#0d171e96'
   for(let x=0;x<1024;x+=5)g.fillRect(x+j%2*2,y,3-.48*j,3-.42*j)
  }
 },4,5)
}
export function panes(mid,W,low,ceil,end,articulated){
 front??=glassTexture();side??=glassTexture(1);back??=glassTexture(2)
 const glass=(u,v)=>[mid+(2*u-1)*(W-.201+.166*v),ceil-.025+(low-ceil+.01)*v,-.248-.784*v-.038*S(u*PI),u,v]
 for(let i=0;i<18;i++)patch(glass(i/18,0),glass((i+1)/18,0),glass((i+1)/18,1),glass(i/18,1),front)
 for(let s of [-1,1]){
  const x=mid+s*(W-.03),t=mid+s*(W-.195)
  for(let [a,b,c,d] of [[-.222,.324,.36,-.971],[.301,1.405,1.451,.351],[1.405,end-.326,end,1.451]]){
   if(articulated&&s===1&&a===.301)continue
   face([t,ceil-.028,a],[t,ceil-.028,b],[x,low,c],[x,low,d],WHITE,side)
  }
 }
 face([mid-W+.207,ceil-.045,end-.328],[mid+W-.207,ceil-.045,end-.328],[mid+W-.045,low,end],[mid-W+.045,low,end],WHITE,back)
}
