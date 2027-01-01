import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {afterEach, expect, it, vi} from 'vitest';
import * as THREE from 'three';
import {VILLA_RADIANCE_SITES as sites,VILLA_FACADE_SITES as exterior,VILLA_FACADE_STATIONS as stations} from '../src/villaRadianceSites.js';
import {VILLA_RADIANCE_MAPS} from '../src/villaRadianceData.js';
import {loadVillaRoomRadiance, scatterVillaRadiance} from '../src/villaRoomRadiance.js';
import {createVillaHome, VILLA_HOME_LIGHTS} from '../src/villaHome.js';
import {VILLA_ROOMS} from '../src/villaWorld.js';
import {addSurveyedSun} from '../src/villaSolarSurvey.js';

afterEach(()=>vi.unstubAllGlobals());

it('contains four registered, lossless sheets of 24 octahedral environments',()=>{
  expect(sites.length).toBe(24);
  for(const [room,origin,lo,hi] of sites) {
    expect(VILLA_HOME_LIGHTS.some(r=>r.id===room)).toBe(true);
    for(const i of [0,1,2] as const) {
      expect(origin[i]).toBeGreaterThan(lo[i]);
      expect(origin[i]).toBeLessThan(hi[i]);
    }
    const bounds=VILLA_ROOMS.find(r=>r.id===room);
    if(!room.startsWith('gallery-')) {
      expect(bounds).toBeDefined();
      expect([lo[0],hi[0],lo[2],hi[2]]).toEqual([bounds!.minX,bounds!.maxX,bounds!.minZ,bounds!.maxZ]);
    }
  }
  for(const file of Object.values(VILLA_RADIANCE_MAPS)) {
    const data=readFileSync(new URL('../public/'+file.path,import.meta.url));
    expect(createHash('sha256').update(data).digest('hex')).toBe(file.sha256);
    expect(data.byteLength).toBe(file.bytes);
    expect(data.toString('ascii',0,4)).toBe('RIFF');
    expect(data.readUInt32LE(4)+8).toBe(data.byteLength);
    const chunk=data.readUInt32LE(16);
    expect(20+chunk+(chunk&1)).toBe(data.byteLength);
    expect(data.toString('ascii',8,16)).toBe('WEBPVP8L');
    const d=data.readUInt32LE(21);
    expect([(d&16383)+1,((d>>14)&16383)+1]).toEqual([4080,1824]);
  }
});

it('retains face order and linear data without vertically inverting the roughness bands',()=>{
  const set=vi.fn();
  const context={getImageData:vi.fn((x,y,w,h)=>({data:[x,y,w,h]}))};
  scatterVillaRadiance(context as unknown as CanvasRenderingContext2D,{set} as unknown as Uint8Array,2);
  expect(set).toHaveBeenCalledTimes(24);
  for(const i of [0,1,5,6,18,23]){
    expect(set).toHaveBeenNthCalledWith(i+1,[(i%6)*680,Math.floor(i/6)*456,680,456],(48+i)*680*456*4);
  }
});

function mockDecoder(){
  const closed=vi.fn(), drawImage=vi.fn();
  const canvas={width:0,height:0,getContext:()=>({drawImage,getImageData:()=>({data:[33,66,88,255]})})};
  vi.stubGlobal('document',{createElement:()=>canvas});
  const image={width:4080,height:1824,close:closed};
  const bitmap=vi.fn(async()=>image);
  vi.stubGlobal('createImageBitmap',bitmap);
  const request=vi.fn(async (path:string)=>{
    const file=Object.values(VILLA_RADIANCE_MAPS).find(f=>path==='/isolated/'+f.path);
    return {ok:!!file,blob:async()=>({size:file?.bytes})};
  });
  vi.stubGlobal('fetch',request);
  return {closed,drawImage,request,bitmap,image,canvas};
}
const resolve=(path:string)=>'/isolated/'+path;

