import {box,plane,face,wall,pole,PI} from './geo.js'
import {LIT} from './render.js'
import {coachLayout} from './sg-doors.js'

const edge=0xf2bd34,step=0x484d56,base=0x20252b,trim=0xb6bec6
const styles={
 B9TL:[0xb8533f,0xc5a240,0xba236a],
 A95:[0x3d7099,0xb85853,0xe9ac3e],
 'A95-3':[0x2a6685,0xa84a55,0xe8b339],
 A22:[0x3d7099,0xb85853,0xe9ac3e],
 Citaro:[0x6e486c,0xb75945,0xbf3576],
 K230UB:[0xbe6843,0xc3ac49,0xb92e72],
 BC12A04:[0x345896,0x843854,0xf3b93c],
 LCK6126EVG:[0x32599b,0x8d3951,0xffb52c]
}

// Paired seats have a shared pedestal, individual backs and a grab edge.
function pair(q,col){
 const {x,y,z}=q
 box(x,y+.211,z,.085,.42,.095,base)
 for(const s of [-1,1]){
  const c=x+.204*s,l=c-.195,r=c+.195
  const p=(u,v,w)=>[u,y+v,z+w]
  face(p(l,.44,-.29),p(r,.44,-.29),p(r,.44,.128),p(l,.44,.128),col)
  face(p(l,.44,.125),p(r,.44,.125),p(r,1.041,.245),p(l,1.041,.245),col)
  face(p(l,1.041,.245),p(r,1.041,.245),p(r,1.034,.292),p(l,1.034,.292),trim)
  face(p(l,1.034,.292),p(r,1.034,.292),p(r,.391,.184),p(l,.391,.184),col,0,.63)
  for(const u of [l,r])face(p(u,.44,.125),p(u,1.041,.245),p(u,1.034,.292),p(u,.391,.184),col,0,.81)
 }
}

// The direction reverses at the second flight. Leave a hole through the
// upper deck rather than drawing a stair under a continuous floor panel.
function stair(stair,rail,floor,rod){
 const {x,z,w,l,front}=stair
 const dir=front?-1:1,n=12,run=l/n
 const start=z-dir*l*.5,y=floor(start,x),rise=(2.493-y)/n
 for(let i=0;i<n;i++){
  const cz=start+dir*run*(i+.5),top=y+(i+1)*rise
  box(x,top-.031,cz,w,.062,run+.006,step,true)
  wall(x,top-rise*.5,cz-dir*run*.49,w,rise,0,base)
  plane(x,top+.002,cz-dir*run*.36,w-.035,.035,edge)
 }
 for(const s of [-1,1]){
  const xx=x+s*(w*.5-.054)
  rod([xx,y+.872,start],[xx,3.363,start+dir*l],.023,rail)
  for(let j=0;j<=3;j++){
   const d=j/3,cy=y+(2.493-y)*d
   pole(xx,cy+.421,start+dir*l*d,.024,.905,rail,6,1)
  }
 }
 box(x-w*.5,.991+y,z,.037,1.936,l-.178,0x555e66)
 box(x-w*.5,2.918,z,.038,.846,l-.148,0x363d46)
 box(x-w*.5,3.372,z,.053,.049,l-.173,rail)
}

