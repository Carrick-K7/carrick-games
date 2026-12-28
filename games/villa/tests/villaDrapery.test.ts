import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { createVillaCurtains, hangVillaCurtains, VILLA_CURTAIN_BAYS } from '../src/villaCurtains.js';
import { curtain } from '../src/villaFurnitureTextiles.js';
import { curtainBearings } from '../src/villaCurtainTrack.js';
import { apronLength, apronTop, fixedVillaCurtains, sideHangings } from '../src/villaSideHangings.js';
import { draperyStock, loadFlax } from '../src/villaDraperyStock.js';
import { VILLA_FLAX } from '../src/villaFlaxData.js';

it('keeps five pairs behind the overcurtains, in the slot, clear of stone, jambs and floor through travel',()=>{
  const root=new THREE.Group(), state=createVillaCurtains(), stock=draperyStock(), draw=hangVillaCurtains(root,null,stock);
  const meshes=root.children as THREE.Mesh<THREE.BufferGeometry>[];
  const rails=meshes.filter(m=>m.name.startsWith('linen/rail'));
  const panels=meshes.filter(m=>m.name.startsWith('linen/draw'));
  try{
    for (const [bay,rail] of rails.entries()){
      const [,x0,x1,y,z]=VILLA_CURTAIN_BAYS[bay],span=x1-x0+.07;
      const wall=z>0?8.89:-18.09;
      const b=new THREE.Box3().setFromObject(rail);
      const centres=curtainBearings(span);
      expect(z>0?b.max.z:b.min.z).toBeCloseTo(wall+.0002*Math.sign(z),5);
      expect(b.max.y-y).toBeLessThan(3.199);
      expect(b.min.y-y).toBeCloseTo(3.057,5);
      expect(b.max.x-b.min.x).toBeCloseTo(span,5);
      for(let i=1;i<centres.length;i++)expect(centres[i]-centres[i-1]).toBeLessThanOrEqual(1.201);
      const cast=new THREE.Raycaster(new THREE.Vector3((x0+x1)/2,y+2.97,z),new THREE.Vector3(0,1,0));
      const hit=cast.intersectObject(rail)[0];
      expect(hit.point.y-y).toBeCloseTo(3.0903,5);
      cast.ray.origin.z+=.024;
      expect(cast.intersectObject(rail)[0].point.y-y).toBeCloseTo(3.057,5);
    }
    const curves=panels.map(p=>p.geometry.getAttribute('uv').array.slice());
    const point=new THREE.Vector3();
    let escaped=0,head=0,gap=1,lowest=3,apron=1,turned=0;
    for (const v of [0,.12,.37,.6,.84,.959,1,.983,.74,.31,.03,0]){
      state.shade={living:v,master:v,guest:v};
      draw(state);
      for(const [i,panel] of panels.entries()){
        const [,x0,x1,y,z]=VILLA_CURTAIN_BAYS[i];
        const local=panel.geometry.getAttribute('position');
        if(v===.37||v===1){
          const original=panel.geometry.clone();
          original.computeVertexNormals();
          const same=panel.geometry.getAttribute('normal').array.every((x,j)=>x===original.getAttribute('normal').array[j]);
          original.dispose();
          expect(same).toBe(true);
        }
        const face=z>0?8.834:-18.034;
        for (let j=0;j<local.count;j++){
          const x=local.getX(j)+x0,h=local.getY(j),q=local.getZ(j)+z;
          if(!panel.geometry.boundingBox!.containsPoint(point.fromBufferAttribute(local,j))||
              !panel.geometry.boundingSphere!.containsPoint(point))escaped++;
          if(h>=3.057)head=Math.max(head,Math.abs(q-z));
          if(h>.22&&h<.40)gap=Math.min(gap,Math.sign(z)*(face-q));
          if(y>0)apron=Math.min(apron,Math.sign(z)*(q-(z>0?8.513:-17.714)));
          if(x<x0-.00001||x>x1+.00001|| (y>0&&z>0&&x>-8.5&&x< -6.2))turned++;
          lowest=Math.min(lowest,h);
        }
      }
    }
    expect(escaped).toBe(0);
    expect(turned).toBe(0);
    expect(head).toBeLessThan(.01445);
    expect(lowest).toBeGreaterThan(.036);
    expect(gap).toBeGreaterThan(.006);
    expect(apron).toBeGreaterThan(.117);
    for(const [i,p] of panels.entries()){
      const chart=p.geometry.getAttribute('uv');
      const src=curves[i];
      expect(src.every((v,j)=>chart.array[j]===v)).toBe(true);
    }
  }finally{for(const m of meshes)m.geometry.dispose();stock.linen.dispose();stock.bronze.dispose();}
});

