import {startRide,advanceRide,standAt} from './passenger.js'
import {resetChassis} from './dynamics.js'
// Route over the same directed edges used to draw the streets. All coordinates in metres.
import {roads,pois} from './geodata.js'
import {rules,approaches} from './signals.js'
import {nearRoad,street,road,hits} from './city.js'
import {clamp,model,plane,face,WHITE} from './geo.js'
import {draw,LIT} from './render.js'
const {cos,sin,abs,hypot,max,min}=Math
const edges=[],out=new Map(),turns=new Map()
const key=(x,z)=>x+','+z
const phi=a=>Math.atan2(sin(a),cos(a))
const stand=w=>!w.deck&&!/motorway|trunk|_link/.test(w.k)
let marker
function graph(){
 if(edges.length)return
 for(let r of rules){
  const a=turns.get(r[1])||[];a.push(r);turns.set(r[1],a)
 }
 for(let w of roads)for(let q of w.seg){
  for(let d of w.o?[1]:[1,-1]){
   const x=d===1?q.x:q.x1,z=d===1?q.z:q.z1,end=d===1?key(q.x1,q.z1):key(q.x,q.z),start=key(x,z)
   const e={i:edges.length,w,q,x,z,d,start,end,h:q.a+(d<0?Math.PI:0),l:q.l,u:q.u*d,v:q.v*d}
   const a=out.get(start)||[];a.push(e);out.set(start,a);edges.push(e)
   if(d>0)q.fwd=e;else q.rev=e
  }
 }
 // Do not dispatch into a clipped, outbound-only road at the edge of the playable district.
 // Mark directed roads which have a valid onward path into the central network.
 const incoming=new Map()
 for(const e of edges){let a=incoming.get(e.end)||[];a.push(e);incoming.set(e.end,a)}
 const a=pois[1],home=nearRoad(a[3],a[4],a[5]).fwd,stack=[home];home.through=true
 for(let j=0;j<stack.length;j++){
  const e=stack[j]
  for(const prev of incoming.get(e.start)||[])if(!prev.through&&allowed(prev,e)){
   prev.through=true;stack.push(prev)
  }
 }
}
function source(c){
 graph()
 const q=nearRoad(c.x,c.z,c.h)
 if(!q)return
 const e=cos(c.h-q.a)<0&&q.rev?q.rev:q.fwd
 return {e,t:clamp((c.x-e.x)*e.u+(c.z-e.z)*e.v,0,e.l)}
}
function allowed(a,b){
 if(a.q===b.q)return false
 const r=turns.get(a.w.id)
 if(!r)return true
 for(let row of r)if(hypot(row[3]-b.x,row[4]-b.z)<.3){
  if(row[5].startsWith('only_')?row[2]!==b.w.id:row[2]===b.w.id)return false
 }
 return true
}
// Edge-based Dijkstra. Intersection restrictions depend on which road we arrived from.
function paths(c,goal,cutoff=5300){
 const start=source(c);if(!start)return
 let queue=[],dist=new Map(),prev=new Map(),length=new Map(),list=[]
 const push=(e,d,l,p)=>{
  if(d>cutoff||dist.has(e)&&dist.get(e)<=d)return
  let i=queue.length
  while(i){const j=(i-1)>>1;if(queue[j][1]<=d)break;queue[i]=queue[j];i=j}
  queue[i]=[e,d];dist.set(e,d);prev.set(e,p);length.set(e,l)
 }
 push(start.e,-start.t,-start.t,null)
 while(queue.length){
  let [e,d]=queue[0],v=queue.pop()
  if(queue.length){
   let i=0
   while(2*i+1<queue.length){
    let a=2*i+1,b=a+1,j=b<queue.length&&queue[b][1]<queue[a][1]?b:a
    if(queue[j][1]>=v[1])break;queue[i]=queue[j];i=j
   }
   queue[i]=v
  }
  if(dist.get(e)!==d)continue
  list.push(e)
  if(goal&&goal.e===e&&length.get(e)+goal.t>=0)break
  for(let next of out.get(e.end)||[]){
   if(!allowed(e,next))continue
   let bend=abs(phi(next.h-e.h))
   let cost=e.l*(e.w.n?1:1.3)+(bend>.73?22:0)+(bend>2.45?110:0)
   push(next,d+cost,length.get(e)+e.l,e)
  }
 }
 return {start,prev,dist,length,list}
}
function loc(e,t,name){
 const w=e.w,offset=w.w<3?0:max(.6,w.w-min(1.68,w.w*.55))
 for(let s of [offset,offset*.6,0]){
  const x=e.x+t*e.u-e.v*s,z=e.z+t*e.v+e.u*s
  if(!road(x,z,.96)||hits(x,z,1.07)||!road(x+e.u*1.5,z+e.v*1.5,.9)||!road(x-e.u*1.5,z-e.v*1.5,.9))continue
  return {e,t,x,z,h:e.h,name:name||w.n||street(x,z),offset:s}
 }
}
function route(tree,dest){
 if(!tree?.prev.has(dest.e))return null
 let path=[]
 for(let e=dest.e;e;e=tree.prev.get(e))path.push(e)
 path.reverse()
 let len=0,legs=[]
 for(let e of path){
  let a=e===path[0]?tree.start.t:0,b=e===dest.e?dest.t:e.l
  if(b-a<.01)continue
  const x=e.x+a*e.u,z=e.z+a*e.v
  legs.push({x,z,l:b-a,u:e.u,v:e.v,at:len,h:e.h,name:e.w.n,wide:e.w.w})
  len+=b-a
 }
 return {len,legs}
}
function good(e,t){
 if(!e.through||!stand(e.w)||e.w.w<2.38)return false
 const x=e.x+t*e.u,z=e.z+t*e.v
 return !approaches.some(a=>abs(a.x-x)<23&&abs(a.z-z)<23)
}
function nearbyStop(c,tree,range,first){
 let best,score=Infinity,fallback,lo=Infinity
 for(let e of tree.list){
  if(!e.through||!stand(e.w)||e.l<6)continue
  let k=tree.length.get(e)
  const t=clamp(range-k,3,e.l-3),len=k+t
  if(len<range*.5||len>range*2.3)continue
  const value=abs(range-len)+(e.w.n&&e.w.n===tree.start.e.w.n?0:90)+(tree.dist.get(e)-k)*2+abs(phi(e.h-c.h))*52
  if(value>=score)continue
  let name=e.w.n||street(e.x,e.z)
  if(first&&e.w.n==='坂雪岗大道'&&e.z+e.v*t< -84&&e.z+e.v*t> -225)name='坂田万科广场东侧'
  let dest=loc(e,t,name)
  if(!dest)continue
  if(value<lo){fallback=dest;lo=value}
  if(!good(e,t))continue
  best=dest;score=value
 }
 return best||fallback
}
function landmark(c,tree,run){
 const aim=[1300,1450,2580,990,1990,2850][run%6],options=[]
 for(let [name,,,x,z,h] of pois){
  const air=hypot(x-c.x,z-c.z)
  if(air<345||air>4200)continue
  let best,score=Infinity
  for(let e of tree.list){
   if(abs(e.x-x)>e.l+58||abs(e.z-z)>e.l+58||e.l<8)continue
   const t=clamp((x-e.x)*e.u+(z-e.z)*e.v,3,e.l-3),d=hypot(e.x+e.u*t-x,e.z+e.v*t-z)
   if(d>54||!good(e,t))continue
   let len=tree.length.get(e)+t,detour=tree.dist.get(e)-tree.length.get(e)
   if(len>air*1.85+90||len<310)continue
   let rank=d*7+abs(len-aim)+detour*1.45+abs(phi(h-e.h))*20
   if(rank>=score)continue
   const p=loc(e,t,name)
   if(!p)continue
   score=rank;best=p
  }
  if(best)options.push([score,best])
 }
 options.sort((a,b)=>a[0]-b[0])
 return options[0]?.[1]
}
export function newMeter(night){
 return {night,meters:0,wait:0,elapsed:0,base:night?13:10,mileage:0,nightExtra:0,emptyExtra:0,amount:night?13:10}
}
export function tickMeter(r,meters,dt,night){
 // Charge only the portion of each step above each breakpoint. Never reprice earlier segments.
 let start=r.meters,end=start+meters;r.elapsed+=dt;r.meters=end;r.night=night
 const beyond=n=>max(0,end-n)-max(0,start-n)
 const delta=beyond(2000)*.0027
 r.mileage+=delta
 r.emptyExtra+=(beyond(20000)+beyond(35000))*.0027*.3
 if(night)r.nightExtra+=delta*.3
 if(meters*3.6<10*dt-1e-10)r.wait+=dt
 r.amount=Math.round((r.base+r.mileage+r.nightExtra+r.emptyExtra+r.wait*.8/60)*100+1e-7)/100
}
function setTarget(r,p,tree){
 r.target=p;r.rider=p?standAt(p):null;r.path=p?route(tree,p):null;r.next=0;r.ready=false;r.replan=0;r.notified=false
}
function pickup(c,here){
 const r=c.taxi
 Object.assign(r,newMeter(false),{state:0,base:0,amount:0})
 const tree=paths(c,null,1250)
 let stop
 if(tree?.start.e.through&&here&&abs(c.v)<.5&&stand(tree.start.e.w)&&abs(c.elev||0)<1.2){
  const e=tree.start.e,t=tree.start.t
  const poi=pois.find(p=>hypot(c.x-p[3],c.z-p[4])<27)
  stop=loc(e,t,poi?.[0]||street(c.x,c.z))
 }
 stop=stop||tree&&nearbyStop(c,tree,115,false)||tree&&nearbyStop(c,tree,450,false)
 setTarget(r,stop,tree)
 if(!stop)r.state=3
}
const metersText=d=>d>=1000?(d/1000).toFixed(1)+' km':Math.round(d)+' m'
export function fmtTime(v){return Math.floor(v/60)+'′'+String(Math.floor(v%60)).padStart(2,'0')+'″'}
export function guidance(c,r,time){
 let p=r.target
 if(!p)return
 let dx=p.x-c.x,dz=p.z-c.z,d=hypot(dx,dz),off=abs(dx*cos(p.h)+dz*sin(p.h))
 r.ready=d<16&&off<max(4.85,p.e.w.w)&&abs(c.elev||0)<1.25&&cos(c.h-p.h)>.06
 r.distance=d
 if(r.ready){r.hint=abs(c.v)>.11?'已到达，停车后操作':r.state?'已到下客点':'乘客正在等候';return}
 let best=null,k=Infinity,index=0,s=0
 const legs=r.path?.legs||[]
 for(let i=0;i<legs.length;i++){
  const a=legs[i],t=clamp((c.x-a.x)*a.u+(c.z-a.z)*a.v,0,a.l)
  let delta=hypot(c.x-a.x-t*a.u,c.z-a.z-t*a.v)+4*(1-cos(a.h-c.h))
  if(delta<k){k=delta;best=a;index=i;s=a.at+t}
 }
 if((!best||k>18||s>r.path.len-1&&d>21)&&time>=r.replan){
  r.replan=time+1.8
  const tree=paths(c,p,11000)
  if(tree&&tree.length.get(p.e)+p.t>0)r.path=route(tree,p)
  else r.path=null
 }
 if(!best||k>18||!r.path||s>r.path.len-1&&d>21){
  const a=phi(Math.atan2(dx,-dz)-c.h)
  r.hint=(abs(a)>2.1?'目标在后方':abs(a)<.43?'目标在前方':a>0?'目标在右侧':'目标在左侧')+' · 查看地图'
  return
 }
 r.distance=max(d,r.path.len-s)
 if(d<50){r.hint=off>max(4.85,p.e.w.w)?'靠近蓝色停车区':'前方靠右停车';return}
 let turn=null
 for(let i=index+1;i<legs.length;i++){
  let v=legs[i],a=phi(v.h-legs[i-1].h)
  if(abs(a)>.59&&v.at-s<420){turn={v,a};break}
 }
 if(turn){
  const {v,a}=turn,txt=abs(a)>2.48?'掉头':a>0?'右转':'左转'
  r.hint=(v.at-s<10?'现在':metersText(v.at-s)+' 后')+txt+(v.name?' · '+v.name:'')
 }else r.hint='沿'+(best.name||'蓝线')+'行驶'
}
function depot(c){
 let best=Infinity,choice=null
 for(const e of edges){
  if(!e.through||e.l<15||!e.w.n)continue
  const t=clamp((c.x-e.x)*e.u+(c.z-e.z)*e.v,6,e.l-6)
  const distance=hypot(e.x+e.u*t-c.x,e.z+e.v*t-c.z)
  if(distance>=best||!good(e,t))continue
  const p=loc(e,t)
  if(p&&nearRoad(p.x,p.z,p.h)?.way===e.w){choice=p;best=distance}
 }
 return choice
}
export function createTaxi(c,notify,sound,clearArrival=()=>{}){
 const $=id=>document.getElementById(id)
 const put=(id,txt)=>{if($(id).textContent!==txt)$(id).textContent=txt}
 let jobs=0,total=0,nextDraw=0,pending=null
 $('duty').onclick=()=>{shift();$('duty').blur()}
 function shift(){
  const r=c.taxi
  if(r?.transfer)return
  if(!r||r.state===1){notify('载客时不能停运');return}
  if(r.state===4)pickup(c,true)
  else{Object.assign(r,newMeter(false),{state:4,amount:0,base:0});setTarget(r,null)}
  paint(true,0,true)
 }
 $('taxiAct').onclick=()=>{act();$('taxiAct').blur()}
 function start(){
  pending=null
  if(c.model!==3)c.taxi=null
  else{
   c.taxi={variant:jobs%4};pickup(c,true)
  }
  paint(true,0,true)
 }
 function act(){
  if(c.parked){notify('先按 K 解除驻车');return}
  const r=c.taxi
  if(!r||r.transfer)return
  if(r.state===4){shift();return}
  if(r.state===3){
   const p=depot(c)
   if(!p)return
   Object.assign(c,{x:p.x,z:p.z,h:p.h,v:0,steer:0,pitch:0,elev:0,pass:null,blink:0,stopped:false})
   resetChassis(c);c.safe=null;clearArrival(c);pickup(c,true);paint(true,0,true);return
  }
  if(r.state===2){r.variant=jobs%4;pickup(c,false);paint(true,0,true);return}
  guidance(c,r,0)
  if(!r.ready||abs(c.v)>.11){notify(r.ready?'请先停车':'请按蓝线前往'+r.target.name);return}
  c.v=0
  if(r.state===0){
   let tree=paths(c),p=tree&&(!jobs?nearbyStop(c,tree,286,true):landmark(c,tree,jobs))
   p=p||tree&&nearbyStop(c,tree,685,true)||tree&&nearbyStop(c,tree,208,true)
   if(!p){notify('此路段没有可达的下客点，请换一个位置');pickup(c,false);return}
   pending={p,tree}
  }
  startRide(c,r.state===0)
  paint(true,0,true)
 }
 function step(dt){
  const r=c.taxi
  if(!r?.transfer||!advanceRide(c,dt,sound))return
  c.brake=false
  if(r.state===0){
   r.origin=r.target.name;Object.assign(r,newMeter(c.night),{state:1})
   setTarget(r,pending.p,pending.tree);pending=null;sound.taxi(0)
  }else{
   r.state=2;jobs++;total=Math.round((total+r.amount)*100)/100
   r.path=null;sound.taxi(1)
   receipt(r)
  }
  paint(true,0,true)
 }
 function paint(driving,time,force=false){
  let r=c.taxi
  $('taxi').hidden=!(r&&driving)
  document.body.classList.toggle('boarding',!!r?.transfer)
  if(r?.transfer){
   $('taxiAct').hidden=true;$('duty').hidden=true
   put('rideStatus',r.transfer.boarding?'乘客上车中':'乘客下车中')
   return
  }
  document.body.classList.toggle('taxiMode',!!r&&driving)
  if(!r||!driving||(!force&&time<nextDraw))return
  nextDraw=time+.08
  const st=r.state
  if(st<2)guidance(c,r,time)
  if(st<2&&r.ready&&!r.notified){if(!force)sound.taxi(2);r.notified=true}
  const can=st>=2||r.ready&&abs(c.v)<=.11
  $('duty').hidden=st!==0&&st!==2
  $('receipt').hidden=st!==2
  if(st!==2)$('receipt').open=false
  $('taxi').dataset.state=st
  put('taxiState',['空车','载客','已收款','停运','停运'][st])
  put('taxiTarget',st===4?'自由驾驶':st===3?'路网边缘':st===2?'¥ '+r.amount.toFixed(2):r.target.name)
  put('taxiDist',st>1?'':metersText(r.distance))
  put('taxiGuide',st===4?'本班 '+jobs+' 单 · ¥ '+total.toFixed(2):st===3?'可直接前往附近的可运营路段':st===2?(r.meters/1000).toFixed(2)+' km · '+fmtTime(r.elapsed)+' · 候时 '+fmtTime(r.wait):r.hint)
  $('taxiAct').hidden=!can
  if(can)put('taxiAct',['接客打表','停车结算','继续揽客','移至附近上客点','重新出车'][st]+'　T')
  $('taxiFare').hidden=st!==2&&st!==1
  if(st===2)put('taxiFare','本班 '+jobs+' 单　合计 ¥ '+total.toFixed(2))
  if(st===1)put('taxiFare',(r.night?'夜间':'日间')+'　¥ '+r.amount.toFixed(2)+'　'+(r.meters/1e3).toFixed(2)+' km')
 }
 function receipt(r){
   const ticket=$('ticket');ticket.textContent=''
   for(let [label,value]of [['上车',r.origin],['下车',r.target.name],['起步',r.base],['里程',r.mileage],['候时',r.wait*.8/60],['夜间里程附加',r.nightExtra],['返空',r.emptyExtra],['合计',r.amount]]){
    if(!value&&label!=='里程'&&label!=='候时')continue
    const row=document.createElement('div'),item=document.createElement('span')
    row.textContent=label;item.textContent=typeof value==='number'?'¥ '+value.toFixed(2):value
    row.append(item);ticket.append(row)
   }
   $('receipt').open=false
 }
 function snapshot(){
  const r=c.taxi
  if(!r)return {jobs,total}
  const fields=['state','variant','origin',...Object.keys(newMeter(false))]
  const ride=Object.fromEntries(fields.map(k=>[k,r[k]]))
  if(r.target){
   const {e,t,name}=r.target;ride.stop={i:e.i,t,name}
  }
  return {jobs,total,ride}
 }
 function restore(save){
  jobs=save?.jobs||0;total=save?.total||0
  const q=save?.ride
  if(c.model!==3||!q||![0,1,2,3,4].includes(q.state)){start();return}
  graph()
  const p=q.stop&&edges[q.stop.i]?loc(edges[q.stop.i],q.stop.t,q.stop.name):null
  if(q.state<3&&!p){start();return}
  pending=null
  const r=c.taxi={...q,fold:q.state===1?1:0}
  setTarget(r,p,p?paths(c,p.e,16000):null)
  if(q.state===2){r.path=null;receipt(r)}
  paint(true,0,true)
 }
 return {start,act,paint,shift,step,snapshot,restore}
}
// Low-profile stop brackets stay on the ground, independent of camera position.
export function prepareMarker(){
 marker=model(()=>{
  for(let s of [-1,1])for(let k of [-1,1]){
   plane(s*1.47,.078,k*4.18,.14,3.25,0x35dcff,LIT)
   plane(s*.97,.078,k*5.8,1.13,.16,0x35dcff,LIT)
   plane(s*.71,.084,k*5.82,.38,.04,WHITE,LIT)
  }
  for(let k of [-1,1])for(let j of [-1,1]){
   const x=1.45*j,z=k*5.8
   face([x-.04,.08,z],[x+.04,.08,z],[x+.04,.91,z],[x-.04,.91,z],0x2ce4fe,LIT)
   face([x,.08,z-.04],[x,.08,z+.04],[x,.91,z+.04],[x,.91,z-.04],0x2ce4fe,LIT)
  }
 })
}
export function drawMarker(c){
 const r=c.taxi,p=r?.target
 if(!p||r.transfer||r.state>1||r.distance>270)return
 draw(marker,p.x,0,p.z,p.h)
}