it('uses a single committed array and responds to each room switch, curtain and local climate',async()=>{
  const {request,closed,canvas}=mockDecoder(), draw=vi.fn();
  const h=loadVillaRoomRadiance(resolve,draw);
  const {villaLocalSources:lights,villaRoomAtlas:map,villaLocalClimate:climate}=h.uniforms;
  const state=createVillaHome();
  h.update(state);
  expect(climate.value.w).toBe(0);
  expect(map.value).toBeNull();
  try{
    expect(await h.ready).toEqual({day:'decoded',night:'decoded',lit:'decoded',garden:'decoded'});
    expect(request).toHaveBeenCalledTimes(4);
    expect(closed).toHaveBeenCalledTimes(4);
    expect(canvas.width).toBe(1);
    expect(draw).toHaveBeenCalledTimes(1);
    const texture=map.value!;
    expect(texture).toBeInstanceOf(THREE.DataArrayTexture);
    expect(texture.colorSpace).toBe(THREE.NoColorSpace);
    expect(texture.flipY).toBe(false);
    expect(texture.generateMipmaps).toBe(false);
    expect([texture.image.width,texture.image.height,texture.image.depth]).toEqual([680,456,96]);
    state.lightLevels.living=0;
    state.curtainShade={living:.87,master:0,guest:0};
    state.darkness=1;
    state.rain=.75;
    h.update(state);
    expect(lights.value[0]!.toArray()).toEqual([0,0,0,.87]);
    expect(lights.value[1]!.toArray()).toEqual([0,0,0,.87]);
    expect(lights.value[2]!.toArray()).toEqual([1,1,1,0]);
    expect(climate.value.toArray()).toEqual([1,.75,0,1]);
    state.lighting.temperatures.kitchen=2200;
    h.update(state);
    expect(lights.value[2]!.x).toBeGreaterThan(lights.value[2]!.z);
    expect(lights.value[2]!.equals(lights.value[3]!)).toBe(true);
    const disposed=vi.fn();
    texture.addEventListener('dispose',disposed);
    h.dispose();h.dispose();
    expect(disposed).toHaveBeenCalledTimes(1);
    expect(map.value).toBeNull();
    expect(climate.value.w).toBe(0);
  } finally {h.dispose();}
});

it('keeps the original environment on an invalid sheet and cancels late image decodes',async()=>{
  const {bitmap,closed,image}=mockDecoder(), draw=vi.fn();
  bitmap.mockResolvedValueOnce({...image,height:1700});
  const bad=loadVillaRoomRadiance(resolve,draw);
  expect((await bad.ready).day).toBe('failed');
  expect(bad.uniforms.villaRoomAtlas.value).toBeNull();
  expect(closed).toHaveBeenCalledTimes(4);
  bad.dispose();
  const delayed=loadVillaRoomRadiance(resolve,draw);
  delayed.dispose();
  expect(await delayed.ready).toEqual({day:'cancelled',night:'cancelled',lit:'cancelled',garden:'cancelled'});
  expect(delayed.uniforms.villaRoomAtlas.value).toBeNull();
  expect(draw).not.toHaveBeenCalled();
});

it('only inserts a room sampler on reflective standard materials on the hardware path',()=>{
  const scene=new THREE.Scene();
  const rooms={uniforms:{villaRoomAtlas:{value:null}}} as unknown as ReturnType<typeof loadVillaRoomRadiance>;
  const shaders=[true,false].map(hardware=>{
    const sun=addSurveyedSun(scene,undefined,undefined,!hardware,undefined,undefined,hardware,hardware?rooms:undefined);
    try {
      return [new THREE.MeshStandardMaterial({roughness:.20}),new THREE.MeshStandardMaterial({roughness:1}),new THREE.MeshLambertMaterial()].map(m=>{
        sun.wireReceiver(m);
        const shader={...THREE.ShaderLib.standard,uniforms:{}} as Parameters<THREE.Material['onBeforeCompile']>[0];
        m.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
        m.dispose();
        return shader.fragmentShader;
      });
    } finally{sun.dispose();}
  });
  expect(shaders.flat().filter(s=>s.includes('sampler2DArray villaRoomAtlas'))).toHaveLength(1);
  expect(shaders[0]![0]).toContain('radiance=villaReflectedRoom(');
});


it('keeps each exterior run on its own axis, layer and floor, away from interior captures',()=>{
  expect(stations).toHaveLength(12);
  expect(exterior).toHaveLength(24);
  for(const [i,[side,x,z]] of stations.entries()) {
    expect(exterior[i]).toEqual([side,[x,1.69,z]]);
    expect(exterior[i+12]).toEqual([side,[x,5.29,z]]);
    if(side==='south')expect(z).toBeGreaterThan(9.22);
    if(side==='north')expect(z).toBeLessThan(-18.42);
    if(side==='west')expect(x).toBeLessThan(-24.42);
    if(side==='east')expect(x).toBeGreaterThan(28.42);
    if(i>0&&stations[i-1]![0]===side){
      const axis=side==='west'?2:1;
      expect(stations[i]![axis]).toBeGreaterThan(stations[i-1]![axis]);
    }
  }
  expect(stations.map(s=>s[0])).toEqual([...Array(4).fill('south'),...Array(4).fill('north'),...Array(3).fill('west'),'east']);
});

