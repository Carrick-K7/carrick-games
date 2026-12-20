import { VILLA_GRAND_JET as jet } from './villaGrandJetModelDatums.js';

/** Metres in the AIRFRAME, not the camera or the world. Points on the walk are
 * feet. Points on the pilot transfer are eyes: never add the standing height. */
export interface GrandJetCabinFoot { x: number; z: number }
const standingEyeHeight = 1.50;
const foot = (x: number, z: number) => ({ x, y: jet.floorY, z });
const standing = (x: number, z: number) => ({ x, y: jet.floorY + standingEyeHeight, z });
const entry = foot(0, jet.door.z), pilotApproach = foot(0, -9.87);
const driverEye = { ...jet.eye, fov: 68 };
// The aisle bounds are the range a FOOT CENTRE may take, not the clear width
// of the aisle. A body of radius .19 either side of that range leaves
// 0.26 + 2 x 0.19 = 0.64 m of clear floor between the sideboards.
const aisle = { minX: -.13, maxX: .13, minZ: -9.87, maxZ: 7.08 };
// Only the port side branches off: a slight rightward stick while walking aft
// should slide along the aisle instead of entering a dead end by the galley.
const vestibule = { minX: -.70, maxX: aisle.maxX, minZ: jet.door.z - .28, maxZ: jet.door.z + .28 };
export const GRAND_JET_CABIN_LAYOUT = {
  floorY: jet.floorY, ceilingY: jet.finishedCeilingY, standingEyeHeight,
  entry, entryYaw: Math.PI, entryPitch: -.16, driverEye, pilotApproach,
  passengerEye: { ...standing(0, 3.60), yaw: 0, pitch: -.17 },
  walk: { aisle, vestibule, bodyRadius: .19 },
  skeleton: [[foot(-.70, jet.door.z), entry], [pilotApproach, entry, foot(0, -1.3),foot(.16,0),foot(.16,4.8),foot(0,7.08)]],
  // Pass the seat back along its inboard side BEFORE moving across the cushion.
  // The aft edge of the pedestal and the captain's outboard arm rest leave this free.
  pilotPath: [standing(0, pilotApproach.z), standing(0, -11.2), { x: -.10, y: 2.95, z: -11.895 },
    { x: -.33, y: 2.87, z: -12.455 }, driverEye],
} as const;

export const G700_ZONES=[
  {start:-10,en:'Galley',zh:'前厨'}, {start:-6.42,en:'Club',zh:'会客'},
  {start:-3.59,en:'Cinema',zh:'影音'}, {start:-.82,en:'Dining',zh:'餐叙'},
  {start:1.95,en:'Grand Suite',zh:'主卧'}, {start:4.64,en:'Bath',zh:'卫浴'}
];
export function g700Zone(z:number){return G700_ZONES.reduce((i,r,j)=>z>=r.start?j:i,0);}
export const G700_SEATS=[
  ...[.70,-.70].flatMap(x=>[-5.89,-4.12].map((z,i)=>({x,z,yaw:i?0:Math.PI}))),
  ...[-2.88,-2.19,-1.50].map(z=>({x:-.72,z,yaw:-Math.PI/2})),
  ...[.78,-.299,-.814].flatMap(x=>[-.31,1.42].map((z,i)=>({x,z,yaw:i?0:Math.PI})))
];
// Villa's convertible sleeping arrangement. Each pair folds onto one
// longitudinal mattress. The divan supplies one and the aft bed sleeps two.
export const G700_BERTHS = [
  {x:.70,z:-5,width:.68}, {x:-.70,z:-5,width:.68},
  {x:-.72,z:-2.19,width:.675},
  {x:.78,z:.55,width:.56}, {x:-.299,z:.55,width:.50}, {x:-.814,z:.55,width:.50},
];
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
// Keep the walk continuous when the centreline shifts at the dining area.
// Bounds are foot-centre limits after allowance for the guest's body.
export function stepGrandJetCabinWalk(from:GrandJetCabinFoot,dx:number,dz:number,closed=false):GrandJetCabinFoot {
  if(!Number.isFinite(dx+dz+from.x+from.z))return {...from};
  let {x,z}=from;
  const span=Math.hypot(dx,dz),steps=Math.max(1,Math.ceil(Math.min(1,span)/.035)),scale=1/(Math.max(1,span)*steps);
  for(let i=0;i<steps;i++){
    const atDoor=Math.abs(z-jet.door.z)<.28;
    const offset=(v:number)=>.169*clamp((v+1.35)/.57,0,1)*clamp((5.14-v)/.56,0,1);
    const half=z>-.8&&z<4.72?.018:.13;
    x=clamp(x+dx*scale,atDoor?vestibule.minX:offset(z)-half,offset(z)+half);
    const next=clamp(z+dz*scale,x<-.13?vestibule.minZ:aisle.minZ,x<-.13?vestibule.maxZ:aisle.maxZ);
    if(closed && Math.abs(next-1.95)<.215 && Math.abs(next-1.95)<Math.abs(z-1.95))continue;
    if(x>=-.13)x+=offset(next)-offset(z);
    z=next;
  }
  return {x,z};
}
export function grandJetCabinActionAt({x,z}:GrandJetCabinFoot):'door'|'pilot'|null {
  if(Math.abs(z-jet.door.z)<.285&&x<-.42)return 'door';
  return z< -9.5?'pilot':null;
}
export const GRAND_JET_CLUB_ROWS=[{z:-5.89,facing:1},{z:-4.12,facing:-1}] as const;
export const GRAND_JET_CLUB_SEAT_X=.70;
export const GRAND_JET_DISPLAYS = ([0, 1, 2, 3] as const).map(i => ({
  id: i === 0 ? 'pfd-left' : i === 1 ? 'nd-left' : i === 2 ? 'nd-right' : 'pfd-right',
  x: [-.60, -.28, .28, .60][i], y: jet.pilotPfd.y, z: jet.pilotPfd.z,
  width: .286, height: .215,
}));
