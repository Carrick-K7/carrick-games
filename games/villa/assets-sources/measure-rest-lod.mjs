/** Rebuild only the six suite pieces, retaining production dimensions,
 * upholstery seeds and floor heights. Each part is sampled against its
 * counterpart so an adjacent surface cannot mask a mismatch. */
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {makeSurface,measure} from './surface-gap.mjs';
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false,ws:false},
  appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
try{
 const load=name=>vite.ssrLoadModule('/games/villa/src/villa'+name+'.ts');
 const {VILLA_BEDROOM_LAYOUT:rooms}=await load('BedroomLayout');
 const {footBench}=await load('QuietBench');
 const {upright}=await load('ChairFrame');
 const {occasionalTable}=await load('Tablemaker');
 for(const id of ['master','guest'])for(const piece of ['bench','chair','coffee']){
   const {x,z,width,depth}=rooms[id][piece];
   const seed=Math.sin(9.27*x+18.73*z)*5.3;
   function collect(fine){
     const entries=[];
     const add=(mat,g,label)=>entries.push({mat,g,label});
     if(piece==='bench')footBench(add,id,fine,seed);
     if(piece==='chair')upright(add,id==='guest'?'ladder':'reading',fine,id==='guest'?0:.026,seed);
     // Only the table UV phase varies with serial.
     if(piece==='coffee')occasionalTable((g,m)=>add(m,g,'table'),width,depth,.43,
        id==='guest'?.027:.026,'walnut',fine,0,true);
     return entries;
   }
   const far=collect(false),near=collect(true);
   assert.equal(far.length,near.length);
   assert(far.length>0);
   let samples=0,roomFaces=0,nearFaces=0;
   const peaks=[];
   for(const [i,{mat,g,label}] of far.entries()){
     const other=near[i];
     assert.deepEqual([mat,label],[other.mat,other.label]);
     const a=makeSurface(g),b=makeSurface(other.g);
     const up=measure(a,b),down=measure(b,a);
     samples+=up.samples+down.samples;
     roomFaces+=a.faces.length;nearFaces+=b.faces.length;
     const worst=up.peak>down.peak?up:down;
     peaks.push({i,mat,label,mm:worst.peak*1000,at:worst.at});
     g.dispose();other.g.dispose();
   }
   const byPeak=peaks.sort((a,b)=>b.mm-a.mm);
   const limit=piece==='coffee'?5.2:4.8;
   const worst=byPeak[0];
   assert(worst.mm<=limit,JSON.stringify({id,piece,worst,limit}));
   console.log(JSON.stringify({id,piece,parts:far.length,roomFaces,nearFaces,samples,limit,
      label:worst.label,maxMm:+worst.mm.toFixed(6)}));
 }
}finally{await vite.close()}
