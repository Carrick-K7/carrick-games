import * as THREE from 'three';
import { expect, it } from 'vitest';
import { logBasket, seasonedSplit, storedCount, storeCuts } from '../src/villaFireStore.js';
import { cache, support } from './villaSupportingFaces.js';
import { VILLA_FIREPLACE_WALL, VILLA_TEA_BAR } from '../src/villaLivingLayout.js';
import { PLAYER_RADIUS } from '../src/villaWorld.js';
import { createHash } from 'node:crypto';

it('lays five individually cut dry splits across both straps and both top billets without crowding the tea bar',()=>{
  const cradle=logBasket(),logs=Array.from({length:storedCount},(_,i)=>seasonedSplit(i));
  const timber=logs.map(cache),rack=cache(cradle);
  const left=1.44, right=VILLA_TEA_BAR.x-VILLA_TEA_BAR.width/2-VILLA_FIREPLACE_WALL.x;
  try{
    expect(right-left).toBeLessThan(2*PLAYER_RADIUS);
    expect(logs).toHaveLength(5);
    const rings=new Set<string>();
    for(const g of [cradle,...logs]){
      g.computeBoundingBox();
      const b=g.boundingBox!;
      expect(b.min.x).toBeGreaterThan(left+.008);
      expect(b.max.x).toBeLessThan(right-.008);
      expect(b.min.z).toBeGreaterThan(-.10);
      expect(b.max.z).toBeLessThan(VILLA_TEA_BAR.z+VILLA_TEA_BAR.depth/2);
      expect(b.max.y).toBeLessThan(.46);
      const p=g.getAttribute('position'),n=g.getAttribute('normal');
      const a=new THREE.Vector3(),b0=a.clone(),c=a.clone(),dir=a.clone(),avg=a.clone();
      let area=1,dot=1;
      for(let i=0;i<p.count;i+=3){
        a.fromBufferAttribute(p,i);
        b0.fromBufferAttribute(p,i+1).sub(a);
        c.fromBufferAttribute(p,i+2).sub(a);
        dir.crossVectors(b0,c);area=Math.min(area,dir.length()/2);
        avg.fromBufferAttribute(n,i).add(a.fromBufferAttribute(n,i+1)).add(b0.fromBufferAttribute(n,i+2));
        dot=Math.min(dot,dir.normalize().dot(avg.normalize()));
      }
      expect(area,'surface '+logs.indexOf(g)).toBeGreaterThan(1e-10);
      expect(dot,"surface "+logs.indexOf(g)).toBeGreaterThan(.35);
      if(g!==cradle)rings.add(createHash('sha256').update(new Uint8Array(p.array.buffer)).digest('hex'));
    }
    expect(rings.size).toBe(5);
    expect(cradle.boundingBox!.min.y).toBeCloseTo(0,7);
    const under=[[rack],[rack],[timber[0]],[timber[1]],[timber[2],timber[3]]];
    for(const [i,g] of logs.entries()){
      for(const below of under[i]){
        const top=support(below,g,0,0)[0];
        expect(Math.abs(top.dy),'contact '+i).toBeLessThan(.000001);
      }
      if(i%2===1)expect(g.boundingBox!.min.x).toBeGreaterThan(logs[i-1].boundingBox!.max.x);
    }
    const ray=new THREE.Raycaster(),m=new THREE.MeshBasicMaterial();
    const rackMesh=new THREE.Mesh(cradle,m);
    try{
      for(const z of [.023,.301]){
        for(const x of [1.495,1.789]){
          ray.ray.origin.set(x,-.05,z);ray.ray.direction.set(0,1,0);
          expect(ray.intersectObject(rackMesh)[0]?.point.y).toBeCloseTo(0,6);
        }
        for(const x of [1.561,1.721]){
          ray.ray.origin.set(x,.1,z);ray.ray.direction.set(0,-1,0);
          expect(ray.intersectObject(rackMesh)[0]?.point.y).toBeCloseTo(.062,6);
          ray.ray.direction.set(0,1,0);ray.ray.origin.y=.055;
          const wood=new THREE.Mesh(logs[x<1.64?0:1],m);
          expect(ray.intersectObject(wood)[0]?.point.y).toBeCloseTo(.062,6);
        }
      }
    }finally{m.dispose();}
  }finally{[...logs,cradle].forEach(g=>g.dispose());}
});

it('reserves isolated, non-degenerate cuts for the stored end grain and each length of bark',()=>{
  const rectangles:THREE.Box2[]=[];
  for(let id=0;id<storedCount;id++){
    const g=seasonedSplit(id),uv=g.getAttribute('uv1'),q=g.getAttribute('uv2');
    try{
      let width=1,area=1,gap=4096,mixed=0;
      const cuts=storeCuts(id);
      for(const [x,y,w,h] of cuts){
        const b=new THREE.Box2(new THREE.Vector2(x+.5,y+.5),new THREE.Vector2(x+w-.5,y+h-.5));
        for(const other of rectangles)expect(b.intersectsBox(other)).toBe(false);
        rectangles.push(b);
      }
      for(let i=0;i<q.count;i+=3){
        const det=(t:THREE.BufferAttribute|THREE.InterleavedBufferAttribute)=>Math.abs(
          (t.getX(i+1)-t.getX(i))*(t.getY(i+2)-t.getY(i))-
          (t.getX(i+2)-t.getX(i))*(t.getY(i+1)-t.getY(i)));
        width=Math.min(width,det(uv));area=Math.min(area,det(q));
        const part=Math.floor(uv.getY(i)/4);
        const cut=cuts.find(([x,y,w,h])=>q.getX(i)*4096>x&&q.getX(i)*4096<x+w&&q.getY(i)*4096>y&&q.getY(i)*4096<y+h)!;
        const [x,y,w,h]=cut;
        for(let j=i;j<i+3;j++){
          if(part!==Math.floor(uv.getY(j)/4)||part<4||part>5)mixed++;
          const a=q.getX(j)*4096-x,b=q.getY(j)*4096-y;
          gap=Math.min(gap,a,b,w-a,h-b);
        }
      }
      expect(mixed).toBe(0);
      expect(area).toBeGreaterThan(1e-10);
      expect(width).toBeGreaterThan(1e-9);
      expect(gap).toBeGreaterThan(23.99);
    }finally{g.dispose();}
  }
});
