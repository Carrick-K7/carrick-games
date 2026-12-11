import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createVillaBadmintonModel } from '../src/villaBadmintonModel.js';
import { VILLA_BADMINTON as B, VILLA_BADMINTON_COLLIDERS as solids, advanceVillaBadminton, createVillaBadminton, interactVillaBadminton, villaBadmintonNetTop, villaBadmintonRoofAt } from '../src/villaBadminton.js';
import { VILLA_ESTATE_BOUNDS, VILLA_GARAGE_EXTENT, villaTerrainGroundHeight } from '../src/villaEstateLayout.js';
import { VILLA_STREAM, VILLA_STREAM_SECTIONS, villaStreamIntersectsPolygon, villaStreamSectionAt } from '../src/villaStream.js';
import { villaDistanceToRoad } from '../src/villaDrivingCourse.js';
import { VILLA_GARDEN_TREES } from '../src/villaGarden.js';
import { addVillaOrchardTree } from '../src/villaOrchardArt.js';
import { VillaModelBuilder } from '../src/villaModel.js';
import { VILLA_WALL_COLLIDERS, moveVillaPlayer, villaCollides, villaSupportAt, type VillaPosition } from '../src/villaWorld.js';

const world=new THREE.Group(),ray=new THREE.Raycaster();let model:ReturnType<typeof createVillaBadmintonModel>;
const V=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
const local=(x:number,y:number,z:number)=>V(B.centre.x+x,y,B.centre.z+z);
const mesh=(name:string)=>model.root.getObjectByName(`badminton/${name}`) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
const cast=(objects:THREE.Object3D[],start:THREE.Vector3,dir:THREE.Vector3,far=50)=>{ray.set(start,dir);ray.far=far;return ray.intersectObjects(objects,false)[0];};
const cuts=(r:typeof B.bounds|typeof B.roof)=>[{x:r.minX,z:r.minZ},{x:r.maxX,z:r.minZ},{x:r.maxX,z:r.maxZ},{x:r.minX,z:r.maxZ}];
type Rect={minX:number;maxX:number;minZ:number;maxZ:number};
// The shortest distance between two axis-aligned rectangles: zero when they
// overlap, the true gap otherwise.
const rectGap=(a:Rect,b:Rect)=>{const dx=Math.max(0,Math.max(a.minX-b.maxX,b.minX-a.maxX)),dz=Math.max(0,Math.max(a.minZ-b.maxZ,b.minZ-a.maxZ));return Math.hypot(dx,dz);};
const stamp=(x:number,z:number):VillaPosition=>({x,y:0,z});
beforeAll(()=>{model=createVillaBadmintonModel(world);world.updateMatrixWorld(true);});

