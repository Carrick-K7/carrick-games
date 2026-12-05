// SPDX-License-Identifier: GPL-3.0-or-later
import type { GameFileProvider } from './upstream/resources/contracts.js';
import { NativeWriteError } from './nativeWriteError.js';

export interface InstallationFile { path: string; file: Blob }
export interface NativeWriteStore {
  /** The host must distinguish an ephemeral session from committed browser persistence. */
  readonly durability: 'volatile' | 'persistent';
  /** Resolve only after the underlying transaction commits; reject on quota/CAS/write failures. */
  commit(path: string, bytes: Uint8Array): Promise<void>;
}
// The actual supplied XWIS RA2.MIX is 281,895,456 bytes and the native fast-read
// mirror loads it whole. Bound reads at 384MiB; save/file-count/installation caps remain independent.
export const NATIVE_FILE_LIMITS = Object.freeze({ files: 12000, sourceBytes: 4 * 1024 ** 3, fileBytes: 2 * 1024 ** 3, readBytes: 384 * 1024 ** 2, writeBytes: 32 * 1024 ** 2, savedBytes: 64 * 1024 ** 2, savedFiles: 128, pathLength: 240 });
function canonical(value: string, directory = false): string {
  if(typeof value!=='string'||value.length>NATIVE_FILE_LIMITS.pathLength||/[\u0000-\u001f]/.test(value))throw new Error('native-file-path');
  let path=value.replace(/\\/g,'/').replace(/^c:\/game(?:\/|$)/i,'');
  if(path.startsWith('/')||path.includes(':'))throw new Error('native-file-outside-installation');
  const parts=path.split('/').filter(part=>part!=='.');
  if(parts.some(part=>part==='..'||/[<>"|?*]/.test(part)))throw new Error('native-file-path');
  if(directory){while(parts[parts.length-1]==='')parts.pop();}
  if(parts.some(part=>part==='')||(!directory&&!parts.length))throw new Error('native-file-path');
  return parts.join('/').toLowerCase();
}
function readable(path:string,directory=false):string|null {try{return canonical(path,directory);}catch{return null;}}
function writable(path:string):boolean {
  // Exact root settings produced by the original game, stored only in this session overlay.
  // No arbitrary INI/executable/archive/launcher/licensing rewrite; rules remain a reviewed read overlay.
  return path.endsWith('.sav') || path==='ra2.ini' || path==='keyboard.ini';
}
interface Entry { path:string; file:Blob }
/** Sparse, read-only original installation plus an independently committed session/save overlay.
 * Never receives writable directory handles and never writes through to selected original files.
 */
export class NativeFileProvider implements GameFileProvider {
  readonly deepDiscovery=false;
  readonly durability:'read-only'|'volatile'|'persistent';
  private originals=new Map<string,Entry>();
  private saved=new Map<string,Uint8Array>();
  // Guest-produced XWIS map cache only; never persisted, exported or written to installation blobs.
  private working=new Map<string,Uint8Array>();
  private tail:Promise<void>=Promise.resolve();
  private errors=new Map<string,Error>();
  private savedBytes=0;
  private pendingBytes=0;
  private admissionFailure:Error|null=null;
  private recordFailure(path:string,error:Error):void {
    if(this.errors.has(path)||this.errors.size<NATIVE_FILE_LIMITS.savedFiles)this.errors.set(path,error);
    else this.admissionFailure=new NativeWriteError('quota','native-write-failure-budget');
  }
  constructor(readonly label:string, files:Iterable<InstallationFile>,private readonly store?:NativeWriteStore, initialSaves:ReadonlyMap<string,Uint8Array>=new Map(),private readonly enableGuestWorkingCache=false) {
    this.durability=store?.durability??'read-only';let total=0;
    for(const entry of files){
      const key=canonical(entry.path);
      if(this.originals.has(key))throw new Error(`Ambiguous installation path: ${key}`);
      if(!(entry.file instanceof Blob)||!Number.isSafeInteger(entry.file.size)||entry.file.size>NATIVE_FILE_LIMITS.fileBytes)throw new Error('native-source-file-size');
      total+=entry.file.size;if(total>NATIVE_FILE_LIMITS.sourceBytes||this.originals.size>=NATIVE_FILE_LIMITS.files)throw new Error('native-installation-budget');
      const display=entry.path.replace(/\\/g,'/').replace(/^c:\/game\//i,'').split('/').filter(part=>part!=='.').join('/');
      this.originals.set(key,{path:display,file:entry.file});
    }
    for(const [path,bytes]of initialSaves){
      const key=canonical(path);if(!writable(key)||this.saved.has(key))throw new Error('native-restored-save-path');
      this.checkWrite(bytes);this.checkSavedBudget(key,bytes.byteLength);
      this.saved.set(key,new Uint8Array(bytes));this.savedBytes+=bytes.byteLength;
    }
  }
  isSessionImmutable(path:string):boolean {
    const key=readable(path);
    // Membership matters: extensions alone never establish existence or immutability.
    // Writable paths remain mutable even when the selected installation contains the original name.
    return key!==null&&this.originals.has(key)&&!writable(key)&&!(this.enableGuestWorkingCache&&key==='xwis.mmx');
  }
  hasKnownFile(path:string):boolean {const key=readable(path);return key!==null&&(this.working.has(key)||this.saved.has(key)||this.originals.has(key));}
  invalidateCache():void { /* This provider has no stale directory cache. */ }
  private entry(path:string):{bytes?:Uint8Array;blob?:Blob;size:number}|null {
    const key=readable(path);if(key===null)return null;
    const bytes=this.working.get(key)??this.saved.get(key);if(bytes)return {bytes,size:bytes.byteLength};
    const blob=this.originals.get(key)?.file;return blob?{blob,size:blob.size}:null;
  }
  private async slice(entry:NonNullable<ReturnType<NativeFileProvider['entry']>>,offset:number,length:number):Promise<Uint8Array> {
    const end=Math.min(entry.size,offset+length);
    if(entry.bytes)return entry.bytes.slice(Math.min(offset,entry.size),end);
    const result=new Uint8Array(await entry.blob!.slice(Math.min(offset,entry.size),end).arrayBuffer());
    if(result.byteLength!==Math.max(0,end-Math.min(offset,entry.size)))throw new Error('native-installation-short-read');
    return result;
  }
  async read(path:string):Promise<Uint8Array|null> {
    const entry=this.entry(path);if(!entry)return null;
    if(entry.size>NATIVE_FILE_LIMITS.readBytes)throw new Error('native-file-requires-range-read');
    return this.slice(entry,0,entry.size);
  }
  async readPrefix(path:string,maxBytes:number):Promise<{bytes:Uint8Array;totalSize:number}|null> {
    this.range(0,maxBytes);const entry=this.entry(path);return entry?{bytes:await this.slice(entry,0,maxBytes),totalSize:entry.size}:null;
  }
  async readRange(path:string,offset:number,length:number):Promise<Uint8Array|null> {
    this.range(offset,length);const entry=this.entry(path);return entry?this.slice(entry,offset,length):null;
  }
  private range(offset:number,length:number):void {
    if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(length)||length<0||length>NATIVE_FILE_LIMITS.readBytes||!Number.isSafeInteger(offset+length))throw new Error('native-file-read-range');
  }
  async list(directory:string):Promise<string[]> {
    const key=readable(directory,true);if(key===null)return[];const prefix=key?key+'/':'';const names=new Map<string,string>();
    for(const [path,entry]of this.originals){
      if(path.startsWith(prefix)){const tail=path.slice(prefix.length);if(tail){const child=tail.split('/')[0]!;const original=entry.path.split('/')[prefix?key.split('/').length:0]??child;names.set(child,original);}}
    }
    for(const path of [...this.saved.keys(),...this.working.keys()])if(path.startsWith(prefix)){const child=path.slice(prefix.length).split('/')[0];if(child&&!names.has(child))names.set(child,child);}
    return [...names.values()].sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase()));
  }
  private checkWrite(bytes:Uint8Array):void {
    if(!(bytes instanceof Uint8Array))throw new NativeWriteError('io','native-save-size');
    if(bytes.byteLength>NATIVE_FILE_LIMITS.writeBytes)throw new NativeWriteError('quota','native-save-size');
  }
  private checkSavedBudget(path:string,size:number):void {
    if(this.savedBytes-(this.saved.get(path)?.byteLength??0)+size>NATIVE_FILE_LIMITS.savedBytes||(!this.saved.has(path)&&this.saved.size>=NATIVE_FILE_LIMITS.savedFiles))throw new NativeWriteError('quota','native-save-budget');
  }
  write(path:string,bytes:Uint8Array):Promise<void> {
    let attempted:string|null=null;
    try{
      const key=canonical(path);attempted=key;
      if(this.enableGuestWorkingCache&&key==='xwis.mmx'){
        // Exactly one root-level, <=32MiB transient cache, produced by the original
        // guest itself. Not a host-generated resource, save or licensing substitute.
        this.checkWrite(bytes);this.working.set(key,new Uint8Array(bytes));this.errors.delete(key);return Promise.resolve();
      }
      if(!writable(key))throw new NativeWriteError('readonly','native-installation-is-read-only');
      if(!this.store)throw new NativeWriteError('readonly','native-persistence-not-configured');
      this.checkWrite(bytes);if(this.pendingBytes+bytes.byteLength>NATIVE_FILE_LIMITS.savedBytes)throw new NativeWriteError('quota','native-pending-write-budget');
      const copy=new Uint8Array(bytes);this.pendingBytes+=copy.byteLength;
      const operation=this.tail.then(async()=>{
        try{
          this.checkSavedBudget(key,copy.byteLength);
          await this.store!.commit(key,new Uint8Array(copy));
          this.savedBytes+=copy.byteLength-(this.saved.get(key)?.byteLength??0);
          this.saved.set(key,copy);this.errors.delete(key);
        }catch(error){const failure=error instanceof Error?error:new Error(String(error));this.recordFailure(key,failure);throw failure;}
        finally{this.pendingBytes-=copy.byteLength;}
      });
      this.tail=operation.catch(()=>{});return operation;
    }catch(error){
      const failure=error instanceof Error?error:new Error(String(error));
      if(attempted&&(writable(attempted)||(this.enableGuestWorkingCache&&attempted==='xwis.mmx')))this.recordFailure(attempted,failure);else this.admissionFailure=failure;
      return Promise.reject(failure);
    }
  }
  async flush():Promise<void> {await this.tail;if(this.admissionFailure)throw this.admissionFailure;if(this.errors.size)throw new Error(`Native writes have not committed: ${[...this.errors.keys()].join(', ')}`);}
  /** Copy committed guest saves/settings only, never original installation bytes. */
  exportWrites():Map<string,Uint8Array> {return new Map([...this.saved].map(([key,bytes])=>[key,new Uint8Array(bytes)]));}
}
