import * as THREE from 'three';
import { expect, it } from 'vitest';
import { bindVillaRelief, coverCastEdges } from '../src/villaFinishAtlas.js';
import { opaline } from '../src/villaOpalStock.js';
import { VillaStaticView } from '../src/villaStaticView.js';
import { finishKeepsBounds } from '../src/villaSurfaceBounds.js';

it('trusts the current finish chain of this material only, never a name, marker, source string or borrowed hook',()=>{
  const map=new THREE.Texture();map.userData.villaRelief='bronze';
  const satin=new THREE.MeshStandardMaterial({normalMap:map});
  const second=new THREE.MeshStandardMaterial({normalMap:map});
  try {
    bindVillaRelief(satin);coverCastEdges(satin);opaline(satin);
    expect(finishKeepsBounds(satin)).toBe(true);
    second.userData.villaRigidBatch=true;
    second.onBeforeCompile=satin.onBeforeCompile;
    second.customProgramCacheKey=satin.customProgramCacheKey;
    expect(finishKeepsBounds(second)).toBe(false);
    bindVillaRelief(second);
    expect(finishKeepsBounds(second)).toBe(false);
    satin.onBeforeCompile=()=>{};
    expect(finishKeepsBounds(satin)).toBe(false);
    coverCastEdges(satin);
    expect(finishKeepsBounds(satin)).toBe(false);
  } finally {map.dispose();satin.dispose();second.dispose();}
});

function group() {
  const root=new THREE.Scene(), camera=new THREE.PerspectiveCamera(58, .47,.065,1020);
  const wall=new THREE.BoxGeometry(1,.5,1,9,9,9),m=new THREE.MeshStandardMaterial();
  wall.userData.villaRigidBatch=true;coverCastEdges(m);
  const eye=new THREE.Mesh(wall,m),far=new THREE.Mesh(wall,m),off=new THREE.Mesh(wall,m);
  eye.position.z=-7;far.position.z=7;off.position.z=-8;off.layers.set(1);
  const parent=new THREE.Group(), child=eye.clone();
  parent.add(child);parent.visible=false;
  const sun=new THREE.DirectionalLight();
  root.add(eye,far,off,parent,sun);
  const warmed:THREE.Object3D[][]=[],seen:boolean[]=[];
  const gl={
    shadowMap:{enabled:false},getRenderTarget:()=>null,
    compile(group:THREE.Object3D,c:THREE.Camera,target:THREE.Scene){
      expect(c).toBe(camera);expect(target).toBe(root);
      const set:THREE.Object3D[]=[];group.traverse(o=>set.push(o));warmed.push(set);
    },
    render(){seen.push(far.visible);},
  } as unknown as THREE.WebGLRenderer;
  return {root,camera,wall,m,eye,far,child,warmed,gl,seen};
}

it('queues only visible material links once on a software eye, without moving a single mesh or warming a feed',()=>{
  const {root,camera,wall,m,eye,far,child,warmed,gl,seen}=group();
  const index=new VillaStaticView(root,true);
  const original=[...root.children], parent=child.parent;
  try{
    index.draw(gl,root,camera,1);expect(warmed).toHaveLength(0);
    index.draw(gl,root,camera);index.draw(gl,root,camera);
    expect(warmed).toHaveLength(1);expect(warmed[0]).toHaveLength(1);expect(warmed[0][0]).toBe(eye);
    expect(seen).toEqual([false,false,false]);
    expect(root.children.every((o,i)=>o===original[i])).toBe(true);
    expect(child.parent).toBe(parent);expect(far.visible).toBe(true);
    const hook=m.onBeforeCompile;
    m.onBeforeCompile=()=>{};index.draw(gl,root,camera);
    m.onBeforeCompile=hook;m.displacementMap=new THREE.Texture();index.draw(gl,root,camera);
    m.displacementMap.dispose();m.displacementMap=null;
    index.draw(gl,root,camera);expect(seen.slice(-3)).toEqual([true,true,false]);
  }finally{index.dispose();wall.dispose();m.dispose();}
});

it('restores visibility on a failed link and does not move hardware compilation into the camera pass',()=>{
  const {root,camera,wall,m,far,warmed,gl}=group();
  const hw=new VillaStaticView(root,false),sw=new VillaStaticView(root,true);
  try{
    hw.draw(gl,root,camera);expect(warmed).toHaveLength(0);
    const link=gl.compile;gl.compile=()=>{throw Error('driver');};
    expect(()=>sw.draw(gl,root,camera)).toThrow('driver');expect(far.visible).toBe(true);
    gl.compile=link;sw.draw(gl,root,camera);expect(warmed).toHaveLength(1);
  }finally{sw.dispose();hw.dispose();wall.dispose();m.dispose();}
});

it('submits only visible materials once per parallel hardware context to the live HDR target',()=>{
  const {root,camera,wall,m,eye,far,child,warmed,gl}=group();
  const index=new VillaStaticView(root), target=new THREE.WebGLRenderTarget(4,4);
  const original=[...root.children], parent=child.parent;
  const capabilities=new Set<string>();
  Object.assign(gl,{shadowMap:{enabled:true,autoUpdate:false,needsUpdate:false},
    extensions:{has:(name:string)=>capabilities.has(name)}, getRenderTarget:()=>target});
  const draw=()=>index.draw(gl,root,camera,0,true);
  try {
    draw();
    capabilities.add('KHR_parallel_shader_compile');
    index.draw(gl,root,camera);
    index.draw(gl,root,camera,1,true);
    root.overrideMaterial=m;draw();root.overrideMaterial=null;
    gl.localClippingEnabled=true;draw();gl.localClippingEnabled=false;
    gl.clippingPlanes=[new THREE.Plane()];draw();gl.clippingPlanes=[];
    expect(warmed).toHaveLength(0);
    const link=gl.compile;
    gl.compile=()=>{throw Error('driver');};
    expect(draw).toThrow('driver');
    expect(far.visible).toBe(true);
    gl.compile=link;
    draw();draw();
    expect(warmed).toHaveLength(1);
    expect(warmed[0]).toHaveLength(1);
    expect(warmed[0][0]).toBe(eye);
    expect(root.children.every((o,i)=>o===original[i])).toBe(true);
    expect(child.parent).toBe(parent);
    expect(gl.getRenderTarget()).toBe(target);
    index.invalidatePrograms();
    camera.rotateY(Math.PI);
    draw();draw();
    expect(warmed).toHaveLength(2);
    expect(warmed[1]).toHaveLength(1);
    expect(warmed[1][0]).toBe(far);
  } finally {target.dispose();index.dispose();wall.dispose();m.dispose();}
});
