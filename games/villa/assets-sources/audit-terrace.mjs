/** Inspect the linear-tint correction on the original tripod poses. The
 * audit consumes existing browser output. No reference file is rewritten. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { light } from './atelier-cameras.mjs';
import { roofViews } from './roof-views.mjs';

const [label]=process.argv.slice(2);
assert.match(label,/^[a-z0-9-]+$/);
const root=new URL('../../../.ci/atelier/'+label+'/',import.meta.url);
const survey=JSON.parse(await readFile(new URL('survey.json',root)));
assert.deepEqual(survey.errors,[]);
assert.equal(survey.meta.software,false);
assert.equal(survey.frames,0);
const receivers=survey.meta.materials.find(m=>m.name==='exterior/bedded-stone');
assert.deepEqual(receivers.maps.aoMap.slice(0,3),['furniture/bearing-faces',512,512]);
assert.deepEqual(receivers.maps.normalMap.slice(0,3),['facade/vein-cut-limestone/pores',4096,2048]);
for(const id of ['clamp','clamp-out','feet-corner','roof-join','roof-outfall','balcony-drip']){
  const key=id+'-wet-night';
  const f=survey.results.find(r=>r.key===key);
  assert.deepEqual(f.eye,roofViews[id]);
  assert.deepEqual(f.light,light['wet-night']);
  assert.deepEqual([f.width,f.height],[1920,1080]);
  const png=await readFile(new URL(key+'.png',root));
  assert.equal(createHash('sha256').update(png).digest('hex'),f.sha256);
  const data=execFileSync('ffmpeg',['-loglevel','error','-nostdin','-i','pipe:0',
    '-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{input:png,maxBuffer:8<<20,timeout:20000});
  assert.equal(data.length,3*f.width*f.height);
  let clipped=0,dark=0;
  for(let i=0;i<data.length;i+=3){
    const value=data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722;
    clipped+=+(value===0);
    dark+=+(value<3);
  }
  const fraction=dark/(f.width*f.height);
  console.log({key,clipped,nearBlackPercent:+(fraction*100).toFixed(3)});
  assert.equal(fraction,f.samples[0].black);
  assert(clipped<.0001*f.width*f.height,'Check for crushed blacks at '+id);
  assert(fraction<(id==='balcony-drip'?.035:.012),'Check the black gasket at '+id);
}
