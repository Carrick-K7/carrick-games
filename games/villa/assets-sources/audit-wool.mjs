/** Equal eyes at the chaise toe, the upper cut and both returns. */
import {matchedCourse} from './read-course.mjs';
import {woolViews} from './wool-views.mjs';
import assert from 'node:assert/strict';
const tags=process.argv.slice(2);
assert.equal(tags.length,2);
const periods=['day','raking','fire','night'];
const {pair}=await matchedCourse(tags.map(t=>'wool'+t),woolViews,periods);
const fmt=(a,b)=>a.toFixed(2)+' / '+b.toFixed(2);
const measures=[];
for(const name of ['end','row','trace','drop','edge','turn','seam','tip','clear','cut','cheek','nap','twill','fan','ends']){
  for(const period of periods){
    const key='blanket-'+name+'-'+period;
    const [a,b]=await pair(key);
    const sample=frame=>frame.rect(346,169,1576,907);
    const old=sample(a),now=sample(b);
    assert(now.mean>2&&now.mean<244&&now.sigma>1&&now.rms>.35,key+' lost the weave');
    assert(b.black<1920*1080*.1,key+' lost exposure');
    const row={key,mean:fmt(old.mean,now.mean),sigma:fmt(old.sigma,now.sigma),step:fmt(old.rms,now.rms)};
    measures.push(row);
  }
}
console.table(measures);
