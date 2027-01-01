/** The entire installation stays visible under the same four exposures.
 * Check faces and contrast in the central field. Preserve raw RGBs for
 * direct comparison at oblique angles and for both ends of the room. */
import assert from 'node:assert/strict';
import { matchedCourse } from './read-course.mjs';
import { mixerViews } from './mixer-views.mjs';
const tags=process.argv.slice(2);
assert.equal(tags.length,2);
const lights=['morning','day','raking','night'];
const {pair}=await matchedCourse(tags.map(t=>'mixer'+t),mixerViews,lights);
const table=[];
const show=(x,y)=>x.toFixed(2)+' / '+y.toFixed(2);
for(const name of Object.keys(mixerViews)){
  for(const period of lights){
    const key=name+'-'+period;
    const [x,y]=await pair(key);
    const a=x.rect(372,246,1548,834),b=y.rect(372,246,1548,834);
    assert(b.mean>1.5&&b.mean<249&&b.sigma>.75&&b.rms>.075,key+' lost the mixer depth');
    assert(y.black<.08*1920*1080,key+' lost shadow detail');
    table.push({key,mean:show(a.mean,b.mean),sigma:show(a.sigma,b.sigma),contrast:show(a.rms,b.rms)});
  }
}
console.table(table);
