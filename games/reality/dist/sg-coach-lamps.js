// Rear combination lamps. Idle, night, braking and turn states share their
// physical lens centres. Coordinates are in metres on the rear service hatch.
import {C,S,T,face,wall} from './geo.js'
import {LIT} from './render.js'

const man={x:1.021,w:.194,h:.132,tail:.754,brake:1.028,turn:.89,reverse:.617}
const fittings={
 A22:man,A95:man,'A95-3':man,
 Citaro:{x:1.022,w:.168,h:.093,tail:.957,brake:1.169,turn:1.063,reverse:.851},
 B9TL:{x:1.014,w:.135,h:.135,tail:.989,brake:.989,turn:1.187,reverse:.458,round:true},
 K230UB:{x:1.012,w:.117,h:.117,tail:.604,brake:1.066,turn:.912,reverse:.758,round:true},
 BC12A04:{x:1.017,w:.141,h:.141,tail:.925,brake:.925,turn:1.121,reverse:.729,round:true},
 LCK6126EVG:{x:1.01,w:.126,h:.085,tail:.95,brake:.95,turn:1.202,reverse:.607}
}
const unlit={tail:0x952019,brake:0xa62724,turn:0xa55c23,reverse:0xd7d6be}
export function coachLenses(type,L,s,state='idle',flare){
 const f=fittings[type],x=f.x*s,z=L+(state==='idle'?.029:state==='tail'?.037:.044)
 const panel=(u,v,w,h,col,lit=0,d=0)=>wall(s*u,v,z+d,w,h,0,col,lit)
 const point=(u,v,d=0)=>[s*u,v,z+d]
 const dark=0x12191f,isN12=type==='LCK6126EVG'
 if(state==='idle'){
  if(isN12){
   face(point(.836,.504),point(1.081,.504),point(1.119,1.273),point(1.032,1.416),dark)
   face(point(.836,.504),point(1.032,1.416),point(.926,1.185),null,dark)
  }else if(type==='BC12A04'){
   face(point(.897,.609),point(1.119,.469),point(1.117,1.408),point(.897,1.193),dark)
   panel(1.009,.413,.108,.061,0xb9201b)
  }else if(type==='B9TL'){
   for(const y of [f.tail,f.turn,f.reverse])panel(f.x,y,.167,.167,dark)
   panel(f.x,.632,.072,.063,0xb51e1d)
   panel(.912,3.167,.103,.083,0xab5329)
  }else if(f===man){
   panel(1.013,.822,.219,.563,0xb51e1d)
   panel(.916,.829,.026,.557,0xef3933)
  }else if(type==='Citaro'){
   panel(1.021,1.013,.196,.453,0x951c26)
   panel(1.019,.741,.136,.037,0xcd3324)
  }else panel(f.x,(f.tail+f.brake)/2,f.w+.041,f.brake-f.tail+.179,type==='K230UB'?0x702d55:dark)
 }
 for(const key of state==='idle'?['tail','brake','turn','reverse']:[state]){
  if(state==='idle'&&key==='brake'&&f.tail===f.brake)continue
  const y=f[key],active=state!=='idle'
  const col=active?key==='turn'?0xff9800:key==='tail'?0xff352c:0xff231b:unlit[key]
  const material=active?LIT:0
  if(isN12&&(key==='tail'||key==='brake')){
   const w=key==='brake'?.129:.058
   face(point(1.059-w,.553,.002),point(1.059,.553,.002),point(1.107,1.209,.002),point(1.107-w,1.209,.002),col,material)
   face(point(1.107-w,1.209,.002),point(1.107,1.209,.002),point(1.036,1.343,.002),point(1.036-w,1.343,.002),col,material)
  }else if(f.round){
   const r=f.w*(active&&state!=='tail'?.563:.5),at=a=>[x+r*C(a),y+r*S(a),z+.003]
   for(let i=0;i<10;i++)face(at(T*i/10),at(T*(i+1)/10),[x,y,z+.003],null,col,material)
  }else panel(f.x,y,f.w,f.h,col,material,.003)
  if(!isN12)panel(f.x,y+.022,f.w*.73,active?.025:.016,active?0xffc18a:0xe2ac9b,material,.005)
 }
 if(type==='B9TL'&&state==='turn')panel(.912,3.167,.103,.083,0xff9700,LIT)
 if(flare)wall(x,f.tail,z+.008,.495,.277,0,0xff3320,flare)
}
