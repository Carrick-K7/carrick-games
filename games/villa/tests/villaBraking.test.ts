import { describe, it, expect } from 'vitest';
import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES } from '../src/villaFleet';

describe('road car service brakes', () => {
  for (const id of VILLA_ROAD_VEHICLES)
    for (const hz of [30, 120])
      it(id + ' brakes from 72 km/h and waits for a fresh reverse input at ' + hz + ' Hz', () => {
        const spec = VILLA_ROAD_SPECS[id],
          car = spec.create();
        Object.assign(car, { x: 28, z: 60, speed: 20 });
        function hold(throttle: number, seconds: number) {
          for (let i = 0; i < hz * seconds; i++) spec.advance(car, { steer: 0, throttle, brake: false }, 1 / hz, []);
        }
        hold(-1, 5);
        expect(car.collisions).toBe(0);
        expect(car.speed).toBe(0);
        const target = { car: 10.9, pickup: 12.4, suv: 11.4, roadster: 9.5, cabriolet: 9.4 }[id];
        expect(Math.abs(car.z - 60 - target)).toBeLessThan(.2);
        hold(0, 1 / hz);
        hold(-1, 0.5);
        expect(car.speed).toBeLessThan(0);
        hold(1, 1);
        expect(car.speed).toBe(0);
        hold(0, 1 / hz);
        hold(1, 0.5);
        expect(car.speed).toBeGreaterThan(0);
      });
});
