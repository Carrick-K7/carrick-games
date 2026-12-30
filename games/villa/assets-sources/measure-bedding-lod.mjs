/** Offline, bidirectional geometric check for the beds and bedside cabinets.
 * Measure to triangle interiors, not to the nearest vertex. The
 * unchanging quilt, facing and throw use the same indices and charts
 * (checked in villaFurnitureAtelier.test.ts). World units
 * are metres. The sample maximum is not a continuous Hausdorff bound. */
import assert from 'node:assert/strict';
import { makeSurface, measure } from './surface-gap.mjs';
import { createServer } from 'vite';

const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false,ws:false},
  appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const load=name=>vite.ssrLoadModule('/games/villa/src/'+name+'.ts');
  const {pillowCover,coverCord,tuckedFlap}=await load('villaPillowCasing');
  const {deepMattress}=await load('villaDeepMattress');
  const {VILLA_BEDS}=await load('villaSeating');
  const {BOWER_DEVIATION}=await load('villaBowerStock');
  const peaks=[];
  const checks=[];
  for(const {id,width:w,pillowWidth:span} of VILLA_BEDS){
    const guest=id==='bed-guest';
    const fabric=fine=>{
      const casing=pillowCover(span,guest,fine);
      return {pillow:casing.piece,cord:coverCord(casing,fine),flap:tuckedFlap(casing,span),
        ticking:deepMattress(w,guest,fine)};
    };
    const far=fabric(false),near=fabric(true);
    for(const label of Object.keys(near)){
      const a=makeSurface(far[label]),b=makeSurface(near[label]);
      const up=measure(a,b),down=measure(b,a);
      const mm=d=>Number((d*1000).toFixed(5));
      const peak=Math.max(up.peak,down.peak);
      checks.push({room:guest?'guest':'master',label,n:up.samples+down.samples,
        toFineMm:mm(up.peak),toRegularMm:mm(down.peak)});
      peaks.push(peak);
      if(peak>=BOWER_DEVIATION || process.env.DUVET_STUDY)
        console.info(label,up.peak>=down.peak?up.at:down.at);
      near[label].dispose();far[label].dispose();
    }
  }
  console.table(checks);
  assert.equal(peaks.length,8);
  assert(peaks.every(x=>x<BOWER_DEVIATION),'Exceeds bed assembly switch distance');

  // Keep the mating pieces separate when measuring distance. A missing
  // bead should not pass just because the adjacent drawer is close.
  const {bedsidePair}=await load('villaBedside');
  const {flutedGlass}=await load('villaBedsideCrystal');
  const summary=[];
  for(const room of ['master','guest']){
    function collect(fine){
      const parts=[];
      bedsidePair(room,fine,(tone,g,label)=>parts.push({id:tone+'/'+label,g}));
      parts.push({id:'glass',g:flutedGlass(fine)});
      return parts;
    }
    const distant=collect(false),near=collect(true);
    assert.deepEqual(distant.map(x=>x.id),near.map(x=>x.id));
    const worst={room,pieces:near.length,samples:0,far:0,fine:0,mm:0,piece:''};
    for(const [i,part]of near.entries()){
      const a=makeSurface(distant[i].g),b=makeSurface(part.g);
      const up=measure(a,b),down=measure(b,a);
      const peak=Math.max(up.peak,down.peak);
      worst.samples+=up.samples+down.samples;
      worst.far+=a.faces.length;
      worst.fine+=b.faces.length;
      if(worst.mm<peak*1000){worst.mm=peak*1000;worst.piece=part.id;}
      assert(peak<BOWER_DEVIATION,room+' '+i+' '+part.id+' exceeds switch distance');
      part.g.dispose();
      distant[i].g.dispose();
    }
    worst.mm=Number(worst.mm.toFixed(6));
    assert(worst.pieces>50 && worst.fine>worst.far && worst.piece);
    summary.push(worst);
  }
  console.table(summary);
}finally{await vite.close()}
