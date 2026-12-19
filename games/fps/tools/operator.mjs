import {Vector3 as V} from '../dist/vendor/three.module.js'
import {buildProp} from './equipment.mjs'
import {Sculpt,PI,TAU,cos,sin,clip,max,min,abs,vec,sp} from './mesh.mjs'
const soot=0x282621,web=0x494738,pale=0x867e67,ink=0x1e211e,trim=0x5a5649
const size=.001957
function wearer(g,part='main',side=1,light=1.18){
 g.use('uniform',[light,light,light],([x,y,z],n)=>{
  let h=932-y,k=abs(n[0])>abs(n[2])*1.26
  if(part==='back')return [clip(1317+x*.981,1241,1388)/1672,1-clip(h,170,372)/941]
  if(part==='vest')return [clip(356-x*.956,261,451)/1672,1-clip(h,178,401)/941]
  if(part==='thigh'||part==='shin'||part==='boot'){
   const dx=side*(h<=500?50:h<670?54+(h-500)*.112:h<827?73+(h-670)*.056:84);
   let d=(x-side*52)*.9
   if(k){let sx=829+z*.92;
    if(h>825)sx=clip(845+z*.9,h<876?816:740,875)
    else sx=clip(sx,h<690?785:806,h<620?866:878)
    return [sx/1672,1-clip(h,418,929)/941]
   }
   if(h>820)d=clip(d,-22,22)
   if(h>611&&h<693)d=clip(d,-29,29)
   return [(n[2]>0?1317+dx+d:356-dx-d)/1672,1-clip(h,420,929)/941]
  }
  if(part==='head'){
   if(k)return [clip(820+z*.93,757,871)/1672,1-clip(h,11,159)/941]
   return [(n[2]>0?1317+x*.94:356-x*.94)/1672,1-clip(h,11,164)/941]
  }
  if(part==='arm')return [clip(833+z*.49,806,864)/1672,1-clip(h,180,367)/941]
  if(k)return [clip(822+z*.86,749,918)/1672,1-clip(h,151,475)/941]
  return [(n[2]>0?1317+clip(x,-100,100)*.92:356-clip(x,-100,100)*.92)/1672,1-clip(h,148,486)/941]
 },.002)
 return g
}
function finish(g){
 for(let p of g.parts.values()){
  for(let i=0;i<p.v.length;i+=11)for(let j=0;j<3;j++)p.v[i+j]*=size
  for(let i=0;i<p.pieces.length;i+=8)for(let j=0;j<4;j++)p.pieces[i+j]*=size
 }
 return g
}
// A single sleeve sweep with a rounded elbow, transverse compression folds
// and raised seams. Every station remains connected as the joint flexes.
function tailored(g,s,shoulder,elbow,hand){
 const hi=g.l===2,xyz=([x,y,z])=>new V(x,932-y,z)
 const A=xyz(shoulder),B=xyz(elbow),C=xyz(hand),K=hi?46:23
 const centers=[],frames=[],sections=[]
 const p0=B.clone().lerp(A,.245),p1=B.clone().lerp(C,.23)
 const curve=t=>{
  if(t<.37)return A.clone().lerp(p0,t/.37)
  if(t>.625)return p1.clone().lerp(C,(t-.625)/.375)
  const f=(t-.37)/.255
  return p0.clone().lerp(B,f).lerp(B.clone().lerp(p1,f),f)
 }
 let u=new V(s,0,0)
 for(let i=0;i<=K;i++){
  const t=i/K,k=curve(t),axis=curve(t+.007).sub(curve(t-.007)).normalize()
  const b=new V().crossVectors(u,axis).normalize()
  u=new V().crossVectors(axis,b).normalize()
  const r= t<.1?33+13*sin(t*15.708):t<.44?46-(t-.1)*20:t<.60?39-5*sin((t-.44)*19.6):t<.9?38-37*(t-.6):27-49*(t-.9)
  frames.push({c:k,a:axis,u,b,t});centers.push(k);sections.push([i,0,0,r,r*.96])
 }
 g.joint('upper'+s)
 g.use('cloth',[.916,.914,.94],null,.0043)
 const surf=(k,angle,rad)=>{
  const {c,u,b,a,t}=frames[k],pulse=sin(t*90+.82*cos(angle*3)+1.2*sin(angle*2+t*6))
  const f=sin(angle*2+t*31)*.041+.046*pulse+.024*cos(t*72+angle*5)
  return c.clone().addScaledVector(u,rad*cos(angle)*(1+f)).addScaledVector(b,rad*.96*sin(angle)*(1+f)).addScaledVector(a,1.6*sin(angle*2+t*7)).toArray()
 }
 g.loft(sections,hi?26:12,1,(a,k)=>[1,0,.97+.073*sin(90*k/K+cos(a*3))],(p,a,k)=>surf(k,a,sections[k][3]))
 if(hi)for(const a of [-.84,1.65]){
  g.use('rubber',0x5c5646);g.tube(frames.slice(1,-3).map((_,j)=>surf(j+1,a,sections[j+1][3]+.53)),1.3,5)
 }
 g.joint('elbow'+s)
 const cuff=(t,r,width,shade)=>{
  g.use('soft',shade,null,.009)
  const {c,a}=frames[Math.round(K*t)]
  g.pin(c.clone().addScaledVector(a,-width).toArray(),c.clone().addScaledVector(a,width).toArray(),r,hi?28:12)
 }
 cuff(.9,29,11,[1.4,1.33,1.28]);cuff(.94,27,6,[1.16,1.1,1.04])
 if(hi){
  g.use('metal',[.96,.99,.87],null,.006)
  g.pod(B.x+s*17,B.y-12,B.z+3,26,28,30,18,9,.64)
  g.use('soft',[1.17,1.12,1.11],null,.007)
  const edge=centers[Math.round(K*.9)];g.box(edge.x+s*25,edge.y,edge.z,7,19,23,2)
 }
 g.joint('upper'+s)
 const c=centers[Math.round(K*.208)]
 g.setPivot(c.x,c.y,c.z,.556,0,s*.11)
 g.use('cloth',0xa9a18e,null,.004)
 g.box(s*38,0,0,14,64,53,hi?5:0)
 g.use('soft',[1.26,1.28,1.17],null,.009)
 g.box(s*46,0,0,5,33,44,hi?2:0)
 g.use('unit')
 for(let i=-1;i<=1;i++)g.box(s*49,0,i*7,2,20,3.6,0,[.48,0,0])
 g.restore()
}
export function buildTrooper(l){
 const g=new Sculpt('recon'+l,l),hi=l===2,mid=l>0,N=hi?24:mid?12:7;
 const ring=(rows,n=N,k=1,fn)=>g.loft(rows.slice().reverse().map(([py,x,z,w,d,e])=>[932-py,x,z,w,d,e]),n,k,fn);
 const box=(x,y,z,w,h,d,r=0,rot)=>g.box(x,932-y,z,w,h,d,hi?r:0,rot);
 const pipe=(a,r,n=hi?8:5)=>g.tube(a.map(([x,y,z])=>[x,932-y,z]),r,n)
 const solid=(c)=>g.use('rubber',c,null,.005)
 const cloth=(c)=>g.use('cloth',c,null,.005)
 const fold=(a,j,row)=>[1+.039*sin(a*3+j*2)+.041*sin(a*2-j*3.49),3.2*cos(a*2+row[0]*.17),.97+.07*cos(a*3+j*1.9)]
 g.joint('chest')
 wearer(g)
 ring([[144,0,-6,40,42],[158,0,-5,89,55],[180,0,-3,114,63],[211,0,-1,119,69],[252,0,0,104,77],[317,0,3,95,71],[354,0,5,88,63],[389,0,2,92,62],[423,0,2,84,56]],N,.81,mid?fold:null)
 wearer(g,'vest')
 ring([[185,0,-72,52,9],[199,0,-74,65,16],[238,0,-72,74,20],[348,0,-66,79,20],[374,0,-65,65,19],[399,0,-68,46,13],[402,0,-68,30,10]],N,.47)
 if(mid)g.joint('pack');wearer(g,'back')
 ring([[172,0,77,37,23],[182,0,88,56,29],[198,0,94,62,34],[231,0,99,66,39],[278,0,104,67,40],[319,0,99,67,42],[355,0,94,65,41],[372,0,92,53,32],[380,0,93,38,23]],N,.6,mid?(a,j)=>[1+.024*sin(a*3+j),sin(j+.7*a)*2,1]:null)
 if(mid){
  ring([[213,0,125,39,10],[223,0,135,45,15],[258,0,136,46,16],[324,0,134,43,13],[352,0,130,39,11],[365,0,125,35,9]],N,.38)
  solid(trim);pipe([[-32,181,88],[-28,160,82],[-19,151,81],[16,151,81],[28,162,82],[31,180,86]],4)
  for(let s of [-1,1]){
   wearer(g,'back')
   box(55*s,274,115,23,157,39,8)
   solid(web)
   pipe([[s*45,349,137],[s*55,320,142],[s*56,221,133],[s*48,201,127],[s*34,190,122]],2)
   for(const y of [245,305]){
    pipe([[s*62,y,87],[s*69,y,124],[s*56,y,141],[s*42,y,144]],3.1)
    solid(ink);box(s*57,y,141,11,14,7,2);solid(trim);box(s*57,y,145,7,11,2)
   }
   solid(trim);pipe([[57*s,204,-67],[59*s,166,-45],[59*s,153,-21],[60*s,151,13],[58*s,164,58],[54*s,207,91]],11)
   solid(web);pipe([[57*s,210,-77],[60*s,171,-55],[59*s,155,-36],[61*s,144,3],[60*s,154,45],[54*s,185,80]],5)
  }
  if(hi)for(let i=0;i<6;i++){
   wearer(g,'back')
   box(0,252+16*i,150-i*.83,79,9,5,1.2)
  }
  for(const s of [-1,1]){
   g.joint('strap'+s)
   g.use('cloth',0xc1b395,null,.007)
   const loop=hi?16:7
   const strip=(x,d,thick)=>{
    let rows=Array.from({length:loop},(_,i)=>{
     const k=i/(loop-1)
     return [932-414+98*k,s*(x+7*sin(2.95*k)),d+4*sin(k*6.4)+7*k,thick,2,.27]
    })
    g.loft(rows,hi?12:6,.35)
   }
   strip(58,132,7)
   if(hi){solid(0x393a32);box(61*s,395,129,19,13,8,2);solid(0x89806b);box(61*s,395,134,10,5,2)}
  }
  g.joint('chest')
  for(let s=-1;s<=1;s++){
   wearer(g,'vest',1,1.21)
   box(39*s,313,-97,36,79,41,7,[.035,s*.102,0])
   solid(soot);box(39*s,274,-99,26,7,26,2)
   if(hi){
    solid(trim);box(39*s,302,-120,32,12,4,1)
    solid(soot);box(39*s,321,-121,10,14,3,1)
    solid(pale);box(39*s,323,-123,5,5,2)
   }
  }
  solid(ink);box(-59,230,-97,29,50,15,5);pipe([[-63,222,-91],[-70,158,-75],[-78,110,-67]],1.6)
  solid(trim);box(-59,233,-107,23,30,6,1.2)
  solid(web);pipe([[47,162,-53],[49,186,-72],[53,213,-90],[61,259,-87],[74,286,-66],[83,308,-53]],5)
  if(hi){
   solid(ink);for(let j=0;j<6;j++)box(-59,221+j*3,-110,17,1.6,1.5)
   pipe([[-60,246,-97],[-82,258,-83],[-90,247,-64],[-66,189,-61],[-44,148,-28]],1.7)
   solid(0x565345);box(0,218,-94,38,27,3,1)
   g.use('unit',0xffffff);for(let j=-1;j<2;j++)box(7*j,218,-96.3,4,14,1,0,[0,0,-.51])
  }
 }
 wearer(g,'main');g.joint('pelvis')
 ring([[373,0,1,85,62],[391,0,4,95,66],[422,0,1,99,67],[458,0,1,102,66],[479,0,-1,101,56],[499,0,-3,74,45],[512,0,-2,45,32]],N,.77)
 if(mid){
  ring([[395,0,2,99,66],[400,0,1,105,69],[421,0,3,106,73],[430,0,1,98,68]],N,.72)
  for(let s of [-1,1]){
   cloth(0xb3ae9e);box(95*s,410,4,34,63,51,7,[0,.19*s,-.18*s]);box(104*s,328,0,31,56,68,6)
   if(hi){solid(web);box(44*s,402,70,33,54,33,5);box(102*s,415,-18,24,36,19,4);solid(soot);box(44*s,402,88,8,19,3)}
  }
  solid(soot);box(0,419,-68,30,21,8,3);solid(trim);box(0,418,-74,19,14,3,1)
 }
 g.joint('head');wearer(g,'head')
 if(hi)g.use('weave',[.71,.72,.67],null,.0035)
 ring([[63,0,-5,43,49],[100,0,-6,38,42],[126,0,-9,43,48],[143,0,-10,48,46],[162,0,-13,51,52],[176,0,-18,35,42]],N,1,mid?fold:null)
 wearer(g,'head')
 ring([[23,0,-5,43,49],[45,0,-3,49,54],[68,0,-4,48,54],[83,0,-9,45,56],[98,0,-10,41,56],[121,0,-14,35,46],[135,0,-25,24,33],[137,0,-25,10,26]],N,.8)
 // Rolled steel rim and a knotted cover, matching the harbour key art.
 const dome=[[2,0,-3,6,7],[3,0,-3,16,19],[7,0,-3,28,34],[14,0,-3,39,46],
   [23,0,-3,48,55],[34,0,-3,53,61],[45,0,-3,55,64],[52,0,-3,56,65],[58,0,-3,61,71],[60,0,-3,61,71]]
 const lift=(angle,k)=>(8*sin(angle)+3.3)*(k<2?1:k===2?.64:k===3?.26:0)
 solid(0x4d503b)
 ring(dome,hi?40:mid?18:10,1,(a,k)=>[1,-lift(a,k),.94+.045*cos(5*a)])
 if(mid){
  solid(0x252921)
  const edge=hi?40:22
  pipe(Array.from({length:edge+1},(_,i)=>{
   const a=i/edge*TAU
   return [61*cos(a),60+lift(a,0),-3+71*sin(a)]
  }),1.12,hi?6:4)
  solid(0x676247)
  ring([[44,0,-3,56,65],[51,0,-3,57.1,66.1]],hi?40:18,1,(a,k)=>[1,-lift(a,2+k),1])
  if(hi){
   for(const turn of [-1,1])for(let i=0;i<18;i++){
    solid(i%3?0x716749:0x5a5740)
    const braid=dome.slice(1,-1).map(([y,x,z,w,d],j)=>{
     const a=TAU*(i/18+turn*j/38)+.009*sin(i*3+j)
     return [x+(w+1.06)*cos(a),y-.5+lift(a,8-j),z+(d+1.06)*sin(a)]
    })
    pipe(braid,.78,5)
   }
   for(let i=0;i<18;i++){
    const a=TAU*i/18
    g.pod(56.3*cos(a),932-46-lift(a,3),-3+65.3*sin(a),1.62,1.45,1.5,7,4)
   }
  }
 }
 // The lower face wrap has a raised bridge and gathered fabric at the jaw.
 if(hi){
  g.use('weave',[.94,.93,.84],null,.0052)
  const rows=[]
  for(let i=0;i<=26;i++){
   const t=i/26
   rows.push([932-136+58*t,0,-13-7*(1-t),30+15*Math.sqrt(t),42+16*Math.sqrt(t),.81])
  }
  g.loft(rows,36,.84,(a,k)=>{
   const t=k/26,f=sin(a),u=cos(a),b=sin(t*PI)
   const pinch=sin(t*26+2.8*u+1.4*cos(4*a))+sin(t*40-u*4.7)*.43
   return [1+.027*b*pinch+Math.max(0,-f)**11*t*t*.093,1.69*b*sin(4*a+k*.43),1+.059*b*pinch]
  })
  for(const side of [-1,1]){
   solid(0x635f4e)
   pipe([[side*34,84,-52],[side*30,92,-57],[side*29,103,-56],[side*23,114,-56],[side*19,127,-56],[side*10,134,-59]],.69,5)
  }
 }
 for(let s of [-1,1]){
  if(mid){
   solid(0x63573c)
   pipe([[s*54,56,-6],[s*50,79,-12],[s*44,107,-20],[s*32,127,-29],[s*18,134,-36],[0,137,-40]],4.4,6)
   pipe([[s*51,58,23],[s*50,83,16],[s*44,107,-20]],3.6,6)
   solid(0x42392b)
   box(46*s,106,-20,6,11,13,1.7,[.21,0,s*-.37])
  }
  if(hi){
   g.setPivot(21*s,932-70,-61,0,-.26*s,0)
   g.use('soft',[.66,.69,.72],null,.008)
   g.pod(0,0,1,23,14,14,24,9,.61)
   solid(0x111416);g.pod(0,0,-6.1,21.41,13.18,9.64,26,11,.66)
   g.use('visor',0x32434b);g.pod(0,.24,-9.22,19.23,11.25,8,36,19,.78)
   g.use('metal',[.97,1.01,1.09],null,.004)
   g.tube([[-18,9.83,-11],[-11,12.1,-12],[6,12.17,-12],[16,10.75,-11.4],[20,7.19,-10.4]],.94,6)
   g.restore()
   solid(0x161918);box(45*s,70,-40,5,13,31,1.5,[0,-s*.205,0])
   solid(0x545341);box(48*s,70,-46,5,15,9,1,[0,-s*.19,0])
   solid(0x111718);box(50*s,71,-46,3,9,4,.7)
   solid(0x29291e)
   pipe([[s*47,69,-35],[s*49,69,-1],[s*42,69,28],[s*31,70,42],[0,71,52]],4.3,6)
   solid(0x827654)
   box(50*s,70,-20,4,13,6,1)
  }else{
   solid(0x111313);g.pod(19*s,932-70,-55,21,13,12,7,3,.61)
   g.use('visor',0x32434b);g.pod(19*s,932-69,-59,18,11,10,8,3,.66)
  }
  if(hi){solid(0x606256);pipe([[s*39,66,-59],[s*46,70,-31],[s*43,95,-32],[s*30,117,-33]],2)}
 }
 // Alternate geometry for left and right legs, each with a separate toe and heel pivot.
 for(const s of [-1,1]){
  const x=52*s
  g.joint('thigh'+s);wearer(g,'thigh',s)
  if(!mid)ring([[425,x,0,42,52],[448,x,0,51,62],[473,x,-5,53,62],[501,x,-6,54,60],[535,x,-5,54,59],[561,x,-1,56,56],[585,x,-1,51,52],[601,x,0,49,49],[615,x,-3,43,45],[638,x,-6,39,42],[660,x,-3,34,39],[672,x,0,25,30]],hi?20:mid?10:6,.81,mid?fold:null)
  if(mid){
   // One unbroken garment mesh runs from the pelvis over the knee to the gaiter.
   g.joint('thigh'+s)
   ring([[424,x,2,44,50],[448,x,1,50,59],[473,x,-5,54,60],[501,x,-6,53,61],[535,x,-5,56,60],[561,x,-1,56,56],[580,x,-1,53,53],[591,x,1,52,53],[603,x,1,50,50],[613,x,-1,45,46],[625,x,-2,43,45],[637,x,-5,42,44],[648,x,-5,40,43],[659,x,-6,41,42],[667,x,-4,42,41],[676,x,-3,39,43],[686,x,1,41,42],[699,x,2,38,43],[712,x,4,39,46],[727,x,5,40,45],[739,x,6,39,44],[756,x,4,37,43],[770,x,2,42,41],[786,x,4,39,38],[794,x,2,33,36],[805,x,0,38,35],[814,x,1,32,30],[830,x,1,28,26],[843,x,1,24,27]],hi?28:12,.84,fold)
   box(x+47*s,552,2,23,91,76,9,[.06,0,-s*.042])
   box(x+53*s,514,-2,22,25,85,5)
  }
  g.joint('shin'+s);wearer(g,'shin',s)
  if(!mid)ring([[626,x,0,34,34],[649,x,0,38,45],[673,x,-1,37,42],[694,x,3,37,43],[712,x,4,39,46],[739,x,6,39,44],[756,x,4,37,43],[770,x,2,42,41],[786,x,4,39,38],[794,x,2,33,36],[805,x,0,38,35],[814,x,1,32,30],[830,x,1,28,26],[843,x,1,24,27]],hi?18:mid?9:6,.92,mid?fold:null)
  if(mid){
   wearer(g,'shin',s);g.pod(x,932-659,-39,27,38,14,hi?14:8,hi?8:4,.62)
   if(hi){
    for(let j of [641,681]){solid(web);pipe([[x-28,j,-26],[x-39,j,3],[x-26,j,35],[x+18,j,42],[x+39,j,16],[x+32,j,-23]],3.5)}
    solid(trim);for(const dx of [-16,16])g.pod(x+dx,932-652,-52,2,2,2,6,3)
   }
  }
  g.joint('foot'+s);wearer(g,'boot',s);
  ring([[809,x,0,23,27],[832,x,1,26,33],[856,x,1,26,34],[876,x,-6,28,40],[891,x,-22,32,58],[898,x,-34,33,69],[909,x,-36,34,74],[924,x,-36,34,74],[931,x,-36,32,72]],hi?18:mid?10:6,.72)
  if(mid){solid(0x282723);box(x,921,-36,65,18,147,8)
   if(hi)for(let i=0;i<5;i++){
    solid(0x726958);pipe([[x-17,842+10*i,-29-i*4],[x+17,850+10*i,-33-i*5]],1.5,5)
    pipe([[x+17,842+10*i,-29-i*4],[x-17,850+10*i,-33-i*5]],1.5,5)
   }
  }
 }
 // The upper limbs carry a rigid game prop. Shoulder rotation is independent from the spine.
 g.joint('arms')
 for(const s of [-1,1]){
  const shoulder=[s*101,191,0],elbow=s===1?[147,316,-90]:[-127,324,-88],hand=s===1?[55,249,-164]:[25,240,-279]
  function sleeve(a,b,r0,r1,fore){
   const P=a.map((x,i)=>(b[i]+x)/2),D=b.map((x,i)=>x-a[i]);D[1]*=-1;
   const len=Math.hypot(...D),pitch=atan(D[2],D[1]),roll=atan(-D[0],Math.hypot(D[1],D[2]))
   function atan(a,b){return Math.atan2(a,b)}
   g.setPivot(P[0],932-P[1],P[2],pitch,0,roll)
   cloth(fore?0xddd8cd:0xf1eee1)
   const steps=hi?14:mid?7:3
   g.loft(Array.from({length:steps+1},(_,i)=>{
    const f=i/steps,rad=(r0*(1-f)+r1*f)*(1+.051*sin(i*1.81))*(i===0||i===steps?.81:1)
    return [(f-.5)*(len+22),0,0,rad,rad*1.04]
   }),hi?18:mid?10:6,1,mid?fold:null)
   if(!fore&&mid){
    solid(web);g.box(s*41,-25,0,10,68,58,hi?4:0)
    solid(0x33352f);g.box(s*47,-23,0,4,34,42,hi?1:0);
    g.use('unit')
    for(let j=-1;j<=1;j++)g.box(s*50,-23,j*7,2,22,4,0,[.47,0,0])
   }
   g.restore()
  }
  if(mid)tailored(g,s,shoulder,elbow,hand)
  else{sleeve(shoulder,elbow,46,39,false);sleeve(elbow,hand,39,24,true)}
  if(mid){cloth(0xd8d2c8);g.pod(shoulder[0],932-shoulder[1],0,43,35,47,hi?16:8,hi?7:4)
   g.joint('hand'+s)}
  g.use('soft',[1.4,1.4,1.48],null,.009);g.pod(hand[0],932-hand[1],hand[2],26,30,40,hi?14:7,hi?6:4,.83)
  if(hi)for(let j=0;j<4;j++){g.use('soft',[1.65,1.65,1.55],null,.009)
   const [x,y,z]=hand
   if(s===1)pipe([[x+11,y-17+11*j,z-21],[x-9,y-18+11*j,z-26],[x-22,y-17+11*j,z-18],[x-27,y-16+11*j,z-6]],[7,7,7,5])
   else pipe([[x-4,y+14,z-23+j*13],[x+16,y+17,z-22+j*13],[x+29,y+10,z-22+j*13],[x+30,y-5,z-22+j*13]],[7.5,7.5,7,5])}
 }
 g.joint('arms')
 if(hi){
  finish(g)
  const prop=buildProp(0,1)
  for(const [key,p] of prop.parts){
   if(['brass','rail'].includes(p.j))continue
   p.j='arms'
   function place(v,k){
    const x=v[k],y=v[k+1],z=v[k+2];
    v[k]=.094+.82*(cos(.086)*x+sin(.086)*z);
    v[k+1]=1.41+.82*y;v[k+2]=-.298+.82*(cos(.086)*z-sin(.086)*x)
   }
   for(let i=0;i<p.v.length;i+=11)place(p.v,i)
   for(let i=0;i<p.pieces.length;i+=8)place(p.pieces,i)
   g.parts.set('prop_'+key,p)
  }
  return g
 }
 solid(0x252b2a);box(48,213,-182,40,42,305,4)
 solid(0x865133);box(48,212,-280,38,46,118,4)
 solid(ink);pipe([[48,211,-328],[48,211,-420]],11)
 box(48,187,-152,33,33,51,5);box(48,249,-213,29,61,37,4,[-.17,0,0])
 if(mid){solid(0x6c432c);box(48,215,-49,44,49,105,4);solid(soot);pipe([[48,211,-385],[48,211,-427]],14)}
 return finish(g)
}

