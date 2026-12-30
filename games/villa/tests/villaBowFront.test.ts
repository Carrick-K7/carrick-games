import * as THREE from 'three';
import {expect,it} from 'vitest';
import {bedsidePair,bedside} from '../src/villaBedside.js';
import {flutedGlass} from '../src/villaBedsideCrystal.js';
import {standCuts} from '../src/villaStandCuts.js';
import {bail,bowedLeaf,inlay,frontAt} from '../src/villaBowFront.js';

function volume(g:THREE.BufferGeometry){
  const p=g.getAttribute('position'),index=g.index!,n=g.getAttribute('normal');
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),nw=a.clone(),nx=a.clone();
  let total=0,aligned=1,min=1;
  for(let i=0;i<index.count;i+=3){
    const x=index.getX(i),y=index.getX(i+1),z=index.getX(i+2);
    a.fromBufferAttribute(p,x);b.fromBufferAttribute(p,y);c.fromBufferAttribute(p,z);
    nw.fromBufferAttribute(n,x).add(nx.fromBufferAttribute(n,y)).add(nx.fromBufferAttribute(n,z));
    const f=b.sub(a).cross(c.sub(a));
    total+=a.dot(f)/6;
    min=Math.min(min,f.length());
    aligned=Math.min(aligned,f.normalize().dot(nw.normalize()));
  }
  return {mm3:total*1e9,aligned,min};
}

for(const fine of [false,true]){
  it('follows the solid section and leaves room for fingers, fine '+fine,()=>{
    const handle=bail(fine),base=bowedLeaf(fine,0,false,true),plate=bowedLeaf(fine,.246,false),trim=inlay(fine);
    const compare=[handle,base,plate,trim].map(g=>volume(g));
    if(process.env.CABINET_STUDY)console.log('die',fine,JSON.stringify(compare));
    const [grip,raw,leaf,wire]=compare;
    expect.soft(Math.abs(raw.mm3/standCuts.rawVolume-1)).toBeLessThan(fine?.0001:.0011);
    expect.soft(Math.abs(grip.mm3/standCuts.pullVolume-1)).toBeLessThan(fine?.0029:.017);
    expect.soft(leaf.mm3).toBeLessThan(raw.mm3);expect.soft(leaf.mm3).toBeGreaterThan(raw.mm3*.982);
    expect.soft(wire.mm3).toBeGreaterThan(6170);
    for(const {aligned,min} of compare){
      expect.soft(aligned).toBeGreaterThan(0);
      expect.soft(min).toBeGreaterThan(1e-12);
    }
    const p=handle.getAttribute('position');
    const clearance:number[]=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i);
      if(Math.abs(x)<=.063)clearance.push(-p.getZ(i)-frontAt(x));
    }
    expect(Math.min(...clearance)).toBeGreaterThan(.021);
    const facing=plate.getAttribute('position'),uv=plate.getAttribute('uv');
    const n=fine?32:16;
    let distance=0,mismatch=0;
    for(let a=0;a<((facing.count-2)/n-2)/2;a++){
      for(let j=0;j<n;j++){
        const i=a*n+j,b=facing.count-2-3*n-a*n+j;
        distance=Math.max(distance,Math.abs(facing.getX(i)+facing.getX(b)));
        mismatch=Math.max(mismatch,Math.abs(uv.getX(i)-uv.getX(b)),Math.abs(uv.getY(i)-uv.getY(b)));
      }
    }
    expect(distance).toBeLessThan(.000001);expect(mismatch).toBeLessThan(.00001);
    for(const g of [handle,base,plate,trim])g.dispose();
  });
}

for(const room of ['master','guest'] as const)for(const fine of [false,true]){
  it('seats four turned feet, two bent drawers and a fluted glass per pair, '+room+' '+fine,()=>{
    const table=bedside(room,1),glass=flutedGlass(fine);
    const dim=volume(glass);
    expect(dim.mm3).toBeGreaterThan(65000);expect(dim.mm3).toBeLessThan(115000);
    expect(dim.aligned).toBeGreaterThan(0);
    const p=glass.getAttribute('position'),colour=glass.getAttribute('color');
    const valleys:number[]=[],peaks:number[]=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(Math.abs(y-.049)<.000012){
        const r=Math.hypot(x,z);
        (colour.getW(i)>.22?valleys:peaks).push(r);
      }
    }
    expect(Math.max(...peaks)-Math.min(...valleys)).toBeGreaterThan(.00095);
    const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
    const m=new THREE.Mesh(glass,material);
    for(let j=0;j<20;j++){
      const t=j*.0178;
      for(const height of [.025,.063,.09]){
        const ray=new THREE.Raycaster(new THREE.Vector3(0,height,0),new THREE.Vector3(Math.cos(t),0,Math.sin(t)));
        const hits=ray.intersectObject(m),wall=hits.at(-1)!.distance-hits[0].distance;
        expect(wall).toBeGreaterThan(.00051);
        expect(wall).toBeLessThan(.0032);
      }
    }
    let bodies=0,leaf=0,baffle=0,coaster=0,faces=0,bad=0;
    const feet:number[]=[],parts:THREE.BufferGeometry[]=[];
    bedsidePair(room,fine,(_,g,label)=>{
      parts.push(g);g.computeBoundingBox();const b=g.boundingBox!;
      if(label==='case-pad')feet.push(b.min.y);
      if(label==='case-table'){bodies++;expect(b.max.y).toBeCloseTo(.6,6);}
      if(label==='case-coaster'){
        coaster++;
        const cup=new THREE.Mesh(g,material);
        const sign=room==='master'?1:-1;
        for(let i=0;i<12;i++){
          const t=.13+i*Math.PI/6;
          const x=sign*(table.x-.219)+.031*Math.cos(t),z=table.z-.188+.031*Math.sin(t);
          const support=new THREE.Raycaster(new THREE.Vector3(x,1,z),new THREE.Vector3(0,-1,0)).intersectObject(cup);
          expect(support[0].point.y).toBeCloseTo(.6037,6);
        }
      }
      if(label==='case-leaf')leaf++;
      if(label==='case-reveal')baffle++;
      expect(Math.min(Math.abs(b.min.x),Math.abs(b.max.x))).toBeGreaterThan(table.x-.3601);
      expect(Math.max(Math.abs(b.min.x),Math.abs(b.max.x))).toBeLessThan(table.x+.3601);
      expect(b.min.z).toBeGreaterThanOrEqual(table.z-.3251);
      expect(b.max.z).toBeLessThanOrEqual(table.z+.3251);
      const p=g.getAttribute('position');
      const amount=(g.index?.count??p.count)/3;
      faces+=amount;
      for(let j=0;j<p.count;j++)if(!Number.isFinite(p.getX(j)+p.getY(j)+p.getZ(j)))bad++;
    });
    expect([bodies,leaf,baffle,coaster,bad]).toEqual([2,4,4,1,0]);
    expect(feet.length).toBe(8);
    expect(Math.max(...feet)-Math.min(...feet)).toBeLessThan(.00001);
    if(process.env.CABINET_STUDY)console.log('bedside',room,fine,faces,glass.index!.count/3,dim.mm3);
    for(const g of parts)g.dispose();
    glass.dispose();material.dispose();
  });
}
