import assert from 'node:assert/strict';
import {matchedCourse} from './read-course.mjs';
import {liningViews} from './lining-views.mjs';

const {pair,decoded}=await matchedCourse(process.argv.slice(2),liningViews);
assert.deepEqual(decoded.celadon,{grain:'decoded',relief:'decoded'});

function compare(a,b,key,project){
  // Project from physical coordinates to the body of the switch and
  // the pierced bronze, staying clear of each rolled edge and socket.
  const contrast=image=>{
    let face=0,ring=0,count=0;
    for(const sign of [-1,1])for(let i=0;i<19;i++)for(let j=0;j<17;j++){
      const v=(.006+i*.00057)*sign;
      for(const dir of [-1,1]){
        face+=image.atPoint(...project(dir*(.002+j*.0008),v,.0106-.07*v));
        ring+=image.atPoint(...project(dir*(.032+j*.00034),v,.00545));
        count++;
      }
    }
    return (face-ring)/count;
  };
  assert(contrast(b)>65 && contrast(b)>contrast(a)+23,key+' plate lost contrast');
  assert(b.black===0,'Pure black samples at '+key);
  console.log(key,'porcelain minus bronze',...[a,b].map(v=>contrast(v).toFixed(2)),b.black);
}
for(const hour of ['day','raking','night']){
  const [a,b]=await pair('jade-seam-'+hour);
  // Fourth course from the floor, level with the real intersection
  // between the fifth and the fourth course. Stay left of the corner.
  const joint=(frame,z)=>{
    let sum=0;
    for(let i=0;i<120;i++)sum+=frame.atPoint(11.36+i*.00083,5.249,z);
    return sum/120;
  };
  const was=joint(a,-8.879),filled=joint(b,-8.87345);
  assert(filled>was+26 && filled<was+59,'Joint shadow depth at '+hour);
  console.log('grout',hour,was.toFixed(2),filled.toFixed(2));
  for(const region of [[140,90,930,371],[119,634,876,931]]){
    const before=a.rect(...region),after=b.rect(...region);
    assert(after.rms>.17&&after.rms<.83&&after.rms>before.rms*2,'Slip frequencies at '+hour);
    assert(Math.abs(after.mean-before.mean)<14,'Tile tone changed');
    assert(!b.black,'Pure black in ceramic shoulder');
    console.log('slip',hour,region[1],...[a,b].map(v=>Object.values(v.rect(...region)).map(x=>x.toFixed(2)).join('/')),b.black);
  }
  for(const [camera,project] of [
    ['switch-lounge',(x,y,z)=>[-1.77-x,1.275+y,8.89-z]],
    ['switch-bed',(x,y,z)=>[-4.11-z,4.73+y,4.05+x]],
    ['switch-tea',(x,y,z)=>[-14.73-x,1.13+y,-9.11-z]],
    ['switch-east',(x,y,z)=>[23.23+x,4.73+y,-8.89+z]],
  ]){
    const key=camera+'-'+hour;
    const [x,y]=await pair(key);
    compare(x,y,key,project);
  }
}
for(const key of ['jade-wall-day','jade-bath-night','jade-shine-day','dado-turn-day','dado-edge-day','dado-edge-raking','dado-edge-night','dado-lounge-raking','dado-piping-day','dado-bed-night']){
  const [a,b]=await pair(key);
  assert(b.black<=a.black,'New black samples at '+key);
  assert(Math.abs(a.rect(0,0,1920,1080).mean-b.rect(0,0,1920,1080).mean)<4,key+' room exposure');
  console.log(key,'black',a.black,b.black,'frame',...[a,b].map(v=>Object.values(v.rect(0,0,1920,1080)).map(x=>x.toFixed(2)).join('/')));
}
