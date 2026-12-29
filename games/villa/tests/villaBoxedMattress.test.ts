import * as THREE from 'three';
import {describe,it,expect} from 'vitest';
import {bearing,deepMattress} from '../src/villaDeepMattress.js';

describe('Topper, sprung deck and turned welt',()=>{
  for(const [w,guest]of [[2.55,false],[2.1,true]] as const)for(const fine of [false,true]){
    it('bears on the fitted mattress '+w+' '+(fine?'close':'far'),()=>{
      const cut=deepMattress(w,guest,fine);
      const pos=cut.getAttribute('position'),uv=cut.getAttribute('uv'),normal=cut.getAttribute('normal');
      cut.computeBoundingBox();
      const box=cut.boundingBox!;
      expect(box.min.y).toBeCloseTo(.437,6);expect(box.max.y).toBeCloseTo(.807,6);
      expect(box.max.x).toBeCloseTo(w*.5,6);expect(box.max.z).toBeCloseTo(1.775,6);
      const material=new THREE.MeshStandardMaterial({side:THREE.DoubleSide}),m=new THREE.Mesh(cut,material);
      const ray=new THREE.Raycaster();
      let min=Infinity,bad=0,flat=0;
      const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),n=a.clone(),t=a.clone();
      for(let i=0;i<pos.count;i+=3){
        a.fromBufferAttribute(pos,i);b.fromBufferAttribute(pos,i+1).sub(a);c.fromBufferAttribute(pos,i+2).sub(a);
        b.cross(c);min=Math.min(min,b.length());
        n.fromBufferAttribute(normal,i).add(t.fromBufferAttribute(normal,i+1)).add(t.fromBufferAttribute(normal,i+2));
        if(!(n.dot(b)>0))bad++;
        const u=uv.getX(i),v=uv.getY(i);
        const area=(uv.getX(i+1)-u)*(uv.getY(i+2)-v)-(uv.getY(i+1)-v)*(uv.getX(i+2)-u);
        if(!(Math.abs(area)>1e-12))flat++;
      }
      const down=(x:number,z:number)=>{
        ray.set(new THREE.Vector3(x,1,z),new THREE.Vector3(0,-1,0));
        return ray.intersectObject(m)[0].point.y;
      };
      const compare=[[-.13,1.25],[.021,.73],[.09,-.67],[.47,.15],[-.478,-.142],[.54,1.11],[-.61,1.325]];
      const errors=compare.map(([x,z])=>Math.abs(down(x,z)-bearing(x,z,w,guest)));
      const edge=[];
      for(let j=0;j<17;j++){
        const theta=j*.5*Math.PI/16;
        for(const f of [.754,.814,.884,.914,.951,.969,.98,.991]){
          const x=f*w*.5-.18+.18*Math.cos(theta),z=-1.775*f+.18-.18*Math.sin(theta);
          edge.push(down(x,z)-bearing(x,z,w,guest));
        }
      }
      if(process.env.DUVET_STUDY)console.log('casing',w,fine,pos.count/3,bad,min,flat,Math.max(...errors),Math.min(...edge),Math.max(...edge));
      expect(min).toBeGreaterThan(1e-10);expect(bad).toBe(0);expect(flat).toBe(0);
      expect(Math.max(...errors)).toBeLessThan(fine?.00018:.0007);
      expect(Math.max(...edge.map(Math.abs))).toBeLessThan(fine?.00026:.00083);
      expect(down(.021,.73)).toBeCloseTo(.807,3);
      expect(down(0,1.25)).toBeCloseTo(.80596,4);
      expect(down(.02,-.12)).toBeLessThan(.806);
      cut.dispose();material.dispose();
    });
  }
});
