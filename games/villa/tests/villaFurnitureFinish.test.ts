import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createVillaActivities, VILLA_RACING } from '../src/villaActivities.js';
import { createVillaEnvelope, type VillaSurfaces } from '../src/villaEnvelope.js';
import { furnishVilla } from '../src/villaFurnishings.js';
import { FURNITURE_RECEIVERS as receivers } from '../src/villaFurnitureContacts.js';
import { createVillaGaming } from '../src/villaGaming.js';
import { CINEMA_PRINT } from '../src/villaInteriorCinema.js';
import { bindRoomSurfaces } from '../src/villaInteriorSurfaces.js';
import { chartMillStock, tagMillMaterial } from '../src/villaMillFinish.js';
import { addSurveyedSun } from '../src/villaSolarSurvey.js';
import { TEA_COLLECTION } from '../src/villaTeaCollection.js';
import { TEA_DISPLAY } from '../src/villaTeaDisplay.js';
import { createTeaRoom, TEA_TABLE, type TeaRoomState } from '../src/villaTeaRoom.js';
import { VillaStaticView } from '../src/villaStaticView.js';

type Surface = THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
const scene=new THREE.Scene(), batches:Surface[]=[], surfaces:Surface[]=[];
const samples={oak:new THREE.Texture(), limestone:new THREE.Texture(), plaster:new THREE.Texture()};
let furniture:ReturnType<typeof furnishVilla>, studio:ReturnType<typeof createVillaGaming>;
let sun:ReturnType<typeof addSurveyedSun>, staticView:VillaStaticView;
let beforeLight=0, beforeMeshes=0;
let originalHooks:boolean;
function compile(m:THREE.Material){
  const s={uniforms:THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
    fragmentShader:THREE.ShaderLib.standard.fragmentShader,
    vertexShader:THREE.ShaderLib.standard.vertexShader} as Parameters<THREE.Material['onBeforeCompile']>[0];
  m.onBeforeCompile(s,{} as THREE.WebGLRenderer);
  return s;
}
beforeAll(()=>{
  const ctx=new Proxy({}, {get:(_t,k)=>()=>k==='measureText'?{width:4}:{addColorStop(){}},set:()=>true});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  try {
    const palette=Object.fromEntries(['plaster','stone','glass','bronze','roof','oak'].map(k=>[k,new THREE.MeshStandardMaterial({name:k})])) as VillaSurfaces;
    createVillaEnvelope(scene,palette);
    furniture=furnishVilla(scene);
    studio=createVillaGaming(scene);
    scene.updateMatrixWorld(true);
    scene.traverse(o=>{
      if(o instanceof THREE.Light)beforeLight++;
      if(!(o instanceof THREE.Mesh))return;
      beforeMeshes++;
      if(o.name==='Batched villa details')batches.push(o as Surface);
      if(o.material instanceof THREE.MeshStandardMaterial)surfaces.push(o as Surface);
    });
    originalHooks=batches.every(b=>b.material.onBeforeCompile===THREE.Material.prototype.onBeforeCompile);
    staticView=new VillaStaticView(scene,true);
    bindRoomSurfaces(scene,samples);
    sun=addSurveyedSun(scene,undefined,undefined,true);
    staticView.sealEstateFinishes();
  }finally{vi.unstubAllGlobals();}
},25_000);
afterAll(()=>{
  sun?.dispose();staticView?.dispose();
  const materials=new Set<THREE.Material>(),maps=new Set<THREE.Texture>(Object.values(samples));
  scene.traverse(o=>{if(o instanceof THREE.Mesh){
    o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);
  }});
  for(const m of materials){for(const v of Object.values(m))if(v instanceof THREE.Texture)maps.add(v);m.dispose();}
  for(const t of maps)t.dispose();
  scene.clear();
});
const batch=(kind:string)=>batches.find(o=>o.material.userData.villaMillStock===kind)!;
const named=(name:string)=>surfaces.find(o=>o.material.name===name)!;
const materials=()=>new Set(surfaces.map(m=>m.material));
const rest={evening:true,fireplace:false,gaming:false,fedUntil:0};
const field=()=>batch('oak').material.aoMap as THREE.DataTexture;
function pressure(p:typeof receivers[keyof typeof receivers],x:number,z:number){
  const {width,data}=field().image;
  const u=p.left+Math.floor(p.cols*((x-p.x)/p.width+.5)),v=p.top+Math.floor(p.rows*((z-p.z)/p.depth+.5));
  return 1-(data as Uint8Array)[v*width+u]/255;
}

