import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { moonJar } from '../src/villaMoonJar.js';
import { VILLA_MOON_PLATE } from '../src/villaMoonPlate.js';
import { VillaCloseStock } from '../src/villaCloseStock.js';
import { firedPorcelain, loadSlip, thrownVessels } from '../src/villaSlipGlaze.js';

describe('Thrown moon jars',()=>{
  it.each([0,1,2])('keeps a watertight wheel section, a raised foot and a working opening on both cuts of jar %i',id=>{
    const fine=moonJar(id,1),distant=moonJar(id,1,false);
    const mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
    try {
      for(const g of [fine,distant]) {
        g.computeBoundingBox();
        const p=g.getAttribute('position'),n=g.getAttribute('normal'),uv=g.getAttribute('uv'),f=g.index!;
        const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),d=a.clone(),e=a.clone();
        let thin=1,reverse=1,volume=0,invalid=0;
        for(let i=0;i<f.count;i+=3){
          const j=f.getX(i),k=f.getX(i+1),l=f.getX(i+2);
          a.fromBufferAttribute(p,j);b.fromBufferAttribute(p,k);c.fromBufferAttribute(p,l);
          volume+=a.dot(d.crossVectors(b,c))/6;
          d.crossVectors(b.sub(a),c.sub(a));
          thin=Math.min(thin,d.length());
          d.normalize();
          e.fromBufferAttribute(n,j).add(b.fromBufferAttribute(n,k)).add(c.fromBufferAttribute(n,l)).normalize();
          reverse=Math.min(reverse,d.dot(e));
          const area=(uv.getX(k)-uv.getX(j))*(uv.getY(l)-uv.getY(j))-(uv.getY(k)-uv.getY(j))*(uv.getX(l)-uv.getX(j));
          if(!Number.isFinite(area)||Math.abs(area)<1e-10)invalid++;
        }
        expect(invalid).toBe(0);
        expect(reverse).toBeGreaterThan(.5);
        expect(thin).toBeGreaterThan(1e-9);
        const cc=[672.001,668.803,628.878][id];
        expect(Math.abs(volume*1e6-cc)).toBeLessThan(4.5);
        expect(g.boundingBox!.min.y).toBeCloseTo(0,7);
        expect(g.boundingBox!.max.y).toBeCloseTo(.1498,3);
        const jar=new THREE.Mesh(g,mat);
        const down=(x:number,y:number,dy=-1)=>new THREE.Raycaster(new THREE.Vector3(x,y,.00037),new THREE.Vector3(0,dy,0),0,.28).intersectObject(jar)[0];
        expect(down(.002,.192)?.point.y).toBeCloseTo(.015,5);
        expect(down(.037,.192)?.point.y).toBeLessThan(.018);
        expect(down(.05,.192)?.point.y).toBeGreaterThan(.148);
        expect(down(.044,-.008,1)?.point.y).toBeCloseTo(0,6);
        expect(down(.009,-.008,1)?.point.y).toBeCloseTo(.0058,5);
      }
      // The same plan profile, mouth and height survive at a distance.
      expect(fine.index!.count).toBeGreaterThan(3*distant.index!.count);
      expect(fine.boundingBox!.min.distanceTo(distant.boundingBox!.min)).toBeLessThan(.001);
      expect(fine.boundingBox!.max.distanceTo(distant.boundingBox!.max)).toBeLessThan(.001);
    } finally { fine.dispose(); distant.dispose(); mat.dispose(); }
  });

  it('moves all three vases together at their own sites without drawing both levels',()=>{
    const root=new THREE.Group(),stock=new VillaCloseStock(),fired=thrownVessels(root,stock);
    for(const x of [-8,4,24])fired.add(new THREE.Matrix4().makeTranslation(x,.44,3.3),1);
    const material=fired.finish(),mesh=root.children[0] as THREE.Mesh;
    const far=mesh.geometry;
    const eye=new THREE.PerspectiveCamera(45,16/9,.01,500);
    try{
      expect(root.children).toHaveLength(1);
      expect(mesh.castShadow&&mesh.receiveShadow).toBe(true);
      for(const x of [-8,4,24]){
        eye.position.set(x,.56,3.68);eye.lookAt(x,.51,3.3);eye.updateMatrixWorld();
        stock.draw(eye,()=>{
          expect(mesh.visible).toBe(true);
          expect(mesh.geometry===far).toBe(false);
        });
        expect(mesh.geometry===far).toBe(true);
      }
      eye.position.set(52,.56,3.68);eye.lookAt(24,.51,3.3);eye.updateMatrixWorld();
      stock.draw(eye,()=>expect(mesh.geometry===far).toBe(true));
    }finally{far.dispose();material.normalMap!.dispose();material.dispose();}
  });
  it.each([true,false])('decodes a linear oxide plate without destroying the unglazed foot or its fallback (%s)',async valid=>{
    const sheet=VILLA_MOON_PLATE.slip;
    const bytes=readFileSync(new URL('../public/'+sheet.path,import.meta.url));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(sheet.sha256);
    expect(bytes.length).toBe(sheet.bytes);
    const m=firedPorcelain(),old=m.normalMap!,redraw=vi.fn(),close=vi.fn(),disposed=vi.fn();
    old.addEventListener('dispose',disposed);
    vi.stubGlobal('fetch',async()=>({ok:true,blob:async()=>({size:sheet.bytes})}));
    const bitmap=vi.fn(async()=>({width:sheet.w,height:valid?sheet.h:16,close}));
    vi.stubGlobal('createImageBitmap',bitmap);
    const task=loadSlip(m,x=>x,redraw);
    try{
      expect(await task.ready).toEqual({slip:valid?'decoded':'failed'});
      expect(m.normalMap!==old).toBe(valid);
      expect(m.normalMap!.colorSpace).toBe(THREE.NoColorSpace);
      expect(bitmap).toHaveBeenCalledWith(expect.anything(),{premultiplyAlpha:'none',colorSpaceConversion:'none'});
      expect(disposed).toHaveBeenCalledTimes(valid?1:0);
      expect(m.clearcoat).toBeGreaterThan(.5);
    }finally{task.dispose();m.normalMap!.dispose();m.dispose();vi.unstubAllGlobals();}
    expect(close).toHaveBeenCalledTimes(1);
  });
});