export function fitSaloon(model,p,rod){
 const {L,doors,stairs,seats,wells,double,floor}=coachLayout(model)
 const [fabric,priority,rail]=styles[model]
 const roof=double?2.376:2.808
 // Each wheel housing is closed to passengers and open to the street.
 // Carry the floor only between the wheels at each axle. In particular
 // the raised rear floors must not cut across the recessed drive rims.
 const inside=Math.abs(wells[0].x)-wells[0].w*.5
 function slab(x,y,w,h,from,to,col,finish){
  const span=(start,end,axle)=>{
   if(end<=start)return
   const z=(start+end)*.5,width=axle?2*inside:w,cx=axle?0:x
   box(cx,y,z,width,h,end-start,col,true)
   if(finish)plane(cx,y+h*.5+.001,z,width,end-start,finish)
  }
  for(const a of wells){
   if(a.x>0)continue
   const l=a.z-a.l*.5,r=a.z+a.l*.5
   if(r<=from||l>=to)continue
   span(from,l,false)
   span(Math.max(from,l),Math.min(to,r),true)
   from=r
  }
  span(from,to,false)
 }
 slab(0,.286,2.471,.158,-L+.197,L-.197,base,0x656b70)
 if(model==='K230UB'){
  for(const [z,top] of [[1.324,.525],[1.645,.685]]){
   const back=L-.19
   slab(0,top-.08,2.405,.16,z,back,step)
   plane(0,top+.003,z+.028,2.377,.047,edge)
  }
 }
 if(model==='A95-3'){
  const z=3.476,end=L-.25
  slab(.132,.448,2.158,.166,z,end,step)
  plane(.132,.533,z+.03,2.155,.046,edge)
  plane(-.923,.533,4.47,.04,1.26,edge)
 }
 if(p.electric){
  box(0,.44,5.454,2.422,.15,.682,step)
  plane(0,.517,5.142,2.417,.05,edge)
 }
 for(const a of wells){
  const inner=Math.sign(a.x)*inside
  wall(inner,.64,a.z,a.l,.864,PI/2,base)
  plane(a.x,1.072,a.z,a.w,a.l,0x3f4651)
  for(const s of [-1,1])wall(a.x,.64,a.z+s*a.l*.5,a.w,.864,0,base)
 }
 if(double){
  box(-.412,2.433,0,1.664,.12,2*L-.296,step,true)
  let z=-L+.148
  for(const a of [...stairs,{z:L-.148,l:0}]){
   const end=a.z-.5*a.l
   box(.807,2.433,(z+end)*.5,.844,.12,end-z,step,true)
   z=end+a.l
  }
  for(const a of stairs)stair(a,rail,floor,rod)
 }
 for(const q of seats)pair(q,q.priority?priority:fabric)
 // Opaque end walls prevent the route displays being read from inside.
 for(const s of [-1,1])wall(0,(p.height+.365)*.5,s*(L-.174),2.372,p.height-.365,0,base)
 // Driver's shield, fare terminal and the front landing.
 box(.773,.64,-L+1.033,.831,.531,1.679,0x30343b,true)
 box(.772,1.463,-L+1.84,.835,1.681,.062,0x38404a)
 box(-.861,.819,-L+.245,.704,.899,.123,step)
 pole(.383,1.357,doors[0].z-.406,.027,1.984,rail,8,1)
 box(.381,1.284,doors[0].z-.406,.124,.348,.254,0x3a4271)
 wall(.317,1.342,doors[0].z-.406,.202,.081,PI/2,0x61e2ce,LIT)
 for(const s of [-1,1]){
  const n=double?2:1
  for(let deck=0;deck<n;deck++){
   const y=deck?4.251:roof
   box(s*.468,y-.112,0,.036,.029,2*L-.443,rail)
   plane(s*.731,y-.059,0,.072,2*L-.788,0xf2f6eb,LIT)
   for(let z=-L+2.193;z<L-.46;z+=1.944){
    if(s<0&&doors.some(d=>Math.abs(z-d.z)<.803))continue
    if(s>0&&stairs.some(t=>Math.abs(z-t.z)<t.l*.5))continue
    const b=deck?2.493:floor(z)
    box(s*.471,(b+y-.112)/2,z,.028,y-.112-b,.029,rail)
   }
  }
 }
 for(const d of doors){
  const {z,i}=d
  box(-1.127,.319,z,.286,.092,1.297,0x4c4e55)
  plane(-1.236,.369,z,.077,1.292,edge)
  wall(-1.276,.328,z,1.291,.055,PI/2,edge)
  for(const s of [-1,1]){
   const side=z+s*.641
   box(-1.209,1.368,side,.117,2.02,.041,base)
   const x=i?-.984:-.579
   rod([x,.382+d.rise,side],[x,2.27,side],.022,rail)
   rod([x,1.087+d.rise,side],[-1.207,1.087+d.rise,side],.022,rail)
  }
  if(i===1){
   plane(-.85,.37,z,.693,1.091,0x6f7882)
   for(const s of [-1,1])plane(-.851,.373,z+s*.535,.683,.028,edge)
  }
  box(-1.111,2.346,z,.275,.127,1.254,base,true)
  plane(-1.09,2.279,z,.102,.832,0xf1f8dd,LIT)
 }
}
