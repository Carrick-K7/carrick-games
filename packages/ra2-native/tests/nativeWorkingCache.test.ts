import {describe,it,expect,vi} from 'vitest';
import {NativeFileProvider,NATIVE_FILE_LIMITS} from '../src/files.js';
const bytes=(...values:number[])=>new Uint8Array(values);
describe('bounded guest-created working cache, separate from native saves',()=>{
 it('keeps original blobs unchanged and never commits or exports transient bytes',async()=>{
  const original=new Blob([bytes(1,2,3)]),commit=vi.fn(async()=>{});
  const p=new NativeFileProvider('synthetic cache',[{path:'xwis.mmx',file:original}],{durability:'persistent',commit},undefined,true);
  const input=bytes(4,5,6);await p.write('C:\\GAME\\XWIS.MMX',input);input[0]=99;
  expect(await p.read('xwis.mmx')).toEqual(bytes(4,5,6));expect(await original.arrayBuffer()).toEqual(bytes(1,2,3).buffer);expect(commit).not.toHaveBeenCalled();expect(p.exportWrites().size).toBe(0);await p.flush();
  const fresh=new NativeFileProvider('another session',[{path:'xwis.mmx',file:original}],undefined,undefined,true);expect(await fresh.read('xwis.mmx')).toEqual(bytes(1,2,3));
 });
 it('exposes exact copied prefix/ranges and discovery for a newly generated cache',async()=>{
  const p=new NativeFileProvider('synthetic cache',[],undefined,undefined,true);await p.write('xwis.mmx',bytes(7,8,9));
  expect(p.hasKnownFile('xwis.mmx')).toBe(true);expect(await p.list('')).toEqual(['xwis.mmx']);
  expect(await p.readPrefix('xwis.mmx',2)).toEqual({bytes:bytes(7,8),totalSize:3});const range=(await p.readRange('xwis.mmx',1,1))!;range[0]=0;expect(await p.read('xwis.mmx')).toEqual(bytes(7,8,9));
 });
 it('retains explicit opt-in and rejects every other archive/executable path',async()=>{
  const off=new NativeFileProvider('readonly',[]);await expect(off.write('xwis.mmx',bytes(1))).rejects.toThrow('read-only');
  for(const path of ['other.mmx','sub/xwis.mmx','game.exe','xwis.dll','ra2.mix','xwis.cache']){
   const p=new NativeFileProvider('bounded',[],undefined,undefined,true);await expect(p.write(path,bytes(1))).rejects.toThrow('read-only');
  }
 });
 it('bounds the single cache and preserves the previous bytes on failure',async()=>{
  const p=new NativeFileProvider('bounded',[],undefined,undefined,true);await p.write('xwis.mmx',bytes(2));
  await expect(p.write('xwis.mmx',new Uint8Array(NATIVE_FILE_LIMITS.writeBytes+1))).rejects.toThrow('size');expect(await p.read('xwis.mmx')).toEqual(bytes(2));await expect(p.flush()).rejects.toThrow('not committed');
  await p.write('xwis.mmx',bytes(3));await p.flush();expect(p.exportWrites().size).toBe(0);
 });
 it('does not turn an uncommitted or failed SAV into a successful save',async()=>{
  let resolve!:()=>void;const pending=new Promise<void>(done=>{resolve=done;});
  const p=new NativeFileProvider('persistent',[],{durability:'persistent',commit:async()=>pending},undefined,true);
  const save=p.write('save.sav',bytes(1));await p.write('xwis.mmx',bytes(9));expect(await p.read('save.sav')).toBeNull();expect(p.exportWrites().size).toBe(0);resolve();await save;expect([...p.exportWrites().keys()]).toEqual(['save.sav']);
  const failed=new NativeFileProvider('failure',[],{durability:'persistent',commit:async()=>{throw new Error('quota');}},undefined,true);await expect(failed.write('save.sav',bytes(1))).rejects.toThrow('quota');await failed.write('xwis.mmx',bytes(9));await expect(failed.flush()).rejects.toThrow('not committed');expect(failed.exportWrites().size).toBe(0);
 });
});
