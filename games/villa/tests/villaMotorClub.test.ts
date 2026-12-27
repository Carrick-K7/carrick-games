import { describe, it, expect } from 'vitest';
import { VILLA_ROAD_VEHICLES, VILLA_ROAD_SPECS } from '../src/villaFleet.js';
import { villaRoadPanelsFor, villaRoadPanelSweep, createVillaRoadPanels, villaRoadPanelValues } from '../src/villaRoadPanels.js';
import { garageInterlock, roadExposure, roomForPanel, lapClock, sectorClock, garageCamera, garageView } from '../src/villaMotorClub.js';
import { villaRoadView } from '../src/villaRoadSight.js';
import { createRide } from '../src/villaSuspension.js';

describe('collection interlocks and viewing',()=>{
  for(const id of VILLA_ROAD_VEHICLES){
    const car=VILLA_ROAD_SPECS[id].create();
    it(id+' reserves the swing volume beside the parked vehicle and below a low ceiling',()=>{
      for(const k of villaRoadPanelsFor(id)){
        expect(roomForPanel(id,k,car,[])).toBe(true);
        if(k.endsWith('Window'))continue;
        const a=villaRoadPanelSweep(id,k,car),p=a[a.length>>1];
        const obstacle={minX:p.x-.06,maxX:p.x+.06,minZ:p.z-.06,maxZ:p.z+.06,minY:p.y,maxY:p.y+p.height};
        expect(roomForPanel(id,k,car,[obstacle])).toBe(false);
        expect(roomForPanel(id,k,car,[],{x:p.x,y:p.y,z:p.z})).toBe(false);
        expect(roomForPanel(id,k,car,[{...obstacle,minY:6,maxY:6.4}])).toBe(true);
      }
    });
    it(id+' holds the car while a lid or powered top travels, allows finished top positions and glazing',()=>{
      const targets=createVillaRoadPanels()[id],p=villaRoadPanelValues(0);
      for(const k of villaRoadPanelsFor(id))p[k]=Number(targets[k]);
      expect(garageInterlock(id,targets,p)).toBe(false);
      expect(roadExposure(id,targets,p)).toBe(id==='cabriolet'?1:0);
      for(const k of villaRoadPanelsFor(id)){
        if(k==='driverDoor')continue;
        const start=p[k],prev=targets[k];
        targets[k]=!prev;
        expect(garageInterlock(id,targets,p)).toBe(!k.endsWith('Window'));
        p[k]=.5;
        expect(garageInterlock(id,targets,p)).toBe(!k.endsWith('Window'));
        p[k]=Number(targets[k]);
        expect(garageInterlock(id,targets,p)).toBe(!k.endsWith('Window')&&k!=='roof');
        p[k]=start;targets[k]=prev;
      }
    });
    it(id+' keeps the camera bounded on narrow and wide viewports, seat follows the body',()=>{
      const c=garageCamera(id);
      for(const angle of [0,.8,1.5,2,3.1])for(const ratio of [.41,1.6,2.5]){
        const v=garageView({...c,angle},car,ratio,[]);
        expect(v.fov).toBeLessThanOrEqual(128);expect(v.fov).toBeGreaterThan(17);
        expect(Math.abs((v.x-car.x)*Math.cos(v.yaw)-(v.z-car.z)*Math.sin(v.yaw))).toBeLessThan(1e-6);
      }
      const still=villaRoadView(id,car,Math.PI,-.09),ride=createRide();
      expect(villaRoadView(id,car,Math.PI,-.09,ride)).toEqual(still);
      ride.roll.angle=.025;ride.pitch.angle=.03;
      const eye=villaRoadView(id,car,Math.PI,-.09,ride);
      expect(Math.abs(eye.roll)).toBeGreaterThan(.005);expect(Math.abs(eye.roll)).toBeLessThan(.025);
      expect(Math.hypot(eye.x-still.x,eye.y-still.y,eye.z-still.z)).toBeLessThan(.08);
    });
  }
  it('carries the lap clock at minute edges and reports each sector duration',()=>{
    expect(lapClock(NaN)).toBe('—');expect(lapClock(59.9997)).toBe('1:00.000');
    expect(sectorClock({time:517.012,splits:[168.01,349.005]})).toEqual(['2:48.010','3:00.995','2:48.007']);
  });
});
