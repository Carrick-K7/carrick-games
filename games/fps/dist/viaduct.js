import {spans,onEdges,facilities} from './elevation.js?v=2.11.0'
const dark=0x24343d,grey=0x677474,gold=0xeeb552,white=0xe8e4cd,light=0xffedb6
const paints=[0x357b84,0x285665,0xac532e,0x4b616d,0x883d29,0x336773,0x883d29]
// A compact stair core with one metre of level landing on taller crossings.
// Render actual treads. Physics follows the continuous stair envelope.
export function serviceSteps(g,a,s,paint){
 const {flat,run,h,landing,stairWidth:w=a.w}=a,edge=w/2-.12
 const floor=a.floor??(d=>h*(1-d/run))
 const flights=landing?[0,landing,landing+1,run]:[0,run]
 for(let j=1;j<flights.length;j++){
  const start=flights[j-1],end=flights[j],top=floor(start),bottom=floor(end)
  const count=Math.max(1,Math.round((top-bottom)/.165)),depth=(end-start)/count
  for(let i=0;i<count;i++){
   const y=top-(top-bottom)*i/count,z=s*(flat+start+(i+.5)*depth)
   g.box(0,y/2,z,w,y,depth,i%2?0x929591:0x9b9e98,'cement')
   if(i===0||i===count-1)g.box(0,y+.006,z+s*(depth*.5-.044),w-.42,.012,.07,gold)
  }
  const z0=s*(flat+start),z1=s*(flat+end),posts=Math.ceil((end-start)/2.15)
  for(const x of [-edge,edge]){
   g.beam([x,top-.06,z0],[x,bottom-.06,z1],.18,.28,paint)
   for(const y of [.48,.94])g.beam([x,top+y,z0],[x,bottom+y,z1],.055,.055,grey)
   for(let i=j===1?0:1;i<=posts;i++){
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
  const {w,flat,h,x,z,cross,gate,index}=a
  const paint=paints[index]
  const oil=a.site==='tanks',half=w*.5
  g.at(x,0,z,cross?Math.PI/2:0)
  if(index!==6){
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
   g.box(0,1.21,0,w,2.42,d,0xb1ac96,'cement',0,0,0,2,1)
   g.box(0,3.91,0,w,2.98,d,0x2b6673,'plate',0,0,0,3,1)
   g.box(0,5.29,0,w+.42,.26,d+.38,grey)
   for(const s of [-1,1]){
    g.box(0,3.65,s*4.02,1.71,1.45,.06,0x203435)
    g.box(s*1.13,3.9,0,.08,1.36,7.44,0x162b34)
    for(let i=-3;i<=3;i++)g.box(s*1.19,3.9,i,.1,1.48,.08,white)
    g.box(s*1.22,3.12,0,.18,.095,7.65,gold)
   }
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
