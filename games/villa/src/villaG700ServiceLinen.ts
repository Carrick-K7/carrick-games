import { type CabinBatch, type CabinShop, type P3, ellipseInPlan, mix, palette as C, plan, trimPlate } from './villaExecutiveCabinStock.js';
import { G700_QUILT } from './villaG700Quilt.js';

const up:P3=[0,1,0],center=-.575,fern=0x416d67,silk=0xf9ecd9,cord=0xd8bc8f;
const end=4.389;

/** Bias-cut piped cases. The upper and lower faces bulge away from the
 * same seam, so the cushion can lean back into the upholstered head rail. */
function pillow(b:CabinBatch,x:number,y:number,z:number,width:number,height:number,depth:number,
  slope:number,tint:number,thread:number){
  const ring=(h:number,k:number)=>plan(x,y+h*height,z,width*k,depth*k,Math.min(width,depth)*k*.21)
    .map(([px,py,pz]):P3=>[px,py-(pz-z)*slope+.004*Math.sin(24*px+16*pz),pz]);
  const seam=ring(0,1);
  b.loft([ring(-.56,.61),ring(-.33,.91),seam,ring(.33,.9),ring(.55,.54),ring(.57,.28)],
    tint,up,true,true,[.71,.85,.97,1,1,.96]);
  b.tube([...seam,seam[0]],.0026,thread,5);
}

function duvet(b:CabinBatch,down:boolean){
  const front=(u:number)=>down?2.934+.342*u*u*u:2.577+.018*Math.sin(7*u);
  const quilt=(u:number,v:number):P3=>{
    const x=center+(u-.5)*1.006,z=mix(front(u),end,v);
    const puff=Math.sin(u*5*Math.PI)**2*Math.sin(v*6*Math.PI)**2;
    const corner=Math.max(0,1-6*Math.min(u,v,1-u,1-v));
    const crease=.003*Math.sin(z*23+x*38)+.002*Math.cos(13*x-25*z);
    return [x,.662+.017*puff-.025*corner**2+crease,z];
  };
  // The same baffles follow the swept-back corner at turndown. Bake only
  // the local falloff into the cloth, so cabin lighting still acts on it.
  b.patch(20,24,quilt,down?silk:0xead9bd,up,(u,v)=>
    .24 + G700_QUILT[Math.round(v*24)*21+Math.round(u*20)] / 232);
  // Wrapped edges are continuous with the stitched field; its right side
  // stays clear of the centre walk even at the widest part of the roll.
  for(const side of [-1,1])b.patch(24,3,(v,w)=>{
    const [x,y,z]=quilt(side>0?1:0,v);
    return [x+side*(.021*w+.006*Math.sin(w*Math.PI)),mix(y,.48+.009*Math.sin(7*z),w),z];
  },C.ivory,[side,0,0],(u,v)=>1-.25*v+.07*Math.cos(30*u));
  for(const foot of [false,true])b.patch(20,2,(u,w)=>{
    const [x,y,z]=quilt(u,foot?1:0);
    return [x+.042*(u-.5)*w,mix(y,foot?.485:.606,w),z];
  },C.ivory,[0,0,foot?1:-1],(_,v)=>1-.24*v);
  // The top sheet rolls across the foot of the pillows for day, and
  // sweeps down the entry corner as the bed is opened in the evening.
  const fold=(u:number,v:number):P3=>{
    const [x,y,z]=quilt(u,v*.114);
    return [x,y+.016+.021*Math.sin(Math.PI*v),z];
  };
  b.patch(20,5,fold,silk,up,(_,v)=>.86+.14*Math.sin(Math.PI*v));
  for(const edge of [0,1])b.patch(20,1,(u,v)=>{
    const [x,y,z]=fold(u,edge);
    return [x,y-.017*v,z];
  },C.chalk,[0,0,edge?1:-1]);
  b.tube(Array.from({length:21},(_,i)=>fold(i/20,1)),.0038,down?fern:cord,5);
  if(down){
    // A second visible seam follows the turned-back corner.
    b.tube(Array.from({length:21},(_,i)=>fold(i/20,.8)),.0028,cord,5);
  }
}

/** Heavy woven runner carried over both bed edges. The vertical run is
 * cut separately so it hangs down instead of disappearing into the base. */
function runner(b:CabinBatch){
  const weave=(u:number,v:number):P3=>{
    const k=u*2-1,fall=Math.max(0,(Math.abs(k)-.91)/.09);
    const roll=Math.min(1,Math.max(0,(Math.abs(k)-.57)/.35));
    return [center+.522*Math.max(-1,Math.min(1,k/.91)),.7-.146*fall-.047*roll**2+
      .006*Math.cos(11*Math.PI*u+1.2*v)+.004*Math.sin(18*v+7*u),3.78+.392*v+.014*Math.sin(6*u)];
  };
  b.patch(24,12,weave,fern,up,(u,v)=>.82+.09*Math.sin(33*u+2*v)+.084*Math.cos(12*Math.PI*v));
  for(const offset of [.067,.113,.839,.913]){
    b.patch(24,1,(u,v)=>{
      const [x,y,z]=weave(u,offset+.019*v);
      return [x+.002*(u-.5),y+.002,z];
    },offset<.1||offset>.9?cord:0x89a594,up);
  }
  for(const v of [0,1]){
    b.patch(24,1,(u,w)=>{
      const [x,y,z]=weave(u,v);
      return [x,y-.043*w,z+.005*(1-2*v)*w];
    },0x345852,[0,0,v?1:-1]);
    b.tube(Array.from({length:25},(_,i)=>weave(i/24,v)),.004,0x365953,5);
  }
}

export function fitServiceLinen({soft:b,satin:w,light}:CabinShop){
  // The upholstered wall stays below the real window on the port side.
  trimPlate(w,center,.731,2.072,1.038,.67,.094,.032,C.walnut);
  for(let i=0;i<6;i++)trimPlate(b,center+(i-2.5)*.164,.80,2.129,.158,.47,.08,.029,
    i===0||i===5?0x81573e:0x956949);
  w.box(center,1.048,2.122,.998,.009,.012,C.champagne);
  w.box(center,.112,3.29,1.016,.01,2.248,C.edge);
  // Recessed bedside spots, each turned from a single escutcheon.
  for(const x of [-.952,-.193]){
    w.tube([[x,1,2.126],[x,1,2.183],[x,.995,2.209]],.022,C.champagne,12);
    w.tube([[x,1.012,2.202],[x,.956,2.229]],.03,C.root,12);
    light.part('turn-lamp',()=>light.face(ellipseInPlan(x,.951,2.229,.043,.041,14),C.pool,[0,-1,0]));
  }
  light.part('turn-lamp',()=>{
    light.box(center,1.061,2.117,1.005,.009,.021,0xffc58a);
    light.box(-.065,.077,3.29,.014,.011,2.038,0xffb275);
  });
  for(const down of [false,true])b.part(down?'turn-open':'turn-made',()=>{
    duvet(b,down);
    for(const side of [-1,1])pillow(b,center+.236*side,down?.662:.719,down?2.447:2.395,.461,
      down?.126:.18,down?.512:.354,down?.078:.57,down?silk:0xf2e4cf,down?cord:C.thread);
    if(!down){
      pillow(b,center,.742,2.634,.605,.176,.177,.306,fern,cord);
      for(const side of [-1,1]){
        const x=center+side*.192;
        b.tube([[x,.785,2.579],[x,.835,2.63],[x,.793,2.708],[x,.717,2.727]],.004,C.champagne,6);
      }
    }
  });
  runner(b);
}
