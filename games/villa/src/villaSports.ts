import { VILLA_GARAGE_BAYS } from './villaEstateLayout.js';
import type { VillaDrivingProfile } from './villaDriving.js';

export const SPORTS = ['roadster', 'cabriolet'] as const;
export type SportId = (typeof SPORTS)[number];
export const SPORT_PROFILES: Record<SportId, VillaDrivingProfile> = {
  roadster: {
    id: 'roadster',
    spawn: VILLA_GARAGE_BAYS[4],
    seat: [0.41, -0.15],
    door: [1.06, 0.27],
    exit: [2.4, -0.15],
    limits: {
      halfWidth: 1.01,
      halfLength: 2.33,
      height: 1.27,
      wheelbase: 2.78,
      maxSpeed: 92,
      maxReverse: 4.5,
      maxSteer: 0.56,
    },
    acceleration: 8.9,
    reverseAcceleration: 1.8,
  },
  cabriolet: {
    id: 'cabriolet',
    spawn: VILLA_GARAGE_BAYS[5],
    seat: [0.41, -0.15],
    door: [1.05, 0.27],
    exit: [2.4, -0.15],
    limits: {
      halfWidth: 1,
      halfLength: 2.29,
      height: 1.31,
      wheelbase: 2.45,
      maxSpeed: 89,
      maxReverse: 4.5,
      maxSteer: 0.57,
    },
    acceleration: 7.6,
    reverseAcceleration: 1.8,
  },
};
