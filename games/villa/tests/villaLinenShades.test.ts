import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { bindVillaLinenShade,createVillaLinenShades,villaShadeCircuit } from '../src/villaLinenShades.js';
import { bindRoomSurfaces } from '../src/villaInteriorSurfaces.js';

const compile=(m:THREE.Material)=>{
  const sh={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader} as Parameters<THREE.Material['onBeforeCompile']>[0];
  m.onBeforeCompile(sh,{} as THREE.WebGLRenderer);return sh;
};
describe('switched light transmitted by the original linen draw',()=>{
  it('does not change UV0, add a texture or move a vertex; only tagged triangles use their actual circuit',()=>{
    const tex=new THREE.Texture(), m=new THREE.MeshStandardMaterial({map:tex,color:0xffffff,roughness:.93}), cloth=createVillaLinenShades(m);
    const a=new THREE.PlaneGeometry(),b=a.clone();const uv=a.attributes.uv, xyz=a.attributes.position;
    cloth.chart(a);cloth.chart(b,'living');expect(a.attributes.uv).toBe(uv);expect(a.attributes.position).toBe(xyz);
    expect(a.attributes.uv1.array.every(v=>v===0)).toBe(true);
    for(let i=0;i<b.attributes.position.count;i++)expect(b.attributes.uv1.getX(i)).toBe(villaShadeCircuit('living'));
    const stock=THREE.Material.prototype.onBeforeCompile;expect(m.onBeforeCompile).toBe(stock); // index/range pass still sees a stock material
    const scene=new THREE.Scene();scene.add(new THREE.Mesh(a,m),new THREE.Mesh(b,m));
    bindRoomSurfaces(scene,{oak:tex,limestone:tex,plaster:tex});const patch=m.onBeforeCompile,key=m.customProgramCacheKey();
    expect(patch).not.toBe(stock);expect(bindVillaLinenShade(m)).toBe(true);expect(m.onBeforeCompile).toBe(patch);expect(m.customProgramCacheKey()).toBe(key);
    const sh=compile(m), tx=sh.uniforms.villaClothLevels, idx=villaShadeCircuit('living');
    expect(sh.vertexShader).toContain('villaClothLevels[int(uv1.x)]');expect(sh.vertexShader).not.toContain('transformed=');
    expect(sh.fragmentShader).toContain('totalEmissiveRadiance += diffuseColor.rgb * (villaClothTint * vVillaShadeLevel)');
    expect(sh.fragmentShader.match(/texture(?:2D)?\(/g)).toEqual(THREE.ShaderLib.standard.fragmentShader.match(/texture(?:2D)?\(/g));
    expect(sh.uniforms.villaClothTint.value.getHex()).toBe(0xffd19c);expect(m.map).toBe(tex);expect(m.emissiveMap).toBeNull();expect(m.emissive.getHex()).toBe(0);
    const version=m.version;cloth.update(1,()=>1);expect(tx.value[idx]).toBeCloseTo(.36);expect(tx.value[0]).toBe(0);
    cloth.update(1,()=>0);expect(tx.value[idx]).toBe(0);expect(m.version).toBe(version);expect(m.customProgramCacheKey()).toBe(key);
    m.dispose();a.dispose();b.dispose();tex.dispose();
  });
  it('keeps scenes independent, supports individual fades, chains earlier hooks and retires without disposing shared textures',()=>{
    const map=new THREE.Texture(), a=new THREE.MeshStandardMaterial({map}), b=new THREE.MeshStandardMaterial({map});
    const first=vi.fn(), baseKey=()=> 'previous-finish';a.onBeforeCompile=first;a.customProgramCacheKey=baseKey;
    const A=createVillaLinenShades(a), B=createVillaLinenShades(b), g=new THREE.PlaneGeometry();
    for(const id of ['master','living']){A.chart(g,id);B.chart(g,id);}bindVillaLinenShade(a);bindVillaLinenShade(b);
    const s=compile(a),t=compile(b);expect(first).toHaveBeenCalledOnce();expect(a.customProgramCacheKey()).toBe('previous-finish|villa-linen-shade-v1');
    const va=s.uniforms.villaClothLevels.value,vb=t.uniforms.villaClothLevels.value,m= villaShadeCircuit('master'),l=villaShadeCircuit('living');
    A.update(1,id=>id==='master'?.4:1);B.update(0,()=>1);expect(va).not.toBe(vb);expect(va[m]).toBeCloseTo(.084);expect(va[l]).toBeCloseTo(.36);expect(vb[m]+vb[l]+va[0]).toBe(0);
    A.update(1,id=>Number(id==='master'));expect(va[m]).toBeCloseTo(.21);expect(va[l]).toBe(0);
    const freed=vi.fn();map.addEventListener('dispose',freed);a.dispose();A.update(1,()=>1);
    expect(a.onBeforeCompile).toBe(first);expect(a.customProgramCacheKey).toBe(baseKey);expect(bindVillaLinenShade(a)).toBe(false);expect(va.every((x:number)=>x===0)).toBe(true);
    B.update(1,()=>1);expect(vb[l]).toBeCloseTo(.36);b.dispose();expect(freed).not.toHaveBeenCalled();g.dispose();map.dispose();expect(freed).toHaveBeenCalledOnce();
  });
});
