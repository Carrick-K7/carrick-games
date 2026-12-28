import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { VillaGame } from '../src/villa';
import { createVillaEnvelope, type VillaSurfaces } from '../src/villaEnvelope';
import { furnishVilla } from '../src/villaFurnishings';
import { createVillaHomeModel } from '../src/villaHomeModel';
import { insidePlanter } from '../src/villaFurniturePlanting';
import type { FurnitureKit } from '../src/villaFurnitureForms';
import { VillaModelBuilder } from '../src/villaModel';
import { advanceVillaMotion, createVillaMotion, jumpVillaMotion, toggleVillaCrouch, villaBodyHeight, villaEyeHeight } from '../src/villaMotion';
import { VILLA_RELAX_SEATS } from '../src/villaSeating';
import { TEA_DISPLAY as D, TEA_FERN } from '../src/villaTeaDisplay';
import { PLAYER_RADIUS, VILLA_RAILS, VILLA_WALL_COLLIDERS, moveVillaPlayer, nearestVillaHotspot, villaCollides, villaSupportAt, type VillaCollider, type VillaPosition } from '../src/villaWorld';

// Real installed buffers, including the plaster/trim, floor and ceiling light.
// Clip the triangle survey to this room once (do not raycast a house-sized material per sample).
const scene=new THREE.Scene(), v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z), p=(x:number,z:number)=>({x,y:0,z});
const bounds=(x0:number,y0:number,z0:number,x1:number,y1:number,z1:number)=>new THREE.Box3(v(x0,y0,z0),v(x1,y1,z1));
const room=bounds(-24.4,-.02,-18.4,-12.8,3.42,-8.8), seats=VILLA_RELAX_SEATS.filter(s=>s.id.startsWith('stool-tea'));
const scratch=new THREE.Vector3(), sky=v(0,1,0), ray=new THREE.Ray();
type Face={ tri:THREE.Triangle; box:THREE.Box3; finish:string; cell:number };
const faces:Face[]=[]; let colliders:VillaCollider[];
function collect(o:THREE.Object3D){
  if(!(o instanceof THREE.Mesh)||o instanceof THREE.InstancedMesh)return;
  const g=o.geometry, pos=g.getAttribute('position'), uv=g.getAttribute('uv'), ix=g.index, mat=o.material as THREE.MeshStandardMaterial;
  const isPress=mat.map?.name==='house-impressions / library press';
  const finish=mat.name||mat.color?.getHexString()||'', tri=new THREE.Triangle(),box=new THREE.Box3();
  const to=Math.min(ix?.count??pos.count,g.drawRange.start+g.drawRange.count);
  for(let i=g.drawRange.start;i<to;i+=3){
    const a=ix?ix.getX(i):i,b=ix?ix.getX(i+1):i+1,c=ix?ix.getX(i+2):i+2;
    tri.a.fromBufferAttribute(pos,a).applyMatrix4(o.matrixWorld);tri.b.fromBufferAttribute(pos,b).applyMatrix4(o.matrixWorld);tri.c.fromBufferAttribute(pos,c).applyMatrix4(o.matrixWorld);
    box.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c);if(!box.intersectsBox(room))continue;
    const cell=isPress&&uv.getY(a)<0?Math.floor(uv.getX(a)*4)+4*Math.floor(-uv.getY(a)*16):-1;
    faces.push({tri:tri.clone(),box:box.clone(),finish,cell});
  }
}
beforeAll(()=>{
  const paint=new Proxy({},{get:()=>()=>{},set:()=>true});vi.stubGlobal('document',{createElement:()=>({getContext:()=>paint})});
  try{
    const mats=Object.fromEntries(['plaster','stone','glass','bronze','roof','oak'].map(k=>[k,new THREE.MeshStandardMaterial({name:k})])) as VillaSurfaces;
    createVillaEnvelope(scene,mats);createVillaHomeModel(scene);colliders=[...VILLA_WALL_COLLIDERS,...VILLA_RAILS,...furnishVilla(scene).colliders];
  }finally{vi.unstubAllGlobals();}
  scene.updateMatrixWorld(true);scene.traverseVisible(collect);
},30_000);
afterAll(()=>{
  const materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();
  scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});
  for(const m of materials){for(const value of Object.values(m))if(value instanceof THREE.Texture)textures.add(value);m.dispose();}textures.forEach(t=>t.dispose());scene.clear();faces.length=0;
});
const within=(box:THREE.Box3)=>faces.filter(f=>box.intersectsBox(f.box));
function hits(origin:THREE.Vector3,dir:THREE.Vector3,far:number,list:Face[]){
  ray.set(origin,dir);const results:{face:Face;distance:number}[]=[];
  for(const f of list)if(ray.intersectsBox(f.box)&&ray.intersectTriangle(f.tri.a,f.tri.b,f.tri.c,false,scratch)){
    const distance=origin.distanceTo(scratch);if(distance<=far)results.push({face:f,distance});
  }
  return results.sort((a,b)=>a.distance-b.distance);
}
// Sphere through the corners of the actual .065-m, 64° near plane (up to 21:9).
// Clearance for this sphere covers turning, pitching down or looking back during a transition.
const turnRadius=.065*Math.hypot(1,Math.tan(32*Math.PI/180),Math.tan(32*Math.PI/180)*21/9);
function eyeClear(eye:THREE.Vector3,list:Face[]){
  return !list.some(f=>f.box.distanceToPoint(eye)<=turnRadius&&f.tri.closestPointToPoint(eye,scratch).distanceTo(eye)<=turnRadius);
}
// The rounded footprint is convex: maximum overhang of a triangle occurs
// at a corner. Combine horizontal clearance with distance below crouch height.
function eyeBound(leaves:Face[],c:VillaCollider){
  return Math.min(...leaves.map(({tri,box})=>{
    const overhang=Math.max(...[tri.a,tri.b,tri.c].map(q=>Math.hypot(Math.max(0,c.minX-q.x,q.x-c.maxX),Math.max(0,c.minZ-q.z,q.z-c.maxZ))));
    return Math.hypot(Math.max(0,PLAYER_RADIUS-overhang),Math.max(0,.90-box.max.y));
  }));
}
const canFit=(pos:VillaPosition,height:number)=>villaSupportAt(pos.x,pos.z,pos.y,height)!=null&&!villaCollides(pos,colliders,height);
function walk(from:VillaPosition,to:VillaPosition,height:number){
  const n=Math.ceil(Math.hypot(from.x-to.x,from.z-to.z)/.012);let pos=from;
  for(let i=0;i<n;i++)pos=moveVillaPlayer(pos,(to.x-from.x)/n,(to.z-from.z)/n,colliders,(x,z,y)=>villaSupportAt(x,z,y,height),height);
  return pos;
}

