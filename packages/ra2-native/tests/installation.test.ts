import { describe,it,expect } from 'vitest';
import { directoryInstallation,fingerprintInstallation } from '../src/installation.js';
const entry=(path:string,value:string)=>({path,file:new Blob([value])});
describe('native installation binding, not executable authenticity',()=>{
  it('binds full immutable bytes regardless of selected order',async()=>{
    const files=[entry('game.exe','program'),entry('RA2.MIX','assets'),entry('Rules.ini','rules')];
    expect(await fingerprintInstallation(files)).toBe(await fingerprintInstallation([...files].reverse()));
    expect(await fingerprintInstallation(files)).not.toBe(await fingerprintInstallation([entry('game.exe','program'),entry('RA2.MIX','assetx'),entry('Rules.ini','rules')]));
  });
  it('excludes mutable saves/settings and private authorization data',async()=>{
    const files=[entry('game.exe','program'),entry('ra2.mix','assets')];
    expect(await fingerprintInstallation(files)).toBe(await fingerprintInstallation([...files,entry('ra2.ini','user settings'),entry('city.sav','save'),entry('conquer.dat','private authorization'),entry('ra2.lcf','private launcher config')]));
  });
  it('checks cancellation and ambiguous names without accepting a partial identity',async()=>{
    const controller=new AbortController();controller.abort();
    await expect(fingerprintInstallation([entry('game.exe','x')],controller.signal)).rejects.toMatchObject({name:'AbortError'});
    await expect(fingerprintInstallation([entry('GAME.EXE','x'),entry('game.exe','y')])).rejects.toThrow('Ambiguous');
  });
  it('roots one explicit directory selection, not an arbitrary fallback executable search',()=>{
    const file=new File(['x'],'game.exe');Object.defineProperty(file,'webkitRelativePath',{value:'RedAlert2/game.exe'});
    const result=directoryInstallation([file]);expect(result[0]!.path).toBe('game.exe');expect(result[0]!.file).toBe(file);
    const other=new File(['y'],'ra2.mix');Object.defineProperty(other,'webkitRelativePath',{value:'Different/ra2.mix'});
    expect(()=>directoryInstallation([file,other])).toThrow('multiple');
  });
});