it('gives only the surveyed facade the extra field and suppresses recursion while baking',async()=>{
  mockDecoder();
  const h=loadVillaRoomRadiance(resolve,vi.fn());
  const sun=addSurveyedSun(new THREE.Scene(),undefined,undefined,false,undefined,undefined,true,h);
  try{
    await h.ready;
    h.update(createVillaHome());
    expect(h.uniforms.villaLocalClimate.value.w).toBe(1);
    for(const name of ['villa/glass-walkway-canopy','house','paint']){
      const mat=new THREE.MeshPhysicalMaterial({roughness:.08, clearcoat:.65});
      mat.name=name;
      mat.userData.villaFacadeField=name!=='paint';
      sun.wireReceiver(mat);
      const shader={...THREE.ShaderLib.physical,uniforms:{}} as Parameters<THREE.Material['onBeforeCompile']>[0];
      mat.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
      expect(shader.uniforms.villaRoomAtlas).toBe(h.uniforms.villaRoomAtlas);
      expect(shader.fragmentShader.includes('#define VILLA_FACADE_FIELD')).toBe(name==='house');
      expect(shader.fragmentShader).toContain('clearcoatRadiance=villaReflectedRoom(');
      mat.dispose();
    }
    h.suspendForBake();
    h.update(createVillaHome());
    expect(h.uniforms.villaLocalClimate.value.w).toBe(0);
  } finally{sun.dispose();h.dispose();}
});

it('indexes all 96 reduced views from one upright sheet, stopping before the limestone',()=>{
  const set=vi.fn(), context={getImageData:(...rect:number[])=>({data:rect})};
  for(let phase=0;phase<4;phase++)
    scatterVillaRadiance(context as unknown as CanvasRenderingContext2D,{set} as unknown as Uint8Array,phase,4);
  expect(set).toHaveBeenCalledTimes(96);
  for(let i=0;i<96;i++){
    expect(set.mock.calls[i]).toEqual([[i%6*170,Math.floor(i/6)*114,170,114],i*170*114*4]);
  }
  expect(set.mock.calls[95][0][1]+114).toBe(1824);
});

it.each([true,false])('keeps the measured view until all full-size passes are valid (damaged %s)',async damaged=>{
  const {bitmap,image}=mockDecoder(), refresh=vi.fn(), discard=vi.fn();
  if(damaged)bitmap.mockResolvedValueOnce({...image,width:4000});
  const h=loadVillaRoomRadiance(resolve,refresh), map=h.uniforms.villaRoomAtlas;
  const getImageData=vi.fn(()=>({data:[26,46,55,255]}));
  const source={getImageData} as unknown as CanvasRenderingContext2D;
  expect(h.needsField()).toBe(true);
  h.seed(source);
  const preview=map.value!;
  preview.addEventListener('dispose',discard);
  expect(preview.image).toMatchObject({width:170,height:114,depth:96});
  expect(preview.flipY).toBe(false);
  expect(preview.colorSpace).toBe(THREE.NoColorSpace);
  expect(preview.generateMipmaps).toBe(false);
  expect(h.needsField()).toBe(false);
  h.update(createVillaHome());
  expect(h.uniforms.villaLocalClimate.value.w).toBe(1);
  expect((await h.ready).day).toBe(damaged?'failed':'decoded');
  expect(refresh).toHaveBeenCalledTimes(damaged?1:2);
  expect(discard).toHaveBeenCalledTimes(damaged?0:1);
  if(damaged)expect(map.value).toBe(preview);
  else expect(map.value!.image).toMatchObject({width:680,height:456,depth:96});
  h.seed(source);
  h.dispose();h.dispose();
  h.seed(source);
  expect(getImageData).toHaveBeenCalledTimes(96);
  expect(map.value).toBeNull();
  expect(discard).toHaveBeenCalledTimes(1);
  expect(h.needsField()).toBe(false);
});

it('never inserts the porch field into a survey bake',async()=>{
  mockDecoder();
  const h=loadVillaRoomRadiance(resolve,vi.fn()), getImageData=vi.fn();
  h.suspendForBake();
  h.seed({getImageData} as unknown as CanvasRenderingContext2D);
  expect(getImageData).not.toHaveBeenCalled();
  h.dispose();
  await h.ready;
});
