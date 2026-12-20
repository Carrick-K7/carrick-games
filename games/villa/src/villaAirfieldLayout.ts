import {hangarTow,VILLA_HANGAR} from './villaHangar.js';
import {
  VILLA_AIRFIELD_PAVEMENT_Y, VILLA_PRIVATE_APRON, VILLA_PRIVATE_AIRCRAFT,
  VILLA_PRIVATE_WILLOW, VILLA_PRIVATE_SKYLARK, VILLA_PRIVATE_G700,
  villaPrivatePivotRadius, type VillaPrivateAircraft, type VillaPrivateStand,
} from './villaPrivateApron.js';
import { flightArc } from './villaFlightPath.js';
export {
  VILLA_AIRFIELD_OFFSET_X, villaAirfieldX, VILLA_PRIVATE_APRON, VILLA_PRIVATE_PROMENADE, VILLA_PRIVATE_STANDS, VILLA_PRIVATE_WILLOW,
  VILLA_PRIVATE_SKYLARK, VILLA_PRIVATE_G700, VILLA_PRIVATE_WALK, VILLA_PRIVATE_WALK_HALF, VILLA_PRIVATE_WALK_PANELS,
  VILLA_PRIVATE_BRANCHES, VILLA_PRIVATE_BOARDING_ROUTES, VILLA_PRIVATE_TAXI_CENTRE_X,
  VILLA_PRIVATE_TAXI_CLEARANCE, VILLA_PRIVATE_AIRCRAFT, VILLA_PRIVATE_DROPOFF_EDGE_X, VILLA_PRIVATE_WING_HEADROOM, villaPrivateWalkContains, villaPrivateWingUnderside,
  VILLA_APRON_SERVICE_ROAD, VILLA_APRON_SERVICE_ROAD_EAST, VILLA_APRON_CAR_PARK, VILLA_APRON_NORTH_LINK, VILLA_APRON_NORTH_ALLEY,
  VILLA_APRON_CAR_PARK_NORTH, VILLA_APRON_CAR_PARK_MID, villaPrivateApronContains,
  VILLA_AIRFIELD_PAVEMENT_Y, VILLA_APRON_SERVICE_Y, VILLA_PRIVATE_FOOT_PANELS, VILLA_APRON_FOOT_PANELS, villaPrivateApronFootprintFits, villaPrivateFootContains,
  villaPrivatePivotRadius,
} from './villaPrivateApron.js';
export type { VillaPrivateAircraft, VillaPrivateDoor, VillaPrivateStand, VillaPrivateWingRow } from './villaPrivateApron.js';

export const VILLA_RUNWAY_MARKINGS={edgeInset:1.6,edgeWidth:.32,dashWidth:.62,dashLength:24,dashPitch:42};
export const VILLA_AIRPORT_DROPOFF={x:114,z:22,radius:12,footway:1.5};
export {VILLA_HANGAR};
export const HANGAR_TOW_LINE=Array.from({length:65},(_,i)=>hangarTow(VILLA_PRIVATE_G700,i/64));
export const VILLA_AIRFIELD={
  pavementY:VILLA_AIRFIELD_PAVEMENT_Y,benchY:-.06,terminal:VILLA_HANGAR,
  apron:VILLA_PRIVATE_APRON,privateApron:VILLA_PRIVATE_APRON,
  privateStand:VILLA_PRIVATE_WILLOW,boarding:VILLA_PRIVATE_WILLOW.boarding,
  runway:{minX:300,maxX:2300,minZ:237.5,maxZ:282.5},taxiZ:150,
  taxiway:{minX:60,maxX:220,minZ:134,maxZ:166},
  connectors:[{minX:244,maxX:276,minZ:190,maxZ:220}],
};
export const VILLA_TAXIWAY_CENTRE_X=260,VILLA_PRIVATE_CONNECTOR_Z=150;
export const VILLA_RUNWAY_CENTRE_X=1300, VILLA_AIRFIELD_TOUCHDOWN_Z=260;
export const VILLA_TOUCHDOWN={x:2070,z:VILLA_AIRFIELD_TOUCHDOWN_Z};
export const VILLA_AIRFIELD_BENCH={minX:70,maxX:2320,minZ:-16,maxZ:295};
export type VillaAirfieldRect={minX:number;maxX:number;minZ:number;maxZ:number};
const p=(x:number,z:number)=>({x,z});
const arc=(x:number,z:number,r:number,a:number,b:number)=>flightArc(x,z,r,a*Math.PI/180,b*Math.PI/180,24);
export const VILLA_TAXI_LINK=[...arc(220,190,40,-90,0),...arc(300,220,40,180,90)];
export const VILLA_TURN_PAD=[...arc(2180,220,40,90,-180),...arc(2100,220,40,0,90)];
export const VILLA_AIRFIELD_PAVED=[VILLA_AIRFIELD.runway,VILLA_AIRFIELD.taxiway,...VILLA_AIRFIELD.connectors,
  VILLA_PRIVATE_G700,VILLA_PRIVATE_SKYLARK,VILLA_PRIVATE_WILLOW];
