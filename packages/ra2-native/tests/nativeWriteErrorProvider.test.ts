import {describe,it,expect} from 'vitest';
import {NativeFileProvider,NATIVE_FILE_LIMITS} from '../src/files.js';
import {NativeWriteError,normalizeNativeWriteError} from '../src/nativeWriteError.js';
describe('explicit native provider failure classification',()=>{
 it('preserves readonly messages without admitting protected or unconfigured writes',async()=>{
  const p=new NativeFileProvider('readonly',[]);
  await expect(p.write('game.exe',new Uint8Array([1]))).rejects.toMatchObject({name:'NativeWriteError',kind:'readonly',message:'native-installation-is-read-only'});
  await expect(p.write('slot.sav',new Uint8Array([1]))).rejects.toMatchObject({kind:'readonly',message:'native-persistence-not-configured'});
  expect(p.exportWrites().size).toBe(0);
 });
 it('distinguishes virtual-volume quotas from malformed byte inputs',async()=>{
  const p=new NativeFileProvider('temporary',[],{durability:'volatile',async commit(){}});
  await expect(p.write('slot.sav',new Uint8Array(NATIVE_FILE_LIMITS.writeBytes+1))).rejects.toMatchObject({kind:'quota',message:'native-save-size'});
  await expect(p.write('slot.sav',null as unknown as Uint8Array)).rejects.toMatchObject({kind:'io',message:'native-save-size'});
  expect(p.exportWrites().size).toBe(0);
 });
 it('retains explicit stale cause and never exposes failed bytes as committed',async()=>{
  const cause=new Error('CAS mismatch'),failure=new NativeWriteError('stale','native-save-stale-writer',cause);
  const p=new NativeFileProvider('persistent',[],{durability:'persistent',async commit(){throw failure;}});
  await expect(p.write('slot.sav',new Uint8Array([1]))).rejects.toBe(failure);expect(normalizeNativeWriteError(failure)).toBe(failure);expect(failure.original).toBe(cause);
  expect(await p.read('slot.sav')).toBeNull();expect(p.exportWrites().size).toBe(0);await expect(p.flush()).rejects.toThrow('not committed');
 });
});
