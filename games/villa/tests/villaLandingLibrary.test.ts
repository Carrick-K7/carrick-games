import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createVillaLandingLibrary } from '../src/villaLandingLibrary.js';
import { PRESS_WIDTH, PRESS_HEIGHT, PRESS_TITLES, PRESS_SPINES } from '../src/villaLandingLibraryAtlasData.js';
import { shelfBindings } from '../src/villaLandingLibraryBindings.js';
import { VILLA_LANDING_LIBRARY_HOTSPOTS as stops, VILLA_LANDING_SHELVES as catalog, landingShelfReachable, landingShelfPoint, type LandingShelf } from '../src/villaLandingLibraryData.js';
import { LANDING_BROWSE_DEPTH, LANDING_BROWSE_RADIUS, VILLA_GALLERY_SHELVES } from '../src/villaLandingLibraryData.js';
import { VILLA_RESIDENT_NODES } from '../src/villaResidentRoutes.js';
import { VILLA_ELEVATOR, createVillaElevator, createVillaElevatorColliders, villaElevatorSupportAt } from '../src/villaElevator.js';
import { furnishVilla } from '../src/villaFurnishings.js';
import { addSurveyedSun } from '../src/villaSolarSurvey.js';
import { bindRoomSurfaces } from '../src/villaInteriorSurfaces.js';
import { villaRendererSize } from '../src/villaScene.js';
import { STAIR_HOLE, STOREY, VILLA_RAILS, VILLA_WALL_COLLIDERS, VILLA_OPENING_SCHEDULE, moveVillaPlayer, nearestVillaHotspot, villaCollides, villaRoomAt, villaSupportAt, villaWallOccludes, type VillaCollider, type VillaPosition } from '../src/villaWorld.js';

type Mesh = THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
const scene=new THREE.Scene(), {root,colliders}=createVillaLandingLibrary(scene), installed=new THREE.Scene();
const wood=root.getObjectByName('landing-library/joinery') as Mesh, press=root.getObjectByName('landing-library/editions') as Mesh;
const mesh=[wood,press];scene.updateMatrixWorld(true);
const pos=(x:number,z:number,y=STOREY)=>({x,y,z}), v=(p:VillaPosition)=>new THREE.Vector3(p.x,p.y,p.z);
const point=(s:LandingShelf,u:number,h:number,d:number)=>v(landingShelfPoint(s,u,h,d));
const vec=(s:LandingShelf,u:number,h:number,d:number)=>point(s,u,h,d).sub(point(s,0,0,0)).normalize();
const ray=(p:THREE.Vector3,d:THREE.Vector3,far:number,objects:THREE.Object3D[]=mesh)=>new THREE.Raycaster(p,d,0,far).intersectObjects(objects,false);
const lift=createVillaElevatorColliders(), openCar={...createVillaElevator(),floor:1,target:1,y:STOREY,phase:'open' as const,door:1};
let current:VillaCollider[], existing:VillaCollider[];
beforeAll(()=>{
  const brush=new Proxy({},{get:()=>()=>({addColorStop(){}}),set:()=>true});vi.stubGlobal('document',{createElement:()=>({getContext:()=>brush})});
  try{const old=furnishVilla(installed);old.update(0,{evening:false,fireplace:false,gaming:false,fedUntil:0,bathDoors:{east:true,west:true,progressE:1,progressW:1}});
    lift.update(openCar);existing=[...VILLA_WALL_COLLIDERS,...VILLA_RAILS,...old.colliders,...lift.colliders];current=[...existing,...colliders];
  }finally{vi.unstubAllGlobals();}
},30_000);
afterAll(()=>{
  const mats=new Set<THREE.Material>(), tex=new Set<THREE.Texture>();for(const scene of [root,installed]){
    scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m);}});scene.clear();}
  for(const m of mats){Object.values(m).forEach(v=>{if(v instanceof THREE.Texture)tex.add(v);});m.dispose();}tex.forEach(t=>t.dispose());
});

