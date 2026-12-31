import * as THREE from 'three';
import {it,expect} from 'vitest';
import {armoireCuts} from '../src/villaArmoireCuts.js';
import {doorRail,doorSection,raisedLeaf,shoeGuide} from '../src/villaArmoireFrame.js';
import {createVillaWardrobe,createVillaWardrobes,VILLA_MASTER_WARDROBE as w} from '../src/villaWardrobe.js';
import {VillaCloseStock} from '../src/villaCloseStock.js';

const width=w.width/(w.bays*w.doorsPerBay)-.024;
function survey(g:THREE.BufferGeometry){
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),d=a.clone(),n=a.clone();
  const p=g.getAttribute('position'),normal=g.getAttribute('normal');
  let volume=0,least=Infinity,inverted=0;
  for(let i=0;i<(g.index?.count??p.count);i+=3){
    const read=(k:number)=>g.index?.getX(i+k)??(i+k);
    a.fromBufferAttribute(p,read(0));b.fromBufferAttribute(p,read(1));c.fromBufferAttribute(p,read(2));
    d.crossVectors(b.sub(a),c.sub(a));
    least=Math.min(least,d.length());
    volume+=d.dot(a)/6;
    const f=[0,1,2].map(k=>n.fromBufferAttribute(normal,read(k)).dot(d));
    if(Math.max(...f)<=0)inverted++;
  }
  g.computeBoundingBox();
  return {least,volume,inverted,box:g.boundingBox!};
}

for(const fine of [false,true]){
  it('mills an open channel, four mitres and a floating panel, fine '+fine,()=>{
    const frame=armoireCuts.stile;
    const row=doorSection(fine);
    const area=Math.abs(row.slice(1).reduce((sum,[x,y],j)=>sum+row[j][0]*y-row[j][1]*x,0))*.5;
    const guide=survey(shoeGuide(fine));
    const errors=[Math.abs(area*1e6/frame.area-1),Math.abs(guide.volume*1e9/armoireCuts.guide.volume-1)];
    const rails=([0,1,2,3] as const).map(k=>doorRail(width,k,fine));
    const field=survey(raisedLeaf(width,fine));
    if(process.env.ARMOIRE_STUDY)console.log('two sections',errors,'panel',field);
    expect(Math.max(...errors)).toBeLessThan(fine?.0007:.004);
    const stats=[...rails.map(survey),field,guide];
    if(process.env.ARMOIRE_STUDY)console.log('rails',stats.map(s=>[s.volume,s.least,s.inverted]));
    for(const s of stats){
      expect(s.volume).toBeGreaterThan(0);
      expect(s.inverted).toBe(0);
      expect(s.least).toBeGreaterThan(1e-12);
    }
    const stride=(fine?9:3)*2+2;
    let gap=0;
    for(let i=0;i<4;i++){
      const a=rails[i].getAttribute('position'),b=rails[(i+1)%4].getAttribute('position');
      for(let j=0;j<a.count;j+=stride){
        const u=new THREE.Vector3().fromBufferAttribute(a,j+stride-1);
        const v=new THREE.Vector3().fromBufferAttribute(b,j);
        gap=Math.max(gap,u.distanceTo(v));
      }
    }
    expect(gap).toBeLessThan(1e-7);
    expect(width*.5-field.box.max.x-.0435).toBeCloseTo(.0006,6);
    expect(field.box.max.z).toBeCloseTo(.013,7);
    expect(field.box.min.z).toBeCloseTo(-.013,7);
    expect(guide.box.min.z).toBeCloseTo(.363,6);
    expect(guide.box.max.z).toBeCloseTo(.39,6);
  });
}

it('preserves every transform, surface and live AABB through both passes',()=>{
  const scene=new THREE.Group(),stock=new VillaCloseStock(),fixture=createVillaWardrobe(scene,stock);
  const state=createVillaWardrobes();
  const leaves=fixture.root.children.filter((o):o is THREE.InstancedMesh=>o instanceof THREE.InstancedMesh);
  const boxes=fixture.doorColliders,original=leaves.map(m=>m.geometry);
  const tally=(g:THREE.BufferGeometry)=>(g.index?.count??g.getAttribute('position').count)/3;
  const matrix=new THREE.Matrix4();
  const b=new THREE.Box3();
  expect(leaves).toHaveLength(3);
  stock.finish();
  let peak=-Infinity;
  for(let i=0;i<=48;i++){
    state.wardrobes[w.id].progress=(1-Math.cos(i*Math.PI/24))/2;
    fixture.update(state);
    const poses=leaves.map(m=>m.instanceMatrix.array.slice());
    stock.withFine(applied=>{
      if(i===0&&process.env.ARMOIRE_STUDY)console.log('variants',applied.map(({near,distant,mesh})=>[mesh.name,tally(distant),tally(near)]));
      for(const [j,mesh]of leaves.entries()){
        expect(mesh.geometry).not.toBe(original[j]);
        expect(mesh.instanceMatrix.array).toEqual(poses[j]);
        for(let k=0;k<10;k++){
          const box=boxes[k];
          mesh.getMatrixAt(k,matrix);
          b.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix);
          peak=Math.max(peak,box.minX-b.min.x,box.minY-b.min.y,box.minZ-b.min.z,
            b.max.x-box.maxX,b.max.y-box.maxY,b.max.z-box.maxZ);
        }
      }
    });
    for(const [j,mesh]of leaves.entries())expect(mesh.geometry).toBe(original[j]);
  }
  expect(peak).toBeLessThan(2e-6);
});
