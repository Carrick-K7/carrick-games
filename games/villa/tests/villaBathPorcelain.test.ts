import * as THREE from 'three';
import {describe,it,expect,vi,afterEach} from 'vitest';
import { basinTrap, firedBasin, ferrule } from '../src/villaBathPorcelain.js';
import { celadonTile, loadCeladon, wetWallPanel } from '../src/villaCeladon.js';
import { VILLA_CELADON } from '../src/villaCeladonData.js';

afterEach(()=>vi.unstubAllGlobals());

function measure(g:THREE.BufferGeometry) {
  const p=g.getAttribute('position'), normals=g.getAttribute('normal'), uv=g.getAttribute('uv'), ids=g.index!;
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  const cross=new THREE.Vector3(), e=new THREE.Vector3(), sum=new THREE.Vector3(), n=new THREE.Vector3();
  let volume=0, least=Infinity, facing=1, chart=Infinity, error=0;
  for(let i=0;i<p.count;i++)error=Math.max(error,Math.abs(n.fromBufferAttribute(normals,i).length()-1));
  for(let i=0;i<ids.count;i+=3){
    const j=ids.getX(i),k=ids.getX(i+1),l=ids.getX(i+2);
    a.fromBufferAttribute(p,j);b.fromBufferAttribute(p,k);c.fromBufferAttribute(p,l);
    cross.subVectors(b,a).cross(e.subVectors(c,a));
    volume+=a.dot(cross)/6;
    least=Math.min(least,cross.length());
    if(!uv)continue;
    sum.fromBufferAttribute(normals,j).add(n.fromBufferAttribute(normals,k)).add(n.fromBufferAttribute(normals,l));
    facing=Math.min(facing,cross.normalize().dot(sum.normalize()));
    chart=Math.min(chart,Math.abs((uv.getX(j)-uv.getX(l))*(uv.getY(k)-uv.getY(l))-
      (uv.getX(k)-uv.getX(l))*(uv.getY(j)-uv.getY(l))));
  }
  if(process.env.BASIN_STUDY)console.log('die',ids.count/3,volume*1e6,least,facing,chart,error);
  return {volume,least,facing,chart,error};
}

for(const side of ['suite','east'] as const)for(const fine of [false,true]){
  const suite=side==='suite', n=fine?192:32;
  const radius=suite?.231:.251, high=suite?.160:.179, bore=suite?.024:.028;
  describe('vitrified '+side+(fine?' close':' distant'),()=>{
    it('keeps the throat open, outward normals, two full revolutions of slip and a continuous seat',()=>{
      const g=firedBasin(side,fine), p=g.getAttribute('position'), norm=g.getAttribute('normal');
      const uv=g.getAttribute('uv'), colour=g.getAttribute('color');
      try{
        g.computeBoundingBox();
        const box=g.boundingBox!;
        expect(box.min.y).toBe(0);
        expect(box.max.y).toBeCloseTo(high,6);
        expect(box.max.x).toBeCloseTo(.32,6);
        expect(box.max.z).toBeCloseTo(radius,6);
        const {volume,least,facing,chart,error}=measure(g);
        expect(least).toBeGreaterThan(1e-11);
        expect(facing).toBeGreaterThan(fine?.98:.88);
        expect(chart).toBeGreaterThan(1e-9);
        expect(error).toBeLessThan(1e-6);
        expect(Math.abs(volume/(suite?.007205:.008322)-1)).toBeLessThan(fine?.001:.055);
        // Only UV seam vertices are duplicated. Every station participates
        // in the triangulation, including the transitions between 16 and 32.
        expect(new Set(g.index!.array).size).toBe(p.count);
        let seated=0,gap=1,seam=0,cuts=0;
        for(let i=0;i<p.count;i++){
          gap=Math.min(gap,Math.hypot(p.getX(i),p.getZ(i)));
          if(Math.abs(p.getY(i))<1e-8)seated++;
          if(uv.getX(i)!==0)continue;
          const end=i+(!fine&&p.getX(i)<.15?16:n);
          cuts++;
          seam=Math.max(seam,Math.abs(uv.getX(end)-uv.getX(i)-2),Math.abs(uv.getY(end)-uv.getY(i)));
          for(const attr of [p,norm,colour])for(const j of [0,1,2])
            seam=Math.max(seam,Math.abs(attr.getComponent(i,j)-attr.getComponent(end,j)));
        }
        expect(seated).toBe(2*(fine?193:17));
        expect(cuts).toBe(fine?113:21);
        expect(gap).toBeCloseTo(bore,6);
        expect(seam).toBeLessThan(1e-6);
        const below=new THREE.Raycaster(new THREE.Vector3(suite?.13:.11,-.02,0),new THREE.Vector3(0,1,0),0,.03);
        const m=new THREE.MeshStandardMaterial();
        try{expect(below.intersectObject(new THREE.Mesh(g,m))[0].point.y).toBeCloseTo(0,6);}finally{m.dispose();}
      }finally{g.dispose();}
    });

    it('carries all four open quadrants into a hollow bend against the cabinet back',()=>{
      const waste=ferrule(side,fine), trap=basinTrap(side,fine);
      if(!fine){
        const ware=firedBasin(side,false);
        try{expect((ware.index!.count+waste.index!.count+trap.index!.count)/3).toBe(1280+256);}
        finally{ware.dispose();}
      }
      const metal=new THREE.MeshStandardMaterial(), run=new THREE.Mesh(trap,metal);
      const assembly=[run,new THREE.Mesh(waste,metal)];
      try{
        const {volume,least,error}=measure(trap);
        expect(volume).toBeGreaterThan(0);
        expect(least).toBeGreaterThan(1e-10);
        expect(error).toBeLessThan(1e-6);
        trap.computeBoundingBox();
        expect(trap.boundingBox!.max.y).toBeCloseTo(-.103,6);
        expect(trap.boundingBox!.min.z).toBeCloseTo(suite?-.324:-.4185,6);
        const down=new THREE.Vector3(0,-1,0);
        for(const u of [-.007,.007])for(const v of [-.008,.008]){
          const ray=new THREE.Raycaster(new THREE.Vector3(u,.1,v),down);
          const hit=ray.intersectObjects(assembly)[0];
          expect(hit.object).toBe(run);
          expect(hit.point.y).toBeGreaterThan(-.31);
          expect(hit.point.y).toBeLessThan(-.235);
        }
        const outlet=new THREE.Raycaster(new THREE.Vector3(0,-.147,-.16),new THREE.Vector3(0,0,-1));
        expect(outlet.intersectObject(run)).toHaveLength(0);
        const open=new THREE.Raycaster(new THREE.Vector3(0,-.235,0),new THREE.Vector3(1,0,0));
        expect(open.intersectObject(run)[0].distance).toBeCloseTo(bore-.006,6);
      }finally{waste.dispose();trap.dispose();metal.dispose();}
    });

    it('returns a real ferrule beneath the counter and leaves the flow aperture empty',()=>{
      const g=ferrule(side,fine);
      const m=new THREE.MeshStandardMaterial(),mesh=new THREE.Mesh(g,m);
      const read=(x:number)=>new THREE.Raycaster(new THREE.Vector3(x,.21,0),new THREE.Vector3(0,-1,0),0,.34).intersectObject(mesh);
      try{
        const {volume,least}=measure(g);
        expect(volume).toBeGreaterThan(0);
        expect(least).toBeGreaterThan(1e-11);
        g.computeBoundingBox();
        expect(g.boundingBox!.min.y).toBeCloseTo(-.103,6);
        expect(read(bore-.007)).toHaveLength(0);
        const lip=read(bore+.004)[0];
        expect(lip.point.y).toBeGreaterThan(suite?.018:.022);
        expect(lip.point.y).toBeLessThan(suite?.021:.025);
      }finally{g.dispose();m.dispose();}
    });
  });
}

