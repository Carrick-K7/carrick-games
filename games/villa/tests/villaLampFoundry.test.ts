import * as THREE from 'three';
import {describe,expect,it} from 'vitest';
import {lampCentre,lampMetal,opalBulb,type HouseLamp,type LampFinish} from '../src/villaLampFoundry.js';

const sections:[HouseLamp,boolean][]=[['standard',true],['lantern',true],['bedside',false],['swing',true],['swing',false]];
describe('Standing, swinging and turned bedside lights',()=>{
  for(const [style,tall] of sections)it('fits the two dies of '+style+(tall?' on the floor':' on the cabinet'),()=>{
    const box:THREE.Box3[]=[],totals:number[]=[];
    const centre=lampCentre(style,tall),target=opalBulb(style,tall);
    target.computeBoundingBox();
    const maxY=target.boundingBox!.max.y;
    for(const fine of [false,true]){
      const parts=new Map<LampFinish,number>(),outer=new THREE.Box3(),flaws:string[]=[];
      const a=new THREE.Vector3(),b=a.clone(),c=a.clone();
      let floorReach=0,shadeReach=0;
      let shell=0,least=Infinity,length=0;
      lampMetal((tag,g,p)=>{
        expect(p.distanceTo(centre)).toBe(0);
        const v=g.getAttribute('position'),normal=g.getAttribute('normal');
        if(style==='lantern')for(let j=0;j<v.count;j++){
          const r=Math.hypot(v.getX(j),v.getZ(j));
          if(v.getY(j)<.071)floorReach=Math.max(floorReach,r);
          if(v.getY(j)>1.3)shadeReach=Math.max(shadeReach,r);
        }
        const count=(g.index??v).count;
        const ix=(i:number)=>g.index?.getX(i)??i;
        g.computeBoundingBox();outer.union(g.boundingBox!);
        parts.set(tag,(parts.get(tag)??0)+count/3);
        if(tag==='linen'){
          shell++;
          for(let i=0;i<v.count;i++)length=Math.max(length,a.fromBufferAttribute(v,i).distanceTo(centre));
        }
        for(let i=0;i<count;i+=3){
          a.fromBufferAttribute(v,ix(i));b.fromBufferAttribute(v,ix(i+1));c.fromBufferAttribute(v,ix(i+2));
          const prox=b.sub(a).cross(c.sub(a)).length();
          least=Math.min(least,prox);
          if(!(prox>1e-11)||a.fromBufferAttribute(normal,ix(i)).length()<.96)flaws.push(tag+'-'+i+'/'+count);
        }
        g.dispose();
      },tall,style,fine,.23);
      const faces=[...parts.values()].reduce((a,b)=>a+b,0);
      if(process.env.VILLA_YOKE_STATS)console.log(style,tall,fine,faces,least,outer.min.toArray(),outer.max.toArray(),Object.fromEntries(parts),flaws.length);
      expect(flaws.slice(0,5)).toEqual([]);
      expect(length).toBeLessThan(.5);
      expect(shell).toBe(style==='swing'?0:1);
      expect(outer.min.y).toBeCloseTo(0,6);
      expect(outer.max.y).toBeGreaterThan(centre.y+maxY);
      if(style==='lantern'){
        expect(floorReach).toBeCloseTo(.167,6);
        // A phase shift can put the crest halfway between two
        // adjacent columns. Bound the undershoot by the sampled wave.
        const loss=fine?.0011*(1-Math.cos(Math.PI/12+.032)):0;
        expect(shadeReach).toBeGreaterThanOrEqual(.216-loss-1e-7);
        expect(shadeReach).toBeLessThanOrEqual(.216+1e-7);
      }
      expect(parts.has('cord')).toBe(true);
      expect(parts.has('brass')).toBe(true);
      expect(least).toBeGreaterThan(1e-11);
      box.push(outer);totals.push(faces);
    }
    expect(box[0].min.distanceTo(box[1].min)).toBeLessThan(.01);
    expect(box[0].max.distanceTo(box[1].max)).toBeLessThan(.01);
    expect(totals[1]).toBeGreaterThan(totals[0]);
    target.dispose();
  });
});
