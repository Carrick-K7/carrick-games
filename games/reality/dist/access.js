// Keep the mapped source intact. Apply small shared-node corrections AFTER street
// profiling and BEFORE spatial indexing, lane drawing, signs, the map and physics.
import {segments,project,along} from './geometry.js'
import {zone,local,pole,box,wall,WHITE} from './geo.js'
import {surface} from './render.js'
import {rim} from './edge.js'
import {rect,txt} from './paint.js'
export const endStreets=[],streetChanges=[]
export const extensionSource='https://www.lg.gov.cn/bmzz/jzgwj/xxgk/qt/gzdt/content/post_12924734.html'
const distance=(p,t)=>Math.hypot(p[0]-t[0],p[1]-t[1])
export function repairStreets(roads,speeds){
 const index=new Map(roads.map(w=>[w.id,w])),way=id=>index.get(id)
 const nearest=(p,w)=>{
  let d=Infinity,pt,ix
  for(const q of segments(w.p)){
   const t=project(q,...p),u=[q.x+q.u*t,q.z+q.v*t]
   if(distance(p,u)>=d)continue
   d=distance(p,u);ix=q.index;pt=u
  }
  for(const v of w.p)if(distance(v,pt)<.16)return v
  w.p.splice(ix+1,0,pt);return pt
 }
 function tie(id,end,target,limit){
  const w=way(id),j=end<0?0:w.p.length-1,p=w.p[j],t=way(target),q=nearest(p,t)
  if(distance(p,q)>limit)throw Error('Recheck street join '+id)
  if(distance(p,q)<.65)w.p[j]=q
  else if(end<0)w.p.unshift(q)
  else w.p.push(q)
  streetChanges.push([id,end,target,q])
 }
 // The eastern end already meets the southbound-side service edge. Snap it to
 // the actual carriageway rather than routing straight across the central median.
 tie(-1900001,1,948167851,1)
 tie(727096120,-1,948167906,.1)
 tie(227402158,1,727096120,.5)
 // Short gaps between facing pavements. Positions are gameplay approximations,
 // not assertions about public access to private lanes or gates.
 for(const a of [[227499864,-1,617632893,12],[913520718,1,995216124,11],
  [995216112,-1,995216125,20],[385581601,1,369237462,10],[440710921,-1,1451008798,10],
  [1341338343,1,1341338342,18],[1449929350,1,1449929418,15],[440710916,-1,913520713,17],
  [440710918,1,913520713,17]])tie(...a)
 // Branches behind the west frontage of Chongzhi Avenue, formerly two isolated islands.
 const spur=way(1451079937),yard=way(720384006)
 yard.p.push(spur.p[0]);streetChanges.push([yard.id,1,spur.id,spur.p[0]])
 spur.p.push([-722.8,-3924.5],[-721.6,-3920.6],[-717.2,-3917.4])
 tie(spur.id,1,1451079947,19)
 // A closed service loop north of Xuegang had no gate anywhere in the
 // simulation. Use the clear northwestern gap, before the elevated section.
 const inner=way(389829947),at=nearest([-1231,-3942],way(765930321))
 inner.p.unshift(at,[-1212.52,-3950.1])
 streetChanges.push([inner.id,-1,765930321,at])
 // The slip lane into the Bulong frontage ended mid-verge. Restore the
 // diverge in the direction of travel, retaining the original merge.
 const spurEast=way(776892273),branch=nearest([-730,27],way(1130935651))
 spurEast.p.unshift(branch,[-715,39.87],[-699.8,57.34],[-688.6,70.3],[-679,78.1])
 streetChanges.push([spurEast.id,-1,1130935651,branch])
 // The parallel service aisles face one another in a clear strip. Return
 // along the frontage instead of cutting five openings into a one-way road.
 const aisles=[1062096253,1062096252,1062096250,1062096249].map(way)
 for(let j=0;j<aisles.length;j++){
  const w=aisles[j]
  w.p.push([635.55,w.p.at(-1)[1]])
  streetChanges.push([w.id,1,-1900012,w.p.at(-1)])
 }
 const frontage={id:-1900012,n:'',k:'service',l:2,w:2.38,o:0,tag:0,simulated:true,p:aisles.map(w=>w.p.at(-1))}
 roads.push(frontage);speeds[frontage.id]=15
 // A mapped parking aisle stops against the building. Leave a bumper apron.
 for(const id of [543420895,1062096256,913520686]){
  const w=way(id),s=segments(w.p)
  w.p[w.p.length-1]=along(s,s.lengthM-(id===913520686?.82:3.65)).slice(0,2)
 }
 const corner=way(780503159).p
 corner[10]=[941.4,-3593.9];corner[11]=[945.1,-3593.6];corner[12]=[948.5,-3595.5]
 // Recover the swept envelope at two acute building corners.
 for(const w of roads)for(let j=0;j<w.p.length;j++){
  const [x,z]=w.p[j]
  if(x===-1173.779&&z===156.03)w.p[j]=[-1174.374,156.03]
  if(x===-454.534&&z===-2930.683)w.p[j]=[-456.803,-2931.53]
  if(x===-1067.517&&z===-378.753)w.p[j]=[-1068.46,-379.99]
 }
 // Publicly announced 4-lane sections. Follow the original tangents to the
 // meeting point. The unverified eastern alignment beyond it is left out.
 const si=way(1256770694),qiu=way(1256770696)
 const node=[1571.4,-900.4]
 si.p.push([1465,-1051.5],[1484.7,-1032.8],[1503.8,-1011.2],[1520.5,-988.8],[1535.9,-964.7],[1550.8,-938.6],node)
 qiu.p.push(node)
 // Two aligned half-curves use the same junction vertex and tangent. This
 // prevents a square asphalt end from appearing straight ahead on the bend.
 const u=qiu.p.at(-2),v=si.p.at(-2)
 const lerpEnd=(p,t)=>node.map((b,i)=>b+(p[i]-b)*t/distance(p,node))
 const a=lerpEnd(u,15.8),b=lerpEnd(v,15.8),mid=t=>node.map((q,i)=>(1-t)**2*a[i]+2*t*(1-t)*q+t*t*b[i])
 const arc=Array.from({length:17},(_,j)=>mid(j/16))
 qiu.p.splice(-2,2,...arc.slice(0,9))
 si.p.splice(-1,1,...arc.slice(8).reverse())
 for(const w of [si,qiu]){w.k='secondary';w.w=6.74;w.l=4;w.profile='district';speeds[w.id]=30;w.source=extensionSource}
 streetChanges.push([qiu.id,1,si.id,arc[8]])
 // The extent of an OSM bridge is often just the span over the motorway.
 // Include approach embankments so a car does not hit a 50% gradient.
 for(const [id,inbound,outbound] of [[495592312,780723791,495592313],[495592314,496397326,488785254]]){
  const b=way(id)
  for(const [w,head] of [[way(inbound),true],[way(outbound),false]]){
   const s=segments(w.p),d=head?s.lengthM-88:88,cut=along(s,d).slice(0,2)
   const k=s.find(q=>q.at+q.l>=d).index
   if(head){b.p=[cut,...w.p.slice(k+1,-1),...b.p];w.p=[...w.p.slice(0,k+1),cut]}
   else {b.p.push(...w.p.slice(1,k+1),cut);w.p=[cut,...w.p.slice(k+1)]}
  }
  b.clearHeight=7.25
 }
 // Lift the approach before, not at, the shallow-angle crossing over 306305822.
 const ramp=way(724737808),start=way(724737805),path=segments(start.p)
 const d=path.lengthM-110,cut=along(path,d).slice(0,2),k=path.find(q=>q.at+q.l>=d).index
 ramp.p=[cut,...start.p.slice(k+1,-1),...ramp.p];start.p=[...start.p.slice(0,k+1),cut]
}
export function indexEnds(roads){
 endStreets.length=0
 const refs=new Map()
 const key=(w,x,z,d)=>[x,z,Math.round(2*(w.level?.(d)||0))].join()
 for(const w of roads)for(const q of w.seg)for(const v of [key(w,q.x,q.z,q.at),key(w,q.x1,q.z1,q.at+q.l)])refs.set(v,1+(refs.get(v)||0))
 for(const w of roads)for(const dir of [-1,1]){
  const q=dir>0?w.seg.at(-1):w.seg[0],x=dir>0?q.x1:q.x,z=dir>0?q.z1:q.z
  if(refs.get(key(w,x,z,dir>0?w.seg.lengthM:0))!==1||rim(x,z)<.055)continue
  endStreets.push({x,z,a:q.a+(dir<0?Math.PI:0),w,dir})
 }
}
// Standard T-end symbol at the actual approach, kept outside the vehicle envelope.
// No virtual barriers, right-of-way changes or automated stops.
export function markEnds({road,hits,wet},roads){
 for(const w of roads)if(w.source===extensionSource){
  const left=w.n==='求索路'
  const [x,z,a]=along(w.seg,w.seg.lengthM-29,w.w+1.3)
  const blue=surface(512,128,g=>{
   rect(g,'#135596',0,0,512,128)
   txt(g,left?'思诚路':'求索路',left?311:201,47,64,'#fff',276)
   txt(g,left?'Sicheng Rd':'Qiusuo Rd',left?311:201,102,26,'#f4fff8',271)
   g.save()
   if(!left){g.translate(512,0);g.scale(-1,1)}
   g.beginPath();g.moveTo(110,108);g.lineTo(110,68);g.quadraticCurveTo(110,43,85,43);g.lineTo(59,43)
   g.lineWidth=13;g.strokeStyle='#fff';g.stroke()
   g.beginPath();g.moveTo(26,43);g.lineTo(71,17);g.lineTo(71,69);g.fillStyle='#fff';g.fill();g.restore()
  },2)
  if(!road(x,z,-.35)&&!hits(x,z,.42)){
   zone(x,z,275);local(x,0,z,a,()=>{
    pole(0,1.76,0,.076,3.64,0x7c8584,6,1)
    box(0,3.07,0,3.78,1.032,.14,0xdce5e2)
    wall(0,3.07,.075,3.68,.93,0,WHITE,blue)
   })
  }
 }
 const id=surface(128,128,g=>{
  rect(g,'#f7f9f6',0,0,128,128);rect(g,'#1656a6',4,4,120,120)
  rect(g,'#fff',52,34,24,75);rect(g,'#fff',21,20,86,27);rect(g,'#e83832',24,23,80,21)
 },2)
 const sub=surface(256,64,g=>{rect(g,'#faf9e8',0,0,256,64);txt(g,'前 方 路 尽',128,33,46,'#202a36',220,700)},2)
 for(const {a,w,dir} of endStreets){
  if(w.deck||w.seg.lengthM<22)continue
  for(let distance of [17,11,7,23,5]){
   const [x,z,h]=along(w.seg,dir>0?w.seg.lengthM-distance:distance,dir*(w.w+.73))
   if(hits(x,z,.64)||road(x,z,-.4)||wet(x,z,.45))continue
   zone(x,z,158)
   local(x,0,z,h+(dir>0?0:Math.PI),()=>{
    pole(0,1.48,0,.048,2.98,0x717d82,6,1)
    box(0,2.64,.04,.82,.82,.068,0x84969a)
    wall(0,2.64,.081,.82,.82,0,WHITE,id)
    box(0,2.065,.04,.85,.22,.07,0x77838a)
    wall(0,2.065,.081,.85,.22,0,WHITE,sub)
   })
   break
  }
 }
}

