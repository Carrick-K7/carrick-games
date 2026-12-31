import { Buffer } from 'node:buffer';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cutFaces, joinStock, measureStock, placeStock, smoothStock } from '../src/villaGeometryAssembly.js';
import { indexVillaRigidSurfaces } from '../src/villaIndexedSurface.js';
import { frontAt } from '../src/villaBowFront.js';
import { standCuts } from '../src/villaStandCuts.js';

const bytes = (a: THREE.TypedArray) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
function sameBuffer(a: THREE.BufferAttribute, b: THREE.BufferAttribute) {
  expect(a.constructor).toBe(b.constructor);
  expect(a.array.constructor).toBe(b.array.constructor);
  expect([a.itemSize,a.version,a.normalized,a.name,a.gpuType]).toEqual([b.itemSize,b.version,b.normalized,b.name,b.gpuType]);
  expect(bytes(a.array).equals(bytes(b.array))).toBe(true);
}
function sameMesh(a: THREE.BufferGeometry, b: THREE.BufferGeometry) {
  expect(a.groups).toEqual(b.groups);
  expect(a.boundingBox).toEqual(b.boundingBox);
  expect(a.boundingSphere).toEqual(b.boundingSphere);
  expect(a.index === null).toBe(b.index === null);
  if (b.index) sameBuffer(a.index!, b.index);
  expect(Object.keys(a.attributes)).toEqual(Object.keys(b.attributes));
  for (const k in b.attributes) sameBuffer(a.attributes[k] as THREE.BufferAttribute,b.attributes[k] as THREE.BufferAttribute);
}
const stock = () => new THREE.BufferGeometry().copy(new THREE.TorusGeometry(.344, .0137, 9, 37, 4.12));

describe('Furnishing cutters match the renderer before first upload', () => {
  it('places both streams in the same local frame, including zero normals and mirrored scales', () => {
    const g = stock();
    g.attributes.normal.setXYZ(3,0,0,0);
    g.computeBoundingBox(); g.computeBoundingSphere();
    const ref=g.clone();
    for (const frame of [
      new THREE.Matrix4().makeRotationY(-.37).setPosition(1.37,2,-.98),
      new THREE.Matrix4().makeScale(-1,3.44,.28),
      new THREE.Matrix4().makeShear(.01,.8,.5,.04,.24,.6),
      new THREE.Matrix4().makeScale(.27,0,1)
    ]) {
      expect(placeStock(g,frame)).toBe(g);
      sameMesh(g,ref.applyMatrix4(frame));
    }
  });

  it('keeps tangent and morph data on the Three path', () => {
    const g=stock();
    g.computeTangents();
    g.morphAttributes.position=[g.attributes.position.clone().setXYZ(0,3,1,2)];
    const ref=g.clone();
    const m=new THREE.Matrix4().makeRotationX(.75);
    placeStock(g,m); measureStock(g);
    ref.applyMatrix4(m); ref.computeBoundingBox(); ref.computeBoundingSphere();
    sameMesh(g,ref);
  });

  it('bounds even unreferenced positions without introducing unwanted caches', () => {
    const g=stock().setIndex([0,1,2]);
    g.attributes.position.setXYZ(4,-26,33,8);
    const ref=g.clone();
    measureStock(g,false,true); ref.computeBoundingSphere(); sameMesh(g,ref);
    measureStock(g,true,false); ref.computeBoundingBox(); sameMesh(g,ref);
  });

  it('expands corner data without moving the material boundaries', () => {
    const g=new THREE.BoxGeometry(.8,1.2,.3,3,4,5);
    g.setAttribute('uv1',g.attributes.uv.clone());
    sameMesh(cutFaces(g),g.toNonIndexed());
    const flat=cutFaces(g);
    expect(cutFaces(flat)).toBe(flat);
    g.setAttribute('color',new THREE.Uint8BufferAttribute(g.attributes.position.count*4,4,true));
    sameMesh(cutFaces(g),g.toNonIndexed());
  });

  it('accumulates face normals in native order with and without an existing normal stream', () => {
    for (const g of [stock(),stock().deleteAttribute('normal'),stock().toNonIndexed()]) {
      if(g.index)g.index.setXYZ(0,0,0,0);
      const ref=g.clone();
      smoothStock(g); ref.computeVertexNormals(); sameMesh(g,ref);
      smoothStock(g); ref.computeVertexNormals(); sameMesh(g,ref);
    }
  });

  it('keeps first-use order for assembled, packed and unindexed stock', () => {
    const packed=stock();
    packed.setAttribute('uv1',new THREE.Uint16BufferAttribute(packed.attributes.uv.count*2,2,true));
    for (const g of [stock(),packed,stock().toNonIndexed()]) {
      const pieces=[g,g.clone().translate(.22,.133,.9)];
      sameMesh(joinStock(pieces)!,mergeGeometries(pieces,false)!);
    }
  });

  it('chooses the index width by the last referenced vertex, reserving 65535', () => {
    function strip(n:number) {
      return new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(n*3,3)).setIndex([0,2,1]);
    }
    for (const first of [65532,65533]) {
      const pieces=[strip(first),strip(11)];
      sameMesh(joinStock(pieces)!,mergeGeometries(pieces,false)!);
    }
  });

  it('does not weld a colour seam when all four texture charts overlap', () => {
    // The second case exhausts the short-key probe budget and starts over.
    for (const period of [3,97]) {
      const count=65538, g=new THREE.BufferGeometry();
      g.userData.villaRigidBatch=true;
      for(const key of ['position','normal','color','uv','uv1','uv2','uv3']) {
        const size=key.startsWith('uv')?2:3;
        g.setAttribute(key,new THREE.Float32BufferAttribute(count*size,size));
      }
      const red=g.attributes.color;
      for(let i=0;i<count;i++)red.setX(i,i%period);
      const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true}));
      expect(indexVillaRigidSurfaces(mesh)).toEqual({before:count,after:period});
      expect(g.index!.array.every((k,i)=>k===i%period)).toBe(true);
      expect(bytes(cutFaces(g).attributes.color.array).equals(bytes(red.array))).toBe(true);
    }
  });

  it('finds the same bent-leaf section at and between all die stations', () => {
    const blade=standCuts.blade;
    for(let i=1;i<blade.length;i++) {
      const [a,b]=blade[i-1],[s,t]=blade[i];
      expect(s).toBeGreaterThan(a);
      for(const fraction of [.25,.5,.75]) {
        const x=THREE.MathUtils.lerp(a,s,fraction)/1000;
        expect(frontAt(x)).toBe(.001*THREE.MathUtils.lerp(b,t,(1000*x-a)/(s-a)));
      }
      const edge=s/1000;
      expect(frontAt(edge)).toBeCloseTo(.001*t,14);
    }
    expect(()=>frontAt((blade.at(-1)![0]+1)/1000)).toThrow('Past the bent leaf');
  });
});
