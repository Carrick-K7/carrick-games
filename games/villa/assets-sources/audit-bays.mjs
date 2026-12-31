/** Check the same per-room views before and after the fitted seat. */
import assert from 'node:assert/strict';
import { matchedCourse } from './read-course.mjs';
import { bayViews } from './bay-views.mjs';
const tags=process.argv.slice(2);
assert.equal(tags.length,2);
const lights=['morning','day','raking','night'];
const {pair}=await matchedCourse(tags.map(t=>'bay'+t),bayViews,lights);
const table=[];
const show=(x,y)=>x.toFixed(2)+' / '+y.toFixed(2);
for(const name of Object.keys(bayViews)){
  for(const period of lights){
    const key=name+'-'+period;
    const [x,y]=await pair(key);
    const a=x.rect(356,211,1563,866),b=y.rect(356,211,1563,866);
    assert(b.mean>1.5&&b.mean<249&&b.sigma>.38&&b.rms>.10,key+' lost depth');
    assert(y.black<.10*1920*1080,key+' lost shadow');
    table.push({key,mean:show(a.mean,b.mean),sigma:show(a.sigma,b.sigma),contrast:show(a.rms,b.rms)});
  }
}
assert.equal(table.length,200);
console.table(table);
