import * as THREE from 'three';
import { expect } from 'vitest';

export function checkSection(g:THREE.BufferGeometry,top=false) {
  const p=g.getAttribute('position'), n=g.getAttribute('normal');
  const count=g.index?.count??p.count;
  const a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3(), d=new THREE.Vector3();
  const ids=(i:number)=>g.index?.getX(i)??i;
  let area=Infinity,dot=1,rise=1;
  for(let i=0;i<(top?160*3:count);i+=3){
    const A=ids(i),B=ids(i+1),C=ids(i+2);
    a.fromBufferAttribute(p,A);
    b.fromBufferAttribute(p,B).sub(a);
    c.fromBufferAttribute(p,C).sub(a);
    d.crossVectors(b,c);
    area=Math.min(area,d.length());
    d.normalize();
    rise=Math.min(rise,d.y);
    a.fromBufferAttribute(n,A).add(b.fromBufferAttribute(n,B)).add(c.fromBufferAttribute(n,C)).normalize();
    dot=Math.min(dot,d.dot(a));
  }
  expect(area).toBeGreaterThan(1e-9);
  expect(dot).toBeGreaterThan(.4);
  if(top)expect(rise).toBeGreaterThan(0);
}
