import { VILLA_AIRFIELD as FIELD, VILLA_TOUCHDOWN, VILLA_PRIVATE_PIVOT, VILLA_PRIVATE_TAXI_BACK,
  VILLA_PRIVATE_TAXI_OUT } from './villaAirfieldLayout.js';
import { flightPath, limit, type FlightPoint, type FlightTrack } from './villaFlightPath.js';

export { flightArc, flightPath, flightAngle, flightBearing, flightDistance, limit } from './villaFlightPath.js';
export type { FlightPoint, FlightTrack } from './villaFlightPath.js';

export const VILLA_FLIGHT_RUNWAY_X = (FIELD.runway.minX + FIELD.runway.maxX) / 2;
export const VILLA_FLIGHT_RUNWAY_Z = VILLA_TOUCHDOWN.z;
export const VILLA_FLIGHT_TAXI_OUT = flightPath(VILLA_PRIVATE_TAXI_OUT.willow);
export const VILLA_FLIGHT_TAXI_NORTH = flightPath(VILLA_PRIVATE_TAXI_BACK.willow);
export const VILLA_FLIGHT_TAXI_SOUTH = flightPath(VILLA_PRIVATE_TAXI_BACK.willow);

/** The hand-back point: where the arriving aeroplane begins its turn on the
 * main gear, at the end of the way home. */
const dockEntry = VILLA_PRIVATE_PIVOT.willow.entry;
const dockS = VILLA_FLIGHT_TAXI_NORTH[VILLA_FLIGHT_TAXI_NORTH.length - 1].s;
export const VILLA_FLIGHT_DOCK_ENTRY = { ...dockEntry, northS: dockS, southS: dockS };

/** Project onto a short moving window of chainage. The last and first parking
 * lanes overlap: searching the whole guide on every tick would skip its physical U-turn. */
export function flightTrackTarget(track: FlightTrack, pos: FlightPoint, previous: number, look: number) {
  const last = track[track.length - 1].s, lo = previous < 0 ? 0 : Math.max(0, previous-2), hi = previous < 0 ? last : previous+10;
  let best = Infinity, s = Math.max(0, previous);
  for (let i=1; i<track.length; i++) {
    const a=track[i-1], b=track[i]; if (b.s<lo || a.s>hi) continue;
    const dx=b.x-a.x, dz=b.z-a.z, len=b.s-a.s;
    const along=limit(((pos.x-a.x)*dx+(pos.z-a.z)*dz)/len, Math.max(0,lo-a.s), Math.min(len,hi-a.s));
    const d=(pos.x-a.x-dx*along/len)**2+(pos.z-a.z-dz*along/len)**2;
    // At an ambiguous rejoin, prefer the earlier path. The caller explicitly starts
    // the home track at a known runway section after an ordinary touchdown.
    if (d<best-1e-8) { best=d; s=a.s+along; }
  }
  s=Math.max(previous,s);
  const at=Math.min(last,s+look);
  for (let i=1; i<track.length; i++) if (track[i].s>=at) {
    const a=track[i-1], b=track[i], u=(at-a.s)/(b.s-a.s);
    return { x:a.x+(b.x-a.x)*u, z:a.z+(b.z-a.z)*u, s, remaining:last-s };
  }
  return { ...track[track.length-1], remaining:0 };
}

type Post = FlightPoint & { y: number; en: string; zh: string };
const post=(x:number,z:number,y:number,en:string,zh:string):Post=>({x,z,y,en,zh});
// The home pass looks back over the house before the wide eastern circuit.
export const VILLA_FLIGHT_SCENIC: readonly Post[] = [
  post(1120,260,96,'East meadow','东草甸'),post(1500,590,118,'The downs','丘陵'),
  post(1090,860,135,'Southern pasture','南牧场'),post(230,640,118,'The estate','庄园'),
  post(-122,260,112,'Orchard','果园'),post(80,-60,94,'Villa gardens','主宅屋顶'),
  post(720,-134,123,'Snow saddle','北麓雪峰'),post(1730,-194,135,'Valley','河谷')
];
export const VILLA_FLIGHT_RETURN: readonly Post[] = [
  post(2680,-240,121,'East valley','东侧河谷'),post(3130,-92,90,'Homeward bend','返航转弯'),
  post(3210,174,76,'Runway in view','跑道在望'),post(2910,260,60,'Line up','对准跑道'),
  post(2640,260,52,'Final','最后进近')
];
export const VILLA_FLIGHT_TOUCHDOWN=VILLA_TOUCHDOWN;
