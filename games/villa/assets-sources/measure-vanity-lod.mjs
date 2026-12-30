/** The tabletop and each item on it have two matching dies. Measure
 * independently so a neighbouring object cannot hide a missing edge. */
import assert from 'node:assert/strict';
import { makeSurface, measure } from './surface-gap.mjs';
import { createServer } from 'vite';

const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false,ws:false},
  appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const load=name=>vite.ssrLoadModule('/games/villa/src/'+name+'.ts');
  const {VILLA_MASTER_VANITY:v}=await load('villaBedroomLayout');
  const {dressingSet,stoneApron}=await load('villaVanityObjects');
  const material=Object.fromEntries(['brass','porcelain','crystal','rose','charcoal','shadowOak'].map(k=>[k,k]));
  function collect(fine){
    const pieces=[];
    let local=null;
    const record={
      at(x,y,z,angle,fn){
        assert.equal(local,null);local=[x,y,z,angle];
        try{fn()}finally{local=null}
      },
      geometry(g,id,position,rotation){
        // Each rigid transform is the same in both profiles, so make
        // the nearest-point measurement in local coordinates.
        pieces.push({g,id,position,rotation,local});
      }
    };
    record.geometry(stoneApron(v.width,v.depth,fine),'stone');
    dressingSet(record,v.width,material,fine);
    return pieces;
  }
  const far=collect(false),near=collect(true);
  const inventory=d=>d.map(({g,...x})=>x);
  assert.deepEqual(inventory(far),inventory(near));
  assert.equal(near.length,77);
  const stats=[];
  for(const [i,part]of near.entries()){
    const a=makeSurface(far[i].g),b=makeSurface(part.g);
    const up=measure(a,b),down=measure(b,a);
    const worst=up.peak>down.peak?up:down;
    stats.push({i,id:part.id,n:up.samples+down.samples,a:a.faces.length,b:b.faces.length,
      mm:+(worst.peak*1000).toFixed(6)});
    assert(worst.peak<.0036,
      'Over the 3.6 mm room threshold at part '+i+' '+part.id+' '+JSON.stringify(worst.at));
    part.g.dispose();far[i].g.dispose();
  }
  const byFinish=new Map();
  for(const item of stats)
    if(!byFinish.has(item.id)||byFinish.get(item.id).mm<item.mm)byFinish.set(item.id,item);
  assert.equal(byFinish.size,7);
  console.table([...byFinish.values()].sort((a,b)=>b.mm-a.mm));
  const total=k=>stats.reduce((s,x)=>s+x[k],0);
  console.log({pieces:near.length,samples:total('n'),regular:total('a'),close:total('b')});
}finally{await vite.close()}
