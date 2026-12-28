/** Read-only. Compare isolated dark outliers seen in the grazed oak, between
 * the same window posts. Run after audit-atelier has validated frame digests. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cameras } from './atelier-cameras.mjs';

const dir=fileURLToPath(new URL('../../../.ci/atelier/',import.meta.url));
for(const label of process.argv.slice(2)){
  assert.match(label,/^[a-z0-9-]+$/);
  const report=JSON.parse(await readFile(join(dir,label,'survey.json')));
  const shot=report.results.find(r=>r.key==='window-day');
  assert.deepEqual(shot.eye,cameras.window);
  const {width:w,height:h}=report;
  assert.equal(w/h,16/9);
  const file=join(dir,label,'window-day.png');
  const Y=execFileSync('ffmpeg',['-loglevel','error','-i',file,'-pix_fmt','gray','-f','rawvideo','-'],{maxBuffer:w*h+65536});
  assert.equal(Y.length,w*h);
  let n=0, dark=0, severe=0, sum=0;
  for(let y=Math.floor(.59*h);y<.66*h;y++)for(let x=Math.floor(.66*w);x<.945*w;x++){
    const i=y*w+x, d=Math.min(Y[i-1],Y[i+1],Y[i-w],Y[i+w])-Y[i];
    dark+=+(d>24); severe+=+(d>46); sum+=Y[i]; n++;
  }
  console.log({label,n,dark,severe,mean:sum/n});
}
