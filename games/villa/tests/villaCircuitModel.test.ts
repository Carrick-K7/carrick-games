import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { VILLA_ROAD_VEHICLES } from '../src/villaFleet.js';
import { southHeight } from '../src/villaSouth.js';
import { villaTerrainOrientation } from '../src/villaEstateLayout.js';
import { advanceCircuit, armCircuit, cancelCircuit, CIRCUITS, CIRCUIT_SPLITS, circuitGhostAt,
  circuitPose, createCircuitTrial, setCircuitGhost } from '../src/villaCircuit.js';
import { createCircuitModel } from '../src/villaCircuitModel.js';
import { makeCircuitGhost } from '../src/villaCircuitGhost.js';

function dispose(root:THREE.Object3D) {
  root.traverse(o=>{
    if(o instanceof THREE.Mesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  root.clear();
}

describe('the Southern timing signals and recorded cars',()=>{
  it('uses six separate silhouettes with rear and front light strips, glazing, hubs and one transparent draw each',()=>{
    const scene=new THREE.Scene(), shapes=new Set<string>();
    try {
      for (const id of [...VILLA_ROAD_VEHICLES,'scooter'] as const) {
        const {root,material}=makeCircuitGhost(scene,id);
        expect(root.children.length).toBe(1);
        const m=root.children[0] as THREE.Mesh;
        expect(m.material).toBe(material);
        expect(m.castShadow||m.receiveShadow||material.depthWrite).toBe(false);
        expect(material.transparent).toBe(true);
        const p=m.geometry.getAttribute('position'),c=m.geometry.getAttribute('color');
        const box=m.geometry.boundingBox!, span=box.getSize(new THREE.Vector3());
        expect(span.z).toBeGreaterThan(id==='scooter'?1.95:4.39);
        expect(box.min.y).toBeCloseTo(0,3);
        expect(span.x).toBeLessThan(id==='scooter'?.95:2.55);
        expect(p.count/3).toBeLessThan(6400);
        let brake=0,nose=0,glass=0,axles=0;
        for(let i=0;i<p.count;i++){
          if(!Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)+c.getX(i)))throw Error('Malformed '+id+' ghost vertex');
          if(c.getW(i)===1&&p.getZ(i)<0&&c.getX(i)>c.getY(i)*3)brake++;
          if(c.getW(i)===1&&p.getZ(i)>0&&c.getY(i)>.7)nose++;
          if(c.getW(i)<.4)glass++;
          if(p.getY(i)<.025)axles++;
        }
        expect(Math.min(brake,nose,glass,axles)).toBeGreaterThan(3);
        shapes.add(span.toArray().map(v=>v.toFixed(3)).join('/'));
      }
      expect(shapes.size).toBe(6);
    } finally {dispose(scene);}
  });

  it('places each signal at the physical line with its posts beyond the painted kerb and no bridge over the driving view',()=>{
    const scene=new THREE.Scene(), update=createCircuitModel(scene), t=createCircuitTrial();
    try {
      for(const id of ['shanghai','nordschleife'] as const) {
        armCircuit(t,id,'car');
        [0,...CIRCUIT_SPLITS[id]].forEach((s,i)=>{
          const pose=circuitPose(id,s);
          update(t,pose);
          const group=scene.getObjectByName('circuit/'+id+'/'+(i?'split-'+i:'start'))!;
          expect(group.visible).toBe(true);
          expect(group.position.toArray()).toEqual([pose.x,southHeight(pose.x,pose.z),pose.z]);
          expect(group.rotation.y).toBe(pose.yaw);
          let solids=0;
          group.traverse(o=>{
            if(!(o instanceof THREE.Mesh))return;
            const p=o.geometry.getAttribute('position');
            for(let j=0;j<p.count;j++) {
              const x=Math.abs(p.getX(j)),y=p.getY(j);
              if(!i&&y<5)throw Error('The gantry obscures the roadway');
              if(i&&y>.75) {
                if(x<CIRCUITS[id].width/2+1.1||x>CIRCUITS[id].width/2+4)throw Error('Timing post in roadway');
                solids++;
              }
            }
          });
          if(i)expect(solids).toBeGreaterThan(5);
        });
      }
      cancelCircuit(t); update(t);
      expect(scene.getObjectByName('villa/circuit-trials')!.visible).toBe(false);
    } finally {dispose(scene);}
  });

  it('uses simulation time, follows terrain and fades clear of an overlapping driver without rebuilding the mesh',()=>{
    const scene=new THREE.Scene(), update=createCircuitModel(scene), t=createCircuitTrial(), id='nordschleife';
    try {
      const trace=(n:number)=>circuitPose(id,n*2-.3);
      for(let j=0;j<=10416;j++)advanceCircuit(t,'car',trace(j),trace(j+1),.05);
      expect(t.laps).toBe(1);
      for(let j=0;j<16;j++) {
        const parked=trace(10417);
        advanceCircuit(t,'car',parked,parked,.05);
      }
      const p=circuitGhostAt(t)!;
      update(t,trace(10417));
      const name='circuit/ghost/car', ghost=scene.getObjectByName(name)!;
      expect(ghost.visible).toBe(true);
      const h=villaTerrainOrientation(p.x,p.z,p.yaw);
      expect(ghost.position.toArray()).toEqual([p.x,h.y,p.z]);
      expect(ghost.rotation.x).toBeCloseTo(h.pitch,7);
      expect(ghost.rotation.z).toBeCloseTo(h.roll,7);
      update(t,p);
      expect(ghost.visible).toBe(false);
      update(t,trace(10417));
      expect(scene.getObjectByName(name)).toBe(ghost);
      expect(ghost.visible).toBe(true);
      setCircuitGhost(t,false); update(t,trace(10417));
      expect(ghost.visible).toBe(false);
    } finally {dispose(scene);}
  });
});