function walk(p:VillaPosition,waypoints:number[][]){
  for(const [x,z] of waypoints){const q=moveVillaPlayer(p,x-p.x,z-p.z,current,(x,z,y)=>villaElevatorSupportAt(openCar,x,z,y)??villaSupportAt(x,z,y),1.75);
    expect(Math.hypot(q.x-x,q.z-z),`blocked on leg from ${p.x},${p.z} to ${x},${z}`).toBeLessThan(.008);p=q;}
  return p;
}

describe('a pair of presses in the real second-storey stair hall',()=>{
  it('preserves the 41-batch furniture contract and budgets the new installation separately',()=>{
    const old:THREE.Mesh[]=[];installed.traverse(o=>{if(o instanceof THREE.Mesh && o.name==='Batched villa details')old.push(o);});
    const triangles=(m:THREE.Mesh)=>(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3;
    expect(old.length).toBeLessThanOrEqual(41);expect(old.reduce((n,m)=>n+triangles(m),0)).toBeLessThanOrEqual(350000); // +13 gallery presses on the old furniture
    expect(root.parent).toBe(scene);expect(root.children).toHaveLength(2);expect(colliders).toHaveLength(2);
    const total=mesh.reduce((n,m)=>n+triangles(m),0);expect(total).toBeGreaterThan(0);expect(total).toBeLessThanOrEqual(6420); // <2% of the original static triangle ceiling
    for(const m of mesh){expect(m.geometry.userData.villaRigidBatch).toBe(true);expect(m.castShadow && m.receiveShadow && m.material.fog && !m.material.transparent).toBe(true);
      expect(m.material.emissive.getHex()).toBe(0);expect(m.material.side).toBe(THREE.FrontSide);expect(m.material.alphaTest).toBe(0);}
    expect(wood.material.name).toBe('landing-library/oiled-timber');expect(press.material.name).toBe('landing-library/printed-cloth');
    expect(wood.material.userData.villaMillStock).toBe('oak');expect(wood.geometry.getAttribute('uv1').count).toBe(wood.geometry.getAttribute('position').count);
    expect(press.material.map?.image.width*press.material.map?.image.height).toBeLessThanOrEqual(615000); // one opaque, mipmapped impression sheet
  });
  it('uses the real switchable room field and weather/fog receiver on both opaque surfaces; no private light or emissive text',()=>{
    const scan=new THREE.Texture();bindRoomSurfaces(scene,{oak:scan,plaster:scan,limestone:scan});const sun=addSurveyedSun(scene);
    try{for(const m of mesh){const shader={uniforms:{} as Record<string,THREE.IUniform>,vertexShader:'#include <common>\n#include <uv_vertex>\n#include <project_vertex>',fragmentShader:'#include <common>\n#include <map_fragment>\n#include <lights_fragment_begin>\n#include <lights_fragment_end>\n#include <fog_fragment>'};
      m.material.onBeforeCompile(shader as never,{} as THREE.WebGLRenderer);
      expect(shader.uniforms.villaRoomClimate).toBe(sun.room.uniforms.villaRoomClimate);expect(shader.uniforms.villaFloorContact).toBeDefined();
      expect(shader.fragmentShader).toContain('#include <fog_fragment>');if(m===wood)expect(shader.uniforms.villaMillMap.value).toBe(scan);
    }
    sun.room.setAtmosphere(2.9,0,0);const day=sun.room.uniforms.villaApertureRadiance.value.length();sun.room.setAtmosphere(.12,1,1);
    expect(sun.room.uniforms.villaApertureRadiance.value.length()).toBeLessThan(day*.2);
    }finally{sun.dispose();scan.dispose();}
  });
  it('has real seated feet, stopped planked backs, side walls and bearing boards with open air in front',()=>{
    for(const s of Object.values(catalog)){
      const h=(s.decks[2]+s.height-.036)/2;
      // On the low six-board back the centreline is precisely the V-grooved joint; sample the solid plank off that seam.
      const back=ray(point(s,.028,h,s.depth/2+.25),vec(s,0,0,-1),1)[0],rear=ray(point(s,.028,h,-s.depth/2-.12),vec(s,0,0,1),.20)[0];
      expect(back.object).toBe(wood);expect(rear.object).toBe(wood);expect(back.point.distanceTo(rear.point)).toBeCloseTo(.018,3);
      expect(back.distance).toBeGreaterThan(.25+s.depth-.047); // unobstructed bay, not a closed timber cube
      for(const sign of [-1,1]){
        const fromOutside=ray(point(s,sign*(s.width/2+.1),h,0),vec(s,-sign,0,0),.19,[wood])[0];
        const fromInside=ray(point(s,sign*(s.width/2-.13),h,0),vec(s,sign,0,0),.14,[wood])[0];
        expect(fromOutside.point.distanceTo(fromInside.point)).toBeCloseTo(.030,3);
        for(const zSign of [-1,1]){const foot=ray(point(s,sign*(s.width/2-.028),-.020,zSign*(s.depth/2-.040)),new THREE.Vector3(0,1,0),.023,[wood])[0];expect(foot.point.y).toBeCloseTo(STOREY,5);}
      }
      for(const shelfY of s.decks){const up=ray(point(s,-.046,shelfY+.013,.115),new THREE.Vector3(0,-1,0),.017,[wood])[0];
        const underside=ray(point(s,-.046,shelfY-.047,.115),new THREE.Vector3(0,1,0),.026,[wood])[0];
        expect(up.point.y).toBeCloseTo(STOREY+shelfY,4);expect(up.point.y-underside.point.y).toBeGreaterThan(.026);
        // The projecting shelf lip is separate stock; there cannot be two visible top-grain faces in its rear shoulder.
        for(const dd of [.0126,.0132,.0143]){const hits=ray(point(s,-.1137,shelfY+.004,s.depth/2-dd),new THREE.Vector3(0,-1,0),.010,[wood]);
          expect(hits.filter(h=>Math.abs(h.point.y-STOREY-shelfY)<.0001)).toHaveLength(1);}
      }
      expect(ray(point(s,0,.065,0),vec(s,0,0,-1),s.depth,[wood])).toHaveLength(0); // actual aired space between the four legs
    }
  });
  it('registers only the hall fronts and physically reaches both from the current stair flight and aligned lift',()=>{
    const stair=walk(pos(2.06,.26,3.528),[[2.06,1.32]]),elevator=walk(pos(4.55,-5.8),[[4.55,-4.20]]);
    expect(stair.y).toBeCloseTo(STOREY);expect(elevator.y).toBeCloseTo(STOREY);
    for(const s of Object.values(catalog)){
      const h=stops.find(h=>h.id===s.id)!;for(const exit of [stair,elevator]){
        expect(villaWallOccludes(exit,{x:s.x,y:STOREY,z:s.z},existing)).toBe(false);
        const p=walk(exit,[[exit.x,1.70],[h.x,1.74],[h.x,h.z]]);expect(nearestVillaHotspot(p)?.id).toBe(s.id);}
      for(const v of [-s.depth/2-.26,1.81])expect(landingShelfReachable(s.id,landingShelfPoint(s,0,0,v))).toBe(false);
      for(const y of [0,STOREY*2])expect(landingShelfReachable(s.id,{...h,y})).toBe(false);
      expect(nearestVillaHotspot(landingShelfPoint(s,0,0,-s.depth/2-.26))?.id).not.toBe(s.id);
      expect(villaRoomAt(pos(s.x,s.z)).id).toBe('gallery');expect(villaCollides(pos(s.x,s.z),colliders)).toBe(true);
      for(const cx of [-.46,0,.46])for(const cz of [-.16,.16]){const q=landingShelfPoint(s,cx,0,cz);expect(villaSupportAt(q.x,q.z,q.y)).toBe(STOREY);expect(villaCollides(q,existing,1.75)).toBe(false);}
      const ticket=ray(v(h.anchor).addScaledVector(vec(s,0,0,1),.05),vec(s,0,0,-1),.06)[0];expect(ticket.object).toBe(press);expect(ticket.point.distanceTo(v(h.anchor))).toBeLessThan(.001);
      for(const window of VILLA_OPENING_SCHEDULE.filter(o=>o.base===STOREY && !o.door && o.axis==='x' && o.fixed>8)){
        for(const x of [window.from,(window.from+window.to)/2,window.to])expect(Math.hypot(s.x-x,s.z-window.fixed)).toBeGreaterThan(5.1);}
      expect(s.z-s.depth/2-STAIR_HOLE.maxZ).toBeGreaterThan(2.5);
    }
    // Retain the known two axes of the open family floor and turns to all the old entrances.
    walk(stair,[[4.2,1.32],[4.2,5],[17.45,5]]);// The landing exit is measured from the lift's own shaft, not from a fixed point:
    // the turn around the shaft's guide rail stays walkable whatever the car width.
    walk(elevator,[[VILLA_ELEVATOR.maxX+.25,-4.22],[VILLA_ELEVATOR.maxX+.25,-4.8],[8.56,-4.8]]);
    walk(stair,[[-1.55,1.32],[-1.55,-15],[-4.45,-15]]);walk(stair,[[0,1.32],[0,2.6],[-4.45,2.6]]);
    walk(stair,[[0,1.32],[0,2.62],[-7.32,2.62],[-7.32,9.44]]);
  });
  it('holds each particular volume on its deck; spines are vertical, cloth bends around separate boards, two original jackets face out',()=>{
    const g=press.geometry,pos=g.getAttribute('position'),uv=g.getAttribute('uv');
    const stamps:(THREE.Vector3[])[]=Array.from({length:30},()=>[]), covers:(THREE.Vector3[])[]=Array.from({length:10},()=>[]);
    for(let i=0;i<pos.count;i+=3){const us=[0,1,2].map(j=>uv.getX(i+j)*PRESS_WIDTH),vs=[0,1,2].map(j=>uv.getY(i+j)*PRESS_HEIGHT);
      const x=(us[0]+us[1]+us[2])/3,y=(vs[0]+vs[1]+vs[2])/3,row=Math.floor(y/256),pts=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(pos,i+j));
      if(x>=960 && x<1104){const cell=Math.floor((x-960)/48)+3*Math.floor(y/50);stamps[cell].push(...pts);}
      if(x<720 && Math.max(...us)-Math.min(...us)>64 && Math.max(...vs)-Math.min(...vs)>120) covers[(x/144|0)+row*5].push(...pts);
    }
    expect(stamps.every(ps=>ps.length>=12)).toBe(true);expect(covers.every(ps=>ps.length>=6)).toBe(true);
    let faceOut=0;
    for(const s of Object.values(catalog))for(const b of shelfBindings(s)){
      expect(shelfBindings(s).filter(v=>v.deck===0).length).toBeGreaterThanOrEqual(2); // both lowest decks bear real volumes
      const ys=stamps[b.spine].map(p=>p.y),low=Math.min(...ys),high=Math.max(...ys),base=STOREY+s.decks[b.deck]+(b.stack??0);
      expect(low).toBeCloseTo(base,5);expect(high-low).toBeCloseTo(b.stack!==undefined?b.t:.20*b.h,b.face?1:4);
      expect(base+(b.stack!==undefined?b.t:b.h)).toBeLessThan(STOREY+(s.decks[b.deck+1]??s.height)-.035);
      if(b.face){faceOut++;const h=base+b.h*.48;
        const obj=ray(point(s,b.x,h-STOREY,s.depth/2+.29),vec(s,0,0,-1),.75)[0];expect(obj.object).toBe(press);
        expect(Math.floor(obj.uv!.x*PRESS_WIDTH/144)+5*Math.floor(obj.uv!.y*PRESS_HEIGHT/256)).toBe(b.edition); // actual facing print, not a back board
      }else if(b.stack===undefined){
        const at=(x:number,y:number)=>{const hit=ray(point(s,b.x+x*b.t,s.decks[b.deck]+b.h*y,s.depth/2+.27),vec(s,0,0,-1),.47)[0];expect(hit.object).toBe(press);return hit.uv!;};
        const label=at(0,.56),stamp=at(0,.095);
        expect(Math.floor((label.x*PRESS_WIDTH-720)/48)+5*Math.floor(label.y*PRESS_HEIGHT/256)).toBe(b.edition);
        expect(Math.floor((stamp.x*PRESS_WIDTH-960)/48)+3*Math.floor(stamp.y*PRESS_HEIGHT/50)).toBe(b.spine);
        expect(at(.18,.56).x).toBeGreaterThan(at(-.18,.56).x);expect(at(0,.76).y).toBeLessThan(at(0,.35).y); // readable orientation of each installed title
      }
    }
    expect(faceOut).toBe(2);
  });
  it('carries every title and actual part in ink; individual glyphs contain distinct strokes at the real low-spec near-view size',()=>{
    const books=Object.values(catalog).flatMap(s=>s.books);expect(PRESS_TITLES).toEqual(books.map(b=>b.titleZh));
    expect(PRESS_SPINES).toEqual(books.flatMap(b=>b.parts.map(p=>b.titleZh+(p?'·'+p:''))));
    const pixels=(press.material.map as THREE.DataTexture).image.data as Uint8Array;
    const rgb=(x:number,y:number)=>[0,1,2].map(k=>pixels[4*(Math.floor(y)*PRESS_WIDTH+Math.floor(x))+k]);
    const shapes=new Set<string>();
    for(const [k,title] of PRESS_TITLES.entries()){
      const x=720+(k%5)*48,y=(k>=5?256:0),bg=rgb(x+2,y+114),pitch=Math.min(38,164/title.length);
      for(const [j,letter] of [...title].entries()){
        const cy=y+114+(j-(title.length-1)/2)*pitch,size=Math.min(41,pitch*1.03),bits:number[]=[];
        for(let v=0;v<22;v++)for(let u=0;u<22;u++){
          const p=rgb(x+24+(u-10.5)*size/22,cy+(v-10.5)*size/22);bits.push(+(Math.hypot(...p.map((v,i)=>v-bg[i]))>78));}
        const on=bits.reduce((s,b)=>s+b,0);expect(on,letter).toBeGreaterThan(40);expect(on,letter).toBeLessThan(330);shapes.add(bits.join(''));
      }
    }
    expect(shapes.size).toBeGreaterThan(30); // no tofu repeated for a whole title, no coloured bars for imaginary text
    for(const stem of ['唐诗三百首','论语','昆虫记']){
      const signatures=new Set<string>(),group=PRESS_SPINES.map((v,i)=>v.startsWith(stem+'·')?i:-1).filter(i=>i>=0);
      for(const k of group){const x=960+48*(k%3),y=50*Math.floor(k/3),bg=rgb(x+2,y+19),marks=[];
        for(let v=9;v<=30;v++)for(let u=7;u<=40;u++)marks.push(+(Math.hypot(...rgb(x+u,y+v).map((v,i)=>v-bg[i]))>72));
        expect(marks.some(Boolean)).toBe(true);signatures.add(marks.join(''));}
      expect(signatures.size).toBe(group.length); // each real genre/part has an individually cut, visible volume stamp
    }
    // The six-character Anne spine must still spend physical pixels per glyph on a 320 × 568 phone's actual software world, not its larger HUD.
    const s=catalog['landing-shelf-field'],b=shelfBindings(s).find(v=>v.edition===7)!,P=point(s,b.x,s.decks[b.deck]+b.h/2,b.z+b.w/2);
    const eye=point(s,b.x,.90,.56),camera=new THREE.PerspectiveCamera(64,320/568,.065,1020);camera.position.copy(eye);camera.lookAt(P);camera.updateMatrixWorld();
    const dims=villaRendererSize(320,568,2,true),corners=[-.5,.5].map(u=>P.clone().addScaledVector(vec(s,1,0,0),u*b.t*.74).project(camera));
    expect((corners[1].x-corners[0].x)*dims.w/2).toBeGreaterThan(20);
    expect(ray(eye,P.clone().sub(eye).normalize(),eye.distanceTo(P)+.007)[0].object).toBe(press);
  });

  it('lines the gallery walls with presses that keep the landing pair, the windows and the resident line free',()=>{
    const gallery=VILLA_GALLERY_SHELVES;
    expect(gallery.length).toBe(13);
    const boxes=gallery.map(s=>{
      const c=Math.cos(s.yaw),n=Math.sin(s.yaw),hw=s.width/2+.05,hd=s.depth/2;
      const pts=[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]].map(([u,v])=>({x:s.x+c*u+n*v,z:s.z-n*u+c*v}));
      return {s,minX:Math.min(...pts.map(p=>p.x)),maxX:Math.max(...pts.map(p=>p.x)),
        minZ:Math.min(...pts.map(p=>p.z)),maxZ:Math.max(...pts.map(p=>p.z))};
    });
    for(const b of boxes){
      // A real installed case: on the gallery floor, borne by it, with its own box.
      expect(villaRoomAt(pos(b.s.x,b.s.z)).id).toBe('gallery');
      expect(villaSupportAt(b.s.x,b.s.z,STOREY)).toBe(STOREY);
      const box=existing.find(c=>Math.abs(c.minX-b.minX)<.02&&Math.abs(c.maxX-b.maxX)<.02
        &&Math.abs(c.minZ-b.minZ)<.02&&Math.abs(c.maxZ-b.maxZ)<.02);
      expect(box,`${b.s.id} has no installed collision box`).toBeDefined();
      expect(box!.maxY-box!.minY).toBeGreaterThan(2.3);
      // No press may stand in front of an upper-floor window.
      for(const window of VILLA_OPENING_SCHEDULE.filter(o=>o.base===STOREY&&!o.door&&o.axis==='x'&&o.fixed>8))
        for(const x of [window.from,(window.from+window.to)/2,window.to])
          expect(Math.hypot(b.s.x-x,b.s.z-window.fixed),`${b.s.id} masks a window`).toBeGreaterThan(5.1);
    }
    // The two landing presses keep their own reading apron and browse circle.
    for(const s of Object.values(catalog)){
      const front={x:Math.sin(s.yaw),z:Math.cos(s.yaw)},lateral={x:Math.cos(s.yaw),z:-Math.sin(s.yaw)};
      const centre={x:s.x+front.x*s.depth/2,z:s.z+front.z*s.depth/2};
      const corner=(d:number,l:number)=>({x:centre.x+front.x*d+lateral.x*l,z:centre.z+front.z*d+lateral.z*l});
      const quad=[corner(0,LANDING_BROWSE_RADIUS),corner(0,-LANDING_BROWSE_RADIUS),
        corner(LANDING_BROWSE_DEPTH,LANDING_BROWSE_RADIUS),corner(LANDING_BROWSE_DEPTH,-LANDING_BROWSE_RADIUS)];
      const apron={minX:Math.min(...quad.map(p=>p.x)),maxX:Math.max(...quad.map(p=>p.x)),
        minZ:Math.min(...quad.map(p=>p.z)),maxZ:Math.max(...quad.map(p=>p.z))};
      for(const b of boxes)
        expect(apron.minX<b.maxX&&apron.maxX>b.minX&&apron.minZ<b.maxZ&&apron.maxZ>b.minZ,
          `${b.s.id} blocks the reading apron of ${s.id}`).toBe(false);
      const stop=stops.find(h=>h.id===s.id)!;
      for(const b of boxes){
        const dx=Math.max(b.minX-stop.x,0,stop.x-b.maxX), dz=Math.max(b.minZ-stop.z,0,stop.z-b.maxZ);
        expect(Math.hypot(dx,dz),`${b.s.id} blocks the browse circle of ${s.id}`).toBeGreaterThan(LANDING_BROWSE_RADIUS);
      }
    }
    // The resident line from the stair to the reading hall stays walkable.
    const stair=walk(pos(2.06,.26,3.528),[[2.06,1.32]]);
    walk(stair,[[2.2,2.6],[6,5.6],[17,5.75]]);
    for(const node of ['gallery','galleryEast','libraryDoor'] as const){
      const p=VILLA_RESIDENT_NODES[node];
      for(const b of boxes){
        const dx=Math.max(b.minX-p.x,0,p.x-b.maxX), dz=Math.max(b.minZ-p.z,0,p.z-b.maxZ);
        expect(Math.hypot(dx,dz),`${b.s.id} blocks the route node ${node}`).toBeGreaterThan(.23);
      }
    }
  });
});
