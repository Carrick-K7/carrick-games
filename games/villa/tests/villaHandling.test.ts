import { describe, expect, it } from 'vitest';
import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES } from '../src/villaFleet.js';
import { advanceVillaScooter, createVillaScooter, VILLA_SCOOTER_LIMITS } from '../src/villaScooter.js';
import { villaBikeDrive, villaDriverAxes, type VillaDrivingInput } from '../src/villaHandling.js';

const fleet = [
  ...VILLA_ROAD_VEHICLES.map(id => VILLA_ROAD_SPECS[id]),
  { id:'820RR', limits:VILLA_SCOOTER_LIMITS, create:createVillaScooter, advance:advanceVillaScooter },
];
const keys = (text = '', x = 0, y = 0): VillaDrivingInput => {
  const held = new Set(text.toLowerCase().split(' '));
  const {forward, side, bothPedals} = villaDriverAxes(held,x,y);
  return {throttle: forward, steer:side, bothPedals, handbrake:held.has('space'), brake:false};
};

describe.each(fleet)('$id driving controls', spec => {
  const onRoad = (speed=20) => ({...spec.create(), x:1300, z:900, speed});
  const hold = (car: ReturnType<typeof onRoad>, control: VillaDrivingInput, seconds:number, hz=60) => {
    for (let i=0; i<Math.round(seconds*hz); i++) spec.advance(car,control,1/hz,[]);
    expect(car.collisions).toBe(0);
  };

  it('gives the brake priority over a held throttle, also for arrow keys and mixed touch', () => {
    const pedal=onRoad();
    hold(pedal,keys('s'),.1);
    expect(pedal.speed).toBeLessThan(18.3);
    for(const control of [keys('w s'),keys('ArrowUp ArrowDown'),keys('w ArrowDown'),keys('s',0,1),keys('w',0,-1)]) {
      const car=onRoad();
      hold(car,control,.1);
      expect(car.speed).toBeCloseTo(pedal.speed,7);
      expect(car.braking).toBe(true);
      hold(car,control,1.4);
      const where=car.z;
      expect(car.speed).toBe(0);
      hold(car,keys('s'),.4);
      expect(car.z).toBe(where);
      hold(car,keys(),1/60);
      hold(car,keys('s'),.4);
      expect(car.speed).toBeLessThan(-.5);
    }
  });

  it('holds still on Space, enters reverse only on request, brakes in reverse and comes straight back to drive', () => {
    const car=onRoad();
    const foot=onRoad();
    hold(car,keys('w space'),1.5);hold(foot,keys('s'),1.5);
    expect(car.speed).toBe(0);expect(foot.speed).toBe(0);
    expect(car.distance).toBeLessThan(foot.distance*.87);
    expect(car.handbrake).toBe(true);
    hold(car,keys('w'),.1);
    expect(car.speed).toBeGreaterThan(.25);expect(car.handbrake).toBe(false);
    hold(car,keys('s'),.25);expect(car.speed).toBe(0);
    hold(car,keys(),.05);hold(car,keys('s d'),.55);
    expect(car.speed).toBeLessThan(0);expect(car.yaw).toBeGreaterThan(0);
    hold(car,keys('s w'),.2);hold(car,keys('w'),.2);
    expect(car.speed).toBe(0);
    hold(car,keys(),.05);hold(car,keys('w'),.1);
    expect(car.speed).toBeGreaterThan(.25);
  });

  it('keeps a slight thumb drift out of the drivetrain and accepts partial turns', () => {
    const car=onRoad(0);
    hold(car,keys('',.073,-.1),.25);
    expect(car.speed).toBe(0);expect(car.steering).toBe(0);
    hold(car,keys('',.5375,.55),.35);
    expect(car.speed).toBeGreaterThan(.3);
    expect(car.steering).toBeCloseTo(.5*spec.limits.maxSteer,5);
    hold(car,keys('',0,-.95),.5);expect(car.speed).toBe(0);
    hold(car,keys('',0,-.09),1/60);hold(car,keys('',0,-.95),.5);
    expect(car.speed).toBeLessThan(0);
  });

  it('turns progressively, returns to centre and reverses lock without a dead beat', () => {
    for(const speed of [3,9,20,38,spec.limits.maxSpeed]){
      const car=onRoad(speed),other=onRoad(speed);
      hold(car,keys('d'),.05);
      const tap=car.steering;
      hold(car,keys('d'),.25);
      hold(other,keys('ArrowLeft'),.30);
      expect(tap).toBeGreaterThan(0);expect(tap).toBeLessThan(car.steering*.38);
      expect(car.yaw).toBeLessThan(0);
      expect(car.yaw).toBeCloseTo(-other.yaw,5);
      expect(car.x+other.x).toBeCloseTo(2600,5);
      hold(car,keys('a'),.08333);expect(car.steering).toBeLessThan(0);
      hold(other,keys(),.10);expect(other.steering).toBeCloseTo(0,7);
      const straight=other.yaw;hold(other,keys(),.1);expect(other.yaw).toBeCloseTo(straight,12);
    }
  });

  it('brakes and changes direction consistently at 20, 30, 60 and 120 Hz', () => {
    const trial=(hz:number)=>{
      const car=onRoad(35);
      hold(car,keys('w d'),.3,hz);hold(car,keys('w a'),.1,hz);
      hold(car,keys('s'),3,hz);
      expect(car.speed).toBe(0);
      return car;
    };
    const reference=trial(120);
    for(const hz of [20,30,60]){
      const car=trial(hz);
      expect(Math.hypot(car.x-reference.x,car.z-reference.z)).toBeLessThan(.09);
      expect(Math.abs(car.yaw-reference.yaw)).toBeLessThan(.001);
    }
  });

  it('keeps a fast correction small but can sustain a bend at 72 and 140 km/h', () => {
    const sporty=spec.id==='roadster'||spec.id==='cabriolet';
    for(const kmh of [72,140]){
      const speed=kmh/3.6, car=onRoad(speed);
      const turn=()=>{
        car.speed=speed;
        spec.advance(car,keys('d'),1/60,[]);
      };
      for(let n=0;n<6;n++)turn();
      expect(Math.abs(car.yaw)).toBeLessThan(kmh===72?.031:.016);
      for(let n=0;n<12;n++)turn();
      const heading=car.yaw;
      for(let n=0;n<60;n++)turn();
      const radius=speed/Math.abs(car.yaw-heading);
      expect(car.collisions).toBe(0);
      expect(radius).toBeGreaterThan(kmh===72?25:100);
      expect(radius).toBeLessThan(kmh===72?(sporty?28:43):(sporty?108:164));
    }
  });

  it('cannot skip a thin crossing obstacle at top speed',()=>{
    const v=onRoad(spec.limits.maxSpeed);
    const barrier={minX:v.x-4,maxX:v.x+4,minZ:v.z+8.25,maxZ:v.z+8.26,minY:-100,maxY:100};
    spec.advance(v,keys('w'),.25,[barrier]);
    expect(v.contact).toBe(true);expect(v.speed).toBe(0);
    expect(v.z+spec.limits.halfLength).toBeLessThan(barrier.minZ);
    expect(v.z+spec.limits.halfLength).toBeGreaterThan(barrier.minZ-.002);
  });
});

it('takes the 820RR through six ratios and brings it upright without snapping the rider camera',()=>{
  const bike={...createVillaScooter(),x:1300,z:900,speed:20};
  expect([0,5,27,40,50,60,70].map(v=>villaBikeDrive(v).gear)).toEqual([0,1,2,3,4,5,6]);
  expect(villaBikeDrive(23.1).rpm).toBeLessThan(villaBikeDrive(22.9).rpm);
  for(let i=0;i<24;i++)advanceVillaScooter(bike,keys('d'),1/60,[]);
  expect(bike.bank).toBeGreaterThan(.50);
  for(let i=0;i<18;i++){
    const before=bike.bank!;
    advanceVillaScooter(bike,keys(),1/60,[]);
    expect(Math.abs(bike.bank!-before)).toBeLessThan(.061);
  }
  expect(bike.bank).toBe(0);expect(bike.steering).toBe(0);
});
