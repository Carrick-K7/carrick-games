import * as THREE from 'three';
import {describe,expect,it,vi} from 'vitest';
import {VillaRangePage} from '../src/villaRangePage.js';
import {VillaStaticView} from '../src/villaStaticView.js';
import {installSurfaceFinish} from '../src/villaSurfaceBounds.js';

function stock(n=8200,active=3042) {
  const g=new THREE.BufferGeometry(),p=new Float32Array(n*3+6),uv=new Float32Array(n*2),colour=new Uint8Array(n*3);
  const words=new Uint32Array(uv.buffer);
  for(let i=0;i<n;i++){
    p.set([.03*(i%13),i*.0001,0],3*i+6);
    words.set([i%3?0x80000000:0x00000001,i*17],i*2);
    colour.set([i%256,i%97,255-i%256],i*3);
  }
  g.setAttribute('position',new THREE.BufferAttribute(p.subarray(6),3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Uint8BufferAttribute(colour,3,true));
  const idx=new Uint32Array(active*3);
  for(let j=0;j<active;j++)idx[j]=j%3===2?idx[j-2]:(j*79+1231)%n;
  g.setIndex(new THREE.BufferAttribute(idx,1));
  g.setDrawRange(0,active);g.computeBoundingBox();g.computeBoundingSphere();
  return g;
}
function bytes(g:THREE.BufferGeometry){
  const count=Math.min(g.index!.count,g.drawRange.count);
  const kept:Uint8Array[]=[];
  for(const lane of Object.values(g.attributes)){
    const u=new Uint8Array(lane.array.buffer,lane.array.byteOffset,lane.array.byteLength);
    const step=lane.itemSize*lane.array.BYTES_PER_ELEMENT,dst=new Uint8Array(step*count);
    for(let k=0;k<count;k++){
      const i=g.index!.getX(k);
      dst.set(u.subarray(step*i,step*(i+1)),step*k);
    }
    kept.push(dst);
  }
  return Buffer.concat(kept);
}
describe('resident vertex ranges',()=>{
  it('uses every original vertex word in submission order, including duplicate corners and subarrays',()=>{
    const g=stock(),page=new VillaRangePage(),v=page.select(g);
    expect(v).not.toBe(g);
    expect(v.index!.array).toBeInstanceOf(Uint16Array);
    expect(v.getAttribute('color').normalized).toBe(true);
    expect(v.getAttribute('position').count).toBeLessThan(2040);
    expect(v.boundingSphere).toBe(g.boundingSphere);expect(v.boundingBox).toBe(g.boundingBox);
    expect(bytes(v).equals(bytes(g))).toBe(true);
    expect(page.select(g)).toBe(v);
    const release=vi.fn(),original=vi.fn();
    v.addEventListener('dispose',release);g.addEventListener('dispose',original);
    page.dispose();page.dispose();
    expect(release).toHaveBeenCalledTimes(1);expect(original).not.toHaveBeenCalled();g.dispose();
  });
  it('uses 32-bit references when the dense cut would hit the 16-bit restart index',()=>{
    const g=stock(90000,66801),page=new VillaRangePage();
    for(let j=0;j<66801;j++)g.index!.array[j]=89999-j;
    const v=page.select(g);
    expect(v.index!.array).toBeInstanceOf(Uint32Array);
    expect(bytes(v).equals(bytes(g))).toBe(true);
    page.dispose();g.dispose();
  });
  for(const kind of ['index','coordinate','chart','normalisation','upload','span','new plane'])it('promotes a changed '+kind+' only once',()=>{
    const g=stock(),page=new VillaRangePage(),v=page.select(g);
    const release=vi.fn();v.addEventListener('dispose',release);
    const a=g.getAttribute('position') as THREE.BufferAttribute;
    switch(kind){
      case 'index':g.index!.setX(0,4);g.index!.needsUpdate=true;break;
      case 'coordinate':a.setX(13,-30);a.needsUpdate=true;break;
      case 'chart':g.setAttribute('uv',g.getAttribute('uv').clone());break;
      case 'normalisation':a.normalized=true;break;
      case 'upload':a.onUpload(()=>{});break;
      case 'span':g.setDrawRange(0,1500);break;
      case 'new plane':g.setAttribute('normal',a.clone());break;
    }
    expect(page.select(g)).toBe(g);
    expect(page.select(g)).toBe(g);
    page.dispose();
    expect(release).toHaveBeenCalledTimes(1);g.dispose();
  });
  it('refuses dynamic, custom, incomplete, invalid and degenerate index ranges',()=>{
    const unsupported=[
      (g:THREE.BufferGeometry)=>(g.getAttribute('uv') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage),
      (g:THREE.BufferGeometry)=>g.setAttribute('uv',new THREE.InstancedBufferAttribute(new Float32Array(16400),2)),
      (g:THREE.BufferGeometry)=>(g.getAttribute('uv') as THREE.BufferAttribute).addUpdateRange(1,4),
      (g:THREE.BufferGeometry)=>g.index!.setX(100,8201),
      (g:THREE.BufferGeometry)=>g.setDrawRange(0,1411),
      (g:THREE.BufferGeometry)=>g.addGroup(0,24,0),
      (g:THREE.BufferGeometry)=>{g.morphAttributes.position=[g.attributes.position];},
    ];
    for(const change of unsupported){
      const page=new VillaRangePage(),g=stock();
      change(g);expect(page.select(g)).toBe(g);page.dispose();g.dispose();
    }
  });
});
function distributed(){
  const scene=new THREE.Scene(),g=new THREE.BufferGeometry(),p:number[]=[];
  for(const centre of [-15,0,15])for(let i=0;i<2300;i++){
    const x=centre+(i%23)*.002;
    p.push(x,0,0,x+.001,0,0,x+.002,.1,0);
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.userData.villaRigidBatch=true;
  const m=new THREE.MeshBasicMaterial(),o=new THREE.Mesh(g,m);
  scene.add(o);const camera=new THREE.PerspectiveCamera(49,1,.01,90);
  camera.position.set(0,0,4);
  return {scene,g,m,o,camera};
}
describe('software submission and restored meshes',()=>{
  for(const mode of ['hardware','primary','secondary','unknown','bounds only','callback','new shader','override','draw failure'])it(mode,()=>{
    const {scene,g,m,o,camera}=distributed();
    if(mode==='unknown')m.onBeforeCompile=()=>{};
    if(mode==='bounds only')installSurfaceFinish(m,()=>{});
    const view=new VillaStaticView(scene,mode!=='hardware');
    if(mode==='callback')o.onBeforeRender=()=>{};
    if(mode==='new shader')m.onBeforeCompile=()=>{};
    if(mode==='override')scene.overrideMaterial=m;
    const seen:THREE.BufferGeometry[]=[];
    const draw=()=>view.draw({shadowMap:{enabled:false},render(){
      seen.push(o.geometry);if(mode==='draw failure')throw Error('interrupted subpass');
    }} as unknown as THREE.WebGLRenderer,scene,camera,mode==='secondary'?1:0);
    try{
      if(mode==='draw failure')expect(draw).toThrow('interrupted subpass');
      else draw();
      expect(seen).toHaveLength(1);
      const page=seen[0];
      if(mode==='primary'||mode==='draw failure'){
        expect(page.name).toBe('villa/resident-ranges');
        expect(page.getAttribute('position')).not.toBe(g.getAttribute('position'));
      }else expect(page.getAttribute('position')).toBe(g.getAttribute('position'));
      expect(o.geometry).toBe(g);expect(o.visible).toBe(true);
      if(mode==='primary'){
        draw();expect(seen.at(-1)).toBe(page);
        camera.position.x=15;draw();
        expect(seen.at(-1)!.getAttribute('position')).toBe(g.getAttribute('position'));
        expect(o.geometry).toBe(g);
      }
    }finally{view.dispose();g.dispose();m.dispose();}
  });
});
