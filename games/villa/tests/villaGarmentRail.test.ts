import {it,expect} from 'vitest';
import * as THREE from 'three';
import {armoireCuts} from '../src/villaArmoireCuts.js';
import {barSeats,collarHook,railRadius,shoulderRail,turningBar} from '../src/villaGarmentRail.js';
import {foldedKnit,scarfTray} from '../src/villaFittedKnit.js';
import {FittedCaseBuilder} from '../src/villaCabinetDressings.js';

function fabricSurvey(g:THREE.BufferGeometry){
  const p=g.getAttribute('position'),normal=g.getAttribute('normal');
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  const n=new THREE.Vector3();
  let least=Infinity,flaws=0,volume=0;
  for(let i=0;i<(g.index?.count??p.count);i+=3){
    const ix=(offset:number)=>g.index?.getX(i+offset)??i+offset;
    a.fromBufferAttribute(p,ix(0));b.fromBufferAttribute(p,ix(1));c.fromBufferAttribute(p,ix(2));
    const cross=b.sub(a).cross(c.sub(a));
    least=Math.min(least,cross.length());
    volume+=a.dot(cross)/6;
    if(Math.max(...[0,1,2].map(k=>n.fromBufferAttribute(normal,ix(k)).dot(cross)))<=0)flaws++;
  }
  g.computeBoundingBox();
  return {box:g.boundingBox!,least,volume,flaws};
}
for(const fine of [false,true]){
  it('turns each hanger about its hook while keeping it on the actual rail, fine '+fine,()=>{
    const samples=[];
    for(const sign of [-1,1])for(const angle of [.54,.615,.69]){
      const yaw=sign*angle;
      const g=collarHook(fine,yaw).rotateY(yaw);
      const wire=fabricSurvey(g),shoulder=fabricSurvey(shoulderRail(fine));
      const p=g.getAttribute('position');
      let min=Infinity,closest=Infinity;
      const v=new THREE.Vector3(),u=v.clone(),d=u.clone();
      for(let i=0;i<p.count;i++)min=Math.min(min,Math.hypot(p.getY(i),p.getZ(i)));
      for(let i=0;i<g.index!.count;i+=3)for(let j=0;j<3;j++){
        v.fromBufferAttribute(p,g.index!.getX(i+j)).setX(0);
        u.fromBufferAttribute(p,g.index!.getX(i+(j+1)%3)).setX(0);
        d.subVectors(u,v);
        if(d.lengthSq()>0)v.addScaledVector(d,THREE.MathUtils.clamp(-v.dot(d)/d.lengthSq(),0,1));
        closest=Math.min(closest,v.length());
      }
      samples.push([min,closest,wire.box.min.y,shoulder.box.max.y]);
      for(const piece of [wire,shoulder]){
        expect(piece.least).toBeGreaterThan(1e-12);
        expect(piece.volume).toBeGreaterThan(0);
        expect(piece.flaws).toBe(0);
      }
      expect(min).toBeGreaterThanOrEqual(railRadius);
      expect(closest).toBeCloseTo(railRadius,7);
      expect(wire.box.min.y).toBeLessThan(shoulder.box.max.y-.003);
    }
    if(process.env.ARMOIRE_STUDY)console.log('suspension',samples);
  });
  it('supports each folded layer on a flat bearing and gives the returns thickness, fine '+fine,()=>{
    // Case five has both a sweater shelf and a scarf tray.
    for(const tall of [false,true])for(let j=0;j<10;j++){
      if(tall?j%3!==1:j%2===1&&j!==9)continue;
      for(let k=0;k<(tall?2:3);k++){
        const h=tall?k?.0775:.073:.032;
        const g=foldedKnit(tall?.36-k*.018:.235-k*.01,tall?.31:.184-k*.006,h,
          tall?.34+j*.277+k*2.37:.31*j+2.71*k,fine);
        const row=fabricSurvey(g);
        if(process.env.ARMOIRE_STUDY&&j<2)console.log('fold',j,k,row.least,row.flaws,row.volume,row.box.min.y,row.box.max.y);
        expect(row.least).toBeGreaterThan(1e-12);
        expect(row.volume).toBeGreaterThan(0);
        expect(row.flaws).toBe(0);
        expect(row.box.min.y).toBeCloseTo(0,6);
        expect(row.box.max.y).toBeCloseTo(h,6);
      }
    }
  });
  it('fits leather, split cane and lining on the scarf shelf, fine '+fine,()=>{
    const b=new FittedCaseBuilder(new THREE.Group(),'scarf tray');
    const m=()=>new THREE.MeshStandardMaterial();
    scarfTray(b,m(),m(),m(),fine);
    const surfaces=b.finish().children as THREE.Mesh[];
    expect(surfaces.length).toBe(3);
    const samples=surfaces.map(({geometry})=>fabricSurvey(geometry));
    if(process.env.ARMOIRE_STUDY)console.log('basket',samples.map(s=>[s.least,s.flaws,s.box.min.y,s.box.max.y,s.volume]));
    for(const s of samples){
      expect(s.least).toBeGreaterThan(1e-12);
      expect(s.flaws).toBe(0);
      expect(s.volume).toBeGreaterThan(0);
      expect(s.box.min.y).toBeGreaterThanOrEqual(0);
      expect(s.box.max.y).toBeLessThanOrEqual(.08001);
    }
  });
}

for (const fine of [false,true]) {
  it('seats twenty turned brass rails between the actual cheek faces, fine ' + fine, () => {
    const end = armoireCuts.railEnd, spans = new Set<number>();
    for (let i = 0; i < 10; i++) {
      const {left,right} = barSeats(i,.52);
      const span = right - left;
      expect(left).toBeCloseTo(i === 0 ? -.225 : i % 2 ? -.247 : -.2425, 8);
      expect(right).toBeCloseTo(i === 9 ? .225 : i % 2 ? .2425 : .247, 8);
      spans.add(span);
      const g = turningBar(span,fine).translate(left,0,0);
      const {volume,box,flaws,least} = fabricSurvey(g);
      const v = 2 * end.volume * 1e-9 + Math.PI * railRadius**2 * (span - 2 * end.length * .001);
      expect(Math.abs(volume / v - 1)).toBeLessThan(fine ? .003 : .075);
      expect(box.min.x).toBeCloseTo(left, 6);
      expect(box.max.x).toBeCloseTo(right, 6);
      expect(box.max.y).toBeCloseTo(.021, 6);
      expect(flaws).toBe(0);
      expect(least).toBeGreaterThan(1e-12);
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial());
      const ray = new THREE.Raycaster(new THREE.Vector3(0,.031,0), new THREE.Vector3(0,-1,0),0,.04);
      expect(ray.intersectObject(mesh)[0].point.y).toBeCloseTo(railRadius,6);
      g.dispose();
      mesh.material.dispose();
    }
    expect(spans.size).toBe(2);
  });
}
