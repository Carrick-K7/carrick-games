/** Match the room circuit at one fixed night time. Ambient exposure,
 * clipping and the shade's lift are reported separately. No light or
 * material is changed in the captured image. */
import {matchedCourse} from './read-course.mjs';
import {lampViews} from './lamp-views.mjs';
import assert from 'node:assert/strict';
const tags=process.argv.slice(2);
assert.equal(tags.length,2);
const periods=['day','raking','night','unlit'];
const {pair}=await matchedCourse(tags.map(t=>'silk'+t),lampViews,periods);
const compare=(a,b)=>a.toFixed(2)+' / '+b.toFixed(2);
const probes=[
  ['salon',635,274,1268,662,true],
  ['pleat',612,306,1230,726,true],
  ['hem',503,199,1453,938],
  ['pull',611,264,1243,821],
  ['heel',409,252,1431,905],
  ['cord',575,361,1315,829],
  ['rice',720,271,1189,729,true],
  ['paper',625,295,1268,767,true],
  ['blue',400,223,1536,904],
  ['milk',544,303,1380,721,true],
  ['shoulder',470,316,1458,876],
  ['bed',566,300,1347,814],
  ['green',480,228,1498,876],
  ['knob',600,245,1258,908],
  ['hinge',400,251,1490,858],
  ['liner',458,278,1473,766],
  ['floor',478,355,1481,821],
  ['biscuit',408,240,1463,861],
];
const rows=[];
for(const [id,x,y,r,b,shade] of probes){
  let lit;
  for(const period of periods){
    const key='lamplight-'+id+'-'+period;
    const [a,z]=await pair(key);
    const prev=a.rect(x,y,r,b),next=z.rect(x,y,r,b);
    assert(Number.isFinite(next.rms)&&next.mean>.5&&next.mean<252&&next.sigma>.33,key+' lost surface');
    assert(z.black<1920*1080*.12,key+' lost shadow');
    const row={key,mean:compare(prev.mean,next.mean),sigma:compare(prev.sigma,next.sigma),edge:compare(prev.rms,next.rms)};
    if(period==='night')lit=[prev.mean,next.mean];
    if(id==='pull'||id==='liner'){
      // Include the bulb itself. A uniformly white inside hides the
      // support, the lip and the relative intensity of the diffuser.
      const box=[548,205,1380,881];
      const hot=z.rect(...box).clipped;
      row.whitePercent=compare(100*a.rect(...box).clipped,100*hot);
      assert(hot<.12,key+' filled the opening with white');
    }
    if(period==='unlit'){
      row.lift=compare(lit[0]-prev.mean,lit[1]-next.mean);
      if(shade)assert(lit[1]-next.mean>3,key+' lamp does not reach its fabric');
    }
    rows.push(row);
  }
}
console.table(rows);
