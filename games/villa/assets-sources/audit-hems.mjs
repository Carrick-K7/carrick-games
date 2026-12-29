/** Compare actual adjacent views at both bedroom switches. Run from
 * the repository root after audit-atelier, with cuffstep167m cuffstep168m.
 * There is no override of the runtime geometry, camera or shader. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { readSurvey } from './read-survey.mjs';
import { hemViews } from './hem-views.mjs';
import { light } from './atelier-cameras.mjs';

const tags=process.argv.slice(2);
assert.equal(tags.length,2);
const runs=await Promise.all(tags.map(readSurvey));
for(const k of ['browser','gpu'])assert.equal(runs[0].meta[k],runs[1].meta[k]);
const lights=['morning','day','raking','night'];
const w=1920,h=1080;
const summaries=[];
for(const [i,run] of runs.entries()){
  assert.deepEqual([run.width,run.height,run.frames],[w,h,0]);
  const shots=new Map(run.results.map(shot=>[shot.key,shot]));
  assert.equal(shots.size,Object.keys(hemViews).length*lights.length);
  async function read(name,time){
    const shot=shots.get(name+'-'+time);
    assert.deepEqual(shot.eye,hemViews[name]);
    assert.deepEqual(shot.light,light[time]);
    assert.deepEqual([shot.width,shot.height],[w,h]);
    const src=new URL('../../../.ci/atelier/'+tags[i]+'/'+shot.key+'.png',import.meta.url);
    const png=await readFile(src);
    assert.equal(createHash('sha256').update(png).digest('hex'),shot.sha256);
    const data=execFileSync('ffmpeg',['-nostdin','-v','error','-threads','1','-i','pipe:0',
      '-pix_fmt','rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{input:png,maxBuffer:8<<20,timeout:30000});
    assert.equal(data.length,w*h*3);
    return {data,triangles:shot.render.triangles};
  }
  const rows=[];
  for(const tag of ['rose','mist'])for(const vantage of ['foot','aisle'])for(const time of lights){
    const frame='cross-'+tag+'-'+vantage;
    const a=await read(frame+'-regular',time),b=await read(frame+'-fine',time);
    const triangles=b.triangles-a.triangles;
    assert(triangles>0,frame+' did not promote');
    // A 960 x 540 window, centred on the bed. Use the largest channel
    // variation at each pixel, including partially covered edge pixels.
    let n=0,squared=0,over8=0,over24=0,max=0;
    for(let y=270;y<810;y++)for(let x=480;x<1440;x++){
      let d=0;
      for(let j=3*(w*y+x),end=j+3;j<end;j++)d=Math.max(d,Math.abs(a.data[j]-b.data[j]));
      n++;squared+=d*d;max=Math.max(max,d);
      if(d>8)over8++;
      if(d>24)over24++;
    }
    rows.push({tag,vantage,time,triangles,over8,over24,max,rms:+Math.sqrt(squared/n).toFixed(5)});
  }
  console.table(rows);
  const sum=k=>rows.reduce((s,r)=>s+r[k],0);
  summaries.push({version:run.release.version,entry:run.entry,eyes:rows.length,pixels:rows.length*960*540,
    over8:sum('over8'),over24:sum('over24'),worstRms:Math.max(...rows.map(v=>v.rms))});
}
console.log(JSON.stringify(summaries));
const [prior,next]=summaries;
assert.equal(prior.version,'1.67.0');
assert.equal(next.version,'1.68.0');
assert(next.over8<.80*prior.over8,'The number of visible luminance or colour changes did not fall by a fifth');
assert(next.over24<prior.over24,'New severe discontinuities');
assert(next.worstRms<prior.worstRms,'The worst measured transition did not improve');
