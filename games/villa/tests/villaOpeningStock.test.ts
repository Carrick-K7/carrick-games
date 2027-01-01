import {afterEach,expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {VillaModelBuilder,villaMaterial} from '../src/villaModel.js';
import {casePassage,fitFixedLight} from '../src/villaOpeningStock.js';
import {drawnSection,satinBronze,loadBronze} from '../src/villaDrawnBronze.js';
import {filterVillaMetalLight} from '../src/villaMetalOptics.js';
import {cabinSteel} from '../src/villaCabinDetail.js';
import {VILLA_BRONZE} from '../src/villaBronzeData.js';

const scenes:THREE.Scene[]=[];
const materials=new Set<THREE.Material>();
function bay(kind:'outside'|'inside'|'window'='window'){
  const scene=new THREE.Scene();
  scenes.push(scene);
  const b=new VillaModelBuilder(scene,'opening');
  const surface={metal:satinBronze(),gasket:villaMaterial('#343736',.87),glass:villaMaterial('#d6e9ef',.13),
    timber:villaMaterial('#988173',.58),stone:villaMaterial('#dedbca',.74)};
  for(const mat of Object.values(surface))materials.add(mat);
  if(kind==='window')fitFixedLight(b,3.2,103,surface);
  else casePassage(b,2.9,kind==='outside',103,surface);
  const root=b.finish();
  scene.updateMatrixWorld(true);
  const ray=(x:number,y:number,z:number,dx:number,dy:number,dz:number)=>
    new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(dx,dy,dz),0,1.4).intersectObject(root,true)[0];
  const face=(x:number,y:number,sign=1)=>ray(x,y,sign*.65,0,0,-sign);
  const down=(x:number,z:number)=>ray(x,.55,z,0,-1,0);
  return {...surface,root,face,down};
}
afterEach(()=>{
  vi.unstubAllGlobals();
  for(const scene of scenes.splice(0)){
    scene.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
    scene.clear();
  }
  for(const mat of materials){
    for(const t of Object.values(mat))if(t instanceof THREE.Texture)t.dispose();
    mat.dispose();
  }
  materials.clear();
});
const material=(hit:THREE.Intersection)=>(hit.object as THREE.Mesh).material;

it('fits a double pressure cap and a separate pliable seal on all four pane edges',()=>{
  const {face,metal,glass,gasket}=bay();
  expect(face(0,1.4).point.z).toBeCloseTo(.068,5);
  expect(face(0,1.4,-1).point.z).toBeCloseTo(-.064,5);
  for(const sign of [-1,1])for(const side of [-1,1]){
    expect(material(face(side*.024,1.53,sign))).toBe(metal);
    expect(material(face(side*.031,1.53,sign))).toBe(gasket);
    expect(material(face(side*.039,1.53,sign))).toBe(glass);
    expect(face(side*.039,1.53,sign).point.z).toBeCloseTo(sign*.0175,6);
    for(const h of [.370,2.932])expect(material(face(side*.6,h,sign))).toBe(gasket);
    for(const h of [.38,2.921])expect(material(face(side*.6,h,sign))).toBe(glass);
  }
});
it('keeps two 47 mm drainage covers per bay, a setback below each lip and a sloping sill',()=>{
  const {stone,metal,face,down}=bay();
  for(const x of [-1.46,-.14,.14,1.46]){
    const lip=face(x,.326);
    expect(material(lip)).toBe(metal);
    expect(lip.point.z).toBeGreaterThan(.08);
    expect(face(x+.025,.326).point.z).toBeLessThan(.07);
  }
  const inner=down(.47,.083),outer=down(.47,.161);
  expect(material(inner)).toBe(stone);
  expect(inner.point.y-outer.point.y).toBeGreaterThan(.005);
  expect(down(.47,.1751)).toBeUndefined();
});

it.each(['outside','inside'] as const)('keeps a 2.9 m open span below the mitred head and both inlays (%s)',kind=>{
  const {face,down,metal,timber}=bay(kind);
  for(const sign of [-1,1])for(const side of [-1,1]){
    for(const h of [.015,.85,1.68,2.955])expect(face(side*1.449,h,sign)).toBeUndefined();
    expect(material(face(side*1.4705,1.61,sign))).toBe(metal);
    expect(material(face(side*1.483,1.61,sign))).toBe(timber);
    expect(material(face(side*.67,2.99034,sign))).toBe(metal);
    expect(material(face(side*.67,3.011,sign))).toBe(timber);
  }
  if(kind==='inside'){
    expect(down(.15,.035)).toBeUndefined();
    return;
  }
  for(const n of [-2,-1,0,1,2]){
    const z=.028*n-.0125;
    expect(down(.12,z).point.y).toBeCloseTo(.0115,6);
    expect(down(.12,z-.008).point.y).toBeCloseTo(.009,6);
  }
  expect(down(.12,.105).point.y).toBeLessThan(.009);
  expect(down(.12,.216)).toBeUndefined();
});