// Position the car on the inspected approach, facing its end on a two-way road.
// Reverse-facing entries of one-way roads keep the permitted heading.
export function approachPoint(code,roads,m,clearance){
 if(!/^\d+_-?1$/.test(code))return
 const [i,dir]=code.split('_').map(Number),w=roads[i]
 if(!w)return
 const L=w.seg.lengthM,heading=w.o||dir===1?1:-1
 const preferred=Math.min(18,L*.49)
 for(let k=0;k<=Math.ceil(L);k++){
  for(const offset of [0,-1,1]){
   const d=preferred+(k%2?1:-1)*Math.ceil(k/2)
   if(d<0||d>L)continue
   const t=dir===1?L-d:d,off=(!w.o&&w.l>=2?w.w/w.l*heading:0)
   const [x,z,h]=along(w.seg,t,offset===0?off:offset<0?0:-off),level=w.level?.(t)||0
   const a=heading===1?h:h+Math.PI
   if(!clearance(x,z,a,m,level))continue
   return [w.n||'道路核查点',x,z,x,z,a,w.n,w.deck?w.id:0]
  }
 }

 // A few pieces at the clipping polygon are shorter than a single car.
 // Continue back from the shared inner node into the adjoining approach.
 const joint=dir>0?w.p[0]:w.p.at(-1)
 for(const t of roads)if(t!==w){
  const j=t.p.findIndex(p=>distance(p,joint)<.04)
  if(j<0)continue
  const at=j===0?0:j===t.p.length-1?t.seg.lengthM:t.seg[j].at
  for(let length=9;length<44;length+=.75)for(const sign of [1,-1]){
   const d=at-sign*length
   if(d<0||d>t.seg.lengthM)continue
   const [x,z,h]=along(t.seg,d),a=sign>0||t.o?h:h+Math.PI
   if(clearance(x,z,a,m,t.level?.(d)||0))return [(w.n||'道路核查点')+' · 相邻路口',x,z,x,z,a,t.n,t.deck?t.id:0]
  }
 }
}
