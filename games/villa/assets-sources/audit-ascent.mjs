/** Registered camera samples. Always read the original 1080p pixels,
 * never the preview page, a phone-scale fit or a re-encoded PNG. */
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {ascentViews} from './ascent-views.mjs';
import {light} from './atelier-cameras.mjs';

const [prior,now]=process.argv.slice(2);
async function record(label) {
  assert.match(label,/^[a-z0-9-]+$/);
  const at=new URL('../../../.ci/atelier/'+label+'/',import.meta.url);
  const report=JSON.parse(await readFile(new URL('survey.json',at)));
  assert(!report.meta.software);
  assert.equal(report.frames,0);
  assert.deepEqual(report.errors,[]);
  for(const camera of Object.keys(ascentViews)){
    for(const period of ['day','raking','night']){
      const view=report.results.find(v=>v.key===camera+'-'+period);
      assert.deepEqual(view.eye,ascentViews[camera]);
      assert.deepEqual(view.light,light[period]);
      assert.deepEqual([view.width,view.height],[1920,1080]);
    }
  }
  async function read(camera){
    const view=report.results.find(v=>v.key===camera);
    const png=await readFile(new URL(camera+'.png',at));
    assert.equal(createHash('sha256').update(png).digest('hex'),view.sha256);
    const data=execFileSync('ffmpeg',['-nostdin','-v','error','-i','pipe:0','-pix_fmt','rgb24','-frames:v','1',
      '-f','rawvideo','pipe:1'],{input:png,maxBuffer:8<<20,timeout:20000});
    assert.equal(data.length,1920*1080*3);
    const sample=function(x0,x1,y0,y1){
      const grey=[];
      for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
        const i=3*(y*1920+x);
        grey.push(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]);
      }
      grey.sort((a,b)=>a-b);
      const mean=grey.reduce((s,v)=>s+v,0)/grey.length;
      const sigma=Math.sqrt(grey.reduce((s,v)=>s+(v-mean)**2,0)/grey.length);
      const quantile=f=>grey[Math.floor(f*grey.length)];
      return {mean,sigma,range:quantile(.9)-quantile(.1)};
    };
    sample.unlit=()=>{
      let count=0;
      for(let i=0;i<data.length;i+=3)if(data[i]+data[i+1]+data[i+2]===0)count++;
      return count;
    };
    return sample;
  }
  return {report,read};
}
const a=await record(prior),b=await record(now);
for(const key of ['browser','gpu'])assert.equal(a.report.meta[key],b.report.meta[key]);
const metal=b.report.meta.materials.find(m=>m.name==='cabin / satin folded stainless');
assert.deepEqual(metal.maps.normalMap,['openings/satin-bronze/brush',2048,2048,'']);
const floor=b.report.meta.materials.find(m=>m.name==='cabin / honed terrazzo');
assert.equal(floor.role,'limestone');
assert.equal(floor.maps.map[1],2048);
assert.equal(floor.maps.normalMap[3],'');
for(const hour of ['day','raking','night']){
  const sample=await Promise.all([a,b].map(v=>v.read('lift-keys-'+hour)));
  // Inside the steel bezel. Only enamel and ink, never the surrounding shadow.
  for(const bounds of [[908,993,146,273],[905,988,678,842]]){
    const [old,fresh]=sample.map(fn=>fn(...bounds).range);
    console.log(hour,bounds[0]===908?2:1,old.toFixed(2),fresh.toFixed(2));
    assert(fresh>110,'Numeral contrast');
    if(hour==='day')assert(fresh>old*1.6,'Daytime contrast has not improved sufficiently');
  }
}
const [old,fresh]=await Promise.all([a,b].map(async v=>(await v.read('lift-bed-day'))(935,1031,614,710)));
console.log('Centre of a single floor tile',old.sigma.toFixed(2),fresh.sigma.toFixed(2));
assert(fresh.sigma>.7&&fresh.sigma<22);
assert(fresh.mean>110&&fresh.mean<235);

for(const name of ['stair/satin mushroom bronze','stair/brushed saddle','villa/walkway-champagne']){
  assert.deepEqual(b.report.meta.materials.find(m=>m.name===name).maps.normalMap,metal.maps.normalMap);
}
// A collapsed tangent frame on a narrow fold can black out an entire
// glazed door return. These registered fields have no true black pixels.
for(const key of ['landing-seal-raking','shaft-side-day','grip-seat-raking']){
  const zero=(await b.read(key)).unlit();
  console.log('Unlit pixels',key,zero);
  assert.equal(zero,0);
}
