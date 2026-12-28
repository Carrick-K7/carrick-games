import {afterEach,expect,it,vi} from 'vitest';
import * as THREE from 'three';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {VillaModelBuilder,villaMaterial} from '../src/villaModel.js';
import {faceVillaStone} from '../src/villaAshlar.js';
import {fitVillaLanterns} from '../src/villaEntryLantern.js';
import {villaQuarryStone,loadVillaQuarry,villaBeddedStone} from '../src/villaQuarryFinish.js';
import {VILLA_QUARRY} from '../src/villaQuarry.js';
import {createVillaHome} from '../src/villaHome.js';
import {fitVillaHouseOptics} from '../src/villaHouseLightOptics.js';
import {VILLA_ENTRY_CIRCUIT} from '../src/villaHouseLights.js';
import {unpackSurvey, VILLA_SUN_FIELD} from '../src/villaSolarSurvey.js';
import {VILLA_SUN_PATH,VILLA_SUN_BYTES_LENGTH,VILLA_SUN_ENCODED_SHA256} from '../src/villaSunSurveyData.js';
import {VILLA_OPENING_SCHEDULE} from '../src/villaWorld.js';

const scenes:THREE.Object3D[]=[];
function site(){
  const scene=new THREE.Scene();
  scenes.push(scene);
  const b=new VillaModelBuilder(scene,'skin');
  const stone=villaQuarryStone(),brass=villaMaterial('#52473f',.43,.58);
  const house=fitVillaHouseOptics(scene);
  faceVillaStone(b,stone);
  fitVillaLanterns(b,brass,house.portico,stone);
  const root=b.finish();
  scene.updateMatrixWorld(true);
  const surface=root.children.find(o=>(o as THREE.Mesh).material===stone) as THREE.Mesh;
  const hit=(x:number,y:number,z:number,dx=0,dz=-1)=>
    new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(dx,0,dz),0,1.6).intersectObject(surface,false)[0];
  return {house,root,stone,brass,surface,hit};
}
afterEach(()=>{
  vi.unstubAllGlobals();
  const mats=new Set<THREE.Material>();
  for(const scene of scenes.splice(0)){
    scene.traverse(o=>{if(o instanceof THREE.Mesh){mats.add(o.material);o.geometry.dispose();}});
    scene.clear();
  }
  for(const m of mats){for(const t of Object.values(m))if(t instanceof THREE.Texture)t.dispose();m.dispose();}
});

it('lays four true mitred elevations, with a 16 mm recessed bed and 2.6 mm eased arris',()=>{
  const {hit,root}=site();
  expect(root.children).toHaveLength(3);
  expect(hit(2.1,1.2,10).point.z).toBeCloseTo(9.136,5);
  expect(hit(2.1,1.308,10).point.z).toBeCloseTo(9.120,5);
  const slope=hit(2.1,1.3113,10);
  expect(slope.point.z).toBeGreaterThan(9.133);
  expect(slope.point.z).toBeLessThan(9.136);
  expect(Math.abs(slope.face!.normal.y)).toBeGreaterThan(.18);
  expect(hit(2.1,.109,10)).toBeUndefined();
  expect(hit(-13.71,1.157,-19,0,1).point.z).toBeCloseTo(-18.336,5);
  expect(hit(-25,4.7,-8.43,1,0).point.x).toBeCloseTo(-24.336,5);
  expect(hit(29,1.42,3,-1,0).point.x).toBeCloseTo(28.336,5);
  expect(hit(29,1.42,-3,-1,0)).toBeUndefined();
  expect(hit(-24.334,1.2,10).point.z).toBeCloseTo(9.136,5);
  expect(hit(-25,1.2,9.134,1,0).point.x).toBeCloseTo(-24.336,5);
  expect(hit(2.1,3.28,10).point.z).toBeGreaterThan(9.133);
  expect(hit(3.87,.311,10)).toBeUndefined();
  expect(hit(3.87,.221,10).point.z).toBeCloseTo(9.136,5);
});

it('keeps the central passage and the glazing free on both floors, and does not wrap into the garage',()=>{
  const {surface,hit}=site();
  for(const span of VILLA_OPENING_SCHEDULE){
    if(span.axis!=='x'||span.fixed!==9||span.base>7)continue;
    for(const h of [.405,1.552,2.873])for(const x of [span.from+.023,(span.to+span.from)/2,span.to-.023]){
      expect(hit(x,span.base+h,10)).toBeUndefined();
    }
  }
  const a=hit(2.01,1.01,10).uv!,b=hit(2.17,1.13,10).uv!;
  expect((b.x-a.x)*2.56).toBeCloseTo(.16,5);
  expect((b.y-a.y)*1.28).toBeCloseTo(.12,5);
  const g=surface.geometry, p=g.getAttribute('position'), uv=g.getAttribute('uv');
  let min=Infinity,chart=Infinity;
  const v=(i:number)=>new THREE.Vector3().fromBufferAttribute(p,i);
  for(let i=0;i<p.count;i+=3){
    const o=v(i),a=v(i+1).sub(o),b=v(i+2).sub(o);
    min=Math.min(min,a.cross(b).length());
    chart=Math.min(chart,Math.abs((uv.getX(i+1)-uv.getX(i))*(uv.getY(i+2)-uv.getY(i))-
      (uv.getY(i+1)-uv.getY(i))*(uv.getX(i+2)-uv.getX(i))));
  }
  expect(min).toBeGreaterThan(1e-8);
  expect(chart).toBeGreaterThan(1e-10);
});

