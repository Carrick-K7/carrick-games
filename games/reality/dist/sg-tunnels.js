// Cut portals into the actual terrain. Surface roads, bridges and
// vehicles are separate layers. They remain visible above an open cut.
import {db,nearby} from './sg-net.js'
import {raisedRoofs,tunnelHeight} from './sg-grades.js'
import {garages,sitePoint} from './sg-garages.js'
import {shelters} from './sg-kerbs.js'
import {trimScenery} from './sg-clearance.js'
import {adjustGeometry,model,plane,face,box,local,clamp,T,C,S,WHITE} from './geo.js'
import {draw,dropMesh,surface,LIT} from './render.js'
import {rect} from './paint.js'
const {abs,min,max,ceil,floor}=Math
const size=32,portals={cells:new Map(),size,portals:true}
const platforms={cells:new Map(),size:16,portals:true,deep:true}
const seaSize=960,seaTiles=new Map(),wet=new Set()
const key=(u,v)=>u+v*65536
let outer,plain,sea,panel,lining
function opening(s,w,cap){
 const [,x,z,u,v,len,lo,hi,,m0,m1]=s,r=w+.61
 const a=x*u+z*v,b=z*u-x*v,rise=(hi-lo)/len
 const bend=q=>clamp(q,-.48*len/r,.48*len/r)
 const m=bend(m0),n=bend(m1)
 // Mitres match roadStrip. The last half-space closes the cut where
 // the concrete slab is between the vehicle and the surface, including
 // on the lower plane of the sea. Don't cut a street over the mouth.
 const clip=[[u+m*v,v-m*u,a-m*b-.19],[-u-n*v,-v+n*u,-a-len+n*b-.19],
  [-v,u,b-r],[v,-u,-b-r],[rise*u,rise*v,rise*a-lo-cap-.21,-1]]
 const margin=r+r*max(abs(m),abs(n))+.1
 const l=min(x,x+u*len)-margin,h=max(x,x+u*len)+margin
 const t=min(z,z+v*len)-margin,d=max(z,z+v*len)+margin
 for(let i=floor(l/size);i<=floor(h/size);i++)for(let j=floor(t/size);j<=floor(d/size);j++){
  const k=key(i,j)
  if(!portals.cells.has(k))portals.cells.set(k,[])
  portals.cells.get(k).push(clip)
  wet.add(key(floor(i*size/seaSize),floor(j*size/seaSize)))
 }
}
export function prepareTunnels(water){
 sea=water
 portals.cells.clear();wet.clear();seaTiles.clear();platforms.cells.clear()
 // The Waterway Point ramp descends beneath the mall. Trim both the
 // planted surface and the horizon mesh around the ramp and stairwell.
 const mall=garages.PGL
 for(const [u,v,r,len,lo,hi]of [[0,8.9,4.8,30.4,0,-3.4],[0,37.25,14.09,22.56,-3.4,-3.4]]){
  const p=sitePoint(mall,u,v)
  opening([0,p.x,p.z,mall.s,-mall.c,len,lo,hi,0,0,0],r,3.64)
 }
 for(const {x,z,h,level,grade} of shelters){
  if(level>=0)continue
  // A refuge at the bus doors. Cut the full cross-section of the wall
  // but leave the street and deck above the basement terminals intact.
  const u=C(h),v=S(h),a=u*x+v*z,b=u*z-v*x
  const clip=[[u,v,a-6.71],[-u,-v,-a-6.71],[-v,u,b-2.46],[v,-u,-b-3.18],
   [-grade*u,-grade*v,level-grade*a-.15,1],[grade*u,grade*v,grade*a-level-4.65,-1]]
  for(const grid of [platforms,portals]){
   const n=grid.size
   for(let i=floor((x-8)/n);i<=floor((x+8)/n);i++)for(let j=floor((z-8)/n);j<=floor((z+8)/n);j++){
    const id=key(i,j)
    if(!grid.cells.has(id))grid.cells.set(id,[])
    grid.cells.get(id).push(clip)
    if(level> -4)wet.add(key(floor(i*n/seaSize),floor(j*n/seaSize)))
   }
  }
 }
 for(const w of db.roads){
  if(!w.tunnel)continue
  for(const s of w.deck){
   const cap=tunnelHeight(w,s)
   if(min(s[6],s[7])<0&&max(s[6],s[7])> -cap-.71)opening(s,w[1]*.05,cap)
  }
 }
 panel=surface(128,128,g=>{
  rect(g,'#adbbb6',0,0,128,128)
  for(let i=0;i<8;i++)for(let j=0;j<4;j++){
   const c=203+(i*11+j*13)%14
   rect(g,'rgb('+c+','+(c+6)+','+(c+2)+')',i*16,j*32,15,30)
  }
  rect(g,'#85938d',126,0,2,128)
 })
 lining=surface(128,128,g=>{
  rect(g,'#474e51',0,0,128,128)
  for(let i=0;i<128;i+=16){
   rect(g,'#31363c',i,0,3,128);rect(g,'#5a6264',i+3,0,2,128)
  }
  rect(g,'#292e32',0,119,128,9);rect(g,'#62696c',0,119,128,2)
 })
 // A reusable horizon surrounds nine stable sea tiles. Subdivide only
 // tiles with openings. Never bake a different water mesh every frame.
 plain=model(()=>plane(0,-.48,0,seaSize,seaSize,WHITE,sea,14,14))
 outer=model(()=>{
  for(const d of [-1,1]){
   plane(0,-.48,d*2.5*seaSize,7*seaSize,2*seaSize,WHITE,sea,98,28)
   plane(d*2.5*seaSize,-.48,0,2*seaSize,3*seaSize,WHITE,sea,28,42)
  }
 })
}
export function openPortals(){
 adjustGeometry(batch=>trimScenery(batch,db.roads,portals))
}
// Do this after laying out a group of adjacent shells. Trim the
// linings and fittings only. Pavement has its own surveyed profile.
export function trimTunnels(start,{cells,size}){
 const sweepHeight=(w,s)=>tunnelHeight(w,s)<3?2.34:4.65
 adjustGeometry(batch=>{
  trimScenery(batch,db.roads,{cells,size,sweepHeight},start)
  if(size!==platforms.size||[...platforms.cells.keys()].some(key=>cells.has(key)))trimScenery(batch,db.roads,platforms,start)
 })
}
export function drawSea(x,z){
 const u=floor(x/seaSize),v=floor(z/seaSize)
 draw(outer,(u+.5)*seaSize,0,(v+.5)*seaSize)
 for(let i=u-1;i<=u+1;i++)for(let j=v-1;j<=v+1;j++){
  const k=key(i,j)
  if(!wet.has(k)){draw(plain,(i+.5)*seaSize,0,(j+.5)*seaSize);continue}
  let slot=seaTiles.get(k)
  if(!slot){
   const mesh=model(()=>{
    const span=seaSize/14
    for(let a=0;a<14;a++)for(let b=0;b<14;b++)
     plane(i*seaSize+(a+.5)*span,-.48,j*seaSize+(b+.5)*span,span,span,WHITE,sea)
    openPortals()
   })
   seaTiles.set(k,slot={i,j,mesh})
  }
  draw(slot.mesh)
 }
 for(const [k,tile] of seaTiles)if(abs(tile.i-u)>2||abs(tile.j-v)>2){
  dropMesh(tile.mesh);seaTiles.delete(k)
 }
}
// Ventilation and lane controls are illustrative. Keep every fitting
// above 4.6 m on the expressways, including the lip of the fan shroud.
function fan(t,r,cap,p){
 const rim=(d,a,k)=>p(t+d,r+C(a)*k,cap-.37+S(a)*k)
 for(let i=0;i<12;i++){
  const a=T*i/12,b=T*(i+1)/12
  face(rim(-1.34,a,.295),rim(-1.34,b,.295),rim(1.34,b,.295),rim(1.34,a,.295),0xbac7c9,0,.74+.21*S(a))
  for(const s of [-1,1]){
   const d=s*1.34
   face(rim(d,a,.295),rim(d,b,.295),rim(d,b,.254),rim(d,a,.254),0xc2cecf)
   face(rim(d,a,.254),rim(d,b,.254),rim(d,0,0),null,0x1d292c)
   if(i%2===0)face(rim(d*1.002,a,.055),rim(d*1.002,b,.246),rim(d*1.002,b+.38,.238),rim(d*1.002,b,.045),0x708087)
  }
 }
}
// At a change of lane count the two end sections can be different
// widths. Build a second lining around their union. Intersect an edge
// with its neighbours in local coordinates so neither an entrance nor
// the split between two bores gets an internal wall.
function transition(s,w,cap){
 const [id,x,z,u,v,len,y,end,at]=s
 const front=at<.001,back=at+len>w[7]-.001
 const a=front?-3.2:0,b=len+(back?3.2:0),r=w[1]*.05+1.05
 const rise=(end-y)/len
 const p=(d,h,lateral)=>[x+d*u-v*lateral,y+rise*d+h,z+d*v+u*lateral]
 function slab(h,c){face(p(a,h,r),p(a,h,-r),p(b,h,-r),p(b,h,r),c)}
 slab(-.093,0x555e61);slab(cap+.057,0x4c5559)
 const others=[]
 nearby(x,z,t=>{
  for(const candidate of t.r){
   if(candidate===s)continue
   const [i,X,Z,U,V,L,lo,hi,start]=candidate,way=db.roads[i]
   if(!way.tunnel||min(lo,hi)>max(y,end)+1.25||max(lo,hi)<min(y,end)-1.25)continue
   const reach=way[1]*.05+r+len+7
   if(abs((x-X)*V-(z-Z)*U)>reach)continue
   const d=(x-X)*U+(z-Z)*V
   if(d< -reach||d>L+reach)continue
   others.push({X,Z,U,V,L,lo,hi,left:start<.001?-3.2:0,
    right:start+L>way[7]-.001?L+3.2:L,width:way[1]*.05+1.05})
  }
 })
 function seal(q,t){
  const gaps=[]
  const dx=t[0]-q[0],dz=t[2]-q[2],dy=t[1]-q[1]
  const l=Math.hypot(dx,dz)
  // Probe just outside the wall to keep coincident outer edges.
  const X=q[0]+dz/l*.002,Z=q[2]-dx/l*.002
  for(const e of others){
   let start=0,stop=1
   function span(at,slope,m,n){
    if(abs(slope)<.000001)return m<=at&&at<=n
    let a=(m-at)/slope,b=(n-at)/slope
    start=max(start,min(a,b));stop=min(stop,max(a,b))
    return stop>start
   }
   const f=(X-e.X)*e.U+(Z-e.Z)*e.V,g=dx*e.U+dz*e.V
   if(!span(f,g,e.left,e.right)||
    !span((X-e.X)*e.V-(Z-e.Z)*e.U,dx*e.V-dz*e.U,-e.width,e.width))continue
   const m=(e.hi-e.lo)/e.L
   if(!span(q[1]-e.lo-f*m,dy-g*m,-1.25,1.25))continue
   gaps.push([start,stop])
  }
  const pt=(d,h)=>[q[0]+dx*d,q[1]+dy*d+h,q[2]+dz*d]
  let last=0
  gaps.sort((a,b)=>a[0]-b[0]);gaps.push([1,1])
  for(const [from,to] of gaps){
   if((from-last)*l>.001){
    const m=last-.02/l,n=from+.02/l
    face(pt(m,cap+.13),pt(n,cap+.13),pt(n,-.18),pt(m,-.18),0xa8b7b6,panel,1,l*(n-m)/3.12,cap/2.46)
   }
   last=max(last,to)
  }
 }
 const A=p(a,0,-r),B=p(b,0,-r),D=p(a,0,r),E=p(b,0,r)
 seal(A,B);seal(E,D)
 if(front)seal(D,A)
 if(back)seal(B,E)
}
function controls(t,cap,p,n,w){
 for(let i=0;i<n;i++){
  const c=(2*i+1-n)*w/n
  const q=(x,y,d=0)=>p(t+d,c+x,cap-.42+y)
  face(q(-.37,-.32),q(.37,-.32),q(.37,.32),q(-.37,.32),0x142126)
  for(const d of [-.018,.018]){
   const green=0x43f88c
   face(q(-.045,-.084,d),q(.045,-.084,d),q(.045,.214,d),q(-.045,.214,d),green,LIT)
   for(const sign of [1,-1]){
    const a=sign*.204
    face(q(0,-.226,d),q(a,.001,d),q(a,.123,d),q(0,-.093,d),green,LIT)
   }
  }
 }
}
export function tunnelStrip(s,detail,overlaps){
 const [id,x,z,u,v,len,lo,hi,start,m0,m1]=s,w=db.roads[id],width=w[1]*.05
 const cap=tunnelHeight(w,s),garage=cap<3,freeway=cap>5&&w[0]<2
 const slope=(hi-lo)/len
 if(max(lo,hi)<-cap-.16)transition(s,w,cap)
 const level=t=>lo+t*slope
 const p=(t,r,h)=>{
  const bend=m0+(m1-m0)*clamp(t/len,0,1)
  const f=t+clamp(r*bend,-len*.48,len*.48)
  return [x+u*f-v*r,level(t)+h,z+v*f+u*r]
 }
 const across=(a,b,l,r,y,c,tex=0,U=1,V=1)=>face(p(a,l,y),p(a,r,y),p(b,r,y),p(b,l,y),c,tex,1,U,V)
 const wall=(a,b,r,y,h,c,tex=0,tile=4.1)=>face(p(a,r,h),p(b,r,h),p(b,r,y),p(a,r,y),c,tex,1,(b-a)/tile,1)
 const deck=raisedRoofs.has(id)
 const h=t=>deck?cap+.12:max(.87,min(cap+.12,.49-level(t)))
 const outer=width+.93,inner=width+.48
 // A continuous floor closes the small wedges between mitred ribbons.
 across(-.05,len+.05,-outer,outer,.018,0x53585b)
 const entry=!deck&&lo> -cap,exit=!deck&&hi> -cap
 let from=0,to=len
 if(deck){
  // The roof carries the Rail Corridor at Hillview, and the link
  // across Canberra Link at the station. Connect to the 5.90 m path
  // above without cutting a deep trench in the approach junctions.
  const garden=id===131335||id===135038
  const top=6.29
  across(-.04,len+.04,-outer,outer,top,garden?0x678847:0xb8b6a4)
  for(const d of [-1,1]){
   wall(-.04,len+.04,d*outer,cap,top,0xadb2aa)
   if(garden)wall(-.04,len+.04,d*(outer+.024),top-.23,top+.29,0x47683b)
  }
  for(const t of [0,len]){
   if(t===0?start>.01:start+len<w[7]-.01)continue
   const front=(a,b,c,r=outer)=>face(p(t,-r,a),p(t,r,a),p(t,r,b),p(t,-r,b),c)
   front(cap,top,0xb4b8af)
   if(garden)front(top,top+.33,0x4e753b)
   for(const d of [-1,1]){
    const l=d*inner,r=d*outer
    face(p(t,l,0),p(t,r,0),p(t,r,cap),p(t,l,cap),0xbcc3ba)
   }
   if(detail){
    const a=t+(t===0?-.05:.05)
    const stripe=(bottom,height,c)=>face(p(a,-outer,bottom),p(a,outer,bottom),p(a,outer,height),p(a,-outer,height),c)
    stripe(cap+.16,cap+.24,0x65716e)
    stripe(cap+.65,cap+.89,garden?0x4e6556:0x3c6874)
   }
  }
 }
 if(entry!==exit){
  const t=clamp((-cap-lo)/slope,0,len)
  if(entry)from=t
  else to=t
  // Deep fascia around the open end. The upper face stops at the local
  // pavement level where a surface street continues across the roof.
  face(p(t,-outer,cap),p(t,outer,cap),p(t,outer,cap+.46),p(t,-outer,cap+.46),0x9ea49e)
  const end=t+(entry?1:-1)*min(1.58,to-from)
  across(t,end,-outer,outer,cap+.46,0xc2c5bf)
  for(const d of [-1,1]){
   const q=d*outer
   face(p(t,q,cap),p(end,q,cap),p(end,q,cap+.46),p(t,q,cap+.46),0x7f8b87)
  }
 }
 if(entry&&exit)to=0
 if(to>from){
  across(from-.034,to+.034,-outer,outer,cap,0xeaeaea,lining,(2*outer)/4,(to-from)/6)
  if(detail){
   const offset=garage?width*.59:width*.76
   for(const d of [-1,1]){
    const r=offset*d
    across(from,to,r-.2,r+.2,cap-.056,0x242c2f)
    for(let a=ceil((start+from-2.36)/3.72)*3.72-start;a<to;a+=3.72){
     const l=max(a,from),b=min(to,a+2.36)
     if(b>l)across(l,b,r-.096,r+.096,cap-.081,0xfff1c6,LIT)
    }
   }
   if(freeway){
    const t=ceil((start+from-18)/96)*96+18-start
    if(t>=from&&t<to){
     if(t+1.38<to&&t-1.38>from)for(const d of [-1,1])fan(t,d*min(1.28,width*.43),cap,p)
    }
    const q=ceil((start+from-52)/136)*136+52-start
    if(q>=from&&q<to)controls(q,cap,p,w[2],width)
   }
  }
 }
 // A wall across an entrance is worse than a missing wall panel. Test
 // the entire edge, including vehicle overhang at a fork or a hairpin.
 for(const d of [-1,1]){
  const r=d*inner,f=d*outer
  const n=ceil(len/1.64)
  let begin
  for(let i=0;i<=n;i++){
   const clear=i<n&&[0,.5,1].every(j=>{
    const [X,Y,Z]=p((i+j)*len/n,r,0)
    return !overlaps(id,X,Y,Z,.18)&&!overlaps.sweep(s,X,Y,Z)
   })
   if(clear&&begin==null)begin=len*i/n
   if(clear||begin==null)continue
   const a=begin,b=len*i/n
   begin=null
   const A=h(a),B=h(b),light=garage?0x9ba4a0:0xbcc5c5
   face(p(a,r,A),p(b,r,B),p(b,r,-.025),p(a,r,-.025),light,detail?panel:0,1,(b-a)/3.12,max(A,B)/2.46)
   face(p(a,f,A),p(b,f,B),p(b,f,-.21),p(a,f,-.21),0x808886)
   face(p(a,r,A),p(b,r,B),p(b,f,B),p(a,f,A),0xd6d7ca)
   if(!detail)continue
   across(a,b,r-d*.36,r,.18,0x9eaaab)
   wall(a,b,r-d*.36,.02,.18,0x454d4d)
   wall(a,b,r-d*.016,.18,.69,0x78878c)
   wall(a,b,r-d*.022,.54,.645,0xd7dad5)
   if(min(A,B)>1.34){
    wall(a,b,r-d*.02,1,1.31,garage?0xc79339:0x3b6977)
    wall(a,b,r-d*.021,.9,.972,0xd5a349)
   }
   for(let k=ceil((a+start-3)/10)*10+3-start;k<b;k+=10)if(k>=a)
    wall(max(a,k-.095),min(b,k+.095),r-d*.044,.47,.61,d>0?0xe28e39:0xe1e6d4,LIT)
   if(!garage&&d<0){
    const k=ceil((a+start-32)/80)*80+32-start
    if(k>a+.58&&k+.58<b&&min(A,B)>2.44){
     const [X,Y,Z]=p(k,r+.121,0)
     local(X,Y,Z,Math.atan2(v,u),()=>{
      box(0,1.21,0,1.06,1.87,.205,0xa4312a)
      box(0,1.23,.108,.78,1.54,.056,0xd34e3b)
      box(.25,1.21,.157,.073,.42,.084,0x333d3f)
      box(0,1.77,.152,.36,.21,.032,0xfff5e6)
     })
    }
   }
  }
 }
}
