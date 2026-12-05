import type { AirportStock } from './villaAirportStock.js';
import type { P3 } from './villaVehicleSections.js';
import { VILLA_EXECUTIVE_APRON as a, VILLA_EXECUTIVE_WALK_PANELS as panels } from './villaExecutiveApron.js';
import { EXECUTIVE_TAXI_HOME, EXECUTIVE_TAXI_OUT } from './villaExecutiveFlightProfile.js';

/** All civil work is baked into the EXISTING opaque terminal batch. The jet,
 * its door and its bearings are a separate, persistent moving aircraft. */
export function addVillaExecutiveApron(b: AirportStock) {
  const { pad, neck, chamferX, chamferZ, stand, pavementY: y } = a;
  const limestone = 0xc8c3ae, seam = 0x9c9b90, amber = 0xd3a855, cream = 0xf0e4bf, teal = 0x427875;
  function panel(x0: number, x1: number, z0: number, z1: number, level: number, tint: number) {
    b.sheet(1, 1, (u,v) => [x0+(x1-x0)*u,level,z0+(z1-z0)*v], tint, [0,1,0]);
  }
  function stroke(x: number, z: number, xx: number, zz: number, width: number, h: number, tint: number) {
    const dx = xx-x, dz = zz-z, k = width / Math.hypot(dx,dz);
    b.sheet(1,1,(u,v) => [x+u*dx-(v-.5)*dz*k,h,z+u*dz+(v-.5)*dx*k],tint,[0,1,0]);
  }
  const corners = [[pad.minX+chamferX,pad.minZ],[pad.maxX,pad.minZ],[pad.maxX,pad.maxZ],[pad.minX,pad.maxZ],[pad.minX,pad.minZ+chamferZ]];
  const top = corners.map(([x,z]):P3 => [x,y,z]), centre = { x:(pad.minX+pad.maxX)/2,z:(pad.minZ+pad.maxZ)/2 };
  // A battered gravel shoulder below the new slab meets the original earth.
  // No flattening the valley or draping a paper rectangle over the grass.
  const toe = corners.map(([x,z]):P3 => [x+Math.sign(x-centre.x)*1.05,.13,z+Math.sign(z-centre.z)*1.05]);
  b.loft([toe, top.map(([x,,z]) => [x,y-.035,z]),top],seam,[0,1,0],false,false);
  b.fan([centre.x,y,centre.z],top,limestone,[0,1,0]);
  panel(neck.minX,neck.maxX,neck.minZ,neck.maxZ,y-.009,0x8e9188);
  for(let z=pad.minZ+6;z<pad.maxZ;z+=6){const west=pad.minX+chamferX*Math.max(0,1-(z-pad.minZ)/chamferZ);panel(west+.05,pad.maxX-.05,z-.015,z+.015,y+.004,seam);}
  for(let x=pad.minX+6;x<pad.maxX;x+=6){const north=pad.minZ+chamferZ*Math.max(0,1-(x-pad.minX)/chamferX);panel(x-.015,x+.015,north+.05,pad.maxZ-.05,y+.004,seam);}
  for(const [i,track] of [EXECUTIVE_TAXI_OUT,EXECUTIVE_TAXI_HOME].entries()){
    for(let j=1;j<track.length;j++){
      const from=track[j-1],to=track[j]; if (Math.max(from.z,to.z)<neck.minZ) continue;
      const z0=Math.max(neck.minZ,from.z),z1=Math.max(neck.minZ,to.z);
      if (Math.hypot(from.x-to.x,z0-z1)>.01)stroke(from.x,z0,to.x,z1,.15,y+.014+i*.003,amber);
    }
  }
  for(const side of [-1,1]){
    stroke(stand.x-8,stand.z+side*12,stand.x+4,stand.z+side*12,.15,y+.014,cream);
    stroke(stand.x-8,stand.z+side*12,stand.x-8,stand.z+side*10,.15,y+.016,cream);
  }
  stroke(stand.x,stand.z-1.25,stand.x,stand.z+1.25,.20,y+.022,amber);
  // A continuous pale edged, blue-green pedestrian ribbon bends away from
  // the drop-off, not across the runway. A discrete direction motif repeats
  // along the actual path instead of floating above the airframe.
  const walkY=y+.023;
  for(const [i,r] of panels.entries()) {
    panel(r.minX,r.maxX,r.minZ,r.maxZ,walkY,cream);
    const m=.145;panel(r.minX+(i?m:0),r.maxX-m,r.minZ+(i?0:m),r.maxZ-(i?m:0),walkY+.002,teal);
  }
  const x=a.boarding.x;
  for(let z=83;z<a.boarding.z-3;z+=12){
    for(const side of [-1,1])stroke(x+side*.31,z-.21,x,z+.16,.078,walkY+.006,cream);
    panel(x-1.04,x+1.04,z+4,z+4.035,walkY+.004,0x528582);
  }
  // Double-sided enamel stand number & arrow, clear of both the road and the
  // pedestrian shoulder. The remaining airside furnishings are flush paint.
  b.at(1023.4,y,78.55,-Math.PI/2,()=>{
    for(const u of [-.68,.68])b.box(u,.76,0,.065,1.52,.065,0x778780);
    b.box(0,1.43,0,2.07,.73,.105,0x294e50);
    for(const face of [-1,1]){
      const f=face*.061;
      const bar=(x:number,h:number,w:number,d:number,rot=0)=>b.box(face*x,h,f,w,d,.010,cream,[0,0,face*rot]);
      for(const h of [1.64,1.22]){bar(-.65,h,.24,.040);bar(-.23,h,.24,.040);}
      for(const v of [-.76,-.54])bar(v,1.43,.037,.42);
      bar(-.12,1.535,.037,.19);bar(-.23,1.435,.24,.040);bar(-.34,1.32,.037,.20);
      bar(.44,1.43,.59,.052);bar(.66,1.51,.27,.056,-.66);bar(.66,1.35,.27,.056,.66);
    }
  });
}