it('closes the meeting edges against oblique light on both elevations while leaving an open view when parked',()=>{
  const root=new THREE.Group(),state=createVillaCurtains(),stock=draperyStock();
  const draw=hangVillaCurtains(root,null,stock);
  const panels=root.children.filter(m=>m.name.startsWith('linen/draw')) as THREE.Mesh[];
  try{
    for(const v of [0,1]){
      state.shade={living:v,master:v,guest:v};
      draw(state);root.updateMatrixWorld(true);
      let leaks=0;
      for(const [index,mesh] of panels.entries()){
        const [,x0,x1,y,z]=VILLA_CURTAIN_BAYS[index];
        const drop=z<0?.076:z>8.8?.065:.046;
        const plane=z-Math.sign(z)*drop;
        for(const h of [.16,1.52,2.68])for(const dx of [-.009,.009])for(const angle of [-60,-38,0,38,60]){
          const axis=new THREE.Vector3(Math.tan(angle*Math.PI/180),0,Math.sign(z)).normalize();
          const eye=new THREE.Vector3((x0+x1)/2+dx,h+y,plane).addScaledVector(axis,-.316);
          const hits=new THREE.Raycaster(eye,axis,0,.53).intersectObject(mesh,false);
          if(Boolean(hits.length)!==Boolean(v))leaks++;
        }
      }
      expect(leaks,'shade '+v).toBe(0);
    }
  }finally{for(const m of root.children as THREE.Mesh[])m.geometry.dispose();stock.linen.dispose();stock.bronze.dispose();}
});

it('opens the fabric valleys to indirect light and restores the same shading on return',()=>{
  const root=new THREE.Group(),state=createVillaCurtains(),stock=draperyStock(),draw=hangVillaCurtains(root,null,stock);
  const cloth=(root.children as THREE.Mesh[]).filter(m=>m.name.startsWith('linen/draw'));
  try{
    const readings=(v:number)=>{
      state.shade={living:v,master:v,guest:v};draw(state);
      return cloth.map(({geometry:g})=>{
        const uv=g.getAttribute('uv'),rgb=g.getAttribute('color');
        let n=0,red=0;
        for(let i=0;i<rgb.count;i++)if(uv.getY(i)>.54&&uv.getY(i)<2.38){
          n++;red+=rgb.getX(i);
        }
        return red/n;
      });
    };
    const start=readings(0),middle=readings(.5),end=readings(1);
    for(let i=0;i<5;i++){
      expect(start[i]).toBeGreaterThan(.15);
      expect(middle[i]-start[i]).toBeGreaterThan(.018);
      expect(end[i]-middle[i]).toBeGreaterThan(.05);
    }
    expect(readings(0)).toEqual(start);
  }finally{for(const m of root.children as THREE.Mesh[])m.geometry.dispose();
    stock.linen.dispose();stock.bronze.dispose();}
});

