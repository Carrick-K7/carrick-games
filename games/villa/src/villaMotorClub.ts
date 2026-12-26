import { villaTerrainHeight, VILLA_GARAGE_EXTENT } from './villaEstateLayout.js';
import { PLAYER_RADIUS, type VillaCollider, type VillaPosition } from './villaWorld.js';
import { VILLA_ROAD_SPECS, type VillaRoadVehicle } from './villaFleet.js';
import { villaRoadPanelsFor, villaRoadPanelSweep, type VillaRoadPanel, type VillaRoadPanels } from './villaRoadPanels.js';
import { VILLA_ROAD_SIGHT, villaRoadView } from './villaRoadSight.js';
import { type CircuitPose, type CircuitVehicle } from './villaCircuit.js';
import type { VillaView } from './villaScene.js';

type PanelState=VillaRoadPanels[VillaRoadVehicle];
type Progress=Readonly<Record<VillaRoadPanel,number>>;
/** Lids, tailgate and doors latch for driving. A roof that has finished
 * folding, or a pane at any height, can be driven with. */
export function garageInterlock(id:VillaRoadVehicle,p:PanelState,progress?:Progress){
  return villaRoadPanelsFor(id).some(k=>{
    if(k==='driverDoor'||k.endsWith('Window'))return false;
    if(k==='roof')return progress!=null&&Math.abs(progress[k]-Number(p[k]))>.0001;
    return p[k]||(progress?.[k]??0)>0;
  });
}

export function roadExposure(id:VillaRoadVehicle,p:PanelState,progress?:Progress){
  const a=(k:VillaRoadPanel)=>Math.min(1,Math.max(0,progress?.[k]??Number(p[k])));
  return Math.min(1,.46*a('driverWindow')+.25*a('passengerWindow')+
    .12*(a('rearDriverWindow')+a('rearPassengerWindow'))+a('roof')*(id==='pickup'?.44:1));
}

/** The moving shell belongs to the selected car. Its obstacle list already
 * excludes that car, including the narrow boxes on its other door leaves. */
export function roomForPanel(id:VillaRoadVehicle,key:VillaRoadPanel,pose:CircuitPose,obstacles:readonly VillaCollider[],walker?:VillaPosition){
  const path=villaRoadPanelSweep(id,key,pose);
  if(!path.length)return true;
  const nearby=obstacles.filter(o=>o.minX<pose.x+5&&o.maxX>pose.x-5&&o.minZ<pose.z+5&&o.maxZ>pose.z-5);
  for(const p of path){
    if(walker&&walker.y+1.75>p.y&&walker.y<p.y+p.height&&Math.hypot(p.x-walker.x,p.z-walker.z)<p.radius+PLAYER_RADIUS)return false;
    for(const o of nearby){
      if(o.maxY<=p.y+.02||o.minY>=p.y+p.height-.02)continue;
      const dx=p.x-Math.max(o.minX,Math.min(o.maxX,p.x));
      const dz=p.z-Math.max(o.minZ,Math.min(o.maxZ,p.z));
      if(dx*dx+dz*dz<p.radius*p.radius)return false;
    }
  }
  return true;
}

export function lapClock(seconds:number|undefined){
  if(seconds==null||!Number.isFinite(seconds)||seconds<0)return '—';
  const ms=Math.round(seconds*1000);
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
}
export function sectorClock(s:{time:number;splits:readonly number[]}){
  return [s.splits[0],s.splits[1]-s.splits[0],s.time-s.splits[1]].map(lapClock);
}

export interface GarageCamera {
  id:CircuitVehicle; angle:number; elevation:number; scale:number; cabin:boolean;
  /** Horizontal and vertical crop centre relative to the full canvas. */
  shiftX:number; shiftY:number; clearHeight:number;
}
export function garageCamera(id:CircuitVehicle):GarageCamera{
  return {id,angle:id==='pickup'?.91:.8,elevation:.223,scale:1,cabin:false,shiftX:0,shiftY:.1,clearHeight:.6};
}
export function garageView(settings:GarageCamera,pose:CircuitPose,aspect:number,obstacles:readonly VillaCollider[]):VillaView {
  const {id,angle,elevation,scale,shiftX,shiftY}=settings;
  if(settings.cabin&&id!=='scooter'){
    const view=villaRoadView(id,pose,Math.PI+pose.yaw+angle,VILLA_ROAD_SIGHT[id].pitch+elevation);
    return {...view,fov:78/scale,shiftX,shiftY};
  }
  const yaw=pose.yaw+angle;
  const bike=id==='scooter',limits=bike?null:VILLA_ROAD_SPECS[id].limits;
  const size=limits?limits.halfLength:1.15,height=limits?limits.height:1.29;
  const y=villaTerrainHeight(pose.x,pose.z)+height*.419;
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  let range=(size*2.49+(bike?.36:0))*Math.cos(elevation);
  const bay=VILLA_GARAGE_EXTENT;
  // The camera must stay on this side of the stone piers even when the
  // ray through the centre of the vehicle passes through a door opening.
  if(pose.x>bay.minX&&pose.x<bay.maxX&&pose.z>bay.minZ&&pose.z<bay.maxZ-2.1&&cos>.05){
    range=Math.min(range,(bay.maxZ-.71-pose.z)/cos);
  }
  // Near a wall or an adjacent car a shorter lens is preferable to an
  // orbit through the solid. Use a ray directed from the subject outwards.
  const nearby=obstacles.filter(o=>o.minX<pose.x+8&&o.maxX>pose.x-8&&o.minZ<pose.z+8&&o.maxZ>pose.z-8);
  for(let r=bike?1.04:1.58;r<=range;r+=.1){
    const x=pose.x+r*sin,z=pose.z+r*cos,at=y+r*Math.tan(elevation);
    if(nearby.some(o=>at>o.minY-.14&&at<o.maxY+.14&&x>o.minX-.18&&x<o.maxX+.18&&z>o.minZ-.18&&z<o.maxZ+.18)){
      range=Math.max(.8,r-.13);break;
    }
  }
  const distance=range/Math.cos(elevation);
  const side=limits?.halfWidth??.46,up=Math.sin(elevation),flat=Math.cos(elevation);
  const along=Math.cos(angle),across=Math.sin(angle);
  let tangent=.18;
  // Fit the visible silhouette in the free rectangle between the controls.
  // Foreshortening of the nose matters more than the nominal bay width.
  for(const x of [-side,side])for(const f of [-1,-.48,.48,1]){
    const z=f*size,close=x*across+z*along;
    const u=Math.abs(x*along-z*across);
    for(const v of [-height*.396,height*(Math.abs(f)===1?.2:.58)]){
      const depth=Math.max(.5,distance-flat*close-up*v);
      tangent=Math.max(tangent,u/(depth*Math.max(.25,aspect*(1-shiftX*2))),
        Math.abs(v*flat-close*up)/(depth*Math.max(.25,settings.clearHeight)));
    }
  }
  const fov=Math.min(128,Math.max(18,360/Math.PI*Math.atan(tangent*1.075/scale)));
  return {x:pose.x+range*sin,z:pose.z+range*cos,y:y+range*Math.tan(elevation),
    eyeHeight:0,yaw,pitch:-elevation,fov,shiftX,shiftY};
}
