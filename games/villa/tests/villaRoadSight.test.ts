import * as THREE from 'three';
import {createVillaRoadPanels} from '../src/villaRoadPanels.js';
import { describe, expect, it, beforeAll, afterAll } from 'vitest';

import { VILLA_ROAD_SIGHT, villaRoadGear, villaRoadView } from '../src/villaRoadSight.js';
import { villaTerrainOrientation } from '../src/villaEstateLayout.js';
import { villaCabinTravelButton } from '../src/villaCabinTravel.js';
import { villaDrivingTouchLayout } from '../src/villaTouchUi.js';
import { cameraFor, glyphBounds, panelGrid, px, roadFixture, roadSlopes, sizes, v } from './villaRoadSightStudy.js';

const rect=(x:number,y:number,w:number,h:number)=>new THREE.Box2(new THREE.Vector2(x,y),new THREE.Vector2(x+w,y+h));
function reserveTouch(box:THREE.Box2,w:number,h:number,inset:number) {
  // The painted controls and the stick come from the game's OWN touch layout,
  // so this study never repeats a position the game has moved.
  const safe={left:inset,right:inset,bottom:inset},nav=villaCabinTravelButton(w,h,1,safe,true,true,true);
  const layout=villaDrivingTouchLayout(w,h,1,{top:0,right:inset,bottom:inset,left:inset},true);
  for(const b of [rect(nav.x,nav.y,nav.w,nav.h),...layout.buttons.map(b=>rect(b.x,b.y,b.w,b.h))])
    expect(box.intersectsBox(b),'head unit under a painted touch button').toBe(false);
  for(const [x,y,r] of [[layout.stick.x,layout.stick.y,52],[layout.use.x,layout.use.y,layout.use.radius]])
    expect(box.distanceToPoint(new THREE.Vector2(x,y)),'joystick/exit over the panel').toBeGreaterThan(r);
}
const report=!!process.env.VILLA_ROAD_SIGHT_REPORT;

