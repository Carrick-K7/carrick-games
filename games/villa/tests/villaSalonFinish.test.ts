import { VILLA_SEAT_CONTACTS } from '../src/villaSeatPlate.js';
import { loadSeatContacts } from '../src/villaSeatContact.js';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { makeInteriorTextiles, clothCutAt, dress, measuredSheet } from '../src/villaUpholsteryFinish.js';
import { sheet } from '../src/villaFurnitureForms.js';
import { furnishVilla } from '../src/villaFurnishings.js';
import { loadUpholstery } from '../src/villaSalonFinish.js';
import { VILLA_SALON_PLATE } from '../src/villaSalonPlate.js';
import { finishKeepsBounds } from '../src/villaSurfaceBounds.js';

afterEach(()=>vi.unstubAllGlobals());

it('carries the measured warp over the edge and across the two triangles of all four sides',()=>{
  const thickness=.0042;
  const cut=sheet([-1,-.16,.5,1],[-1,-.63,1],(x,z,back)=>[x*.3,back?-thickness:0,z*.45]);
  const cloth=dress(measuredSheet(cut,.6,.9),'twill');
  const chart=cloth.getAttribute('uv2'),p=cloth.getAttribute('position');
  let edges=0;
  try{
    for(let i=0;i<p.count;i+=3)for(let j=0;j<3;j++){
      const a=i+j,b=i+(j+1)%3;
      const d=Math.hypot(p.getX(a)-p.getX(b),p.getY(a)-p.getY(b),p.getZ(a)-p.getZ(b));
      const span=Math.hypot(chart.getX(a)-chart.getX(b),chart.getY(a)-chart.getY(b));
      expect(span).toBeCloseTo(d,6);
      if(Math.abs(d-thickness)<1e-6)edges++;
    }
    expect(edges).toBe(20);
  }finally{cloth.dispose();}
});

it('finds real texture area and exactly one fibre family per triangle on all the assembled cuts and knots',()=>{
  const context=new Proxy({},{get:()=>()=>undefined,set:()=>true});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>context})});
  const root=new THREE.Scene(),kit=furnishVilla(root);
  const check=()=>{
    const seen=new Set<string>();
    const family:Record<string,number>={flax:0,ticking:0,quilt:0,facing:0,hide:1,velvet:2,throw:3,twill:3};
    const coverage=new Float64Array(63);
    let bad=0,faces=0,placed=0;
    root.traverse(o=>{
      if(!(o instanceof THREE.Mesh)||o.material!==kit.sewn)return;
      const g:THREE.BufferGeometry=o.geometry;
      const q=g.getAttribute('uv2'),coarse=g.getAttribute('uv'),fibre=g.getAttribute('uv1');
      expect(q.count).toBe(g.getAttribute('position').count);
      const uv3=g.getAttribute('uv3');
      expect(uv3.count).toBe(q.count);
      const tile=(j:number)=>Math.floor(8*uv3.getX(j))+8*Math.floor(8*uv3.getY(j));
      for(let i=0;i<(g.index??q).count;i+=3){
        const a=g.index?.getX(i)??i,b=g.index?.getX(i+1)??i+1,c=g.index?.getX(i+2)??i+2;
        const det=(q.getX(b)-q.getX(a))*(q.getY(c)-q.getY(a))-(q.getX(c)-q.getX(a))*(q.getY(b)-q.getY(a));
        if(!Number.isFinite(det)||Math.abs(det)<1e-12)bad++;
        const cut=clothCutAt(coarse.getX(a),coarse.getY(a));
        const id=tile(a);
        if(id!==tile(b)||id!==tile(c)||id>=63)bad++;
        if(id>=0){
          // One disjoint card for each surface. The edge-on case
          // returns can sample a boundary but must not double its area.
          if(!['flax','twill','velvet','throw','hide'].includes(cut))bad++;
          const x=uv3.getX(a),y=uv3.getY(a);
          coverage[id]+=32*Math.abs((uv3.getX(b)-x)*(uv3.getY(c)-y)-(uv3.getX(c)-x)*(uv3.getY(b)-y));
          for(const i of [a,b,c])for(const t of [uv3.getX(i)*8%1,uv3.getY(i)*8%1]){
            if(t<.0489||t>.9511)bad++;
          }
        }else if(uv3.getX(a)!==-1||uv3.getY(a)!==-1)bad++;
        for(const j of [a,b,c]){
          if(clothCutAt(coarse.getX(j),coarse.getY(j))!==cut||
              Math.floor(4*fibre.getY(j))!==(family[cut]??3))bad++;
        }
        seen.add(cut);faces++;
        placed+=o instanceof THREE.InstancedMesh?o.count:1;
      }
    });
    expect(bad).toBe(0);
    for(const area of coverage){
      expect(area).toBeGreaterThan(.809);
      expect(area).toBeLessThan(.815);
    }
    expect(faces).toBeGreaterThan(70000);
    expect(placed).toBeGreaterThan(300000);
    expect([...seen].sort()).toEqual([...Object.keys(family),'reed','madder','oat','indigo'].sort());
  };
  try{check();kit.closeStock.withFine(check);}
  finally{
    const owned=new Set<THREE.BufferGeometry|THREE.Material|THREE.InstancedMesh|THREE.Texture>();
    root.traverse(o=>{if(o instanceof THREE.InstancedMesh)owned.add(o);if(o instanceof THREE.Mesh){
      owned.add(o.geometry);
      for(const m of Array.isArray(o.material)?o.material:[o.material]){
        owned.add(m);for(const t of Object.values(m))if(t instanceof THREE.Texture)owned.add(t);
      }
    }});
    owned.forEach(t=>t.dispose());
  }
});


