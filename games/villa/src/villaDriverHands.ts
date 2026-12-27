import * as THREE from 'three';
import { knittedSleeve, reachFrom, seatOnGrip, wrapFingers } from './villaGrasp.js';
import type { VillaRoadVehicle } from './villaFleet.js';

const radii={ car:.174, pickup:.183, suv:.19, cabriolet:.163, roadster:.169 };
export type Occupancy = {
  seated?:string|null;
  roadTour?:{active:boolean};
  park?:Partial<Record<VillaRoadVehicle,{active:boolean}>>;
};

function steeringGrip(id:VillaRoadVehicle, side:number, rotor:THREE.Object3D) {
  const rad=radii[id], yoke=id==='roadster', angle=.51;
  const {model,wrist}=wrapFingers(23);
  const height=.055;
  const xAt=(y:number)=>yoke
    ? .131+.038*Math.sin(Math.PI*THREE.MathUtils.clamp((.112-y)/.225,0,1))
    : Math.sqrt(Math.max(.001,rad*rad-y*y));
  const at=yoke?height:rad*Math.sin(angle);
  const tangent=(y:number)=>Math.atan((xAt(y-.0001)-xAt(y+.0001))/.0002);
  const start=tangent(at), offset=xAt(at);
  seatOnGrip(model,h=>{
    if(yoke)return [.0224,.0224,.0224,0];
    const width=id==='pickup'?.022:id==='car'?.019:.021;
    const a=angle+h/rad;
    const thumb=Math.exp(-(((Math.cos(a)-.94)/.18)**2)-(((Math.sin(a)-.30)/.38)**2));
    return [width+.00035, width+.012*thumb+.00035, .0224+.006*thumb, -.003*thumb];
  }, h=>{
    const y=at+h*Math.cos(start);
    return [(xAt(y)-offset+h*Math.sin(start))*Math.cos(start),tangent(y)-start];
  });
  const label=side===1?'left':'right';
  const hand=model.mesh('driver/'+id+'/'+label);
  hand.position.set(side*offset,at,0);
  hand.rotation.z=side*start;
  hand.scale.x=side;
  hand.updateMatrix();
  wrist.applyMatrix4(hand.matrix);
  const sleeve=knittedSleeve('driver/'+id+'/'+label+'-sleeve',rotor);
  const grasp=new THREE.Group();
  grasp.add(hand,sleeve);
  return {grasp,hand,sleeve,wrist,side};
}

// The forearms return to the seat frame, including on full opposite lock.
// The wheel, both wrists and the dashboard share the same suspension parent.
export function steeringHands(rotor:THREE.Object3D, id:VillaRoadVehicle) {
  let pair: ReturnType<typeof steeringGrip>[]|undefined;
  const elbow=new THREE.Vector3();
  let active=false, previous=Number.NaN;
  return (state:Occupancy,angle:number) => {
    const held=state.seated===id && !state.roadTour?.active && !state.park?.[id]?.active;
    if(active===held && (!held || angle===previous))return false;
    if(!pair) {
      pair=[steeringGrip(id,1,rotor),steeringGrip(id,-1,rotor)];
      for(const h of pair)rotor.add(h.grasp);
    }
    active=held;
    previous=angle;
    for (const {grasp,hand,sleeve,wrist,side} of pair) {
      hand.visible=sleeve.visible=active;
      if(active) {
        // Push-pull on continuous rims. The leading hand moves the wheel
        // while the other slides down to feed the next short stroke.
        // Both hands stay attached to the open yoke through its full travel.
        const phase=angle*3.28;
        const heldAngle=id==='roadster'?angle:.281*Math.sin(phase)-side*.108*(1-Math.cos(phase));
        grasp.rotation.z=heldAngle-angle;
        const crossing=THREE.MathUtils.smoothstep(Math.abs(heldAngle),.9,2);
        const raised=side*Math.sign(angle)*crossing;
        const x=side*.23, y=-.22+.085*raised;
        const c=Math.cos(heldAngle), s=Math.sin(heldAngle);
        elbow.set(c*x+s*y,c*y-s*x,-.34+.06*raised);
        reachFrom(sleeve,wrist,elbow);
      }
    }
    return true;
  };
}
