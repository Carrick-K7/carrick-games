/** The basin and the turned drain have separate mesh boundaries.
 * Measure each against its own full-detail counterpart, then check
 * both assembled profiles at the throat (including the chord flats). */
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {Box3,Ray,Vector3} from 'three';
import {makeSurface,measure} from './surface-gap.mjs';

function edges(surface,bounds){
  const out=[];
  for(const {tri:t} of surface.faces){
    const box=new Box3().setFromPoints([t.a,t.b,t.c]);
    if(box.intersectsBox(bounds))out.push({t,box});
  }
  return out;
}
function mating(fired,turned){
  const edge=new Ray(),hit=new Vector3();
  const clip=new Box3().setFromPoints(turned.points);
  const ceramic=edges(fired,clip),metal=edges(turned,new Box3().setFromPoints(fired.points));
  let through=0,pairs=0,witness;
  function cut(from,to,t) {
    edge.origin.copy(from);edge.direction.subVectors(to,from);
    const l=edge.direction.length();edge.direction.multiplyScalar(1/l);
    if(edge.intersectTriangle(t.a,t.b,t.c,false,hit)&&hit.distanceTo(from)<l-1e-6&&hit.distanceTo(from)>1e-6){
      if(!witness)witness=hit.clone().multiplyScalar(1000).toArray();
      through++;
    }
  }
  function against(t,other){
    cut(t.a,t.b,other);cut(t.b,t.c,other);cut(t.c,t.a,other);
  }
  for(const a of ceramic)for(const b of metal)if(a.box.intersectsBox(b.box)){
    pairs++;
    against(a.t,b.t);against(b.t,a.t);
  }
  return {pairs,through,witness};
}

const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false,ws:false},
  appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const {firedBasin,ferrule,basinTrap}=await vite.ssrLoadModule('/games/villa/src/villaBathPorcelain.ts');
  for(const side of ['suite','east']){
    const pieces=[firedBasin,ferrule,basinTrap].map(part=>[false,true].map(fine=>{
      const g=part(side,fine),surface=makeSurface(g);g.dispose();
      return surface;
    }));
    for(const [i,[room,near]] of pieces.entries()){
      const a=measure(room,near),b=measure(near,room);
      const peak=Math.max(a.peak,b.peak);
      const piece=['body','waste','trap'][i];
      console.log(JSON.stringify({side,piece,roomFaces:room.faces.length,nearFaces:near.faces.length,
        samples:a.samples+b.samples,maxMm:+(peak*1000).toFixed(6)}));
      assert(peak<[.0048,.0015,.008][i],piece+' silhouette drift');
    }
    assert.equal(pieces.reduce((sum,[room])=>sum+room.faces.length,0),1280+256);
    for(const i of [0,1]){
      const fit=mating(pieces[0][i],pieces[1][i]);
      console.log(JSON.stringify({side,level:i?'near':'room',...fit}));
      assert(fit.pairs>1000,'The waste is missing or displaced');
      assert.equal(fit.through,0,'Drain intersects bowl');
    }
  }
}finally{await vite.close()}
