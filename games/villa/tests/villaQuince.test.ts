import * as THREE from 'three';
import { describe,expect,it } from 'vitest';
import { quince } from '../src/villaQuince.js';
import { stillWater } from '../src/villaSlipGlaze.js';
import { JARS } from '../src/villaMoonJarData.js';

describe('Cut quince in the three moon jars',()=>{
  for(const id of [0,1,2])it('threads the neck and stands on the inner floor on wheel '+id,()=>{
    const scale=id===0?1:42/46;
    const limits:THREE.Box3[]=[];
    for(const near of [false,true]){
      const g=quince(id,scale,near);
      const p=g.getAttribute('position'),n=g.getAttribute('normal'),dye=g.getAttribute('color');
      const area=new THREE.Vector3(),pos=new THREE.Vector3();
      let clearance=Infinity,lim=0,minY=Infinity,maxY=0,minN=1,minDye=1;
      const clusters=new Set<number>();
      for(let j=0;j<p.count;j++){
        const {x,y,z}=pos.fromBufferAttribute(p,j).multiplyScalar(1000/scale);
        minY=Math.min(minY,y);maxY=Math.max(maxY,y);
        minN=Math.min(minN,area.fromBufferAttribute(n,j).length());
        minDye=Math.min(minDye,dye.getX(j),dye.getY(j),dye.getZ(j));
        const r=Math.hypot(x,z);
        if(y>=104&&y<=151)clearance=Math.min(clearance,41.68-r);
        if(y>=155&&dye.getX(j)>1.01){
          lim=Math.max(lim,r);
          clusters.add(Math.floor(y/16));
        }
      }
      expect(minY).toBeCloseTo(15,4);
      expect(clearance).toBeGreaterThan(10);
      expect(lim).toBeGreaterThan(155);
      expect(maxY).toBeLessThan(340);
      expect(minN).toBeGreaterThan(.998);
      expect(minDye).toBeGreaterThan(0);
      expect(clusters.size).toBeGreaterThanOrEqual(6);
      g.computeBoundingBox();
      limits.push(g.boundingBox!);
      expect(g.index!.count/3).toBeLessThan(near?26000:3000);
      const fill=stillWater(scale,near),up=fill.getAttribute('normal');
      const rim=fill.getAttribute('position');
      let last=0;
      for(let j=0;j<up.count;j++){
        last=Math.max(last,Math.hypot(rim.getX(j),rim.getZ(j))*1000/scale);
        if(j===0)expect(up.getY(0)).toBeCloseTo(1,5);
      }
      const rings=JARS[id].filter(([,h])=>h>129&&h<132);
      expect(last).toBeGreaterThan(Math.min(...rings.map(([r])=>r))+.2);
      expect(last).toBeLessThan(Math.max(...rings.map(([r])=>r))-.5);
      g.dispose();fill.dispose();
    }
    expect(limits[0].max.distanceTo(limits[1].max)).toBeLessThan(.004);
    expect(limits[0].min.distanceTo(limits[1].min)).toBeLessThan(.004);
  });
});
