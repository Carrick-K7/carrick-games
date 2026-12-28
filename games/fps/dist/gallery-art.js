import {galleries,upperLevel as H,slab} from './gallery.js?v=2.22.10'

const steel=0x37464b, ink=0x1e2c32, trim=0xeab551,white=0xe5e1cb
export function galleryArt(g,m,word){
 word(m,'stairs','2F   /   GALLERY','#10272c','#ffdb83',54)
 for(const a of galleries){
  const {room,cross}=a,paint=room.coat
  const lamp=room.id===1?0xc5f4ff:0xffdfac
  for(const b of a.landings){
   g.at(b.x,0,b.z)
   g.box(0,H-slab*.5,0,b.w,slab,b.d,0x75858a,'plate',0,0,0,b.w/3,b.d/3)
   const side=b.w<b.d
   g.at(b.x,0,b.z,side?Math.PI/2:0)
   const length=Math.max(b.w,b.d),width=Math.min(b.w,b.d)
   for(const s of [-1,1]){
    const v=(width*.5-.058)*s
    g.box(0,H-.19,v,length,.36,.14,paint)
    g.box(0,H+.006,v,length,.018,.1,trim)
    g.box(0,H-.323,v,length,.06,.19,steel)
   }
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
   g.box(0,b.h-.063,0,w+.025,.112,d+.038,trim)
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
    if(n%3===0){
     g.box(k*1.24,y*.5+.405,z,.166,y+.81,.077,steel)
     g.box(k*1.24,y+.63,z,.175,.072,.086,trim)
    }
   }
   for(const side of [-1,1]){
    const x=side*1.24
    g.beam([x,.887,0],[x,H+.887,6],.105,.093,trim)
    g.beam([x,.095,0],[x,H+.095,6],.105,.117,ink)
    for(let j=0;j<3;j++){
     const z=-.55-j*.46
     g.beam([0,.053,z],[side*.61,.053,z-.3],.092,.034,trim)
    }
   }
   g.box(0,2.83,.3,2.45,.64,.105,ink)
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
