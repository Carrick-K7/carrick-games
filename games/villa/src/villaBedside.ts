import type * as THREE from 'three';
import { loft,rectRing,turn } from './villaFurnitureForms.js';
import { along } from './villaCabinetmaker.js';
import { bail,bowedLeaf,inlay,frontAt } from './villaBowFront.js';
import { VILLA_STAND_FEET as standFeet,VILLA_BEDROOM_LAYOUT as rooms } from './villaBedroomLayout.js';
import type { PieceSink } from './villaBedRail.js';
import type { Side } from './villaBowerProfile.js';

export const bedside=(room:Side,sign:number)=>({x:sign*(rooms[room].bed.width*.5+.55),z:1.27});

type Stock='oak'|'walnut';

/** Two deep, bent drawers. Feet sit on the same measured pile as the bed.
 * The cupboard stays within its existing 720 × 650 mm footprint. -Z
 * faces the foot of the bed. The lamp has its own switch and geometry. */
export function bedsidePair(room:Side,fine:boolean,place:PieceSink){
  const guest=room==='guest',sole=guest?.027:.026;
  const round=fine?12:4,rings=fine?64:24;
  const leaf:Stock=guest?'oak':'walnut',rim:Stock=guest?'walnut':'oak';
  for(const sign of [-1,1]){
    const frame=bedside(room,sign);
    let seed=guest?.66:.19;
    const send:PieceSink=(tone,g,label)=>place(tone,g.translate(frame.x,0,frame.z),'case-'+label);
    const lumber=(tone:Stock,tag:string,g:THREE.BufferGeometry,direction:'x'|'y'|'z')=>
      send(tone,along(g,direction,seed+=.217),tag);
    function plank(tone:Stock,key:string,x:number,y:number,z:number,w:number,h:number,d:number,
                   grain:'x'|'y'|'z'){
      const cap=Math.min(w,h,d)*.086;
      const shaped=loft([
        rectRing(w-cap,d-cap,.0028,-h/2,0,0,round),
        rectRing(w,d,.003,-h/2+cap*.72,0,0,round),
        rectRing(w,d,.003,h/2-cap*.62,0,0,round),
        rectRing(w-cap,d-cap,.0028,h/2,0,0,round)
      ]);
      lumber(tone,key,shaped.translate(x,y,z),grain);
    }
    for(const sx of [-1,1]){
      const x=sx*standFeet.x;
      for(const sz of [-1,1]){
        const z=sz*standFeet.z;
        send('felt',turn([[0,0],[.024,0],[.025,.0007],[.025,.0037],[0,.0037]],rings)
          .translate(x,sole,z),'pad');
        send('brass',turn([[0,.0037],[.024,.0037],[.026,.0047],[.026,.008],[.024,.009],
          [.026,.011],[.026,.015],[.027,.0165],[.027,.0185],[.021,.0185],[0,.0185]],rings)
          .translate(x,sole,z),'foot');
        lumber(leaf,'toe',turn([[0,sole+.0185],[.024,sole+.0185],[.0248,sole+.020],
          [.0257,.057],[.0295,.085],[.036,.108],[.038,.112],[.038,.121],[0,.121]],rings).translate(x,0,z),'y');
      }
      plank(rim,'side',sx*.331,.3505,.013,.036,.407,.586,'y');
      for(const y of [.1505,.3445])plank('walnut','bearer',sx*.285,y,.005,.036,.013,.474,'z');
    }
    plank(leaf,'skirt',0,.134,.002,.698,.026,.581,'x');
    plank(leaf,'back',0,.35,.294,.626,.406,.024,'x');
    plank(rim,'lintel',0,.5455,.011,.665,.017,.549,'x');
    plank(leaf,'shadow',0,.342,-.244,.626,.390,.006,'y');
    for(const mid of [.249,.443]){
      const ledge=mid-.086;
      plank('oak','box',0,ledge,.014,.577,.012,.494,'x');
      for(const sx of [-1,1])plank('oak','joint',sx*.296,mid-.009,.009,.015,.165,.49,'z');
      plank('oak','tail',0,mid-.009,.266,.577,.165,.014,'x');
      send(leaf,bowedLeaf(fine,mid,guest).translate(0,mid,0),'leaf');
      send('brass',inlay(fine).translate(0,mid,0),'reveal');
      for(const sx of [-1,1]){
        const x=sx*.087;
        const button=turn([[0,-.001],[.012,-.001],[.0136,0],[.0138,.0018],[.0133,.0025],
          [.0094,.003],[.0093,.0037],[.008,.0047],[.0078,.0088],[.007,.0098],[0,.0098]],rings);
        send('brass',button.rotateX(-Math.PI/2).translate(x,mid,-frontAt(x)),'socket');
      }
      send('brass',bail(fine).translate(0,mid,0),'bail');
    }
    // A frame of warm end grain under a convex lip. The brass line is
    // below the shoulder, so the worktop remains an unbroken bearing.
    function band(profile:number[][]){
      return loft(profile.map(([y,trim])=>rectRing(.72-2*trim,.65-2*trim,.036-trim,y,0,0,round)));
    }
    lumber(leaf,'register',band([[.554,.019],[.557,.015],[.561,.012]]),'x');
    send('brass',band([[.561,.0118],[.5614,.0113],[.5633,.0113],[.5639,.0118]]),'string');
    lumber(rim,'table',band([[.5639,.012],[.568,.007],[.572,.006],[.574,.003],[.579,.0007],
      [.583,0],[.596,0],[.598,.00054],[.59946,.002],[.6,.004]]),'x');
    if(sign===(guest?-1:1)){
      const base=turn([[0,0],[.053,0],[.055,.0008],[.055,.004],[.054,.0049],
        [.048,.0057],[.046,.0037],[0,.0037]],rings);
      lumber(leaf,'coaster',base.translate(-sign*.219,.6,-.188),'x');
      send('brass',turn([[.050,.0052],[.051,.0052],[.051,.0059],[.050,.006],[.050,.0052]],rings)
        .translate(-sign*.219,.6,-.188),'coaster-rim');
    }else{
      const s=-sign*.196;
      lumber(leaf,'dish',turn([[0,0],[.061,0],[.067,.001],[.076,.005],[.081,.014],
        [.083,.021],[.082,.023],[.077,.023],[.074,.018],[.067,.0095],[.052,.006],[0,.006]],rings)
        .translate(s,.600,-.167),'x');
      send('brass',turn([[.078,.022],[.082,.022],[.082,.0235],[.081,.024],[.079,.024],
        [.078,.0235],[.078,.022]],rings).translate(s,.600,-.167),'lip');
      for(const dir of [-1,1]){
        const loop=turn([[.0092,0],[.0108,0],[.0112,.0005],[.0113,.0028],[.011,.0033],
          [.0092,.0033],[.0089,.0028],[.0089,.0005],[.0092,0]],rings);
        send('brass',loop.translate(s+dir*.015,.606,-.169+.0038*dir),'band');
      }
    }
  }
}
