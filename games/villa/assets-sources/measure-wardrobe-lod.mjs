/** Bidirectional distance on the actual indexed, material-merged stock.
 * Samples include referenced vertices, triangle centroids and edge midpoints.
 * The result is a sampled maximum, not a continuous Hausdorff bound.
 * Rigid doors share one template. Their 49 swept poses are tested separately. */
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {Group,Matrix4,Raycaster,Vector3} from 'three';
import {makeSurface,measure} from './surface-gap.mjs';

function contact(root,w){
  const pieces=root.children.filter(o=>o.isMesh&&!o.isInstancedMesh);
  const cloth=pieces.filter(o=>o.material.userData.fittedCloth);
  const timber=pieces.filter(o=>o.material.userData.villaInteriorFinish==='oak');
  const pitch=w.width/(w.bays*w.doorsPerBay);
  const gaps=[];
  for(let i=0;i<10;i++)for(const sign of [-1,1]){
    if(i===9&&sign>0)continue; // trousers hang by clips
    const yaw=sign*(.54+(i%3)*.075);
    const pose=new Matrix4().makeRotationY(yaw).setPosition(
      w.x-w.width/2+(i+.5)*pitch+sign*.043,w.y+1.905,w.z+(sign<0?.157:-.136));
    for(const side of [-1,1])for(let off=60;off<=140;off+=5){
      const origin=new Vector3(side*off*.001,.055,0).applyMatrix4(pose);
      const ray=new Raycaster(origin,new Vector3(0,-1,0),0,.13);
      const face=ray.intersectObjects(cloth,false)[0],bearer=ray.intersectObjects(timber,false)[0];
      assert(face&&bearer,'Missing cloth or shoulder in case '+(i+1));
      const gap=face.point.y-bearer.point.y;
      assert(gap>.0002&&gap<.0024,JSON.stringify({i,sign,side,off,gap}));
      gaps.push(gap*1e3);
    }
  }
  assert.equal(gaps.length,19*34);
  return {pairs:gaps.length,low:Math.min(...gaps),high:Math.max(...gaps)};
}

const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false,ws:false},
  appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const load=name=>vite.ssrLoadModule('/games/villa/src/'+name+'.ts');
  const {createVillaWardrobe,VILLA_MASTER_WARDROBE:w}=await load('villaWardrobe');
  const {VillaCloseStock}=await load('villaCloseStock');
  const scene=new Group(),stock=new VillaCloseStock();
  const {root}=createVillaWardrobe(scene,stock);
  stock.finish();scene.updateMatrixWorld(true);
  const stats=[],room=contact(root,w);
  stock.withFine(variants=>{
    console.log(JSON.stringify({room,fine:contact(root,w)}));
    for(const [i,{mesh,distant,near,deviation}] of variants.entries()){
      const a=makeSurface(distant),b=makeSurface(near);
      const up=measure(a,b),down=measure(b,a);
      const worst=up.peak>down.peak?up:down;
      const entry={i,part:mesh.isInstancedMesh?'leaf':'case',colour:mesh.material.color.getHexString(),
        samples:up.samples+down.samples,room:a.faces.length,fine:b.faces.length,
        limit:deviation*1e3,toFine:+(1e3*up.peak).toFixed(6),toRoom:+(1e3*down.peak).toFixed(6)};
      assert(deviation<=.0038&&worst.peak<=deviation,JSON.stringify({...entry,at:worst.at}));
      stats.push(entry);
    }
  });
  assert.equal(stats.filter(s=>s.part==='case').length,8);
  assert.equal(stats.filter(s=>s.part==='leaf').length,3);
  console.table(stats);
  console.log(JSON.stringify({samples:stats.reduce((s,r)=>s+r.samples,0),
    farToFine:Math.max(...stats.map(s=>s.toFine)),fineToFar:Math.max(...stats.map(s=>s.toRoom))}));
}finally{await vite.close()}
