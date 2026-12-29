/** Local production contact sheets. The capture group checks every image.
 * Here we also project the real brass filet through the recorded eye and
 * sample the ceramic slip, paper and handles under three distinct lights. */
import assert from 'node:assert/strict';
import { matchedCourse } from './read-course.mjs';
import { stillLifeViews } from './still-life-views.mjs';
import { trayViews } from './tray-views.mjs';

const tags=process.argv.slice(2);
assert.equal(tags.length,2);
for(const tag of tags)assert.match(tag,/^[a-z0-9-]+$/);
const courses=[
  ['orchard',stillLifeViews,['day','raking','fire','night'],[
    ['stilllife-branches',300,60,1610,750],
    ['stilllife-slip',596,445,1276,791],
    ['stilllife-base',506,409,1450,1044],
    ['stilllife-lip',560,300,1220,815],
    ['stilllife-paper',396,197,1536,806],
    ['stilllife-mitre',180,180,1625,992],
    ['stilllife-string',324,140,1575,916],
    ['stilllife-key',452,165,1520,1002],
    ['stilllife-heel',486,439,1302,954],
    ['stilllife-splayed',284,195,1556,974],
    ['stilllife-seat',253,388,1674,972],
    ['stilllife-east',270,296,1560,981],
    ['stilllife-guest',330,362,1563,894],
    ['stilllife-milk',566,324,1449,974]
  ]],
  ['trays',trayViews,['day','raking','night'],[
    ['spa-tray',330,182,1570,923],
    ['spa-loop',347,263,1525,819],
    ['spa-fold',360,142,1564,907],
    ['spa-coaster',320,262,1541,970]
  ]]
];
const rows=[];
const show=(a,b)=>a.toFixed(2)+' / '+b.toFixed(2);
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length*.5)];
function brass(frame){
  const contrast=[];
  for(let i=0;i<=64;i++){
    const x=-7.966+.001625*i;
    const ray=d=>frame.atPoint(x,.44,2.925+d);
    const field=(ray(.0345)+ray(.0465))*.5;
    contrast.push(Math.abs(ray(.0405)-field));
  }
  return median(contrast);
}
for(const [series,eyes,lights,checks] of courses){
  const {decoded,pair}=await matchedCourse(tags.map(k=>series+k),eyes,lights);
  assert.equal(decoded.slip.slip,'decoded');
  for(const [id,...rect]of checks)for(const period of lights){
    const key=id+'-'+period;
    const [old,now]=await pair(key);
    const a=old.rect(...rect),b=now.rect(...rect);
    assert(Number.isFinite(b.rms)&&b.sigma>.24&&b.mean>.5&&b.mean<252,key+' has no visible field');
    assert(now.black<1920*1080*.12,key+' black');
    const values={key,mean:show(a.mean,b.mean),sigma:show(a.sigma,b.sigma),edge:show(a.rms,b.rms)};
    if(id==='stilllife-string'){
      const before=brass(old),after=brass(now);
      values.filet=show(before,after);
      // Ten levels of contrast on the 0..255 scale remain well
      // above the bare grain even in the raking-light survey.
      assert(after>10,'Brass line lost in '+period);
    }
    if(id==='stilllife-slip'){
      assert(b.rms>1&&b.sigma>6,key+' has no legible glaze');
      assert(b.mean>28&&b.mean<215,key+' loses the clay midtones');
    }
    rows.push(values);
  }
}
console.table(rows);
