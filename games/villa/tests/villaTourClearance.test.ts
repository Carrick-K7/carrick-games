import { describe, expect, it } from 'vitest';
import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES, type VillaRoadVehicle } from '../src/villaFleet.js';
import { villaTerrainAnchor } from '../src/villaEstateLayout.js';
import type { VillaDrivingInput, VillaDrivingPose, VillaDrivingState } from '../src/villaDriving.js';
import { applyVillaTourClearance, createVillaTourClearance, type VillaTourPreview } from '../src/villaTourClearance.js';
import { VILLA_WALL_COLLIDERS, type VillaCollider } from '../src/villaWorld.js';

const box = (minX: number, maxX: number, minZ: number, maxZ: number, minY = 0, maxY = 1): VillaCollider => ({ minX, maxX, minZ, maxZ, minY, maxY });
const command = (throttle: number, steer = 0): VillaDrivingInput => ({ throttle, steer, brake: false });
const polarities = [1, -1] as const;
function rig(vehicle: VillaRoadVehicle, initial: Partial<VillaDrivingState>) {
  const spec = VILLA_ROAD_SPECS[vehicle], car = { ...spec.create(), ...initial }, memory = createVillaTourClearance();
  const tick = (direction: 1 | -1, dt: number, obstacles: readonly VillaCollider[], raw = command(direction), preview?: VillaTourPreview) => {
    const safe = applyVillaTourClearance(memory, vehicle, car, raw, direction, dt, obstacles, preview);
    spec.advance(car, safe.input, dt, obstacles); // the WHOLE original world, including any predicted hit
    return safe;
  };
  return { car, spec, tick, memory };
}

