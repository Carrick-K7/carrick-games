/** Use the full-size pixels and registered cameras. The knot and the
 * standing viewpoint are different checks. Geometry is measured separately. */
import assert from 'node:assert/strict';
import {matchedCourse} from './read-course.mjs';
import {rugsViews} from './rugs-views.mjs';

const {pair,decoded}=await matchedCourse(process.argv.slice(2),rugsViews);
assert.deepEqual(decoded.loom,{dye:'decoded',pile:'decoded'});
assert.deepEqual(decoded.warpShadow,{shade:'decoded'});
const f=n=>Number(n.toFixed(3)),report=[];
for(const light of ['day','raking','night']){
  for(const id of ['window','taste','unravel','lead','ink','oat','settle','sleeper','roof','dye']){
    const name='knots-'+id+'-'+light;
    const [a,b]=await pair(name);
    const [u,v]=[a,b].map(p=>p.rect(352,202,1568,878));
    if(id==='window'||id==='taste')assert(Math.abs(u.mean-v.mean)<5,name+' standing room brightness shifted');
    assert(v.sigma>2,name+' no rug');
    assert(b.black<a.black+128,name+' check dark flecks');
    report.push({light,id,black:[a.black,b.black].join('/'),mean:[f(u.mean),f(v.mean)].join('/'),
      sigma:[f(u.sigma),f(v.sigma)].join('/'),step:[f(u.rms),f(v.rms)].join('/')});
  }
}
console.table(report);