describe('Furniture finishes on the actual assembled villa',()=>{
  it('keeps position programs untouched during static classification and adds no geometry, lamps or material passes',()=>{
    let newMeshes=0,newLights=0;
    scene.traverse(o=>{if(o instanceof THREE.Mesh)newMeshes++; if(o instanceof THREE.Light)newLights++;});
    expect(originalHooks).toBe(true);
    expect(newMeshes).toBe(beforeMeshes);expect(newLights).toBe(beforeLight);
    expect(batches.length).toBeLessThanOrEqual(41);
    expect(batches.every(o=>o.geometry.userData.villaRigidBatch && o.geometry.groups.length===0)).toBe(true);
    const extra=new Set<THREE.Texture>();
    for(const m of materials())for(const t of [m.map,m.roughnessMap,m.aoMap])
      if(t && ['joinery/satin-brass','terrace/woven-canvas','furniture/bearing-faces'].includes(t.name))extra.add(t);
    expect(extra.size).toBe(3);
    expect([...extra].reduce((n,t)=>n+(t as THREE.DataTexture).image.data!.byteLength,0)).toBe(384*1024);
  });
  it('reuses the same filtered stock map for oak and waxed walnut, composes with the room survey, and leaves mineral stock alone',()=>{
    const oak=compile(batch('oak').material),walnut=compile(batch('walnut').material),stone=compile(batch('limestone').material);
    for(const s of [oak,walnut]){
      expect(s.uniforms.villaMillMap.value).toBe(samples.oak);
      expect(s.fragmentShader.match(/texture2D\(villaMillMap/g)).toHaveLength(1);
      expect(s.fragmentShader).toContain('roughnessFactor=millRoughness');
      expect(s.fragmentShader).toContain('villaRoomIrradiance');
      expect(s.fragmentShader).toContain('vBearing');
      expect(s.vertexShader.match(/#include <project_vertex>/g)).toHaveLength(1);
    }
    expect(walnut.uniforms.villaMillOil.value).toBeLessThan(oak.uniforms.villaMillOil.value);
    expect(stone.uniforms.villaMillMap.value).toBe(samples.limestone);
    expect(stone.fragmentShader).not.toContain('millRoughness');
    const satin=batches.find(b=>b.material.roughnessMap?.name==='joinery/satin-brass')!;
    const brush=satin.material.roughnessMap as THREE.DataTexture, pixels=brush.image.data as Uint8Array;
    let along=0,across=0;
    for(let y=1;y<128;y++)for(let x=1;x<128;x++){
      const k=(128*y+x)*4+1;
      along+=Math.abs(pixels[k]-pixels[k-4]);across+=Math.abs(pixels[k]-pixels[k-512]);
    }
    expect(across).toBeGreaterThan(4*along);
    expect(satin.material.metalness).toBeGreaterThan(.6);
    expect(brush.generateMipmaps).toBe(true);
  });
  it('distinguishes all thirteen drainage slats, their end grain, and the still-unaffected pool and terrace tea',()=>{
    const timber=batch('oak'), p=timber.geometry.getAttribute('position'), flags=timber.geometry.getAttribute('uv1');
    const boards=new Set<string>();let end=0,teak=0,pool=0;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(flags.getX(i)>4){
        teak++;
        if(y<7.19)throw Error('Teak outside the terrace');
        if(flags.getY(i)>16)end++;
        if(Math.abs(y-8.0205)<.0003 && Math.hypot(x+6,z+4.5)<.89)boards.add(String(Math.round((z+4.5)/.144)));
      }else if(x< -24.25 && flags.getX(i)<0)pool++;
    }
    expect(boards.size).toBe(13);expect(end).toBeGreaterThan(60);
    expect(teak).toBeGreaterThan(2000);expect(pool).toBeGreaterThan(100);
    const walnut=batch('walnut'),drink=new THREE.Raycaster(new THREE.Vector3(-6.5,7.8,3.4),new THREE.Vector3(0,-1,0),0,.11);
    expect(drink.intersectObject(walnut)[0]?.uv1?.x).toBe(-1);
  });
  it('shares the resident hardware normal only on cut timber and uses its metric chart, including the terrace',()=>{
    const scene=new THREE.Scene();
    const normals={oak:new THREE.Texture(),limestone:new THREE.Texture(),plaster:new THREE.Texture()};
    const parts=(['oak','walnut','limestone'] as const).map((kind,index)=>{
      expect(batch(kind).material.normalMap).toBeNull();
      const m=tagMillMaterial(new THREE.MeshStandardMaterial(),kind),g=new THREE.BoxGeometry(1.74,.076,.14);
      const before=g.getAttribute('uv').array.slice();
      chartMillStock(g,kind,index>0,32,false,index===0);
      if(index===0)expect(g.getAttribute('uv').array).toEqual(before);
      const o=new THREE.Mesh(g,m);scene.add(o);return o;
    });
    bindRoomSurfaces(scene,samples,normals);
    const live=addSurveyedSun(scene,undefined,undefined,false);
    try{
      const [oak,walnut,stone]=parts.map(o=>o.material);
      for(const m of [oak,walnut]){
        const s=compile(m);
        expect(m.normalMap).toBe(normals.oak);
        expect(s.vertexShader).toContain('vNormalMapUv=vMill.xy;');
        expect(s.fragmentShader).toContain('if(vMill.z>=0. && vMill.w<.5)');
        expect(s.fragmentShader.match(/#include <normal_fragment_maps>/g)).toHaveLength(1);
        expect(m.customProgramCacheKey()).toContain('timber-relief');
      }
      expect(walnut.normalScale.y).toBeGreaterThan(.2);
      expect(walnut.normalScale.y).toBeLessThan(oak.normalScale.y);
      expect(stone.normalMap).toBeNull();
      expect(compile(stone).vertexShader).not.toContain('vNormalMapUv=vMill.xy;');
    }finally{
      live.dispose();
      for(const o of parts){o.geometry.dispose();o.material.dispose();}
      Object.values(normals).forEach(t=>t.dispose());
    }
  });
  it('keeps outdoor canvas on individual cushion cuts, off the indoor pigments and terrace planters',()=>{
    const canvas=batches.filter(b=>b.material.map?.name==='terrace/woven-canvas');
    expect(canvas).toHaveLength(2);expect(canvas[0].material.map).toBe(canvas[1].material.map);
    let seat=0, inside=0, pot=0;
    for(const b of canvas){
      const p=b.geometry.getAttribute('position'),f=b.geometry.getAttribute('uv1');
      expect(f.count).toBe(p.count);expect(f.normalized).toBe(true);
      for(let i=0;i<p.count;i+=3){
        if(f.getX(i)!==f.getX(i+1)||f.getX(i)!==f.getX(i+2))throw Error('Split cloth triangle');
        if(f.getX(i)===1){
          seat++;
          if(p.getY(i)<7.5)throw Error('Cloth mapped outside the roof seats');
        }else if(p.getY(i)>7.5)pot++;
        else inside++;
      }
    }
    expect(seat).toBeGreaterThan(900);expect(inside).toBeGreaterThan(100);expect(pot).toBeGreaterThan(0);
    const map=canvas[0].material.map as THREE.DataTexture,bytes=map.image.data as Uint8Array;
    expect(bytes[2]).toBe(0);expect(bytes[4*10+2]).toBeGreaterThan(100);
    // The first basket runs across the sheet, the next along it.
    expect(bytes[1]).toBe(bytes[5]);expect(bytes[1]).not.toBe(bytes[4*128+1]);
    expect(bytes[4*4+1]).not.toBe(bytes[4*5+1]);expect(bytes[4*4+1]).toBe(bytes[4*(128+4)+1]);
    expect(map.magFilter).toBe(THREE.LinearFilter);
  });
});

describe('Small contact shadows and screen returns',()=>{
  it('separates tea shelf, support, tray and stone planes, with an open path through the chair feet',()=>{
    const {west,round,deck,tea,living,left,stand}=receivers;
    expect(field().format).toBe(THREE.RedFormat);
    for(const m of [batch('walnut'),named('exterior/bedded-stone'),named('tea-room/gallery-wood')])
      expect(m.material.aoMap).toBe(field());
    expect(pressure(living,-8.05,3.61)).toBeGreaterThan(.5);
    expect(pressure(living,-7.75,3.61)).toBeGreaterThan(.16);
    expect(pressure(living,-7.64,3.61)).toBe(0);
    expect(pressure(tea,TEA_TABLE.x+.205,TEA_TABLE.z)).toBeGreaterThan(.4);
    expect(pressure(deck,TEA_TABLE.x+.205,TEA_TABLE.z)).toBe(0);
    expect(pressure(deck,TEA_TABLE.x+.405,TEA_TABLE.z+.168)).toBeGreaterThan(.48);
    expect(pressure(left,TEA_DISPLAY.x+.64,TEA_DISPLAY.z)).toBeGreaterThan(.4);
    expect(pressure(stand,TEA_DISPLAY.x+.64,TEA_DISPLAY.z)).toBe(0);
    expect(pressure(west,-7+1.85*.34,3.4+.414*1.05-.0475)).toBeGreaterThan(.42);
    expect(pressure(round,-6+.246,-3.2+.238)).toBeGreaterThan(.5);
    expect(pressure(round,-6,-3.2)).toBe(0);
    const stone=named('exterior/bedded-stone');
    const ray=new THREE.Raycaster(new THREE.Vector3(-6+.246,7.36,-3.2+.238),new THREE.Vector3(0,-1,0),0,.21);
    const hit=ray.intersectObject(stone)[0];expect(hit?.point.y).toBeCloseTo(7.2,2);
    expect(hit?.face?.normal.y).toBeGreaterThan(.9);
  });
  it('fades only moving vessels and also clears the cup on a same-frame handoff, without uploading the field',()=>{
    const shelf=compile(named('pantry/honed-fired-and-brushed').material);
    const timber=compile(batch('walnut').material),weights=shelf.uniforms.villaTeaFeet.value as THREE.Vector4;
    const stamp=field(),version=stamp.version;
    const tea:TeaRoomState={...createTeaRoom(),leaf:TEA_COLLECTION[0].id};
    const pose=(phase:TeaRoomState['phase'],elapsed:number)=>{
      tea.phase=phase;tea.elapsed=elapsed;
      furniture.update(elapsed,{...rest,teaRoom:tea});
    };
    pose('idle',0);expect(weights.toArray()).toEqual([1,1,1,1]);
    pose('steeping',.35);expect(timber.uniforms.villaScoop.value).toBe(0);
    pose('steeping',1.25);expect(weights.w).toBe(0);
    pose('pouring',1.3);expect(weights.y).toBe(0);expect(weights.x).toBe(1);
    pose('served',0);expect(weights.toArray()).toEqual([1,1,0,1]);
    tea.carried=true;pose('served',0);expect(weights.x).toBe(0);
    tea.carried=false;pose('served',0);expect(weights.x).toBe(1);
    pose('drinking',1.1);expect(weights.x).toBe(0);
    pose('idle',0);expect(weights.toArray()).toEqual([1,1,1,1]);
    expect(field()).toBe(stamp);expect(field().version).toBe(version);
  });
  it('samples the real Inlet print on the leather and walnut, with independent receiver lighting',()=>{
    const leather=compile(named('interior/sewn-textiles').material),wood=compile(batch('walnut').material);
    const source=named('Woven projection screen / receiver lamps').material;
    for(const s of [leather,wood]){
      expect(s.uniforms.villaArtwork0.value).toBe(source.emissiveMap);
      expect(s.uniforms.villaPanelCentre0.value.toArray()).toEqual([CINEMA_PRINT.x,CINEMA_PRINT.y,CINEMA_PRINT.z+CINEMA_PRINT.offset]);
      expect(s.fragmentShader).toContain('textureLod(artwork');
      expect(s.fragmentShader).toContain('reflect(-geometryViewDir,geometryNormal)');
      expect(s.uniforms.villaArtwork1).toBeUndefined();
      expect(s.uniforms.villaFloorContact).toBeDefined();
    }
  });
  it('uses both physical monitor centres and the live TV source, without coupling them to showcase lights',()=>{
    const keys=surfaces.find(o=>{
      const image=o.material.map?.image as HTMLCanvasElement|undefined;
      return o.parent?.name==='villaGaming'&&image?.width===1024&&image.height===512;
    })!;
    const s=compile(keys.material), u=s.uniforms;
    expect(u.villaPanelCentre0.value.toArray()).toEqual([7.05,1.17,3.62+.068]);
    expect(u.villaPanelCentre1.value.x).toBeCloseTo(6.25+.068*Math.sin(.18));
    expect(u.villaPanelCentre2.value.z).toBeCloseTo(VILLA_RACING.screen.z-.068);
    const displays:THREE.MeshBasicMaterial[]=[];
    scene.getObjectByName('villaGaming')!.traverse(o=>{if(o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial)displays.push(o.material);});
    for(const i of [0,1,2]){
      const map=u['villaArtwork'+i].value;
      expect(map.generateMipmaps).toBe(true);
      expect(displays.some(m=>m.map===map && m.color===u['villaPanelPower'+i].value)).toBe(true);
    }
    const activity={...createVillaActivities(),gaming:true,displayLights:false};
    studio.update(0,activity);
    const tv=u.villaArtwork2.value as THREE.Texture,tick=tv.version;
    expect(u.villaPanelPower0.value.r).toBe(1);
    studio.update(1,{...activity,gaming:false,displayLights:true,screenSource:'switch'});
    expect(u.villaPanelPower0.value.r).toBeLessThan(.01);
    expect(u.villaPanelPower1.value.r).toBeLessThan(.01);
    expect(u.villaPanelPower2.value.r).toBe(1);
    expect(tv.version).toBeGreaterThan(tick);expect(u.villaArtwork2.value).toBe(tv);
  });
});
