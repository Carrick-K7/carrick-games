import * as THREE from 'three';
import { AirportStock } from './villaAirportStock.js';
import { VILLA_AIRFIELD } from './villaAirfieldLayout.js';

/** The old terminal faced the apron. Now that the player can actually arrive
 * on its land side, finish that same building's street elevation and threshold.
 * Nothing added to the open countryside. The doors aren't a new interior. */
export function addVillaLandsideEntrance(b:AirportStock) {
  const {terminal:t,pavementY:y,benchY}=VILLA_AIRFIELD,face=t.z+t.depth/2;
  const bronze=0x697e79, reveal=0x354748,glass=0x537582,cap=0xc3cabe,ivory=0xf0e3c5;
  b.at(t.x,y,face,0,()=>{
    // Extend only up to the top of the actual drop-off walk (its nearest edge
    // is z=63.57). The concrete already beyond that belongs to the road.
    b.box(0,benchY-y+.055,.19,17.9,.116,.39,0xb7b7a6);
    b.box(0,-.023,.015,25.0,.133,.12,0xa6aa9c);
    b.box(0,1.485,.025,17.45,2.96,.12,reveal);
    for(let i=-4;i<=4;i++){
      const x=i*1.89,centre=i===0,dark=i%3===0?0x4b6872:glass;
      b.box(x,1.36,.109,1.82,2.55,.090,centre?0x344e56:dark);
      b.box(x,2.803,.108,1.82,.238,.095,0x8399a0);
      if(!centre){b.box(x,.423,.160,1.82,.47,.060,bronze);b.box(x,1.34,.162,1.82,.040,.032,cap);}
      b.box(x-.92,1.47,.159,.055,2.89,.095,cap);
    }
    for(const side of [-1,1]){
      b.box(side*.457,1.30,.166,.871,2.46,.08,glass);
      b.box(side*.035,1.30,.223,.041,2.48,.047,cap);
      b.rod([side*.148,.97,.293],[side*.148,1.48,.293],.024,ivory,8);
      for(const h of [.99,1.46])b.rod([side*.148,h,.221],[side*.148,h,.289],.019,bronze,6);
    }
    // A cantilever keeps the actual swept passenger/vehicle space clear; the
    // tapered brackets and shadows have depth without placing columns in lanes.
    b.box(0,3.05,1.36,17.95,.16,2.72,bronze,[-.032,0,0]);
    b.box(0,3.10,2.71,18.06,.196,.152,cap);
    for(const x of [-8.3,-4.7,4.7,8.3])b.rod([x,2.39,.22],[x,3.00,2.46],.073,bronze,6,.046);
    for(const x of [-6.8,-2.7,2.7,6.8])b.box(x,2.976,1.77,.67,.025,.20,ivory);
    // A restrained airline wayfinding panel on the terminal itself, with
    // original stroke lettering and an aircraft silhouette cut from metal.
    const z=2.862;b.box(0,3.47,2.735,6.32,.73,.19,0x314f52);b.box(0,3.838,2.835,6.31,.026,.029,cap);
    const verts:number[]=[],stroke=(ax:number,ay:number,bx:number,by:number,r:number)=>{const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy),nx=-dy*r/len,ny=dx*r/len;
      const p=[ax+nx,ay+ny,z],q=[ax-nx,ay-ny,z],u=[bx+nx,by+ny,z],v=[bx-nx,by-ny,z];verts.push(...p,...q,...u,...q,...v,...u);};
    const paths:Record<string,number[][]>={T:[[0,1,1,1],[.5,1,.5,0]],E:[[1,1,0,1,0,0,1,0],[0,.50,.79,.50]],R:[[0,0,0,1,.67,1,.96,.80,.96,.62,.71,.49,0,.49],[.44,.49,1,0]],M:[[0,0,0,1,.5,.33,1,1,1,0]],I:[[.12,1,.88,1],[.5,1,.5,0],[.12,0,.88,0]],N:[[0,0,0,1,1,0,1,1]],A:[[0,0,.44,1,.56,1,1,0],[.19,.35,.82,.35]],L:[[0,1,0,0,1,0]]};
    [...'TERMINAL'].forEach((ch,i)=>{for(const path of paths[ch]!)for(let j=2;j<path.length;j+=2){const x=-1.59+i*.56,base=3.31;stroke(x+path[j-2]!*.34,base+path[j-1]!*.42,x+path[j]!*.34,base+path[j+1]!*.42,.019);}});
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.computeVertexNormals();b.put(g,ivory);
    const symbol=[[0,.29],[.041,.21],[.051,.079],[.254,-.076],[.246,-.12],[.042,-.041],[.028,-.163],[.114,-.234],[.105,-.257],[0,-.213],[-.105,-.257],[-.114,-.234],[-.028,-.163],[-.042,-.041],[-.246,-.12],[-.254,-.076],[-.051,.079],[-.041,.21]].map(([a,h])=>new THREE.Vector2(a!,h!));
    b.put(new THREE.ShapeGeometry(new THREE.Shape(symbol)),0xe5bd76,[-2.36,3.54,z]);
  });
}