describe('static fit of the ground-floor tea room',()=>{
  it('stops at the round foot when crouched and the lantern shade when standing or jumping, not across its side aisle',()=>{
    const x=-15.8,z=-17.7,local=within(bounds(x-.25,0,z-.25,x+.25,1.83,z+.25));
    const lamp=local.filter(f=>f.box.min.y>=-.00001&&f.box.max.y<=1.83&&f.box.min.x>x-.25&&f.box.max.x<x+.25);
    const radiusAt=(lo:number,hi:number)=>Math.max(...lamp.flatMap(({tri})=>[tri.a,tri.b,tri.c].filter(q=>q.y>=lo&&q.y<=hi).map(q=>Math.hypot(x-q.x,z-q.z))));
    const foot=radiusAt(0,.071),shade=radiusAt(1.30,1.80);expect(foot).toBeCloseTo(.167,4);expect(shade).toBeCloseTo(.216,4);
    for(const crouch of [false,true])for(const yaw of [-Math.PI/2,-.61,0,.61,Math.PI/2]){
      const motion=createVillaMotion(),from=p(x+.85*Math.sin(yaw),z+.85*Math.cos(yaw));
      if(crouch){toggleVillaCrouch(motion,h=>canFit(from,h));for(let i=0;i<30;i++)advanceVillaMotion(motion,.04,h=>canFit(from,h));}
      const stop=walk(from,p(x,z),villaBodyHeight(motion)),distance=Math.hypot(stop.x-x,stop.z-z),expected=PLAYER_RADIUS+(crouch?foot:shade);
      expect(distance).toBeGreaterThanOrEqual(expected-.00001);expect(distance).toBeLessThan(expected+.017);
      expect(eyeClear(v(stop.x,villaEyeHeight(motion),stop.z),lamp)).toBe(true);
      jumpVillaMotion(motion);for(let i=0;i<60;i++){
        advanceVillaMotion(motion,1/60,h=>canFit(stop,h));expect(eyeClear(v(stop.x,motion.offset+villaEyeHeight(motion),stop.z),lamp)).toBe(true);
      }
    }
  });
  it('keeps every aspidistra blade out of the reachable eye, without a collision wall around the leaves',()=>{
    const x=-14.2,z=-16.6,local=within(bounds(x-.8,0,z-.8,x+.8,1.6,z+.8));
    const leaves=local.filter(f=>f.finish==='41684b'||f.finish==='7d9854'),pot=local.filter(f=>f.finish==='ede6d4');
    const geometryBounds=(parts:Face[])=>parts.reduce((b,f)=>b.union(f.box),new THREE.Box3()),body=geometryBounds(pot);
    expect(geometryBounds(leaves).max.y).toBeCloseTo(1.335,3);expect(leaves.length).toBeGreaterThan(300);
    const solid=colliders.find(c=>Math.abs((c.minX+c.maxX)/2-x)<.00001&&Math.abs((c.minZ+c.maxZ)/2-z)<.00001)!;
    expect(solid.maxY).toBeCloseTo(body.max.y,3);expect(solid.minX).toBeCloseTo(body.min.x,3);
    expect(eyeBound(leaves,solid)).toBeGreaterThan(turnRadius);
    const end=walk(p(-13.81159,-17.16704),p(-14.31159,-17.16704),1.75);expect(end.x).toBeCloseTo(-14.31159,5);
    const motion=createVillaMotion();toggleVillaCrouch(motion,h=>canFit(end,h));
    for(let i=0;i<120;i++){if(i===45)jumpVillaMotion(motion);advanceVillaMotion(motion,1/60,h=>canFit(end,h));expect(eyeClear(v(end.x,motion.offset+villaEyeHeight(motion),end.z),leaves)).toBe(true);}
  });
  it('keeps the whole maidenhair spray outside the turning near plane without blocking the viewing spot',()=>{
    const {x,z}=TEA_FERN,leaves=within(bounds(x-.9,.6,z-.9,x+.9,1.2,z+.9)).filter(f=>f.finish==='tea-room/gallery-foliage');
    const stand=colliders.find(c=>Math.abs((c.minX+c.maxX)/2-x)<.00001&&Math.abs((c.minZ+c.maxZ)/2-z)<.00001)!;
    expect(leaves.length).toBeGreaterThan(500);expect(stand.maxY).toBeCloseTo(.635,4);expect(stand.maxZ-stand.minZ).toBeLessThan(.701);
    const eye=walk(p(-21.4933,-15.65),p(-21.4933,-16.1800),1.05);expect(eye.z).toBeCloseTo(-16.1800,5);
    // A pinnule used to cross the real 16:9 near plane here at yaw .293, pitch -.893.
    expect(eyeBound(leaves,stand)).toBeGreaterThan(turnRadius);
  });
  it('shows both titles and all six family plaques over their full printed faces; the hanging vines clear the eased shelf nose',()=>{
    for(const cell of [18,19,20,21,22,23,24,25,26]){
      const paper=faces.filter(f=>f.cell===cell),bb=paper.reduce((b,f)=>b.union(f.box),new THREE.Box3());expect(paper.length).toBe(2);
      const back=cell===26?v(0,0,1):v(1,0,0),local=within(bb.clone().expandByScalar(.48));
      for(const u of [.01,.5,.99])for(const h of [.01,.25,.75,.99]){
        const point=bb.min.clone().lerp(bb.max,u);point.y=THREE.MathUtils.lerp(bb.min.y,bb.max.y,h);
        expect(hits(point.addScaledVector(back,-.44),back,.441,local)[0]?.face.cell,`slip ${cell} @ ${u},${h}`).toBe(cell);
      }
    }
    const x=D.x+1.12,local=within(bounds(x-.43,.43,D.z-.48,x+.43,1.06,D.z+.18)),wood=local.filter(f=>f.finish==='tea-room/gallery-wood');
    const ledge=hits(v(x+.1,.85,D.z-.17),v(0,-1,0),.09,wood),front=hits(v(x,.805,D.z-.49),v(0,0,1),.50,wood)[0]!;
    const top=.85-ledge[0]!.distance,bottom=.85-ledge.at(-1)!.distance;expect(top-bottom).toBeCloseTo(.053,4);
    const edge=D.z-.49+front.distance,core=bounds(x-.4,bottom+.001,edge+.001,x+.4,top-.001,D.z+.17);
    const vine=local.filter(f=>f.finish==='tea-room/gallery-foliage');expect(vine.some(f=>f.box.min.y<bottom-.23&&f.box.min.z<edge)).toBe(true);
    expect(vine.filter(f=>core.intersectsTriangle(f.tri))).toHaveLength(0);
  });
  it('mounts the switch to plaster instead of suspending it across the south opening',()=>{
    const door=within(bounds(-15.7,.9,-9.25,-14.4,1.37,-8.9)),forward=v(0,0,1);
    expect(hits(v(-15.34,1.13,-9.30),forward,.45,door)).toHaveLength(0);
    const plate=door.filter(f=>f.finish==='inside / satin architrave brass').reduce((b,f)=>b.union(f.box),new THREE.Box3());
    expect(plate.max.x-plate.min.x).toBeCloseTo(.086,4);
    expect(plate.max.y-plate.min.y).toBeCloseTo(.086,4);
    expect((plate.min.x+plate.max.x)/2).toBeCloseTo(-14.73,5);
    expect(plate.max.z).toBeCloseTo(-9.1096,5);
    for(const u of [.08,.5,.92])for(const t of [.1,.5,.9]){
      const origin=v(THREE.MathUtils.lerp(plate.min.x,plate.max.x,u),THREE.MathUtils.lerp(plate.min.y,plate.max.y,t),-9.3);
      const along=hits(origin,forward,.45,door),wall=along.find(h=>h.face.finish==='inside/lime-finish');
      expect(wall).toBeDefined();expect(along[0]!.distance).toBeLessThan(wall!.distance-.005);
      // The middle row passes straight through both horizontal screw
      // slots at ±36.12 mm. The surrounding ring is still behind them.
      const surface=t!==.5?'inside / satin architrave brass':
        u===.5?'inside / ivory porcelain rocker':'inside / plate shadow';
      expect(along[0]!.face.finish).toBe(surface);
      if(t===.5&&u!==.5){
        expect(along[0]!.distance).toBeCloseTo(.19-.00599,5);
        expect(along.some(h=>h.face.finish==='inside / satin architrave brass')).toBe(true);
      }
      expect(Math.abs(origin.z+wall!.distance-plate.max.z)).toBeLessThan(.001);
    }
    expect(walk(p(-15.34,-8.5),p(-15.34,-9.7),1.75).z).toBeCloseTo(-9.7,5);
  });
  it('supports the three cushion bases and both rotated fern shoes on the actual mat above oak',()=>{
    const local=within(bounds(-22,-.01,-17.3,-15.9,.27,-13.4)),sewn='interior/sewn-textiles';
    for(const [x,z,shoe] of [...seats.map(s=>[s.seat.x,s.seat.z,false] as const),...[-1,1].map(s=>[TEA_FERN.x+s*.287*Math.cos(.29),TEA_FERN.z+s*.287*Math.sin(.29),true] as const)]){
      const sections=hits(v(x,-.01,z),sky,.28,local),levels=sections.filter(h=>h.face.finish===sewn).map(h=>h.distance-.01);
      expect(sections.some(h=>h.face.finish==='inside/quartered-oak'&&Math.abs(h.distance-.01)<1e-5)).toBe(true);
      expect(levels[0]).toBeGreaterThan(.0002); // no coincident rug underside/fringe with floor
      const bearing=shoe?sections.find(h=>h.face.finish==='tea-room/gallery-wood')!.distance-.01:levels[1]!;
      const mat=shoe?levels[1]!:levels[2]!;expect(mat).toBeGreaterThan(.0078);expect(mat).toBeLessThan(.010);
      expect(mat-bearing).toBeGreaterThanOrEqual(-.0001);expect(mat-bearing).toBeLessThan(.0015);
    }
  });
  it('keeps sitting, turning and standing clear on all three cushions, including each side exit',()=>{
    const local=within(bounds(-22.3,.70,-17.65,-15.4,1.90,-12.5));
    // Use the actual game transition, support, approach sweep and ordered exit
    // selection. Only input clearing, toast/audio and the GL renderer are absent.
    for(const seat of seats){let accepted=0;
      const side=Array.from({length:16},(_,i)=>p(seat.seat.x+1.23*Math.cos(i*Math.PI/8),seat.seat.z+1.23*Math.sin(i*Math.PI/8)));
      for(const [i,entry] of [...seat.exits,...side].entries()){
        const game=Object.assign(Object.create(VillaGame.prototype),{scene:{colliders},state:{},position:entry,eyeY:entry.y,time:0,yaw:.3,pitch:-.04,motion:createVillaMotion(),audio:{cue(){}},clearInput(){},message(){},isZhLang:()=>false});
        const usable=canFit(entry,1.75)&&nearestVillaHotspot(entry)?.id===seat.id&&game.approachClear(seat.seat,seat.id);
        if(i<seat.exits.length)expect(usable).toBe(true);if(!usable)continue;accepted++;
        game.takeRelaxSeat(seat.id);expect(game.state.relaxSeatId).toBe(seat.id);
        for(const entering of [true,false]){
          if(!entering){game.yaw+=Math.PI*.97;game.leaveSeat();expect(game.state.seated).toBeNull();expect(canFit(game.position,1.75)).toBe(true);}
          for(let j=0;j<=16;j++){game.time=(entering?0:.45)+.45*j/16; const e=game.view();expect(eyeClear(v(e.x,e.y+e.eyeHeight,e.z),local)).toBe(true);}
        }
      }
      expect(accepted).toBeGreaterThanOrEqual(9);
    }
  });
  it('leaves the full-size upstairs aspidistra at its untrained blade spread',()=>{
    const x=18.6,y=3.6,z=-16.6,r=1.45,reference=new THREE.Group(),b=new VillaModelBuilder(reference,'untrained specimen');
    const names='oak walnut linen sage terra cream brass black steel white stone dark leaf leafLight soil blue coral lampGlow'.split(' ');
    const m=Object.fromEntries(names.map(n=>[n,new THREE.MeshStandardMaterial({name:n})])) as FurnitureKit['m'];
    const kit:FurnitureKit={m,at:b.at.bind(b),put:(g,m,x,y,z,rx=0,ry=0,rz=0)=>b.geometry(g,m,[x,y,z],[rx,ry,rz]),hit:b.collide.bind(b),box:b.box.bind(b)};
    b.at(x,y,z,0,()=>insidePlanter(kit,r,'cast-iron',x*11.37+y*19.81+z*7.13,m.soil,1));b.finish();
    const points=(root:THREE.Object3D,select:(o:THREE.Mesh)=>boolean)=>{const out:number[]=[];root.traverse(o=>{
      if(!(o instanceof THREE.Mesh)||!select(o))return;const pos=o.geometry.getAttribute('position');for(let i=0;i<pos.count;i++){
        const px=pos.getX(i),py=pos.getY(i),pz=pos.getZ(i);if(Math.abs(px-x)<.9&&Math.abs(pz-z)<.9&&py>y&&py<y+1.8)out.push(px,py,pz);
      }});return out;};
    for(const [key,hex] of [['leaf',0x41684b],['leafLight',0x7d9854]] as const){const ref=points(reference,o=>o.material===m[key]);expect(ref.length).toBeGreaterThan(100);
      expect(points(scene,o=>o.name==='Batched villa details'&&(o.material as THREE.MeshStandardMaterial).color.getHex()===hex)).toEqual(ref);}
    reference.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});Object.values(m).forEach(mat=>mat.dispose());
  });
});
