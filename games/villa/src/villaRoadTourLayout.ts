import { villaParkBay } from './villaAutopilot.js';
import { DRIVE_LOOP } from './villaAirportAlignment.js';
import { VILLA_ESTATE_ROAD_PATHS, VILLA_FRONT_LINK, VILLA_GARAGE_DRIVE, VILLA_SOUTH_ROAD_SAMPLES } from './villaDrivingCourse.js';
import { VILLA_ROAD_VEHICLES, type VillaRoadVehicle } from './villaFleet.js';
import { RoadPath, clamp, link, reverse, rounded, type RoadDirection } from './villaRoadTourPath.js';

/** An idle Villa (or simply opening its map) need not build the driving chart. */
export function villaRoadTourLayout() {return chart??=survey();}
let chart:ReturnType<typeof survey> | undefined;
function survey() {
const oval=VILLA_ESTATE_ROAD_PATHS[0]!, east=VILLA_ESTATE_ROAD_PATHS[4]!;
const half=(oval.length-1)/2;
// At the shared eastern tangent the one-sided end rows of the old oval
// leave a centimetre-scale V on the OUTER strip. Keep every bumper across
// its continuous inner seal instead of silently treating butt ends as discs.
const eastSeal=(p:{x:number;z:number})=>{
  if(p.x<13)return p;
  const u=clamp(1-Math.abs(p.z-39)/9,0,1);
  return {x:p.x-1.85*u*u*(3-2*u),z:p.z};
};
const ring=new RoadPath([...VILLA_SOUTH_ROAD_SAMPLES,...oval.slice(half+1)].map(eastSeal));
const inner=new RoadPath(oval.slice(0,half+1).map(eastSeal));
const eastRim=0, westRim=ring.project(oval[half]!).s;

/** Each bay has its own throat. In particular the pickup must begin merging
 * into the west drive before its front axle leaves the narrow cross-apron. */
function access(id: VillaRoadVehicle) {
  const bay=villaParkBay(id), right=id==='suv', dir:RoadDirection=right?1:-1;
  const attach=ring.project(right?{x:32,z:70}:{x:-9,z:50}).s;
  const pickup=id==='pickup';
  const throat=right?{x:46,z:8,yaw:-.23}:pickup?{x:33.15,z:15,yaw:-.28}:{x:34,z:10.8,yaw:0};
  const departure=link({...bay,yaw:0},throat, right?5:pickup?5.7:4.3, right?2.3:4.8);
  // Use the THROUGH road in front of the house. The drive and the northeastern
  // edge of the oval look close on the map but grass separates their end caps.
  const tip=VILLA_GARAGE_DRIVE[VILLA_GARAGE_DRIVE.length-1]!, front=VILLA_FRONT_LINK[VILLA_FRONT_LINK.length-1]!;
  const approach=right
    ? [throat,...east.slice(1,4),{x:32.2,z:55.5},{x:30.7,z:61.0},ring.at(attach)]
    : [throat,...VILLA_GARAGE_DRIVE.slice(pickup?2:1,-1),{x:(tip.x+front.x)/2,z:front.z-.15},
      ...reverse(VILLA_FRONT_LINK).slice(1),{x:-9.15,z:37},ring.at(attach)];
  return {id,dir,attach,path:new RoadPath([...departure,...rounded(approach,7)])};
}
const accesses=VILLA_ROAD_VEHICLES.map(access);
const accessFor=(id:VillaRoadVehicle)=>accesses.find(a=>a.id===id)!;

// Both directions share the internal driveway. The loop is one-way.
const highway=new RoadPath([{x:60,z:13},...DRIVE_LOOP,{x:60,z:13}]);
const drop=highway.project({x:123,z:22}).s,outboundLength=54;
// Follow the paved SUV drive as far as the right turn into the spur.
function gateTurn(outbound:boolean) {
  const {path,attach}=accessFor('suv');
  const corner=path.project({x:43,z:24}).s, entry=path.at(corner,-1);
  const lane=[...path.slice(path.length,corner),...link(entry,{x:60,z:13,yaw:Math.PI/2},8,10)];
  return {from:-1 as const,attach,outbound,path:new RoadPath(outbound?lane:reverse(lane))};
}
const gateTurns=[gateTurn(true),gateTurn(false)];
const gateFor=(outbound:boolean)=>gateTurns[outbound?0:1];

/** A legal change of estate-loop direction: approach the near Y from the
 * fields, turn across the southern HALF of the little garden oval, then take
 * its opposite northbound tangent. No U-turn on the two-way access road. */
function crossOval(from:RoadDirection) {
  const attach=ring.project(from===1?{x:-7.6,z:54}:{x:24.5,z:54}).s;
  const onArc=inner.project(from===1?{x:-4.3,z:46.5}:{x:16.3,z:46.5}).s;
  const across:RoadDirection=from===1?-1:1;
  const points=link(ring.at(attach,from),inner.at(onArc,across),5.0,4.6);
  return {from,attach,join:from===1?eastRim:westRim,path:new RoadPath([...points,...inner.slice(onArc,across===1?inner.length:0)])};
}
const crossings=([1,-1] as const).map(crossOval);
return {ring,inner,eastRim,westRim,accesses,accessFor,highway,drop,outboundLength,gateTurns,gateFor,crossings};
}
