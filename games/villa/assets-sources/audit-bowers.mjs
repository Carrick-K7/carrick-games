/** Check readable relief across seven actual channels in both bedrooms.
 * All sample points are registered to the room's original camera. */
import assert from 'node:assert/strict';
import {matchedCourse} from './read-course.mjs';
import {bowerViews} from './bower-views.mjs';

const tags=process.argv.slice(2);
assert.equal(tags.length,2);
const light=['morning','day','night','unlit'];
const {pair}=await matchedCourse(tags.map(k=>'bower'+k),bowerViews,light);
const rows=[];
const median=s=>s.sort((a,b)=>a-b)[Math.floor(s.length/2)];
for(const id of ['sage','flax']){
  const main=id==='sage',dir=main?-1:1;
  const dx=main?-18.3:-21.3,dz=main?2.1:-11.1;
  const width=2*((main?1.275:1.05)+.089)/7;
  const profile=frame=>{
    const path=[];
    for(let i=0;i<13;i++){
      // Read the crowns at front depth, not the same screen spacing
      // as the fine dividing seam 72 mm deeper in the headboard.
      const x=(i*.5-3)*width, z=i%2?1.797:1.725;
      const arr=[];
      for(let j=-12;j<=12;j++)arr.push(frame.atPoint(dx+dir*x,3.6+1.381+j*.003,dz+dir*z));
      path.push(median(arr));
    }
    const differences=Array.from({length:6},(_,j)=>Math.abs((path[j*2]+path[j*2+2])/2-path[j*2+1]));
    return {count:differences.filter(v=>v>1.5).length,lift:median(differences)};
  };
  for(const point of ['suite','foot','cover','rest','cornice','arc','tuck','wire','key','shoe','slats']){
    const mean={};
    for(const time of light){
      const key='bower-'+id+'-'+point+'-'+time;
      const [before,after]=await pair(key);
      const a=before.rect(416,115,1504,965),b=after.rect(416,115,1504,965);
      assert(b.mean>1&&b.mean<248&&b.sigma>.42&&b.rms>.14,key+' missing depth');
      assert(after.black<1920*1080*.12,key+' missing exposure');
      const compare=(from,to)=>from.toFixed(2)+' / '+to.toFixed(2);
      const row={key,mean:compare(a.mean,b.mean),sigma:compare(a.sigma,b.sigma),edge:compare(a.rms,b.rms)};
      if(point==='cover'){
        const prior=profile(before),now=profile(after);
        row.contrast=compare(prior.lift,now.lift);
        row.divisions=now.count;
        if(time!=='unlit')assert(now.count>=5,key+' lost pleats');
      }
      mean[time]=b.mean;
      rows.push(row);
    }
    if(point==='suite'||point==='cover')assert(mean.night>mean.unlit+1,id+' '+point+' bedside light');
  }
}
console.table(rows);
