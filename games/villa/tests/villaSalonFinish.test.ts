import { VILLA_SEAT_CONTACTS } from '../src/villaSeatPlate.js';
import { loadSeatContacts } from '../src/villaSeatContact.js';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { makeInteriorTextiles, clothCutAt, dress, measuredSheet } from '../src/villaUpholsteryFinish.js';
import { sheet } from '../src/villaFurnitureForms.js';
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
    expect(shader.fragmentShader).toContain('vec2 quiltUV=');
    expect(shader.fragmentShader).toContain('vec2(dFdx(pin),dFdy(pin))');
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
