import * as THREE from 'three';
import { villaTerrainGroundHeight } from './villaEstateLayout.js';
import { registerVillaAirportContact } from './villaMotorFinish.js';
import { AirportStock } from './villaAirportStock.js';
import { VILLA_APRON_CAR_PARK,VILLA_APRON_CAR_PARK_NORTH,VILLA_APRON_CAR_PARK_MID } from './villaAirfieldLayout.js';
import { villaApproachCapPoint, villaAirportRoadbedHeight } from './villaAirportApproachLayout.js';

export function addVillaAirportApproach(parent:THREE.Object3D){
  const root=new THREE.Group();root.name='villa-airport-approach';parent.add(root);
  const b=new AirportStock(root,'estate / east drive',new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9}));
  const asphalt=0x777972,kerb=0xddd0b8;
  // The south avenue extends the open south spur.
  b.sheet(10,30,(u,v)=>{
    const x=7.9+12.2*u,z=150+30*v;
    return [x,villaTerrainGroundHeight(x,z)+.022,z];
  },asphalt,[0,1,0]);

  b.box(45.5,.006,9,33,.024,14,asphalt);
  b.sheet(52,1,(u,v)=>{
    const x=62+u*52;return [x,.015+villaAirportRoadbedHeight(x,13,()=>0),10+6*v];
  },asphalt,[0,1,0]);
  b.box(106,.002,19,18,.096,14,asphalt);
  b.fan([114,.057,22],Array.from({length:72},(_,i)=>{
    const p=villaApproachCapPoint(i/72);return [p.x,.057,p.z];
  }),asphalt,[0,1,0]);
  for(let i=0;i<72;i++){
    const p=villaApproachCapPoint(i/72,11.74),q=villaApproachCapPoint((i+1)/72,11.74);
    if(p.x>=114||p.z>26)b.rod([p.x,.07,p.z],[q.x,.07,q.z],.06,kerb);
  }
  for(const p of [VILLA_APRON_CAR_PARK,VILLA_APRON_CAR_PARK_MID,VILLA_APRON_CAR_PARK_NORTH]){
    b.box(p.minX+4,-.01,6.51,8,.11,7.02,0x89897d);
    for(const a of p.bays)b.box(a.minX,.054,6.4,.09,.012,5.6,kerb);
  }
  for(let x=67;x<92;x+=6)for(const z of [9.6,16.4]){
    b.box(x,.38,z,.17,.73,.17,0x394d46);b.box(x,.695,z,.19,.084,.19,0xffdd9d);
  }
  registerVillaAirportContact(parent, b.finish());
  return root;
}
