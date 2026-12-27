import * as THREE from 'three';
import { expect, it } from 'vitest';
import { VILLA_BEDROOM_LAYOUT, VILLA_MASTER_MIRROR } from '../src/villaBedroomLayout.js';
import { VillaModelBuilder } from '../src/villaModel.js';
import { fitCeiling, fitRoomLining, roomFinishes } from '../src/villaRoomLining.js';

it('exposes the recessed crown and oak bead below both ceilings, clear of the suite fittings', () => {
  const b = new VillaModelBuilder(new THREE.Group(), 'trim');
  const m = roomFinishes();
  fitCeiling(b, m);
  fitRoomLining(b, m);
  const trim = b.finish();
  const up = new THREE.Vector3(0,1,0), north = new THREE.Vector3(0,0,-1);
  function first(x: number, y: number, z: number, direction: THREE.Vector3) {
    return new THREE.Raycaster(new THREE.Vector3(x,y,z), direction, 0, .4).intersectObject(trim)[0];
  }
  try {
    const bed = VILLA_BEDROOM_LAYOUT.master.bed;
    for (const [x, ceiling, wall, sign] of [[bed.x,6.9,.11,1],[-9,3.3,8.89,-1]]) {
      const over = (depth: number) => first(x,ceiling-.12,wall+sign*depth,up);
      expect((over(.012).object as THREE.Mesh).material).toBe(m.board);
      expect(over(.012).point.y).toBeCloseTo(ceiling-.101,5);
      expect(over(.042).point.y).toBeCloseTo(ceiling-.006,5);
      expect(over(.072).point.y).toBeCloseTo(ceiling-.076,5);
      expect(over(.13).point.y).toBeGreaterThan(over(.072).point.y);
      expect(over(.24).point.y).toBeCloseTo(ceiling,5);
    }
    const installed = (x: number) => first(x,5.85,.24,north);
    expect(installed(bed.x).point.z).toBeCloseTo(.128,5);
    expect(installed(bed.x+bed.width/2+.225).point.z).toBeCloseTo(.137,5);
    expect(installed(VILLA_MASTER_MIRROR.x)).toBeUndefined();
    expect(installed(-15.9)).toBeUndefined();
    expect(installed(-9.85)).toBeUndefined();
  } finally {
    trim.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
    for(const material of new Set([...Object.values(m.floor),m.wall,m.ceiling,m.rail,m.tile,m.ceramicJoint,m.reveals,m.board])){
      material.map?.dispose();
      material.dispose();
    }
  }
});
