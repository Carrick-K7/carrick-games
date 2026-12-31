/** Inspect the parked balcony assembly before the model builder combines its
 * materials. Surface contact is a connectivity check. It cannot establish
 * structural adequacy or rule out every solid overlap. */
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import * as THREE from 'three';
import {makeSurface} from './surface-gap.mjs';

const tolerance=.00001; // metres

// Coplanar clamps and bolts can meet at a face interior. Check both
// vertex projections and actual edge crossings in both directions.
function reaches(from,to){
  const projection=new THREE.Vector3(),edge=new THREE.Vector3(),ray=new THREE.Ray();
  for(const p of from.points){
    if(to.box.distanceToPoint(p)>tolerance)continue;
    for(const {tri} of to.faces){
      if(tri.closestPointToPoint(p,projection).distanceTo(p)<=tolerance)return true;
    }
  }
  for(const {tri} of from.faces){
    for(const [p,q] of [[tri.a,tri.b],[tri.b,tri.c],[tri.c,tri.a]]){
      const length=edge.subVectors(q,p).length();
      ray.set(p,edge.normalize());
      if(!ray.intersectsBox(to.box))continue;
      for(const {tri:t} of to.faces){
        if(ray.intersectTriangle(t.a,t.b,t.c,false,projection)&&projection.distanceTo(p)<=length+tolerance)return true;
      }
    }
  }
  return false;
}

function inspect(mesh){
  const g=mesh.geometry,surface=makeSurface(g);
  assert.equal(g.index,null);
  const n=g.getAttribute('normal'),uv=g.getAttribute('uv');
  const normal=new THREE.Vector3();
  for(const [i,{tri}] of surface.faces.entries()){
    const k=3*i;
    assert(tri.getArea()>1e-13,'Collapsed triangle');
    for(let t=k;t<k+3;t++)assert(Math.abs(normal.fromBufferAttribute(n,t).length()-1)<1e-4,'Bad normal');
    const det=(uv.getX(k+1)-uv.getX(k))*(uv.getY(k+2)-uv.getY(k))-
      (uv.getX(k+2)-uv.getX(k))*(uv.getY(k+1)-uv.getY(k));
    assert(Math.abs(det)>1e-15,'Collapsed surface chart');
  }
  return {...surface,box:new THREE.Box3().setFromObject(mesh),adjacent:[]};
}

function survey(parts){
  const pieces=parts.map(inspect);
  let links=0;
  for(const [i,a] of pieces.entries()){
    const box=a.box.clone().expandByScalar(tolerance);
    for(let j=0;j<i;j++){
      const b=pieces[j];
      if(!box.intersectsBox(b.box))continue;
      if(reaches(a,b)||reaches(b,a)){
        a.adjacent.push(b);b.adjacent.push(a);links++;
      }
    }
  }
  // The track carries the leaf. The receiver bears on the jamb.
  // The low fin is bedded separately, with running clearance above.
  const groups={},visited=new Set();
  for(const [name,p,d] of [
    ['track',[0,3.01,.40],[0,0,-1]],
    ['receiver',[1.18,1.04,.40],[0,0,-1]],
    ['guide',[-1.397,.012,.40],[0,0,-1]]
  ]){
    const hit=new THREE.Raycaster(new THREE.Vector3(...p),new THREE.Vector3(...d),0,.5).intersectObjects(parts,false)[0];
    assert(hit,'Missing '+name);
    const group=new Set([pieces[parts.indexOf(hit.object)]]);
    for(const piece of group){
      assert(!visited.has(piece),'Unexpected contact at '+name);
      visited.add(piece);
      for(const neighbour of piece.adjacent)group.add(neighbour);
    }
    groups[name]=group.size;
  }
  assert.equal(visited.size,parts.length,'Detached fitting');
  console.log({groups,links,parts:parts.length,triangles:pieces.reduce((n,p)=>n+p.faces.length,0)});
}

const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false,ws:false},
  appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
const parts=[];
const materials={metal:new THREE.MeshStandardMaterial(),glass:new THREE.MeshStandardMaterial(),
  gasket:new THREE.MeshStandardMaterial()};
try{
  const load=k=>vite.ssrLoadModule('/games/villa/src/villa'+k+'.ts');
  const {VillaModelBuilder}=await load('Model');
  const {hangLoggia}=await load('BalconyDoor');
  const {VILLA_OPENING_SCHEDULE,STOREY}=await load('World');
  const opening=VILLA_OPENING_SCHEDULE.find(s=>s.door&&s.axis==='x'&&s.fixed===9&&s.base===STOREY);
  const sink={collect(m,g){parts.push(new THREE.Mesh(g,m));return true;},finish(){}};
  const bay=new VillaModelBuilder(new THREE.Scene(),'loggia',sink);
  hangLoggia(bay,opening.to-opening.from,VILLA_OPENING_SCHEDULE.indexOf(opening)*1013+17,materials);
  bay.finish();
  survey(parts);
}finally{
  parts.forEach(p=>p.geometry.dispose());
  for(const m of Object.values(materials))m.dispose();
  await vite.close();
}
