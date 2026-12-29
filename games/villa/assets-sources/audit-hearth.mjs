/** Compare manufactured surfaces in the same eye, aperture and clock.
 * Use audit-atelier for the full frames and this test for local behaviour. */
import assert from 'node:assert/strict';
import {matchedCourse} from './read-course.mjs';
import {fireworkViews} from './firework-views.mjs';
import {firework,store} from './atelier-cameras.mjs';

const [before,after]=process.argv.slice(2);
const report=[];
const lit=['day','raking','fire','night'];
const cold=['main','lower','ash','grate','back','floor','end','bark','arch','near','join','salon'];
const specs=[
  ['firework',firework,lit,{
    main:[444,322,1496,914],salon:[610,380,1300,850],
    brick:[300,185,1610,865],arch:[346,190,1482,776],
    lower:[365,398,1525,901],grate:[225,378,1660,905],
    bark:[422,226,1452,748],ash:[334,286,1385,782],
  }],
  ['store',store,lit,{
    rings:[694,60,1306,446],basket:[400,240,1400,920],pair:[953,493,1231,875],
  }],
  ['stove',cold.map(s=>'fired-'+s),['fire','cold'],{
    lower:[476,420,1472,828],back:[572,350,1350,739],
    grate:[426,222,1352,754],ash:[432,375,1449,791],
  }],
];
const f=x=>+x.toFixed(2);
for(const [group,ids,periods,boxes] of specs){
  const views=Object.fromEntries(ids.map(id=>[id,fireworkViews[id]]));
  const {pair,decoded}=await matchedCourse([group+before,group+after],views,periods);
  assert.deepEqual(decoded.embers,{relief:'decoded',shade:'decoded'});
  assert.deepEqual(decoded.seatShadows,{shade:'decoded'});
  for(const [id,bounds] of Object.entries(boxes)){
    const region={};
    for(const setting of periods){
      const key='fired-'+id+'-'+setting;
      const [u,v]=await pair(key);
      const a=u.rect(...bounds),b=v.rect(...bounds);
      region[setting]=b;
      report.push({group,key,mean:[f(a.mean),f(b.mean)].join('/'),
        sigma:[f(a.sigma),f(b.sigma)].join('/'),rms:[f(a.rms),f(b.rms)].join('/'),black:[u.black,v.black].join('/')});
      assert(b.sigma>1&&b.mean>3&&b.mean<248,key+' is empty, black or clipped');
      if(group==='firework'&&id==='salon')assert(Math.abs(a.mean-b.mean)<12,key+' displaced ambient lighting');
      if(group==='store'&&id==='rings'&&setting==='day')assert(b.rms>2,'Missing annual rings');
    }
    if(group==='stove'){
      assert(region.fire.mean>region.cold.mean+6,id+' did not react to the fire switch');
      if(id==='lower')assert(region.fire.mean>region.cold.mean+35,'Fire did not reach the logs');
    }
  }
}
console.table(report);
