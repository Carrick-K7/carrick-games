import { VILLA_AIRFIELD as FIELD } from './villaAirfieldLayout.js';

/** Surveyed ground guides are for a fictional touring game, not aircraft procedures.
 * +X east, +Z south. A path is ONLY a steering target: wheels are never put on its coordinates. */
export type FlightPoint = { x: number; z: number };
export const VILLA_FLIGHT_RUNWAY_X = (FIELD.runway.minX + FIELD.runway.maxX) / 2;
const cx = VILLA_FLIGHT_RUNWAY_X, z0 = FIELD.taxiZ, stand = FIELD.privateStand;
const p = (x: number, z: number): FlightPoint => ({ x, z });
export const flightDistance = (a: FlightPoint, b: FlightPoint) => Math.hypot(a.x - b.x, a.z - b.z);
export const flightBearing = (a: FlightPoint, b: FlightPoint) => Math.atan2(b.x - a.x, a.z - b.z);
export const flightAngle = (r: number) => Math.atan2(Math.sin(r), Math.cos(r));
export const limit = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));
function arc(x: number, z: number, radius: number, from: number, to: number, steps: number) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = from + (to - from) * i / steps;
    return p(x + radius * Math.cos(angle), z + radius * Math.sin(angle));
  });
}
function bend(a: FlightPoint, b: FlightPoint, c: FlightPoint, d: FlightPoint) {
  return Array.from({ length: 13 }, (_, i) => {
    const v = i / 12, u = 1 - v;
    return p(u**3*a.x + 3*u*u*v*b.x + 3*u*v*v*c.x + v**3*d.x,
      u**3*a.z + 3*u*u*v*b.z + 3*u*v*v*c.z + v**3*d.z);
  });
}
function path(points: FlightPoint[]) {
  let s = 0;
  return points.filter((v, i) => !i || flightDistance(v, points[i - 1]) > .00001)
    .map((v, i, a) => ({ ...v, s: s += i ? flightDistance(v, a[i - 1]) : 0 }));
}
export { arc as flightArc, path as flightPath };
export type FlightTrack = ReturnType<typeof path>;
const r = 5.4, loopX = stand.x - 4.45, loopR = 3.45;
export const VILLA_FLIGHT_TAXI_OUT = path([stand, ...arc(cx - r, z0 - r, r, Math.PI / 2, 0, 12), p(cx, z0 - r - 3.2)]);
function taxiHome(fromNorth: boolean) {
  // Leave the runway by the original connector. A second, bending lead-in lane and a
  // half circle INSIDE the clear concrete bay let us stop facing east without reversing time/pose.
  const direction = fromNorth ? 1 : -1;
  return path([p(cx, fromNorth ? FIELD.runway.minZ + 1.5 : FIELD.runway.maxZ - 1.5),
    ...arc(cx-r, z0-direction*r, r, 0, direction*Math.PI/2, 12), p(FIELD.apron.maxX-.8, z0),
    ...bend(p(FIELD.apron.maxX-.8,z0), p(stand.x+2.5,z0), p(loopX+5,z0+loopR*2), p(loopX,z0+loopR*2)),
    ...arc(loopX, z0+loopR, loopR, Math.PI/2, Math.PI*1.5, 22), stand]);
}
export const VILLA_FLIGHT_TAXI_NORTH = taxiHome(true), VILLA_FLIGHT_TAXI_SOUTH = taxiHome(false);
const dockEntry=p(loopX,z0+loopR*2);
export const VILLA_FLIGHT_DOCK_ENTRY = {...dockEntry,
  northS:VILLA_FLIGHT_TAXI_NORTH.find(v=>flightDistance(v,dockEntry)<.001)!.s,
  southS:VILLA_FLIGHT_TAXI_SOUTH.find(v=>flightDistance(v,dockEntry)<.001)!.s};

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
 * snowy saddle from the valley, not from inside the mountain. No scenery billboards. */
export const VILLA_FLIGHT_SCENIC: readonly Post[] = [
  post(cx,-165,68,'Airfield green','机场草甸'), post(cx-118,-210,80,'Valley bend','河谷转弯'),
  post(685,-65,92,'Long road','山间长路'), post(375,151,96,'Meadow roofs','牧场屋顶'),
  post(88,29,90,'Villa gardens','别墅庭园'), post(-31,-160,88,'Snow saddle','雪峰山口'),
  post(213,-193,92,'Northern meadows','北麓草甸'), post(625,-169,77,'Coming home','归途'),
];
export const VILLA_FLIGHT_RETURN: readonly Post[] = [
  post(cx-212,-493,73,'North valley','北侧山谷'), post(cx-128,-587,66,'Homeward bend','归航弯道'),
  post(cx-57,-622,55,'Runway in view','跑道在望'), post(cx,-559,48,'Line up','对准跑道'),
];
export const VILLA_FLIGHT_TOUCHDOWN = { x:cx, z:-160 };
