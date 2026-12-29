/** Compare identical real yarns at three elevations of the light.
 * Also verify the standing views, where sharpening a fabric by darkening
 * the whole seat would be a colour regression. */
import assert from 'node:assert/strict';
import {matchedCourse} from './read-course.mjs';
import {weltViews} from './welt-views.mjs';

const {pair,decoded}=await matchedCourse(process.argv.slice(2),weltViews);
assert.deepEqual(decoded.salonTextiles,{relief:'decoded'});
assert.deepEqual(decoded.seatShadows,{shade:'decoded'});
assert.deepEqual(decoded.loom,{dye:'decoded',pile:'decoded'});
assert.deepEqual(decoded.warpShadow,{shade:'decoded'});
const f=n=>Number(n.toFixed(3)),report=[];
const views={
  salon:[392,271,1521,776],chaise:[424,256,1496,824],
  yarn:[256,128,1664,952],hide:[771,213,1695,885],
  nap:[135,211,625,423],turn:[544,212,1120,492],
  string:[356,230,1512,756],cuff:[265,203,1381,896],
  guest:[382,175,1450,870],dining:[340,212,1516,864],
};
for(const light of ['day','raking','night']){
  for(const [id,box] of Object.entries(views)){
    const name='tailor-'+id+'-'+light;
    const [a,b]=await pair(name);
    const [u,v]=[a,b].map(p=>p.rect(...box));
    if(id==='salon'||id==='chaise')assert(Math.abs(u.mean-v.mean)<5,name+' standing room brightness shifted');
    if(id==='yarn'&&light==='day')assert(v.rms>u.rms*1.25,name+' missing woven relief');
    assert(v.sigma>1,name+' no textile');
    assert(b.black<a.black+128,name+' check dark flecks');
    report.push({light,id,black:[a.black,b.black].join('/'),mean:[f(u.mean),f(v.mean)].join('/'),
      sigma:[f(u.sigma),f(v.sigma)].join('/'),step:[f(u.rms),f(v.rms)].join('/')});
  }
}
console.table(report);
