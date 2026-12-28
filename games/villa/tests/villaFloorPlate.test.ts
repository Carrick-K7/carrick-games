import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { cutInteriorFloor } from '../src/villaInteriorFlooring.js';
import { VILLA_BLOCKS } from '../src/villaWorld.js';
import { floorFinish, loadFloorFinish } from '../src/villaResilientFloor.js';
import { VILLA_FLOOR_DATA, VILLA_FLOOR_GAUGE } from '../src/villaFloorData.js';

it('unfolds real cuts on all six floor finishes, including the outsides of mitres and partial pieces',()=>{
  const tally=new Map<string,number[]>();
  let degenerate=0, collapsed=0, reversed=0;
  for(const v of VILLA_BLOCKS) {
    if(v.material!=='oak'||(v.assembly!=='storey-slab'&&v.assembly!=='ground-slab'))continue;
    for(const {geometry:g,trade} of cutInteriorFloor(v,v.y+v.h/2)){
      const p=g.getAttribute('position'),uv=g.getAttribute('uv'),normal=g.getAttribute('normal');
      const counts=tally.get(trade)??[0,0,0];tally.set(trade,counts);
      for(let i=0;i<p.count;i+=3){
        const delta=(j:number)=>new THREE.Vector3().fromBufferAttribute(p,i+j).sub(a);
        const a=new THREE.Vector3().fromBufferAttribute(p,i);
        const area=delta(1).cross(delta(2));
        const det=(uv.getX(i+1)-uv.getX(i))*(uv.getY(i+2)-uv.getY(i))-
          (uv.getX(i+2)-uv.getX(i))*(uv.getY(i+1)-uv.getY(i));
        if(!(area.lengthSq()>0))degenerate++;
        if(!(Math.abs(det)>0))collapsed++;
        if(det>0)reversed++;
        const y=normal.getY(i);
        counts[y>.9999?0:y>.01?1:2]++;
      }
      g.dispose();
    }
  }
  expect([...tally.keys()].sort()).toEqual(['parquet','plank','rubber','terrazzo','washed','wool']);
  for(const counts of tally.values())expect(Math.min(...counts)).toBeGreaterThan(0);
  expect({degenerate,collapsed,reversed}).toEqual({degenerate:0,collapsed:0,reversed:0});
});

it('matches the 64 × 32 mm gold picks through the cinema cross seam without repeating the same tuft',()=>{
  const [surface]=cutInteriorFloor({x:22.4,z:-16,w:1.4,d:1.4},0);
  const carpet=new THREE.Mesh(surface.geometry,new THREE.MeshBasicMaterial());
  const offsets=new Set<string>();
  try{
    for(const x of [22.4-.032,22.4+.032])
      for(const z of [-16-.016,-16+.016]){
        const ray=new THREE.Raycaster(new THREE.Vector3(x,.11,z),new THREE.Vector3(0,-1,0));
        const uv=ray.intersectObject(carpet)[0].uv!;
        const u=(uv.x-x/VILLA_FLOOR_GAUGE)*8,v=(uv.y-z/VILLA_FLOOR_GAUGE)*16;
        expect(u).toBeCloseTo(Math.round(u),4);
        expect(v).toBeCloseTo(Math.round(v),4);
        offsets.add([Math.round(u),Math.round(v)].join('/'));
      }
    expect(offsets.size).toBeGreaterThanOrEqual(3);
  }finally{carpet.geometry.dispose();carpet.material.dispose();}
});

for(const [kind,cut,z,arris,drop] of [
  ['wool',22.4,-15.3,.00188,.65],['rubber',11,-12.46,.00135,.57],
] as const) {
  it('holds the real 1.6 mm joint and compressed lip on both sides of '+kind,()=>{
    const g=cutInteriorFloor({x:cut,z,w:1.24,d:.46},0);
    expect(g.map(p=>p.trade)).toEqual([kind]);
    const m=floorFinish(kind),mesh=new THREE.Mesh(g[0].geometry,m);
    const pick=(x:number,dz=0)=>new THREE.Raycaster(new THREE.Vector3(cut+x,.2,z+dz),new THREE.Vector3(0,-1,0),0,.21).intersectObject(mesh,false)[0];
    try{
      const back=kind==='wool'?-.00256:-.00218;
      expect(pick(0)!.point.y).toBeCloseTo(back,6);
      for(const sign of [-1,1]){
        expect(pick(sign*.00074)!.point.y).toBeCloseTo(back,6);
        expect(pick(sign*.00086)!.point.y).toBeGreaterThan(back+.001);
        expect(pick(sign*(.0008+arris/2))!.point.y).toBeCloseTo(-arris*drop*.5,5);
        expect(pick(sign*(.0008+arris/2))!.face!.normal.x*sign).toBeLessThan(-.45);
        const flat=pick(sign*.031)!;
        expect(flat.point.y).toBeCloseTo(0,6);
        expect(flat.uv!.distanceTo(pick(sign*.031,.1)!.uv!)).toBeCloseTo(.1/VILLA_FLOOR_GAUGE,5);
        expect(flat.uv!.distanceTo(pick(sign*.131)!.uv!)).toBeCloseTo(.1/VILLA_FLOOR_GAUGE,5);
      }
    }finally{mesh.geometry.dispose();m.map!.dispose();m.normalMap!.dispose();m.dispose();}
  });
  for(const mismatch of [true,false])it('keeps '+kind+' registered across '+(mismatch?'a damaged relief':'the full decode'), async()=>{
    const m=floorFinish(kind),{grain,relief}=VILLA_FLOOR_DATA[kind];
    const repaint=vi.fn(),close=vi.fn(),a=m.map,b=m.normalMap;
    vi.stubGlobal('fetch',async(url:string)=>({ok:true,blob:async()=>({size:url===grain.path?grain.bytes:relief.bytes-Number(mismatch)})}));
    vi.stubGlobal('createImageBitmap',async()=>({width:2048,height:2048,close}));
    const delivery=loadFloorFinish(kind,m,p=>p,repaint);
    try{
      expect(await delivery.ready).toEqual({grain:'decoded',relief:mismatch?'failed':'decoded'});
      expect(m.map===a).toBe(mismatch);
      expect(m.normalMap===b).toBe(mismatch);
      expect(m.normalMap!.userData.villaRelief).toBe(kind);
      expect(m.map!.colorSpace).toBe(THREE.SRGBColorSpace);
      expect(m.normalMap!.colorSpace).toBe(THREE.NoColorSpace);
      expect(m.map!.repeat.toArray()).toEqual(m.normalMap!.repeat.toArray());
      expect(m.customProgramCacheKey()).toContain('|centroid');
      expect(repaint).toHaveBeenCalledTimes(mismatch?0:1);
    }finally{delivery.dispose();delivery.dispose();m.map!.dispose();m.normalMap!.dispose();m.dispose();}
    expect(close).toHaveBeenCalledTimes(mismatch?1:2);
  });
}
afterEach(()=>vi.unstubAllGlobals());
