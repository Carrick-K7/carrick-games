import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { markLongProfiles, VillaProfileViewport } from '../src/villaProfileViewport.js';
import { releaseVillaBuffers, VillaCloseStock } from '../src/villaCloseStock.js';
import { VillaStaticView } from '../src/villaStaticView.js';
import { addSurveyedSun } from '../src/villaSolarSurvey.js';

function rig(software = true) {
  const root = new THREE.Scene(), camera = new THREE.PerspectiveCamera(64, 390/664, .065, 1020);
  const material = new THREE.MeshStandardMaterial(), geometry = new THREE.BoxGeometry(52,.001,.003);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  root.add(mesh);
  markLongProfiles(material);
  const viewport = new VillaProfileViewport();
  viewport.add(mesh,material);
  const sun = addSurveyedSun(root,undefined,undefined,software);
  const rect = new THREE.Vector4(0,0,215,365);
  const gl = { drawingBufferWidth:215, drawingBufferHeight:365, MAX_VIEWPORT_DIMS:1,
    getParameter:()=>new Int32Array([4096,4096]) };
  let paint = () => {};
  const state = {
    getPixelRatio:()=>1, getCurrentViewport:(v:THREE.Vector4)=>v.copy(rect), getContext:()=>gl,
    getRenderTarget:():THREE.WebGLRenderTarget|null=>null, getScissorTest:()=>false,
    shadowMap:{enabled:false}, xr:{isPresenting:false}, localClippingEnabled:false,
    setViewport:(x:number|THREE.Vector4, y:number, w:number, h:number) =>
      typeof x==='number' ? rect.set(x,y,w,h) : rect.copy(x),
    render:()=>{
      const args = [r,root,camera,geometry,material,new THREE.Group()] as const;
      mesh.onBeforeRender(...args);
      paint();
      mesh.onAfterRender(...args);
    },
  };
  const r = state as unknown as THREE.WebGLRenderer;
  const shader = { uniforms:{}, vertexShader:THREE.ShaderLib.standard.vertexShader,
    fragmentShader:THREE.ShaderLib.standard.fragmentShader } as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader,r);
  const draw = (check:()=>void) => {paint=check;viewport.draw(r,root,camera);};
  return {root,mesh,geometry,material,camera,gl,state,rect,shader,draw,
    viewport,scale:()=>shader.uniforms.villaClipWidth?.value,
    dispose(){viewport.dispose();sun.dispose();geometry.dispose();material.dispose();}};
}

describe('long architectural sections on a software viewport', () => {
  it('keeps all sample positions and the projection for odd and even rasters', () => {
    const f=rig(), projection=f.camera.projectionMatrix.clone();
    const enter=f.mesh.onBeforeRender,leave=f.mesh.onAfterRender;
    try {
      expect(f.shader.vertexShader).toContain('gl_Position.xy /= villaClipWidth');
      expect(f.shader.vertexShader).toContain('vEstateSun=');
      expect(f.material.customProgramCacheKey()).toContain('wide-profile');
      for(const [w,h] of [[215,365],[464,215],[607,379],[640,360]] as const){
        f.gl.drawingBufferWidth=w; f.gl.drawingBufferHeight=h;
        f.rect.set(0,0,w,h);
        f.draw(()=>{
          expect(f.scale()).toBe(5);
          for (const p of [-1,-.5,-.007,0,.33,.911,1]) {
            const u = (1+p/f.scale())/2;
            expect(f.rect.x+u*f.rect.z).toBeCloseTo((1+p)*w/2,10);
            expect(f.rect.y+u*f.rect.w).toBeCloseTo((1+p)*h/2,10);
          }
          expect(f.camera.projectionMatrix.equals(projection)).toBe(true);
        });
        expect(f.scale()).toBe(1);
        expect(f.rect.toArray()).toEqual([0,0,w,h]);
        expect(f.mesh.onBeforeRender).toBe(enter);
        expect(f.mesh.onAfterRender).toBe(leave);
      }
    } finally { f.dispose(); }
  });

  it('leaves the next surface and a second draw intact after a failed mesh draw', () => {
    const f=rig();
    try {
      expect(()=>f.draw(()=>{expect(f.scale()).toBe(5);throw Error('interrupted');})).toThrow('interrupted');
      expect(f.rect.toArray()).toEqual([0,0,215,365]);
      expect(f.scale()).toBe(1);
      expect(f.mesh.onBeforeRender).toBe(THREE.Object3D.prototype.onBeforeRender);
      expect(f.mesh.onAfterRender).toBe(THREE.Object3D.prototype.onAfterRender);
      f.draw(()=>expect(f.scale()).toBe(5));
      expect(f.scale()).toBe(1);
    } finally {f.dispose();}
  });

  it('preserves overrides, clipping, narrow hardware limits, borrowed viewports and custom draw hooks', () => {
    const f=rig(), target=new THREE.WebGLRenderTarget(8,8);
    try {
      const normal = () => expect(f.scale()).toBe(1);
      f.root.overrideMaterial=f.material; f.draw(normal); f.root.overrideMaterial=null;
      f.state.localClippingEnabled=true; f.draw(normal); f.state.localClippingEnabled=false;
      f.state.shadowMap.enabled=true; f.draw(normal); f.state.shadowMap.enabled=false;
      f.state.xr.isPresenting=true; f.draw(normal); f.state.xr.isPresenting=false;
      f.state.getRenderTarget=()=>target; f.draw(normal); f.state.getRenderTarget=()=>null;
      f.state.getPixelRatio=()=>2; f.draw(normal); f.state.getPixelRatio=()=>1;
      f.state.getScissorTest=()=>true; f.draw(normal); f.state.getScissorTest=()=>false;
      f.rect.set(1,2,100,100); f.draw(normal);
      expect(f.rect.toArray()).toEqual([1,2,100,100]);
      f.rect.set(0,0,215,900); f.gl.drawingBufferHeight=900; f.draw(normal);
      f.rect.set(0,0,215,365); f.gl.drawingBufferHeight=365;
      let calls=0;
      f.mesh.onBeforeRender=()=>{calls++;};
      f.draw(normal); expect(calls).toBe(1);
      f.mesh.onBeforeRender=THREE.Object3D.prototype.onBeforeRender;
      f.material.onBeforeCompile=()=>{};
      f.draw(normal);
    } finally {target.dispose();f.dispose();}
  });

  it('does not rearm profile geometry after retiring a view', () => {
    const f=rig();
    try {
      f.draw(()=>expect(f.scale()).toBe(5));
      f.viewport.dispose();
      f.draw(()=>expect(f.scale()).toBe(1));
      expect(f.rect.toArray()).toEqual([0,0,215,365]);
    } finally { f.dispose(); }
  });

  it('keeps hardware programs and their cache independent of software viewports', () => {
    const f=rig(false);
    try {
      expect(f.shader.vertexShader).not.toContain('villaClipWidth');
      expect(f.material.customProgramCacheKey()).not.toContain('wide-profile');
      f.draw(()=>{
        expect(f.scale()).toBeUndefined();
        expect(f.rect.toArray()).toEqual([0,0,215,365]);
      });
    } finally {f.dispose();}
  });
});

