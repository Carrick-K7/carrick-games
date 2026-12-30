/** Slab cut, the two groups of objects and their material separation. */
import assert from 'node:assert/strict';
import {matchedCourse} from './read-course.mjs';
import {dressingViews} from './dressing-views.mjs';

// View side of each band. The 2.7 mm offset is outside the
// solid brass. Compare against the same radial at 9.5 mm.
function ringFalloff(image){
  const plate=[-22.3-1.12,4.434,.59+.07];
  const eye=dressingViews['bureau-chain'].position;
  return [[.158,.012,.022],[.188,-.034,.015]].map(([dx,dz,r])=>{
    const x=plate[0]+dx,z=plate[2]+dz;
    const front=Math.atan2(eye[2]-z,eye[0]-x);
    let near=0,far=0;
    for(let i=-6;i<=6;i++){
      const angle=front+i*.082;
      const sample=length=>image.atPoint(x+length*Math.cos(angle),plate[1],z+length*Math.sin(angle));
      near+=sample(r+.0027);
      far+=sample(r+.0095);
    }
    return (far-near)/13;
  });
}

const tags=process.argv.slice(2);
assert.equal(tags.length,2);
const lights=['morning','day','raking','night'];
const {pair}=await matchedCourse(tags.map(k=>'powder'+k),dressingViews,lights);
const rows=[];
const compare=(a,b)=>a.toFixed(2)+' / '+b.toFixed(2);
for(const name of Object.keys(dressingViews)){
  let relief=0;
  for(const time of lights){
    const key=name+'-'+time;
    const [a,z]=await pair(key);
    const x=a.rect(387,180,1533,900),y=z.rect(387,180,1533,900);
    assert(y.mean>2&&y.mean<248&&y.sigma>.38&&y.rms>.11,key+' lost modelling');
    assert(z.black<.08*1920*1080,key+' unexpected shadow');
    if(name==='bureau-scent'){
      // Two fixed patches on the same front face, below the brass band
      // and below the liquid line. Compare warmth in the delivered PNG.
      const empty=z.rect(866,546,1010,602);
      const filled=z.rect(866,710,1010,834);
      const warmth=({rgb:[r,,b]})=>(r-b)/Math.max(1,r+b);
      const [r,g,b]=filled.rgb;
      const gain=warmth(filled)-warmth(empty);
      assert(r>g&&g>b&&gain>.16,key+' amber not visible below the meniscus');
      console.log(key,'amber minus clear',gain.toFixed(3),'RGB',filled.rgb.map(Math.round));
    }
    if(name==='bureau-chain'){
      const delta=ringFalloff(z);
      assert(delta.every(d=>d>17&&d<84),key+' missing or over-dark contact');
      console.log(key,'edge-to-liner contrast',delta.map(v=>v.toFixed(2)));
    }
    relief+=y.sigma;
    rows.push({key,mean:compare(x.mean,y.mean),sigma:compare(x.sigma,y.sigma),rms:compare(x.rms,y.rms)});
  }
  if(['bureau-scent','bureau-hair','bureau-teeth','bureau-cream','bureau-rouge'].includes(name))
    assert(relief/4>2,name+' lost an edge');
}
console.table(rows);
