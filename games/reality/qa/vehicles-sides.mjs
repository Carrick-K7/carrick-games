// Contract for manual inputs. Only steering, pedals and the start pose
// are set by the test. The live chassis integrates each subsequent pose.
import assert from 'node:assert/strict'
import {writeFileSync,mkdirSync} from 'node:fs'
import {createCanvas} from '@napi-rs/canvas'
import {db} from './vehicles-scene.mjs'
import {drive} from '../dist/sg-service.js'
import {coachWheelbase} from '../dist/sg-coaches.js'
import {roadGraph,roadRoute,nextArcs} from '../dist/sg-directions.js'
import {advanceTurn,routeOptions,offset,oneDirection,wayOpen,openLanes,arrows} from '../dist/sg-rights.js'
import {point,onTrack,distTo,drivingDeck,nearby} from '../dist/sg-net.js'
const {abs,min,max,round,sin,cos,hypot,atan2,PI}=Math
const g=roadGraph(),now=Date.UTC(2026,11,21,12),rd=n=>round(n*1000)/1000
const clamp=n=>min(1,max(-1,n))
function anchor(id,start,lane,distance=24,m=1){
 const w=db.roads[id],k=g.base[id]+Number(m===-1)
 for(let j=0;j<w[5].length-2;j+=2){
  const a=g.arc(k+(start===(m>0)?j:w[5].length-j-4))
  if(distance>a.l){distance-=a.l;continue}
  const t=start?distance:a.l-distance,side=offset(w,lane)
  return {x:a.x+a.u*t+a.v*side,z:a.z+a.v*t-a.u*side,h:atan2(a.u,-a.v),road:id,lane}
 }
 throw Error('anchor outside '+id)
}
const cases=[
 ['Sungei Kadut',anchor(24487,false,0,28,-1),anchor(59524,true,0,32,-1),[24487,59524],'left'],
 ['Clementi',anchor(30105,false,4,38),anchor(51169,true,1),[30105,51141,51170,51169],'right'],
 ['Pioneer',anchor(60979,false,1,20),anchor(46460,true,0,32),[60979,130031,16456,46460],'ring'],
 ['Paterson',anchor(6,false,4,34),anchor(5455,true,0,43),[6,5177,5455],'return'],
 ['Pasir Panjang',anchor(92126,false,3,34),anchor(34638,true,0,43),[92126,28515,34638],'return'],
 ['New Upper Changi',anchor(94178,false,2,34),anchor(93568,true,0,43),[94178,25653,93568],'return']
]
function plan(from,to,mode,ids){
 const o=routeOptions({mode,now})
 const q=roadRoute(from,to,{now,mode,radius:.5,maxMetres:190})
 assert(q,'route '+[mode,from.road,to.road])
 const {seg,legs}=q
 assert.equal(seg.length,legs.length)
 assert.deepEqual([...new Set(legs.map(l=>l.id))],ids)
 assert.equal(legs[0].lane,from.lane)
 assert.equal(legs.at(-1).lane,to.lane)
 let context=advanceTurn(0,from.road)
 for(const [i,l]of legs.entries()){
  const a=g.arc(l.arc)
  assert(wayOpen(a.w,a.m,o)&&1<<l.lane&openLanes(a.w,a.m,o)&l.choices)
  if(i===legs.length-1)break
  const next=legs[i+1]
  assert.notEqual(next.arc,l.arc^1)
  let ok=false
  nextArcs(g,a,context,o,(b,state,lanes)=>{
   if(b.i!==next.arc)return
   assert(lanes&1<<l.lane)
   ok=true;context=state
  })
  assert(ok)
 }
 return q
}
function driver(from,to,mode,ids){
 const bus=mode==='bus',q=plan(from,to,mode,ids)
 const c={...from,spec:mode,model:bus?'A22':null,steer:0,v:0,door:0,gear:1,elev:.073,travel:0}
 const wheel=bus?coachWheelbase(c.model):2.7,reach=bus?9:5,speed=bus?2.3:3.1
 const left=bus&&q.legs.find(l=>l.turn< -1.2)
 const turnAt=left&&q.seg[q.legs.indexOf(left)].end
 let at=0,worst=0,cosine=1,deck=1,step=0,minLeft=Infinity,corner=Infinity
 const trail=[]
 function tick(t,dt,brake){
  const r=point(q.seg,min(q.total,at+reach)),d=distTo(c,r)
  // Set up a long vehicle on the right half of its marked left-turn
  // lane. Turn the wheel before the overhang reaches the corner.
  const turn=left&&turnAt-at<9&&sin(to.h-c.h)<-.035
  const next=(r.x-c.x)*cos(c.h)+(r.z-c.z)*sin(c.h)+(left&&turnAt-at>10?.91:0)
  const steer=atan2(2*wheel*next,d*d)/((bus?.59:.54)/(1+(c.v/(bus?10.6:13.4))**2))
  const before={x:c.x,z:c.z}
  assert(!drive(c,dt,c.v<speed&&!brake?1:0,turn?-1:clamp(steer),brake))
  const pos=onTrack(q.seg,c,max(0,at-3),at+4)
  at=pos.d;worst=max(worst,pos.dist);step=max(step,distTo(c,before))
  const l=q.legs[pos.i],a=g.arc(l.arc),u=sin(c.h),v=-cos(c.h)
  const road=drivingDeck(c.x,c.z,c.elev-.073,c.h)
  assert(road,'off road '+[mode,from.road,t,at])
  const {s}=road
  cosine=min(cosine,u*a.u+v*a.v)
  if(oneDirection(db.roads[s[0]]))deck=min(deck,s[3]*u+s[4]*v)
  if(!oneDirection(a.w)){
   const A=g.arc(q.legs.findLast(l=>l.id===from.road).arc),B=g.arc(q.legs.at(-1).arc)
   const side=(p,x,z)=>(x-p.x)*p.v-(z-p.z)*p.u
   minLeft=min(minLeft,side(a,c.x,c.z))
   for(const length of [-1,1])for(const width of [-1,1]){
    const d=(bus?6.25:2.45)*length,w=(bus?1.29:.97)*width
    const x=c.x+d*u+w*v,z=c.z+d*v-w*u
    corner=min(corner,side(A,x,z),side(B,x,z))
   }
  }
  trail.push({x:c.x,z:c.z,h:c.h,at,t,v:c.v,i:pos.i})
 }
 return {q,c,tick,trail,get at(){return at},get done(){return at>=q.total-.15},result(){
  const delta=distTo(c,to),heading=cos(c.h-to.h)
  const legs=q.legs.map(l=>l.id+'/'+l.lane).filter((x,i,a)=>x!==a[i-1])
  return {mode,legs,distance:rd(c.travel),steps:trail.length,worst:rd(worst),end:rd(delta),heading:rd(heading),
   cosine:rd(cosine),deck:rd(deck),step:rd(step),...(minLeft<Infinity?{minLeft:rd(minLeft),corner:rd(corner)}:{})}
 }}
}
function run([name,from,to,ids,kind],mode,dt){
 const subject=driver(from,to,mode,ids)
 const cross=kind==='right'?driver(anchor(62650,false,1,23),anchor(5545,true,1,27),'taxi',[62650,56783,62649,5545]):null
 const {q,c}=subject
 const crossing=cross?.q.seg[cross.q.legs.findLastIndex(l=>l.id===56783)].end
 let hold=0,started=false,cleared=false,pass=Infinity,separation=Infinity
 for(let i=0;i*dt<100&&!subject.done;i++){
  const t=i*dt
  if(cross){
   if(subject.at>30)started=true
   if(started)cross.tick(t,dt,cross.at>=cross.q.total-1.4)
   if(cross.at>crossing+6&&!cleared){cleared=true;pass=t}
  }
  const stop=started&&!cleared
  subject.tick(t,dt,stop)
  if(cross)separation=min(separation,distTo(c,cross.c))
  if(stop&&c.v===0)hold+=dt
 }
 assert(subject.done)
 const summary={name,kind,dt,...subject.result()}
 assert(summary.cosine>.35&&summary.deck>.4)
 assert(summary.step<4*dt&&summary.heading>.95&&summary.end<.2)
 const change=subject.c.h-from.h
 summary.degrees=rd(change*180/PI)
 if(kind==='left'){
  assert(arrows(db.roads[from.road],-1)[0]&1)
  assert(change< -1.15&&summary.corner>.25)
 }else if(kind==='right'){
  let error=Infinity,first,last
  // Compare positions without the time dimension, then recover both
  // timestamps to show the same strip of road was used in sequence.
  for(const a of subject.trail)for(const p of cross.trail){
   const d=(p.x-a.x)**2+(p.z-a.z)**2
   if(d<error){error=d;first=p.t;last=a.t}
  }
  assert(change>1.35&&hold>1&&separation>11&&first<pass&&pass<last&&error<.36)
  assert(cross.c.v===0&&cross.at>crossing+20)
  Object.assign(summary,{hold:rd(hold),release:rd(pass),separation:rd(separation),crossed:[rd(first),rd(last)],pathGap:rd(Math.sqrt(error))})
 }else if(kind==='ring'){
  let arc=0
  for(const [i,p]of subject.trail.entries()){
   const leg=q.legs[p.i],w=db.roads[leg.id]
   if(w.sg[8]!=='roundabout')continue
   assert(oneDirection(w)&&leg.m>0)
   const a=subject.trail[i-1],x=p.x+14496,z=p.z-335.5
   const angle=atan2(x*(p.z-a.z)-z*(p.x-a.x),x*x+z*z)
   assert(angle>=0)
   arc+=angle
  }
  assert(arc>2.3)
  summary.clockwise=rd(arc*180/PI)
 }else{
  assert(arrows(db.roads[from.road],1)[from.lane]&8)
  assert(q.legs.every(l=>oneDirection(db.roads[l.id]))&&cos(change)<-.91&&change>2.6)
 }
 console.log(name,mode,dt,summary.degrees,summary.end,summary.clockwise??summary.crossed??summary.corner??'')
 return {...subject,summary,cross}
}
const runs=[]
for(const test of cases)for(const mode of ['taxi','bus'])for(const dt of [.025,.1])runs.push(run(test,mode,dt))
// Top-down review from the road widths and actual 40 Hz chassis traces.
// All plots face north and are independently scaled to fit the manoeuvre.
function diagram(){
 const W=560,H=435,out=createCanvas(3*W,2*H+96),p=out.getContext('2d')
 p.fillStyle='#e9efe9';p.fillRect(0,0,out.width,out.height)
 const title=(text,x,y,size,ink,bold=false)=>{
  p.fillStyle=ink;p.font=(bold?'bold ':'')+size+'px sans-serif';p.fillText(text,x,y)
 }
 const bus='#90ee8b',taxi='#ffd06a',other='#ee9cb6',dark='#1d373b'
 p.fillStyle=dark;p.fillRect(0,0,out.width,62)
 title('SINGAPORE     /     LEFT-HAND TRAFFIC',22,40,22,'#f5f9f2',true)
 for(const [i,[label,ink]]of [['A22 bus',bus],['Taxi',taxi],['Oncoming taxi',other]].entries()){
  p.fillStyle=ink;p.fillRect(1085+i*182,26,25,9);title(label,1120+i*182,38,18,'#fff')
 }
 for(const [i,[name]]of cases.entries()){
  const [a,b]=runs.filter(r=>r.summary.name===name&&r.summary.dt===.025)
  const c=a.cross,pts=[...a.trail,...b.trail,...(c?.trail||[])]
  const bounds=[p=>p.x,p=>p.z].map(fn=>[min(...pts.map(fn)),max(...pts.map(fn))])
  const [[x,X],[z,Z]]=bounds,cx=(x+X)/2,cz=(z+Z)/2
  const scale=min((W-55)/(X-x+13),(H-82)/(Z-z+13))
  const xx=v=>W*.5+(v-cx)*scale,zz=v=>H*.5+19+(v-cz)*scale
  p.save();p.translate(i%3*W,62+Math.floor(i/3)*H)
  p.beginPath();p.rect(8,51,W-16,H-57);p.clip()
  p.fillStyle='#d3e2d9';p.fillRect(0,0,W,H)
  const roads=new Set()
  nearby(cx,cz,o=>{
   for(const [id]of o.r){
    const w=db.roads[id]
    if(w[0]!==7&&w.duplicateOf==null)roads.add(w)
   }
  })
  p.lineCap='round';p.lineJoin='round'
  function path(points,size,ink){
   p.beginPath();p.lineWidth=size;p.strokeStyle=ink
   for(const [i,q]of points.entries())p[i?'lineTo':'moveTo'](xx(q.x),zz(q.z))
   p.stroke()
  }
  for(let pass=0;pass<2;pass++)for(const w of roads){
   const vertices=w[5],points=[]
   for(let j=0;j<vertices.length;j+=2)points.push({x:vertices[j],z:vertices[j+1]})
   if(pass===0)path(points,w[1]*.1*scale,'#44565e')
   else if(!oneDirection(w)){
    p.setLineDash([4,4]);path(points,1.2,'#c7d3d3');p.setLineDash([])
   }
  }
  function trace(r,ink,width){
   path(r.trail,width,ink)
   const tip=r.trail.at(-1),start=r.trail[0]
   p.save();p.fillStyle=ink;p.beginPath();p.arc(xx(start.x),zz(start.z),width>4?6:3.5,0,2*PI);p.fill()
   p.translate(xx(tip.x),zz(tip.z));p.rotate(tip.h)
   if(width<4)p.scale(.78,.78)
   p.beginPath();p.moveTo(0,-12);p.lineTo(8,5);p.lineTo(-8,5);p.closePath();p.fill();p.restore()
  }
  if(c)trace(c,other,3)
  trace(b,bus,7);trace(a,taxi,2.8)
  p.restore()
  const dx=i%3*W+17,dz=62+Math.floor(i/3)*H+35
  title((i+1)+'   '+name,dx,dz,22,dark,true)
  const kind=b.summary.kind
  title(({left:'Left turn',right:'Right turn',ring:'Roundabout',return:'U-turn'})[kind],dx+390,dz,17,dark)
 }
 title('40 Hz    ·    North up    ·    Start marked by a dot    ·    Local scale per view    ·    Road data © OpenStreetMap contributors',20,out.height-11,15,dark)
 return out.toBuffer('image/webp',92)
}
if(process.argv[2]){
 const dir=process.argv[2]
 mkdirSync(dir,{recursive:true})
 writeFileSync(dir+'/sides.json',JSON.stringify(runs.map(r=>r.summary),null,1)+'\n')
 writeFileSync(dir+'/sides.webp',diagram())
}
