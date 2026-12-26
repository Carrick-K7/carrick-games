import * as THREE from 'three';
import { AirportStock } from './villaAirportStock.js';
import { villaTerrainOrientation } from './villaEstateLayout.js';
import { southHeight, type SurveyPoint } from './villaSouth.js';
import { CIRCUITS, CIRCUIT_SPLITS, circuitGhostAt, circuitPose,
  type CircuitId, type CircuitTrial, type CircuitVehicle } from './villaCircuit.js';
import { makeCircuitGhost } from './villaCircuitGhost.js';

const clear=0x82ffe2, warm=0xffc066, fault=0xff6054, ink=0x102b31;
function marker(parent:THREE.Group,id:CircuitId,index:number) {
  const p=circuitPose(id,index?CIRCUIT_SPLITS[id][index-1]:0), h=southHeight(p.x,p.z);
  const holder=new THREE.Group();
  holder.name='circuit/'+id+'/'+(index?'split-'+index:'start');
  holder.position.set(p.x,h,p.z); holder.rotation.y=p.yaw;
  parent.add(holder);
  const light=new THREE.MeshBasicMaterial({toneMapped:false,vertexColors:true});
  const led=new AirportStock(holder,'circuit/signals',light);
  if(index===0) {
    // Match the five sockets beneath the existing bilingual bridge. A thin
    // illuminated face leaves the static wayfinding and the grid untouched.
    for(let j=-2;j<=2;j++) led.put(new THREE.CircleGeometry(.204,20),0xffffff,[.6*j,5.32,-.172],[0,Math.PI,0]);
  } else {
    const stock=new AirportStock(holder,'circuit/timing-lines',new THREE.MeshBasicMaterial({vertexColors:true}));
    const half=CIRCUITS[id].width/2;
    const lift=(x:number,z:number)=>southHeight(p.x+x*Math.cos(p.yaw)+z*Math.sin(p.yaw),
      p.z-x*Math.sin(p.yaw)+z*Math.cos(p.yaw))-h;
    for(const side of [-1,1]) {
      // The verge between the kerb (+1.1) and barrier (+4) is 2.9 m wide.
      const x=side*(half+2.54), base=lift(x,0);
      stock.box(x,base+1.47,0,.13,3.06,.17,0x45575a);
      stock.box(x,base+2.40,0,1.86,1.47,.21,ink);
      stock.box(x,base+1.71,0,1.87,.06,.22,0xa2acab);
      led.box(x,base+3.06,-.113,1.78,.075,.016,0xffffff);
      led.box(x,base+1.09,-.096,.105,.61,.026,0xffffff);
      // Sign strokes are solid in world space and face the arriving driver.
      for (const digit of [0,index]) {
        const u=x+(digit?-.373:.373), y=base+2.38;
        const mask=digit===0?'abdfg':digit===1?'cf':'acdeg';
        for(const [k,dx,dy,w,r] of [
          ['a',0,.397,.52,.103],['b',.205,.203,.108,.4],['c',-.205,.203,.108,.4],
          ['d',0,0,.52,.103],['e',.205,-.203,.108,.4],['f',-.205,-.203,.108,.4],['g',0,-.397,.52,.103],
        ] as const)if(mask.includes(k))stock.box(u+dx,y+dy,-.111,w,r,.014,0xfff5d5);
      }
    }
    for(const z of [-.13,.13])stock.sheet(12,1,(u,v)=>{
      const x=half*(u*2-1),dz=z+(v-.5)*.108;
      return [x,lift(x,dz)+.079,dz];
    },0xd5e1d9,[0,1,0]);
    stock.finish();
  }
  led.finish();
  return {holder,index,light};
}

/** No physics registrations, world lights, independent clock or per-frame
 * material allocations. The scene owns the lazy track markers and replays. */
export function createCircuitModel(scene:THREE.Object3D) {
  const root=new THREE.Group();
  root.name='villa/circuit-trials'; root.visible=false; root.userData.animated=true;
  scene.add(root);
  const signs=new Map<CircuitId,ReturnType<typeof marker>[]>();
  const ghosts=new Map<CircuitVehicle,ReturnType<typeof makeCircuitGhost>>();
  let shown:ReturnType<typeof makeCircuitGhost>|undefined;
  return (trial?:CircuitTrial,player?:SurveyPoint)=>{
    if(shown)shown.root.visible=false;
    root.visible=!!(trial?.id&&player);
    if(!trial?.id||!player)return;
    const {id,vehicle}=trial;
    let set=signs.get(id);
    if(!set) {
      set=[0,1,2].map(i=>marker(root,id,i));
      signs.set(id,set);
    }
    signs.forEach((targets,key)=>{
      for(const {holder,index,light} of targets) {
        holder.visible=key===id&&Math.hypot(holder.position.x-player.x,holder.position.z-player.z)<400;
        if(holder.visible)light.color.setHex(trial.phase==='invalid'?fault:trial.phase==='ready'||index>trial.splits.length+1?warm:clear);
      }
    });
    const pose=circuitGhostAt(trial);
    if(!vehicle||!pose)return;
    const distance=Math.hypot(pose.x-player.x,pose.z-player.z);
    const alpha=THREE.MathUtils.smoothstep(distance,3.8,12)*(1-THREE.MathUtils.smoothstep(distance,175,240));
    if(alpha<=0)return;
    shown=ghosts.get(vehicle);
    if(!shown) {
      shown=makeCircuitGhost(root,vehicle);
      ghosts.set(vehicle,shown);
    }
    const ground=villaTerrainOrientation(pose.x,pose.z,pose.yaw);
    shown.root.position.set(pose.x,ground.y,pose.z);
    shown.root.rotation.set(ground.pitch,pose.yaw,ground.roll+pose.bank,ground.order);
    shown.material.opacity=.62*alpha;
    shown.root.visible=true;
  };
}
