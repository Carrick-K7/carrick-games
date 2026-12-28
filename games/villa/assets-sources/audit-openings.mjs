/** Measure the recurring diagonal shadow on the pressure cap's return.
 * Use only an attested 1080p PNG, never a resized or recompressed sample. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {light} from './atelier-cameras.mjs';
import {sashViews} from './sash-views.mjs';

const [label]=process.argv.slice(2);
assert.match(label,/^[a-z0-9-]+$/);
const at=new URL('../../../.ci/atelier/'+label+'/',import.meta.url);
const shot=JSON.parse(await readFile(new URL('survey.json',at)));
assert.equal(shot.frames,0);
assert.equal(shot.meta.software,false);
assert.deepEqual(shot.errors,[]);
assert.deepEqual(shot.meta.decoded.bronze,{grain:'decoded',relief:'decoded'});
const bronze=shot.meta.materials.find(m=>m.name==='openings/satin-bronze');
assert.deepEqual(bronze.maps.map,['openings/satin-bronze/satin',2048,2048,'srgb']);
assert.deepEqual(bronze.maps.normalMap,['openings/satin-bronze/brush',2048,2048,'']);
const wood=shot.meta.materials.find(m=>m.name==='openings/oiled-walnut');
assert.equal(wood.role,'walnut');
assert.deepEqual(wood.maps.normalMap,['residence/oak/xy-roughness',4096,1024,'']);

const frame=shot.results.find(r=>r.key==='bar-face-day');
assert.deepEqual(frame.eye,sashViews['bar-face']);
assert.deepEqual(frame.light,light.day);
assert.deepEqual([frame.width,frame.height],[1920,1080]);
const png=await readFile(new URL(frame.key+'.png',at));
assert.equal(createHash('sha256').update(png).digest('hex'),frame.sha256);
const image=execFileSync('ffmpeg',['-loglevel','error','-nostdin','-i','pipe:0',
  '-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{input:png,maxBuffer:8<<20,timeout:20000});
assert.equal(image.length,3*frame.width*frame.height);
function pixel(x,y){
  const p=3*(frame.width*y+x);
  return .2126*image[p]+.7152*image[p+1]+.0722*image[p+2];
}
let diff2=0;
const rows=[];
for(let y=160;y<918;y++){
  let sum=0;
  for(let x=1063;x<1072;x++){
    sum+=pixel(x,y);
    if(y>160)diff2+=(pixel(x,y)-pixel(x,y-1))**2;
  }
  rows.push(sum/9);
}
// A visibly repeating glint every 50.53 pixels occupied bin 15.
// Also measure the surrounding 19–76 px range and the unfiltered residual.
function amplitude(bin){
  let c=0,s=0;
  for(const [index,v] of rows.entries()){
    const u=2*Math.PI*index*bin/rows.length;
    c+=v*Math.cos(u);s+=v*Math.sin(u);
  }
  return 2*Math.hypot(c,s)/rows.length;
}
const residual=Math.sqrt(diff2/(9*(rows.length-1)));
const peak=Math.max(...Array.from({length:31},(_,k)=>amplitude(10+k)));
const mean=rows.reduce((a,b)=>a+b)/rows.length;
console.log({mean,periodic:amplitude(15),peak,residual});
assert(mean>60&&mean<115,'Check that the bronze lip is still catching the light.');
assert(peak<1.5&&residual<2.0,'Inspect the frame for periodic self-shadow or sparkle.');
