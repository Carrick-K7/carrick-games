import {portrait} from './portrait.js'
import {wheelSet,rollTraffic,drawTrafficWheels} from './traffic-wheels.js'
import {laneCenter} from './streets.js'
import {getSeg} from './geometry.js'
import {matchService} from './local-buses.js'
import {phase,bindRoute,approaches} from './signals.js'
import {makeFleet,paintCar} from './motors.js'
import {deckAt} from './levels.js'
export {vehicleParts} from './motors.js'
import {draw,surface,LIT} from './render.js'
import {mats,txt,rect,label} from './paint.js'
import {lights,stops,segments,along,road,hits,pois} from './city.js'
import {roads,signals} from './geodata.js'
import {model,local,box,blob,pole,face,wall,plane,PI,T,C,S,pick,r,WHITE} from './geo.js'
const gold=0xffab17;
let beam,shade,lamps=[],pedLights=[],hero,vehicles=[],headLight;
// Compact road traffic meshes share the player's units, with a lower detail budget per car.
function smallcar(col,style){
 const suv=style===1,estate=style===2,top=suv?1.66:estate?1.51:1.418,belt=suv?.964:.846
 const trim=style?0xb8c5ce:0x212832,ink=0x10171f,clear=0x7694a8
 const line=(a,b,c,d,v,h=1,mat=0)=>face(a,b,c,d,v,mat,h)
 const profile=[[-2.147,.717,.651],[-2.033,.886,.745],[-1.711,.938,.78],[-1.32,.943,.813],[-1.08,.938,.833],[-.668,.928,.84],[.285,.921,.85],[.937,.942,.867],[1.39,.95,.898],[1.866,.931,.89],[2.083,.888,.841],[2.145,.767,.777]]
 const pts=profile.map(([z,x,h])=>[z,x,h+belt-.84])
 for(const z0 of [-1.366,1.366]){
  for(let j=0;j<=12;j++){
   const z=z0+.385*C(j*Math.PI/12),i=pts.findIndex(p=>p[0]>z)
   const [u,w,y]=pts[i-1],[v,w1,y1]=pts[i],t=(z-u)/(v-u)
   pts.splice(i,0,[z,w+t*(w1-w),y+t*(y1-y)])
  }
 }
 const ring=([z,x,h],s)=>{
  const d=Math.abs(Math.abs(z)-1.366)
  const arch=d<=.3851?.336+Math.sqrt(Math.max(0,.385**2-d*d)):.15
  return [[s*x*(arch>.25?.998:.911),arch,z],[s*x*.977,Math.max(.264,arch),z],[s*x,Math.max(.561,arch+.007),z],[s*x*.994,h-.044,z],[s*x*.95,h,z],[s*x*.691,h+.044,z],[0,h+.061,z]]
 }
 for(let s of [-1,1]){
  let prev
  for(let row of pts){
   let next=ring(row,s)
   if(prev)for(let i=0;i<6;i++)line(prev[i],prev[i+1],next[i+1],next[i],i===0&&suv?ink:col,[.42,.64,.9,1.14,.962,1.088][i])
   prev=next
  }
  for(let dir of [-1,1]){
   let r=ring(dir<0?pts[0]:pts.at(-1),s)
   for(let j=0;j<5;j++)line(r[j],r[j+1],[0,r[j+1][1],r[j+1][2]],[0,r[j][1],r[j][2]],col,.69+j*.076)
   let z=dir*2.15,y=belt-.164+(dir>0?.051:0)
   wall(s*.569,y,z,.37,.121,dir>0?0:PI,0x171924)
   wall(s*.562,y+.018,z+dir*.003,.345,.052,dir>0?0:PI,dir>0?0xf83241:0xe4f4fa,LIT)
   let a=[s*.746,y+.066,z],b=[s*.916,y+.084,z-dir*.317]
   line(a,b,[b[0],b[1]-.06,b[2]],[a[0],a[1]-.099,a[2]],dir>0?0xb20c20:0x9bafbc)
  }
 }
 const roof=[[-1.202,.809,belt+.056],[-.865,.771,belt+.24],[-.456,.706,top-.072],[-.225,.701,top-.027],[.592,.707,top-.014],[suv||estate?1.294:1.01,.721,top-.062],[suv||estate?1.691:1.432,.768,top-(style?.104:.238)],[style?1.947:1.88,.822,belt+.093]]
 const hood=([z,x,y],s)=>[s*x,y,z],foot=(z,s)=>[s*.897,belt+.016+.013*(z+1.3),z]
 for(let j=1;j<roof.length;j++){
  let a=roof[j-1],b=roof[j],glazed=j<3||j>5
  for(let s of [-1,1]){
   let p=hood(a,s),q=hood(b,s),r=foot(a[0],s),u=foot(b[0],s)
   line(p,q,[0,q[1]+.025,q[2]],[0,p[1]+.025,p[2]],glazed?clear:col,glazed?.87:1.18,glazed?mats.glass:0)
   line(p,q,u,r,j===7?col:clear,j===7?.94:.82,j===7?0:mats.glass)
   if(j<7){
    const lit=(v,w,t)=>[v[0]+s*.004+t*(w[0]-v[0]),v[1]+t*(w[1]-v[1]),v[2]]
    line(lit(p,r,.14),lit(q,u,.14),lit(q,u,.173),lit(p,r,.173),0x7b99aa,.79)
   }
   line(p,q,[q[0]+s*.006,q[1]-.041,q[2]],[p[0]+s*.006,p[1]-.041,p[2]],col,1.07)
   line(r,u,[u[0],u[1]+.016,u[2]],[r[0],r[1]+.016,r[2]],trim)
  }
 }
 for(let s of [-1,1]){
  for(let z of [.075,.971]){
   let p=foot(z,s),q=[s*.72,top-.059,z-.044]
   line(p,q,[q[0],q[1],q[2]+.08],[p[0],p[1],p[2]+.08],ink)
  }
  box(s*.929,belt+.079,-.847,.206,.087,.116,ink)
  box(s*.964,belt+.099,-.852,.136,.049,.107,col)
  for(let j of [-1,1]){
   box(s*.95,belt-.113,j*.47+.368,.013,.022,.134,trim)
  }
  for(let z0 of [-1.366,1.366]){
   const p=(a,w,r)=>[s*w,.336+r*S(a),z0+r*C(a)]
   for(let j=0;j<14;j++){
    const a=j*PI/14,b=(j+1)*PI/14
    line(p(a,.941,.381),p(b,.941,.381),p(b,.944,.397),p(a,.944,.397),0x282e37)
    line(p(a,.941,.381),p(b,.941,.381),p(b,.64,.378),p(a,.64,.378),ink)
   }
  }
  box(s*.925,.22,0,.034,.041,1.949,ink)
 }
 box(0,.397,0,1.397,.412,4.06,0x19232a,true)
 wall(0,.496,2.149,.465,.154,0,WHITE,mats.plate)
 wall(0,.472,-2.15,.449,.15,PI,WHITE,mats.plate)
 wall(0,.307,-2.151,1.319,.129,PI,ink)
 for(let j=0;j<4;j++)wall(0,.261+j*.028,-2.158,1.301-j*.052,.009,PI,0x474d56)
 wall(0,.237,2.151,1.443,.126,0,ink)
 wall(0,.623,2.151,.088,.043,0,0xc1cbd5)
 if(suv)wall(0,belt-.079,2.151,1.074,.022,0,0xd21b23,LIT)
 plane(0,.031,0,3.3,6.4,WHITE,mats.shade)
}
function player(col,accent){
 const skin=0xeeb58a,navy=0x252c40,shoes=0xe9edee,body=model(()=>{
  blob(0,1.117,0,.247,.341,.147,col,12,5);
  pole(0,1.136,0,.198,.48,col,12,1.09);
  pole(0,1.453,0,.056,.16,skin,14)
  local(0,1.584,-.02,0,()=>portrait(1,0x241d21,accent))
  for(let s of [-1,1])box(s*.222,1.308,0,.095,.13,.158,col)
  {
    blob(0,1.667,-.017,.109,.078,.128,accent,24,11)
    blob(0,1.637,-.141,.098,.008,.072,accent,24,7)
    box(0,1.191,.155,.32,.391,.132,navy);box(0,1.112,.228,.286,.187,.066,0x3b4961);box(0,1.25,.229,.09,.038,.021,gold);
    for(let s of [-1,1])box(s*.137,1.273,0,.044,.211,.3,navy)
  }
  plane(0,.023,0,1.29,.827,WHITE,mats.shade)
 })
 const poses=[];
 for(let i=0;i<9;i++){
  let step=(i-4)/4;
  poses.push(model(()=>{
   for(let s of [-1,1]){
    let a=step*s;
    function limb(x,y,z,by,bz,w,color){
     let data=[[y,z],[by,bz]].map(([h,q])=>[[x-w,h,q-w],[x+w,h,q-w],[x+w,h,q+w],[x-w,h,q+w]]);
     for(let j=0;j<4;j++)face(data[0][j],data[0][(j+1)%4],data[1][(j+1)%4],data[1][j],color,0,[.8,.86,1,.93][j])
    }
    limb(s*.103,.921,0,.504,-.211*a,.087,navy);
    limb(s*.103,.518,-.211*a,.092+Math.abs(a)*.054,-.37*a,.073,0x30384d);
    box(s*.103,.072+Math.abs(a)*.058,-.37*a-.04,.171,.115,.297,shoes);
    limb(s*.252,1.34,0,1.07,a*.161,.075,col);
    limb(s*.252,1.082,a*.161,.82+Math.abs(a)*.09,a*.32-.094,.054,skin);
   }
  }))
 }
 return {body,poses}
}
export function makeActors(){
 mats.glass=surface(512,256,g=>{
   const gr=g.createLinearGradient(0,0,0,256);
   for(let [p,c] of [[0,'#8ab6d8'],[.18,'#507596'],[.48,'#1c3e56'],[.76,'#122637'],[1,'#0a1321']])gr.addColorStop(p,c);
   rect(g,gr,0,0,512,256);for(let j=0;j<15;j++){let x=r()*512;rect(g,'#11213259',x,90+r()*120,16+70*r(),210)}
   for(let s of [-1,1]){g.save();g.translate(256,256);g.scale(s,1);g.transform(1,.23,.26,1,0,0);
   for(let j=0;j<4;j++){let t=78+j*67,b=-110-j*55;rect(g,'#09172399',t,b,67,292);for(let k=0;k<13;k++)rect(g,'#83adce41',t+3,b+10+16*k,60,7)}
   g.restore()}
   for(let j=0;j<12;j++)rect(g,'#b0d2ef33',0,46+j*16,512,1);
   rect(g,'#122332',0,240,512,16);rect(g,'#c31622',186,239,140,5)
 });
 mats.logo=label('C A R R I C K','#101419','#eef3f6',4,'',2);
 mats.plate=surface(256,64,g=>{let a=g.createLinearGradient(0,0,0,64);a.addColorStop(0,'#fdfff1');a.addColorStop(1,'#39d780');rect(g,a,0,0,256,64);txt(g,'粤B·D51888',128,31,44,'#101c28',242,800)},2);
 beam=model(()=>{for(let side of [-1,1])plane(side*1.11,.041,-6.55,5.76,11.48,0xfff7da,mats.glow)});makeFleet();
 shade=model(()=>{plane(0,.033,0,3.56,7.9,WHITE,mats.shade);plane(.21,.034,-.144,3.33,7.55,WHITE,mats.shade)});
 let variant=0;
 for(let c of [0xeff4f5,0xf3f4ef,0x42a3c5,0x1c2836,0xa9bdc9,0xb83223,0xf3efe4,0x225e92]){
  let n=variant++;
  mats.plate=surface(256,64,g=>{
   rect(g,n%3===0?'#1658ac':'#a6efbf',0,0,256,64);txt(g,n%3===0?'粤B·'+(33715+n*6381):'粤B·D'+(10624+n*6224),128,30,42,n%3===0?'white':'#19242c',242,700)
  },2);
  vehicles.push(model(()=>smallcar(c,n%3)))
 }
 hero=player(0xf3f1e7,0xee632f);
 for(let arrow of [0,1])for(let j=0;j<3;j++){
  const col=['#00ff94','#ffba0a','#ff1429'][j];
  let lens=surface(64,64,g=>{
    g.fillStyle=col;
    g.beginPath();
    if(arrow){g.moveTo(2,32);g.lineTo(30,3);g.lineTo(30,21);g.lineTo(62,21);g.lineTo(62,43);g.lineTo(30,43);g.lineTo(30,61)}
    else g.arc(32,32,30,0,T);
    g.fill()
  },2);
  lamps.push(model(()=>{
   let sx=(1-j)*.65;
   wall(sx,6.4,.215,.54,.54,0,WHITE,lens);
   wall(sx,6.4,.24,1.37,1.37,0,[0x28ff8f,0xffbd22,0xff2326][j],mats.glow,.87)
  }))
 }
 for(let stop of [0,1]){
  let icon=surface(64,64,g=>{
   g.lineWidth=8;g.strokeStyle=g.fillStyle=stop?'#ff2236':'#45ffa5';g.beginPath();g.arc(32,9,7,0,T);g.fill();
   g.beginPath();g.moveTo(32,19);g.lineTo(32,38);g.lineTo(stop?26:15,58);g.moveTo(32,36);g.lineTo(stop?38:50,58);g.moveTo(14,stop?39:32);g.lineTo(32,22);g.lineTo(50,stop?39:29);g.stroke()
  },2);
  pedLights.push(model(()=>wall(0,stop?2.72:2.32,.105,.35,.35,0,WHITE,icon)))
 }
 headLight=model(()=>{wall(0,8.77,0,2.33,2.33,0,WHITE,mats.glow);plane(0,.031,0,13,14,0xffc684,mats.glow)})
}
function walker(o,x,ground,z,a,phase){
 draw(o.body,x,ground+.027*Math.abs(phase),z,a);
 draw(o.poses[Math.round(4+phase*4)],x,ground,z,a)
}
export function you(car,walk,driving,first,mode){
 let {x,z,h}=car;
 if(car.bus){if(!driving&&!first)walker(hero,walk.x,walk.elev,walk.z,walk.a,walk.sw);return}
 if(!driving||!first)paintCar(car)
 const sy=car.wheels?Math.max(...car.wheels.map(q=>q.flat)):(car.elev||0)
 draw(shade,x,sy,z,h,-car.grade||0,car.bank||0);if(mode==2&&driving)draw(beam,x,sy,z,h,-car.grade||0,car.bank||0);
 if(!driving&&!first)walker(hero,walk.x,walk.elev,walk.z,walk.a,walk.sw)
}
export const traffic=[];
export const itineraries=[];
const match=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])<.04;
export function population(){
 const extras=new Set(approaches.map(k=>k.w.id))
 const pending=new Set(roads.filter(w=>w.o&&w.l>=2&&(w.n&&['primary','secondary','tertiary','residential'].includes(w.k)||extras.has(w.id))));
 while(pending.size){
  let w=pending.values().next().value;
  pending.delete(w);
  let hasDeck=!!w.deck,seq=[...w.p],width=w.w,parts=[w];
  for(let end of [1,0]){
   let q;
   while((q=[...pending].find(v=>v.n===w.n&&match(v.p[end?0:v.p.length-1],seq[end?seq.length-1:0])))){
    pending.delete(q);hasDeck||=!!q.deck;width=Math.min(width,q.w);if(end)parts.push(q);else parts.unshift(q);
    if(end)seq.push(...q.p.slice(1));else seq.unshift(...q.p.slice(0,-1))
   }
  }
  let route=segments(seq),len=route.lengthM;
  let stops=bindRoute(route,w.n);
  if(len<340&&!stops.length)continue;
  // Connect mandatory exits for short links that end at the regulated node.
  const last=stops.find(q=>len-q.at<24&&q.sig.restrictions.some(a=>a[5].startsWith('only_')));
  if(last){
   const id=last.sig.restrictions.find(a=>a[5].startsWith('only_'))[2],to=roads.find(d=>d.id===id&&match(d.p[0],seq.at(-1)));
   if(to){parts.push(to);seq.push(...to.p.slice(1));route=segments(seq);len=route.lengthM}
  }
  // Persist local cross-sections while joining OSM ways. A lane slot is
  // counted inwards from the kerb, independent of additions at the median.
  let endAt=0,idx=0
  for(const part of parts){
   endAt+=part.seg.lengthM
   while(idx<route.length&&route[idx].at<endAt-.01)route[idx++].street=part
  }
  while(idx<route.length)route[idx++].street=parts.at(-1)
  const count=Math.ceil(len/(w.k==='primary'?(w.l>=3?84:118):154));
  route.flow=[];itineraries.push({path:route,name:w.n,len});
  for(let j=0;j<count;j++){
   const isBus=j===2&&width>=5,slot=isBus?0:1+j%2
   let at=len*(j+.2+r()*.55)/count;
   if(stops.some(s=>Math.abs(s.at-at)<9))at=Math.max(0,at-15);
   const side=laneOffset(route,at,slot)
   const line=isBus?matchService(route,side,hasDeck):null;
   let q={axles:wheelSet(isBus?line.spec:null),angles:[0,0,0,0],curve:0,route,hasDeck,stops,slot,side,at,line,mesh:isBus?line.mesh:pick(vehicles),half:isBus?line.spec.L:2.16,wide:isBus?line.spec.W:.94,cruise:w.k==='primary'?8+r()*4:5+r()*3,v:6};
   setPose(q);
   if(pois.some(p=>Math.hypot(p[3]-q.x,p[4]-q.z)<15)){q.at+=24;setPose(q)}
   traffic.push(q);route.flow.push(q)
  }
 }
}
function laneOffset(route,at,slot){
 const w=getSeg(route,at).street
 return laneCenter(w,w.l-1-(slot%w.l))
}
function setPose(q){
 const {route,at,slot}=q
 const now=laneOffset(route,at,slot),prev=laneOffset(route,at-13,slot),next=laneOffset(route,at+13,slot)
 let offset=now
 if(now!==prev||now!==next){
  offset=0
  for(let j=-7;j<=7;j++)offset+=(8-Math.abs(j))*laneOffset(route,at+1.9*j,slot)
  offset/=64
 }
 q.side=offset
 ;[q.x,q.z,q.heading]=along(route,at,offset)
 if(q.line){
  const [x1,z1]=along(route,at-3.3,offset),[x2,z2]=along(route,at+3.3,offset)
  q.heading=Math.atan2(x2-x1,z1-z2)
 }
 q.sn=S(q.heading);q.cs=C(q.heading);
 q.elev=deckAt(q.x,q.z,q.elev||0,q.heading,q.hasDeck?1:0)
 q.grade=q.elev?Math.atan2(deckAt(q.x+1.65*q.sn,q.z-1.65*q.cs,q.elev,q.heading)-q.elev,1.65):0
 if(Math.abs(q.grade)>.3)q.grade=0
 q.hidden=!road(q.x,q.z,.4)||hits(q.x,q.z,.5,q.elev+.8)
}
export function clearArrival(car){
 for(let q of traffic)if(Math.hypot(q.x-car.x,q.z-car.z)<12){
  q.at=(q.at+42)%q.route.lengthM;setPose(q)
 }
}
export function trafficBlocked(x,z,nx,nz,h,onFoot,m={L:2.49,W:.945},elev=0){
 const ux=onFoot?0:(m.L-m.W)*S(h),uz=onFoot?0:-(m.L-m.W)*C(h),rad=onFoot?.29:m.W;
 for(let q of traffic){
  let u=q.x,v=q.z;
  if(q.hidden||Math.abs(q.elev-elev)>2.5||Math.abs(u-nx)>12||Math.abs(v-nz)>12)continue;
  const sep=(a,b)=>Math.max(0,Math.abs((a-u)*q.cs+(b-v)*q.sn)-q.wide)**2+Math.max(0,Math.abs((a-u)*q.sn-(b-v)*q.cs)-q.half)**2;
  for(let j=onFoot?0:-1;j<=(onFoot?0:1);j++){
   const dist=sep(nx+ux*j,nz+uz*j);
   if(dist<rad*rad&&dist<sep(x+ux*j,z+uz*j)-1e-8)return true
  }
 }
 return false
}
export function simulateTraffic(dt,time,car,walker=null){
 for(let q of traffic){
  let next=Infinity,clearance=Infinity;
  for(const st of q.stops){
   let d=st.at-q.at-q.half;if(d<-.08||d>69)continue;
   let state=phase(st.sig,time);
   if(state.status===1&&d<q.v*q.v/7.5+.3*q.v)q.commit=st;
   if(q.commit===st&&(state.status===0||d>42))q.commit=null;
   if(state.status!==0&&q.commit!==st){next=Math.min(next,d-1.14);clearance=Math.min(clearance,Math.max(0,d-.71))}
  }
  for(let a of [car,walker]){
   if(!a||Math.abs((a.elev||0)-q.elev)>2.3)continue;
   let dx=a.x-q.x,dz=a.z-q.z,d=dx*q.sn-dz*q.cs;
   if(d<=0||d>43)continue;
   const ca=a===car,side=ca?(a.bus?a.bus.spec.W+.05:1.07)+(a.bus?a.bus.spec.L-a.bus.spec.W:1.38)*Math.abs(S(car.h-q.heading)):.38;
   if(Math.abs(dx*q.cs+dz*q.sn)<side+q.wide){
    let gap=d-q.half-(ca?a.bus?a.bus.spec.L+.09:2.55:.54);
    next=Math.min(next,gap-1.06);clearance=Math.min(clearance,Math.max(0,gap))
   }
  }
  for(let a of q.route.flow)if(a!==q&&Math.abs(q.side-a.side)<q.wide+a.wide){
   let d=a.at-q.at;if(d>0&&d<57){next=Math.min(next,d-a.half-q.half-2.6);clearance=Math.min(clearance,Math.max(0,d-a.half-q.half-.8))}
  }
  let desired=Math.max(0,Math.min(q.cruise,next*.83));
  q.v+=Math.max(-12*dt,Math.min(3*dt,desired-q.v));let ds=Math.min(dt*q.v,clearance);
  if(q.at+ds>=q.route.lengthM)q.commit=null;
  q.at=(q.at+ds)%q.route.lengthM;setPose(q);rollTraffic(q,ds,dt)
 }
}
export function streetLife(cam,time,soft){
 const [x,y,z,h,p,mode]=cam;
 const ahead=(u,v,d)=>(x-u)**2+(z-v)**2<d*d&&((u-x)*S(h)-(v-z)*C(h)>-15||p>.5);
 for(let q of traffic)if(!q.hidden&&(q.x-x)**2+(q.z-z)**2>(q.line?4:1.8)&&ahead(q.x,q.z,soft?142:222)){
  draw(q.mesh,q.x,q.elev,q.z,q.heading,-q.grade)
  drawTrafficWheels(q,(q.x-x)**2+(q.z-z)**2)
  const l=q.line
  if(l)draw(l.mask?.has(Math.floor(q.at/12))?l.service:l.depot,q.x,q.elev,q.z,q.heading,-q.grade)
 }
 for(let sig of stops){
  const {x:a,z:b,h:r,mx,mz,wide,hub}=sig;
  if(!ahead(mx,mz,300)&&!ahead(a,b,100))continue;
  const info=phase(sig,time);
  let dx=sig.left?1.29:0;
  draw(lamps[info.status+(sig.mandatoryLeft?3:0)],mx+dx*sig.c,0,mz+dx*sig.s,r);
  if(sig.left)draw(lamps[3+phase(sig,time,true).status],mx-dx*sig.c,0,mz-dx*sig.s,r);
  for(let [px,pz,p] of sig.pedLamps||[])draw(pedLights[+!info.ped],px,0,pz,p);
 }
 if(mode==2)for(let [a,b] of lights)if(ahead(a,b,136))draw(headLight,a,0,b,h)
}
