import {galleries,upperLevel as H,slab} from './gallery.js?v=2.22.33'

const steel=0x37464b, ink=0x1e2c32, trim=0xeab551,white=0xe5e1cb
// Clip edge flashing to the union of adjacent slabs. Shared edges,
// top treads and the four walls need no curb across the player's path.
export function galleryRims(a,visit){
 const {room,landings,flights}=a
 const tops=flights.map(f=>{
  const p=f.point(5.984)
  return {...p,w:f.cross?.06:2.6,d:f.cross?2.6:.06}
 })
 const occupied=[...landings,...tops]
 for(const b of landings)for(const axis of ['x','z'])for(const s of [-1,1]){
  const side=axis==='x',span=side?'z':'x',size=side?'w':'d',length=side?'d':'w'
  const edge=b[axis]+s*b[size]*.5
  if(Math.abs(edge-room[axis])>=room[size]*.5-.24)continue
  let runs=[[b[span]-b[length]*.5,b[span]+b[length]*.5]]
  for(const q of occupied){
   if(q===b||Math.abs(edge+s*.006-q[axis])>q[size]*.5)continue
   const lo=q[span]-q[length]*.5,hi=q[span]+q[length]*.5
   runs=runs.flatMap(([l,r])=>[[l,Math.min(lo,r)],[Math.max(hi,l),r]].filter(([a,b])=>b-a>.028))
  }
  for(const [l,r] of runs)visit(side?edge:(l+r)*.5,side?(l+r)*.5:edge,r-l,side?s*Math.PI/2:s>0?0:Math.PI)
 }
}
function rim(g,trim,a){
 galleryRims(a,(x,z,len,yaw)=>{
  const y=H-.16
  g.at(x,0,z,yaw);trim.at(x,0,z,yaw)
  g.box(0,y,-.028,len,.327,.104,a.room.coat,'plate',0,0,0,len*.51,.21)
  g.box(0,H-.308,-.025,len,.047,.152,steel)
  g.box(0,H-.009,-.041,len,.035,.153,0xc79637)
  // Galvanised stops, paired bolt heads and a rolled lip.
  trim.box(0,H-.064,.028,len,.021,.015,0x7b8a8c)
  for(let u=-len*.5+.24;u<len*.5-.12;u+=2.6){
   trim.box(u,y,.026,.098,.262,.021,steel)
   for(const dy of [-.067,.067])
    trim.cyl(u,y+dy,.038,.034,.018,.034,0x879694,'flat',Math.PI/2)
  }
 })
}
export function galleryArt(g,m,word,details){
 word(m,'stairs','2F   /   GALLERY','#10272c','#ffdb83',54)
 for(const a of galleries){
  const {room,cross}=a,paint=room.coat
  const detail=details?details.add(room,.018):g
  rim(g,detail,a)
  const lamp=room.id===1?0xc5f4ff:0xffdfac
  for(const b of a.landings){
   g.at(b.x,0,b.z)
   g.box(0,H-slab*.5,0,b.w,slab,b.d,0x75858a,'plate',0,0,0,b.w/3,b.d/3)
   const side=b.w<b.d
   g.at(b.x,0,b.z,side?Math.PI/2:0)
   const length=Math.max(b.w,b.d),width=Math.min(b.w,b.d)
   const count=Math.ceil(length/2.9)
   for(let n=0;n<count;n++){
    const u=length*((n+.5)/count-.5)
    g.box(u,H-.36,0,.09,.13,width-.1,steel)
    g.box(u,H+.003,0,.02,.009,width-.34,ink)
    if(n%2)continue
    g.box(u,H-.43,0,.27,.092,1.78,ink)
    g.box(u,H-.49,0,.14,.042,1.62,lamp,'light')
   }
  }
  for(const b of a.guards){
   const w=Math.max(b.w,b.d),d=Math.min(b.w,b.d)
   g.at(b.x,H,b.z,b.w<b.d?Math.PI/2:0)
   g.box(0,b.h*.5,0,w,b.h,d,0x6e7d82,'plate',0,0,0,Math.max(1,w*.45),1)
   g.box(0,b.h-.067,0,w+.025,.088,d+.038,steel)
   g.box(0,b.h-.015,0,w+.035,.041,d+.057,0x626f70)
   for(const side of [-1,1])g.box(0,b.h-.043,side*(d*.5+.029),w+.026,.048,.014,0xdfaf4f)
   g.box(0,.122,0,w+.03,.205,d+.045,paint)
   for(let j=-w/2+.06;j<w*.5;j+=1.4)g.box(j,b.h/2,0,.068,b.h-.02,d+.052,steel)
   if(b.h>1)for(const s of [-1,1])g.add('plane',0,.64,s*(d/2+.013),Math.min(w-.18,1.53),.29,1,white,'traffic',0,s<0?Math.PI:0)
  }
  for(const p of a.windows){
   g.at(p.x,4.6,p.z)
   for(const s of [-1,1])g.box(s*(p.w+.07)/2,.95,0,.103,1.93,.56,steel)
   g.box(0,1.91,0,p.w+.18,.105,.68,paint)
   g.box(0,-.04,0,p.w+.22,.115,.72,steel)
   g.box(0,.022,0,p.w+.22,.034,.75,trim)
  }
  for(const f of a.flights){
   // Local +Z always points uphill. A closed steel stringer borders the atrium.
   const p=f.point(0),k=cross?1:-1,zStep=6/f.steps,rise=H/f.steps
   g.at(p.x,0,p.z,cross?f.s*Math.PI/2:f.s===1?0:Math.PI)
   for(let n=0;n<f.steps;n++){
    const y=(n+1)*rise,z=(n+.5)*zStep
    g.box(0,y/2-.01,z,2.53,y-.02,zStep,steel,'plate')
    g.box(0,y-.027,z,2.58,.055,zStep+.006,0x879496,'plate')
    g.box(0,y-.013,z-zStep*.39,2.5,.032,.056,n%4===0?trim:white)
    g.box(k*1.24,(y+.78)*.5,z,.124,y+.78,zStep+.001,paint,'plate')
    if(cross&&n<5)g.box(-1.283,y-.071,z,.021,.065,zStep-.029,trim)
    if(n%3===0){
     g.box(k*1.24,y*.5+.405,z,.166,y+.81,.077,steel)
     g.box(k*1.24,y+.63,z,.175,.072,.086,trim)
    }
   }
   for(const side of [-1,1]){
    const x=side*1.24
    g.beam([x,.887,0],[x,H+.887,6],.071,.071,0xd9a544,'flat','cyl')
    for(let j=0;j<f.steps;j+=3){
     const z=(j+.5)*zStep,y=(j+1)*rise
     g.box(x,y+.399,z,.052,.804,.054,steel)
     g.box(x,y+.027,z,.111,.054,.142,ink)
    }
    g.beam([x,.095,0],[x,H+.095,6],.105,.117,ink)
    for(let j=0;j<3;j++){
     const z=-.55-j*.46
     g.beam([0,.053,z],[side*.61,.053,z-.3],.092,.034,trim)
    }
   }
   g.box(0,2.83,.3,2.45,.64,.105,ink)
   g.box(0,2.529,.308,2.52,.056,.139,steel)
   g.add('plane',0,2.83,.24,2.4,.59,1,0xffffff,'stairs',0,Math.PI)
   g.box(0,3.18,.24,2.3,.039,.121,lamp,'light')
   for(const side of [-1,1]){
    const top=room.h-.12
    g.box(.95*side,(top+3.15)/2,.31,.036,top-3.15,.036,steel)
   }
  }
  g.reset()
 }
}