describe('Villa walk-in badminton pavilion: independent geometry and survey',()=>{
  it('leaves the creek and planted banks, garage work yard, orchard and traversable road alone on existing flat support',()=>{
    const b=B.bounds,r=B.roof,g=VILLA_GARAGE_EXTENT;expect(r.maxX).toBeLessThan(VILLA_ESTATE_BOUNDS.maxX-4);
    // The garage's own footprint and the hall's entrance forecourt keep a 4 m
    // clear work yard between them. Measured as the shortest distance between
    // the two rectangles, so the yard must hold in whichever direction the
    // hall stands, not only when it sits due north of the garage.
    expect(rectGap(g,B.landing)).toBeGreaterThan(4);expect(villaStreamIntersectsPolygon(cuts(r),2,true)).toBe(false);
    const xs=[r.minX,r.maxX,...VILLA_STREAM_SECTIONS.filter(s=>s.x>r.minX&&s.x<r.maxX).map(s=>s.x)];
    for(const x of xs){const s=villaStreamSectionAt(x)!;expect(r.minZ-(s.z+s.halfWidth+VILLA_STREAM.bankWidth)).toBeGreaterThan(4.9);}
    for(let x=b.minX;x<=b.maxX;x+=.5)for(let z=b.minZ;z<=b.maxZ;z+=.5){
      expect(villaTerrainGroundHeight(x,z)).toBe(0);expect(villaSupportAt(x,z,0)).toBe(0);expect(villaDistanceToRoad(x,z)).toBeGreaterThan(19);}
    // Every orchard tree that stands near the new footprint must keep its crown.
    // Test actual branches, fruit and leaf quads of THESE seeded trees, not a trunk radius. Pigment is immaterial here.
    const near=VILLA_GARDEN_TREES.filter(t=>t.x>b.minX-8&&t.x<b.maxX+8&&t.z>b.minZ-8&&t.z<b.maxZ+8);
    expect(near.length).toBeGreaterThan(1);
    const hull=new THREE.Box3(V(b.minX-.16,-.2,b.minZ-.16),V(b.maxX+.16,B.roofTop,b.maxZ+.16)),tri=new THREE.Triangle();
    for(const tree of near){
      const builder=new VillaModelBuilder(new THREE.Group(),'survey-'+tree.species),finish=()=>new THREE.MeshStandardMaterial({map:new THREE.Texture()});
      builder.at(tree.x,0,tree.z,0,()=>addVillaOrchardTree(builder,tree.species,tree.scale,VILLA_GARDEN_TREES.indexOf(tree)*2.399,{bark:finish(),leaf:finish(),fruit:finish(),stalk:finish()}));
      const crown=builder.finish();let triangles=0,intersects=false;
      crown.traverse(o=>{if(!(o instanceof THREE.Mesh))return;const p=o.geometry.getAttribute('position');for(let i=0;i<p.count;i+=3){
        tri.a.fromBufferAttribute(p,i);tri.b.fromBufferAttribute(p,i+1);tri.c.fromBufferAttribute(p,i+2);triangles++;if(hull.intersectsTriangle(tri))intersects=true;}});
      expect(triangles,tree.species).toBeGreaterThan(1000);expect(intersects,tree.species).toBe(false);
    }
  });
  it('walks through the real column-free entrance at y=0, reaches the rack, and can walk around either end of the net',()=>{
    const door=B.entrance,route=[...VILLA_WALL_COLLIDERS,...solids];
    // The way in is the house's own north door: the alley along the north wall
    // runs west to the hall's porch, and that porch door is the only opening.
    let fromHouse=moveVillaPlayer(stamp(0,-19.60),B.approach.x,0,route);
    fromHouse=moveVillaPlayer(fromHouse,0,B.approach.z-fromHouse.z,route);
    expect(fromHouse.x).toBeCloseTo(B.approach.x,7);expect(fromHouse.z).toBeCloseTo(B.approach.z,7);expect(fromHouse.y).toBe(0);
    for(const off of [-.93,0,.93]) {
      const p=moveVillaPlayer(stamp(door.x+off,door.z+1.6),0,-3.4,solids);expect(p.y).toBe(0);expect(p.z).toBeCloseTo(door.z-1.8,8);
      for(const y of [.14,1.58,2.59])expect(cast([mesh('maple'),mesh('structure')],V(door.x+off,y,door.z+.8),V(0,0,-1),1.4)).toBeUndefined();
    }
    for(const x of [door.x-B.doorWidth/2-.15,door.x+B.doorWidth/2+.15]){
      expect(villaCollides(stamp(x,door.z),solids)).toBe(true);expect(cast([mesh('maple'),mesh('structure')],V(x,1.1,door.z+.8),V(0,0,-1),1.5)).toBeDefined();}
    const beside=moveVillaPlayer(stamp(door.x,B.approach.z),B.approach.x-door.x,0,solids);expect(beside.x).toBeCloseTo(B.approach.x,8);
    expect(villaCollides(stamp(B.rack.x+.06,B.rack.z),solids)).toBe(true);expect(villaCollides(B.approach,solids)).toBe(false);
    for(const offset of [-4.08,4.08]){
      const p=moveVillaPlayer(stamp(B.centre.x+5,B.centre.z+offset),-10,0,solids);expect(p.x).toBeCloseTo(B.centre.x-5,8);expect(p.y).toBe(0);}
    const blocked=moveVillaPlayer(stamp(B.centre.x+2,B.centre.z),-4,0,solids);expect(blocked.x).toBeGreaterThan(B.centre.x+.20);
    for(const p of [stamp(B.bounds.minX,B.centre.z),stamp(B.bounds.maxX,B.centre.z),stamp(B.centre.x,B.bounds.minZ)])expect(villaCollides(p,solids)).toBe(true);
    expect(B.centre.x-B.courtLength/2-B.trainer.x).toBeGreaterThan(2);expect(B.rack.x-(B.centre.x+B.courtLength/2)).toBeGreaterThan(2);expect((B.courtWidth/2+B.wall+2)).toBeLessThan(B.bounds.maxZ-B.centre.z);
  });
  it('measures 40mm doubles/singles baselines, sidelines, split centre and both service lines in the actual flush playing face',()=>{
    const floor=mesh('structure'),col=new THREE.Color(),paint=0xeee9cf,green=0x54756c;
    function swatch(x:number,z:number){const hit=cast([floor],local(x,.30,z),V(0,-1,0),.4)!;expect(hit.point.y).toBeCloseTo(0,5);
      return col.fromBufferAttribute(floor.geometry.getAttribute('color'),hit.face!.a).getHex();}
    for(const sign of [-1,1]){
      for(const x of [6.70-.020,1.98+.020,5.94+.020])expect(swatch(x*sign,.64)).toBe(paint);
      for(const x of [6.70+.008,6.70-.048,1.98-.008,1.98+.048,5.94-.008,5.94+.048])expect(swatch(x*sign,.64)).toBe(green);
      for(const z of [3.05,2.59]){expect(swatch(3.6,sign*(z-.020))).toBe(paint);expect(swatch(3.6,sign*(z+.007))).toBe(green);expect(swatch(3.6,sign*(z-.047))).toBe(green);}
      expect(swatch(sign*3.5,.012)).toBe(paint);expect(swatch(sign*3.5,.027)).toBe(green);expect(swatch(sign*.83,.012)).toBe(green);
    }
    for(const p of [local(3.1,.3,4.71),local(8.85,.3,.39)])expect(cast([mesh('maple')],p,V(0,-1,0),.31)!.point.y).toBeCloseTo(0,5);
  });
  it('has an actual sagged net and post/tape at regulation heights; no painted wall masquerades as a net',()=>{
    const net=mesh('netting'),stock=mesh('structure'),uv=net.geometry.getAttribute('uv');
    const bb=net.geometry.boundingBox!;expect(bb.max.z-bb.min.z).toBeCloseTo(6.10,5);expect(bb.min.y).toBeCloseTo(1.524-.76,5);
    expect((bb.max.z-bb.min.z)/(uv.getX(uv.count-1)-uv.getX(0))).toBeCloseTo(.019,5);expect(net.material.transparent).toBe(true);
    const alpha=(net.material.map as THREE.DataTexture).image.data!;expect(alpha[3]).toBe(255);expect(alpha[4*(4*16+4)+3]).toBe(0);expect(net.material.map!.generateMipmaps).toBe(true);
    for(const z of [-3.05,-2.2,0,2.2,3.05]){const y=villaBadmintonNetTop(B.centre.z+z);
      expect(cast([stock],local(.27,y-.015,z),V(-1,0,0),.32)).toBeDefined();expect(cast([net,stock],local(.27,y+.05,z),V(-1,0,0),.32)).toBeUndefined();}
    expect(cast([net],local(.35,1.09,.11),V(-1,0,0),.45)).toBeDefined();expect(cast([net],local(.35,.55,.11),V(-1,0,0),.45)).toBeUndefined();
  });
  it('measures the roof above the whole playing prism, the two low longitudinal chords and the real garden clerestories',()=>{
    const fixed=[mesh('maple'),mesh('structure')];let low=Infinity,high=0;
    for(let x=-6.7;x<=6.7;x+=.59)for(const z of [-3.05,-2.25,-1.13,0,1.13,2.25,3.05]){
      const hit=cast(fixed,local(x,2.7,z),V(0,1,0));expect(hit).toBeDefined();low=Math.min(low,hit!.point.y);high=Math.max(high,hit!.point.y);
    }
    expect(low).toBeCloseTo(8.23,2);expect(high).toBeGreaterThan(9.12);
    for(const z of [-2.25,2.25])for(const x of [-8.1,-2.7,2.7,8.1])expect(cast([mesh('maple')],local(x,7.2,z),V(0,1,0))!.point.y).toBeCloseTo(8.23,2);
    for(const z of [-5.53,-2.9,0,2.9,5.53]){const point=local(1.31,14,z),roof=cast(fixed,point,V(0,-1,0))!.point.y;
      expect(Math.abs(roof-villaBadmintonRoofAt(point.x,point.z)!)).toBeLessThan(.029);}
    expect(villaBadmintonRoofAt(B.entrance.x,B.entrance.z+.79)).toBe(B.porch.top);expect(villaBadmintonRoofAt(B.entrance.x,B.entrance.z+1.49)).toBeNull();
    const window=local(-.63,4.23,1.63);expect(cast([mesh('clerestories')],window,V(0,0,1),5)).toBeDefined();expect(cast(fixed,window,V(0,0,1),5)).toBeUndefined();
  });
  it('keeps four immutable surface submissions and an independent transform-only practice rig with true racquet and shuttle silhouettes',()=>{
    expect(model.root.children.filter(o=>o instanceof THREE.Mesh).map(o=>o.name).sort()).toEqual(['badminton/clerestories','badminton/maple','badminton/netting','badminton/structure']);
    const rig=model.root.getObjectByName('villa-badminton-practice')!;expect(rig.userData.animated).toBe(true);
    const sources=new Map<THREE.Mesh,THREE.BufferGeometry>();let triangles=0,lights=0;model.root.traverse(o=>{if(o instanceof THREE.Light)lights++;if(o instanceof THREE.Mesh){sources.set(o,o.geometry);triangles+=o.geometry.index!.count/3;}});
    expect(lights).toBe(0);expect(sources.size).toBe(8);expect(triangles).toBeLessThan(19500);
    const racket=mesh('borrowed-racquet'),shuttle=mesh('feather-shuttle'),marker=mesh('meeting-mark');expect(marker.visible).toBe(false);
    const rb=racket.geometry.boundingBox!,sb=shuttle.geometry.boundingBox!;expect(rb.max.y-rb.min.y).toBeCloseTo(.668,3);expect(rb.max.x-rb.min.x).toBeCloseTo(.222,3);expect(sb.max.y-sb.min.y).toBeCloseTo(.084,3);
    const s=createVillaBadminton();interactVillaBadminton(s,B.approach,Math.PI/2);interactVillaBadminton(s,B.serve,Math.PI/2);
    model.update(s,B.serve,Math.PI/2);world.updateMatrixWorld(true);expect(marker.visible).toBe(true);
    expect(shuttle.getWorldPosition(V(0,0,0)).distanceTo(V(s.shuttle.x,s.shuttle.y,s.shuttle.z))).toBeLessThan(.0001);
    // At impact the visible centre of the strung head actually meets the modelled cork.
    expect(racket.localToWorld(V(0,.523,0)).distanceTo(V(s.contact.x,s.contact.y,s.contact.z))).toBeLessThan(.001);
    for(let j=0;j<340;j++){advanceVillaBadminton(s,1/60,B.serve,Math.PI/2);model.update(s,B.serve,Math.PI/2);}world.updateMatrixWorld(true);
    expect(s.phase).toBe('down');const vertices=shuttle.geometry.getAttribute('position'),vertex=new THREE.Vector3();let lowest=Infinity;
    for(let i=0;i<vertices.count;i++)lowest=Math.min(lowest,vertex.fromBufferAttribute(vertices,i).applyMatrix4(shuttle.matrixWorld).y);
    expect(Math.abs(lowest)).toBeLessThan(.0002);expect(marker.visible).toBe(true);expect(marker.getWorldPosition(vertex).x).toBeCloseTo(s.shuttle.x,7);
    for(const [o,g] of sources)expect(o.geometry).toBe(g);
  });
});
