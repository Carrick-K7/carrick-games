import { VILLA_AIRFIELD, VILLA_AIRFIELD_TOUCHDOWN_Z, VILLA_HANGAR, VILLA_PRIVATE_PROMENADE, VILLA_PRIVATE_STANDS,
  VILLA_TAXI_LINK, VILLA_TURN_PAD } from './villaAirfieldLayout.js';
import { villaApproachCapPoint, villaAirportRoadbedHeight } from './villaAirportApproachLayout.js';
import { VILLA_SCENIC_ROAD } from './villaDriving.js';
import { VILLA_ESTATE_ROAD_PATHS } from './villaDrivingCourse.js';
import { villaTerrainGroundHeight } from './villaEstateLayout.js';
import { golfCartClear } from './villaGolfRoute.js';
import { golfHeight, golfLieAt, golfPoint, golfStripe } from './villaGolfCourse.js';
import { VILLA_PATH_LIGHTS } from './villaPathLights.js';
import { southHeight, VILLA_GOLF, type SurveyPoint } from './villaSouth.js';
import { SOUTH_ROADS, offset } from './villaSouthRoads.js';

/** All locations are world metres. A lens and its pool share the surveyed
 * site; the fixed optical centre must not travel as the aircraft banks. */
export interface GrandLamp extends SurveyPoint {
  bed: number;
  y: number;
  color: number;
  power: number;
  spread: number;
  heading: number;
  throw?: number;
  across?: number;
  /** Threshold fittings show green to the arriving side, red to the far side. */
  face?: -1 | 1;
}
export type GrandLightArea = 'garden' | 'drive' | 'apron' | 'runway' | 'golf' | 'avenue' | 'shanghai' | 'nordschleife';
export interface GrandLightSet { area: GrandLightArea; lamps: GrandLamp[] }

const honey = 0xffb96c, opal = 0xffe5b9, ivory = 0xfff1db, blue = 0x699fff;
function lamp(p: SurveyPoint, bed: number, lift: number, color: number, power: number, spread: number, heading = 0): GrandLamp {
  return { x: p.x, z: p.z, bed, y: bed + lift, color, power, spread, heading };
}

function garden(): GrandLamp[] {
  return VILLA_PATH_LIGHTS.map(s => ({
    ...s.bulb, bed: s.footY, color: honey, power: .54 + .22 * s.power,
    heading: s.yaw, spread: s.run, throw: s.throw, across: s.spread,
  }));
}

function drive(): GrandLamp[] {
  const lamps: GrandLamp[] = [];
  // The south loop uses the same two splines as the real verge. Sample
  // by distance so a tight bend does not turn into a strip of bright dots.
  for (const path of VILLA_ESTATE_ROAD_PATHS.slice(0, 2)) {
    let next = 5, distance = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], dx = b.x - a.x, dz = b.z - a.z, ds = Math.hypot(dx, dz);
      distance += ds;
      if (distance < next || !ds) continue;
      const verge = (VILLA_SCENIC_ROAD.width / 2 - .45) / ds;
      const p = { x: b.x + dz * verge, z: b.z - dx * verge };
      lamps.push(lamp(p, villaTerrainGroundHeight(p.x, p.z) + .042, .09, honey, .51, 2.4, Math.atan2(dx, dz)));
      next += 13;
    }
  }
  // Existing paired bollards on the private road and the drop-off kerb.
  for (let x = 67; x < 92; x += 6) for (const z of [9.6, 16.4]) {
    const base = villaAirportRoadbedHeight(x, z, villaTerrainGroundHeight);
    lamps.push(lamp({ x, z }, base, .741 - base, opal, .66, 2.55, Math.PI / 2));
  }
  for (let i = 0; i < 11; i++) {
    const p = villaApproachCapPoint(i / 11, 11.74);
    if (p.x >= 114 || p.z > 26) lamps.push(lamp(p, .057, .086, opal, .65, 2, i / 11 * Math.PI * 2));
  }
  return lamps;
}

function apron(): GrandLamp[] {
  const y = VILLA_AIRFIELD.pavementY, lamps: GrandLamp[] = [];
  const walk = VILLA_PRIVATE_PROMENADE;
  for (let z = walk.minZ + 1; z < walk.maxZ; z += 7.8) {
    lamps.push(lamp({ x: walk.minX + .13, z }, y + .018, .062, honey, .69, 1.55));
  }
  for (const stand of VILLA_PRIVATE_STANDS) {
    for (const x of [stand.minX + 1.1, stand.maxX - 1.1]) {
      lamps.push(lamp({ x, z: stand.minZ + 1.1 }, y + .01, .046, opal, .76, 2.7));
    }
  }
  for (const side of [-1, 1]) {
    const x = VILLA_HANGAR.x - VILLA_HANGAR.depth / 2, z = VILLA_HANGAR.z + side * (VILLA_HANGAR.width / 2 - 1);
    // Just outside the bronze strip over the two folding-door jambs.
    lamps.push(lamp({ x: x - .54, z }, y, 10.43 - y, opal, .91, 7.4, Math.PI / 2));
    for (let x = 76; x < 220; x += 24) {
      lamps.push(lamp({ x, z: VILLA_AIRFIELD.taxiZ + 15.14 * side }, y, .064, blue, .69, 1.6, Math.PI / 2));
    }
  }
  // Reuse the two curved taxi ribbons. Centre inserts follow their actual
  // tangents and stop at the runway edge rather than crossing a stripe.
  for (const path of [VILLA_TAXI_LINK, VILLA_TURN_PAD]) {
    let interval = 8;
    for (let i = 1; i < path.length; i++) {
      const p = path[i], dx = p.x - path[i - 1].x, dz = p.z - path[i - 1].z;
      interval += Math.hypot(dx, dz);
      if (interval < 13 || p.z > VILLA_AIRFIELD.runway.minZ - 1) continue;
      lamps.push(lamp(p, y + .012, .032, 0x66d9ba, .66, 1.3, Math.atan2(dx, dz)));
      interval = 0;
    }
  }
  return lamps;
}

