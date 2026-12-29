import { lampCut } from '../src/villaSalonShade.js';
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
    expect(sh.vertexShader).toContain('vVillaDiffuser=step(.5,uv1.x);');
    expect(sh.fragmentShader).toContain('varying float vVillaDiffuser;');
    expect(m.userData.villaCoveredLamp).toBe('cloth');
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
    const s=compile(a),t=compile(b);expect(first).toHaveBeenCalledOnce();expect(a.customProgramCacheKey()).toBe('previous-finish|villa-linen-shade-v3');
    const va=s.uniforms.villaClothLevels.value,vb=t.uniforms.villaClothLevels.value,m= villaShadeCircuit('master'),l=villaShadeCircuit('living');
    A.update(1,id=>id==='master'?.4:1);B.update(0,()=>1);expect(va).not.toBe(vb);expect(va[m]).toBeCloseTo(.084);expect(va[l]).toBeCloseTo(.36);expect(vb[m]+vb[l]+va[0]).toBe(0);
    A.update(1,id=>Number(id==='master'));expect(va[m]).toBeCloseTo(.21);expect(va[l]).toBe(0);
    const freed=vi.fn();map.addEventListener('dispose',freed);a.dispose();A.update(1,()=>1);
    expect(a.onBeforeCompile).toBe(first);expect(a.customProgramCacheKey).toBe(baseKey);expect(bindVillaLinenShade(a)).toBe(false);expect(va.every((x:number)=>x===0)).toBe(true);
    B.update(1,()=>1);expect(vb[l]).toBeCloseTo(.36);b.dispose();expect(freed).not.toHaveBeenCalled();g.dispose();map.dispose();expect(freed).toHaveBeenCalledOnce();
  });
});

describe('Binding hems and lamp transmission',()=>{
  for(const form of ['gathered','bedside','rice'] as const)it('binds two cut profiles of the '+form+' shade to exactly one practical',()=>{
    const linen=new THREE.MeshStandardMaterial(),kit=createVillaLinenShades(linen);
    const height=form==='rice'?1.28:form==='bedside'?-.1135:-.2025;
    const span=form==='rice'?.54:form==='bedside'?.227:.405;
    for(const near of [false,true]){
      const g=lampCut(form,near,.03);
      const xyz=g.getAttribute('position'),uv=g.getAttribute('uv'),norm=g.getAttribute('normal');
      const feedback=g.userData.villaShadeFalloff;
      kit.chart(g,'living');
      expect(g.userData.villaShadeFalloff).toBeUndefined();
      const ids=g.getAttribute('uv1');
      const p=new THREE.Vector3(),a=p.clone(),b=p.clone(),c=p.clone();
      let smallest=1,low=Infinity,high=0,metal=0,wrong=0,wide=0;
      let dark=0,bright=0,filled=0;
      for(let i=0;i<ids.count;i++){
        if(ids.getX(i)!==villaShadeCircuit('living')||Math.abs(feedback[i]-ids.getY(i)-1)>1e-6)wrong++;
        const t=(xyz.getY(i)-height)/span,z=1+ids.getY(i);
        low=Math.min(low,z);high=Math.max(high,z);
        if(t<.007||t>.993)metal=Math.max(metal,z);
        if(t>.12&&t<.81){dark+=z<.7?1:0;bright+=z>1?1:0;filled++;}
      }
      const ix=g.index!;
      expect(ix.count).toBeGreaterThan(xyz.count*4);
      for(let k=0;k<ix.count;k+=3){
        const i=ix.getX(k),j=ix.getX(k+1),l=ix.getX(k+2);
        p.fromBufferAttribute(xyz,i);a.fromBufferAttribute(xyz,j);b.fromBufferAttribute(xyz,l);
        const area=a.sub(p).cross(b.sub(p));smallest=Math.min(smallest,area.length());
        if(area.dot(c.fromBufferAttribute(norm,i).add(p.fromBufferAttribute(norm,j)).add(b.fromBufferAttribute(norm,l)))<=0)wrong++;
        wide=Math.max(wide,Math.abs(uv.getX(i)-uv.getX(j)),Math.abs(uv.getX(i)-uv.getX(l)));
      }
      if(process.env.VILLA_YOKE_STATS)console.log({form,near,low,high,metal,wrong,wide,smallest,dark,bright,filled});
      expect(wrong).toBe(0);
      expect(smallest).toBeGreaterThan(1e-10);
      expect(wide).toBeLessThan(.127);
      expect(low).toBeGreaterThan(.02);
      expect(high).toBeLessThan(1.65);
      expect(metal).toBeLessThan(.24);
      expect(high-low).toBeGreaterThan(.67);
      expect(filled).toBeGreaterThan(0);
      g.dispose();
    }
    linen.dispose();
  });
});
