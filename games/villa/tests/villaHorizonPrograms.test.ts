import { createVillaDrivingCourse } from '../src/villaDrivingCourse.js';
import { indexVillaRigidSurfaces } from '../src/villaIndexedSurface.js';
import { createVillaPetModel } from '../src/villaPetModel.js';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createVillaGrandJetModel } from '../src/villaGrandJetModel.js';
import { createVillaGrandJetFlight } from '../src/villaGrandJetFlight.js';
import { VillaGearBounds, VillaHorizonPrograms } from '../src/villaHorizonPrograms.js';

const eye = () => new THREE.PerspectiveCamera(41, 16 / 9, .065, 1020);

describe('A glimpse across the house floor toward the apron', () => {
  it('keeps the full moving hull inside a rigid joint envelope in every surveyed pose', () => {
    const scene = new THREE.Scene(), f = createVillaGrandJetFlight(), jet = createVillaGrandJetModel(scene, f);
    const moving = jet.bounds.parts, p = new THREE.Vector3();
    const n = moving.geometry.getAttribute('position').count;
    expect(n).toBeGreaterThan(19000);
    expect(moving.skeleton.bones.length).toBeGreaterThanOrEqual(38);
    try {
      for (let i = 0; i <= 16; i++) {
        const u = i / 16;
        Object.assign(f, {
          x:160 + 931*u, y:118*u, z:60-u*2314, heading:u*6.2, pitch:.31*Math.sin(i), bank:.65*Math.cos(i),
          speed:107*u, stickBank:Math.sin(i*2.1), stickPitch:Math.cos(i*1.3), gearExtension:1-u,
          fanAngle:i*2.34, wheelAngle:i*1.765,
        });
        jet.update(f, u);
        // No preceding WebGL render to make the updated bones current.
        const box = jet.bounds.envelope()!.clone();
        scene.updateMatrixWorld(true);
        moving.skeleton.update();
        let outside = 0;
        for (let v=0; v<n; v++) {
          moving.getVertexPosition(v, p).applyMatrix4(moving.matrixWorld);
          if (!box.containsPoint(p)) outside++;
        }
        expect(outside, 'pose '+i).toBe(0);
      }
      moving.bindMode = THREE.DetachedBindMode;
      expect(jet.bounds.envelope()).toBeNull();
    } finally { jet.dispose(); }
  });

  it('rejects a sphere-only overlap, restores after a failed pass, and submits every real view', () => {
    const scene = new THREE.Scene(), jet = createVillaGrandJetModel(scene,createVillaGrandJetFlight());
    const c = eye(), mesh = jet.bounds.parts;
    const seen = () => expect(mesh.visible).toBe(true);
    try {
      scene.updateMatrixWorld(true);
      c.position.set(-9.7194969,.172,-6.2524445);
      c.lookAt(-9.522,0,-5.96);
      c.translateZ(-.001);
      c.updateMatrixWorld(true);
      const frustum = new THREE.Frustum().setFromProjectionMatrix(
        new THREE.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
      expect(frustum.intersectsObject(mesh)).toBe(true);
      expect(frustum.intersectsBox(jet.bounds.envelope()!)).toBe(false);
      expect(() => jet.bounds.draw(c, () => {
        expect(mesh.visible).toBe(false);
        throw Error('eye interrupted');
      })).toThrow('eye interrupted');
      seen();
      mesh.castShadow = true;
      jet.bounds.draw(c,seen);
      mesh.castShadow = false;
      mesh.frustumCulled = false;
      jet.bounds.draw(c,seen);
      mesh.frustumCulled = true;
      mesh.visible = false;
      jet.bounds.draw(c,()=>expect(mesh.visible).toBe(false));
      expect(mesh.visible).toBe(false);
      mesh.visible = true;
      c.position.set(154.53,1.27,50.34);
      c.lookAt(159.12,2.18,50.96);
      jet.bounds.draw(c,seen);
      const weights = mesh.geometry.getAttribute('skinWeight');
      weights.setX(0,.5);
      expect(new VillaGearBounds(mesh).envelope()).toBeNull();
    } finally { jet.dispose(); }
  });

  it('links the two real programs only once per context, independent of deferred jet construction', () => {
    const programs = new VillaHorizonPrograms(), scene = new THREE.Scene(), c = eye();
    const pond = new THREE.Mesh(), jet = new THREE.SkinnedMesh(), gravel = new THREE.Texture();
    scene.add(pond,jet);
    let parallel = false;
    const compile = vi.fn(), initTexture = vi.fn();
    const renderer = {compile,initTexture,extensions:{has:(k:string)=>parallel&&k==='KHR_parallel_shader_compile'}} as unknown as THREE.WebGLRenderer;
    const prepare = (mesh?: THREE.SkinnedMesh) => programs.prepare(renderer,scene,c,gravel,pond,mesh);
    gravel.needsUpdate = true;
    prepare();
    expect(compile).not.toHaveBeenCalled();
    expect(initTexture).not.toHaveBeenCalled();
    parallel = true;
    scene.overrideMaterial = new THREE.MeshBasicMaterial();
    prepare(jet);
    expect(compile).not.toHaveBeenCalled();
    scene.overrideMaterial = null;
    prepare();
    gravel.needsUpdate = true;
    prepare(); prepare(jet); prepare(jet);
    expect(initTexture).toHaveBeenCalledTimes(1);
    expect(initTexture).toHaveBeenCalledWith(gravel);
    expect(compile.mock.calls).toEqual([[pond,c,scene],[jet,c,scene]]);
    programs.invalidate();
    jet.layers.set(7);
    prepare(jet);
    expect(compile).toHaveBeenCalledTimes(3);
    jet.layers.set(0);
    prepare(jet);
    expect(compile).toHaveBeenCalledTimes(4);
    expect(initTexture).toHaveBeenCalledTimes(2);
    expect(scene.children).toEqual([pond,jet]);
  });

  it('prepares the vanity and decoded cinema surfaces before the gallery opens into view', () => {
    const programs = new VillaHorizonPrograms(), scene = new THREE.Scene(), c = eye();
    const pond = new THREE.Mesh(), vanity = new THREE.Mesh();
    const gravel = new THREE.Texture(), wool = new THREE.MeshStandardMaterial();
    const temporary = new THREE.DataTexture();
    temporary.needsUpdate = true;
    wool.map = wool.normalMap = temporary;
    programs.gallery(vanity, wool);
    scene.add(pond, vanity);
    const compile = vi.fn(), initTexture = vi.fn();
    const renderer = {compile,initTexture,extensions:{has:()=>true}} as unknown as THREE.WebGLRenderer;
    const prepare = () => programs.prepare(renderer,scene,c,gravel,pond);
    vanity.layers.set(2);
    prepare();
    expect(compile.mock.calls).toEqual([[pond,c,scene]]);
    expect(initTexture).not.toHaveBeenCalled();
    vanity.layers.set(0);
    const grain = new THREE.Texture(), relief = new THREE.Texture();
    wool.map = grain; wool.normalMap = relief;
    grain.needsUpdate = relief.needsUpdate = true;
    scene.overrideMaterial = new THREE.MeshBasicMaterial();
    prepare();
    expect(initTexture).not.toHaveBeenCalled();
    scene.overrideMaterial = null;
    prepare(); prepare();
    expect(initTexture.mock.calls).toEqual([[grain],[relief]]);
    expect(compile.mock.calls).toEqual([[pond,c,scene],[vanity,c,scene]]);
    programs.invalidate();
    prepare(); prepare();
    expect(initTexture.mock.calls).toEqual([[grain],[relief],[grain],[relief]]);
    expect(compile).toHaveBeenCalledTimes(4);
  });

  it('links each real coat deformation before the salon opens onto the rabbits',()=>{
    const programs=new VillaHorizonPrograms(),scene=new THREE.Scene(),c=eye();
    const pets=createVillaPetModel(scene,{withRestPlaces:true});
    const pond=new THREE.Mesh(), vanity=new THREE.Mesh();
    const gravel=new THREE.Texture(), wool=new THREE.MeshStandardMaterial();
    scene.add(pond,vanity);
    const targets=(mesh:THREE.Mesh)=>mesh.geometry.morphAttributes.position?.length??0;
    const counts=pets.coatPrograms.map(targets).sort((a,b)=>a-b);
    expect(counts).toEqual([0,1,3,6,7]);
    const real=scene.getObjectByName('rabbit/legs-0/surface') as THREE.Mesh;
    expect(real.material).toBe(pets.coatPrograms.find(m=>targets(m)===3)!.material);
    const place=real.parent,pose=real.morphTargetInfluences!.slice();
    const compile=vi.fn();
    const renderer={compile,extensions:{has:()=>true}} as unknown as THREE.WebGLRenderer;
    programs.gallery(vanity,wool,pets.coatPrograms);
    const pass=()=>programs.prepare(renderer,scene,c,gravel,pond);
    try{
      pass();pass();
      const batch=[pond,vanity,...pets.coatPrograms].map(mesh=>[mesh,c,scene]);
      expect(compile.mock.calls).toEqual(batch);
      programs.invalidate();
      pass();pass();
      expect(compile.mock.calls).toEqual([...batch,...batch]);
      expect(real.parent).toBe(place);
      expect(real.morphTargetInfluences).toEqual(pose);
    }finally{
      const materials=new Set<THREE.Material>();
      scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();materials.add(o.material);}});
      for(const m of materials){if(m instanceof THREE.MeshStandardMaterial)m.map?.dispose();m.dispose();}
      scene.clear();wool.dispose();gravel.dispose();
    }
  });
});

