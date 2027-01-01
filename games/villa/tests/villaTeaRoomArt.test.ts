import * as THREE from 'three';
import { afterAll,describe,expect,it,vi } from 'vitest';
import { beforeFurnishedScene } from './villaFurnishedScene.js';
import { furnishVilla } from '../src/villaFurnishings';
import { createTeaRoom,advanceTeaRoom,interactTeaRoom,selectTeaRoomLeaf,TEA_TABLE as T,TEA_CABINET as C,TEA_POUR_SECONDS,VILLA_TEA_ROOM_HOTSPOTS as spots, VILLA_TEA_ROOM_ANCHORS as anchors } from '../src/villaTeaRoom';
import { teaSteepSeconds, TEA_COLLECTION } from '../src/villaTeaCollection';
import { TEA_REGISTER_HEIGHT } from '../src/villaTeaLabels';
import { TEA_DISPLAY as D, TEA_FERN } from '../src/villaTeaDisplay';
import { VILLA_RELAX_SEATS,villaSeatColliderId } from '../src/villaSeating';
import { moveVillaPlayer,nearestVillaHotspot,villaCollides,villaRoomAt,villaWallOccludes,VILLA_WALL_COLLIDERS,type VillaCollider,type VillaPosition } from '../src/villaWorld';
import { VILLA_TEA_BAR } from '../src/villaLivingLayout';
import { VillaScene } from '../src/villaScene';
import { TEA_SPOUT_TIP } from '../src/villaTeaWare';

const scene=new THREE.Scene(), meshes:THREE.Mesh[]=[], text=new Set<string>();
let f:ReturnType<typeof furnishVilla>, colliders:VillaCollider[];
const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
const fixed={evening:false,fireplace:false,gaming:false,fedUntil:0};
beforeFurnishedScene('TeaRoomArt', ()=>{
  const ctx=new Proxy({}, {get:(_t,key)=>key==='fillText'?(s:string)=>text.add(s):()=>{},set:()=>true});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  try{f=furnishVilla(scene);}finally{vi.unstubAllGlobals();}
  scene.updateMatrixWorld(true);scene.traverse(o=>{if(o instanceof THREE.Mesh && o.name==='Batched villa details')meshes.push(o);});
  colliders=[...VILLA_WALL_COLLIDERS,...f.colliders];
});
afterAll(()=>{
  const gs=new Set<THREE.BufferGeometry>(),ms=new Set<THREE.Material>(),ts=new Set<THREE.Texture>();
  scene.traverse(o=>{if(o instanceof THREE.Mesh){gs.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])ms.add(m);}});
  gs.forEach(g=>g.dispose());ms.forEach(m=>{Object.values(m).forEach(t=>{if(t instanceof THREE.Texture)ts.add(t);});m.dispose();});ts.forEach(t=>t.dispose());scene.clear();
});
const walk=(from:VillaPosition,to:VillaPosition)=>{
  const steps=Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.065);let p=from;
  for(let n=0;n<steps;n++)p=moveVillaPlayer(p,(to.x-from.x)/steps,(to.z-from.z)/steps,colliders);
  expect(p.x).toBeCloseTo(to.x,5);expect(p.z).toBeCloseTo(to.z,5);return p;
};
const p=(x:number,z:number)=>({x,y:0,z});
const obj=(name:string)=>scene.getObjectByName(`tea-room/${name}`)!;
const mesh=(name:string)=>obj(name) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
const tick=(s:ReturnType<typeof createTeaRoom>,dt:number=0)=>{advanceTeaRoom(s,dt);f.update(10,{...fixed,teaRoom:s},spots[1]);scene.updateMatrixWorld(true);};

