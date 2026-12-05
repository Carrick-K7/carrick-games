import * as THREE from 'three';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createExecutiveCabin, EXECUTIVE_CABIN_LAYOUT as layout, executiveCabinActionAt, stepExecutiveCabinWalk } from '../src/villaExecutiveCabin.js';
import { createVillaExecutiveJetModel } from '../src/villaExecutiveJetModel.js';
import { VILLA_EXECUTIVE_JET as jet, executiveJetSection, executiveJetSkinX } from '../src/villaExecutiveJetModelDatums.js';
import { advanceVillaFlight, createVillaFlight, villaFlightView, type VillaFlightState } from '../src/villaFlight.js';

const state=():VillaFlightState=>({...createVillaFlight('skylark'),x:0,y:0,z:0,groundY:0,heading:0});
const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
const eye=v(layout.driverEye.x,layout.driverEye.y,layout.driverEye.z);
const mesh=(o:THREE.Object3D,name:string)=>o.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
const meshes=(o:THREE.Object3D)=>{const m:THREE.Mesh[]= [];o.traverse(s=>{if(s instanceof THREE.Mesh)m.push(s);});return m;};
const cpuRay=(objects:THREE.Object3D[],start:THREE.Vector3,dir:THREE.Vector3,far:number)=>
  new THREE.Raycaster(start,dir.clone().normalize(),.0004,far).intersectObjects(objects,false);
// Each optical probe checks the real posed mechanisms as well as the cabinet,
// glass and shell. Skin once per observation pose rather than re-skinning every
// gear/stair triangle for every ray in a no-GPU test.
function posedMeshes(root:THREE.Object3D) {
  return meshes(root).map(m=>{
    if(!(m instanceof THREE.SkinnedMesh))return m;
    const g=new THREE.BufferGeometry(),a=m.geometry.getAttribute('position'),p=new Float32Array(a.count*3),q=new THREE.Vector3();
    for(let i=0;i<a.count;i++)m.getVertexPosition(i,q).toArray(p,i*3);
    g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setIndex(m.geometry.index);g.setDrawRange(m.geometry.drawRange.start,m.geometry.drawRange.count);
    const copy=new THREE.Mesh(g,m.material);copy.name=m.name;copy.matrixWorld.copy(m.matrixWorld);return copy;
  });
}
const report:Record<string,unknown>={};
let cabin:ReturnType<typeof createExecutiveCabin>,airframe:ReturnType<typeof createVillaExecutiveJetModel>;
beforeAll(()=>{cabin=createExecutiveCabin();airframe=createVillaExecutiveJetModel(new THREE.Group());});
afterAll(()=>{cabin.dispose();airframe.dispose();if(process.env.VILLA_CABIN_REPORT)console.info(JSON.stringify(report));});
function neutral(night=0) {
  const s=state();airframe.update(s,1,night);airframe.root.updateMatrixWorld(true);return s;
}
function decode(o:THREE.Object3D){
  const g=mesh(o,'exec-avionics-numerals').geometry,idx=g.index!,active=new Set<number>();
  for(let i=0;i<g.drawRange.count;i++)active.add(idx.getX(i));
  const decoded:Record<number,Record<string,string>>={0:{},1:{},2:{}};
  // Independent reader for the seven tubes that are actually indexed by the draw.
  // An unused field, mirrored digit, stale draw range or disconnected glyph fails.
  const segments=['ABCDEF','BC','ABDEG','ABCDG','BCFG','ACDFG','ACDEFG','ABC','ABCDEFG','ABCDFG'];
  for(const f of g.userData.fields){let text='';
    for(let j=0;j<f.places;j++){
      let word='';for(let k=0;k<7;k++){
        let lit=0;for(let q=0;q<6;q++)lit+=+active.has(f.start+(7*j+k)*6+q);
        if(lit===6)word+='ABCDEFG'[k];else expect(lit).toBe(0);
      }
      const digit=segments.indexOf(word);if(word)expect(digit).toBeGreaterThanOrEqual(0);
      text+=word?String(digit):' ';
    } decoded[f.screen][f.key]=text.trimStart();
  }
  return decoded;
}

