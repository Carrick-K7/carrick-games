import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { alignVillaSunGrid, supportsVillaContactLight, VillaContactLight } from '../src/villaContactLight.js';
import { VILLA_FINE_BYTES_LENGTH, VILLA_FINE_ENCODED_SHA256, VILLA_FINE_PATH, VILLA_FINE_RAW_SHA256 } from '../src/villaFineContactData.js';
import { VILLA_INDOOR_CONTACT_GRID as coarse, VILLA_INDOOR_FINE_GRID as g } from '../src/villaInteriorContactGrid.js';
import { createIndoorContacts } from '../src/villaInteriorContacts.js';
import { unpackSurvey } from '../src/villaSolarSurvey.js';

it('resolves fixed objects at 20 mm on both storeys with the same footprint as the bridge', () => {
  const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
  const packed = readFileSync(new URL('../public/'+VILLA_FINE_PATH, import.meta.url));
  expect(packed.length).toBe(VILLA_FINE_BYTES_LENGTH);
  expect(hash(packed)).toBe(VILLA_FINE_ENCODED_SHA256);
  expect(g.p).toBe(.02);
  expect(g.w*g.p).toBe(coarse.w*coarse.p);
  expect(g.h*g.p).toBe(coarse.h*coarse.p);
  const map = createIndoorContacts((data,count) => {
    const bytes = unpackSurvey(data,count);
    expect(hash(bytes)).toBe(VILLA_FINE_RAW_SHA256);
    return bytes;
  }, packed, true);
  const probe = (x:number,z:number,storey=0) => {
    const i = 2*(Math.floor((x-g.x0)/g.p)+(storey*g.h+Math.floor((z-g.z0)/g.p))*g.w);
    return [...(map.image.data as Uint8Array).slice(i,i+2)];
  };
  try {
    expect([map.image.width,map.image.height]).toEqual([3840,2816]);
    expect(map.format).toBe(THREE.RGFormat);
    expect(map.colorSpace).toBe(THREE.NoColorSpace);
    expect(probe(-8,5.8)[0]).toBeLessThan(110); // sofa deck
    expect(probe(-6.06,5.29)[0]).toBeLessThan(probe(-6.06,5.1)[0]!-30);
    expect(probe(-7.3,.15)[0]).toBeLessThan(95); // tea counter
    expect(probe(-3.9,.3)[0]).toBeLessThan(90); // aquarium
    expect(probe(-18.3,2.1,1)[0]).toBeLessThan(165);
    expect(probe(-18.3,2.1,1)[1]).toBeLessThan(80);
    expect(probe(-15.4,6.5,1)[0]).toBeGreaterThan(230);
    expect(probe(23.5,5.25)).toEqual([255,255]); // open walkway
  } finally { map.dispose(); }
});

it('requires multisampling at the actual colour and depth precisions', () => {
  const gl = {
    getExtension: vi.fn(() => ({})), RGBA16F: 1, DEPTH_COMPONENT24: 2,
    getInternalformatParameter: vi.fn((_type: number, _format: number) => new Int32Array([8,4,2])),
  };
  const supports = () => supportsVillaContactLight(gl as unknown as WebGL2RenderingContext);
  expect(supports()).toBe(true);
  for(const missing of [1,2]){
    gl.getInternalformatParameter.mockImplementation((_t,f) => new Int32Array(f===missing ? [2] : [4]));
    expect(supports()).toBe(false);
  }
  gl.getExtension.mockReturnValueOnce(null!);
  gl.getInternalformatParameter.mockClear();
  expect(supports()).toBe(false);
  expect(gl.getInternalformatParameter).not.toHaveBeenCalled();
});

it('keeps the off-axis lens through HDR, depth and the single ACES output, and cleans up on errors', () => {
  const light = new VillaContactLight();
  const camera = new THREE.PerspectiveCamera(53,1.5,.065,1020);
  camera.setViewOffset(2160,1440,350,275,1200,900);
  const targets: (THREE.WebGLRenderTarget|null)[] = [];
  const passes: THREE.ShaderMaterial[] = [];
  const domElement = {width:1200,height:900};
  const renderer = {
    domElement, info:{autoReset:true},
    setRenderTarget(target:THREE.WebGLRenderTarget|null){ targets.push(target); },
    render(mesh:THREE.Mesh) { passes.push(mesh.material as THREE.ShaderMaterial); },
  } as unknown as THREE.WebGLRenderer;
  const world = vi.fn();
  light.draw(renderer,camera,world);
  expect(world).toHaveBeenCalledTimes(1);
  expect(targets[0]?.samples).toBe(4);
  expect(targets[0]?.texture.type).toBe(THREE.HalfFloatType);
  expect(targets[0]?.depthTexture).toBe(passes[0]!.uniforms.depthView!.value);
  expect(targets[1]?.texture.format).toBe(THREE.RGFormat);
  expect(passes[1]!.uniforms.contacts!.value).toBe(targets[1]?.texture);
  expect(targets.at(-1)).toBeNull();
  expect(passes.map(p=>p.toneMapped)).toEqual([false,true]);
  expect(passes[1]?.fragmentShader.match(/<tonemapping_fragment>/g)).toHaveLength(1);
  const point = new THREE.Vector3(.57, .2, -8.5), ndc = point.clone().project(camera);
  const { x,y,z,w } = passes[0]!.uniforms.lens!.value;
  const range = passes[0]!.uniforms.rangeMF!.value;
  const distance = range.x/(1-(ndc.z*.5+.5)*range.y);
  expect(point.distanceTo(new THREE.Vector3((ndc.x+z)*x,(ndc.y+w)*y,-1).multiplyScalar(distance))).toBeLessThan(1e-10);
  expect(renderer.info.autoReset).toBe(true);
  renderer.info.autoReset=false;
  domElement.width=900; domElement.height=1200;
  light.draw(renderer,camera,world);
  expect([targets[0]?.width,targets[0]?.height]).toEqual([900,1200]);
  expect(passes[0]!.uniforms.pixel!.value.toArray()).toEqual([1/900,1/1200]);
  expect(()=>light.draw(renderer,camera,()=>{throw Error('interrupted');})).toThrow('interrupted');
  expect(targets.at(-1)).toBeNull();
  expect(renderer.info.autoReset).toBe(false);
  const disposed = vi.fn();
  for(const item of [targets[0],targets[1],passes[0],passes[1]]) item!.addEventListener('dispose',disposed);
  light.dispose();
  expect(disposed).toHaveBeenCalledTimes(4);
});

