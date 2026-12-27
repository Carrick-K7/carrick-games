import { describe, it, expect } from 'vitest';
import { villaDriveInfo, villaEngineVoicing } from '../src/villaDrivetrain.js';
import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES, type VillaRoadVehicle } from '../src/villaFleet.js';
import { advanceRide, createRide, createSuspension, settleRide } from '../src/villaSuspension.js';

describe('collector garage power and body response',()=>{
  for(const id of VILLA_ROAD_VEHICLES){
    it(id+' has independent, bounded rpm and gear telemetry for reverse and full power',()=>{
      const {maxSpeed}=VILLA_ROAD_SPECS[id].limits;
      expect(villaDriveInfo(id,-2).gear).toBe('R');
      let prior=villaDriveInfo(id,0,1),shifts=0;
      for(let v=0;v<=maxSpeed;v+=.25){
        const now=villaDriveInfo(id,v,1);
        expect(now.rpm).toBeLessThanOrEqual(now.redline);
        if(prior.gear!==now.gear){
          expect(now.rpm).toBeLessThan(prior.rpm);shifts++;
        }
        prior=now;
      }
      if(id==='car'||id==='roadster'){
        expect(shifts).toBe(0);expect(prior.gear).toBe('D');
      }else{
        expect(shifts).toBeGreaterThanOrEqual(3);
        expect(+villaDriveInfo(id,19,.25).gear).toBeGreaterThan(+villaDriveInfo(id,19,1).gear);
      }
    });
    it(id+' feeds road, window and tyre noise independently of shaft speed',()=>{
      const v=VILLA_ROAD_SPECS[id].limits.maxSpeed;
      const at=(glass=0,slip=0)=>villaEngineVoicing(id,13,.8,v,glass,slip);
      expect(at(1).main).toBe(at().main);expect(at(1).cutoff).toBeGreaterThan(at().cutoff);
      expect(at(1).road).toBeGreaterThan(at().road);expect(at(0,.9).tyre).toBeGreaterThan(at().tyre);
      for(const n of [Infinity,NaN,-1e10,0,1e10]){
        for(const result of Object.values(villaEngineVoicing(id,n,n,n,n,n))){
          expect(Number.isFinite(result)).toBe(true);expect(result).toBeGreaterThanOrEqual(0);
        }
      }
    });
    it(id+' compresses the nose on braking, follows wrapped steering and settles on exit',()=>{
      const all=createSuspension(),ride=all[id];
      const driver=Object.assign(VILLA_ROAD_SPECS[id].create(),{speed:14,braking:true,yaw:-Math.PI+.014,distance:11});
      for(let i=0;i<35;i++)advanceRide(ride,id,{speed:14.65,yaw:Math.PI-.01},driver,1,.05);
      expect(ride.throttle).toBe(0);expect(ride.pitch.angle).toBeGreaterThan(0);
      expect(ride.roll.angle).toBeGreaterThan(0);expect(ride.roll.angle).toBeLessThan(.04);
      expect(Math.abs(ride.heave.angle)).toBeLessThan(.02);
      expect(all[id==='pickup'?'car':'pickup']).toEqual(createRide());
      for(let i=0;i<55;i++)settleRide(ride,id,.05);
      expect(ride).toEqual(createRide());
    });
  }
  it('keeps the same pitch at 20, 60 and 144 Hz and a firmer sports chassis',()=>{
    const sample=(id:VillaRoadVehicle,fps:number)=>{
      const s=createRide(),car=VILLA_ROAD_SPECS[id].create();
      for(let i=0;i<fps;i++){
        const before={...car};car.speed+=10/fps;
        advanceRide(s,id,before,car,.6,1/fps);
      }
      advanceRide(s,id,car,car,1,NaN);
      return s.pitch.angle;
    };
    expect(sample('pickup',20)).toBeCloseTo(sample('pickup',144),8);
    expect(sample('suv',20)).toBeCloseTo(sample('suv',60),8);
    expect(sample('pickup',60)).toBeLessThan(sample('cabriolet',60));
    expect(sample('pickup',60)).toBeLessThan(sample('roadster',60));
  });
});