it('lays the brushed grain along the extrusion and wraps the narrow chart round each bevel',()=>{
  for(const axis of ['x','y','z'] as const){
    const g=drawnSection(axis,2.4,[[0,0],[.008,0],[.008,.008],[0,.008]],13);
    const uv=g.getAttribute('uv');
    expect(uv.getX(2)-uv.getX(0)).toBeCloseTo(1.5,5);
    expect(uv.getY(2)-uv.getY(0)).toBeCloseTo(.008/.256,5);
    expect(g.getAttribute('color').getX(0)).toBeGreaterThan(.96);
    g.dispose();
  }
});

it('checks the locally shipped colour and linear relief plates including the VP8L header',()=>{
  for(const d of Object.values(VILLA_BRONZE)){
    const buf=readFileSync(new URL('../public/'+d.path,import.meta.url));
    expect(buf.byteLength).toBe(d.bytes);
    expect(createHash('sha256').update(buf).digest('hex')).toBe(d.sha256);
    expect(buf.toString('ascii',8,16)).toBe('WEBPVP8L');
    const size=buf.readUInt32LE(21);
    expect([1+(size&16383),1+((size>>14)&16383)]).toEqual([2048,2048]);
  }
});
it.each([true,false])('decodes an atomic bronze pair and releases exactly once with a truncated relief %s',async bad=>{
  const mat=satinBronze(),changed=vi.fn(),closed=vi.fn();
  materials.add(mat);
  expect(mat.anisotropy).toBeGreaterThan(.4);
  expect(mat.anisotropyRotation).toBeCloseTo(Math.PI*.5);
  const old=[mat.map,mat.normalMap];
  vi.stubGlobal('fetch',async (url:string)=>{
    const plate=Object.values(VILLA_BRONZE).find(p=>'/v/'+p.path===url)!;
    return {ok:true,blob:async()=>({size:plate.bytes-Number(bad&&plate===VILLA_BRONZE.relief)})};
  });
  vi.stubGlobal('createImageBitmap',async()=>({width:2048,height:2048,close:closed}));
  const steel=cabinSteel(mat.normalMap), independent=cabinSteel();
  materials.add(steel);materials.add(independent);
  const hairline=steel.map;
  const loading=loadBronze(mat,p=>'/v/'+p,changed,[steel,independent]);
  expect(await loading.ready).toEqual({grain:'decoded',relief:bad?'failed':'decoded'});
  expect(changed).toHaveBeenCalledTimes(bad?0:1);
  expect(steel.normalMap).toBe(mat.normalMap);
  expect(steel.map).toBe(hairline);
  expect(independent.normalMap).toBeNull();
  expect(old[0]===mat.map).toBe(bad);
  expect(old[1]===mat.normalMap).toBe(bad);
  expect(mat.map?.colorSpace).toBe(THREE.SRGBColorSpace);
  expect(mat.normalMap?.colorSpace).toBe(THREE.NoColorSpace);
  expect(mat.normalMap?.userData.villaRelief).toBe('bronze');
  loading.dispose();loading.dispose();
  expect(closed).toHaveBeenCalledTimes(bad?1:2);
});

it('isolates the resolved millwork shadow to a live directional pass, including the stock fallback',()=>{
  const {metal,glass}=bay();
  expect(metal.userData.villaMilledShadow).toBe(true);
  expect(glass.userData.villaMilledShadow).toBeUndefined();
  const src=filterVillaMetalLight('#include <shadowmap_pars_fragment>\n'+THREE.ShaderChunk.lights_fragment_begin);
  expect(src).toContain('defined(SHADOWMAP_TYPE_PCF)');
  expect(src).toContain('#define villaJointLight getShadow');
  const taps = [...src.matchAll(/villaJointTap\(depth, [^;]*vec2\((-?\d)\., (-?\d)\.\), ratio\);/g)]
    .map(([,x,y]) => [Number(x),Number(y)]);
  const offsets = [...src.matchAll(/z \+ (-?\d)\. \* 0\.000067/g)].map(([,dz])=> Number(dz));
  expect(taps).toEqual(Array.from({length:25},(_,i)=> [Math.floor(i/5)-2,i%5-2]));
  expect(offsets).toEqual([-2,-1,0,1,2]);
  const weight=taps.reduce((sum,[x,y]) => sum+(3-Math.abs(x))*(3-Math.abs(y))*offsets.length,0);
  expect(weight).toBe(405);
  expect(src).toContain('ratio/405.');
  expect(src.match(/textureLod\(depth,/g)).toHaveLength(5);
  expect(src).not.toMatch(/\btexture\s*\(\s*depth,/);
  expect(src).toContain('villaJointLight( directionalShadowMap[');
  expect(src).not.toContain('villaJointLight( spotShadowMap[');
  expect(src).toContain('getPointShadow( pointShadowMap[');
});
