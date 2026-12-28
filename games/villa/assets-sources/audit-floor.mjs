/** Use the delivered, native-size framebuffer. First run audit-atelier.mjs
 * on the same two surveys to authenticate their other angles as well. */
import assert from 'node:assert/strict';
import {matchedCourse} from './read-course.mjs';
import {softfloorViews} from './softfloor-views.mjs';

const {decoded,pair}=await matchedCourse(process.argv.slice(2),softfloorViews);
assert.deepEqual(decoded.floorFinish,Array.from({length:2},()=>({grain:'decoded',relief:'decoded'})));
const f=n=>Number(n.toFixed(3));
const report=[];
// A small grid of world samples, 0.125 mm apart. The camera looks down
// the normal. Count a return in Z at a one-needle pitch vs half a pitch,
// averaging over neighbouring rows. Retain textureless frames as failures.
function yarn(frame){
  let same=0,other=0;
  const v=(x,z)=>frame.atPoint(22.85+x*.000125,0,-15.246+z*.000125);
  for(let i=-525;i<525;i+=5)for(let j=-286;j<264;j+=3){
    const k=v(i,j);
    same+=(k-v(i,j+512/24))**2;
    other+=(k-v(i,j+512/48))**2;
  }
  return Math.sqrt(other/same);
}
for(const light of ['day','raking','night']){
  for(const key of ['twill-knot','epdm-chip','twill-cross','epdm-four','twill-walk','epdm-walk','twill-screen','epdm-gallery']){
    const [a,b]=await pair(key+'-'+light);
    const [u,v]=[a,b].map(p=>p.rect(318,202,1602,878));
    if(['twill-knot','epdm-chip'].includes(key)){
      assert.equal(b.black,0);
      assert(Math.abs(v.mean-u.mean)<10,key+' colour changed');
      assert(v.rms>u.rms*1.4 && v.rms<u.rms*3.3,key+' missing detail or over-sharpened');
      if(key==='twill-knot')assert(yarn(b)>1.12,'Lost loop pitch');
    }else if(key==='epdm-gallery'||key==='twill-screen'){
      assert(Math.abs(v.mean-u.mean)<4,key+' room exposure');
    }
    report.push({light,key,black:[a.black,b.black].join('/'),mean:[u.mean,v.mean].map(f).join('/'),
      sigma:[u.sigma,v.sigma].map(f).join('/'),rms:[u.rms,v.rms].map(f).join('/'),
      repeat:key==='twill-knot'?[a,b].map(p=>f(yarn(p))).join('/'):'-'});
  }
}
console.table(report);
