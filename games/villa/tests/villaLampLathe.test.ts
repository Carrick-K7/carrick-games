import { describe,it,expect } from 'vitest';
import * as THREE from 'three';
import { lampProfiles, lampTurn } from '../src/villaLampLathe.js';

describe('Turned fittings and cast shades',()=>{
  const moulds={shoe:3469.37320,walnut:5405.35108,plinth:516.65754,celadon:1210.63601,
    paperFoot:5048.60831,readingShoe:4223.68801,enamel:606.03865};
  for(const name of Object.keys(moulds) as (keyof typeof moulds)[]){
    it('keeps the bore, winding, section and silhouette of the '+name,()=>{
      for(const near of [true,false]){
        const series=lampProfiles(name,near);
        expect(series[0]).toEqual(series.at(-1));
        const g=lampTurn(name,near);
        const p=g.getAttribute('position'),a=new THREE.Vector3(),b=a.clone(),c=a.clone(),q=a.clone();
        let volume=0,least=Infinity,hole=Infinity;
        const ix=g.getIndex()!;
        for(let i=0;i<ix.count;i+=3){
          a.fromBufferAttribute(p,ix.getX(i));b.fromBufferAttribute(p,ix.getX(i+1));c.fromBufferAttribute(p,ix.getX(i+2));
          volume+=a.dot(q.crossVectors(b,c))/6;
          least=Math.min(least,b.sub(a).cross(c.sub(a)).length());
          hole=Math.min(hole,Math.hypot(a.x,a.z));
        }
        expect(least).toBeGreaterThan(1e-10);
        expect(hole).toBeCloseTo(name==='enamel'?.018:name==='celadon'||name==='plinth'?.006:.007,6);
        const error=Math.abs(volume*1e6/moulds[name]-1);
        expect(error).toBeLessThan(near?.0024:.030);
        g.dispose();
      }
    });
  }
  it('cuts the enamel shell on two shared seams with the concave white liner',()=>{
    for(const near of [true,false])for(const scale of [1,.71]){
      const a=lampProfiles('pressing',near,scale),b=lampProfiles('vitreous',near,scale);
      expect(a.at(-1)).toEqual(b[0]);
      expect(b.at(-1)).toEqual(a[0]);
      expect([...a,...b.slice(1)]).toEqual(lampProfiles('enamel',near,scale));
      expect(a.at(-1)?.[1]).toBeCloseTo(scale*.189);
    }
  });
});