it.each([true,false])('loads four independent channels without displacing the loom or the original bump plate (%s)',async valid=>{
  const m=makeInteriorTextiles(),map=m.map,grain=m.bumpMap,close=vi.fn(),frame=vi.fn();
  vi.stubGlobal('fetch',async()=>({ok:true,blob:async()=>({size:VILLA_SALON_PLATE.relief.bytes})}));
  const bitmap=vi.fn(async()=>({width:2048,height:valid?2048:512,close}));
  vi.stubGlobal('createImageBitmap',bitmap);
  const job=loadUpholstery(m,p=>p,frame),neutral=m.normalMap!,retire=vi.fn();
  neutral.addEventListener('dispose',retire);
  try{
    expect(finishKeepsBounds(m)).toBe(true);
    expect(m.normalScale.x).toBe(0);
    expect(await job.ready).toEqual({relief:valid?'decoded':'failed'});
    expect(bitmap).toHaveBeenCalledWith(expect.anything(),{colorSpaceConversion:'none',premultiplyAlpha:'none'});
    expect(m.map).toBe(map);expect(m.bumpMap).toBe(grain);expect(m.roughnessMap).toBe(grain);
    expect(m.normalMap!.colorSpace).toBe(THREE.NoColorSpace);
    expect(m.normalMap!.channel).toBe(2);expect(m.normalScale.x).toBe(+valid);
    expect(m.normalMap!.repeat.toArray()).toEqual([1/.256,1/.256]);
    expect(frame).toHaveBeenCalledTimes(+valid);
    expect(retire).toHaveBeenCalledTimes(+valid);
    const shader={fragmentShader:THREE.ShaderLib.standard.fragmentShader,
      vertexShader:THREE.ShaderLib.standard.vertexShader,uniforms:{}};
    m.onBeforeCompile(shader as Parameters<typeof m.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain('vNormalMapUv');
    expect(shader.fragmentShader).toContain('vBumpMapUv.y');
    expect(m.customProgramCacheKey()).toContain('four-bolts');
  }finally{
    job.dispose();job.dispose();m.normalMap!.dispose();map!.dispose();grain!.dispose();m.dispose();
  }
  expect(close).toHaveBeenCalledTimes(1);
  expect(retire).toHaveBeenCalledTimes(1);
});

it.each([true,false])('keeps visibility separate from dye, grain and yarn until a complete bake is ready (%s)',async valid=>{
  const m=makeInteriorTextiles(),close=vi.fn(),redraw=vi.fn(),drop=vi.fn();
  vi.stubGlobal('fetch',async()=>({ok:true,blob:async()=>({size:VILLA_SEAT_CONTACTS.shade.bytes})}));
  vi.stubGlobal('createImageBitmap',async()=>({width:4096,height:valid?4096:256,close}));
  const map=m.map,grain=m.bumpMap;
  const job=loadSeatContacts(m,p=>p,redraw),dummy=m.aoMap!;
  dummy.addEventListener('dispose',drop);
  try{
    expect(finishKeepsBounds(m)).toBe(true);
    expect(dummy.channel).toBe(3);
    expect(await job.ready).toEqual({shade:valid?'decoded':'failed'});
    expect(m.map).toBe(map);
    expect(m.bumpMap).toBe(grain);
    expect(m.aoMap!.channel).toBe(3);
    expect(m.aoMap!.colorSpace).toBe(THREE.NoColorSpace);
    expect(m.aoMap===dummy).toBe(!valid);
    expect(redraw).toHaveBeenCalledTimes(+valid);
    expect(drop).toHaveBeenCalledTimes(+valid);
    const shader={fragmentShader:THREE.ShaderLib.standard.fragmentShader,
      vertexShader:THREE.ShaderLib.standard.vertexShader,uniforms:{}};
    m.onBeforeCompile(shader as Parameters<typeof m.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain('vAoMapUv');
    expect(shader.fragmentShader).toContain('step(0.,vAoMapUv.x)');
  }finally{
    job.dispose();job.dispose();m.aoMap!.dispose();map!.dispose();grain!.dispose();m.dispose();
  }
  expect(close).toHaveBeenCalledTimes(1);
  expect(drop).toHaveBeenCalledTimes(1);
});