export function villaTugPath(stand:VillaPrivateStand) {
  const radius=stand.kind==='g700'?40:stand.kind==='skylark'?26:16;
  const startZ=150-radius;
  return {radius,startZ,length:startZ-stand.z+radius*Math.PI/2};
}
function route(stand:VillaPrivateStand,aircraft:VillaPrivateAircraft) {
  const {x,z}=stand,{radius:r,startZ}=villaTugPath(stand);
  return {
    out:[p(x,z),...arc(x-r,startZ,r,0,90),...VILLA_TAXI_LINK,p(330,260)],
    back:[p(2300,260),...VILLA_TAXI_LINK.slice().reverse(),...arc(x+r,startZ,r,90,180),p(x,z)],
    pivot:{x,z:z+aircraft.mainGearZ,entry:p(x,z),radius:villaPrivatePivotRadius(aircraft)}
  };
}
export const VILLA_PRIVATE_TAXI_ROUTES={
  willow:route(VILLA_PRIVATE_WILLOW,VILLA_PRIVATE_AIRCRAFT.willow),
  skylark:route(VILLA_PRIVATE_SKYLARK,VILLA_PRIVATE_AIRCRAFT.skylark),
  g700:route(VILLA_PRIVATE_G700,VILLA_PRIVATE_AIRCRAFT.g700)
};
const R=VILLA_PRIVATE_TAXI_ROUTES;
export const VILLA_PRIVATE_TAXI_OUT={willow:R.willow.out,skylark:R.skylark.out,g700:R.g700.out};
export const VILLA_PRIVATE_TAXI_BACK={willow:R.willow.back,skylark:R.skylark.back,g700:R.g700.back};
export const VILLA_PRIVATE_PIVOT={willow:R.willow.pivot,skylark:R.skylark.pivot,g700:R.g700.pivot};
export const VILLA_TAXI_STRIPS=[
  {line:VILLA_TAXI_LINK,half:16},{line:VILLA_TURN_PAD,half:16},
  ...Object.values(R).flatMap(r=>[{line:r.out.slice(0,26),half:r.pivot.radius>12?16:10},
    {line:r.back.slice(-26),half:r.pivot.radius>12?16:10}])
];
function nearLine(x:number,z:number,line:readonly {x:number;z:number}[],width:number) {
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],u=b.x-a.x,v=b.z-a.z;
    const t=Math.min(1,Math.max(0,((x-a.x)*u+(z-a.z)*v)/(u*u+v*v||1)));
    if((x-a.x-t*u)**2+(z-a.z-t*v)**2<=width*width)return true;
  }
  return false;
}
export function villaPrivateTaxiCorridor(x:number,z:number,stand:VillaPrivateStand) {
  if(stand.kind==='mark')return false;
  const r=R[stand.kind];
  return (x>=300&&x<=2300&&Math.abs(z-260)<=21) ||
    (x>2075&&nearLine(x,z,VILLA_TURN_PAD,10)) ||
    (x<=340&&(nearLine(x,z,r.out,9)||nearLine(x,z,r.back.slice(1),9)));
}
/** A wheel must stand on pavement, and the aeroplane must stay inside its own
 * corridor. The reference point is the wheel-contact origin; the wheels are
 * carried with it. */
export function villaPrivateTaxiFits(x: number, z: number, heading: number,
  stand: VillaPrivateStand, aircraft: VillaPrivateAircraft): boolean {
  if (!villaPrivateTaxiCorridor(x, z, stand)) return false;
  const c = Math.cos(heading), s = Math.sin(heading);
  for (const g of aircraft.gear) {
    if (!villaAirfieldPavementContains(x + c * g.x - s * g.z, z + s * g.x + c * g.z, .10)) return false;
  }
  return true;
}

/** Wheel-point parcel, not a licence for vehicles or walkers to roam airside.
 * Test individual wheel contacts so a chassis may straddle adjacent surfaces.
 * The inset is measured from the edge of the PAVED SURFACE, not from the edge of
 * each slab: where two slabs meet, a wheel may stand on the seam without hanging
 * over the turf, so the whole inset ring has to lie on pavement. */
export function villaAirfieldPavementContains(x: number, z: number, inset = 0): boolean {
  if (!(inset >= 0)) return false;
  const on = (px: number, pz: number) => VILLA_AIRFIELD_PAVED.some(
    r => px >= r.minX && px <= r.maxX && pz >= r.minZ && pz <= r.maxZ) || VILLA_TAXI_STRIPS.some(t=>nearLine(px,pz,t.line,t.half))
    || (px>145 && pz<62 && (nearLine(px,pz,HANGAR_TOW_LINE,11) ||
      Math.abs(px-VILLA_HANGAR.x)<=VILLA_HANGAR.depth/2 && Math.abs(pz-VILLA_HANGAR.z)<=VILLA_HANGAR.width/2));
  if (inset === 0) return on(x, z);
  const d = inset / Math.SQRT2;
  for (const [dx, dz] of [[inset, 0], [-inset, 0], [0, inset], [0, -inset],
    [d, d], [d, -d], [-d, d], [-d, -d]] as const) if (!on(x + dx, z + dz)) return false;
  return true;
}
