import { VILLA_AIRFIELD as FIELD, VILLA_AIRFIELD_TOUCHDOWN_Z, VILLA_PRIVATE_PIVOT, VILLA_PRIVATE_TAXI_BACK,
  VILLA_PRIVATE_TAXI_OUT } from './villaAirfieldLayout.js';
import { flightPath, limit, type FlightPoint, type FlightTrack } from './villaFlightPath.js';

export { flightArc, flightPath, flightAngle, flightBearing, flightDistance, limit } from './villaFlightPath.js';
export type { FlightPoint, FlightTrack } from './villaFlightPath.js';

export const VILLA_FLIGHT_RUNWAY_X = (FIELD.runway.minX + FIELD.runway.maxX) / 2;
const cx = VILLA_FLIGHT_RUNWAY_X;

/** The published ground route of the Willow, read from the private apron
 * layout: a straight lead-in lane onto the parallel taxiway, north to the
 * connector, east and onto the runway centre line. Home again it runs the same
 * corridor backwards and finishes where the aeroplane turns on its main gear. */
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
/** The westbound pass follows the valley towards home; the NW leg frames the high
 * snowy saddle from the valley, not from inside the mountain. No scenery billboards.
 *
 * The field is 900 m long now, so the tour goes AROUND it: the first waypoint stands
 * on the extended centre line north of the north threshold, every other leg is west
 * of the parallel taxiway, and the home waypoints line up north of the whole field.
 * The meadow and gardens legs are placed so the tour really crosses the northern
 * flowering pasture and the occupied cockpit really looks down the eastern one. */
export const VILLA_FLIGHT_SCENIC: readonly Post[] = [
  post(cx,-400,70,'Airfield green','机场草甸'), post(cx-118,-210,80,'Valley bend','河谷转弯'),
  post(685,-65,92,'Long road','山间长路'), post(80,30,96,'Meadow roofs','牧场屋顶'),
  post(88,-60,90,'Villa gardens','别墅庭园'), post(-31,-160,88,'Snow saddle','雪峰山口'),
  post(213,-193,92,'Northern meadows','北麓草甸'), post(625,-169,77,'Coming home','归途'),
];
export const VILLA_FLIGHT_RETURN: readonly Post[] = [
  post(cx-212,-493,73,'North valley','北侧山谷'), post(cx-128,-587,66,'Homeward bend','归航弯道'),
  post(cx-57,-622,55,'Runway in view','跑道在望'), post(cx,-559,48,'Line up','对准跑道'),
];
export const VILLA_FLIGHT_TOUCHDOWN = { x: cx, z: VILLA_AIRFIELD_TOUCHDOWN_Z };
