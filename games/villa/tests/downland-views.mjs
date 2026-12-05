import { VILLA_AIRFIELD as field, VILLA_AIRFIELD_OFFSET_X, VILLA_AIRPORT_DROPOFF as head, VILLA_PRIVATE_PROMENADE, VILLA_PRIVATE_WALK } from '../src/villaAirfieldLayout.ts';
import { VILLA_SOUTH_GATE } from '../src/villaSouthGateLayout.ts';
import { surveyVillaAirportAlignment } from '../src/villaAirportAlignment.ts';
const highway=surveyVillaAirportAlignment(VILLA_SOUTH_GATE,head);
const mid=highway.reduce((a,b)=>Math.abs(a.s-550)<Math.abs(b.s-550)?a:b);
// Ordinary standing eyes inside the original estate. The first pair follows the
// southern crest out towards the new gate; the four horizons share the original
// day/weather/lighting fixtures. Airport arrivals beyond the old boundary are
// inspected separately and cannot masquerade as an old/new same-site pair.
export const downlandViews = [
  ['south-gate-approach',15.6,0,142,14,162.3,.012],
  ['south-gate-drawn',1.0,0,152.7,13.8,162.3,.013],
  ['south-gate-crossing',14,0,157,14,181,.007],
  ['south-gate-joinery',3.8,0,159.3,7.0,162.3,.103],
  ['downs-west-terrace',-18,7.2,5.7,-113,6,.010],
  ['downs-north-walk',-4,0,-52,-30,-139,.045],
  // Before/after view across the SAME home meadow. The airport now lies behind real hills.
  ['downs-east-airport',23.8,7.2,3.2,field.terminal.x-VILLA_AIRFIELD_OFFSET_X+1,9,-.002],
  ['downs-south-lookout',14,0,127,39,191,.018],
  ['downs-west-walk',-37.5,0,-13,-95,0,.021],
];
// Not valid/supported in 1.16.1. Specify the stationary vehicle base in the
// tenth field, then seat the real driver through the ordinary controller.
export const airportJourneyViews = [
  ['gate-driver-out',14,0,138,14,165,-.035,'car',0,[14,138,0]],
  ['gate-driver-through',14,0,155.8,14,180,-.035,'car',0,[14,155.8,0]],
  ['airport-road-curve',53,0,195,90,188,-.035,'pickup',0,[53,195,Math.PI/2]],
  ['airport-mid-valley',mid.x,0,mid.z,mid.x-mid.nz*60,mid.z+mid.nx*60,-.035,'car',0,[mid.x,mid.z,Math.atan2(-mid.nz,mid.nx)]],
  ['airport-road-arrival',head.x,0,head.z+30,head.x,head.z-8,-.035,'suv',0,[head.x,head.z+30,Math.PI]],
  ['airport-dropoff',head.x-6,0,head.z,field.terminal.x,field.terminal.z-1,.037],
  // The promenade is one straight band: stand at its landside end and look
  // east along it to the Willow's door, then from that door across the apron.
  ['airport-private-walk',VILLA_PRIVATE_PROMENADE.minX,0,(VILLA_PRIVATE_PROMENADE.minZ+VILLA_PRIVATE_PROMENADE.maxZ)/2,VILLA_PRIVATE_WALK[1].x,VILLA_PRIVATE_WALK[1].z,-.06],
  ['airport-civil-apron',VILLA_PRIVATE_WALK[1].x,0,VILLA_PRIVATE_WALK[1].z,field.apron.minX+18,9,.023],
  ['gate-homebound',14.2,0,170,14,155,-.035,'suv',0,[14.2,170,Math.PI]],
];
