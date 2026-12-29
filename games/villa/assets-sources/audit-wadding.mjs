/** Duvets in installed daylight, grazing sunlight, morning and artificial
 * light. The quantitative relief check uses all cells in object space
 * (villaDownCut.test.ts). Here the world may hide a row under a cuff. */
import assert from 'node:assert/strict';
import {matchedCourse} from './read-course.mjs';
import {quiltViews} from './quilt-views.mjs';

const tags=process.argv.slice(2);
assert.equal(tags.length,2);
const lights=['morning','day','raking','night'];
const {pair}=await matchedCourse(tags.map(k=>'quilt'+k),quiltViews,lights);
const rows=[];
const compare=(a,b)=>a.toFixed(2)+' / '+b.toFixed(2);
for(const id of ['rose','mist']){
  for(const name of ['edge','sweep','spread','from-bed','seam','cross','row','sateen','cord',
    'corner','cover','piping','band','foot-fold','return-seam']){
    let variation=0;
    for(const time of lights){
      const key='wadding-'+id+'-'+name+'-'+time;
      const [a,z]=await pair(key);
      const x=a.rect(359,236,1552,841),y=z.rect(359,236,1552,841);
      assert(y.mean>2&&y.mean<248&&y.sigma>.37&&y.rms>.13,key+' lost fabric');
      assert(z.black<.08*1920*1080,key+' unexpected shadow');
      if(name==='spread'||name==='cross')variation+=y.sigma;
      rows.push({key,mean:compare(x.mean,y.mean),sigma:compare(x.sigma,y.sigma),rms:compare(x.rms,y.rms)});
    }
    if(name==='spread'||name==='cross')assert(variation/4>2,id+' '+name+' no visible pleats');
  }
}
console.table(rows);