it('moves the shadow camera by integral light-space pixels at each focus cut', () => {
  const sun = new THREE.DirectionalLight(), probe = new THREE.Vector3(4.25,1.74,-2.98);
  for (const edge of [2048,4096]) {
    sun.shadow.mapSize.set(edge, edge);
    const pixel = (x:number, z:number) => {
      sun.target.position.set(x,0,z);
      sun.position.set(x-24,26,z+24);
      alignVillaSunGrid(sun);
      const c = sun.shadow.camera;
      c.position.copy(sun.position); c.lookAt(sun.target.position); c.updateMatrixWorld(true);
      expect(c.right-c.left).toBeCloseTo(68,8);
      expect(c.top-c.bottom).toBeCloseTo(68,8);
      return probe.clone().project(c).multiplyScalar(edge/2);
    };
    const zero = pixel(0,0);
    for(const [x,z] of [[4,8],[-16,-4],[156,72],[296,40]]) {
      const delta = pixel(x!,z!).sub(zero);
      expect(delta.x).toBeCloseTo(Math.round(delta.x),7);
      expect(delta.y).toBeCloseTo(Math.round(delta.y),7);
    }
  }
  sun.dispose();
});


it('resolves road water from the same off-axis HDR eye and restores the ordinary dry pass',()=>{
  const light=new VillaContactLight();
  const camera=new THREE.PerspectiveCamera(52,1.78,.04,3200);
  camera.rotation.set(-.33,.71,-.081,'YXZ');
  camera.setViewOffset(2048,1280,137,335,1377,796);
  camera.updateMatrixWorld(true);
  const up=new THREE.Vector3(0,1,0).transformDirection(camera.matrixWorldInverse);
  const use:boolean[]=[], pictures:THREE.ShaderMaterial[]=[];
  const renderer={
    domElement:{width:1377,height:796},info:{autoReset:true},
    setRenderTarget(){},
    render(mesh:THREE.Mesh){
      const mat=mesh.material as THREE.ShaderMaterial;
      pictures.push(mat);
      if(mat.name==='villa/contact-light')use.push(mat.uniforms.wetPass!.value);
    },
  } as unknown as THREE.WebGLRenderer;
  const world=vi.fn();
  try{
    const sky={horizon:new THREE.Color(0x909a97),top:new THREE.Color(0x395c79)};
    light.draw(renderer,camera,world,sky);
    const wet=pictures[1]!;
    expect(wet.uniforms.wetHorizon!.value).toEqual(sky.horizon);
    expect(wet.uniforms.wetZenith!.value).toEqual(sky.top);
    expect(wet.uniforms.depthView!.value).toBe(pictures[0]!.uniforms.depthView!.value);
    expect(wet.uniforms.wetUp!.value.distanceTo(up)).toBeLessThan(1e-8);
    expect(wet.uniforms.wetPass!.value).toBe(false);
    expect(wet.fragmentShader).toContain('wetResolve(');
    const rays=wet.fragmentShader.slice(wet.fragmentShader.indexOf('float rainDepth('),wet.fragmentShader.indexOf('void main('));
    expect(rays.match(/textureLod\((?:depthView|picture),[^)]+,0\.\)/g)).toHaveLength(4);
    expect(rays).not.toMatch(/\btexture(?:2D)?\(/);
    expect(wet.fragmentShader.indexOf('inLight=wetResolve')).toBeLessThan(wet.fragmentShader.indexOf('<tonemapping_fragment>'));
    light.draw(renderer,camera,world);
    expect(use).toEqual([true,false]);
    expect(pictures).toHaveLength(4);
    expect(world).toHaveBeenCalledTimes(2);
  }finally{light.dispose();}
});