describe.each(['car','pickup','suv'] as const)('%s physical driver visibility',id=>{
  let f:ReturnType<typeof roadFixture>,sheet:THREE.Mesh,grid:THREE.Vector3[];
  const s=VILLA_ROAD_SIGHT[id];
  // Survey physical millimetre datums independently of the two moving readout selectors. Identical coverage
  // pattern on the old and new builds: 145 points inside a digital lens or 97 on each full analog dial face.
  beforeAll(()=>{f=roadFixture(id);sheet=f.roadMeshes.find(m=>m.userData.roadReadouts)!;
    grid=id==='car'?panelGrid(false,[.430],1.046,.632,.16,0,.142,.031):id==='pickup'?panelGrid(true,[.700,.340],1.430,.950,.13,0,.0659,.0659):
      panelGrid(false,[.508],1.236,.587,.19,.015,.156,.038);});
  afterAll(()=>f.dispose());
  const cam=(w=896,h=560)=>cameraFor(villaRoadView(id,f.state,f.state.yaw+Math.PI,s.pitch),w,h);
  const home=()=>{Object.assign(f.state,f.spec.create());f.update();};
  const gearIndices=(key:'speed'|'gear')=>{const {start,count}=sheet.userData.roadReadouts[key];return Array.from(sheet.geometry.index!.array.slice(start,start+count));};
  const lit=(key:'speed'|'gear',eye:THREE.PerspectiveCamera)=>{
    const range=sheet.userData.roadReadouts[key],{ink}=glyphBounds(sheet,eye,896,560,key);let visible=0;
    for(const p of ink){const dir=p.clone().sub(eye.position),distance=dir.length(),hit=f.cast(eye.position,dir.normalize(),distance+.001)[0];
      if(hit?.object===sheet&&hit.faceIndex!*3>=range.start&&hit.faceIndex!*3<range.start+range.count&&Math.abs(hit.distance-distance)<.0001)visible++;
    }expect(ink.length).toBeGreaterThan(10);expect(visible,`${key}: depth-tested lit triangles`).toEqual(ink.length);
  };

  it('keeps the whole scale, numerals and range legible through the steering sweep, including opposing real road grades',()=>{
    home();expect(grid).toHaveLength(id==='pickup'?194:145);const slopes=roadSlopes();
    expect(Math.tan(villaTerrainOrientation(slopes[0].x,slopes[0].z,slopes[0].yaw).pitch)*Math.tan(villaTerrainOrientation(slopes[1].x,slopes[1].z,slopes[1].yaw).pitch)).toBeLessThan(-.0016);
    const envelope=grid.slice();
    if(id==='pickup')for(const cx of [.700,.340])for(let a=0;a<36;a++){
      const y=.086*Math.sin(a*Math.PI/18);envelope.push(v(cx+.086*Math.cos(a*Math.PI/18),1.430+y,.942+.13*y));
    }
    for(const [stage,pose] of [f.spec.create(),...slopes].entries()){
      Object.assign(f.state,pose,{speed:88/3.6,steering:0});f.update();const camera=cam();
      // Include the notoriously bad intermediate spoke angles, not just a centred wheel and two lock stops.
      for(const steer of [-1,-.60,-.50,-.40,-.25,0,.25,.40,.50,.60,1]){
        f.state.steering=steer*f.spec.limits.maxSteer;f.update();
        const bad=grid.filter(p=>{const ray=f.sight(camera,p,id==='pickup'?.011:.003);return !ray.visible || (id!=='pickup'&&ray.hit!==sheet);});
        expect(bad.map(p=>p.toArray()),`blocked face samples at steering ${steer}`).toEqual([]);
        lit('speed',camera);lit('gear',camera);
        if(id==='pickup'){
          const angle=(-134+88*268/140)*Math.PI/180,bearing=Math.PI-Math.round(pose.yaw*180/Math.PI)*Math.PI/180;
          for(const [cx,a] of [[.700,angle],[.340,bearing]])for(const r of [.030,.052]){
            const y=r*Math.cos(a),p=f.root.localToWorld(v(cx-r*Math.sin(a),1.430+y,.9491+.13*y));
            expect(f.cast(camera.position,p.sub(camera.position).normalize())[0]?.object.name).toBe('speed-and-bearing-pointers');
          }
        }
      }
      f.state.steering=0;f.update();
      // See the lane centre near the bonnet and the entire lane at driving distances, not just a patch of sky.
      // The wide truck casting may graze the FAR passenger-side edge at 12 m, not the centre/driver edge.
      const lane=(x:number,z:number)=>{const p=f.root.localToWorld(v(x,.08,z)),dir=p.sub(camera.position).normalize(),hits=f.cast(camera.position,dir);
        return hits.length>0&&hits.every(h=>(h.object as THREE.Mesh<THREE.BufferGeometry,THREE.Material>).material.transparent);};
      let open=0;for(const z of [12,20,32])for(const x of [-1.4,0,1.4]){const visible=lane(x,z);if(visible)open++;
        if(id!=='pickup'||x!==-1.4||z!==12)expect(visible,`blocked lane at ${x},${z}`).toBe(true);}
      // Survey to 36 m, then bisect the last obscured interval. A gap nearer than a second obstruction is
      // not continuous forward visibility. The three coordinates are right edge / centre / driver-side edge.
      const nearest=[-1.4,0,1.4].map(x=>{let lo=3,hi=3.25;for(let z=3;z<=36;z+=.25)if(!lane(x,z)){lo=z;hi=z+.25;}
        for(let j=0;j<10;j++){const m=(lo+hi)/2;if(lane(x,m))hi=m;else lo=m;}return hi;});
      expect(nearest[0]).toBeLessThan(id==='pickup'?16:12);expect(nearest[1]).toBeLessThan(12);expect(nearest[2]).toBeLessThan(12);
      if(report)console.info(`${id} grade:${stage} | lane ${open}/9 | continuous road right/centre/left ${nearest.map(n=>n.toFixed(2)).join('/')}m`);
      for(const [w,h] of sizes){const view=cam(w,h),bounds=new THREE.Box2();
        for(const p of envelope){const [x,y]=px(f.root.localToWorld(p.clone()),view,w,h);bounds.expandByPoint(new THREE.Vector2(x,y));}
        const speed=glyphBounds(sheet,view,w,h,'speed').box,gear=glyphBounds(sheet,view,w,h,'gear').box;
        bounds.union(speed).union(gear);expect(bounds.min.x).toBeGreaterThan(5);expect(bounds.max.x).toBeLessThan(w-5);
        expect(bounds.min.y).toBeGreaterThan(.49*h);expect(bounds.max.y).toBeLessThan(.76*h);
        const speedPx=speed.max.y-speed.min.y,gearPx=gear.max.y-gear.min.y;
        expect(speedPx).toBeGreaterThan(h*.052);expect(gearPx).toBeGreaterThan(h*.045);
        if(w===320||w===844)for(const safe of [0,20])reserveTouch(bounds.clone().expandByScalar(2),w,h,safe);
        const window=f.windshield(view);expect(window,`${w}x${h}: unobstructed FRONT glass / entire frame`).toBeGreaterThan(w===320?.495:.345);
        if(report)console.info(`${id} grade:${stage} ${w}x${h} | face ${grid.length}/${grid.length}, all lit speed + gear triangles visible | height ${speedPx.toFixed(1)} / ${gearPx.toFixed(1)}px | clear windscreen ${(100*window).toFixed(1)}%`);
      }
    }
  },60000);

  it('shows the real signed physics state using stable, high-contrast day/night ink, including the hundreds place and parked range',()=>{
    home();const geometry=sheet.geometry,index=geometry.index!,pos=geometry.getAttribute('position'),ranges=sheet.userData.roadReadouts;
    const m=sheet.material as THREE.MeshBasicMaterial;
    expect(m).toBeInstanceOf(THREE.MeshBasicMaterial);expect(m.toneMapped).toBe(false);expect(m.depthTest&&m.depthWrite).toBe(true);expect(sheet.renderOrder).toBe(0);
    const luminance=(key:string)=>{const i=index.getX(ranges[key].start),color=geometry.getAttribute('color');return .2126*color.getX(i)+.7152*color.getY(i)+.0722*color.getZ(i);};
    for(const key of ['speed','gear'])expect((luminance(key)+.05)/(luminance('paper')+.05)).toBeGreaterThan(7);
    const renders:Record<string,{speed:number[];gear:number[]}>={};
    for(const [speed,brake,label] of [[0,false,'D0'],[88/3.6,false,'D88'],[128/3.6,false,'D128'],[-8/3.6,true,'R8'],[8/3.6,true,'D8'],[0,true,'P0']] as const){
      Object.assign(f.state,{speed,handbrake:brake,steering:label==='P0'?-f.spec.limits.maxSteer:.24});f.update();lit('speed',cam());lit('gear',cam());
      renders[label]={speed:gearIndices('speed'),gear:gearIndices('gear')};
      expect(geometry.index).toBe(index);expect(geometry.getAttribute('position')).toBe(pos);expect(villaRoadGear(speed,brake)).toBe(label[0]);
    }
    expect(renders.D128.speed).not.toEqual(renders.D88.speed);expect(new Set(renders.D128.speed.map(i=>Math.floor((i-Math.min(...renders.D128.speed))/(7*12)))).size).toBe(3);
    expect(renders.R8.speed).toEqual(renders.D8.speed);expect(renders.D0.speed).toEqual(renders.P0.speed);
    expect(renders.D8.gear).toEqual(renders.D0.gear);expect(new Set([renders.D0.gear,renders.R8.gear,renders.P0.gear].map(a=>a.join(','))).size).toBe(3);
    const version=index.version;f.update();expect(index.version).toBe(version);expect(index.updateRanges[0].start).toBeGreaterThan(0); // unchanged mask wasn't re-uploaded
    if(id==='pickup'){
      // Every native scale stroke, not the enamel disk triangulated underneath the bezel. The moving needle
      // is entitled to point at a tick; the wheel, casting and bezel are not entitled to hide one.
      const tones=[0x28352c,0xf2deba].map(n=>new THREE.Color(n)),needle=f.root.getObjectByName('speed-and-bearing-pointers')!,eye=cam().position;
      const blocked:number[][]=[];let ink=0;
      for(const batch of f.roadMeshes){if(!(batch.material instanceof THREE.MeshBasicMaterial)||!batch.geometry.userData.villaRigidBatch)continue;
        const stock=batch.geometry,cols=stock.getAttribute('color'),positions=stock.getAttribute('position');if(!cols)continue;
        for(let i=0;i<positions.count;i+=3){if(!tones.some(c=>Math.abs(c.r-cols.getX(i))+Math.abs(c.g-cols.getY(i))+Math.abs(c.b-cols.getZ(i))<.0001))continue;
          ink++;const p=new THREE.Vector3();for(let j=0;j<3;j++)p.add(new THREE.Vector3().fromBufferAttribute(positions,i+j));batch.localToWorld(p.multiplyScalar(1/3));
          const dir=p.clone().sub(eye),distance=dir.length(),hit=f.cast(eye,dir.normalize(),distance+.001)[0];
          if(!hit||(hit.object!==needle&&(hit.object!==batch||Math.abs(hit.distance-distance)>.0002)))blocked.push(f.root.worldToLocal(p).toArray());
        }
      }expect(ink).toBeGreaterThan(150);expect(blocked).toEqual([]);
    }
  });

  it('fits the actual physical wheel and binnacle beneath the glazing and transports an unencumbered head in free look',()=>{
    home();const camera=cam(),eye=camera.position,localVector=(x:number,y:number,z:number)=>v(x,y,z).transformDirection(f.root.matrixWorld);
    const roof=f.cast(eye,localVector(0,1,0))[0];expect(roof.distance).toBeGreaterThan(.14);
    const head=eye.clone().addScaledVector(localVector(0,1,0),-.07),back=f.cast(head,localVector(0,0,-1))[0];expect(back.distance).toBeGreaterThan(.14);
    const cushion=f.cast(eye,localVector(0,-1,0))[0];expect(cushion.distance).toBeGreaterThan(.58);expect(cushion.distance).toBeLessThan(.84);
    for(const side of [-1,1])expect((f.cast(eye,localVector(side,0,0))[0].object as THREE.Mesh<THREE.BufferGeometry,THREE.Material>).material.transparent).toBe(true);
    // Every surveyed point on the instrument enclosure is under the OUTER windshield, not sticking out through it.
    const [lo,hi,cx,hw]=id==='car'?[.55,.78,.43,.17]:id==='pickup'?[.88,1.069,.52,.28]:[.50,.70,.51,.18];
    for(let i=-6;i<=6;i++)for(let j=0;j<=12;j++){
      const x=cx+hw*i/6,z=lo+(hi-lo)*j/12,first=f.cast(f.root.localToWorld(v(x,2.4,z)),localVector(0,-1,0))[0];
      expect((first.object as THREE.Mesh<THREE.BufferGeometry,THREE.Material>).material.transparent,`not under glass: ${x},${z}, ${first.object.parent?.name}`).toBe(true);
    }
    const radius=id==='car'?.174:id==='pickup'?.183:.19;
    for(const k of [-1,-.4,0,.4,1]){f.state.steering=k*f.spec.limits.maxSteer;f.update();
      // Traversing the rim along its mounted shaft axis must find its real grip, not a dash casting, seat or fascia.
      for(let i=0;i<32;i++){
        const a=i*Math.PI/16,origin=f.wheel.localToWorld(v(radius*Math.cos(a),radius*Math.sin(a),-.044));
        const hits=f.cast(origin,v(0,0,1).transformDirection(f.wheel.matrixWorld),.089);
        expect(hits.length).toBeGreaterThan(0);expect(hits.every(h=>!!f.wheel.getObjectById(h.object.id)),`intersecting wheel at ${a}`).toBe(true);
      }
    }
    Object.assign(f.state,roadSlopes()[0]);f.update();for(const [yaw,pitch] of [[.85,.28],[-1.2,-.53],[Math.PI,.17]]){
      const q= villaRoadView(id,f.state,f.state.yaw+Math.PI+yaw,pitch),c=cameraFor(q,320,568);
      expect(c.position.distanceTo(f.root.localToWorld(v(s.x,s.y,s.z)))).toBeLessThan(1e-8);
      const orientation=f.root.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch,Math.PI+yaw,0,'YXZ')));
      expect(c.quaternion.angleTo(orientation)).toBeLessThan(1e-6);expect(q.fov).toBe(64);
    }
  });

  it('matches the direct contact patch of both deformed front tyres through steering', () => {
    home();
    const tyres = f.roadMeshes.filter(m => m instanceof THREE.SkinnedMesh && m.geometry.morphAttributes.position?.length);
    expect(tyres).toHaveLength(2);
    for (const steer of [0, -.65, .75]) {
      f.state.steering = steer * f.spec.limits.maxSteer;
      f.update();
      for (const tyre of tyres) {
        // Approach from underneath, slightly off the joint between tread triangles.
        const from = tyre.localToWorld(v(.016, -.65, .029));
        const up = v(0, 1, 0).transformDirection(tyre.matrixWorld);
        const expected = new THREE.Raycaster(from, up, .001, .65).intersectObject(tyre, false);
        const actual = f.cast(from, up, .65).filter(h => h.object === tyre);
        expect(expected.length).toBeGreaterThan(0);
        expect(actual.map(h => h.faceIndex)).toEqual(expected.map(h => h.faceIndex));
        actual.forEach((h, i) => expect(h.distance).toBeCloseTo(expected[i].distance, 9));
      }
    }
  });

  // Each fan runs the complete shut / raised / shut sequence. Compare
  // the unpartitioned reference on all 9 x 4 directions per pose and
  // require a visible change and an exact return in each interleaved fan.
  it.each([
    {first:-4},{first:-3},{first:-2}
  ])('matches the unpartitioned raycast on the moving bonnet, fan starting at $first',({first})=>{
    home();
    const compare=()=>{
      const eye=cam().position, nearest:number[]=[];
      for(let i=first;i<=4;i+=3)for(const down of [.03,.13,.24,.40]){
        const d=v(i*.134,-down,1).normalize().transformDirection(f.root.matrixWorld);
        const actual=f.cast(eye,d),expected=new THREE.Raycaster(eye,d,.001,6).intersectObjects(f.roadMeshes,false);
        expect(actual.length).toBe(expected.length);
        for(let j=0;j<expected.length;j++){
          expect(actual[j].object.id).toBe(expected[j].object.id);
          expect(actual[j].faceIndex).toBe(expected[j].faceIndex);
          expect(actual[j].distance).toBeCloseTo(expected[j].distance,9);
        }
        nearest.push(...actual.map(h=>h.distance));
      }
      return nearest;
    };
    const shut=compare(),panels=createVillaRoadPanels();
    panels[id].front=true;f.update(panels,3);
    expect(compare()).not.toEqual(shut);
    panels[id].front=false;f.update(panels,5);
    expect(compare()).toEqual(shut);
  });
});
