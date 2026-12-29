/** Combine real browser intervals, weighting each frame once. Each label is
 * one full traversal. Keep slow frames, camera cuts and initial encounters. */
import assert from 'node:assert/strict';
import { readSurvey, quantiles } from './read-survey.mjs';

const [series,...labels]=process.argv.slice(2);
assert(series&&labels.length,'use audit-routes.mjs motion,cinder,fold,loops,rise baseline candidate ...');
const groups=series.split(',');
assert.equal(new Set(groups).size,groups.length);
const reference=new Map();
const report=[];
const fps=a=>+(1000*a.length/a.reduce((s,x)=>s+x,0)).toFixed(2);
let gpu,browser;
for(const label of labels){
  const times=[];
  let entry;
  for(const group of groups){
    const file=await readSurvey(group+label);
    entry??=file.entry;gpu??=file.meta.gpu;browser??=file.meta.browser;
    assert.equal(file.entry,entry);assert.equal(file.meta.gpu,gpu);assert.equal(file.meta.browser,browser);
    assert.equal(file.frames,121);
    const eyes=file.results.map(({key,eye,light,width,height})=>({key,eye,light,width,height}));
    if(!reference.has(group))reference.set(group,eyes);
    else assert.deepEqual(eyes,reference.get(group));
    for(const item of file.results){
      assert.equal(item.width,1920);
      assert.equal(item.height,1080);
      for(const [i,t]of item.intervals.entries()){
        assert(Number.isFinite(t)&&t>=0);
        times.push({t,key:item.key,i:i+1});
      }
    }
  }
  times.sort((a,b)=>a.t-b.t);
  const values=times.map(a=>a.t),last=times.at(-1);
  report.push({label,n:times.length,...quantiles(values),fps:fps(values),
    slowest1percentFps:fps(values.slice(-Math.ceil(times.length*.01))),
    above25:values.filter(t=>t>25).length,above50:values.filter(t=>t>50).length,
    max:last.t,where:last.key+'@'+last.i});
}
console.table(report);
