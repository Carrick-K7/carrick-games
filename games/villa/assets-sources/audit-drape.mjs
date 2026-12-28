/** Inspect the same coverage of vertical linen in daylight and by lamp.
 * audit-atelier.mjs also validates the rest of the two complete surveys. */
import assert from 'node:assert/strict';
import {matchedCourse} from './read-course.mjs';
import {drapeViews} from './drape-views.mjs';

const moments=['day','pinch','closed','bedtime'];
const {decoded,pair}=await matchedCourse(process.argv.slice(2),drapeViews,moments);
assert.deepEqual(decoded.flax,{grain:'decoded',relief:'decoded'});
const f=n=>Number(n.toFixed(3)),report=[];
for(const light of moments){
  const close=light==='closed'||light==='bedtime';
  for(const id of ['door','gather','step','cove','deep','lead',...(close?['warp','pleat','header','hem']:[])]){
    const key='drape-'+id+'-'+light;
    const [a,b]=await pair(key);
    const [u,v]=[a,b].map(p=>p.rect(416,230,1504,850));
    if(id==='warp'){
      assert.equal(b.black,0,'Missing cloth');
      assert(v.rms>u.rms*1.5,'The close warp lost its yarn definition');
      assert(v.sigma>5&&v.sigma<65,'Missing or clipped return across the fold');
    }
    if(id==='door')assert(Math.abs(v.mean-u.mean)<22,'Room brightness shifted');
    if(close&&id==='header')assert(v.sigma>6,'Flat header');
    report.push({light,id,black:[a.black,b.black].join('/'),mean:[f(u.mean),f(v.mean)].join('/'),
      sigma:[f(u.sigma),f(v.sigma)].join('/'),step:[f(u.rms),f(v.rms)].join('/')});
  }
}
console.table(report);