function runway(): GrandLamp[] {
  const { runway: r, pavementY: y } = VILLA_AIRFIELD, cz = VILLA_AIRFIELD_TOUCHDOWN_Z;
  const lamps: GrandLamp[] = [];
  for (const side of [-1, 1] as const) {
    // Match every existing 25 × 15 cm runway fitting at its optical centre.
    const z = cz + side * ((r.maxZ - r.minZ) / 2 - .5);
    for (let x = r.minX; x <= r.maxX; x += 40) lamps.push(lamp({ x, z }, y, .157, ivory, 1.28, 3.4, Math.PI / 2));
    const threshold = side < 0 ? r.minX : r.maxX;
    for (let k = -5; k <= 5; k++) if (k) {
      lamps.push({ ...lamp({ x: threshold - side * 2.8, z: cz + k * 3 }, y, .062, 0x63ecaa, .99, 1.45), face: side });
    }
  }
  return lamps;
}

function golf(): GrandLamp[] {
  const lamps: GrandLamp[] = [];
  for (const h of VILLA_GOLF) {
    const heading = Math.atan2(h.green.x - h.tee.x, h.green.z - h.tee.z);
    const sign = golfPoint(h, -6, 0);
    lamps.push(lamp(sign, golfHeight(sign), 1.42, opal, .97, 5.6, heading));
    // Shielded wayfinding on the walking side of the cut, leaving greens,
    // bunkers, newly planted rough and pond margins dark.
    const side = h.number % 3 === 2 ? 1 : h.number % 2 ? -1 : 1;
    for (let d = 18; d < h.metres - 15; d += 34) {
      const stripe = golfStripe(d / h.metres);
      const p = golfPoint(h, stripe.x + side * (stripe.width + 4), d);
      if (golfLieAt(p) !== 'rough' || !golfCartClear(p)) continue;
      lamps.push(lamp(p, golfHeight(p), .36, honey, .64, 5.4, heading));
    }
  }
  return lamps;
}

function roads(): GrandLightSet[] {
  const sets: GrandLightSet[] = [];
  for (const road of SOUTH_ROADS) {
    const area = road.closed ? road.name === 'shanghai' ? 'shanghai' : 'nordschleife' : 'avenue';
    let lights: GrandLamp[] = [], gap = 0, distance = 0;
    for (let i = 1; i < road.sections.length; i++) {
      const p = road.sections[i], q = road.sections[i - 1], dx = p.x - q.x, dz = p.z - q.z;
      const ds = Math.hypot(dx, dz);
      if (ds < .001) continue;
      gap += ds; distance += ds;
      const bend = Math.abs(p.nx - q.nx) + Math.abs(p.nz - q.nz) > .046;
      const spacing = road.closed ? bend ? 19 : 35 : 32;
      if (gap < spacing) continue;
      gap -= spacing;
      const verge = road.width / 2 - .55;
      const double = road.closed && (distance < 125 || i > road.sections.length - 15);
      const side = road.closed ? 1 : -1;
      for (const edge of double ? [-1, 1] : [side]) {
        const pt = offset(p, edge * verge);
        const bed = pt.z >= 224 ? southHeight(pt.x, pt.z) : villaTerrainGroundHeight(pt.x, pt.z) * Math.min(1, (224 - pt.z) / 44);
        lights.push(lamp(pt, bed + road.lift, .122, double ? ivory : road.closed ? bend ? honey : opal : honey,
          double ? 1.09 : bend ? .89 : .76, road.closed ? 7.8 : 4.9, Math.atan2(dx, dz)));
      }
      // Split the 20 km ribbon into sections small enough to reject beyond
      // the view in a single bounding-sphere check, including in heavy rain.
      if (lights.length >= 70) { sets.push({ area, lamps: lights }); lights = []; }
    }
    if (lights.length) sets.push({ area, lamps: lights });
  }
  return sets;
}

export function grandNightSurvey(): GrandLightSet[] {
  return [
    { area: 'garden', lamps: garden() }, { area: 'drive', lamps: drive() }, { area: 'apron', lamps: apron() },
    { area: 'runway', lamps: runway() }, { area: 'golf', lamps: golf() }, ...roads(),
  ];
}
