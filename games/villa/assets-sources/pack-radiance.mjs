/** Pack the measured 680 x 456 tiles without resampling. Run on Linux. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { VILLA_RADIANCE_SITES as rooms, VILLA_FACADE_SITES as outside } from '../src/villaRadianceSites.ts';
const [label,mode]=process.argv.slice(2);
assert.match(label,/^[a-z0-9-]+$/);
assert(['--write','--check','--study'].includes(mode));
const root='games/villa', input=join('.ci/atelier',label);
const {entry,records}=JSON.parse(await readFile(join(input,'radiance.json')));
assert.equal(records.length,3*rooms.length+outside.length);
const sha=b=>createHash('sha256').update(b).digest('hex');
const ff=(args,input)=>execFileSync('ffmpeg',['-v','error','-nostdin',...args],{input,maxBuffer:44*1024*1024});
const atlas={};
for(const phase of ['day','night','lit','garden']){
  const sites=phase==='garden'?outside:rooms;
  const images=[];
  for(const [i,[room,position]] of sites.entries()) {
    const file=phase+'-'+String(i).padStart(2,'0')+'.png';
    const bytes=await readFile(join(input,file));
    const record=records.find(r=>r.name===file);
    assert.equal(record.sha256,sha(bytes));
    assert.deepEqual([record.room,record.position],[room,position]);
    assert.equal(record.peaks.length,6);
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[680,456]);
    images.push(bytes);
  }
  const rgb=ff(['-f','image2pipe','-vcodec','png','-i','pipe:0','-vf','tile=6x4','-frames:v','1',
    '-pix_fmt','rgb24','-f','rawvideo','pipe:1'],Buffer.concat(images));
  assert.equal(rgb.length,4080*1824*3);
  let webp=ff(['-f','rawvideo','-pix_fmt','rgb24','-s','4080x1824','-i','pipe:0','-frames:v','1',
    '-c:v','libwebp','-lossless','1','-compression_level','6','-f','webp','pipe:1'],rgb);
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
  const decoded=ff(['-f','image2pipe','-vcodec','webp','-i','pipe:0','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],webp);
  assert(decoded.equals(rgb),'The lookup did not survive lossless packing');
  const path='assets/lighting/room-'+phase+'.webp';
  const dest=mode==='--study'?join(input,phase+'.webp'):join(root,'public',path);
  atlas[phase]={path,bytes:webp.length,sha256:sha(webp),rgb:sha(rgb)};
  if(mode==='--check')assert((await readFile(dest)).equals(webp),phase);
  else await writeFile(dest,webp);
  console.log(phase,atlas[phase].bytes,atlas[phase].sha256);
}
const data='// Offline measured linear radiance. Source entry SHA-256 '+entry+'\nexport const VILLA_RADIANCE_MAPS = '+
  JSON.stringify(atlas,null,2)+' as const;\n';
const dest=mode==='--study'?join(input,'villaRadianceData.ts'):join(root,'src/villaRadianceData.ts');
if(mode==='--check')assert.equal(await readFile(dest,'utf8'),data);
else await writeFile(dest,data);

// Import after updating the hash table. The arrival field must always
// derive from the same four lighting passes as the full-sized renderer.
if(mode !== '--study'){
  const { packOpening } = await import('./pack-opening.mjs');
  await packOpening(mode);
}
