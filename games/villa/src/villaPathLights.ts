import { villaTerrainGroundHeight } from './villaEstateLayout.js';
import { VILLA_SOUTH_GATE as G } from './villaSouthGateLayout.js';
import type { VillaCollider } from './villaWorld.js';

/** Surveyed world metres, +Z south. The visitor follows a *route*, not a grid of
 * identical lights. A site has both a footing and the optical centre inside its
 * fitting. Switches, light selection and the fixed downward lobes use the latter. */
export const ENTRY_LANTERNS = [[-2.2,10.05],[2.27,10.05],[-.97,13.39],[-5.55,10.67],[-9.1,10.67],[8.7,10.18]] as const;
export const ENTRY_LIGHT = { bed: .022, height: .61, opalDrop: .117 } as const;
export const PATH_HEAD = { forward: .207, drop: .083 } as const;
export const GATE_LIGHT = { offset: 6.86, foot: 4.059, core: .55 } as const;
type Kind = 'entry' | 'hood' | 'wide' | 'pier';
export interface VillaPathLight {
  id: string; kind: Kind; x: number; z: number; footY: number; height: number; yaw: number;
  bulb: { x: number; y: number; z: number }; dx: number; dz: number;
  /** Ground distribution: throw to the brightest spot, longitudinal and lateral half-span, relative intensity. */
  throw: number; run: number; spread: number; power: number;
}
function site(id: string, kind: Kind, x: number, z: number, height: number, aimX: number, aimZ: number): VillaPathLight {
  const len = Math.hypot(aimX, aimZ), dx = aimX / len, dz = aimZ / len;
  const hood = kind === 'hood' || kind === 'wide';
  const footY = kind === 'pier' ? villaTerrainGroundHeight(G.x,G.z) : villaTerrainGroundHeight(x,z) + (kind === 'entry' ? ENTRY_LIGHT.bed : 0);
  const forward = hood ? PATH_HEAD.forward : 0;
  const bulb = { x: x + dx * forward, y: footY + height - (hood ? PATH_HEAD.drop : kind === 'entry' ? ENTRY_LIGHT.opalDrop : 0), z: z + dz * forward };
  return { id, kind, x, z, height, footY, yaw: Math.atan2(dx,dz), bulb, dx, dz,
    throw: kind === 'entry' ? .52 : kind === 'wide' ? 2.39 : 1.43 * height,
    run: kind === 'entry' ? 2.35 : kind === 'wide' ? 2.03 : 2.95 * height,
    spread: kind === 'entry' ? 1.96 : kind === 'wide' ? 6.12 : 2.43 * height,
    power: kind === 'entry' ? .64 : kind === 'wide' ? .90 : 1.36 };
}
// The low opals already physically built at the entrance face onto the actual
// flagstones. The taller fittings have a shielded head aimed from the verge;
// neither a pole nor its foot takes space from the entrance, bridge or bays.
export const VILLA_PATH_LIGHTS: readonly VillaPathLight[] = [
  ...ENTRY_LANTERNS.map(([x,z],i) => site(`entry-${i+1}`, 'entry', x,z,ENTRY_LIGHT.height,
    i === 0 ? 1 : i === 1 ? -1 : 0,i <= 1 ? .35 : i === 2 ? -1 : 1)),
  site('west-stepping-stones','hood',-14.1,10.49,1.06,.84,.54),
  // One cross-throw optic from BEHIND the six feeding stations. Its fan falls
  // across their visitor side, z≈20.85, and ends before the sleeping burrows.
  site('feeding-walk','wide',-16.10,23.45,.97,0,-1),
  site('east-walk','hood',16.20,10.42,1.12,-.80,.60),
  site('forecourt-link','hood',22.95,10.12,1.21,.82,.57),
  site('garage-turn','hood',27.90,9.94,1.36,.96,.28),
  site('apron-island','hood',39.80,7.05,1.32,.36,-.93),
  // The enlarged garage owns the ground these three used to light: its south
  // wall runs to the estate boundary and its north wall stops short of the
  // house. The forecourt pair moves south of the bay doors, and the court's
  // approach is lit from the alley west of the hall's porch, clear of the
  // walk that runs along the house's north wall to the north door.
  site('garage-east','hood',51.32,11.30,1.35,-.91,-.41),
  site('service-verge','hood',57.60,11.30,1.18,.90,.43),
  site('court-approach','hood',-16.60,-19.45,1.10,.976,-.218),
  site('north-door','hood',-1.65,-23.65,.97,.79,.61),
  site('bridge-south','hood',-2.8,-33,1.16,.87,-.49),
  site('bridge-north','hood',2.8,-43,1.16,-.86,.51),
  site('north-trail','hood',1.66,-50.80,.97,-.83,.56),
  ...[-1,1].map(side => site(`gate-${side<0?'west':'east'}`, 'pier',G.x+side*GATE_LIGHT.offset,G.z,GATE_LIGHT.foot+GATE_LIGHT.core,-side,0)),
];
/** One scene-owned set of narrow feet and projecting heads. Gate piers already
 * have their own structural colliders. Never register a light pool as a solid. */
export function createVillaPathColliders(): VillaCollider[] {
  const boxes: VillaCollider[]=[];
  for(const s of VILLA_PATH_LIGHTS) {
    if(s.kind==='pier') continue;
    const low=s.kind==='entry', r=low?.137:.108;
    boxes.push({minX:s.x-r,maxX:s.x+r,minZ:s.z-r,maxZ:s.z+r,minY:s.footY-(low?ENTRY_LIGHT.bed:0),maxY:s.footY+s.height-(low?0:.043)});
    if(low)continue;
    const halfWidth=.089*(s.kind==='wide'?1.38:1), mid=.129, halfLength=.194;
    const x=s.x+mid*s.dx, z=s.z+mid*s.dz;
    const rx=Math.abs(s.dx)*halfLength+Math.abs(s.dz)*halfWidth,rz=Math.abs(s.dz)*halfLength+Math.abs(s.dx)*halfWidth;
    boxes.push({minX:x-rx,maxX:x+rx,minZ:z-rz,maxZ:z+rz,minY:s.footY+s.height-.106,maxY:s.footY+s.height+.010});
  }
  return boxes;
}
/** Dusk photocell on the enabled circuit. A fixture in daylight is opal glass
 * and patinated metal, not an always-white glowing marker. */
export function villaPathCircuit(darkness: number) {
  const t = Math.max(0,Math.min(1,(darkness-.07)/.77));
  // A manually enabled lamp still has a small daytime output; OFF always
  // means exactly zero. Only its nighttime output competes with the sky.
  return .018 + .982*t*t*(3-2*t);
}
/** Downward light on a flat receiver. The small entrance lanterns are diffuse;
 * the cast hoods light a bounded asymmetric patch. No lookup per bulb on GPU. */
export function villaPathLobe(s: VillaPathLight, x: number, z: number) {
  if (s.kind === 'pier') return 0; // freestanding gate uses the two nearby physical slots
  const xz = x-s.bulb.x, zz = z-s.bulb.z;
  const ahead = (xz*s.dx+zz*s.dz-s.throw)/s.run, side = (xz*s.dz-zz*s.dx)/s.spread;
  const r2 = ahead*ahead + side*side;
  if (r2 >= 1) return 0;
  return s.power * (1-r2)**2 / (1+.58*r2);
}
