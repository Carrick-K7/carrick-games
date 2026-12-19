// Lower-detail fleet for ambient traffic. Keep one body throughout a trip.
// A destination sign only appears where the path and the direction overlap
// a playable route. Unmatched road sections are labelled out of service.
import {model,PI,face,box,plane,wall,WHITE,T,C,S} from './geo.js'
import {routes} from './network.js'
import {along} from './city.js'
import {busFor} from './bus-fleet.js'
import {mats,label} from './paint.js'
import {LIT} from './render.js'
const meshCache=new Map(),panels=new Map(),grid=new Map()
const id=(x,z)=>(Math.floor(x/24)+500)*2048+Math.floor(z/24)+500
function corridor(){
 for(const r of routes){
  if(r.no==='M568')continue
  for(let i=0;i<r.path.length;i+=3){
   let p=r.path[i],key=id(p.x,p.z)
   if(!grid.has(key))grid.set(key,[])
   grid.get(key).push([p,r])
  }
 }
}
export function matchService(path,side,deck){
 if(!grid.size)corridor()
 const scores=new Map(),bins=new Map()
 if(!deck)for(let at=0;at<path.lengthM;at+=12){
  const [x,z,h]=along(path,Math.min(path.lengthM,at+6),side),u=S(h),v=-C(h),k=id(x,z)
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const cell=grid.get(k+i*2048+j)
   if(!cell)continue
   for(let [p,r] of cell){
    if(p.u*u+p.v*v<.93||(x-p.x)**2+(z-p.z)**2>61)continue
    if(!bins.has(r))bins.set(r,new Set())
    bins.get(r).add(at/12)
    scores.set(r,bins.get(r).size)
   }
  }
 }
 let chosen=null,best=3
 for(let [r,score] of scores)if(score>best){chosen=r;best=score}
 const m=busFor(chosen?.no||'M198')
 if(!meshCache.has(m.key))meshCache.set(m.key,model(()=>body(m)))
 const sign=(key,name)=>{
  if(!panels.has(key))panels.set(key,label(name,'#0b1620','#ffb338',4,'',2))
  const face=panels.get(key)
  let code=m.code+':'+key
  if(!panels.has(code))panels.set(code,model(()=>{
   for(let s of [-1,1])wall(0,m.H-.54,s*(m.L+.012),m.W*1.48,.348,s>0?0:PI,WHITE,face)
  }))
  return panels.get(code)
 }
 return {spec:m,mesh:meshCache.get(m.key),route:chosen,mask:bins.get(chosen),service:chosen&&sign(chosen.no+'-'+chosen.rev,chosen.no+'  '+chosen.stops.at(-1).name),depot:sign('empty','回 场')}
}
function body(m){
 const {W,L,H,radius:R}=m,Y=H-.273,base=m.coach?1.48:1.065
 const ink=0x101d2a,sky=m.skin==='sky'||m.skin==='apple',white=0xf2f7fc
 const paint=sky?white:m.primary,band=sky?m.primary:m.secondary
 const crown=R*2+.056
 box(0,(Y+crown)*.5,0,W*2-.03,Y-crown,L*2-.03,paint)
 box(0,(crown+.25)*.5,0,W*2-1.01,crown-.25,L*2-.06,ink,true)
 for(const [a,b] of [[-L+.015,m.front-R-.04],[m.front+R+.04,m.rear-R-.04],[m.rear+R+.04,L-.015]]){
  box(0,(crown+.25)*.5,(a+b)/2,W*2-.03,crown-.25,b-a,paint,true)
  box(0,.363,(a+b)/2,W*2-.012,.155,b-a,band)
  for(let j=0;j<3;j++)for(const s of [-1,1])wall(s*W,.49+.03*j,(a+b)/2,b-a,.019,-s*PI/2,m.stripe)
 }
 box(0,(Y+base)*.5,0,W*2-.016,Y-base-.12,L*2-.013,ink)
 box(0,Y+.122,.15,1.62,.248,L*1.14,0xdce7ee)

 const company=label(m.op,sky?'#ffffff':'#15395b',sky?'#175597':'#ffffff',4,'',2)
 for(let s of [-1,1]){
  const glaze=m.coach?0x314959:0x3b5768
  const n=Math.round(L*2/1.257),cell=(2*L-.124)/n,a=-s*PI/2
  for(let j=0;j<n;j++){
   const z=-L+.062+(j+.5)*cell
   wall(s*W,(base+Y)*.5,z,cell-.064,Y-base-.295,a,glaze)
   wall(s*W,(base+Y)*.5,z,cell-.064,Y-base-.295,a,0x8aaaba,mats.glass)
   wall(s*(W+.004),Y-.509,z,cell-.05,.027,a,ink)
  }
  wall(s*W,base-.165,0,L*2-.064,.091,a,band)

  wall(s*(W+.006),.748,s<0?.24:m.single?1.126:-1.014,1.49,.314,a,WHITE,company)
  for(let z of [m.front,m.rear]){
   const arc=(t,dr=0)=>[s*W,R+(R+.037+dr)*S(t),z+(R+.037+dr)*C(t)]
   for(let i=0;i<14;i++){
    const t=i*PI/14,b=t+PI/14,u=arc(t),v=arc(b)
    face(u,v,[s*W,crown,v[2]],[s*W,crown,u[2]],paint)
    face(u,v,arc(b,-.021),arc(t,-.021),ink)
   }
  }
  const f=s>0?0:PI
  wall(0,(Y+base)*.5-.102,s*L,2*W-.174,Y-base-.527,f,glaze)
  wall(0,(Y+base)*.5-.102,s*(L+.005),2*W-.174,Y-base-.527,f,0xb4d4e2,mats.glass)
  wall(0,.494,s*L,.485,.14,f,0x71e599)
  wall(s*(W-.179),.854,L+.009,.145,.538,0,0xeb352e,LIT)
  for(let k=0;k<4;k++)wall(0,.663+.078*k,L+.005,1.282,.038,0,ink)
  if(m.code==='K8'||m.code==='K7'||m.coach){
   wall(s*(W-.242),.728,-L,.206,.57,PI,ink)
   for(let j=0;j<3;j++)wall(s*(W-.242),.565+.17*j,-L-.012,.132,.117,PI,j?white:0xffb237,LIT)
  }else{
   wall(s*(W-.288),.742,-L,.477,.231,PI,ink)
   wall(s*(W-.288),.77,-L-.014,.393,.068,PI,white,LIT)
  }
  box(s*(W+.096),2.106,-L+.215,.151,.426,.136,ink)
 }
 for(const d of m.doors){
  for(let j=0;j<d.count;j++){
   const w=d.width/d.count,v=d.z-d.width*.5+w*(j+.5)
   wall(W+.024,1.38,v,w,2.115,-PI/2,ink)
   wall(W+.029,1.414,v,w-.068,1.828,-PI/2,0x365464)
   wall(W+.033,1.23,v,w-.059,.052,-PI/2,0xffc540)
  }
 }
 plane(0,.032,0,4,L*2.72,WHITE,mats.shade)
}
