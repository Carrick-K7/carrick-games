import { afterEach, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { applyVillaField, prepareField } from '../src/villaOpeningField.js';
import { loadVillaQuarry, villaBeddedStone, villaQuarryStone } from '../src/villaQuarryFinish.js';
import { VILLA_QUARRY } from '../src/villaQuarry.js';
import { VILLA_RADIANCE_MAPS } from '../src/villaRadianceData.js';
import record from '../assets-sources/opening-light.json';
import type { VillaRoomRadiance } from '../src/villaRoomRadiance.js';

const base='/villa/releases/1.73.3/'+'a'.repeat(40)+'/';
const asset=(path:string)=>base+path;

afterEach(()=>vi.unstubAllGlobals());

it('matches the local light field to all four measured environments and both limestone channels',()=>{
  const bytes=readFileSync(new URL('../src/villaAperture.webp',import.meta.url));
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(record.sha256);
  expect(bytes.length).toBe(record.bytes);
  expect(record.sources).toEqual(Object.values({...VILLA_RADIANCE_MAPS,...VILLA_QUARRY})
    .map(({path,sha256})=>({path,sha256})));
  expect(bytes.toString('ascii',8,16)).toBe('WEBPVP8L');
  expect(bytes.readUInt32LE(4)+8).toBe(bytes.length);
  const size=bytes.readUInt32LE(21);
  expect([1+(size&16383),1+((size>>14)&16383)]).toEqual([1024,1952]);
});

function field(){
  const image={complete:true,naturalWidth:1024,naturalHeight:1952} as HTMLImageElement;
  const drawImage=vi.fn(), getImageData=vi.fn((x:number)=>({data:new Uint8ClampedArray(256*128*4).fill(x?128:190)}));
  const context={drawImage,getImageData};
  const sheet={width:0,height:0,getContext:()=>context};
  vi.stubGlobal('document',{createElement:()=>sheet});
  return {image,drawImage,getImageData,sheet,context};
}

it('ignores late, malformed and unnecessary sheets, and frees its temporary canvas',()=>{
  const {image,drawImage,sheet,context}=field();
  const light={seed:vi.fn(),needsField:()=>true} as unknown as VillaRoomRadiance;
  applyVillaField(image);
  applyVillaField({...image,complete:false},light);
  applyVillaField({...image,naturalWidth:600},light);
  applyVillaField({...image,naturalHeight:924},light);
  expect(drawImage).not.toHaveBeenCalled();
  applyVillaField(image,light);
  expect(drawImage).toHaveBeenCalledWith(image,0,0);
  expect(light.seed).toHaveBeenCalledWith(context);
  expect([sheet.width,sheet.height]).toEqual([1,1]);
});

function stone(){
  const wall=villaQuarryStone(), bed=villaBeddedStone(wall);
  vi.stubGlobal('fetch',async (url:string)=>{
    const p=Object.values(VILLA_QUARRY).find(p=>asset(p.path)===url)!;
    return {ok:true,blob:async()=>({size:p.bytes,width:p.w,height:p.h})};
  });
  vi.stubGlobal('createImageBitmap',async(b:Blob)=>({...b,close:vi.fn()}));
  const refresh=vi.fn(), quarry=loadVillaQuarry(wall,asset,refresh,bed);
  return {wall,bed,quarry,refresh};
}

it('installs both early channels on the shared bed and wall exactly once, then hands off both plates',async()=>{
  const {image,getImageData}=field();
  const {wall,bed,quarry,refresh}=stone();
  const dry=wall.map!, relief=wall.normalMap!;
  applyVillaField(image,undefined,quarry);
  applyVillaField(image,undefined,quarry);
  expect(getImageData.mock.calls).toEqual([[0,1824,256,128],[256,1824,256,128]]);
  expect(refresh).toHaveBeenCalledOnce();
  expect(wall.map).toBe(dry);
  expect(bed.map).toBe(dry);
  expect(bed.normalMap).toBe(relief);
  expect((dry.image as {data:Uint8Array}).data[0]).toBe(190);
  expect((relief.image as {data:Uint8Array}).data[0]).toBe(128);
  await quarry.ready;
  expect(refresh).toHaveBeenCalledTimes(2);
  expect(wall.map).not.toBe(dry);
  expect(wall.normalMap).not.toBe(relief);
  expect(bed.map).toBe(wall.map);
  expect(bed.normalMap).toBe(wall.normalMap);
  applyVillaField(image,undefined,quarry);
  expect(getImageData).toHaveBeenCalledTimes(2);
  quarry.dispose();
});

it('does not change either stone channel if readback is blocked or the scene has left',async()=>{
  const {image,getImageData}=field();
  const {wall,quarry,refresh}=stone();
  const data=(wall.map!.image as {data:Uint8Array}).data;
  const old=data.slice(0,32);
  getImageData.mockImplementationOnce(()=>({data:new Uint8ClampedArray(256*128*4).fill(190)}))
    .mockImplementationOnce(()=>{throw Error('canvas readback blocked');});
  applyVillaField(image,undefined,quarry);
  quarry.dispose();
  applyVillaField(image,undefined,quarry);
  expect(data.slice(0,32)).toEqual(old);
  await quarry.ready;
  expect(getImageData).toHaveBeenCalledTimes(2);
  expect(refresh).not.toHaveBeenCalled();
});

it('can fail to decode without holding the full-resolution images',async()=>{
  vi.stubGlobal('Image',class {
    src='';
    decoding='';
    async decode(){throw Error('data disabled');}
  });
  const result=prepareField('embedded')!;
  expect(result.image.src).toBe('embedded');
  expect(result.image.decoding).toBe('async');
  await expect(result.ready).resolves.toBeUndefined();
});

it('leaves the regular material path available when an Image cannot be created',()=>{
  vi.stubGlobal('Image',class {constructor(){throw Error('no images');}});
  expect(prepareField('embedded')).toBeUndefined();
});
