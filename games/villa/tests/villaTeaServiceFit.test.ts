import * as THREE from 'three';
import {afterAll,describe,expect,it,vi} from 'vitest';
import { beforeFurnishedScene } from './villaFurnishedScene.js';
import {furnishVilla} from '../src/villaFurnishings.js';
import {TEA_TABLE as table,TEA_POUR_SECONDS,TEA_DRINK_SECONDS,VILLA_TEA_ROOM_HOTSPOTS,type TeaRoomPhase} from '../src/villaTeaRoom.js';

const scene=new THREE.Group(), fixed:THREE.Mesh[]=[];
// Keep exact authored triangles from the relevant little part of the all-house material batches;
// don't raycast unrelated bedrooms, vehicles and woodwork for every millimetre-scale probe.
function nearTableMeshes(meshes:THREE.Mesh[],bounds:THREE.Box3){
  const out:THREE.Mesh[]=[],a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),tri=new THREE.Box3();
  for(const m of meshes){const pos=m.geometry.getAttribute('position'),ix=m.geometry.index,xyz:number[]=[];
    for(let i=0,n=ix?.count??pos.count;i<n;i+=3){a.fromBufferAttribute(pos,ix?ix.getX(i):i).applyMatrix4(m.matrixWorld);b.fromBufferAttribute(pos,ix?ix.getX(i+1):i+1).applyMatrix4(m.matrixWorld);c.fromBufferAttribute(pos,ix?ix.getX(i+2):i+2).applyMatrix4(m.matrixWorld);tri.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);if(bounds.intersectsBox(tri))xyz.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);}
    if(xyz.length){const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));out.push(new THREE.Mesh(geom,m.material));}
  }return out;
}
let f:ReturnType<typeof furnishVilla>;
type Mesh=THREE.Mesh<THREE.BufferGeometry>;
const piece=(name:string)=>scene.getObjectByName('tea-room/'+name) as Mesh;
const point=new THREE.Vector3(),relative=new THREE.Matrix4(),ray=new THREE.Raycaster(),up=new THREE.Vector3(0,1,0),down=new THREE.Vector3(0,-1,0);
const update=(phase:TeaRoomPhase,elapsed:number,visitor=VILLA_TEA_ROOM_HOTSPOTS[1] as {x:number;y:number;z:number;eyeHeight?:number})=>{
  f.update(20+elapsed,{evening:false,fireplace:false,gaming:false,fedUntil:0,teaRoom:{phase,elapsed,leaf:'wuyi-dahongpao'}},visitor);scene.updateMatrixWorld(true);
};
beforeFurnishedScene('TeaServiceFit', ()=>{const ink=new Proxy({},{get:()=>()=>{},set:()=>true});vi.stubGlobal('document',{createElement:()=>({getContext:()=>ink})});try{f=furnishVilla(scene);}finally{vi.unstubAllGlobals();}scene.traverse(o=>{if(o instanceof THREE.Mesh&&o.name==='Batched villa details')fixed.push(o);});update('idle',0);});
afterAll(()=>{const G=new Set<THREE.BufferGeometry>(),M=new Set<THREE.Material>(),T=new Set<THREE.Texture>();scene.traverse(o=>{if(o instanceof THREE.Mesh){G.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])M.add(m);}});G.forEach(g=>g.dispose());M.forEach(m=>{for(const t of Object.values(m))if(t instanceof THREE.Texture)T.add(t);m.dispose();});T.forEach(t=>t.dispose());});

// Independent section of the actual turned porcelain. A skirt INSIDE the open mouth isn't
// a penetration; only matter within the closed ceramic wall counts. Polygon correction accounts
// for a turned body's flat facets, including lands between two rim vertices.
function section(mesh:Mesh){const p=mesh.geometry.getAttribute('position'),profile:{r:number;y:number}[]=[],around=new Set<number>();for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);if(Math.abs(z)<1e-7&&x>=0){const a=profile.at(-1);if(!a||Math.abs(a.r-x)>1e-7||Math.abs(a.y-y)>1e-7)profile.push({r:x,y});}if(Math.hypot(x,z)>.001)around.add(Math.round((((Math.atan2(z,x)%(Math.PI*2))+Math.PI*2)%(Math.PI*2))*1e5));}
  // Only the regular azimuths on the actual shell; discard any near-2π floating duplicate.
  around.delete(Math.round(2*Math.PI*1e5));return {profile,half:Math.PI/around.size};}
