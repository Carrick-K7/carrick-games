import * as THREE from 'three';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {afterEach,expect,it,vi} from 'vitest';
import {loadVillaLoom} from '../src/villaLoomFinish.js';
import {VILLA_LOOM_CARDS} from '../src/villaLoomCards.js';

afterEach(()=>vi.unstubAllGlobals());

it('keeps original bolt and pile charts in lossless images, with integral samples per source stitch',()=>{
  for(const [key,plate] of Object.entries(VILLA_LOOM_CARDS)){
    const raw=readFileSync(new URL('../public/'+plate.path,import.meta.url));
    expect(createHash('sha256').update(raw).digest('hex')).toBe(plate.sha256);
    expect(raw.readUInt32LE(4)+8).toBe(plate.bytes);
    expect(raw.byteLength).toBe(plate.bytes);
    expect(raw.toString('ascii',8,16)).toBe('WEBPVP8L');
    const size=raw.readUInt32LE(21);
    expect([1+(size&16383),1+((size>>14)&16383)]).toEqual([plate.w,plate.h]);
    expect(plate.w/(key==='dye'?768:256)).toBe(key==='dye'?5:4);
    expect(plate.h).toBe(4*1024);
  }
});
function swatches(invalid=false) {
  const closed=vi.fn(),paint=vi.fn(),released=vi.fn();
  const dye=new THREE.Texture(),pile=new THREE.Texture();
  for(const t of [dye,pile])t.addEventListener('dispose',released);
  const m=new THREE.MeshStandardMaterial({map:dye,roughnessMap:pile,bumpMap:pile});
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>{
    const card=Object.values(VILLA_LOOM_CARDS).find(c=>'/room/'+c.path===url)!;
    return {ok:!!card,blob:async()=>({size:card.bytes,width:card.w,height:card.h})};
  }));
  vi.stubGlobal('createImageBitmap',async(b:ImageBitmap)=>({...b,
    width:invalid&&b.width===1024?1020:b.width,close:closed}));
  const manager=loadVillaLoom(m,p=>'/room/'+p,paint);
  const dispose=()=>{
    manager.dispose();manager.dispose();m.map?.dispose();m.bumpMap?.dispose();m.dispose();
  };
  return {manager,m,dye,pile,dispose,closed,paint,released};
}
it('keeps shared grain linear and on UV1, with source images alive until scene teardown',async()=>{
  const {manager,m,dispose,closed,paint,released}=swatches();
  expect(await manager.ready).toEqual({dye:'decoded',pile:'decoded'});
  expect(m.map!.channel).toBe(0);
  expect(m.map!.colorSpace).toBe(THREE.SRGBColorSpace);
  expect(m.bumpMap).toBe(m.roughnessMap);
  expect(m.bumpMap!.channel).toBe(1);
  expect(m.bumpMap!.colorSpace).toBe(THREE.NoColorSpace);
  expect(m.bumpMap!.flipY).toBe(false);
  expect(m.bumpMap!.generateMipmaps).toBe(true);
  expect(m.bumpMap!.wrapT).toBe(THREE.ClampToEdgeWrapping);
  expect(paint).toHaveBeenCalledTimes(1);
  expect(released).toHaveBeenCalledTimes(2);
  expect(closed).not.toHaveBeenCalled();
  dispose();
  expect(closed).toHaveBeenCalledTimes(2);
});
it('retains both local maps on a mismatched sheet or early teardown',async()=>{
  const f=swatches(true);
  expect(await f.manager.ready).toEqual({dye:'decoded',pile:'failed'});
  expect(f.m.map).toBe(f.dye);
  expect(f.m.bumpMap).toBe(f.pile);
  expect(f.closed).toHaveBeenCalledTimes(2);
  expect(f.paint).not.toHaveBeenCalled();
  expect(f.released).not.toHaveBeenCalled();
  f.dispose();
  const late=swatches();
  late.dispose();
  expect(await late.manager.ready).toEqual({dye:'cancelled',pile:'cancelled'});
  expect(late.paint).not.toHaveBeenCalled();
});
