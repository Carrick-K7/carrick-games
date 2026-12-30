/** Room daylight, nightstand lighting and the bent fronts at both widths. */
import assert from 'node:assert/strict';
import {matchedCourse} from './read-course.mjs';
import {nightstandViews} from './nightstand-views.mjs';

const tags=process.argv.slice(2);
assert.equal(tags.length,2);
const lights=['morning','day','raking','night'];
const {pair}=await matchedCourse(tags.map(k=>'chest'+k),nightstandViews,lights);
const rows=[];
const compare=(a,b)=>a.toFixed(2)+' / '+b.toFixed(2);
for(const id of ['rose','mist']){
  for(const name of ['room','bed','near','front','three','opposite','lip','pull','button','corner',
      'seam','feet','side','veneer','shelf','glass','crown','turn','rings','valet']){
    let variation=0;
    for(const time of lights){
      const key='bedside-'+id+'-'+name+'-'+time;
      const [a,z]=await pair(key);
      const x=a.rect(359,236,1552,841),y=z.rect(359,236,1552,841);
      assert(y.mean>2&&y.mean<248&&y.sigma>.38&&y.rms>.11,key+' lost joinery');
      assert(z.black<.08*1920*1080,key+' unexpected shadow');
      variation+=y.sigma;
      rows.push({key,mean:compare(x.mean,y.mean),sigma:compare(x.sigma,y.sigma),rms:compare(x.rms,y.rms)});
    }
    if(name==='glass'||name==='pull'||name==='front')assert(variation/4>2,id+' '+name+' lost its relief');
  }
}
console.table(rows);