it('keeps the exact wall joint and normal chart through the change of glaze',()=>{
  const a=wetWallPanel(1.2,1.17,2,'suite'),b=wetWallPanel(1.2,1.17,2,'east');
  try{
    for(const key of ['position','normal','uv']){
      const left=a.getAttribute(key).array,right=b.getAttribute(key).array;
      expect(left.length).toBe(right.length);
      expect(left.every((x,i)=>x===right[i])).toBe(true);
    }
    const ca=a.getAttribute('color'),cb=b.getAttribute('color');
    expect(ca.getX(0)).toBeGreaterThan(1.35*cb.getX(0));
    expect(ca.getY(0)).toBeGreaterThan(cb.getY(0));
    expect(ca.getX(0)/ca.getZ(0)).toBeGreaterThan(cb.getX(0)/cb.getZ(0)+.30);
  }finally{a.dispose();b.dispose();}
});

for(const missing of [false,true])it('shares one pair of kiln maps on '+(missing?'fallback':'successful delivery'),async()=>{
  const tile=celadonTile(),ware=celadonTile(true),t0=tile.map,w0=ware.map;
  const close=vi.fn(),ready=vi.fn(),dispose=vi.fn(),fetch=vi.fn(async(url:string)=>{
    const {grain,relief}=VILLA_CELADON,source=url===grain.path?grain:relief;
    return {ok:true,blob:async()=>({size:source.bytes-(source===grain&&missing?1:0)})};
  });
  vi.stubGlobal('fetch',fetch);
  vi.stubGlobal('createImageBitmap',async()=>({width:2048,height:2048,close}));
  for(const t of [tile.map,tile.normalMap,ware.map,ware.normalMap])t!.addEventListener('dispose',dispose);
  const pair=loadCeladon(tile,p=>p,ready,ware);
  try{
    expect(await pair.ready).toEqual({grain:missing?'failed':'decoded',relief:'decoded'});
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(ready).toHaveBeenCalledTimes(missing?0:1);
    expect(dispose).toHaveBeenCalledTimes(missing?0:4);
    expect(tile.map===t0&&ware.map===w0).toBe(missing);
    expect(tile.map===ware.map&&tile.normalMap===ware.normalMap).toBe(!missing);
    expect(ware).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect(ware.normalScale.x).toBeCloseTo(.31,5);
    expect(tile.normalScale.x).toBe(1);
  }finally{
    pair.dispose();pair.dispose();
    for(const t of new Set([ware.map,ware.normalMap,tile.map,tile.normalMap]))t?.dispose();
    ware.dispose();tile.dispose();
  }
  expect(close).toHaveBeenCalledTimes(missing?1:2);
});
