// Ambient traffic follows connected OSM ways. A path is extended at nodes,
// never recycled at the end of a short way. Only simulated traffic queues.
import {db,nearby,roadPitch} from './sg-net.js'
const {min,max,sin,cos,abs,hypot,round,atan2}=Math
const node=(x,z)=>round(x*10)+round(z*10)*1000000
let pool=[],lastTime=-1,next=0,previous=null,serial=0,random=4036
let lights=new Map()
const rand=()=>((random=Math.imul(random,1664525)+1013904223>>>0)/4294967296)
const routable=w=>w[0]<=5&&!(w[3]&20)&&w[1]>=38
export function signalPhase(x,z,h,time){
 // Nearby approaches share a cycle, opposite directions share green.
 const offset=(Math.floor(x/110)*33+Math.floor(z/110)*19)%46
 const phase=(time+offset+460+(abs(sin(h))>.707?23:0))%46
 return phase<18?2:phase<21?1:0
}
export function prepareFlow(){
 lights.clear()
 for(const s of db.signals)lights.set(node(s[0],s[1]),s)
 pool=[];previous=null;lastTime=-1;next=0;serial=0;random=4036
}
function continuation(leg){
 const {w,m,j,u,v}=leg,a=w[5],x=a[j],z=a[j+1]
 const list=db.joints.get(node(x,z))
 let best=-Infinity,choice=null
 function consider(b,start,d){
  const p=b[5],k=start+d*2
  if(k<0||k>=p.length||d<0&&b[3]&1)return
  const dx=p[k]-x,dz=p[k+1]-z,L=hypot(dx,dz)
  if(L<.02)return
  const dot=(dx*u+dz*v)/L
  if(dot<-.39)return
  const rank=dot*2.3+(b[4]&&w[4]===b[4]?.65:0)-abs(w[0]-b[0])*.26+(list?rand()*.85:0)
  if(rank>best){best=rank;choice={w:b,m:d,j:k,x,z,l:L,u:dx/L,v:dz/L}}
 }
 consider(w,j,m)
 if(list)for(let k of new Set(list)){
  const b=db.roads[k]
  if(b===w||!routable(b))continue
  const p=b[5]
  for(let i=0;i<p.length;i+=2)if(p[i]===x&&p[i+1]===z){
   consider(b,i,1);consider(b,i,-1)
  }
 }
 return choice
}
function pathFrom(s,t,m){
 const [id,x,z,u,v,,, ,start]=s,w=db.roads[id],a=w[5]
 const at=start+t
 let l=0,leg
 for(let j=2;j<a.length;j+=2){
  const length=hypot(a[j]-a[j-2],a[j+1]-a[j-1])
  if(l+length>=at-.001){
   const k=j-(m===1?0:2)
   leg={w,x:x+u*t,z:z+v*t,u:m*u,v:m*v,m,j:k,l:m===1?length+l-at:at-l}
   break
  }
  l+=length
 }
 return leg
}
function lane(w,m,band){
 const count=w[3]&1?w[2]:m===1?w.sg[15]||Math.ceil(w[2]/2):w[2]-(w.sg[15]||Math.ceil(w[2]/2))
 const right=band&&count>1?1:0
 return w[1]*.05-(right+.5)*w[1]*.1/w[2]
}
function extend(a){
 let k=0
 while(!a.end&&a.total<a.d+145&&k++<80){
  const p=a.next
  if(!p){a.end=true;return}
  const b=continuation(p),r=lane(p.w,p.m,a.band)
  const diff=b?lane(b.w,b.m,a.band):r
  const target=b?min(r+.9,max(r-.9,diff)):r
  const x=p.w[5][p.j],z=p.w[5][p.j+1]
  const xx=x+(p.v*r+(b?.v??p.v)*target)*.5,zz=z-(p.u*r+(b?.u??p.u)*target)*.5
  const l=hypot(xx-a.x1,zz-a.z1)
  if(l>.02){
   const light=lights.get(node(x,z))
   const leg={x:a.x1,z:a.z1,u:(xx-a.x1)/l,v:(zz-a.z1)/l,l,start:a.total,end:a.total+l,light,w:p.w}
   if(p.w.deck){
    leg.to=p.w.offsets[p.j/2]??p.w[7]
    leg.from=leg.to-p.l*p.m
   }
   a.legs.push(leg)
   a.total+=l;a.x1=xx;a.z1=zz
  }
  a.next=b
 }
}
function at(a,d){
 const p=a.legs.find(e=>e.end>=d)??a.legs.at(-1)
 const t=min(p.l,max(0,d-p.start))
 return [p.x+p.u*t,p.z+p.v*t]
}
function pose(a){
 const [x,z]=at(a,a.d),[x0,z0]=at(a,a.d-1.75),[x1,z1]=at(a,a.d+2.45)
 a.x=x*.7+x0*.15+x1*.15;a.z=z*.7+z0*.15+z1*.15
 a.h=atan2(x1-x0,z0-z1)
 const leg=a.legs.find(e=>e.end>=a.d)??a.legs.at(-1)
 a.w=leg.w
 // Remain on the chosen flyover even when an at-grade road is closer.
 // At crossings a nearest-road query could put a car below its own deck.
 a.elev=.073;a.pitch=0
 if(leg.w.deck){
  const at=leg.from+(leg.to-leg.from)*min(1,max(0,(a.d-leg.start)/leg.l))
  const deck=leg.w.deck
  const seg=deck.find(s=>at<=s[8]+s[5])||deck.at(-1)
  a.elev+=seg[6]+(seg[7]-seg[6])*max(0,min(1,(at-seg[8])/seg[5]))
  a.pitch=roadPitch(seg,a.h)
 }
}
function seed(c,initial,time){
 const offers=[]
 nearby(c.x,c.z,o=>{
  for(let s of o.r){
   const [id,x,z,u,v,l]=s,w=db.roads[id]
   if(!routable(w)||w[0]===5&&(!w[4]||w[2]<2)||l<5)continue
   const n=Math.ceil(l/65)
   for(let i=0;i<n;i++){
    const t=(i+.13+rand()*.74)*l/n,dx=x+u*t-c.x,dz=z+v*t-c.z
    const d=hypot(dx,dz),forward=dx*sin(c.h)-dz*cos(c.h)
    if(d>350||d<(initial?14:forward>0?258:141))continue
    for(const m of (w[3]&1?[1]:[-1,1]))offers.push({s,t,m,score:d+rand()*126-forward*.3+w[0]*9})
   }
  }
 },2)
 offers.sort((a,b)=>a.score-b.score)
 let added=0
 for(const v of offers){
  if(pool.length>=38||added>=(initial?38:5))break
  const p=pathFrom(v.s,v.t,v.m)
  if(!p)continue
  const band=rand()>.48||!!p.w.sg[3],r=lane(p.w,p.m,band)
  const x=p.x+p.v*r,z=p.z-p.u*r
  if(pool.some(a=>hypot(a.x-x,a.z-z)<(a.w===p.w?17:9)))continue
  const a={id:++serial,band,x1:x,z1:z,d:0,next:p,total:0,legs:[],end:false,v:4+rand()*4,pace:.7+.26*rand(),elev:.073,brake:false}
  extend(a)
  if(a.total<51)continue
  pose(a);pool.push(a);added++
 }
}
export function stepTraffic(c,time,obstacles=[]){
 const spawn=!previous||hypot(c.x-previous.x,c.z-previous.z)>120||time<lastTime
 let dt=spawn?0:min(.36,time-lastTime)
 previous={x:c.x,z:c.z};lastTime=time
 if(spawn)pool=[]
 // At a dead end the car stays stopped until it leaves the visible area.
 pool=pool.filter(a=>hypot(c.x-a.x,c.z-a.z)<390)
 if(spawn||time>next){seed(c,spawn,time);next=time+.94}
 const others=[...pool,...obstacles,c]
 while(dt>0){
  const h=min(dt,.1);dt-=h
  for(const a of pool){
   extend(a)
   const w=a.w,speed=(w.sg[0]||[82,66,53,47,42,32][w[0]])/3.6*a.pace
   let target=speed,remaining=a.end?a.total-a.d:1e3
   const u=sin(a.h),v=-cos(a.h)
   for(const p of a.legs){
    if(p.end<a.d)continue
    if(p.end-a.d>max(51,a.v*4))break
    if(p.light&&p.end-a.d>3.4){
     const phase=signalPhase(...p.light,atan2(p.u,-p.v),time)
     if(!phase||phase===1&&p.end-a.d>a.v*1.3+4.5)remaining=min(remaining,max(0,p.end-a.d-6.7))
    }
    if(p.u*u+p.v*v<.76)target=min(target,4.35+(p.end-a.d)*.23)
   }
   for(const b of others){
    if(b===a||abs((b.elev??.07)-a.elev)>2.4)continue
    const dx=b.x-a.x,dz=b.z-a.z,dist=dx*u+dz*v
    if(dist<=.1||dist>48||abs(dx*v-dz*u)>(b.spec==='bus'?2.33:1.97))continue
    const gap=dist-(b.spec==='bus'?9.6:b.y!=null?4:6.55)
    const ahead=max(0,(b.v||0)*cos(a.h-(b.h||0)))
    if(gap<2)remaining=min(remaining,max(0,gap))
    target=min(target,max(0,ahead+(gap-2.2)*.66),max(0,gap*.74))
   }
   target=min(target,Math.sqrt(max(0,4.65*remaining)))
   a.brake=target<a.v-.32||target<.5
   a.v=min(a.v+1.92*h,max(a.v-5*h,target))
   const step=max(0,min(a.v*h,remaining,a.total-a.d))
   if(step<.01*h)a.v=0
   a.d+=step;pose(a)
   while(a.legs.length>1&&a.legs[0].end<a.d-4)a.legs.shift()
  }
 }
 return pool
}
