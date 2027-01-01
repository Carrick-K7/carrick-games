import * as THREE from 'three';
import {expect,it,describe} from 'vitest';
import {MIXER_DIES} from '../src/villaSpindleDies.js';
import {mixerBow,turnMixer,sinkMixer,MIXER_GAUGE} from '../src/villaBasinMixer.js';
import {FittedCaseBuilder} from '../src/villaCabinetDressings.js';
import {VillaCloseStock} from '../src/villaCloseStock.js';

function inspect(g:THREE.BufferGeometry){
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),uv=g.getAttribute('uv'),id=g.index!;
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),d=a.clone(),e=a.clone();
  let least=Infinity,area=Infinity,volume=0,err=0;
  for(let k=0;k<n.count;k++)err=Math.max(err,Math.abs(a.fromBufferAttribute(n,k).length()-1));
  for(let k=0;k<id.count;k+=3){
    const i=id.getX(k),j=id.getX(k+1),l=id.getX(k+2);
    a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,j);c.fromBufferAttribute(p,l);
    d.subVectors(b,a).cross(e.subVectors(c,a));
    least=Math.min(least,d.length());
    volume+=a.dot(d)/6;
    area=Math.min(area,Math.abs((uv.getX(j)-uv.getX(i))*(uv.getY(l)-uv.getY(i))-
      (uv.getY(j)-uv.getY(i))*(uv.getX(l)-uv.getX(i))));
  }
  expect(least).toBeGreaterThan(1e-11);
  expect(area).toBeGreaterThan(1e-9);
  expect(err).toBeLessThan(1e-6);
  expect(volume).toBeGreaterThan(0);
  return volume;
}

for(const fine of [false,true])describe('mixer tools '+(fine?'close':'from the door'),()=>{
  for(const key of Object.keys(MIXER_DIES) as (keyof typeof MIXER_DIES)[]){
    it('keeps a through spindle, positive volume and a complete chart for '+key,()=>{
      const g=turnMixer(key,fine);
      try{
        const volume=inspect(g);
        if(fine)expect(Math.abs(volume*1e9/MIXER_DIES[key].volume-1)).toBeLessThan(.0025);
        const p=g.getAttribute('position'),uv=g.getAttribute('uv');
        let seam=0,minimum=1;
        for(let i=0,start=0;i<p.count;i++){
          minimum=Math.min(minimum,Math.hypot(p.getX(i),p.getZ(i)));
          if(uv.getX(i)===0)start=i;
          if(uv.getX(i)===1)for(let j=0;j<3;j++)
            seam=Math.max(seam,Math.abs(p.getComponent(i,j)-p.getComponent(start,j)));
        }
        expect(seam).toBeLessThan(1e-7);
        expect(minimum).toBeGreaterThan(.0048);
      }finally{g.dispose();}
    });
  }
  for(const side of ['suite','east'] as const)it('sweeps a 3 mm wall through both '+side+' bends',()=>{
    const g=mixerBow(side,fine);
    try{
      inspect(g);
      const n=fine?48:8,p=g.getAttribute('position'),rows=p.count/(n+1)/2-2;
      const {height,reach}=MIXER_GAUGE[side];
      const a=new THREE.Vector3(),b=a.clone(),c=a.clone();
      let err=0;
      for(let i=0;i<rows;i++){
        for(let j=0;j<n;j++){
          const k=i*(n+1)+j;
          a.fromBufferAttribute(p,k);b.fromBufferAttribute(p,k+rows*(n+1));
          err=Math.max(err,Math.abs(a.distanceTo(b)-.003));
        }
        if(i!==0&&i!==rows-1)continue;
        c.fromBufferAttribute(p,i*(n+1));
        expect(c.x).toBeCloseTo(.016,7);
        expect(c.y).toBeCloseTo(i===0?.123:height+.013,6);
        expect(c.z).toBeCloseTo(i===0?0:reach,7);
      }
      expect(err).toBeLessThan(1e-7);
    }finally{g.dispose();}
  });
});

for(const side of ['suite','east'] as const)it('shows the filter openings through the real '+side+' nozzle',()=>{
  const m=new THREE.MeshStandardMaterial({metalness:.8}),stock=new VillaCloseStock();
  const b=new FittedCaseBuilder(new THREE.Group(),'installed tap',stock);
  sinkMixer((g,material,x,y,z,rx=0,ry=0,rz=0)=>b.geometry(g,material,[x,y,z],[rx,ry,rz]),side,m,0,stock);
  const shape=b.finish(),meshes=shape.children as THREE.Mesh[];
  shape.updateMatrixWorld(true);
  const {height,reach,rise,mounting,axis}=MIXER_GAUGE[side];
  const up=(dx:number,dz=0)=>new THREE.Raycaster(new THREE.Vector3(dx,rise+height-.02,mounting+reach+dz),
    new THREE.Vector3(0,1,0),0,.0331).intersectObjects(meshes,false);
  const snapshot=meshes.map(o=>o.geometry);
  const look=(fine:boolean)=>{
    expect(meshes.length).toBe(1);
    expect(meshes[0].geometry===snapshot[0]).toBe(!fine);
    expect(up(0)).toHaveLength(0);
    for(const sign of [-1,1]){
      const lip=up(.016*sign);
      expect(lip.length).toBeGreaterThan(0);
      expect(lip[0].point.y).toBeCloseTo(rise+height,4);
      const pointer=new THREE.Raycaster(new THREE.Vector3(.085,rise+axis,mounting+sign*.0041),
        new THREE.Vector3(-1,0,0),0,.05).intersectObjects(meshes,false)[0];
      expect(pointer.point.x).toBeCloseTo(fine?.052735:.0524,5);
    }
    if(fine){
      for(const theta of [.098,.12,.13]){
        const rayAt=(r:number)=>up(Math.cos(theta)*r,Math.sin(theta)*r);
        for(const r of [.0021,.0046,.0073])expect(rayAt(r).length).toBeGreaterThan(0);
        for(const r of [.00338,.00591,.00838])expect(rayAt(r)).toHaveLength(0);
      }
    }
  };
  try{look(false);stock.withFine(()=>look(true));look(false);}
  finally{for(const g of snapshot)g.dispose();m.dispose();}
});
