/** Validate closed and open poses on the same delivery, including
 * lighting changes, and a full cycle on the uninterrupted motion records. */
import {armoireViews} from './armoire-views.mjs';
import assert from 'node:assert/strict';
import {matchedCourse} from './read-course.mjs';
import {readSurvey} from './read-survey.mjs';
const tags=process.argv.slice(2);
assert.equal(tags.length,2);
const table=[];
const views=names=>Object.fromEntries(names.map(k=>['armoire-'+k,armoireViews['armoire-'+k]]));
const front=views(["approach","room","west","aisle","light","base","pair","pull","bend","seat","centre","cut","top","line"]);
const inside=views(["approach","room","west","aisle","light","base","hinge","guide","side","valet","two","dress","shoulder","rack","crook","post","brass","inside","scarf","lacing","return","edge","clutch","basket","shelf","knit","stack","crease","caps","trousers","tail"]);
const compare=(a,b)=>a.toFixed(2)+' / '+b.toFixed(2);
const groups=[
  ['leaf',front,['day','raking','night']],
  ['hang',inside,['fitted','fitted-raking','fitted-night']]
];
for(const [g,set,times]of groups){
  const {pair}=await matchedCourse(tags.map(t=>g+t),set,times);
  for(const name of Object.keys(set))for(const light of times){
    const key=name+'-'+light;
    const [p,c]=await pair(key);
    const a=p.rect(391,164,1529,886),z=c.rect(391,164,1529,886);
    assert(z.mean>2&&z.mean<248&&z.sigma>.41&&z.rms>.105,key+' lacks depth');
    assert(c.black<.12*1920*1080,key+' loses shadow detail');
    table.push({key,mean:compare(a.mean,z.mean),sigma:compare(a.sigma,z.sigma),contrast:compare(a.rms,z.rms)});
  }
}
console.table(table);
for(const tag of tags){
  const swing=await readSurvey('swing'+tag),closed=await readSurvey('leaf'+tag);
  assert.equal(swing.entry,closed.entry);
  assert.equal(swing.results.length,4);
  assert(swing.steady);
  for(const frame of swing.results){
    assert.equal(frame.intervals.length,114);
    const end=closed.results.find(r=>r.key===frame.eye.name+'-day');
    assert(end);
    assert(Math.abs(end.samples[0].mean-frame.samples[0].mean)<2.5,frame.key+' return');
  }
}
