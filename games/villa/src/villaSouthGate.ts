import * as THREE from 'three';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { villaTerrainGroundHeight } from './villaEstateLayout.js';
import { buildSouthLodge } from './villaGateStone.js';
import { villaPathCircuit } from './villaPathLights.js';
import { buildGateLeaf, gatePlaques } from './villaGateIronwork.js';
import { VILLA_SOUTH_GATE as G, registerVillaPoweredGateLeaf } from './villaSouthGateLayout.js';
import type { VillaCollider } from './villaWorld.js';

type Traveller={x:number;z:number;speed?:number};
interface RoadUsers {driving?:Traveller;pickup?:Traveller;suv?:Traveller;roadster?:Traveller;cabriolet?:Traveller;scooter?:Traveller}
const stroke=G.clearHalf+.19, travelSeconds=2.35, dwellSeconds=2.4;
const ease=(v:number)=>v*v*(3-2*v);
const detect=(p:Traveller|undefined,vehicle:boolean)=>{
  if(!p)return false;
  const dx=Math.abs(p.x-G.x),dz=Math.abs(p.z-G.z);
  // Photoelectric loops on both approaches give a slow approaching vehicle
  // enough time to clear the whole span. Also watch the throat and both
  // pockets: no close command into a stopped pickup, cyclist or pedestrian.
  if(dz<5.2&&dx<13.0)return true;
  return dx<(vehicle?8.4:7.0) && dz<(vehicle?20+Math.min(28,Math.abs(p.speed??0)*1.7):8.8);
};
export function createVillaSouthGate(parent:THREE.Object3D,stoneMap?:THREE.Texture){
  const root=new THREE.Group();root.name='villa-south-gate';parent.add(root);
  const datum=villaTerrainGroundHeight(G.x,G.z);root.position.set(G.x,datum,G.z);
  const ashlar=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.88,map:stoneMap??null});ashlar.name='gate / dressed limestone';
  const iron=villaMaterial(0x2e4643,.51,.28),bronze=villaMaterial(0xca9a57,.40,.55),enamel=villaMaterial(0x385354,.53,.18);
  iron.name='gate / patinated metal';bronze.name='gate / chased bronze';enamel.name='gate / fired green panels';
  const opal=new THREE.MeshStandardMaterial({color:0xf4dfb2,emissive:0xe9b36e,emissiveIntensity:.05,roughness:.55});opal.name='gate / lantern opal';
  const fixed=new VillaModelBuilder(root,'gate/masonry-and-fittings'), stock={iron,bronze,enamel};
  buildSouthLodge(fixed,ashlar,iron,bronze,opal,x=>villaTerrainGroundHeight(G.x+x,G.z)-datum);
  gatePlaques(fixed,stock);
  // Shallow, nose-safe steel channels are recessed in the asphalt. The wheel
  // rolls on the narrow capped rail; no raised threshold across the road.
  // Bed both halves on one straight, graded sill. Crown-to-verge crossfall
  // here is ~1.25%; a level guide would float at one post and disappear at
  // the other. Both rollers and their moving wings follow this same axis.
  const slope=(villaTerrainGroundHeight(G.x+5,G.z)-villaTerrainGroundHeight(G.x-5,G.z))/10;
  const angle=Math.atan(slope),cos=Math.cos(angle),lift=.066-.084*cos;
  fixed.geometry(new THREE.BoxGeometry(25.9/cos,.010,.161),iron,[0,.060,0],[0,0,angle]);
  fixed.geometry(new THREE.BoxGeometry(25.9/cos,.009,.033),bronze,[0,.0615,0],[0,0,angle]);
  fixed.finish();
  // These are stable WORLD-space objects: Villa caches them into each vehicle's
  // obstacle set on construction. Move the same two AABBs as the leaves move.
  const colliders:VillaCollider[]=[];
  const bounds=(lo:number,hi:number,low:number,high:number,near:number,far:number)=>{
    const c={minX:G.x+lo,maxX:G.x+hi,minY:datum+low,maxY:datum+high,minZ:G.z+near,maxZ:G.z+far}; colliders.push(c);return c;};
  root.updateWorldMatrix(true,false);
  const leaves=[-1,1].map(side=>{
    const rect=(a:number,b:number,low:number,high:number,near:number,far:number)=>bounds(Math.min(side*a,side*b),Math.max(side*a,side*b),low,high,near,far);
    rect(G.clearHalf,7.62,-.46,4.10,-.853,.853);
    rect(7.54,G.fenceHalf+.035,-.53,1.65,-.727,.727);
    const b=new VillaModelBuilder(root,side<0?'gate/west-sliding-wing':'gate/east-sliding-wing');
    buildGateLeaf(b,side,stock);b.finish();b.root.position.y=lift;b.root.rotation.z=angle;
    const c=rect(0,6.25,lift+.06,lift+2.68,-.139,.139);
    const box=new THREE.Box3().setFromObject(b.root,true);
    Object.assign(c,{minX:box.min.x,maxX:box.max.x,minY:box.min.y,maxY:box.max.y,minZ:box.min.z,maxZ:box.max.z});
    registerVillaPoweredGateLeaf(c);b.root.userData.openFraction=0;b.root.userData.collider=c;
    return {side,root:b.root,c,lo:c.minX,hi:c.maxX,base:c.minY,top:c.maxY};
  });
  let position=0,last=NaN,lastPresence=-Infinity;
  return {root,colliders,get openFraction(){return ease(position);},
    update(time:number,eye:Traveller,users:RoadUsers,darkness:number,gardenLevel=1){
      if(!Number.isFinite(time))return false;
      opal.emissiveIntensity=gardenLevel*villaPathCircuit(darkness)*1.12;
      const here=detect(eye,false)||detect(users.driving,true)||detect(users.pickup,true)||detect(users.suv,true)||detect(users.roadster,true)||detect(users.cabriolet,true)||detect(users.scooter,true);
      const reset=!Number.isFinite(last)||time<last;
      if(reset)lastPresence=-Infinity;
      if(here)lastPresence=time;
      const wanted=here||time-lastPresence<=dwellSeconds;
      // Restart/rewind has deterministic safe stops. A paused clock never moves a wing.
      const dt=reset?0:Math.min(.24,time-last),previous=position;
      if(reset)position=here?1:0;
      else if(wanted)position=Math.min(1,position+dt/travelSeconds);
      else position=Math.max(0,position-dt/(travelSeconds+.66));
      last=time;
      if(position===previous)return false;
      const fraction=ease(position);
      for(const leaf of leaves){const dx=leaf.side*stroke*fraction,dy=slope*dx;leaf.root.position.set(dx,lift+dy,0);leaf.root.userData.openFraction=fraction;
        leaf.c.minX=leaf.lo+dx;leaf.c.maxX=leaf.hi+dx;leaf.c.minY=leaf.base+dy;leaf.c.maxY=leaf.top+dy;}
      return true;
    },
  };
}