describe('on-board predictive clearance against the real Villa drivetrain', () => {
  it.each(VILLA_ROAD_VEHICLES)('%s coasts, brakes and holds at a 1 cm corner post, in either gear at measured timesteps', vehicle => {
    for (const dir of polarities) for (const dt of [1/120, 1/30, .13, .25]) {
      const r = rig(vehicle, { x: 33, z: dir > 0 ? 14 : 33, speed: dir > 0 ? 8.5 : -3.3 });
      const { halfLength: l, halfWidth: w } = r.spec.limits, postZ = dir > 0 ? 31 : 24;
      const post = box(33+w-.032, 33+w-.022, postZ, postZ+.01), refs = [post];
      let coast = false, service = false, stopped = false, travelled = 0;
      for (let t = 0; t < 8; t += dt) {
        const out = r.tick(dir, dt, refs);
        coast ||= !out.waiting && out.input.throttle === 0;
        service ||= out.waiting && !!out.input.brake && !out.input.handbrake;
        if (r.car.speed === 0) {
          if (!stopped) travelled = r.car.distance;
          stopped = true;
          expect(out.reason).toBe('obstacle');
        }
      }
      const gap = dir > 0 ? post.minZ-r.car.z-l : r.car.z-l-post.maxZ;
      expect(coast && service && stopped, `${vehicle}/${dir}/${dt}`).toBe(true);
      expect(r.car.speed).toBe(0); expect(r.car.distance).toBe(travelled);
      expect(gap).toBeGreaterThan(.25); expect(gap).toBeLessThan(1.8);
      expect(r.car.collisions).toBe(0); expect(r.car.contact).toBe(false);
      post.minX += 4; post.maxX += 4; // same array, same live obstruction moved sideways
      expect(r.tick(dir, dt, refs).waiting).toBe(false); expect(r.car.speed * dir).toBeGreaterThan(0);
      for (let t = 0; t < 3; t += dt) r.tick(dir, dt, refs);
      expect((r.car.z-postZ)*dir).toBeGreaterThan(1); expect(r.car.collisions).toBe(0);
    }
  });

  it('reserves the entire 250 ms frame even at 180 km/h and does not hold a distant obstruction at rest', () => {
    const r = rig('car', { x: 56, z: 0, speed: 50 }), wall = box(53,59,155,155.01,-1,10);
    let firstServiceAt = 0, coast = false;
    for (let i = 0; i < 65; i++) {
      const z = r.car.z, v = r.car.speed, out = r.tick(1, .25, [wall]);
      coast ||= !out.input.brake && out.input.throttle === 0;
      if (out.input.brake && !firstServiceAt) {
        firstServiceAt = wall.minZ-z-r.spec.limits.halfLength;
        expect(firstServiceAt).toBeGreaterThan(v*v/(2*9.5));
      }
    }
    expect(coast).toBe(true); expect(firstServiceAt).toBeGreaterThan(100);
    expect(r.car.collisions).toBe(0); expect(r.car.speed).toBe(0);
    const gap = wall.minZ-r.car.z-r.spec.limits.halfLength;
    expect(gap).toBeGreaterThan(.3); expect(gap).toBeLessThan(2);
  });

  it('uses the actual 12.5 emergency deceleration for a late arrival; an impossible stop still hits the physical judge', () => {
    for (const [gap, avoidable] of [[2.97,true],[.09,false]] as const) {
      const r = rig('car', { x: 33, z: 20, speed: 8 }), z = 20+r.spec.limits.halfLength+gap;
      const refs = [box(32,34,z,z+.006)];
      expect(r.tick(1, .125, refs).input.handbrake).toBe(true);
      if (avoidable) expect(r.car.speed).toBeCloseTo(8-12.5*.125, 8);
      for (let i = 0; i < 40; i++) r.tick(1, .125, refs);
      expect(r.car.collisions).toBe(avoidable ? 0 : 1);
      expect(r.car.speed).toBe(0);
      if (avoidable) expect(z-r.car.z-r.spec.limits.halfLength).toBeGreaterThan(.02);
    }
  });

  it.each(VILLA_ROAD_VEHICLES)('%s sweeps the TRAILING outside corner as it turns, forward and reverse', vehicle => {
    for (const dir of polarities) {
      const spec = VILLA_ROAD_SPECS[vehicle], { halfLength: l, halfWidth: w, maxSteer } = spec.limits;
      const start = { x: 33, z: 23, yaw: .28, speed: dir*3, steering: maxSteer }, input = command(dir, 1);
      const ref = { ...spec.create(), ...start };
      for (let i=0; i<120 && ref.distance<1.38; i++) spec.advance(ref, input, 1/120, []);
      expect(ref.distance).toBeGreaterThanOrEqual(1.38);
      const corner = villaTerrainAnchor(ref, w-.006, -dir*(l-.012));
      const dx = corner.x-start.x, dz = corner.z-start.z;
      expect(dx*Math.cos(start.yaw)-dz*Math.sin(start.yaw)).toBeGreaterThan(w+.18);
      expect(dir*(dx*Math.sin(start.yaw)+dz*Math.cos(start.yaw))).toBeLessThan(0);
      const refs = [box(corner.x-.012,corner.x+.012,corner.z-.012,corner.z+.012)];
      const manual = { ...spec.create(), ...start };
      for (let i = 0; i < 40 && !manual.contact; i++) spec.advance(manual, input, 1/30, refs);
      expect(manual.collisions).toBe(1); // not an invented near-miss outside the real swept body
      const r = rig(vehicle,start);
      for (let i = 0; i < 70; i++) r.tick(dir, .08, refs,input);
      expect(r.car.collisions).toBe(0); expect(r.car.speed).toBe(0); expect(r.memory.waiting).toBe(true);
      expect(r.car.distance).toBeLessThan(manual.distance);
      refs[0]!.minX += 9; refs[0]!.maxX += 9;
      expect(r.tick(dir, .08, refs,input).waiting).toBe(false); expect(dir*r.car.speed).toBeGreaterThan(0);
    }
  });

  it('allows for the measured wheel slew during a steering reversal, not a teleport to the new lock', () => {
    const spec=VILLA_ROAD_SPECS.pickup, l=spec.limits;
    for (const dir of polarities) {
      const start={x:33,z:23,yaw:-.31,speed:dir>0?5:-3.3,steering:l.maxSteer}, input=command(dir,-1);
      const ref={...spec.create(),...start};
      const target=dir>0?1.75:1.05;
      for(let i=0;i<120 && ref.distance<target;i++) spec.advance(ref,input,1/120,[]);
      expect(ref.distance).toBeGreaterThanOrEqual(target);
      const corner=villaTerrainAnchor(ref,-l.halfWidth+.012,dir*(l.halfLength-.014));
      const refs=[box(corner.x-.018,corner.x+.018,corner.z-.018,corner.z+.018)];
      const manual={...spec.create(),...start};
      for(let i=0;i<30 && !manual.contact;i++) spec.advance(manual,input,.05,refs);
      expect(manual.collisions).toBe(1);
      const r=rig('pickup',start); let intervened=false;
      for(let i=0;i<35;i++) { if(r.tick(dir,.05,refs,input).input.throttle===0) intervened=true; }
      expect(intervened).toBe(true); expect(r.car.collisions).toBe(0);
    }
  });

  it('looks around an upcoming bend rather than extrapolating the current straight wheel angle', () => {
    const spec = VILLA_ROAD_SPECS.car, {halfLength: l, halfWidth: w} = spec.limits;
    const start = { x: 33, z: 17, speed: 10, yaw:0 }, radius = 10;
    const lane = (metres: number): VillaDrivingPose => {
      const a = -Math.max(0, metres-1.8)/radius;
      return { x: start.x+radius*(Math.cos(a)-1), z: start.z+Math.min(metres,1.8)-radius*Math.sin(a), yaw:a };
    };
    const angle = Math.atan(spec.limits.wheelbase/radius)/spec.limits.maxSteer;
    const raw = (car: VillaDrivingState) => command(1, car.distance<1.8 ? 0 : angle);
    const manual = { ...spec.create(), ...start };
    for(let i=0;i<45 && manual.distance<5.3;i++) spec.advance(manual, raw(manual), .05, []);
    expect(manual.distance).toBeGreaterThanOrEqual(5.3);
    const p = villaTerrainAnchor(manual, -w+.025, l-.035), refs = [box(p.x-.035,p.x+.035,p.z-.035,p.z+.035)];
    expect(p.x).toBeLessThan(start.x-w-.3);
    const unsensed = { ...spec.create(), ...start };
    for(let i=0;i<45 && !unsensed.contact && unsensed.distance<8;i++) spec.advance(unsensed, raw(unsensed), .05, refs);
    expect(unsensed.collisions).toBe(1);
    const r = rig('car', start), preview = (d:number) => lane(r.car.distance+d);
    const noMap = applyVillaTourClearance(createVillaTourClearance(), 'car', r.car, raw(r.car), 1, .05, refs);
    expect(noMap.input.throttle).toBe(1);
    expect(r.tick(1, .05, refs, raw(r.car), preview).input.throttle).toBe(0);
    for (let i = 0; i < 100; i++) r.tick(1, .05, refs, raw(r.car), preview);
    expect(r.car.collisions).toBe(0); expect(r.car.speed).toBe(0);
  });

  it('uses signed momentum, not the requested next gear, and never stops solely for a near side or upstairs prop', () => {
    const r = rig('pickup', {x:33,z:23,yaw:.62,speed:-3}), {halfLength:l,halfWidth:w} = r.spec.limits;
    const dot = (side:number, along:number, bottom=0) => {
      const q = villaTerrainAnchor(r.car, side, along); return box(q.x-.002,q.x+.002,q.z-.002,q.z+.002,bottom,bottom+.4);
    };
    const refs = [dot(w+.024,-.3),dot(-w-.02,-2.2),dot(0,l+.018),dot(0,-l-.2,3.6),dot(0,-l-.2,-.5)];
    expect(r.tick(1, .05, refs).waiting).toBe(false);
    const realRear = dot(0,-l-.9), raw = command(1), preview = () => { throw new Error('forward plan while rolling backward'); };
    expect(r.tick(1, .05, [realRear,...refs], raw, preview).reason).toBe('obstacle');
  });

  it('can pull away from a bumper already flush against the trailing face, but not drive into it', () => {
    for (const dir of polarities) {
      const r=rig('car',{x:33,z:22,speed:0}), rear=r.car.z-dir*r.spec.limits.halfLength;
      const refs=[box(32,34,Math.min(rear,rear-dir*.4),Math.max(rear,rear-dir*.4))];
      const into = applyVillaTourClearance(r.memory,'car',r.car,command(-dir),dir===1?-1:1,.08,refs);
      expect(into.waiting).toBe(true);
      expect(r.tick(dir,.08,refs).waiting).toBe(false);
      expect(r.car.speed*dir).toBeGreaterThan(0); expect(r.car.collisions).toBe(0);
    }
  });

  it.each(VILLA_ROAD_VEHICLES)('%s can pass its actual garage jambs alongside the other parked fleet', vehicle => {
    const r = rig(vehicle, {}), refs = [...VILLA_WALL_COLLIDERS, ...VILLA_ROAD_VEHICLES.filter(id => id !== vehicle).map(id => {
      const s=VILLA_ROAD_SPECS[id], p=s.create(), l=s.limits;
      return box(p.x-l.halfWidth,p.x+l.halfWidth,p.z-l.halfLength,p.z+l.halfLength,0,l.height);
    })];
    for (let i = 0; i < 120; i++) expect(r.tick(1,1/30,refs).waiting).toBe(false);
    expect(r.car.z).toBeGreaterThan(17); expect(r.car.collisions).toBe(0);
  });

  it('reads distant refs once per decision, bounds preview work and sees both moved and newly inserted obstacles', () => {
    const r = rig('car',{x:56,z:0,speed:50}), n = 1800;
    let farReads = 0, previews = 0, furthest = 0;
    // Half the props are inside the 180 km/h reach square, but next to the
    // projected highway strip, not in it. None may be rescanned at 96 poses.
    const far = Array.from({length:n}, (_,i):VillaCollider => {
      const x=i%2 ? 34 : 999;
      return { ...box(x,x+1,28,30), get minX() { farReads++; return x; } };
    });
    const moving = box(500,501,10,10.1), refs = [box(57.3,58,1,30), ...far, moving];
    const query = () => applyVillaTourClearance(r.memory,'car',r.car,command(1),1,.25,refs,d=>{
      previews++; furthest=Math.max(furthest,d); return {x:r.car.x,z:r.car.z+d,yaw:0};
    });
    expect(query().waiting).toBe(false); expect(farReads).toBe(n);
    expect(previews).toBeGreaterThan(0); expect(previews).toBeLessThanOrEqual(96); expect(furthest).toBeLessThan(180);
    moving.minX=55; moving.maxX=57; expect(query().waiting).toBe(true);
    moving.minY=30; moving.maxY=31; expect(query().waiting).toBe(false);
    refs.push(box(55,57,18,18.002)); expect(query().waiting).toBe(true);
    refs.pop(); expect(query().waiting).toBe(false); expect(farReads).toBe(n*5);
  });
});