it('wires the opal and the local wall wash to the same existing entry sensor',()=>{
  const {stone,root,brass,house}=site();
  const home=createVillaHome();
  home.lightLevels[VILLA_ENTRY_CIRCUIT]=.625;home.lighting.entryLevel=.8;
  house.update(home);
  const {flux,opal}=house.portico;
  expect(opal.emissiveIntensity).toBeCloseTo(1.6);
  expect(flux.value.r).toBeCloseTo(opal.emissive.r*.5);
  for(const x of [-3.455,2.515]){
    const cast=(h:number,s=0)=>new THREE.Raycaster(new THREE.Vector3(x+s,h,10),new THREE.Vector3(0,0,-1),0,1)
      .intersectObject(root,true)[0];
    expect((cast(1.61).object as THREE.Mesh).material).toBe(opal);
    expect(cast(1.61).point.z).toBeCloseTo(9.2776,3);
    expect((cast(1.99).object as THREE.Mesh).material).toBe(brass);
    expect(cast(1.61,.045).point.z).toBeLessThan(9.16);
  }
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,
    fragmentShader:THREE.ShaderLib.standard.fragmentShader} as Parameters<THREE.Material['onBeforeCompile']>[0];
  stone.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
  expect(shader.uniforms.villaEntryFlux).toBe(flux);
  expect(shader.fragmentShader).toContain('vec3 finishSample');
  expect(shader.fragmentShader).toContain('villaEntryFlux*diffuseColor.rgb');
  home.lighting.entryLevel=0;house.update(home);
  expect(opal.emissiveIntensity).toBe(0);
  expect(flux.value.toArray()).toEqual([0,0,0]);
});

it('attests colour, matching tangent slopes and linear roughness as two lossless plates',()=>{
  for(const data of Object.values(VILLA_QUARRY)){
    const bytes=readFileSync(new URL('../public/'+data.path,import.meta.url));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(data.sha256);
    expect(bytes.readUInt32LE(4)+8).toBe(data.bytes);
    expect(bytes.byteLength).toBe(data.bytes);
    expect(bytes.toString('ascii',8,16)).toBe('WEBPVP8L');
    const size=bytes.readUInt32LE(21);
    expect([1+(size&16383),1+((size>>14)&16383)]).toEqual([4096,2048]);
  }
});

it.each([true,false])('never pairs high resolution stone colour with unrelated relief (bad plate %s)',async bad=>{
  const {stone}=site(), old=[stone.map,stone.normalMap],closed=vi.fn(),ready=vi.fn();
  vi.stubGlobal('fetch',async (url:string)=>{
    const p=Object.values(VILLA_QUARRY).find(record=>'/immutable/'+record.path===url)!;
    return {ok:true,blob:async()=>({size:p.bytes,width:p.w,height:p.h})};
  });
  vi.stubGlobal('createImageBitmap',async(b:Blob)=>({...b,width:bad&&b.size===VILLA_QUARRY.relief.bytes?1024:4096,close:closed}));
  const bed=villaBeddedStone(stone);
  const task=loadVillaQuarry(stone,p=>'/immutable/'+p,ready,bed);
  expect(await task.ready).toEqual({grain:'decoded',relief:bad?'failed':'decoded'});
  expect(ready).toHaveBeenCalledTimes(bad?0:1);
  expect(stone.map===old[0]).toBe(bad);
  expect(bed.map).toBe(stone.map);expect(bed.normalMap).toBe(stone.normalMap);
  expect(bed.onBeforeCompile).not.toBe(stone.onBeforeCompile);bed.dispose();
  expect(stone.normalMap===old[1]).toBe(bad);
  expect(stone.map?.colorSpace).toBe(THREE.SRGBColorSpace);
  expect(stone.normalMap?.colorSpace).toBe(THREE.NoColorSpace);
  expect(stone.normalMap?.wrapT).toBe(THREE.RepeatWrapping);
  task.dispose();task.dispose();
  expect(closed).toHaveBeenCalledTimes(2);
});

it('folds a mineral cover over the exposed oak at ground level without bridging a doorway',()=>{
  const {surface}=site();
  const down=(x:number,z:number)=>new THREE.Raycaster(new THREE.Vector3(x,.14,z),new THREE.Vector3(0,-1,0),0,.25)
    .intersectObject(surface,false)[0];
  expect(down(-2.5,9.17).point.y).toBeCloseTo(.004,5);
  expect(down(7,9.185).point.y).toBeCloseTo(.004,5);
  expect(down(-24.385,6).point.y).toBeCloseTo(.004,5);
  expect(down(0,9.17)).toBeUndefined();
  expect(down(2,9.224)).toBeUndefined();
});

it('measures the open approach instead of keeping the retired south gate in distant sunlight',()=>{
  const packed=readFileSync(new URL('../public/'+VILLA_SUN_PATH,import.meta.url));
  expect(packed.byteLength).toBe(VILLA_SUN_BYTES_LENGTH);
  expect(createHash('sha256').update(packed).digest('hex')).toBe(VILLA_SUN_ENCODED_SHA256);
  const g=VILLA_SUN_FIELD;
  const heights=unpackSurvey(packed,g.cols*g.rows);
  const at=(x:number,z:number)=>{
    const i=Math.floor((x-g.left)*g.cols/g.width)+g.cols*Math.floor((z-g.top)*g.rows/g.depth);
    return g.minY+heights[i]!*(g.maxY-g.minY)/255;
  };
  const path=[];
  for(let x=8;x<20;x+=.125)for(let z=157;z<163;z+=.125)path.push(at(x,z));
  expect(path).toHaveLength(4608);
  expect(Math.max(...path)).toBeLessThan(3);
  expect(path.filter(h=>h>1.25).length).toBeLessThan(60);
  expect(at(4,-10)).toBeGreaterThan(6.7);
});
