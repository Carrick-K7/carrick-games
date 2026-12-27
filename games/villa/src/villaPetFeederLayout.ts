import type { VillaPetId, VillaPetKind, VillaPetMealOffer } from './villaPets.js';
import type { VillaCollider } from './villaWorld.js';

type FeedPoint = Readonly<Omit<VillaPetMealOffer, 'token'>>;
export interface VillaPetFeederSite {
  readonly id: VillaPetId;
  readonly kind: VillaPetKind;
  readonly bowl: FeedPoint;
  readonly hay: FeedPoint | null;
  /** Metres from bowl towards the +Z service side; all seven animals eat from the open -Z side. */
  readonly binZ: number;
  readonly binRadius: number;
  readonly binBottom: number;
  readonly binHeight: number;
  readonly bowlRadius: number;
}

const FOOD = { dog: 'dog-kibble', cat: 'cat-kibble', parrot: 'bird-mix', rabbit: 'rabbit-pellets' } as const;
function station(id: VillaPetId, kind: VillaPetKind, x: number): VillaPetFeederSite {
  const bird = kind === 'parrot', rabbit = kind === 'rabbit', dog = kind === 'dog', teddy=id==='dog-teddy';
  const z = 21.15, y = teddy?.073:dog ? .10 : bird ? .11 : .105, reach = teddy?.215:dog ? .30 : bird ? .16 : .27;
  const point = (px: number, py: number, food: FeedPoint['food']): FeedPoint =>
    ({ x: px, y: py, z, approachX: px, approachZ: z - reach, food });
  return { id, kind, bowl: point(x, y, FOOD[kind]), hay: rabbit ? point(x - .30, .15, 'hay') : null,
    binZ: .52, binRadius: dog ? .195 : bird ? .137 : rabbit ? .114 : .157,
    binBottom: bird ? .455 : rabbit ? .356 : .37, binHeight: dog ? .32 : bird ? .25 : rabbit ? .20 : .256,
    bowlRadius: teddy ? .117 : dog ? .16 : bird ? .106 : rabbit ? .109 : .143 };
}

/** South *edge* of the pet lawn, west of the raised kitchen beds and north of the orchard trail.
 * A separate receiver and mouth-height target for each individual, NOT seven pets aiming at one pivot.
 * Rabbit hay mouths open forward beside (not behind) their small supplementary pellet bowls. */
export const VILLA_PET_FEEDER_SITES: readonly VillaPetFeederSite[] = [
  station('dog', 'dog', -20.02), station('cat', 'cat', -17.82),
  station('parrot', 'parrot', -16.80), station('parrot-blue', 'parrot', -15.55),
  station('rabbit', 'rabbit', -13.95), station('rabbit-female', 'rabbit', -12.55),
  station('dog-teddy','dog',-18.92),
];

/** Bodies block walkers, pets and vehicles. The low removable receiving dishes are not
 * walls: a conservative 40 cm pet disc must be allowed to reach over their low rims. */
export const VILLA_PET_FEEDER_COLLIDERS: readonly VillaCollider[] = VILLA_PET_FEEDER_SITES.map(s => ({
  minX: s.bowl.x - (s.hay ? .46 : s.binRadius + .034), maxX: s.bowl.x + s.binRadius + .034,
  minZ: s.bowl.z + .29, maxZ: s.bowl.z + s.binZ + s.binRadius + .034,
  minY: 0, maxY: s.binBottom + s.binHeight + .081,
}));