function depth(q:THREE.Vector3,body:ReturnType<typeof section>){const {profile,half}=body,angle=Math.atan2(q.z,q.x),r=Math.hypot(q.x,q.z)*Math.cos(angle-(Math.floor(angle/(2*half))+.5)*2*half)/Math.cos(half);let inside=false,best=Infinity;for(let i=0,j=profile.length-1;i<profile.length;j=i++){
  const a=profile[j]!,b=profile[i]!,dr=b.r-a.r,dy=b.y-a.y;if((a.y>q.y)!==(b.y>q.y)&&r<a.r+(q.y-a.y)*dr/dy)inside=!inside;
  const t=Math.max(0,Math.min(1,((r-a.r)*dr+(q.y-a.y)*dy)/(dr*dr+dy*dy||1)));best=Math.min(best,(r-a.r-t*dr)**2+(q.y-a.y-t*dy)**2);
}return inside?Math.sqrt(best):0;}
function probePoints(mesh:Mesh){const g=mesh.geometry,p=g.getAttribute('position'),ix=g.index!,out:THREE.Vector3[]=[],a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();for(let i=0;i<p.count;i++)out.push(new THREE.Vector3().fromBufferAttribute(p,i));for(let i=0;i<ix.count;i+=3){a.fromBufferAttribute(p,ix.getX(i));b.fromBufferAttribute(p,ix.getX(i+1));c.fromBufferAttribute(p,ix.getX(i+2));out.push(a.clone().add(b).add(c).divideScalar(3));}return out;}

