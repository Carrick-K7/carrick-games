import {spanAt,spans,onEdges,facilities,dispatch,cabinWalls} from './elevation.js?v=2.22.28'
const dark=0x24343d,grey=0x677474,gold=0xeeb552,white=0xe8e4cd,light=0xffedb6
const paints={rail:0x357b84,lock:0x285665,tanks:0x883d29}
// The navigation height interpolates across a flight. A dropped prop needs
// the top of one real tread, including a rest landing between flights.
function sections(a){
 const {run,h,landing}=a
 const floor=a.floor??(d=>h*(1-d/run))
 const limits=landing?[0,landing,landing+1,run]:[0,run]
 return limits.slice(1).map((end,i)=>{
  const start=limits[i],top=floor(start),bottom=floor(end)
  const count=Math.max(1,Math.round((top-bottom)/.165))
  return {start,end,top,bottom,count,depth:(end-start)/count}
 })
}
export function serviceTread(x,z,y){
 const f=dispatch.flights.find(b=>x>=b.x&&x<b.x+b.run&&Math.abs(z-b.z)<=b.w/2)
 const a=f||spanAt(x,z)
 if(!a)return
 const cross=!!(f||a.cross),v=cross?x-a.x:z-a.z,d=Math.abs(v)-a.flat
 if(d<0||Math.abs(a.floor(d)-y)>.04)return
 const part=sections(a).find(p=>d>=p.start&&d<p.end)
 if(!part)return
 const {start,top,bottom,count,depth}=part
 const i=Math.min(count-1,Math.floor((d-start)/depth))
 const sign=Math.sign(v)||1,along=sign*(a.flat+start+(i+.5)*depth)
 return {cross,x:a.x+(cross?along:0),z:a.z+(cross?0:along),y:top-(top-bottom)*i/count,
  depth,width:a.stairWidth||a.w,sign}
}
// A compact stair core with one metre of level landing on taller crossings.
// Render actual treads. Physics follows the continuous stair envelope.
export function serviceSteps(g,a,s,paint){
 const {flat,stairWidth:w=a.w}=a,edge=w/2-.12
 const flights=sections(a)
 for(let j=0;j<flights.length;j++){
  const {start,end,top,bottom,count,depth}=flights[j]
  for(let i=0;i<count;i++){
   const y=top-(top-bottom)*i/count,z=s*(flat+start+(i+.5)*depth)
   const base=a.base||0
   g.box(0,(y+base)/2,z,w,y-base,depth,i%2?0x929591:0x9b9e98,'cement')
   if(i===0||i===count-1)g.box(0,y+.006,z+s*(depth*.5-.044),w-.42,.012,.07,gold)
  }
  const z0=s*(flat+start),z1=s*(flat+end),posts=Math.ceil((end-start)/2.15)
  for(const x of [-edge,edge]){
   g.beam([x,top-.06,z0],[x,bottom-.06,z1],.18,.28,paint)
   for(const y of [.48,.94])g.beam([x,top+y,z0],[x,bottom+y,z1],.055,.055,grey)
   for(let i=j===0?0:1;i<=posts;i++){
    const t=i/posts
    g.box(x,top+(bottom-top)*t+.42,z0+(z1-z0)*t,.079,1.06,.079,paint)
   }
  }
 }
}
export function viaducts(g,m,word){
 dockEquipment(g,m,word)
 word(m,'crossing','↑     /     F O O T B R I D G E','#192f37','#f3d486',45)
 for(const a of spans){
  const {w,flat,h,x,z,cross,gate}=a
  const paint=paints[a.site]
  const oil=a.site==='tanks',half=w*.5
  g.at(x,0,z,cross?Math.PI/2:0)
  if(!a.shared){
   g.box(0,h-.21,0,w,.42,2*flat,0xafada0,'cement',0,0,0,2,3)
   if(!gate)g.box(0,(h-.42)/2,0,w-.03,h-.42,flat*2,0x838a86,'cement',0,0,0,3,2)
  }
  for(const s of [-1,1]){
   if(gate){
    g.box(0,h/2-.2,s*(flat+gate)/2,w,h-.4,flat-gate,0x878b83,'cement',0,0,0,2,2)
    g.box(s*(half-.15),h-.28,0,.32,.67,2*flat,paint,'plate',0,0,0,3,1)
    g.box(s*(half-.15),h-.58,0,.44,.09,2*flat,dark)
    g.box(s*(half-.17),h-.073,0,.36,.18,2*flat,gold)
    g.box(0,h-.427,s*(gate-1.7),2.3,.054,.28,light,'light')
    for(const k of [-1,1]){
     const u=k*(half-.31)
     g.box(u,h*.48,s*(gate+.3),.63,h*.96,.54,paint)
     g.box(u,.74,s*(gate+.3),.71,1.48,.6,dark)
     for(let j=0;j<3;j++)g.box(u,.34+j*.43,s*(gate+.3),.72,.19,.62,gold)
     g.beam([u,h-1.8,s*gate],[u,h-.59,s*(gate-1.05)],.17,.18,paint)
    }
   }
   serviceSteps(g,a,s,paint)
   if(!oil)g.box(0,h+.014,s*(flat-.1),w-.64,.029,.16,dark,'plate')
   if(gate){
    g.add('plane',s*(half+.019),h-.277,0,3.52,.48,1,white,'crossing',0,s*Math.PI/2)
   }
  }
  onEdges(a,(u,v,width,length,ht)=>{
   g.box(u,h+ht/2,v,width,ht,length,0x989f9a,'cement')
   g.box(u,h+ht-.057,v,width+.047,.114,length+.035,gold)
   g.box(u,h+.132,v,width+.025,.24,length+.03,paint)
   for(const k of [-1,1])g.box(u,h+ht*.46,v+k*(length/2-.12),width+.03,ht*.78,.14,dark)
  })
  g.reset()
 }
}
function dockEquipment(g,m,word){
 const {east,west,half,flights}=dispatch
 g.at((west+east)/2,0,dispatch.z)
 g.box(0,dispatch.h/2,0,east-west,dispatch.h,2*half,0x8f9391,'cement',0,0,0,3,3)
 for(const s of [-1,1]){
  g.box(0,dispatch.h+.01,s*(half-.14),east-west,.02,.19,gold)
  for(const j of [-3,-1,1,3])g.box(j,dispatch.h/2,s*(half-.04),.22,dispatch.h,.14,dark)
 }
 g.reset()
 for(const f of flights){
  g.at(f.x,0,f.z,Math.PI/2)
  serviceSteps(g,f,1,paints.lock)
  g.reset()
 }
 word(m,'dispatch','02   /   FREIGHT CONTROL','#153640','#fff2c5',42)
 word(m,'valves','E   /   VALVES','#773622','#fff2c5',60)
 for(const b of facilities){
  const {kind,x,z,y,w,d,h}=b
  g.at(x,y,z)
  if(kind==='canopy'){
   g.box(0,h/2,0,w,h,d,0x285462,'plate',0,0,0,5,4)
   for(const k of [-1,1]){
    g.box(k*(w/2-.05),.13,0,.16,.17,d,gold)
    g.box(0,.1,k*6.79,w,.18,.1,gold)
    g.box(0,-.29,k*6.1,w-.65,.58,.31,dark)
    g.add('plane',0,.27,k*6.86,5.1,1.1,1,white,'dispatch',0,k<0?Math.PI:0)
    for(const s of [-1,1]){
     g.beam([s*6.8,-2,k*6.1],[s*5,-.32,k*6.1],.26,.23,grey)
     g.box(s*3,-.16,k*4,2.21,.18,.25,light,'light')
    }
   }
   for(let v=-4;v<=4;v+=2)g.box(0,-.08,v,w-.52,.16,.24,grey)
  }else if(kind==='column'){
   g.box(0,h/2,0,w,h,d,0x426269,'plate',0,0,0,1,4)
   g.box(0,.77,0,.61,1.54,.61,dark)
   for(let i=0;i<3;i++)g.box(0,.4+.43*i,0,.63,.21,.63,gold)
  }else if(kind==='booth'){
   cabinWalls(b,(x,y,z,w,h,d)=>g.box(x,y,z,w,h,d,h<.3?grey:0x365961,'plate'))
   g.box(0,h-.25,0,1.13,.04,.17,light,'light')
   g.box(0,.036,0,w-.3,.072,d-.3,dark,'plate')
   g.box(0,1.5,-d/2+.17,1.73,.94,.055,grey)
   g.add('plane',0,1.55,-d/2+.201,1.57,.44,1,white,'dispatch')
   // East-facing service window with sill, mullions and dispatch sign.
   g.box(w/2+.02,1.59,0,.07,1.24,d-.46,0x192b34)
   g.box(w/2+.12,.95,0,.29,.09,d-.26,gold)
   for(const i of [-1,0,1])g.box(w/2+.065,1.59,i,.07,1.31,.065,white)
   g.add('plane',w/2+.03,2.51,0,2.84,.48,1,white,'dispatch',0,Math.PI/2)
   for(const s of [-1,1]){
    g.box(s*.84,1.14,d/2,.08,2.28,.08,grey)
    g.box(-w/2,1.14,s*.84,.08,2.28,.08,grey)
   }
   g.box(0,2.33,d/2,1.76,.1,.08,gold)
   g.box(-w/2,2.33,0,.08,.1,1.76,gold)
  }else if(kind==='manifold'){
   g.box(0,h/2,0,w,h,d,0xa24a32,'plate')
   for(const s of [-1,1]){
    g.add('plane',0,.81,s*.934,1.28,.35,1,white,'valves',0,s<0?Math.PI:0)
    g.box(s*.71,.72,0,.08,1.28,1.72,dark)
    for(let j=0;j<6;j++)g.box(s*.754,.31+j*.16,0,.076,.053,1.53,grey)
   }
   g.box(0,.12,0,w+.07,.24,d+.07,grey)
   g.box(0,1.36,0,w+.07,.12,d+.07,gold)
  }else if(kind==='riser'){
   g.cyl(0,h/2,0,w,h,d,gold)
   for(const v of [.18,1.24])g.cyl(0,v,0,.69,.125,.69,dark)
   g.ball(0,h,0,w,w,w,gold)
  }else g.cyl(0,h/2,0,w,d,w,gold,'flat',Math.PI/2)
 }
 g.reset()
}