it('seats the six side panels inside their own hoods, on paired ceiling pins outside the ogee',()=>{
  const stock=draperyStock(),root=new THREE.Group();
  const {pins,hoods,panels}=fixedVillaCurtains(root,stock);
  expect(sideHangings).toHaveLength(6);
  expect(root.children).toHaveLength(3);
  expect(pins.count).toBe(12);expect(hoods.count).toBe(6);
  const b=(m:THREE.InstancedMesh,n:number)=>{
    const transform=new THREE.Matrix4();
    m.getMatrixAt(n,transform);m.geometry.computeBoundingBox();
    return m.geometry.boundingBox!.clone().applyMatrix4(transform);
  };
  const uv=panels.geometry.getAttribute('uv');
  let bad=0;
  for(let i=0;i<uv.count;i+=3){
    const det=(uv.getX(i+1)-uv.getX(i))*(uv.getY(i+2)-uv.getY(i))-
      (uv.getY(i+1)-uv.getY(i))*(uv.getX(i+2)-uv.getX(i));
    if(!Number.isFinite(det)||Math.abs(det)<1e-10)bad++;
  }
  expect(bad).toBe(0);
  for(const [i,side] of sideHangings.entries()){
    const {x,z,pleats,width}=side;
    const hood=b(hoods,i);
    for(const pad of [b(pins,i*2),b(pins,i*2+1)]){
      expect(pad.max.y).toBeCloseTo(6.9002,5);
      expect(pad.intersectsBox(hood)).toBe(true);
      expect(z>0?8.89-pad.max.z:pad.min.z+18.09).toBeGreaterThan(.214);
    }
    const g=curtain(width,apronLength,pleats,x).translate(x,apronTop-apronLength/2,z);
    const p=g.getAttribute('position'), uv=g.getAttribute('uv1');
    let loose=0,head=0,deep=0;
    for(let i=0;i<p.count;i++){
      if(uv.getY(i)===1){
        head++;
        if(!hood.containsPoint(new THREE.Vector3().fromBufferAttribute(p,i)))loose++;
      }
      deep=Math.max(deep,Math.abs(p.getZ(i)-z));
    }
    expect(head).toBeGreaterThan(100);
    expect(loose).toBe(0);
    expect(deep).toBeLessThan(.086);
    g.computeBoundingBox();expect(g.boundingBox!.min.y).toBeGreaterThan(3.636);
    if(x< -8.5)expect(g.boundingBox!.max.x).toBeLessThan(-8.5);
    else expect(g.boundingBox!.min.x).toBeGreaterThan(-6.2);
    g.dispose();
  }
  pins.dispose();hoods.dispose();
  for(const m of [pins,hoods,panels])m.geometry.dispose();
  stock.linen.dispose();stock.bronze.dispose();
});
for(const damaged of [true,false])it('keeps shared linen alive through '+(damaged?'a broken plate':'a matched pair'),async()=>{
  const canvas=new THREE.Texture(),{linen,bronze}=draperyStock(canvas,true),neutral=linen.normalMap!;
  const close=vi.fn(),frame=vi.fn(),retired=vi.fn(),lost=vi.fn();
  neutral.addEventListener('dispose',retired);
  canvas.addEventListener('dispose',lost);
  const {grain,relief}=VILLA_FLAX;
  vi.stubGlobal('fetch',async(url:string)=>({ok:true,blob:async()=>({size:url===grain.path?grain.bytes:relief.bytes-Number(damaged)})}));
  vi.stubGlobal('createImageBitmap',async()=>({width:2048,height:2048,close}));
  const delivery=loadFlax(linen,p=>p,frame);
  try{
    expect(await delivery.ready).toEqual({grain:'decoded',relief:damaged?'failed':'decoded'});
    expect(linen.map===canvas).toBe(damaged);
    expect(linen.normalMap===neutral).toBe(damaged);
    expect(linen.customProgramCacheKey()).toContain('|centroid');
    if(!damaged){
      expect(linen.map!.repeat.toArray()).toEqual([1/.256,1/.256]);
      expect(linen.normalMap!.repeat.toArray()).toEqual(linen.map!.repeat.toArray());
      expect(linen.map!.colorSpace).toBe(THREE.SRGBColorSpace);
      expect(linen.normalMap!.colorSpace).toBe(THREE.NoColorSpace);
    }
    expect(frame).toHaveBeenCalledTimes(damaged?0:1);
    expect(retired).toHaveBeenCalledTimes(damaged?0:1);
  }finally{delivery.dispose();delivery.dispose();linen.normalMap!.dispose();if(!damaged)linen.map!.dispose();
    linen.dispose();bronze.dispose();}
  expect(close).toHaveBeenCalledTimes(damaged?1:2);
  expect(lost).not.toHaveBeenCalled();canvas.dispose();
});
afterEach(()=>vi.unstubAllGlobals());
