/** Immutable inputs and seekable outputs for the two contact-light passes.
 * Keep the raw data independent of stdout buffer limits, encode only finite
 * records, and verify browser-decodable headers and all channels. */
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {openSync,closeSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

async function withScratch(work){
  const dir=await mkdtemp(join(tmpdir(),'villa-surface-'));
  try{return await work(dir);}
  finally{await rm(dir,{recursive:true,force:true});}
}

export function trace(source,runs){
  return withScratch(dir=>{
    const binary=join(dir,'survey');
    execFileSync('g++',['-std=c++17','-Wall','-Wextra','-O3','-ffp-contract=off','-fopenmp',
      fileURLToPath(source),'-o',binary],{stdio:'inherit'});
    return runs.map(([input,...args])=>{
      assert.equal(input.length%100,0,'Expected three eight-float vertices and a part number');
      const file=join(dir,'geometry.bin'), result=join(dir,'light.bin');
      writeFileSync(file,input);
      const src=openSync(file,'r');
      try{
        const dst=openSync(result,'w');
        try{execFileSync(binary,args,{stdio:[src,dst,'inherit']});}
        finally{closeSync(dst);}
      }finally{closeSync(src);}
      return readFileSync(result);
    });
  });
}

export function losslessTransfer(data,width,format){
  assert(['rgb24','rgba'].includes(format));
  assert.equal(data.length,width*width*(format==='rgba'?4:3));
  return withScratch(async dir=>{
    const raw=join(dir,'pixels'),out=join(dir,'light.webp'),proof=join(dir,'comparison');
    await writeFile(raw,data);
    const ff=args=>execFileSync('ffmpeg',['-v','error','-nostdin',...args],
      {stdio:'inherit',timeout:180000,killSignal:'SIGKILL'});
    ff(['-f','rawvideo','-pix_fmt',format,'-s',width+'x'+width,'-i',raw,'-frames:v','1',
      '-c:v','libwebp','-threads','1','-lossless','1','-compression_level','6','-f','webp',out]);
    const webp=await readFile(out);
    assert.equal(webp.toString('ascii',0,4),'RIFF');
    assert.equal(webp.toString('ascii',8,16),'WEBPVP8L');
    const chunk=webp.readUInt32LE(16);
    assert.equal(webp.length,20+chunk+(chunk&1));
    assert.equal(webp.readUInt32LE(4),webp.length-8);
    ff(['-threads','1','-i',out,'-frames:v','1','-pix_fmt',format,'-f','rawvideo',proof]);
    assert((await readFile(proof)).equals(data),'The lookup did not survive lossless packing');
    return webp;
  });
}
