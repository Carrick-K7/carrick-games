import { CIRCUITS, circuitAt, circuitPose, type CircuitId, type CircuitVehicle } from '../src/villaCircuit.js';
import { circuitLimits } from '../src/villaCircuitRecords.js';
import { villaManualSteerLimit, VILLA_HANDLING, type VillaDrivingInput } from '../src/villaHandling.js';

/** Test witness only. A pure-pursuit driver issues the same analogue steering
 * and pedal requests as the touch controls. It never assigns a pose, a speed
 * or a steering angle. Call before every physics step (up to 50 ms). */
export function createCircuitDriver(id:CircuitId,vehicle:CircuitVehicle) {
  const spec=circuitLimits(vehicle);
  const tune=VILLA_HANDLING[vehicle==='car'?'sedan':vehicle==='scooter'?'motorcycle':vehicle];
  const length=CIRCUITS[id].metres, count=Math.ceil(length/2), gap=length/count;
  const speeds=new Float64Array(count);
  for(let i=0;i<count;i++) {
    const s=i*gap,a=circuitPose(id,s-9),b=circuitPose(id,s),c=circuitPose(id,s+9);
    const x=b.x-a.x,z=b.z-a.z,u=c.x-b.x,v=c.z-b.z;
    const curvature=2*Math.abs(x*v-z*u)/(Math.hypot(x,z)*Math.hypot(u,v)*Math.hypot(x+u,z+v));
    speeds[i]=Math.min(spec.maxSpeed*.96,44,Math.sqrt(6+.53*tune.grip/Math.max(.001,curvature)));
  }
  // Brake before the bends, including the first bend on a flying lap.
  for(let j=count*2-1;j>=0;j--) {
    const i=j%count;
    speeds[i]=Math.min(speeds[i],Math.sqrt(speeds[(i+1)%count]**2+2*tune.brake*.62*gap));
  }

  return (car:{x:number;z:number;yaw:number;speed:number}):VillaDrivingInput=>{
    const where=circuitAt(car);
    if(where?.id!==id||!where.onRoad)throw new Error('Witness left '+id+' at '+car.x+', '+car.z);
    const {speed,yaw}=car;
    const aim=circuitPose(id,where.s+4.9+Math.max(0,speed)*.34);
    const dx=aim.x-car.x,dz=aim.z-car.z;
    const curvature=-2*(dx*Math.cos(yaw)-dz*Math.sin(yaw))/(dx*dx+dz*dz);
    const steer=Math.atan(curvature*spec.wheelbase)/villaManualSteerLimit(speed,spec,tune);
    const target=speeds[Math.floor((where.s+Math.max(0,speed)*.12)/gap)%count];
    return {steer:Math.max(-1,Math.min(1,steer)),throttle:speed>target+.1?-1:speed<target?1:0,brake:false};
  };
}