describe('real contact paths of the tea-room service',()=>{
  it('rests the parked lid ON its saucer without burying its brim in the ceramic',()=>{
    update('idle',0);const lid=piece('gaiwan-lid'),origin=new THREE.Vector3();lid.getWorldPosition(origin);
    const nearby=nearTableMeshes(fixed,new THREE.Box3(origin.clone().add(new THREE.Vector3(-.13,-.06,-.13)),origin.clone().add(new THREE.Vector3(.13,.06,.13))));let support=Infinity,probes=0;
    for(let j=0;j<20;j++)for(const r of [.061,.075,.083,.086,.089,.0904,.0915]){
      const a=j*Math.PI/10,x=origin.x+r*Math.cos(a),z=origin.z+r*Math.sin(a);
      ray.set(point.set(x,table.trayTop+.09,z),down);ray.far=.11;const foot=ray.intersectObjects(nearby,false)[0];
      ray.set(point.set(x,table.trayTop-.012,z),up);ray.far=.19;const underside=ray.intersectObject(lid,false)[0];if(!foot||!underside)continue;
      const gap=underside.point.y-foot.point.y;support=Math.min(support,gap);probes++;
    }
    nearby.forEach(m=>m.geometry.dispose());expect(probes).toBeGreaterThan(90);expect(support,'minimum clearance from the real upper dish to the underside, m').toBeGreaterThan(-.0004);expect(support).toBeLessThan(.00065);
  });
  it('keeps the lid out of the actual gaiwan wall throughout covering, pouring and uncovering',()=>{
    const bowl=piece('gaiwan'),lid=piece('gaiwan-lid'),shell=section(bowl),cap=section(lid),a=probePoints(lid),b=probePoints(bowl);let worst=0,witness='';
    for(const [phase,duration,frames] of [['steeping',3.05,65],['pouring',TEA_POUR_SECONDS,77],['drinking',TEA_DRINK_SECONDS,48]] as const)for(let i=0;i<=frames;i++){
      const e=duration*i/frames;update(phase,e);
      for(const [from,to,points,solid] of [[lid,bowl,a,shell],[bowl,lid,b,cap]] as const){relative.copy(to.matrixWorld).invert().multiply(from.matrixWorld);
        for(const s of points){point.copy(s).applyMatrix4(relative);if(point.y<-.009||point.y>.07||Math.hypot(point.x,point.z)>.105)continue;
          const d=depth(point,solid)*to.scale.x;if(d>worst){worst=d;witness=`${phase} ${e.toFixed(3)}s ${from.name} into ${to.name}`;}}
      }
    }
    expect(worst,`penetration in metres at ${witness}`).toBeLessThan(.00055);
  });
  it('keeps the outgoing wet ribbon clear of the lid and pours into the open tasting cup, never through either ceramic shell',()=>{
    const lid=piece('gaiwan-lid'),bowl=piece('gaiwan'),cup=piece('tasting-cup'),jet=piece('stream');
    const cap=section(lid),receptacle=section(cup),pot=section(bowl);let lidOverlap=0,atMouth=0,bowlOverlap=0,cupOverlap=0,witness='';
    const toLid=new THREE.Matrix4(),toCup=new THREE.Matrix4(),toBowl=new THREE.Matrix4(),targets:[[Mesh,THREE.Matrix4],[Mesh,THREE.Matrix4],[Mesh,THREE.Matrix4]]=[[lid,toLid],[cup,toCup],[bowl,toBowl]];
    for(let i=0;i<75;i++){
      update('pouring',.59+i*.016);if(!jet.visible)continue;
      for(const [target,m]of targets)m.copy(target.matrixWorld).invert().multiply(jet.matrixWorld);
      const g=jet.geometry,ix=g.index!,p=g.getAttribute('position'),seen=new Set<number>();
      for(let j=0;j<g.drawRange.count;j++)seen.add(ix.getX(j));
      for(const k of seen){
        point.fromBufferAttribute(p,k).applyMatrix4(toLid);if(Math.hypot(point.x,point.z)<.105&&point.y>-.012&&point.y<.06)lidOverlap=Math.max(lidOverlap,depth(point,cap));
        point.fromBufferAttribute(p,k).applyMatrix4(toCup);if(Math.hypot(point.x,point.z)<.052&&point.y<.062){cupOverlap=Math.max(cupOverlap,depth(point,receptacle)*cup.scale.x);atMouth++;}
        point.fromBufferAttribute(p,k).applyMatrix4(toBowl);if(Math.hypot(point.x,point.z)<.056&&point.y<.062){const d=depth(point,pot)*bowl.scale.x;if(d>bowlOverlap){bowlOverlap=d;witness=`t=${(.59+i*.016).toFixed(3)}, vertex=${k}, local=${point.toArray().map(x=>x.toFixed(5)).join(',')}`;}}
      }
    }
    expect(atMouth).toBeGreaterThan(80);expect(lidOverlap,'liquid through lid, m').toBeLessThan(.00045);expect(cupOverlap,'jet through receiver, m').toBeLessThan(.00045);expect(bowlOverlap,`wet ribbon buried in rolled porcelain, m: ${witness}`).toBeLessThan(.00065);
  });
  it('preserves support under all four feet and keeps the tabletop on its original serving datum',()=>{
    const x=table.width*.361+.038,z=table.depth*.337*1.19;
    const area=nearTableMeshes(fixed,new THREE.Box3(new THREE.Vector3(table.x-.90,-.03,table.z-.6),new THREE.Vector3(table.x+.90,table.top+.002,table.z+.6)));
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const xx=table.x+sx*x,zz=table.z+sz*z;
      ray.set(point.set(xx,.09,zz),down);ray.far=.12;const pile=ray.intersectObjects(area,false).filter(h=>h.point.y<.015)[0];
      ray.set(point.set(xx,-.008,zz),up);ray.far=.04;const foot=ray.intersectObjects(area,false).filter(h=>h.point.y>.004)[0];
      expect(pile).toBeDefined();expect(foot?.point.y).toBeCloseTo(.008,5);expect(pile!.point.y-foot!.point.y).toBeGreaterThan(-.0006);expect(pile!.point.y-foot!.point.y).toBeLessThan(.0017);
    }
    ray.set(point.set(table.x+.84,table.top+.04,table.z+.47),down);ray.far=.06;expect(ray.intersectObjects(area,false)[0]?.point.y).toBeCloseTo(table.top,5);area.forEach(m=>m.geometry.dispose());
  });
  it('keeps eye and near-plane corners outside the raised tasting cup for standing, crouching and a moving visitor',()=>{
    const cup=piece('tasting-cup'),probes=probePoints(cup),eye=new THREE.Vector3();
    const near=.065*Math.hypot(1,Math.tan(32*Math.PI/180),Math.tan(32*Math.PI/180)*21/9);
    for(const h of [1.65,.90])for(const moving of [false,true]){
      const visitor={x:-17.68,y:0,z:-14.56,eyeHeight:h};update('served',0,visitor);update('drinking',0,visitor);let gap=Infinity;
      for(let n=1;n<=60;n++){
        const t=n*TEA_DRINK_SECONDS/60,step=moving?Math.min(1,Math.max(0,(t-.71)/.37)):0;
        visitor.x=-17.68-.25*step;visitor.z=-14.56-.24*step;update('drinking',t,visitor);
        eye.set(visitor.x,visitor.y+visitor.eyeHeight,visitor.z);for(const p of probes)gap=Math.min(gap,point.copy(p).applyMatrix4(cup.matrixWorld).distanceTo(eye));
      }
      expect(gap,`${h}m eye, moving=${moving}`).toBeGreaterThan(near+.012);
    }
  });
});
