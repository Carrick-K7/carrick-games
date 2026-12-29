/** Production pairs in the intact rooms. Read a cross-grain pin and a
 * ladder-back lock by their dimensions and positions in the installed
 * model. The reference can retain the same eye without a visible peg. */
import assert from 'node:assert/strict';
import {matchedCourse} from './read-course.mjs';
import {chairViews} from './chair-views.mjs';

const tags=process.argv.slice(2);
assert.equal(tags.length,2);
const periods=['day','raking','night'];
const {pair}=await matchedCourse(tags.map(k=>'joinery'+k),chairViews,periods);
const median=(a)=>a.sort((l,r)=>l-r)[a.length>>1];
const compare=(a,b)=>a.toFixed(2)+' / '+b.toFixed(2);

function contrast(id,frame){
  const front=id==='pins';
  const point=front?(u,v,centre)=>frame.atPoint(-9.33-(centre?.2466:.245),.385+v,-1.939+u):
    (u,v,centre)=>frame.atPoint(-8.2+.221+.332*.053+u,3.6+.774+v,-16.2+.218+.332*.110+(centre?.023:.019));
  const inner=[],outer=[];
  for(let k=0;k<36;k++){
    const a=k*Math.PI/18,u=Math.sin(a),v=Math.cos(a);
    inner.push(point(.0025*u,.0025*v,true));
    outer.push(point(.0095*u,.0095*v,false));
  }
  return Math.abs(median(inner)-median(outer));
}
const table=[];
for(const id of ['dining','crest','sight','edge','pins','foot','undercut','stool','tread',
  'ladder','tenon','splat','writer','reading','arm','seam','return']){
  for(const light of periods){
    const key='joinery-'+id+'-'+light;
    const [old,now]=await pair(key);
    const a=old.rect(428,153,1492,932),b=now.rect(428,153,1492,932);
    assert(b.mean>1&&b.mean<250&&b.sigma>.38&&b.rms>.16,key+' lost form');
    assert(now.black<1920*1080*.12,key+' lost exposure');
    const row={key,mean:compare(a.mean,b.mean),sigma:compare(a.sigma,b.sigma),edge:compare(a.rms,b.rms)};
    if(id==='pins'||id==='tenon'){
      const before=contrast(id,old),after=contrast(id,now);
      row.pin=compare(before,after);
      assert(after>2.5,key+' lost cross-grain pin');
    }
    table.push(row);
  }
}
console.table(table);
