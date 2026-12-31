/** Check the opening and the paving on all sides of the suspended light. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { matchedCourse } from './read-course.mjs';
import { atelierRoot, sha } from './read-atelier-build.mjs';
import { light } from './atelier-cameras.mjs';
import { loggiaViews } from './loggia-views.mjs';
const tags=process.argv.slice(2);
const gloss=tags[0]==='--gloss';
if(gloss)tags.shift();
assert.equal(tags.length,2);
if(gloss)await compareRoll(tags);
else await compareOpening(tags);

async function compareOpening(tags){
  const lights=['morning','day','raking','rain','night'];
  const {pair}=await matchedCourse(tags.map(t=>'loggia'+t),loggiaViews,lights);
  const table=[];
  const show=(x,y)=>x.toFixed(2)+' / '+y.toFixed(2);
  for(const name of Object.keys(loggiaViews)){
    for(const period of lights){
      const key=name+'-'+period;
      const [x,y]=await pair(key);
      const a=x.rect(356,211,1563,866),b=y.rect(356,211,1563,866);
      assert(b.mean>1.5&&b.mean<249&&b.sigma>.38&&b.rms>.10,key+' lost depth');
      assert(y.black<.10*1920*1080,key+' lost shadow');
      table.push({key,mean:show(a.mean,b.mean),sigma:show(a.sigma,b.sigma),contrast:show(a.rms,b.rms)});
    }
  }
  assert.equal(table.length,150);
  console.table(table);
}

/** Two 320 px strips parallel to the rail, clear of the actual seam.
 * Average along it, then measure the 3 px change across it. The range
 * distinguishes an unbroken highlight from a surface that went flat. */
function scan(rgb,left){
  const rows=[];
  for(let offset=345;offset<=757;offset++){
    let sum=0;
    for(let x=left;x<left+320;x++){
      const y=Math.round(.352*x)+offset;
      const i=3*(3840*y+x);
      sum+=.2126*rgb[i]+.7152*rgb[i+1]+.0722*rgb[i+2];
    }
    rows.push(sum/320);
  }
  const steps=rows.slice(3).map((y,i)=>Math.abs(y-rows[i])).sort((a,b)=>a-b);
  const range=Math.max(...rows)-Math.min(...rows);
  assert(range>4,'Lost the crown reflection');
  return {range:+range.toFixed(3),peak:+steps.at(-1).toFixed(4),
    p99:+steps[Math.floor(.99*steps.length)].toFixed(4),aboveOne:steps.filter(x=>x>1).length};
}

async function compareRoll(tags){
  const summary=[];
  let device;
  for(const tag of tags){
    assert.match(tag,/^[a-z0-9-]+$/);
    const folder=join(atelierRoot,'.ci','atelier','loggia4k'+tag);
    const report=JSON.parse(await readFile(join(folder,'survey.json')));
    assert.deepEqual(report.errors,[]);
    assert.deepEqual([report.width,report.height,report.frames,report.meta.software],[3840,2160,0,false]);
    const gpu=[report.meta.gpu,report.meta.browser];
    device??=gpu;
    assert.deepEqual(gpu,device);
    for(const period of ['day','rain']){
      const key='loggia-splice-'+period;
      const shots=report.results.filter(r=>r.key===key);
      assert.equal(shots.length,1);
      const [shot]=shots;
      assert.deepEqual([shot.width,shot.height],[3840,2160]);
      assert.deepEqual(shot.eye,loggiaViews['loggia-splice']);
      assert.deepEqual(shot.light,light[period]);
      const input=await readFile(join(folder,key+'.png'));
      assert.equal(sha(input),shot.sha256);
      const pixels=execFileSync('ffmpeg',['-nostdin','-v','error','-threads','1','-i','pipe:0',
        '-pix_fmt','rgb24','-frames:v','1','-threads','1','-f','rawvideo','pipe:1'],
        {input,maxBuffer:30<<20,timeout:20000});
      assert.equal(pixels.length,3840*2160*3);
      for(const left of [1040,2440])summary.push({tag,period,left,...scan(pixels,left)});
    }
  }
  console.table(summary);
}
