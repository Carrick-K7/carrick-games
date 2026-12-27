import * as THREE from 'three';
import { expect, it } from 'vitest';
import { serviceHands } from '../src/villaServiceHands.js';
import { createGongfuWare, createGongfuLargePot, GONGFU_WARE, GONGFU_LARGE } from '../src/villaGongfuWare.js';

// Probe the actual clay and bamboo faces rather than a cylinder round the
// entire handle. Find the closest signed surface distance of each skin vertex.
function contact(skin:THREE.Mesh,fixture:THREE.Object3D) {
  const p=skin.geometry.attributes.position;
  const points=Array.from({length:p.count},(_,i)=>new THREE.Vector3()
    .fromBufferAttribute(p,i).applyMatrix4(skin.matrixWorld));
  const distances=new Float64Array(points.length).fill(Infinity);
  const box=new THREE.Box3(),face=new THREE.Triangle(),normal=new THREE.Vector3(),delta=new THREE.Vector3();
  fixture.traverse(node=>{
    if(!(node instanceof THREE.Mesh))return;
    const g=node.geometry,ix=g.index,c=g.attributes.position;
    for(let j=0;j<(ix?.count??c.count);j+=3) {
      face.a.fromBufferAttribute(c,ix?ix.getX(j):j).applyMatrix4(node.matrixWorld);
      face.b.fromBufferAttribute(c,ix?ix.getX(j+1):j+1).applyMatrix4(node.matrixWorld);
      face.c.fromBufferAttribute(c,ix?ix.getX(j+2):j+2).applyMatrix4(node.matrixWorld);
      box.setFromPoints([face.a,face.b,face.c]).expandByScalar(.004);
      face.getNormal(normal);
      for(let k=0;k<points.length;k++) {
        const v=points[k];
        if(!box.containsPoint(v))continue;
        face.closestPointToPoint(v,delta);
        delta.subVectors(v,delta);
        const d=delta.length();
        if(d<Math.abs(distances[k])) distances[k]=delta.dot(normal)<0?-d:d;
      }
    }
  });
  const gap=Math.min(...distances);
  expect(gap,fixture.name).toBeGreaterThanOrEqual(-.0001);
  expect(gap,fixture.name).toBeLessThan(.00065);
}

it('seats fingers on both lid shapes, each pot handle and the curved bamboo bail',()=>{
  const root=new THREE.Group(),hands=serviceHands(root),small=createGongfuWare(root),large=createGongfuLargePot(root);
  const {kettle,cups}=small, scoop=new THREE.Object3D();
  const call=(t:number,steep:boolean,pour:boolean,big=false)=>hands(t,steep,pour,false,big,false,kettle,
      big?large.pot:small.pot,scoop,cups[0]);
  const grips=()=>{
    let count=0;
    root.traverseVisible(m=>{if(m.name.startsWith('visitor/'))count++;});
    return count;
  };
  call(0,false,false);
  expect(grips()).toBe(0);
  for(const [big,ware,spec] of [[false,small,GONGFU_WARE],[true,large,GONGFU_LARGE]] as const){
    const {pot,lid}=ware;
    pot.rotation.z=-.94;
    pot.position.set(.393,.61,.1);
    lid.quaternion.copy(pot.quaternion);
    lid.position.set(0,spec.lidHeight,0).applyQuaternion(lid.quaternion).add(pot.position);
    call(1.85,false,true,big);
    root.updateMatrixWorld(true);
    const hand=root.getObjectByName(big?'visitor/broad-pot':'visitor/pearl-pot') as THREE.Mesh;
    expect(grips()).toBe(2);
    contact(hand,pot);contact(hand,lid);
  }
  kettle.rotation.z=-.64;kettle.position.set(-.072,.76,-.14);
  call(5,true,false);
  root.updateMatrixWorld(true);
  expect(grips()).toBe(2);
  contact(root.getObjectByName('visitor/bamboo-bail') as THREE.Mesh,kettle);
  call(3.87,true,false);
  expect(root.getObjectByName('visitor/porcelain-scoop')!.visible).toBe(true);
  call(0,false,false);
  expect(grips()).toBe(0);
});