describe('executive cabin: installed geometry, physical apertures and live ink',()=>{
  it('keeps every finished vertex inside the pressure body, without a second pane or a new light',()=>{
    const list=meshes(cabin.root);expect(list).toHaveLength(6);
    let overflow=-Infinity,triangles=0,vertices=0,textures=0;
    for(const m of list){
      const g=m.geometry,p=g.getAttribute('position');vertices+=p.count;
      triangles+=Math.min(g.drawRange.count,g.index?.count??p.count)/3;
      for(const material of Array.isArray(m.material)?m.material:[m.material]){
        expect(material.transparent).toBe(false);expect(material.depthTest).toBe(true);
        for(const item of Object.values(material))if(item instanceof THREE.Texture)textures++;
      }
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i),s=executiveJetSection(z);
        overflow=Math.max(overflow,Math.abs(x)-executiveJetSkinX(y,z),Math.abs(y-s.cy)-s.ry);
      }
    }
    expect(overflow).toBeLessThan(.0001);expect(triangles).toBeLessThan(55_000);expect(textures).toBe(0);
    let lamps=0;cabin.root.traverse(o=>{if(o instanceof THREE.Light)lamps++;});expect(lamps).toBe(0);
    report.stock={draws:list.length,triangles,vertices,textures,maximumSkinOverflowMetres:overflow};
  });

  it('supports ordinary feet and a swept shoulder width all along the flat carpet and open vestibule',()=>{
    const list=meshes(cabin.root),F=jet.floorY;
    const floorFeet=[[-.63,jet.door.z],[0,-4.54],[0,-4.02],[.1,-1.90],[-.1,-.82],[.1,.32],[0,1.42],[-.1,2.43],[0,3.34]];
    let leastHeadroom=Infinity;
    for(const [x,z] of floorFeet){
      const support=cpuRay(list,v(x,F+.055,z),v(0,-1,0),.10)[0];expect(support,`carpet at ${x},${z}`).toBeTruthy();
      expect(support.point.y).toBeCloseTo(F,4);
      const roof=cpuRay(list,v(x,F+1.51,z),v(0,1,0),.6)[0];
      if(Math.abs(x)<.4){expect(roof).toBeTruthy();leastHeadroom=Math.min(leastHeadroom,roof.point.y-F);}
      for(const h of [.17,.46,.74,1.09,1.44]) for(const side of [-1,1])
        expect(cpuRay(list,v(x,F+h,z),v(side,0,0),layout.walk.bodyRadius),`shoulder blocked at ${x},${h},${z}`).toHaveLength(0);
    }
    expect(leastHeadroom).toBeGreaterThan(1.82);report.clearHeightMetres=leastHeadroom;
    // A probe into the sideboard passes the rolled metal top and lands on the
    // rubber bottom of the well six centimetres lower, not on a black decal.
    for(const side of [-1,1]){
      const cup=cpuRay(list,v(side*1.075,F+.78,1.38),v(0,-1,0),.20)[0];
      const ledge=cpuRay(list,v(side*1.075,F+.78,1.50),v(0,-1,0),.20)[0];
      expect(ledge.point.y-cup.point.y).toBeGreaterThan(.052);
    }
    // A real seated observer is surrounded by actual front and back stock: the
    // first two club rows face each other, not six seats with matching backs.
    for(const [z,facing] of [[-1.90,1],[.32,-1],[2.43,-1]]) for(const side of [-1,1]) {
      const hit=cpuRay([mesh(cabin.root,'exec-cabin-lining-and-seats')],v(side*.66,F+.86,z+facing*.72),v(0,0,-facing),1.10)[0];
      expect(hit).toBeTruthy();expect(hit.face!.normal.z*facing).toBeGreaterThan(.7);
      const col=hit.object as THREE.Mesh,vertex=hit.face!.a,c=col.geometry.getAttribute('color');
      expect(c.getX(vertex)).toBeGreaterThan(.55); // upholstered FACE, not pedestal/pocket/pillar
    }
    // Even live-stick diagonal input into the club table remains inside the
    // traversable union. Door and left-seat actions are unambiguously different.
    let p=layout.entry as {x:number;z:number};expect(executiveCabinActionAt(p)).toBeNull();
    for(let i=0;i<125;i++)p=stepExecutiveCabinWalk(p,.075,.075);
    expect(p.x).toBeLessThanOrEqual(layout.walk.aisle.maxX);expect(p.z).toBeCloseTo(layout.walk.aisle.maxZ);
    for(let i=0;i<120;i++)p=stepExecutiveCabinWalk(p,0,-.075);expect(executiveCabinActionAt(p)).toBe('pilot');
    p=stepExecutiveCabinWalk(layout.entry,-.56,0);expect(executiveCabinActionAt(p)).toBe('door');
    p=stepExecutiveCabinWalk(p,0,-1);expect(p.z).toBe(layout.walk.vestibule.minZ);expect(executiveCabinActionAt(p)).not.toBe('pilot');
    expect(stepExecutiveCabinWalk(p,NaN,0)).toEqual(p);
    expect(layout.pilotPath[0].y).toBeCloseTo(F+layout.standingEyeHeight);expect(layout.pilotPath.at(-1)).toMatchObject(layout.driverEye);
    for(let i=1;i<layout.pilotPath.length;i++){
      const a=layout.pilotPath[i-1],b=layout.pilotPath[i],start=v(a.x,a.y,a.z),d=v(b.x-a.x,b.y-a.y,b.z-a.z);
      expect(cpuRay(list,start,d,d.length()+.06),`transfer crosses stock on ${i}`).toHaveLength(0);
    }
  });

  it('uses the installed exterior panes in every punched liner, an open port doorway, and no opaque stock on the level forward horizon',()=>{
    neutral();const all=posedMeshes(airframe.root),pane=mesh(airframe.root,'skylark-clear-glazing');
    expect(pane.material.transparent).toBe(true);expect(pane.material.depthWrite).toBe(false);expect(pane.material.opacity).toBeLessThan(.25);
    let swept=0,forward=0;
    for(const side of [-1,1])for(const z of jet.windows.z)for(const [dz,dy] of [[0,0],[-.16,.084],[.16,-.084]]){
      // Start beside the trim, not on its surface and not on an arbitrary seatback.
      const h=cpuRay(all,v(side*.923,jet.windows.y+dy,z+dz),v(side,0,0),.54)[0];
      expect(h?.object.name,`side ${side} z${z} ${dz},${dy}`).toBe(pane.name);swept++;
    }
    for(const z of [-.23,0,.23])for(const h of [.31,.91,1.45]){
      const from=v(-.40,jet.floorY+h,jet.door.z+z);
      expect(cpuRay(all,from,v(-1,0,0),1.05),`open door ${z},${h}`).toHaveLength(0);
    }
    for(const yaw of [-.085,-.04,0,.04,.085])for(const rise of [-.026,0,.026]){
      const hits=cpuRay(all,eye,v(Math.sin(yaw),rise,-Math.cos(yaw)),16);
      expect(hits[0]?.object.name,`horizon ${yaw},${rise}`).toBe(pane.name);
      expect(hits.every(h=>h.object===pane)).toBe(true);forward++;
    }
    report.optics={panes:jet.windows.z.length*2,innerWindowRays:swept,horizonRays:forward,blocked:0,paneOpacity:pane.material.opacity};
  });

  it('reads the real controller twice from the lit segments, with independent bank and pitch changes on both attitude glasses',()=>{
    const s:VillaFlightState={...state(),x:650,y:83,z:-44,groundY:1,heading:1.507,speed:42,airborne:true,throttle:.65,phase:'scenic'};
    const verify=()=>{
      airframe.update(s,0,.8);const readings=decode(airframe.root),h=String((Math.round(s.heading*180/Math.PI)+360)%360).padStart(3,'0');
      const expected={knots:String(Math.round(s.speed*3600/1852)),aglFeet:String(Math.round((s.y-s.groundY)/.3048)),heading:h};
      expect(readings[0]).toEqual(expected);expect(readings[2]).toEqual(expected);expect(readings[1].heading).toBe(h);return expected;
    };
    const before=verify();for(let i=0;i<100;i++)advanceVillaFlight(s,{pitch:.6,bank:.72,power:.7,brake:false},1/30);
    const after=verify();for(const key of ['knots','aglFeet','heading'] as const)expect(after[key]).not.toBe(before[key]);
    const director=mesh(cabin.root,'exec-avionics-flight-director').geometry.getAttribute('position') as THREE.BufferAttribute;
    const ink=(off:number)=>{let area=0;for(let i=off;i<off+12;i+=3)area+=Math.abs((director.getX(i+1)-director.getX(i))*(director.getY(i+2)-director.getY(i))-(director.getY(i+1)-director.getY(i))*(director.getX(i+2)-director.getX(i)))/2;return area;};
    cabin.update({...s,pitch:0,bank:0});const level=ink(0);expect(ink(48)).toBeCloseTo(level,6);
    cabin.update({...s,pitch:.11,bank:0});expect(ink(0)).toBeLessThan(level*.64);expect(ink(48)).toBeCloseTo(ink(0),6);
    cabin.update({...s,pitch:0,bank:.26});
    const dx=director.getX(13)-director.getX(12),dy=director.getY(13)-director.getY(12);
    expect(dy/dx).toBeCloseTo(Math.tan(.26),2); // positive bank -> right side of miniature horizon rises
    director.clearUpdateRanges(); // simulate a completed GPU submission, then two cached frames
    cabin.update({...s,pitch:0,bank:.29});cabin.update({...s,pitch:0,bank:.29,x:s.x+2});
    expect(director.updateRanges).toEqual([{start:0,count:288},{start:288,count:36}]);
    const dynamic=mesh(cabin.root,'exec-avionics-numerals').geometry,version=dynamic.index!.version;
    cabin.update({...s,pitch:0,bank:.26},1);expect(dynamic.index!.version).toBe(version); // night does not upload digits
    const expected8={...s,speed:88*1852/3600,y:s.groundY+888*.3048,heading:-72*Math.PI/180};cabin.update(expected8);
    expect(decode(cabin.root)[0]).toEqual({knots:'88',aglFeet:'888',heading:'288'});
    report.controller={before,after};
  });

  it('projects real principal glyphs and measures day/night contrast and first-hit visibility with the ordinary camera',()=>{
    const s=neutral(),view=villaFlightView(s),root=airframe.root;
    const nums=mesh(root,'exec-avionics-numerals'),print=mesh(root,'exec-avionics-print');
    // Fill the bottom bands with 8s so visibility probes cover ALL seven segment positions.
    s.speed=88*1852/3600;s.y=888*.3048;s.groundY=0;
    const measurements:{viewport:number[];smallestPrincipalDigitPx:number;strokePx:number}[]=[];
    const p=nums.geometry.getAttribute('position'),field=nums.geometry.userData.fields.find((f:{screen:number;key:string})=>f.screen===0&&f.key==='aglFeet');
    const origin=field.start+42; // second position of a four-place 888 is a lit '8'
    for(const [w,h] of [[2560,1080],[1600,900],[1280,800],[844,390],[390,844],[320,568]]){
      const camera=new THREE.PerspectiveCamera(view.fov,w/h,.08,3300);camera.position.copy(eye);
      camera.rotation.set(view.pitch,view.yaw,view.roll,'YXZ');camera.updateMatrixWorld();
      const project=(i:number)=>new THREE.Vector3().fromBufferAttribute(p,i).project(camera);
      const letters=Array.from({length:42},(_,j)=>project(origin+j)),ys=letters.map(v=>v.y);
      const size=(Math.max(...ys)-Math.min(...ys))*h/2;
      // Height and stroke are measured on the actual emitting hexagonal strips,
      // not nominal bitmap glyph em or HUD pixels. Triangles winding to the
      // viewer reads correctly from left to right rather than mirror-reversed.
      const top=Array.from({length:6},(_,j)=>project(origin+j)),stroke=(Math.max(...top.map(q=>q.y))-Math.min(...top.map(q=>q.y)))*h/2;
      expect(project(origin+42).x).toBeGreaterThan(project(origin).x);expect(size).toBeGreaterThan(13);expect(stroke).toBeGreaterThan(1.65);
      const visible=w/h>1.85?['pfd-left','map','pfd-right']:w/h>1.3?['pfd-left','map']:['pfd-left'];
      for(const id of visible){
        const cut=print.geometry.userData.cabinSections.find((s:{name:string})=>s.name===id);
        const attr=print.geometry.getAttribute('position'),idx=print.geometry.index!;
        for(let n=cut.start;n<cut.start+cut.count;n+=3){const q=new THREE.Vector3().fromBufferAttribute(attr,idx.getX(n)).project(camera);
          expect(Math.abs(q.x)).toBeLessThan(.999);expect(Math.abs(q.y)).toBeLessThan(.95);}
      }
      measurements.push({viewport:[w,h],smallestPrincipalDigitPx:+size.toFixed(2),strokePx:+stroke.toFixed(2)});
    }
    const ratios:number[]=[];let probed=0;
    for(const night of [0,1]){
      airframe.update(s,0,night);root.updateMatrixWorld(true);
      const all=posedMeshes(root),offset=v(0,s.y,0),actualEye=eye.clone().add(offset);
      const active=new Set(nums.geometry.index!.array.slice(0,nums.geometry.drawRange.count));
      for(const f of nums.geometry.userData.fields){
        const place=f.key==='heading'?2:1;
        for(let seg=0;seg<7;seg++){
          const n=f.start+(place*7+seg)*6;
          const target=new THREE.Vector3();for(let j=0;j<6;j++)target.add(new THREE.Vector3().fromBufferAttribute(p,n+j));target.multiplyScalar(1/6).add(offset);
          const delta=target.sub(actualEye),h=cpuRay(all,actualEye,delta,delta.length()+.035)[0];
          expect(h?.object.name,`${f.screen} ${f.key} ${seg} at night ${night}`).toBe(active.has(n)?nums.name:print.name);probed++;
        }
      }
      const light=(c:THREE.Color)=>.2126*c.r+.7152*c.g+.0722*c.b;
      const colour=(g:THREE.BufferGeometry,i:number)=>{const a=g.getAttribute('color');return new THREE.Color(a.getX(i),a.getY(i),a.getZ(i));};
      const target=v(-.435-.178,2.30-.088,-5.93+.19*.088+.0015).add(offset),dir=target.clone().sub(actualEye);
      const paper=cpuRay(all,actualEye,dir,dir.length()+.025)[0];expect(paper.object).toBe(print);
      const ratio=(.05+light(colour(nums.geometry,origin).multiply(nums.material.color)))/(.05+light(colour(print.geometry,paper.face!.a).multiply(print.material.color)));
      expect(ratio).toBeGreaterThan(6.5);ratios.push(+ratio.toFixed(2));
    }
    report.display={measurements,segmentSightlines:probed,occluded:0,dayNightContrast:ratios};
  });

  it('keeps independent instruments and releases each instance-owned buffer and material just once',()=>{
    const a=createExecutiveCabin(),b=createExecutiveCabin(),s=state();new THREE.Group().add(a.root);
    const g=mesh(a.root,'exec-avionics-numerals').geometry,idx=g.index!,pos=g.getAttribute('position') as THREE.BufferAttribute;
    const fixedVersion=pos.version,oldIndices=idx.array,oldPositions=pos.array,resources=new Map<THREE.EventDispatcher,number>();
    for(const m of meshes(a.root))for(const r of [m.geometry,m.material as THREE.Material]){
      if(resources.has(r))continue;resources.set(r,0);r.addEventListener('dispose',()=>resources.set(r,resources.get(r)!+1));}
    a.update({...s,speed:28.2,heading:-.55,y:56});const v=idx.version;
    a.update({...s,speed:28.2,heading:-.55,y:56},1);expect(idx.version).toBe(v);expect(pos.version).toBe(fixedVersion);
    expect(idx.array).toBe(oldIndices);expect(pos.array).toBe(oldPositions);expect(decode(b.root)[0]).toEqual({knots:'0',aglFeet:'0',heading:'000'});
    expect(mesh(b.root,'exec-avionics-numerals').geometry).not.toBe(g);
    a.dispose();a.dispose();expect(a.root.parent).toBeNull();expect(a.root.children).toHaveLength(0);expect([...resources.values()]).toEqual(Array(resources.size).fill(1));
    expect(()=>a.update(s,0)).not.toThrow();b.dispose();
  });
});
