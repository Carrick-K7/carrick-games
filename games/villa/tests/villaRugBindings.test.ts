import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { woolRug } from '../src/villaFurnitureAccents.js';
import { tieBundle, tieEdges } from '../src/villaRugBindings.js';
import { dress } from '../src/villaUpholsteryFinish.js';
import { VillaCloseStock } from '../src/villaCloseStock.js';

function checkFaces(g:THREE.BufferGeometry,name:string){
  const uv=g.getAttribute('uv'),p=g.getAttribute('position'),n=g.getAttribute('normal'),idx=(i:number)=>g.index?.getX(i)??i;
  const pt=(i:number)=>new THREE.Vector3().fromBufferAttribute(p,i);
  let area=Infinity,dye=Infinity,surface=Infinity;
  for(let i=0;i<(g.index?.count??p.count);i+=3){
    const a=idx(i),b=idx(i+1),c=idx(i+2);
    const d=(uv.getX(b)-uv.getX(a))*(uv.getY(c)-uv.getY(a))-(uv.getY(b)-uv.getY(a))*(uv.getX(c)-uv.getX(a));
    dye=Math.min(dye,Math.abs(d));
    area=Math.min(area,pt(b).sub(pt(a)).cross(pt(c).sub(pt(a))).length());
    surface=Math.min(surface,new THREE.Vector3().fromBufferAttribute(n,a).length());
  }
  expect(area,name).toBeGreaterThan(1e-10);expect(dye,name).toBeGreaterThan(1e-12);
  expect(surface,name).toBeGreaterThan(.99);
}

it('keeps dye area across rolled hems, sides, backs, both lashings and the cut faces of the seven loose yarns',()=>{
  const cuts=[woolRug(6.1,4.038,.028,4,.018),woolRug(6.6,4.388,.010,-1,.0049)];
  for(const detailed of [false,true])cuts.push(tieBundle(detailed),dress(tieBundle(detailed),'flax'));
  try{
    cuts.forEach((g,i)=>checkFaces(g,'cut '+i));
    for(const [i,bed] of [.018,.0049].entries()){
      cuts[i].computeBoundingBox();
      expect(cuts[i].boundingBox!.min.y+bed).toBeCloseTo(.0005,6);
    }
    for(const i of [2,4]){
      const g=cuts[i],p=g.getAttribute('position');
      const tips=new Set<number>();
      g.computeBoundingBox();expect(g.boundingBox!.min.y).toBeGreaterThan(0);
      expect(g.boundingBox!.min.z).toBeCloseTo(-.009,6);
      for(let j=0;j<p.count;j++)if(p.getZ(j)>.039)tips.add(p.getZ(j));
      expect(tips.size).toBeGreaterThanOrEqual(i===4?7:1);
      expect(p.count/3).toBe(i===4?1766:68);
    }
  }finally{cuts.forEach(g=>g.dispose());}
});

it('keeps the difference between coarse and fine tips within the one-pixel switch distance',()=>{
  const cuts=[tieBundle(false),tieBundle(true)];
  function triangles(g:THREE.BufferGeometry){
    const p=g.getAttribute('position');
    const at=(i:number)=>new THREE.Vector3().fromBufferAttribute(p,i);
    return Array.from({length:p.count/3},(_,i)=>new THREE.Triangle(at(i*3),at(i*3+1),at(i*3+2)));
  }
  const nearest=new THREE.Vector3(),pt=new THREE.Vector3();
  // Sample both ways. Ends as well as face interiors must be close.
  // The transformed warp includes up to 0.142 of shear from the knot.
  const subs=4;
  try{
    for(const [i,g] of cuts.entries()){
      const coarse=triangles(g),fine=triangles(cuts[1-i]);let error=0;
      for(const t of coarse)for(let j=0;j<=subs;j++)for(let k=0;k<=subs-j;k++){
        pt.copy(t.a).multiplyScalar(1-(j+k)/subs).addScaledVector(t.b,j/subs).addScaledVector(t.c,k/subs);
        let d=1;
        for(const other of fine)d=Math.min(d,other.closestPointToPoint(pt,nearest).distanceToSquared(pt));
        error=Math.max(error,d);
      }
      expect(Math.sqrt(error)*1.30).toBeLessThan(.007);
    }
  }finally{cuts.forEach(g=>g.dispose());}
});

