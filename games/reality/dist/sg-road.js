import {exposedLane,laneOffsets} from './sg-aggregate.js'
import {terminalFloor,terminalCrossing} from './sg-terminals.js'
import {arcWalk} from './sg-arc.js'
import {zoneStripes} from './sg-pioneer-bays.js'
import {libraryBuffer} from './sg-ntu-bays.js'
import {footbridge} from './sg-footbridges.js'
import {apronGap,shelters} from './sg-kerbs.js'
import {prepareBusway,coachPath,shoulderProfile,widening} from './sg-busway.js'
import {oneDirection,slipApproach,arrows as turnMasks} from './sg-rights.js'
import {prepareMarkings,nearbySymbol,alignedStation,paintSymbol,laneSymbols,busGuide,markedAt,streetPaint} from './sg-markings.js'
import {db,nearRoad,inBlock,nearby,junctionKey} from './sg-net.js'
import {face,box,pole,wall,plane,local,patch,bakedTriangle,WHITE,PI,C,S,clamp} from './geo.js'
import {surface,LIT,materials} from './render.js'
import {rect,txt,mats} from './paint.js'
const {min,max,abs,round,hypot,atan2}=Math
const line=0xf4f2df,yellow=0xf9c535,silver=0xacbabd,steel=0x66757a
const arrows={},circles={}
let stop,giveway,bus,asphalt,covered,curb,grate,passes,period
export const laneTexture=tex=>tex===asphalt||tex===covered||tex===mats.road
function polygon(g,c,...p){
 g.fillStyle=c;g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();g.fill()
}
function circle(g,r,c){g.fillStyle=c;g.beginPath();g.arc(64,64,r,0,2*PI);g.fill()}
const boardSites=new Set()
// At EW28 the AYE destination belongs to the slip road, not the two
// northbound lanes. Put the fork before the split and show both choices.
const pioneerIn=11955,pioneerApproach=14190,pioneerSlip=14266,pioneerOut=105688
export function prepareRoad(){
 prepareBusway()
 prepareMarkings()
 prepareMerges()
 joinWestStreet()
 const seen=new Map()
 for(const w of db.roads){
  const t=w.sg||[]
  if(!t[5]||w[7]<28||w[3]&4||w[8]===pioneerSlip)continue
  const [x,z]=w[5],label=t[5].split(/[;|]/)[0],list=seen.get(label)||[]
  if(list.some(([u,v])=>hypot(u-x,v-z)<54))continue
  list.push([x,z]);seen.set(label,list);boardSites.add(w[8])
 }
 for(const sp of new Set(db.roads.map(w=>w.sg?.[0]).filter(v=>v>0&&v<=100))){
  circles[sp]=surface(128,128,g=>{
   circle(g,63,'#fff');circle(g,61,'#ca2727');circle(g,49,'#fffdf1')
   txt(g,sp,64,66,60,'#10181a',80,800)
  },2)
 }
 passes=surface(512,192,g=>{
  rect(g,'#edf1f2',0,0,512,192)
  rect(g,'#a92327',6,6,500,86)
  txt(g,'RESTRICTED AREA',256,49,45,'#ffffff',464,800)
  txt(g,'Pass holders only',256,136,47,'#202728',458,700)
 },2)
 stop=surface(128,128,g=>{
  for(const r of [63,57]){
   let p=[]
   for(let j=0;j<8;j++){const a=(j+.5)*PI/4;p.push(64+r*C(a),64+r*S(a))}
   polygon(g,r===63?'#fff':'#c82625',...p)
  }
  txt(g,'STOP',64,65,41,'white',105,800)
 },2)
 giveway=surface(128,128,g=>{
  polygon(g,'#ce2828',0,8,128,8,64,123);polygon(g,'#fff',18,19,110,19,64,100)
  txt(g,'GIVE',64,37,23,'#1d2223');txt(g,'WAY',64,58,23,'#1d2223')
 },2)
 for(let k=1;k<=7;k++)arrows[k]=surface(128,256,g=>{
  const c='#fcf9eb'
  rect(g,c,56,k&2?47:127,16,k&2?200:120)
  if(k&2)polygon(g,c,64,3,39,75,64,57,89,75)
  for(let d of [-1,1])if(k&(d===1?4:1)){
   g.save();g.translate(64,136);g.scale(d,1)
   polygon(g,c,-8,8,-8,-10,23,-53,15,-65,61,-79,45,-22,35,-38,8,3,8,8);g.restore()
  }
 })
 // Right-hand median openings can be dedicated or shared with a
 // straight or right movement. Keep each return head distinct from
 // the bent right arrow for an ordinary junction.
 for(const k of [8,10,12])arrows[k]=surface(128,256,g=>{
  const c='#fcf9eb',stem=30
  g.lineWidth=15;g.strokeStyle=c
  g.beginPath();g.moveTo(stem,247);g.lineTo(stem,92)
  g.bezierCurveTo(stem,16,98,16,98,92);g.lineTo(98,116);g.stroke()
  polygon(g,c,98,167,73,101,98,115,123,101)
  if(k&2){
   rect(g,c,stem-7.5,45,15,53)
   polygon(g,c,stem,3,stem-24,70,stem,53,stem+24,70)
  }
  if(k&4)polygon(g,c,23,221,23,201,50,173,50,157,87,166,77,211,67,190,38,221)
 })
 bus=surface(256,256,g=>{
  g.save();g.scale(1,1.88);txt(g,'BUS',128,69,120,'#ffe25a',233,800);g.restore()
 })
 grate=surface(64,256,g=>{
  rect(g,'#807f73',0,0,64,256)
  rect(g,'#343938',6,2,52,252)
  for(let i=6;i<253;i+=13)rect(g,'#696f6c',6,i,52,5)
  rect(g,'#898f8c',28,1,5,254)
 })
 curb=surface(128,16,g=>{rect(g,'#363d40',0,0,128,16);rect(g,'#dddccf',0,0,64,16)})
 asphalt=exposedLane()
 period=laneOffsets(db.roads,db.joints,junctionKey)
 // Original, unexposed paving remains inside tunnels.
 covered=surface(256,512,g=>{
  let seed=4756
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const im=g.createImageData(256,512)
  for(let i=0;i<256*512;i++){
   let x=(i%256)/256
   let c=90+(rand()+rand()-1)*24+6*C(4*PI*x)+3*S(6*PI*x)+2*C(12*PI*x)
   im.data.set([c,c+4,c+8,255],i*4)
  }
  g.putImageData(im,0,0)
  for(let i=0;i<175;i++)rect(g,rand()<.5?'#1519200b':'#dce1e009',rand()*256,rand()*512,rand()*2.3,rand()*130)
 },1)
}
const joint=(x,z)=>db.joints.get(round(x*10)+1e6*round(z*10))
const compact=s=>s.replace(/\bRoad\b/g,'Rd').replace(/\bAvenue\b/g,'Ave').replace(/\bStreet\b/g,'St').replace(/\bBoulevard\b/g,'Blvd').replace(/\bExpressway\b/g,'Expwy')
function crossingWidth(con,id){
 if(!con||con.length<3)return 0
 let r=0
 for(let i of con)if(i!==id)r=max(r,db.roads[i][1]*.05)
 return r
}
// With just two same-name ways at a node, losing the third lane is
// a merge. The game steers lanes 1 and 2 into lane 1. Ease the remaining
// divider to the new two-lane centre and continue the verge as a shoulder.
// This cannot confer an extra lane or widen the route acceptance tests.
const mergeTapers=new WeakMap()
// The 179 approach widens by one lane without an intervening junction.
// The coach verge grows on the incoming side. Cut both kerbs at the
// bisector, leaving the original painted lane dividers and rights alone.
const westStreet=new WeakMap()
function joinWestStreet(){
 const a=db.roads[93256],b=db.roads[93257]
 if(!a||!b||a[1]!==65||a[2]!==2||b[1]!==98||b[2]!==3||a[4]!==b[4])return
 const k=junctionKey(b,0)
 if(k!==junctionKey(a,a[5].length-2)||db.joints.get(k)?.length!==2)return
 const [x,z]=b[5]
 let source,target
 nearby(x,z,o=>{
  for(const s of o.r){
   if(s[0]===93256&&abs(a[7]-s[8]-s[5])<.001)source=s
   if(s[0]===93257&&!s[8])target=s
  }
 })
 if(!source||!target)return
 const [,,,u,v]=source,[,,,r,t]=target,dot=u*r+v*t
 if(dot<.98)return
 for(const d of [-1,1]){
  const incoming=widening(shoulderProfile(source,d),source[5])
  const outgoing=widening(shoulderProfile(target,d),0)
  if(abs(incoming-outgoing-d*1.65)>.001)return
 }
 const bend=(u*t-v*r)/(1+dot)
 westStreet.set(source,{to:b[8],bend:-bend})
 westStreet.set(target,{from:a[8],bend})
}
const ease=t=>t*t*(3-2*t)
export const mergeTaper=s=>mergeTapers.get(s)
function prepareMerges(){
 for(const a of db.roads){
  if(a[0]<2||a[0]>4||a[3]!==1||a[2]!==3||a[1]!==98||!a[4]||a[7]<36||
   a.deck||a.sg?.[1]||a.sg?.[3]||a.sg?.[20]||a.sg?.[24]==='no')continue
  const key=junctionKey(a,a[5].length-2),joint=db.joints.get(key)
  if(joint?.length!==2)continue
  const b=db.roads[joint.find(id=>id!==a[8])]
  if(!b||junctionKey(b,0)!==key||b[0]!==a[0]||b[4]!==a[4]||b[3]!==1||b[2]!==2||
   b[1]!==65||b.deck||b.sg?.[3]||b.sg?.[20]||b.sg?.[24]==='no')continue
  const [x,z]=b[5]
  let inSeg,outSeg,branch=false
  nearby(x,z,o=>{
   for(const s of o.r){
    if(s[0]===a[8]&&s[8]+s[5]>a[7]-.001)inSeg=s
    if(s[0]===b[8]&&!s[8])outSeg=s
    // The compact joint list omits service and parking entrances.
    if(s[0]!==a[8]&&s[0]!==b[8]&&db.roads[s[0]][0]===6&&
     (hypot(x-s[1],z-s[2])<.01||hypot(x-s[1]-s[3]*s[5],z-s[2]-s[4]*s[5])<.01))branch=true
   }
  })
  if(branch||!inSeg||!outSeg||inSeg[5]<28||outSeg[5]<28||
   [inSeg,outSeg].some(s=>shoulderProfile(s,1)||shoulderProfile(s,-1)))continue
  const u=outSeg[3],v=outSeg[4],dot=inSeg[3]*u+inSeg[4]*v
  if(dot<.988)continue
  // Exclude arrows and local access markings at the taper itself.
  if([a,b].some(w=>w.marks?.some((k,i)=>i%3===1&&
    (w===a?w[7]-k*.1:k*.1)<25)))continue
  const bend=(inSeg[3]*v-inSeg[4]*u)/(1+dot)
  const n=Math.ceil(outSeg[5]/2),step=outSeg[5]/n
  const offsets=Array.from({length:n+1},(_,j)=>1.65*ease(max(0,1-j*step/24)))
  const paved=edgeIndex({x,z})
  let blocked=false
  for(let d=0;d<=24&&!blocked;d+=.5)for(const side of [-1,1]){
   const r=side*(3.25+1.65*ease(1-d/24))
   const X=x+u*d-v*r,Z=z+v*d+u*r
   if(paved(b[8],X,0,Z,.14,0,[a[8]])||inBlock(X,Z)||coachPath(X,Z,.42)||terminalCrossing(X,Z,.48)){
    blocked=true;break
   }
  }
  if(blocked)continue
  mergeTapers.set(inSeg,{to:b[8],bend:-bend})
  mergeTapers.set(outSeg,{from:a[8],bend,1:{d:1,offsets,step},'-1':{d:-1,offsets,step}})
 }
}
// A short-lived spatial index of neighboring paved ribbons. Entire ramps may
// share pavement for tens of metres before their mapped centerlines separate.
export function edgeIndex(o,radius=1){
 const grid=new Map(),code=(i,j)=>i+j*65536,size=16
 nearby(o.x,o.z,t=>{
  for(const s of t.r){
   const [id,x,z,u,v,len]=s,w=db.roads[id]
   if(w.duplicateOf!=null||w[0]>6||!w.tunnel&&min(s[6],s[7])<0)continue
   const r=w[1]*.05+3.13,xx=x+u*len,zz=z+v*len
   const i0=Math.floor((min(x,xx)-r)/size),j0=Math.floor((min(z,zz)-r)/size)
   const i1=Math.floor((max(x,xx)+r)/size),j1=Math.floor((max(z,zz)+r)/size)
   for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
    const k=code(i,j)
    let g=grid.get(k)
    if(!g)grid.set(k,g=[])
    g.push(s)
   }
  }
 },radius)
 function overlaps(id,x,y,z,margin=.15,top=y,continuing=null){
  const list=grid.get(code(Math.floor(x/size),Math.floor(z/size)))
  if(!list)return false
  for(const s of list){
   if(s[0]===id||continuing?.includes(s[0]))continue
   const t=(x-s[1])*s[3]+(z-s[2])*s[4]
   const a=clamp(t,0,s[5])
   const elevation=s[6]+(s[7]-s[6])*a/s[5]
   if(elevation>top+1.2||elevation<y-1.2)continue
   const r=db.roads[s[0]][1]*.05+margin
   if((x-s[1]-a*s[3])**2+(z-s[2]-a*s[4])**2<r*r)return true
  }
  return false
 }
 overlaps.cells=grid
 overlaps.size=size
 // Check the swept ends of vehicles on adjacent links, including an
 // earlier or later straight of the very same tightly curved road.
 overlaps.sweep=(self,x,y,z)=>{
  const list=grid.get(code(Math.floor(x/size),Math.floor(z/size)))
  if(!list)return false
  for(const s of list){
   if(s===self)continue
   const [,a,b,u,v,len,lo,hi]=s
   const t=(x-a)*u+(z-b)*v
   if(t< -2.91||t>len+2.91)continue
   const ground=lo+(hi-lo)*clamp(t/len,0,1)
   if(ground>y+1.25||y>ground+1.96)continue
   const w=db.roads[s[0]],half=w[1]*.05
   if(abs((x-a)*v-(z-b)*u)<half-half/w[2]+1.39)return true
  }
  return false
 }
 return overlaps
}
// Leave 4.5 m above the traffic surface even on stacked viaducts with
// 5.5 m deck spacing. The pavement sits up to .073 m above the profile.
const beamDepth=.84
// Reject both the bearing and the base if the support would be on a
// traffic lane, a walkway, a ramp or a station. At a pair of parallel
// viaducts a cantilever often fits better than a column in the road.
function viaductPier(s,w,overlaps){
 const [id,x,z,u,v,len,h0,h1,start]=s
 const t=Math.ceil((start-11)/36)*36+11-start
 if(t<0||t>=len||min(h0,h1)<4.98)return
 const y=h0+(h1-h0)*t/len
 const X=x+u*t,Z=z+v*t
 const deck=min(h0,h1)>7.85?beamDepth:.32
 const sites=y>8.95?[0,w+.4,-w-.4,w+2.4,-w-2.4]:[0]
 function fits(offset,top){
  const a=X-v*offset,b=Z+u*offset
  if(inBlock(a,b)||overlaps(id,a,-4.68,b,1.57,top)||coachPath(a,b,1.88))return false
  let free=true
  nearby(a,b,o=>{
   for(const [,p,q,m,n,,e=0,width=2.74] of o.f){
    if(e>top+.15)continue
    const k=clamp(((a-p)*m+(b-q)*n)/(m*m+n*n||1),0,1)
    if((p+k*m-a)**2+(q+k*n-b)**2<(width*.5+1.29)**2){free=false;break}
   }
  })
  return free
 }
 for(const offset of sites){
  const cap=y-deck,base=cap-(y>8.95?1.14:.21)
  if(!fits(offset,base))continue
  const half=min(w*.74,3.82),a=min(-half,offset-.99),b=max(half,offset+.99)
  let clear=true
  for(let q=a;q<=b&&clear;q+=.75){
   if(overlaps(id,X-v*q,base-4.82,Z+u*q,1.33,cap-1.28))clear=false
  }
  if(!clear&&offset)continue
  local(X,0,Z,atan2(v,u),()=>{
   const high=clear?base:cap
   box(0,high*.5,offset,1.62,high,1.54,0xa5a59a)
   box(0,.34,offset,1.86,.69,1.82,0x898f8a)
   if(clear){
    box(0,(base+cap)*.5,(a+b)*.5,1.72,cap-base,b-a,0x929791,true)
    box(0,cap-.12,(a+b)*.5,1.89,.27,b-a+.17,0xb6b7ad,true)
   }
  })
  break
 }
}
export function roadStrip(s,detail,signs,tree,overlaps){
 const [id,x,z,u,v,len,sy,ey,start,m0=0,m1=0]=s,way=db.roads[id]
 if(way.duplicateOf!=null)return
 const [type,width,n,flags,name]=way,t=way.sg||[],one=oneDirection(way)
 // These multi-lane service roads still have lane markings. Only the
 // drawing style changes, never the road type or the private access bit.
 const airport=type===6&&n>1&&one&&(db.names[name]==='Airline Road'||db.names[name]==='Airport Cargo Road')
 const kind=airport?4:type
 const bore=way.tunnel&&min(sy,ey)<0
 if(!detail&&kind>4&&!bore)return
 const w=width*.05,h=.038+(7-kind)*.002,ped=kind===7,bridge=sy+ey>.07,lane=2*w/n
 const end=start+len,total=way[7],H=atan2(u,-v),merge=mergeTaper(s)
 const join=westStreet.get(s),seam=merge||join
 const first=seam?.from!=null?seam.bend:m0,last=seam?.to!=null?seam.bend:m1
 let profile
 function p(a,r,y,edge=true,begin=first,finish=last){
  if(profile&&edge)r+=widening(profile,a)
  const bend=a<=0?begin:a>=len?finish:(begin*(len-a)+finish*a)/len
  const f=a+clamp(r*bend,-len*.48,len*.48)
  return [x+u*f-v*r,y+sy+(ey-sy)*clamp(a/len,0,1),z+v*f+u*r]
 }
 function intervals(a,b,draw){
  const step=profile.step
  let lo=a
  for(let j=Math.floor(a/step)+1;j*step<b-.0001;j++){
   draw(lo,j*step);lo=j*step
  }
  if(b>lo)draw(lo,b)
 }
 function strip(r,b,a,d,y,c,tex=0,xr=1,yr=1){
  if(join&&(tex===grate||tex===mats.pave)&&d>a){
   const pt=(t,q,uv)=>[...p(t,q,y),uv,(t-(join.to?len:0))*yr/(d-a)]
   const span=(l,h)=>patch(pt(l,r,0),pt(l,b,xr),pt(h,b,xr),pt(h,r,0),tex,c)
   return profile?intervals(a,d,span):span(a,d)
  }
  if(profile){
   const pt=(t,q,uv)=>[...p(t,q,y),uv,(t-a)*yr/(d-a)]
   return intervals(a,d,(l,h)=>patch(pt(l,r,0),pt(l,b,xr),pt(h,b,xr),pt(h,r,0),tex,c))
  }
  if(d>a)face(p(a,r,y),p(a,b,y),p(d,b,y),p(d,r,y),c,tex,1,xr,yr)
 }
 const lead=detail&&period.widths.get(id)
 function along(a,d){
  const u=(d+w)/lane
  if(!lead||start+a>=lead.metres)return u
  return u+((d+lead.edge)/lead.lane-u)*(1-ease(max(0,start+a)/lead.metres))
 }
 function repeat(r,b,y,c,tex,U,V,apron=0){
  const offset=start+(tex===asphalt?period.phase[id]:0)
  const pt=(a,d)=>[...p(a,d,y),tex===asphalt?along(a,d):(d-r)/U,(a+offset)/V]
  patch(pt(-apron,r),pt(-apron,b),pt(len+apron,b),pt(len+apron,r),tex,c)
 }
 function side(r,b,a,d,y,top,c,tex=0){
  if(join&&tex===curb&&d>a){
   const pt=(t,q,h,v)=>[...p(t,q,h),(t-(join.to?len:0))/1.62,v]
   const span=(l,h)=>patch(pt(l,r,y,0),pt(h,r,y,0),pt(h,b,top,1),pt(l,b,top,1),tex,c)
   return profile?intervals(a,d,span):span(a,d)
  }
  if(profile){
   const pt=(t,q,h,v)=>[...p(t,q,h),(t-a)/1.62,v]
   return intervals(a,d,(l,h)=>patch(pt(l,r,y,0),pt(h,r,y,0),pt(h,b,top,1),pt(l,b,top,1),tex,c))
  }
  if(d>a)face(p(a,r,y),p(d,r,y),p(d,b,top),p(a,b,top),c,tex,1,(d-a)/1.62,1)
 }
 if(!detail){strip(-w,w,-.28,len+.28,h,ped?0xc7b38b:0x555e65);return}
 if(id===130457&&start===0){
  local(20004.7,0,-3935,2.98,()=>{
   for(const d of [-.93,.93])pole(d,1.54,0,.044,3.08,steel,6)
   box(0,2.68,0,2.8,1.06,.081,0x8d999d)
   wall(0,2.68,.047,2.8,1.06,0,WHITE,passes)
  })
 }
 const from=joint(x,z),to=joint(x+u*len,z+v*len)
 const continuation=seam?[seam.to??seam.from]:bridge&&(from||to)?[...(from||[]),...(to||[])].filter(j=>{
  const next=db.roads[j]
  // Both single-lane flyovers end at the same two-lane merge.
  // Treat the neighbouring ramp as occupied pavement there.
  if(id===8836&&j===8837||id===8837&&j===8836)return false
  return next!==way&&next[3]&2&&next[4]===name&&next[1]===width&&
   next.deck?.some(p=>p[3]*u+p[4]*v>.95&&min(hypot(p[1]-x,p[2]-z),hypot(p[1]-x-u*len,p[2]-z-v*len))<16)
 }):null
 const a=crossingWidth(continuation?from?.filter(i=>!continuation.includes(i)):from,id)
 const b=crossingWidth(continuation?to?.filter(i=>!continuation.includes(i)):to,id)
 const pad=bore?0:ped?.08:flags&8?.15:.32
 // Keep the short joint overlap paved on both sides of each OSM node.
 if(ped||bore)strip(-w,w,-pad,len+pad,h-.004,ped?0xb6aaa0:WHITE,ped?0:covered,n,(len+2*pad)/8)
 else repeat(-w,w,h-.004,WHITE,asphalt,lane,8,pad)
 const paved=ped||['paving_stones','sett','cobblestone'].includes(t[9])
 repeat(-w,w,h,paved?0xf8e7d2:t[9]==='concrete'?0xfff7e9:WHITE,paved?mats.pave:t[9]==='concrete'?mats.road:bore?covered:asphalt,paved?3.2:lane,8)
 if(ped)return
 if(!start&&id===73042)libraryBuffer(db.roads,([a,b,r],[d,e,t])=>{
  const ribbon=(offset,width,height,color,tex=0)=>{
   const u=b+r*offset,v=e+t*offset
   face([a,height,u-width],[a,height,u+width],[d,height,v+width],[d,height,v-width],color,tex)
  }
  ribbon(0,.92,h-.002,WHITE,asphalt)
  for(const sign of [-1,1])ribbon(sign,.065,h+.012,line)
  if(r>.36&&t>.36&&d%3===0)
   face([a,h+.012,b-r+.06],[a+.2,h+.012,b-r-.053],[d,h+.012,e+t-.06],[d-.2,h+.012,e+t+.053],line)
 })
 if(!start&&(id===5605||id===92361))zoneStripes(id,(X,Z,a,b,lo,hi,bus)=>{
  const pt=(d,r)=>[X+a*d-b*r,h+.015,Z+b*d+a*r]
  const w=bus?.082:.05
  face(pt(lo,w),pt(lo,-w),pt(hi,-w),pt(hi,w),bus?yellow:line)
 })
 if(bridge&&min(sy,ey)>1.2){
  // A continuous soffit hides the backs of the asphalt and broken lines.
  const deep=min(sy,ey)>7.85
  strip(-w-.31,w+.31,-.015,len+.015,-.32,0x676e70)
  if(deep)for(const d of [-1,1]){
   const r=w*.49*d
   side(r-.72,r-.51,0,len,-.32,-beamDepth,0x6d767b)
   strip(r-.51,r+.51,0,len,-beamDepth,0x545d62)
   side(r+.72,r+.51,0,len,-.32,-beamDepth,0x838a8b)
  }
  viaductPier(s,w,overlaps)
 }
 const startMark=min(len,a+.04),stopMark=max(0,len-b-.04)
 const nf=one?n:t[15]||Math.ceil(n/2)
 const edge=(r,wid,c)=>strip(r-wid,r+wid,startMark,stopMark,h+.011,c)
 for(const d of [-1,1]){
  const r=d*w
  if(bore){
   if(kind<6&&t[24]!=='no')edge(r-d*.2,.067,kind<3||flags&8?line:yellow)
   continue
  }
  profile=merge?.[d]||shoulderProfile(s,d)
  if(profile){
   const pt=(t,outer)=>{
    const q=outer?r+widening(profile,t):r-d*.025
    return [...p(t,q,h-.001,false),along(t,q),(t+start+period.phase[id])/8]
   }
   intervals(0,len,(a,b)=>patch(pt(a,false),pt(a,true),pt(b,true),pt(b,false),asphalt))
   if(profile.corner&&seam?.to==null){
    const [X,Z]=profile.corner
    const dy=(end+period.phase[id])/8,a=p(len,0,h-.003,false),b=p(len,r,h-.003)
    const dx=X-a[0],dz=Z-a[2]
    const corner=[X,h-.003,Z,along(len,-v*dx+u*dz),dy+(u*dx+v*dz)/8]
    bakedTriangle([...a,along(len,0),dy],[...b,along(len,r+widening(profile,len)),dy],corner,asphalt,WHITE,1,1,1)
   }
  }
  // T1 Departure Crescent carries the airport kerb at deck level.
  // Place the guardrail outside the waiting strip, leaving the doors
  // clear, rather than across the passengers' path.
  if(id===120991&&d<0&&bridge&&start>77&&end<169){
   strip(r,r-2.36,0,len,h+.083,0xf7f3ee,mats.pave,.86,len/2.6)
   side(r,r,0,len,h-.02,h+.083,WHITE)
   strip(r-.2,r-.33,0,len,h+.095,yellow)
   side(r-2.31,r-2.31,0,len,-.30,1.11,0x939f9e)
   strip(r-2.24,r-2.37,0,len,1.12,silver)
   continue
  }
  // The single-lane Thomson loop has a narrow strip of paved shoulder.
  // Allow for the overhang on its outside bends and into the merge.
  const rail=bridge&&(id===6628||id===8836)?r+d*.56:r
  const ranges=[]
  let begin=null
  const slices=Math.max(1,Math.ceil(len/2.7))
  for(let i=0;i<=slices;i++){
   const t=min(len,(i+.5)*len/slices)
   const [cx,cy,cz]=p(t,rail+d*.43,0)
   const clear=bridge&&!(id===4925&&start<20)||[i,i+.5,i+1].every(j=>{
    const [X,,Z]=p(j*len/slices,r+d*1.02,0)
    return !coachPath(X,Z,.54)
   })
   const ok=i<slices&&!overlaps(id,cx,cy-(bridge?3.25:0),cz,.78,cy,continuation)&&!apronGap(...p(t,r+d*.48,0))&&
    clear&&(!(bridge||kind<2||flags&8)||[0,.25,.5,.75,1].every(k=>
     !overlaps.sweep(s,...p((i+k)*len/slices,rail+d*.29,0))))
   if(ok&&begin==null)begin=i*len/slices
   if(!ok&&begin!=null){ranges.push([begin,i*len/slices]);begin=null}
  }
  for(const [lo,hi] of ranges){
   if(bridge){
    strip(r,rail+d*.55,lo,hi,h-.02,0xa4a69f)
    side(rail+d*.39,rail+d*.39,lo,hi,-.32,.89,0x939f9e)
    side(rail+d*.402,rail+d*.402,lo,hi,-.25,-.14,0x5c6c73)
    side(rail+d*.39,rail+d*.39,lo,hi,.83,.92,silver)
    strip(rail+d*.23,rail+d*.49,lo,hi,.92,0xced0c8)
   }else if(type<=5&&!(flags&4)){
    const curbStart=max(lo,a?min(a+.65,len):0),curbEnd=min(hi,b?max(0,len-b-.65):len)
    const walk=t[d<0?22:23]||t[10]
    const sidewalk=kind>1&&!(flags&8)&&!['no','none','separate',d<0?'right':'left'].includes(walk)
    strip(r,r+d*(sidewalk?1.85:.44),curbStart,curbEnd,h-.012,0xa7a79a)
    if(kind>1&&!(flags&8)&&curbEnd-curbStart>.14){
     const edge=r+d*.24
     if(!sidewalk){
      strip(r,edge,curbStart,curbEnd,h+.079,0xb7b4a6)
      side(r,r,curbStart,curbEnd,h-.02,h+.079,WHITE,kind<5?curb:0)
      side(edge,edge,curbStart,curbEnd,-.02,h+.08,0x8b9088)
     }
     if(kind<5)strip(r+d*.295,r+d*.59,curbStart,curbEnd,h+(sidewalk?.096:.025),WHITE,grate,1,(curbEnd-curbStart)/1.78)
    }
    if(sidewalk){
     strip(r,r+d*1.8,curbStart,curbEnd,h+.092,0xf7f3ee,mats.pave,.69,(curbEnd-curbStart)/2.6)
     side(r,r,curbStart,curbEnd,h-.02,h+.092,WHITE,kind<5?curb:0)
    }else if(kind<2||flags&8){
     side(r+d*.48,r+d*.48,curbStart,curbEnd,.49,.76,0xabb6b6)
     strip(r+d*.43,r+d*.55,curbStart,curbEnd,.76,0xd0d6d5)
     for(let i=3-start%3;i<len&&i<curbEnd;i+=3)if(i>=curbStart){
      const [cx,cy,cz]=p(i,r+d*.49,.4);box(cx,cy,cz,.08,.76,.078,steel)
     }
    }
   }
   if(kind<6&&t[24]!=='no'){
    const parking=t[d<0?25:26]
    const sideLine=(offset,width,col)=>strip(r-d*offset-width,r-d*offset+width,
     join?.from?lo:max(lo,startMark),join?.to?hi:min(hi,stopMark),h+.011,col)
    if(kind<3||bridge||flags&8)sideLine(.21,.072,line)
    else if(!parking&&kind<5)sideLine(.2,.053,yellow)
   }
  }
 }
 profile=undefined
 if(kind>5){
  // Service streets do not normally receive guide arrows. Here a slip
  // leaves before the intersection and the shared lane needs advance notice.
  const d=slipApproach(id)
  if(d){
   const at=min(14,total*.5),j=(d>0?total-at:at)-start
   if(j>-2.15&&j<len+2.15)turnMasks(way,d).forEach((mask,i)=>
    paintSymbol(p,len,j,d*((i+.5)*lane-w),h+.021,min(lane*.69,1.69),4.3,arrows[mask],d))
  }
  return
 }
 if(t[24]!=='no')for(let i=1;i<n;i++){
  const r=-w+lane*i,ctr=!one&&i===nf
  const left=i===1&&(t[20]==='lane'||t[3]==='1'||t[3]==='2'||t[3]?.startsWith('designated'))
  const right=i===n-1&&!one&&(t[21]==='lane'||t[4]?.startsWith('designated'))
  if((left||right)&&!ctr){
   busGuide(way,left?1:-1,start,startMark,stopMark,(lo,hi,width,red)=>{
    strip(r-width*.5,r+width*.5,lo,hi,h+.011,yellow)
    if(red){
     const x=r+(left?1:-1)*(width*.5+.084)
     strip(x-.075,x+.075,lo,hi,h+.011,0xde3425)
    }
   })
   for(let k=18-start%74;k<len;k+=74)if(k>startMark+2&&k<stopMark-2){
    if(nearbySymbol(way,0,left?1:-1,start+k,true))continue
    paintSymbol(p,len,k,r+(left?-.5:.5)*lane,h+.016,min(2.1,lane*.77),3.66,bus,left?1:-1)
   }
  }else if(ctr){
   edge(r,.06,line)
   if(kind<4&&n>=4)edge(r+.18,.054,line)
  }else{
   for(let k=Math.ceil((start-3)/6)*6-start;k<stopMark;k+=6){
    const lo=max(startMark,k),hi=min(stopMark,k+2.95)
    if(hi<=lo)continue
    if(merge?.to!=null){
     // The right two lanes merge. Do not draw a third lane into the
     // taper, or use the edge stripe as a spurious second divider.
     if(i===2)strip(r-.064,r+.064,lo,min(hi,len-21),h+.012,line)
     else{
      const centre=t=>r*ease(clamp((len-t)/24,0,1))
      const pt=(t,d)=>p(t,centre(t)+d*.064,h+.012)
      face(pt(lo,-1),pt(lo,1),pt(hi,1),pt(hi,-1),line)
     }
    }else if(id===pioneerIn||id===pioneerOut){
     // At the station the left lane branches. The original divider
     // bends right to separate the two northbound lanes and bends
     // back to the centre once the southbound slip road has split.
     const taper=t=>max(0,1-(id===pioneerIn?(total-start-t)/34:(start+t)/28))*4.9/3
     const left=t=>p(t,taper(t)-.064,h+.012),right=t=>p(t,taper(t)+.064,h+.012)
     face(left(lo),right(lo),right(hi),left(hi),line)
     if(id===pioneerIn)strip(-4.9/3-.064,-4.9/3+.064,max(lo,total-start-16),hi,h+.012,line)
    }else strip(r-.064,r+.064,lo,hi,h+.012,line)
   }
  }
 }
 laneSymbols(way,start,len,p,h,arrows)
 // Keep the source turn:lanes arrows in gaps in LTA coverage.
 for(const d of [1,-1]){
  if(d<0&&one)break
  const turns=t[d>0?1:2]
  if(!turns)continue
  const dest=d>0?way[5].slice(-2):way[5].slice(0,2)
  const stopDist=id===pioneerIn?34:crossingWidth(joint(...dest),id)
  for(let at=stopDist+min(12,max(4,(total-stopDist)*.54));at<min(total,stopDist+85);at+=36){
   // A short ramp can leave part of the painted arrow on the previous
   // way. Fit its 4.3 m length inside this way's height profile.
   const centre=alignedStation(way,d,d===1?total-at:at)
   const j=clamp(centre,2.15,total-2.15)-start
   if(j<=-2.15||j>=len+2.15||total<6)continue
   const masks=turnMasks(way,d)
   turns.split('|').slice(0,d===1?nf:n-nf).forEach((turn,i)=>{
    const k=masks?.[i]??(Number(turn.includes('left'))+2*Number(turn.includes('through'))+4*Number(turn.includes('right')))
    const turnAtPocket=!i&&at<36&&slipApproach(id)===d?k|1:k
    if(!arrows[turnAtPocket]||nearbySymbol(way,i,d,start+j))return
    paintSymbol(p,len,j,d*((i+.5)*lane-w),h+.021,min(lane*.69,1.69),4.3,arrows[turnAtPocket],d)
   })
  }
 }
 if(flags&4||bore)return
 const marker=(d,side=1)=>p(d,-side*(w+.95),.04)
 const at=clamp(total*.25,1.5,12)-start
 if(at>=0&&at<len&&total>14){
  const joins=joint(way[5][0],way[5][1])||[]
  if(circles[t[0]]&&(!joins.some(j=>j!==id&&db.roads[j].sg?.[0]===t[0])||total>480)){
   const [xx,yy,zz]=marker(at)
   if(!overlaps(id,xx,yy,zz,.6,yy+2.8)&&!inBlock(xx,zz,yy)&&(yy>4.8||!coachPath(xx,zz,.44))){
    pole(xx,yy+1.36,zz,.045,2.72,steel,6,1)
    wall(xx-u*.09,yy+2.56,zz-v*.09,.74,.74,H,WHITE,circles[t[0]])
   }
  }
  const fork=id===pioneerApproach
  if(fork||boardSites.has(id)&&!joins.some(j=>j!==id&&db.roads[j].sg?.[5]===t[5])){
   const [xx,yy,zz]=p(at,0,.035)
   // The underside of EW28 is at 7.07 m. Keep a gap above the sign
   // and more than 5 m of clearance over the finished pavement.
   const height=fork?5.98:6.62
   const route=fork?db.roads[pioneerSlip].sg:t
   const bits=[...new Set(route[5].split(/[;|]/).map(a=>a.trim()).filter(Boolean))].slice(0,2)
   // Check the actual span of overhead signs and the full height of their
   // uprights, including other roads passing above the mounting surface.
   if(bits.length&&![-3.3,-1.65,0,1.65,3.3].some(k=>overlaps(id,xx-v*k,yy+2.5,zz+u*k,1,yy+7.5))){
    const supports=[]
    for(const direction of [-1,1]){
     let offset=w+.41
     while(offset<=w+16){
      const x=xx-v*direction*offset,z=zz+u*direction*offset
      // A roadside column which clears the centreline can still hit
      // the mirror or the swept rear corner of a double-decker.
      if(!overlaps(id,x,yy,z,.5,yy+7)&&!inBlock(x,z,yy)&&(yy>4.8||!coachPath(x,z,.32)))break
      offset+=.9
     }
     if(offset<=w+16)supports.push(direction*offset)
    }
    // A relocated support can lengthen the crossbar into a parallel
    // flyover, even when the panel and both feet are clear.
    for(let q=min(-w,...supports);q<=max(w,...supports);q+=.57)
     if(overlaps(id,xx-v*q,yy+5.55,zz+u*q,.72,yy+7.49)){supports.length=0;break}
    if(supports.length)local(xx,yy,zz,H,()=>{
     for(const off of supports)pole(off,(height+.37)*.5,0,.135,height+.37,steel,7,.94)
     const east=max(w,...supports),west=min(-w,...supports)
     box((east+west)*.5,height+.2,0,east-west+.24,.26,.23,silver)
     box(0,height,.21,6.87,1.75,.16,0x165d4b)
    })
    if(supports.length)signs.push({x:xx-u*.31,z:zz-v*.31,y:yy+height,h:H,name:compact(bits[0]),
     sub:fork?'Pioneer Rd North  (NTU)':compact(bits[1]||''),fork,
     ref:route[6]?.split(/[;|]/)[0],board:true,exit:!!(flags&8)})
   }
  }
 }
 if(bridge)return
 if(to&&to.length>=3&&name&&kind>0&&len>2.1){
  const cross=to.map(j=>db.roads[j]).find(w=>w[4]&&w[4]!==name&&w[0]>=1)
  if(cross&&cross[0]<=5){
   // A 3.14 m panel on a post 95 cm from the edge overhangs the lane.
   // Keep the complete sign over the verge, or move it back up the street.
   mount:for(const back of [0,2.6,5.2,8.4])for(const extra of [2.22,2.98,3.83,4.78]){
    const at=max(.8,len-b-1.8)-back
    if(at<0)break
    const [xx,,zz]=p(at,-w-extra,0)
    if([-1.57,-.78,0,.78,1.57].some(d=>{
     const X=xx-u*.09-v*d,Z=zz-v*.09+u*d
     return overlaps(-1,X,0,Z,.38,3.2)||coachPath(X,Z,1.32)||inBlock(X,Z)
    }))continue
    if(terminalCrossing(xx,zz,1.92))continue
    pole(xx,1.52,zz,.052,3.04,steel,6,1)
    signs.push({x:xx-u*.09,z:zz-v*.09,y:2.88,h:H,name:compact(db.names[cross[4]])})
    break mount
   }
  }
 }
 const step=kind<3?23:31
 for(let along=step-((start+id)%step);along<len;along+=step){
  for(let d of [-1,1]){
   // Miter the concrete ends only. The tiny longitudinal shift would
   // otherwise reseed a lamp as a tree beside the viaduct.
   const [xx,,zz]=p(along,d*(w+2.76),0,false,join?m0:first,join?m1:last)
   const rd=nearRoad(xx,zz)
   if(!rd||rd.d<rd.w[1]*.05+1.12||inBlock(xx,zz)||overlaps(id,xx,0,zz,1.12,10)||coachPath(xx,zz,.5))continue
   let full=false
   nearby(xx,zz,o=>{if(!full&&o.t.some(t=>abs(t[0]-xx)<10&&abs(t[1]-zz)<10))full=true})
   if(full||arcWalk(xx,zz))continue
   // EW28 has stairs and a covered route on both verges of Street 63.
   if(xx> -13698&&xx< -13581&&(abs(zz-1352)<6||abs(zz-1393)<6))continue
   const m=round(abs(xx+3*zz))
   if(m%4!==0)tree(xx,zz,7.7+m%5,m%4===3&&m%11!==0?m+1:m)
   else if(t[11]!=='no'&&!overlaps(id,xx+v*d*2.03,4.2,zz-u*d*2.03,.55,8.2)){
    pole(xx,4.1,zz,.116,8.2,0x738388,6,.62)
    local(xx,0,zz,H,()=>{
     box(-d*.98,8.13,0,2,.117,.109,silver)
     box(-d*2.03,8.06,0,.87,.193,.36,steel)
     plane(-d*2.03,7.95,0,.81,.35,0xffedb8,LIT)
    })
   }
  }
 }
}
function overShelter(x,z){
 for(const k of shelters){
  const a=x-k.x,b=z-k.z
  if(abs(a)>10||abs(b)>10||k.level< -4)continue
  if(abs(a*C(k.h)+b*S(k.h))<7.91&&abs(b*C(k.h)-a*S(k.h))<3.4)return true
 }
 return false
}
export function infrastructure(o,near,tree,overlaps){
 for(const [,x,z,dx,dz,first]of o.rail){
  const l=hypot(dx,dz)
  local(x+dx*.5,0,z+dz*.5,atan2(dz,dx),()=>{
   box(0,8,0,l+.1,1.27,4.68,0x9b9d9a,true)
   for(let d of [-1,1]){
    box(0,8.84,d*2.24,l+.13,.78,.17,0xc2c3bb)
    if(near)box(0,8.72,d*.717,l+.1,.15,.11,steel)
   }
   // Distribute piers over the actual span. A 33.1 m segment at Blk 662A
   // previously received a pair of columns 10 cm apart in the shelter.
   const bays=max(1,round(l/33))
   if(first||l>19)for(let k=0;k<bays;k++)for(let shift=0;shift<min(13,l/bays*.42);shift+=1.5){
    // Twin guideways next to 22501 share a cantilever bent. Keep the bus
    // fascia visible for westbound drivers and the whole path underneath.
    if(!k&&abs(x+13020.1)<.15&&abs(z-1362.5)<.15)break
    const at=k/bays+shift/l,j=(at-.5)*l
    const X=x+dx*at,Z=z+dz*at
    if(overShelter(X,Z)||overlaps(-1,X,0,Z,1.45,7.45)||terminalFloor(X,Z,0)!=null)continue
    if(abs(X+13019.3)<.15&&abs(Z-1367.4)<.15){
     box(j,3.22,0,1.56,6.6,1.86,0xa0a19d)
     box(j,6.31,1.33,1.72,.89,4.76,0x929790,true)
     box(j,7,2.38,1.76,.82,8.94,0xa7a9a3,true)
     break
    }
    box(j,3.7,0,1.28,7.45,1.53,0x999e99)
    box(j,7.01,0,1.65,.82,3.98,0xa1a4a1)
    break
   }
  })
 }
 if(!near)return
 streetPaint(o)
 for(const seg of o.f){
  const [kind,x,z,dx,dz]=seg
  if(kind>=3){footbridge(seg,overlaps,coachPath);continue}
  // Replaced by the at-grade walk from the shelter to Exit A. The source
  // line runs along the inside of the garage wall at Block 651.
  if(kind===2&&x>=-13668.3&&x<=-13604.5&&z>1394.9&&z<=1401.6)continue
  if(kind===2&&(arcWalk(x+dx*.5,z+dz*.5)||Math.hypot(x+dx*.5+15529.7,z+dz*.5-231.4)<1.2))continue
  const l=hypot(dx,dz)
  if(l<.09)continue
  local(x+dx*.5,0,z+dz*.5,atan2(dz,dx),()=>{
   plane(0,kind===1?.028:.024,0,l+.15,kind===1?2.08:1.82,kind===1?0xa75245:WHITE,kind===1?0:mats.pave,l/3.36,.63)
   if(kind===2){
    // Covered walkways stop at the kerb. Avoid a three-metre roof and
    // its columns crossing an intersecting bus lane.
    const n=Math.ceil(l/1.3)
    let start=0
    for(let i=0;i<=n;i++){
     const f=(i+.5)/n
     if(i<n&&!overlaps(-1,x+dx*f,0,z+dz*f,1.51)&&
       !coachPath(x+dx*f,z+dz*f,1.47)&&!overShelter(x+dx*f,z+dz*f))continue
     if(i>start){
      const a=l*(start/n-.5),b=l*(i/n-.5)
      box((a+b)/2,3.12,0,b-a+.04,.132,2.53,0x96a8ae,true)
      for(let j=a+.16;j<b;j+=4.5){
       // Leave the diagonal from the north shelter to EW28 Exit B
       // unobstructed where two covered footways meet.
       for(const r of [.99,-.99]){
        const X=x+dx*(j/l+.5)-dz*r/l,Z=z+dz*(j/l+.5)+dx*r/l
        if(terminalCrossing(X,Z))continue
        if(X> -13678&&X< -13663&&abs(Z-1352.28-(X+13677.17)*.176)<.76)continue
        box(j,1.55,r,.089,3.09,.089,0x768488)
        break
       }
      }
     }
     start=i+1
    }
   }
  })
 }
 for(const [x,z,k,ref,type]of o.d){
  if((k==='tree'||k==='street_lamp')&&overlaps(-1,x,0,z,k==='tree'?.55:.28))continue
  if(k==='tree'){if(arcWalk(x,z))continue;tree(x,z,6.8+abs(round(x+z))%5,abs(round(x-2*z)));continue}
  if(k==='street_lamp'){pole(x,3.76,z,.103,7.52,steel,6,.6);plane(x,7.5,z,.45,.78,0xffedbc,LIT);continue}
  if(!['crossing','stop','give_way'].includes(k))continue
  const a=nearRoad(x,z,1)
  if(!a||a.d>4.8||a.w[0]>6||a.w[3]&4)continue
  const w=a.w[1]*.05
  local(a.x,a.elev,a.z,a.h,()=>{
   if(k==='crossing'){
    if(type==='zebra'){
     for(let j=-w+.39;j<w-.18;j+=.93)plane(j,.087,0,.47,3.2,line)
     for(let s of [-1,1]){
      if(overlaps(a.s[0],a.x-a.v*s*(w+.36),a.elev,a.z+a.u*s*(w+.36),.18))continue
      for(let j=0;j<6;j++)pole(s*(w+.36),.22+j*.43,0,.069,.44,j%2?0xf7f5e8:0x243034,6,1)
      box(s*(w+.36),2.67,0,.246,.28,.246,0xffb832)
     }
    }else{
     for(let d of [-1,1]){
      const across=abs(a.elev)<.01&&markedAt('A4',a.x-a.u*1.62*d,a.z-a.v*1.62*d,1.65,a.u,a.v)
      if(!across)for(let j=-w+.29;j<w-.19;j+=.86)plane(j,.085,1.62*d,.45,.141,line)
      if(d===1||!(a.w[3]&1)){
       const r=a.w[3]&1?w*2:w
       if(abs(a.elev)>=.01||!markedAt('J',a.x-a.u*2.98*d,a.z-a.v*2.98*d,2.6,a.u,a.v))
        plane((r*.5-w)*d,.084,2.98*d,r-.15,.29,line)
      }
     }
    }
    return
   }
   if(k==='stop'||k==='give_way'){
    pole(-w-.48,1.24,0,.044,2.48,steel,6,1)
    wall(-w-.48,2.44,.06,.77,.77,0,WHITE,k==='stop'?stop:giveway)
    if(k==='stop'&&(abs(a.elev)>=.01||!markedAt('J',a.x,a.z,2.9,a.u,a.v)))plane(a.w[3]&1?0:-w*.5,.087,0,(a.w[3]&1?2:1)*w-.12,.29,line)
   }
  })
 }
}