describe('the mounted tea room, not a living-room-only prop',()=>{
  it('walks from both real doorways to cabinet/table and keeps all three seat exits and the legacy approach',()=>{
    for(const h of spots){expect(villaRoomAt(h).id).toBe('tea-room');expect(nearestVillaHotspot(h)?.id).toBe(h.id);expect(villaCollides(h,colliders)).toBe(false);expect(villaWallOccludes(h,{...anchors[h.id],y:0})).toBe(false);}
    const east=p(-12.2,-14.03), entering=p(-14.72,-14.03), c=spots[0],table=spots[1];
    walk(east,entering);walk(entering,c);walk(c,p(-15.85,-11.55));walk(p(-15.85,-11.55),table);
    const south=p(-18,-8.48),inside=p(-18,-11.55);walk(south,inside);walk(inside,c);
    const seats=VILLA_RELAX_SEATS.filter(s=>s.id.startsWith('stool-tea-'));expect(seats).toHaveLength(3);
    for(const s of seats) {expect(f.colliders.filter(c=>villaSeatColliderId(c)===s.id)).toHaveLength(1);for(const exit of s.exits){expect(villaCollides(exit,colliders)).toBe(false);expect(nearestVillaHotspot(exit)?.id).toBe(s.id);}}
    const cabinet=f.colliders.find(c=>Math.abs(c.maxY-C.height)<1e-7&&Math.abs((c.minX+c.maxX)/2-C.x)<1e-6)!;
    expect(cabinet.minZ).toBeGreaterThan(-12.5);expect(cabinet.maxZ).toBeLessThan(-9.12);expect(cabinet.maxX).toBeLessThan(-13.11);
    expect(f.colliders.some(c=>Math.abs((c.minX+c.maxX)/2-T.x)<.0001&&Math.abs((c.minZ+c.maxZ)/2-T.z)<.0001)).toBe(true);
    expect(nearestVillaHotspot(VILLA_TEA_BAR.approach)?.id).toBe('tea-bar');
  });
  it('projects each physical E badge from its standing/crouching approach, but never through the east partition',()=>{
    const badge=(eye:THREE.Vector3,anchor:VillaPosition,width:number,height:number)=>{
      const camera=new THREE.PerspectiveCamera(63,width/height,.035,200);camera.position.copy(eye);camera.lookAt(anchor.x,anchor.y,anchor.z);camera.updateMatrixWorld(true);
      return VillaScene.prototype.projectInteraction.call({camera,colliders,homeCutKey:''} as unknown as VillaScene,anchor,width,height);
    };
    for(const h of spots) for(const [eye,height,width] of [[1.65,520,880],[.94,670,320]]){
      const a={...anchors[h.id],y:Math.min(anchors[h.id].y,eye+.2)};
      expect(badge(v(h.x,eye,h.z),a,width,height)).toMatchObject({x:expect.closeTo(width/2,3),y:expect.closeTo(height/2,3)});
    }
    expect(badge(v(-12.22,1.65,spots[0].z),anchors['tea-cabinet'],800,600)).toBeNull();
  });
  it('places 18 different paper slips on solid faceted caddies with fitted lids, mounted clear above each shelf',()=>{
    const press=meshes.find(m=>(m.material as THREE.MeshStandardMaterial).map?.name==='house-impressions / library press')!;
    const map=(press.material as THREE.MeshStandardMaterial).map!;
    expect(map.image.width).toBe(1024);expect(map.image.height).toBe(1024+TEA_REGISTER_HEIGHT);
    const chart=(uv:THREE.Vector2)=>uv.clone().applyMatrix3(map.matrix);
    expect((1-chart(new THREE.Vector2(.5,.5)).y)*map.image.height).toBeCloseTo(512);
    const ray=new THREE.Raycaster();
    TEA_COLLECTION.forEach((t,i)=>{
      expect(text.has(t.zh)&&text.has(t.name)).toBe(true);
      const col=Math.floor(i/3),row=i%3,lx=-1.272+.312*col,base=.799+.389*row,h=[.213,.238,.20][row]+(col%2?.008:0),z=C.z+lx;
      ray.set(v(C.x-.39,base+h*.46,z),v(1,0,0));ray.far=.45;
      const label=ray.intersectObject(press)[0];expect(label,t.id).toBeDefined();const uv=chart(label.uv!);
      expect(Math.floor(uv.x*4)).toBe(i%4);expect(Math.floor(((1-uv.y)*map.image.height-1024)/64)).toBe(Math.floor(i/4));
      // Centreline falls on an actual stopper at h + 41 mm; beside it a
      // second cast reaches the supporting shelf, not a filled cubby block.
      ray.set(v(C.x-.025,base+h+.07,z),v(0,-1,0));ray.far=h+.09;
      expect(ray.intersectObjects(meshes)[0].point.y).toBeCloseTo(base+h+.041,3);
      ray.set(v(C.x-.025,base+h+.07,z+.14),v(0,-1,0));
      expect(ray.intersectObjects(meshes)[0].point.y).toBeCloseTo(base,3);
    });
    expect(meshes.length).toBeLessThanOrEqual(41);
    expect(meshes.reduce((acc,m)=>acc+(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3,0)).toBeLessThanOrEqual(350000); // +13 gallery presses on the old furniture
  });
  it('mounts a separate three-ledge vessel wall on the solid south return; a real clay pot, lid, hollow pitcher and arched whisk stand free',()=>{
    const gallery=obj('display-wall'),parts=gallery.children as THREE.Mesh[],ray=new THREE.Raycaster();
    const wall=f.colliders.find(c=>Math.abs(c.minY-.548)<.00001&&Math.abs((c.minX+c.maxX)/2-D.x)<.00001)!;
    expect(wall.maxX).toBeLessThan(-20.5-.23);expect(wall.minX).toBeGreaterThan(-24.2+.21);expect(wall.minZ).toBeGreaterThan(-10+.23);
    expect(villaCollides(p(-22.06,-12.18),colliders)).toBe(false);walk(spots[0],p(-17.5,-11.5));walk(p(-17.5,-11.5),p(-22.06,-12.18));
    const down=(x:number,z:number,y:number)=>{ray.set(v(D.x-x,y,D.z-z),v(0,-1,0));ray.far=.86;return ray.intersectObjects(parts)[0]?.point.y??0;};
    expect(down(-.848,.032,2)).toBeGreaterThan(1.91); // Yixing bridge knob
    expect(down(-.293,-.017,2)).toBeGreaterThan(1.82); // gaiwan lid on its raised saucer
    const floor=down(.463,-.028,1.68);expect(floor).toBeCloseTo(1.38,3);
    const rim=Array.from({length:17},(_,i)=>down(.463+i*.004,-.028+.067,1.68));expect(Math.max(...rim)-floor).toBeGreaterThan(.17);
    // The whisk has a physical bamboo grip with free air beside it at eye
    // level; the neighbouring long spoon is on its own hook, not printed art.
    const hung=(x:number)=>{ray.set(v(D.x-x,1.888,D.z-.34),v(0,0,1));ray.far=.48;return ray.intersectObjects(parts)[0];};
    expect(hung(.753)).toBeTruthy();expect(hung(.875)).toBeUndefined();expect(hung(1.03)).toBeTruthy();
    expect(text.has('茶器清供')).toBe(true);expect(parts).toHaveLength(6);
    expect(parts.reduce((sum,m)=>sum+m.geometry.index!.count/3,0)).toBeLessThanOrEqual(20000);
  });
  it('keeps new variegated trailing hearts on the shelf and upright fanned maidenhair on its own northwest stand',()=>{
    const gallery=obj('display-wall'),mesh=gallery.children.find(m=>((m as THREE.Mesh).material as THREE.Material).name==='tea-room/gallery-foliage') as THREE.Mesh;
    const vtx=mesh.geometry.getAttribute('position'),rgb=mesh.geometry.getAttribute('color');const fern=new THREE.Box3(),vine=new THREE.Box3(),fernColours=new Set<string>(),vineColours=new Set<string>();
    for(let i=0;i<vtx.count;i++){
      const point=v(vtx.getX(i),vtx.getY(i),vtx.getZ(i)),front=point.z>-12;
      (front?vine:fern).expandByPoint(point);(front?vineColours:fernColours).add([rgb.getX(i),rgb.getY(i),rgb.getZ(i)].map(v=>v.toFixed(2)).join('/'));
    }
    expect(fernColours.size).toBeGreaterThan(12);expect(vineColours.size).toBeGreaterThan(3);
    expect(fern.max.y).toBeGreaterThan(.95);expect(fern.max.x-fern.min.x).toBeGreaterThan(.68);expect(fern.min.y).toBeGreaterThan(.51);
    expect(vine.min.y).toBeLessThan(.62);expect(vine.max.y).toBeGreaterThan(1.01);expect(vine.max.x-vine.min.x).toBeGreaterThan(.33);
    expect(villaCollides(p(TEA_FERN.x,TEA_FERN.z),colliders)).toBe(true);
    expect(villaCollides(p(-21.25,-15.8),colliders)).toBe(false); // adjacent cushion still exits west
  });
  it('transfers the measured dry leaf, inclines the kettle to fill the bowl, and pours from the tipped rim into the cup',()=>{
    const s=createTeaRoom(),kettle=obj('water-kettle'),dose=mesh('leaf-dose'),bowl=mesh('gaiwan'),cup=mesh('tasting-cup'),
      liquor=mesh('bowl-liquor'),cupLiquid=mesh('cup-liquor'),stream=mesh('stream'),rest=cup.position.clone();
    tick(s);expect(cupLiquid.visible).toBe(false);expect(dose.visible).toBe(false);
    selectTeaRoomLeaf(s,'wuyi-dahongpao');tick(s);expect(dose.visible).toBe(true);const dryY=dose.position.y;
    interactTeaRoom(s);tick(s,.34);expect(dose.position.y).toBeGreaterThan(dryY+.15);
    tick(s,.93);expect(stream.visible).toBe(true);expect(liquor.visible).toBe(true);expect(cupLiquid.visible).toBe(false);
    const tip=v(TEA_SPOUT_TIP.x*1.12,TEA_SPOUT_TIP.y*1.22,0);kettle.localToWorld(tip);
    expect(stream.getWorldPosition(v(0,0,0)).distanceTo(tip)).toBeLessThan(.0001);
    tick(s,4);expect(s.phase).toBe('infused');expect(stream.visible).toBe(false);expect(liquor.material.color.getHex()).toBe(0xbb7938);
    expect(cupLiquid.visible).toBe(false);interactTeaRoom(s);tick(s,TEA_POUR_SECONDS*.53);
    expect(stream.visible).toBe(true);expect(bowl.rotation.x).toBeGreaterThan(.87);expect(cupLiquid.visible).toBe(true);
    // Outer bead of the actual turned lip: the jet leaves here, following a wet sheet over the rim.
    const mouth=bowl.localToWorld(v(0,.0562,.0462));expect(stream.getWorldPosition(v(0,0,0)).distanceTo(mouth)).toBeLessThan(.0001);
    const path=stream.geometry.getAttribute('position'),indices=stream.geometry.index!,ids=new Set<number>();
    for(let i=0;i<stream.geometry.drawRange.count;i++)ids.add(indices.getX(i));
    const wet=[...ids].map(i=>stream.localToWorld(v(0,0,0).fromBufferAttribute(path,i))),bottom=Math.min(...wet.map(v=>v.y));
    const terminal=wet.filter(v=>v.y<bottom+.003),end=terminal.reduce((s,p)=>s.add(p),v(0,0,0)).multiplyScalar(1/terminal.length);
    const receptacle=cup.getWorldPosition(v(0,0,0));expect(Math.hypot(end.x-receptacle.x,end.z-receptacle.z)).toBeLessThan(.012);
    // The distal jet falls onto the RISING surface in the cup, not a constant-height point on the tray.
    const hit=new THREE.Raycaster(v(end.x,receptacle.y+.12,end.z),v(0,-1,0),0,.14).intersectObject(cupLiquid)[0];expect(hit).toBeDefined();
    expect(Math.abs(end.y-hit!.point.y)).toBeLessThan(.003);expect(end.y-receptacle.y).toBeGreaterThan(.013);expect(end.y-receptacle.y).toBeLessThan(.05);
    tick(s,5);expect(s.phase).toBe('served');expect(liquor.visible).toBe(false);expect(cupLiquid.material.color.getHex()).toBe(0xbb7938);
    interactTeaRoom(s);tick(s,1.4);expect(cup.position.y).toBeGreaterThan(1.38);
    // A fuller, smaller cup needs less pitch initially; follow the drinking rim,
    // not a fixed halfway angle. It tilts farther as the last mouthful reaches it.
    const firstTilt=cup.rotation.x,drinkingEdge=cup.localToWorld(v(0,.0562,.0462));expect(firstTilt).toBeGreaterThan(.55);
    tick(s,.28);expect(cup.rotation.x).toBeGreaterThan(.82);expect(cup.rotation.x-firstTilt).toBeGreaterThan(.12);
    expect(cup.localToWorld(v(0,.0562,.0462)).distanceTo(drinkingEdge)).toBeLessThan(.015);
    const position=cupLiquid.geometry.getAttribute('position') as THREE.BufferAttribute,version=position.version;
    tick(s,0);expect(position.version).toBe(version);tick(s,2);expect(s).toEqual(createTeaRoom());expect(cup.position.distanceTo(rest)).toBeLessThan(.00001);
    expect(cupLiquid.visible).toBe(false);expect(stream.visible).toBe(false);expect(dose.visible).toBe(false);
  });
  it('uses eighteen different doses and infusion colours with bounded scene-owned buffers and no lights',()=>{
    const service=obj('working-service'),dose=mesh('leaf-dose'),colours=new Set<number>(),ranges=new Set<number>(),geometries=new Set<THREE.BufferGeometry>();
    service.traverse(o=>{expect(o).not.toBeInstanceOf(THREE.Light);if(o instanceof THREE.Mesh)geometries.add(o.geometry);});
    for(const t of TEA_COLLECTION){const s=createTeaRoom();selectTeaRoomLeaf(s,t.id);tick(s);ranges.add(dose.geometry.drawRange.start);expect(dose.geometry.drawRange.count).toBeGreaterThan(100);
      interactTeaRoom(s);tick(s,teaSteepSeconds(t));interactTeaRoom(s);tick(s,TEA_POUR_SECONDS);colours.add(mesh('cup-liquor').material.color.getHex());}
    expect(colours.size).toBe(18);expect(ranges.size).toBe(18);expect(geometries.size).toBeLessThanOrEqual(13);
    service.traverse(o=>{if(o instanceof THREE.Mesh)expect(geometries.has(o.geometry)).toBe(true);});
    // A legacy fixture/render snapshot without the optional field is a clean
    // empty room, not a sharing or replaying of the living-bar timer.
    f.update(0,{...fixed,teaUntil:12});expect(mesh('cup-liquor').visible).toBe(false);expect(dose.visible).toBe(false);
  });
});