it('follows the two real hems in a rotated frame and restores their shared dies on exceptions and disposal',()=>{
  const root=new THREE.Group(),stock=new VillaCloseStock(),add=tieEdges(root,stock),m=new THREE.MeshStandardMaterial();
  const frame=new THREE.Matrix4().makeRotationY(Math.PI/2).setPosition(28,3.6,2);
  for(const pos of [0,34])add(frame,pos,.018,0,6.1,4.15,.018,m,true);
  const [a,b]=root.children as THREE.InstancedMesh[],far=a.geometry;
  expect(far).toBe(b.geometry);
  const camera=new THREE.PerspectiveCamera(64,1,.065,900);
  const origin=new THREE.Vector3(0,0,-2).applyMatrix4(frame);camera.position.copy(origin);
  let fine!:THREE.BufferGeometry;
  try{
    expect(()=>stock.draw(camera,()=>{
      fine=a.geometry;expect(fine).not.toBe(far);expect(b.geometry).toBe(far);
      throw Error('exit');
    })).toThrow('exit');
    expect(a.geometry).toBe(far);
    camera.position.copy(new THREE.Vector3(0,4.5,-2).applyMatrix4(frame));
    stock.draw(camera,()=>expect(a.geometry).toBe(far),464);
    stock.draw(camera,()=>expect(a.geometry).toBe(fine),2160);
    camera.zoom=2.4;camera.updateProjectionMatrix();
    stock.draw(camera,()=>expect(a.geometry).toBe(fine),464);
    const spy=vi.fn();fine.addEventListener('dispose',spy);
    stock.withFine(()=>{expect(a.geometry).toBe(fine);expect(b.geometry).toBe(fine);});
    expect(b.geometry).toBe(far);
    far.dispose();b.geometry.dispose();expect(spy).toHaveBeenCalledTimes(1);
  }finally{a.dispose();b.dispose();m.dispose();}
});

it('uses both fringe envelopes, including off-axis eyes, and leaves disabled shadow guides alone',()=>{
  const a=new THREE.Box3(new THREE.Vector3(-1,-.1,-.2),new THREE.Vector3(1,.1,.2));
  const b=a.clone().translate(new THREE.Vector3(0,0,3));
  const stock=new VillaCloseStock(), ends=new THREE.Mesh(), shade=new THREE.Mesh();
  stock.enclose(ends,[a,b]);
  stock.enclose(shade,[a.clone().union(b)],12.02);
  const eye=new THREE.PerspectiveCamera(42,1,.01,500);
  const inspect=(x:number,y:number,z:number,aim:number,detail:boolean,ground:boolean)=>{
    eye.position.set(x,y,z);
    eye.lookAt(0,0,aim);
    stock.draw(eye,()=>expect([ends.visible,shade.visible]).toEqual([detail,ground]));
  };
  try{
    inspect(0,4,15,2,true,false);
    inspect(0,1,3.8,3,true,true);
    inspect(0,1,1.5,1.5,false,true);
    eye.setViewOffset(4000,2000,0,0,100,100);
    // The continuous ground strip can conservatively overlap even if
    // neither row of threads does. Moving back clears all three boxes.
    inspect(0,1,3.8,3,false,true);
    inspect(0,4,7,3,false,false);
    eye.clearViewOffset();
    ends.position.y=125;
    shade.visible=false;
    expect(()=>stock.draw(eye,()=>{
      expect(ends.visible).toBe(false);expect(shade.visible).toBe(false);
      throw Error('restore both');
    })).toThrow('restore both');
    expect(ends.visible).toBe(true);expect(shade.visible).toBe(false);
    ends.castShadow=true;
    inspect(0,1,3.8,3,true,false);
    ends.castShadow=false;
    ends.frustumCulled=false;
    inspect(0,1,3.8,3,true,false);
    expect(()=>stock.enclose(ends,[a])).toThrow();
  }finally{ends.geometry.dispose();ends.material.dispose();shade.geometry.dispose();shade.material.dispose();}
});
