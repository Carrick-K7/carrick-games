import * as THREE from 'three';
import {it,expect} from 'vitest';
import { fourWayPanel } from '../src/villaSuiteVeneer.js';
import { carvedPile } from '../src/villaSuitePile.js';
import { woolRug } from '../src/villaFurnitureAccents.js';

for(const [suite,w,d,rug,h]of [['master',1.05,1.45,4.1,.026],['guest',1.70,.85,3.7,.028]]as const){
  it(suite+' matches the four veneer leaves on both grain axes at identical elevation',()=>{
    for(const steps of [6,20]){
      const leaf=fourWayPanel(w-.11336,d-.11336,.43,.00932,steps,.4817);
      const p=leaf.getAttribute('position'),uv=leaf.getAttribute('uv'),n=leaf.getAttribute('normal');
      const q=p.count/4;
      let mismatched=0,least=Infinity;
      for(let i=0;i<p.count;i++){
        const j=i%q;
        if(p.getY(i)!==p.getY(0)||Math.abs(p.getX(i))!==Math.abs(p.getX(j))||
           Math.abs(p.getZ(i))!==Math.abs(p.getZ(j))||uv.getX(i)!==uv.getX(j)||uv.getY(i)!==uv.getY(j))mismatched++;
        least=Math.min(least,n.getY(i));
      }
      expect(mismatched).toBe(0);
      expect(least).toBeGreaterThan(.9999);
      expect(p.getY(0)).toBeCloseTo(.43,6);
      const idx=leaf.index!;
      let projected=0;
      for(let i=0;i<idx.count;i+=3){
        const a=idx.getX(i+1),b=idx.getX(i+2);
        projected+=.5*(p.getZ(a)*p.getX(b)-p.getX(a)*p.getZ(b));
      }
      const target=(w-.11336)*(d-.11336)-(4-Math.PI)*.00932**2;
      expect(Math.abs(projected-target)).toBeLessThan(4e-6);
    }
  });
  it(suite+' keeps the woven border watertight and preserves every tie point and bearing',()=>{
    const span=rug-.112,w=5.4;
    const ref=woolRug(w,span,h,w-.42*rug,.017);
    const cut=carvedPile(ref.clone(),w,span);
    const p=cut.getAttribute('position'),uv=cut.getAttribute('uv'),id=cut.index!;
    const half=p.count/2,original=ref.getAttribute('position'),src=ref.getAttribute('uv');
    const edges=new Map<number,number>();
    let normals=0,least=1,tied=0,shortest=Infinity,highest=-Infinity;
    for(let i=0;i<id.count;i+=3){
      const a=id.getX(i),b=id.getX(i+1),c=id.getX(i+2);
      if(a<half&&b<half&&c===b+half)tied++;
      const area=(uv.getY(b)-uv.getY(a))*(uv.getX(c)-uv.getX(a))-
        (uv.getX(b)-uv.getX(a))*(uv.getY(c)-uv.getY(a));
      if(a<half&&b<half&&c<half&&area<=0)normals++;
      if(a>=half&&b>=half&&c>=half&&area>=0)normals++;
      least=Math.min(least,Math.abs(area));
      for(const [x,y]of [[a,b],[b,c],[c,a]]){
        const key=Math.min(x,y)*p.count+Math.max(x,y);
        edges.set(key,(edges.get(key)??0)+1);
      }
    }
    expect(normals).toBe(0);
    expect(least).toBeGreaterThan(1e-10);
    expect(tied).toBe(32);
    expect([...edges.values()].every(x=>x===2)).toBe(true);
    expect(p.count-edges.size+id.count/3).toBe(2);
    for(let i=0;i<162;i++){
      const j=i<81?i:i+half-81;
      expect(new THREE.Vector3().fromBufferAttribute(p,j)).toEqual(new THREE.Vector3().fromBufferAttribute(original,i));
      expect(uv.getX(j)).toBe(src.getX(i));
      expect(uv.getY(j)).toBe(src.getY(i));
    }
    for(let i=81;i<half;i++){
      const dist=Math.min(w*uv.getX(i),w*(1-uv.getX(i)),span*uv.getY(i),span*(1-uv.getY(i)));
      expect(dist).toBeGreaterThan(.0569);
      expect(dist).toBeLessThan(.1071);
      const pile=p.getY(i)-p.getY(i+half);
      shortest=Math.min(shortest,pile);
      highest=Math.max(highest,pile);
    }
    expect(highest-shortest).toBeGreaterThan(.0015);
    expect(shortest).toBeGreaterThan(.022);
    expect(highest).toBeLessThan(.03);
  });
}