describe('context loss while a long section is still on screen', () => {
  it('releases compact pages before resize, retaining the scene mesh and its source indices', () => {
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(49,1,.01,90);
    const positions:number[]=[];
    for (const x of [-15,0,15]) for (let i=0;i<2300;i++){
      const a=x+(i%23)*.002;
      positions.push(a,0,0,a+.001,0,0,a+.002,.1,0);
    }
    const g=new THREE.BufferGeometry(),m=new THREE.MeshBasicMaterial();
    g.userData.villaRigidBatch=true;
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    const mesh=new THREE.Mesh(g,m);
    camera.position.z=4;
    scene.add(mesh);
    const view=new VillaStaticView(scene,true);
    const draw=()=>{
      let seen=g;
      const renderer={shadowMap:{enabled:false},render(){seen=mesh.geometry;}} as unknown as THREE.WebGLRenderer;
      view.draw(renderer,scene,camera);
      expect(mesh.geometry).toBe(g);
      return seen;
    };
    try {
      const first=draw();
      expect(first.name).toBe('villa/resident-ranges');
      let retired=0;
      first.addEventListener('dispose',()=>retired++);
      view.releaseBuffers();
      expect(retired).toBe(1);
      view.invalidatePrograms();
      const restored=draw();
      expect(restored).not.toBe(first);
      expect(restored.index!.array).toEqual(first.index!.array);
      expect(restored.getAttribute('position').array).toEqual(first.getAttribute('position').array);
      camera.position.x=15;
      expect(draw().getAttribute('position')).toBe(g.getAttribute('position'));
      expect(retired).toBe(1);
    } finally {view.dispose();g.dispose();m.dispose();}
  });

  it('keeps the near profile tied to the shared distant shape through two losses and final teardown', () => {
    const stock=new VillaCloseStock(),scene=new THREE.Scene(),material=new THREE.MeshBasicMaterial();
    const far=new THREE.BoxGeometry(),near=new THREE.BoxGeometry(1,1,1,3,3,3);
    const first=new THREE.InstancedMesh(far,material,1),second=new THREE.Mesh(far,material);
    const instances=first.instanceMatrix,vertex=near.getAttribute('position'),index=far.index;
    const signal=new THREE.DataTexture();
    first.morphTexture=signal;
    stock.variant(first,near);stock.variant(second,near);scene.add(first,second);
    const releases=[0,0,0,0];
    first.addEventListener('dispose',()=>releases[0]++);
    far.addEventListener('dispose',()=>releases[1]++);
    near.addEventListener('dispose',()=>releases[2]++);
    signal.addEventListener('dispose',()=>releases[3]++);
    for(let i=1;i<=2;i++){
      releaseVillaBuffers(scene);
      expect(releases).toEqual([i,i,i,0]);
      expect(first.instanceMatrix).toBe(instances);
      expect(first.morphTexture).toBe(signal);
      expect(far.index).toBe(index);
      expect(near.getAttribute('position')).toBe(vertex);
      stock.withFine(()=>{
        expect(first.geometry).toBe(near);
        expect(second.geometry).toBe(near);
      });
      expect(first.geometry).toBe(far);
    }
    first.dispose();far.dispose();
    expect(releases).toEqual([3,3,3,1]);
    far.dispose();
    expect(releases[2]).toBe(3);
    material.dispose();
  });
});
