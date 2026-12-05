import { describe,it,expect } from 'vitest';
import { NativeFileProvider,NATIVE_FILE_LIMITS,type NativeWriteStore } from '../src/files.js';
const bytes=(...values:number[])=>new Uint8Array(values);
const original=(path='Ra2.ini',values=[1,2,3])=>({path,file:new Blob([new Uint8Array(values)])});
const memory=():NativeWriteStore=>({durability:'volatile',async commit(){}});
describe('read-only original installation and committed native byte overlay',()=>{
  it('resolves case and native C:\\GAME paths without loading unrelated host paths',async()=>{
    const p=new NativeFileProvider('selected directory',[original('./Ra2.ini'),original('Maps/One.MAP')]);
    expect([...(await p.read('C:\\GAME\\RA2.INI'))!]).toEqual([1,2,3]);
    expect(await p.read('/etc/passwd')).toBeNull();expect(await p.read('C:\\WINDOWS\\secret')).toBeNull();expect(await p.read('../Ra2.ini')).toBeNull();
    expect(await p.list('')).toEqual(['Maps','Ra2.ini']);expect(await p.list('MAPS/')).toEqual(['One.MAP']);
  });
  it('rejects case collisions and unsafe selected resource names',()=>{
    expect(()=>new NativeFileProvider('bad',[original('game.exe'),original('GAME.EXE')])).toThrow('Ambiguous');
    expect(()=>new NativeFileProvider('bad',[original('../game.exe')])).toThrow('path');
    expect(()=>new NativeFileProvider('bad',[original('/root/game.exe')])).toThrow('outside');
  });
  it('reads sparse prefixes and ranges and returns independent buffers',async()=>{
    const p=new NativeFileProvider('selected',[original('ra2.mix',[4,5,6,7])]);
    const first=await p.readPrefix('RA2.MIX',2);expect(first?.totalSize).toBe(4);expect([...first!.bytes]).toEqual([4,5]);first!.bytes[0]=99;
    expect([...(await p.readRange('ra2.mix',1,2))!]).toEqual([5,6]);expect([...(await p.read('ra2.mix'))!]).toEqual([4,5,6,7]);
    expect([...(await p.readRange('ra2.mix',99,5))!]).toEqual([]);
    await expect(p.readRange('ra2.mix',-1,3)).rejects.toThrow('range');await expect(p.readRange('ra2.mix',0,Infinity)).rejects.toThrow('range');
  });
  it('does not bulk-read a large archive merely to identify or index it',async()=>{
    class Large extends Blob { override get size(){return NATIVE_FILE_LIMITS.readBytes+1;} }
    const p=new NativeFileProvider('large',[{path:'ra2.mix',file:new Large([bytes(7,8)])}]);
    expect(await p.list('')).toEqual(['ra2.mix']);expect(p.hasKnownFile('RA2.MIX')).toBe(true);
    expect([...(await p.readPrefix('ra2.mix',1))!.bytes]).toEqual([7]);
    await expect(p.read('ra2.mix')).rejects.toThrow('requires-range');
    await expect(p.readRange('ra2.mix',100,3)).rejects.toThrow('short-read');
  });
  it('never writes through to original files, even for legitimate INI settings',async()=>{
    const file=original();const p=new NativeFileProvider('original',[file],memory());await p.write('RA2.INI',bytes(9));await p.flush();
    expect([...(await p.read('ra2.ini'))!]).toEqual([9]);expect([...new Uint8Array(await file.file.arrayBuffer())]).toEqual([1,2,3]);
  });
  it.each(['game.exe','Blowfish.dll','ra2.mix','conquer.dat','config.txt','ra2.lcf','rules.ini','../world.sav'])('rejects protected native write %s',async path=>{
    const p=new NativeFileProvider('original',[],memory());await expect(p.write(path,bytes(1))).rejects.toThrow();expect(p.exportWrites().size).toBe(0);await expect(p.flush()).rejects.toThrow();
  });
  it('cannot report persistence when no write backend is configured',async()=>{
    const p=new NativeFileProvider('read only',[]);expect(p.durability).toBe('read-only');await expect(p.write('city.sav',bytes(1))).rejects.toThrow('not-configured');await expect(p.flush()).rejects.toThrow('not committed');
  });
  it('exposes a new save only after its real commit and copies all byte ownership',async()=>{
    let release!:()=>void;let started!:()=>void;const entered=new Promise<void>(resolve=>{started=resolve;});
    const store:NativeWriteStore={durability:'persistent',async commit(_path,data){started();await new Promise<void>(resolve=>{release=resolve;});data[0]=99;}};
    const p=new NativeFileProvider('original',[],store);const input=bytes(10,11);const write=p.write('city.sav',input);input[0]=44;
    await entered;expect(await p.read('city.sav')).toBeNull();expect(p.hasKnownFile('city.sav')).toBe(false);
    let flushed=false;const flush=p.flush().then(()=>{flushed=true;});await Promise.resolve();expect(flushed).toBe(false);
    release();await write;await flush;expect([...(await p.read('city.sav'))!]).toEqual([10,11]);expect(p.durability).toBe('persistent');
    const exported=p.exportWrites();exported.get('city.sav')![0]=88;expect((await p.read('city.sav'))![0]).toBe(10);
  });
  it('retains old saves on failed commit and requires that failed path to recover',async()=>{
    let fail=true;const store:NativeWriteStore={durability:'persistent',async commit(path){if(fail&&path==='city.sav')throw new Error('quota-or-stale-writer');}};
    const p=new NativeFileProvider('original',[],store,new Map([['city.sav',bytes(1)]]));
    await expect(p.write('city.sav',bytes(2))).rejects.toThrow('quota');expect((await p.read('city.sav'))![0]).toBe(1);
    await p.write('other.sav',bytes(3));await expect(p.flush()).rejects.toThrow('not committed');fail=false;await p.write('city.sav',bytes(4));await p.flush();expect((await p.read('city.sav'))![0]).toBe(4);
  });
  it('bounds restored output and never exports original content',()=>{
    expect(()=>new NativeFileProvider('bad',[],memory(),new Map([['game.exe',bytes(1)]]))).toThrow('save-path');
    const p=new NativeFileProvider('original',[original('game.exe')],memory(),new Map([['CITY.SAV',bytes(2)]]));expect([...p.exportWrites().keys()]).toEqual(['city.sav']);
  });
});
