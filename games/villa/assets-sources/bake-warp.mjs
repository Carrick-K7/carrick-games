/** Project the actual seven cords into the 0–25 mm gap excluded by the
 * house-wide 52 mm receiver. No part of this bake sets an image oracle. */
import { createServer } from 'vite';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const mode=process.argv[2];
assert(['--write','--check'].includes(mode)&&process.argv.length===3);
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false,ws:false},
  appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
const load=file=>vite.ssrLoadModule('/games/villa/'+file+'.ts');
const {nearestSurvey}=await load('tests/villaInteriorContactBake');
const {tieBundle}=await load('src/villaRugBindings');
await vite.close();

const datum=tieBundle(true), p=datum.getAttribute('position');
const heights=[.0049,.017,.018,.020,.022];
const g={x0:-.032,z0:-.010,w:320,h:384,p:.0002,low:.0001,high:.027};
const count=g.w*g.h, width=g.w*(heights.length+1);
const rgb=Buffer.alloc(width*g.h*3,255);
function ease(t) {t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);}
const samples=512;
for (const [group,h] of heights.entries()) {
  // Column vectors and axes are exactly those of the instance matrices.
  const triangles=Float32Array.from(p.array,(x,i)=>i%3===1?.00033+x*(h-.00033)/.018:x);
  const blocked=new Uint16Array(count);
  for(let i=0;i<samples;i++) {
    const t=(i+.5)/samples, slope=Math.sqrt(t/(1-t)), angle=Math.PI*i*(3-Math.sqrt(5));
    const map=nearestSurvey(triangles,slope*Math.cos(angle),slope*Math.sin(angle),g);
    for(let j=0;j<count;j++) if(map[j]<g.high) blocked[j]++;
  }
  let peak=0, total=0;
  for(let z=0;z<g.h;z++)for(let x=0;x<g.w;x++) {
    const i=z*g.w+x, a=3*(z*width+group*g.w+x);
    const feather=ease(Math.min(x,g.w-1-x,z,g.h-1-z)/35);
    const byte=Math.round(255*feather*blocked[i]/samples);
    peak=Math.max(peak,byte); total+=byte;
    rgb.fill(byte,a,a+3);
  }
  assert(peak>180 && total>2000000);
  console.log('height (mm)',h*1000,'peak',peak,'sum',total);
}
datum.dispose();

const sha=b=>createHash('sha256').update(b).digest('hex');
const ff=(args,input)=>execFileSync('ffmpeg',['-v','error','-nostdin',...args],{input,maxBuffer:44*1024*1024,timeout:45000,killSignal:'SIGKILL'});
let webp=ff(['-f','rawvideo','-pix_fmt','rgb24','-s',width+'x'+g.h,'-i','pipe:0','-frames:v','1',
  '-c:v','libwebp','-threads','1','-lossless','1','-compression_level','6','-f','webp','pipe:1'],rgb);
// A pipe cannot seek to write the final RIFF size. FFmpeg itself reads
// zero-length headers, but browser WebP decoders correctly reject them.
assert.equal(webp.toString('ascii',0,4),'RIFF');
assert.equal(webp.toString('ascii',8,16),'WEBPVP8L');
const chunk=webp.readUInt32LE(16);
const fileSize=20+chunk+(chunk&1);
if(webp.readUInt32LE(4)===0 && webp.length===fileSize+4) {
  // On non-seekable output the muxer may append the pending length.
  assert.equal(webp.readUInt32LE(fileSize),fileSize-8);
  webp=webp.subarray(0,fileSize);
}
assert.equal(fileSize,webp.length);
webp.writeUInt32LE(webp.length-8,4);
const decoded=ff(['-threads','1','-f','image2pipe','-vcodec','webp','-i','pipe:0','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],webp);
assert(decoded.equals(rgb),'The lookup did not survive lossless packing');

const path='assets/lighting/warp-shade.webp';
const plate={shade:{path,w:width,h:g.h,bytes:webp.length,sha256:sha(webp)}};
const code=['// Measured from the close-up yarn stock using assets-sources/bake-warp.mjs.',
  'export const WARP_SHADOWS = '+JSON.stringify(plate,null,2)+' as const;',
  'export const WARP_HEIGHTS = '+JSON.stringify(heights)+' as const;',
  'export const WARP_GRID = '+JSON.stringify(g)+' as const;', ''].join('\n');
for(const [to,data] of [['src/villaWarpPlate.ts',Buffer.from(code)],['public/'+path,webp]]){
  const url=new URL('../'+to,import.meta.url);
  if(mode==='--write')await writeFile(url,data);
  else assert((await readFile(url)).equals(data),to);
}
console.log(plate);