it('links the colour pass for the real leaves beyond the lamp once per context',()=>{
  const scene=new THREE.Scene(),c=eye(),programs=new VillaHorizonPrograms();
  const pond=new THREE.Mesh(),vanity=new THREE.Mesh();
  const floor=new THREE.MeshStandardMaterial(),gravel=new THREE.Texture();
  scene.add(pond,vanity);
  const paint=new Proxy({},{get:()=>()=>undefined,set:()=>true});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>paint})});
  try{
    const course=createVillaDrivingCourse(scene);
    indexVillaRigidSurfaces(scene);
    const mesh=course.canopy,geometry=mesh.geometry,group=mesh.parent;
    expect(group?.name).toBe('garden-road');
    if(!(mesh.material instanceof THREE.MeshStandardMaterial))throw Error('Expected a standard leaf surface');
    expect(mesh.material.map?.name).toBe('estate-leaves/hornbeam-ranks');
    expect(mesh.material.alphaTest).toBeCloseTo(.31);
    expect(mesh.material.side).toBe(THREE.DoubleSide);
    expect(geometry.index).toBeTruthy();
    const compile=vi.fn(),initTexture=vi.fn();
    const renderer={compile,initTexture,extensions:{has:(key:string)=>key==='KHR_parallel_shader_compile'}} as unknown as THREE.WebGLRenderer;
    const pass=()=>programs.prepare(renderer,scene,c,gravel,pond);
    programs.gallery(vanity,floor,[mesh]);
    c.layers.set(3);pass();expect(compile).not.toHaveBeenCalled();
    c.layers.set(0);pass();pass();
    const batch=[pond,vanity,mesh].map(o=>[o,c,scene]);
    expect(compile.mock.calls).toEqual(batch);
    programs.invalidate();
    pass();pass();
    expect(compile.mock.calls).toEqual([...batch,...batch]);
    expect(initTexture).not.toHaveBeenCalled();
    expect(mesh.geometry).toBe(geometry);
    expect(mesh.parent).toBe(group);
    expect(mesh.castShadow&&mesh.receiveShadow).toBe(true);
  }finally{
    vi.unstubAllGlobals();
    const materials=new Set<THREE.Material>();
    scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();materials.add(o.material);}});
    for(const m of materials){if(m instanceof THREE.MeshStandardMaterial)m.map?.dispose();m.dispose();}
    scene.clear();floor.dispose();gravel.dispose();
  }
});
