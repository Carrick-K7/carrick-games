/** Offline comparison. Four actual trunks on the first straight, under the
 * guard rail. Follow the projections of their verticals below the horizon.
 * The nearby sky should be brighter on BOTH sides of each dark silhouette. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rainStudies } from './weather-views.mjs';

const args=process.argv.slice(2);
assert.equal(args.length,2);
async function read(label){
  assert.match(label,/^[a-z0-9-]+$/);
  const root=new URL('../../../.ci/atelier/'+label+'/',import.meta.url);
  const {meta,errors,results,frames}=JSON.parse(await readFile(new URL('survey.json',root)));
  assert.deepEqual(errors,[]);
  assert.equal(meta.software,false);
  assert.equal(frames,0);
  const frame=results.find(r=>r.key==='shanghai-close-rain');
  assert.deepEqual(frame.eye,rainStudies['shanghai-close']);
  assert.equal(frame.light.rain,1);
  assert.deepEqual([frame.width,frame.height],[1920,1080]);
  const src=fileURLToPath(new URL(frame.key+'.png',root));
  const img=await readFile(src);
  assert.equal(createHash('sha256').update(img).digest('hex'),frame.sha256);
  const px=execFileSync('ffmpeg',['-loglevel','error','-nostdin','-i',src,
    '-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{timeout:20000,maxBuffer:8<<20});
  assert.equal(px.length,1920*1080*3);
  const sample=(x,y,rx,ry=2)=>{
    let value=0;
    for(let v=y-ry;v<=y+ry;v++)for(let u=x-rx;u<=x+rx;u++){
      const i=(v*1920+u)*3;
      value+=.2126*px[i]+.7152*px[i+1]+.0722*px[i+2];
    }
    return value/((2*rx+1)*(2*ry+1));
  };
  return {sample,eye:frame.eye,light:frame.light,gpu:meta.gpu,browser:meta.browser};
}
const [before,after]=await Promise.all(args.map(read));
for(const k of ['eye','light','gpu','browser'])assert.deepEqual(before[k],after[k]);
const {position:[x,y,z],target:[a,b,c],fov}=after.eye;
const vertical=540+540/Math.tan(fov*Math.PI/360)*Math.hypot(a-x,c-z)/(y-b);
for(const [window,ordinate,radius] of [[188,322,19],[571,283,11],[1347,283,11],[1733,322,19]]){
  const xs=Array.from({length:2*radius+1},(_,i)=>window+i-radius)
    .filter(u=>after.sample(u,182,0)<101);
  assert(xs.length>=9);
  const axis=(xs[0]+xs.at(-1))/2;
  const predicted=Math.round(960+(axis-960)*(vertical-ordinate)/(vertical-182));
  const contrast=({sample})=>{
    const left=sample(predicted-radius,ordinate,1),right=sample(predicted+radius,ordinate,1);
    return Math.min(left,right)-sample(predicted,ordinate,3);
  };
  console.log({axis,ordinate,predicted,before:+contrast(before).toFixed(2),after:+contrast(after).toFixed(2)});
  assert(contrast(after)>12,'No distinct vertical at '+predicted);
}