// A joint-compatible silhouette for small projected footprints.
export function horizon(){
 const g=new Sculpt('patrol',0);
 const section=(rows,k=6)=>g.loft(rows.reverse().map(([h,x,z,w,d])=>[932-h,x,z,w,d]),k,.78);
 wearer(g,'main');g.joint('chest')
 section([[144,0,0,52,59],[183,0,-8,125,76],[304,0,-8,109,81],[416,0,0,92,64]])
 wearer(g,'back');g.box(0,654,102,119,187,68)
 g.joint('head');wearer(g,'head')
 section([[8,0,-6,32,39],[46,0,-7,54,62],[88,0,-4,49,58],[159,0,-12,39,44]])
 g.joint('pelvis');wearer(g,'main')
 section([[379,0,0,92,59],[442,0,0,105,66],[510,0,-4,80,54]])
 for(const s of [-1,1]){
  const x=52*s;
  g.joint('thigh'+s);wearer(g,'thigh',s);section([[430,x,0,49,55],[535,x,0,55,59],[666,x,-6,40,42]],5)
  g.joint('shin'+s);wearer(g,'shin',s);section([[626,x,0,40,41],[742,x,1,43,42],[846,x,0,30,32]],5)
  g.joint('foot'+s);wearer(g,'boot',s);section([[813,x,0,26,32],[885,x,-22,32,58],[930,x,-30,37,74]],5)
  g.joint('arms');g.use('cloth',0xd6d3ca,null,.005)
  g.tube([[s*108,755,0],[s*124,624,-91],[35,688,s>0?-161:-277]],[48,41,27],6)
 }
 g.use('rubber',0x65442d);g.box(47,720,-189,39,48,300);g.use('rubber',0x282824);g.box(47,719,-383,21,22,119)
 return finish(g)
}
