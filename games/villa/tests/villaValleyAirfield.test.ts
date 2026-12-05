import * as THREE from 'three';
import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import { APRON_Y, addVillaValleyAirfield, VILLA_AIRFIELD_STANDS, VILLA_AIRFIELD_OBSTACLES } from '../src/villaValleyAirfield.js';
import { VILLA_ESTATE_BOUNDS } from '../src/villaEstateLayout.js';
import { VILLA_AIRFIELD as field, VILLA_RUNWAY_MARKINGS, VILLA_TAXIWAYS, villaAirfieldX as xGrid, villaAirfieldPavementContains,
  VILLA_APRON_CAR_PARK, VILLA_APRON_CAR_PARK_MID, VILLA_APRON_CAR_PARK_NORTH, VILLA_APRON_NORTH_ALLEY, VILLA_APRON_NORTH_LINK,
  VILLA_APRON_SERVICE_ROAD, VILLA_APRON_SERVICE_ROAD_EAST, VILLA_PRIVATE_AIRCRAFT, VILLA_PRIVATE_BRANCHES,
  VILLA_PRIVATE_PROMENADE, VILLA_PRIVATE_PIVOT, VILLA_PRIVATE_STANDS, VILLA_PRIVATE_TAXI_BACK, VILLA_PRIVATE_TAXI_CLEARANCE,
  VILLA_PRIVATE_TAXI_OUT, VILLA_PRIVATE_WING_HEADROOM,
  villaPrivateWingUnderside } from '../src/villaAirfieldLayout.js';

const scene=new THREE.Scene(),parts:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[]=[];
let air:THREE.Group,ground:THREE.Mesh,fleet:THREE.Mesh;
const down=(mesh:THREE.Object3D,x:number,z:number,y=25)=>new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(0,-1,0),0,40).intersectObject(mesh,true)[0];
const tint=(h:THREE.Intersection)=>{const face=h.face!,c=(h.object as THREE.Mesh).geometry.getAttribute('color');return new THREE.Color(c.getX(face.a),c.getY(face.a),c.getZ(face.a)).getHex();};
beforeAll(()=>{air=addVillaValleyAirfield(scene);scene.updateMatrixWorld(true);air.traverse(o=>{if(o instanceof THREE.Mesh)parts.push(o);});[ground,fleet]=parts;});
afterAll(()=>{for(const g of new Set(parts.map(o=>o.geometry)))g.dispose();for(const m of new Set(parts.map(o=>o.material)))m.dispose();scene.clear();});

describe('the static regional airport outside the eastern fence',()=>{
  it('keeps all submitted vertices out of the play area in two opaque batches, without a photo plane, extra lights or texture',()=>{
    expect(parts).toHaveLength(2);expect(new Set(parts.map(p=>p.material)).size).toBe(1);
    let count=0,invalid=0;const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),n=a.clone();
    for(const m of parts){const g=m.geometry,p=g.getAttribute('position'),norm=g.getAttribute('normal'),index=g.index;
      expect(m.material.vertexColors&&!m.material.transparent&&!m.material.map&&!m.castShadow&&!m.receiveShadow&&m.frustumCulled).toBe(true);
      for(let j=0;j<(index?.count??p.count);j+=3){const id=(k:number)=>index?.getX(j+k)??j+k;
        a.fromBufferAttribute(p,id(0));b.fromBufferAttribute(p,id(1));c.fromBufferAttribute(p,id(2));
        if(Math.min(a.x,b.x,c.x)<VILLA_ESTATE_BOUNDS.maxX+10)invalid++;
        const f=b.sub(a).cross(c.sub(a));if(f.lengthSq()<1e-16)invalid++;f.normalize();
        for(let k=0;k<3;k++){n.fromBufferAttribute(norm,id(k));if(!Number.isFinite(n.lengthSq())||Math.abs(n.length()-1)>.001||f.dot(n)<-.001)invalid++;}count++;}
    }
    // The field now carries a 900 m runway, a full-length parallel taxiway, five
    // connectors, a private apron with five marked stands, a six metre promenade,
    // an apron service road and a car park, all submitted in under 19,000
    // triangles.
    expect(invalid).toBe(0);expect(count).toBeLessThan(19_000);expect(air.children.every(o=>o instanceof THREE.Group)).toBe(true);
  });
  it('grounds three physically different parked planes on nine gear bearings, leaving clear space between wing and nose gear',()=>{
    expect(VILLA_AIRFIELD_STANDS.map(s=>s.kind)).toEqual(['regional','commuter','club']);
    const p=fleet.geometry.getAttribute('position'),near=new Map<string,Set<string>>();
    for(const stand of VILLA_AIRFIELD_STANDS)near.set(stand.kind,new Set());
    for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)-APRON_Y)<.006){
      const x=p.getX(i),z=p.getZ(i),s=VILLA_AIRFIELD_STANDS.reduce((a,b)=>Math.hypot(x-a.x,z-a.z)<Math.hypot(x-b.x,z-b.z)?a:b);
      const dx=x-s.x,dz=z-s.z,lx=dx*Math.cos(s.yaw)-dz*Math.sin(s.yaw),lz=dx*Math.sin(s.yaw)+dz*Math.cos(s.yaw);
      near.get(s.kind)!.add(lz>1?'fore':lx<0?'port':'starboard');expect(down(ground,x,z,APRON_Y+.12)!.point.y).toBeCloseTo(APRON_Y,2);
    }
    const roofs:number[]=[];
    for(const s of VILLA_AIRFIELD_STANDS){expect(near.get(s.kind)).toEqual(new Set(['fore','port','starboard']));
      const c=Math.cos(s.yaw),sn=Math.sin(s.yaw),sample=(x:number,z:number)=>down(fleet,s.x+x*c+z*sn,s.z-x*sn+z*c);
      roofs.push(sample(0,0)!.point.y);
      for(const hand of [-1,1]){expect(sample(hand*(s.kind==='club'?3:6),s.kind==='regional'?-1:0)).toBeDefined();
        expect(sample(hand*(s.kind==='club'?3:6),s.kind==='club'?2.1:5.4)).toBeUndefined();}
    }
    expect(roofs[0]).toBeGreaterThan(roofs[1]+.45);expect(roofs[1]).toBeGreaterThan(roofs[2]+1);
  });
  it('faces a glazed entrance and supported canopy towards the actual new landside arrival, not the runway',()=>{
    const face=(x:number,y:number)=>new THREE.Raycaster(new THREE.Vector3(x,APRON_Y+y,75),new THREE.Vector3(0,0,-1),0,15).intersectObject(ground)[0];
    const x=field.terminal.x,door=face(x+.46,1.65),handle=face(x+.148,1.21),sign=face(x+2.83,3.47),canopy=down(ground,x-3,65.88);
    expect(tint(door)).toBe(0x537582);expect(handle.point.z-door.point.z).toBeGreaterThan(.085);
    expect(sign.point.z).toBeGreaterThan(65.95);expect(tint(sign)).toBe(0x314f52);expect(canopy!.point.y-APRON_Y).toBeGreaterThan(3.10);
  });
  it('lays stripes on an open runway, connects each taxiway to the apron and gives the tower an elevated glazed cab',()=>{
    const {runway}=field,x=(runway.minX+runway.maxX)/2;
    const stripe=down(ground,x,8)!,gap=down(ground,x,13)!,side=down(ground,runway.minX+VILLA_RUNWAY_MARKINGS.edgeInset,6)!;
    expect(tint(stripe)).toBe(0xe6ddc5);expect(tint(side)).toBe(tint(stripe));expect(tint(gap)).not.toBe(tint(stripe));
    expect(stripe.point.y-gap.point.y).toBeGreaterThan(.005);expect(down(fleet,x,8)).toBeUndefined();
    // Every connector is physically paved from the parallel taxiway to the
    // runway, on the render geometry and not only on the centreline predicate.
    for(const z of VILLA_TAXIWAYS){const c=field.connectors[VILLA_TAXIWAYS.indexOf(z)]!;
      for(const xx of [c.minX+1,(c.minX+c.maxX)/2,c.maxX-1]){
        expect(Math.abs(down(ground,xx,z)!.point.y-APRON_Y)).toBeLessThan(.04);
        expect(villaAirfieldPavementContains(xx,z)).toBe(true);}}
    const canopy=down(ground,xGrid(123.9),55.1)!,roof=down(ground,field.terminal.x+1.7,field.terminal.z)!;expect(canopy.point.y-roof.point.y).toBeGreaterThan(6.5);
    const glass=new THREE.Raycaster(new THREE.Vector3(xGrid(114),APRON_Y+10.5,55.1),new THREE.Vector3(1,0,0),0,9).intersectObject(ground)[0];expect(tint(glass)).toBe(0x536e7b);
    expect(runway.maxZ-runway.minZ).toBe(900);
    for(const z of [runway.minZ+3.9,runway.maxZ-3.9])expect(tint(down(ground,x+.68,z)!)).toBe(tint(stripe));
    // Taxi from the private stand on render geometry, not just a centreline
    // predicate: include two main-wheel tracks and the fillet / runway seam.
    for(let xx=field.privateStand.x;xx<=x;xx+=.42)for(const dz of [-1.2,0,1.2]){
      const z=field.taxiZ+dz;expect(villaAirfieldPavementContains(xx,z)).toBe(true);
      expect(Math.abs(down(ground,xx,z,APRON_Y+.10)!.point.y-APRON_Y)).toBeLessThan(.04);expect(down(fleet,xx,z)).toBeUndefined();
    }
  });
  it('taxies every player stand out to the taxiway clear of every other stand, the car park, the walkway and every building',()=>{
    type Rect={minX:number;maxX:number;minZ:number;maxZ:number};
    const KINDS=['willow','skylark','g650'] as const;
    const ac=(k:(typeof KINDS)[number])=>VILLA_PRIVATE_AIRCRAFT[k];
    const st=(k:(typeof KINDS)[number])=>VILLA_PRIVATE_STANDS.find(s=>s.kind===k)!;
    const hits=(a:Rect,b:Rect)=>a.minX<=b.maxX&&b.minX<=a.maxX&&a.minZ<=b.maxZ&&b.minZ<=a.maxZ;
    const gap=(a:Rect,b:Rect)=>{const dx=Math.max(0,Math.max(a.minX-b.maxX,b.minX-a.maxX)),dz=Math.max(0,Math.max(a.minZ-b.maxZ,b.minZ-a.maxZ));return Math.hypot(dx,dz);};
    // A convex plan panel against an axis-aligned rectangle, by separating axes.
    const polyHitsRect=(poly:{x:number;z:number}[],r:Rect)=>{
      const axes=[{x:1,z:0},{x:0,z:1}];
      for(let i=0;i<poly.length;i++){const a=poly[i]!,b=poly[(i+1)%poly.length]!,ex=b.x-a.x,ez=b.z-a.z,len=Math.hypot(ex,ez);if(len>0)axes.push({x:-ez/len,z:ex/len});}
      const rc=[{x:r.minX,z:r.minZ},{x:r.maxX,z:r.minZ},{x:r.maxX,z:r.maxZ},{x:r.minX,z:r.maxZ}];
      for(const axis of axes){const pa=poly.map(p=>p.x*axis.x+p.z*axis.z),pb=rc.map(p=>p.x*axis.x+p.z*axis.z);
        if(Math.max(...pa)<Math.min(...pb)||Math.max(...pb)<Math.min(...pa))return false;}
      return true;};
    // A route segment against a rectangle, by slab clipping.
    const segHitsRect=(a:{x:number;z:number},b:{x:number;z:number},r:Rect)=>{
      const dx=b.x-a.x,dz=b.z-a.z;let t0=0,t1=1;
      for(const [p,q] of [[-dx,a.x-r.minX],[dx,r.maxX-a.x],[-dz,a.z-r.minZ],[dz,r.maxZ-a.z]] as const){
        if(p===0){if(q<0)return false;continue;}
        const t=q/p;if(p<0){if(t>t1)return false;if(t>t0)t0=t;}else{if(t<t0)return false;if(t<t1)t1=t;}}
      return true;};
    /** The region an aircraft sweeps: its body and its FULL wingspan, driven
     * along the declared route of the wheel-contact reference point. The route
     * is checked SEGMENT BY SEGMENT, because a single box round the whole
     * journey would claim the whole airfield. The same sweep widened by the
     * stated margin is the reserved channel. */
    const sweepOf=(k:(typeof KINDS)[number],margin:number)=>{
      const a=ac(k),boxes:Rect[]=[];
      for(const path of [VILLA_PRIVATE_TAXI_OUT[k],VILLA_PRIVATE_TAXI_BACK[k]])for(let i=1;i<path.length;i++){
        const p=path[i-1]!,q=path[i]!,dx=q.x-p.x,dz=q.z-p.z,len=Math.hypot(dx,dz);if(len<1e-6)continue;const ux=dx/len,uz=dz/len;
        const pts:{x:number;z:number}[]=[];
        for(const t of [-a.tailZ,-a.noseZ])for(const s of [-(a.halfSpan+margin),a.halfSpan+margin])
          pts.push({x:p.x+ux*t+uz*s,z:p.z+uz*t-ux*s});
        boxes.push({minX:Math.min(...pts.map(v=>v.x)),maxX:Math.max(...pts.map(v=>v.x)),minZ:Math.min(...pts.map(v=>v.z)),maxZ:Math.max(...pts.map(v=>v.z))});}
      return boxes;};
    /** The swing an arriving aeroplane makes while it turns on its main gear:
     * a circle about that gear, whose radius is the largest distance from the
     * gear to any point of the airframe. */
    const pivotOf=(k:(typeof KINDS)[number])=>{const p=VILLA_PRIVATE_PIVOT[k];return {x:p.x,z:p.z,r:p.radius};};
    const circleHitsRect=(c:{x:number;z:number;r:number},r:Rect)=>{
      const dx=Math.max(r.minX-c.x,0,c.x-r.maxX),dz=Math.max(r.minZ-c.z,0,c.z-r.maxZ);
      return dx*dx+dz*dz<=c.r*c.r;};
    const circleGap=(c:{x:number;z:number;r:number},r:Rect)=>{
      const dx=Math.max(r.minX-c.x,0,c.x-r.maxX),dz=Math.max(r.minZ-c.z,0,c.z-r.maxZ);
      return Math.hypot(dx,dz)-c.r;};
    const PROMENADE:Rect={minX:VILLA_PRIVATE_PROMENADE.minX,maxX:VILLA_PRIVATE_PROMENADE.maxX,minZ:VILLA_PRIVATE_PROMENADE.minZ,maxZ:VILLA_PRIVATE_PROMENADE.maxZ};
    const branch=(name:string)=>VILLA_PRIVATE_BRANCHES[name as keyof typeof VILLA_PRIVATE_BRANCHES];
    const OWN:{willow:string[];skylark:string[];g650:string[]}={willow:['willowRun','willowApproach'],skylark:['skylarkRun','skylarkApproach'],g650:['g650Run','g650Approach']};
    const allPaths=[PROMENADE,branch('kerb'),...Object.keys(VILLA_PRIVATE_BRANCHES).filter(n=>n!=='kerb').map(branch)];
    let tightest=Infinity,tightestChannel=Infinity,tightestWhere='',pivotTightest=Infinity,pivotWhere='';
    for(const k of KINDS){
      const stand=st(k),a=ac(k),sweeps=sweepOf(k,0),channels=sweepOf(k,VILLA_PRIVATE_TAXI_CLEARANCE),pivot=pivotOf(k);
      // The declared route itself never runs across a painted path.
      for(const route of [VILLA_PRIVATE_TAXI_OUT[k],VILLA_PRIVATE_TAXI_BACK[k]])
        for(let i=1;i<route.length;i++)for(const panel of allPaths)expect(segHitsRect(route[i-1]!,route[i]!,panel),`${k} route crosses the walkway`).toBe(false);
      const through=[PROMENADE,branch('kerb'),...Object.keys(VILLA_PRIVATE_BRANCHES).filter(n=>n!=='kerb'&&!OWN[k].includes(n)).map(branch)];
      // The swept body and wingspan touch no other stand, no car park, no
      // through-walk and no building; the declared channel keeps its margin.
      for(let s=0;s<sweeps.length;s++){
        const sweep=sweeps[s]!,channel=channels[s]!;
        for(const other of VILLA_PRIVATE_STANDS.filter(o=>o.id!==stand.id)){
          expect(hits(sweep,other),`${k} sweep hits ${other.id}`).toBe(false);
          expect(hits(channel,other),`${k} channel hits ${other.id}`).toBe(false);
          if(gap(sweep,other)<tightest){tightest=gap(sweep,other);tightestWhere=k+' -> '+other.id;}
          tightestChannel=Math.min(tightestChannel,gap(channel,other));}
        for(const panel of through){
          expect(hits(sweep,panel),`${k} sweep crosses the walkway`).toBe(false);
          expect(hits(channel,panel),`${k} channel crosses the walkway`).toBe(false);
          if(gap(sweep,panel)<tightest){tightest=gap(sweep,panel);tightestWhere=k+' -> walkway';}
          tightestChannel=Math.min(tightestChannel,gap(channel,panel));}
        for(const park of [VILLA_APRON_CAR_PARK,...VILLA_APRON_CAR_PARK.bays,
          VILLA_APRON_CAR_PARK_NORTH,...VILLA_APRON_CAR_PARK_NORTH.bays,
          VILLA_APRON_CAR_PARK_MID,...VILLA_APRON_CAR_PARK_MID.bays]){
          expect(hits(sweep,park),`${k} sweep hits the car park`).toBe(false);
          expect(hits(channel,park),`${k} channel hits the car park`).toBe(false);
          if(gap(sweep,park)<tightest){tightest=gap(sweep,park);tightestWhere=k+' -> car park';}
          tightestChannel=Math.min(tightestChannel,gap(channel,park));}
        for(const road of [VILLA_APRON_SERVICE_ROAD,VILLA_APRON_SERVICE_ROAD_EAST,VILLA_APRON_NORTH_LINK,VILLA_APRON_NORTH_ALLEY])expect(hits(sweep,road),`${k} sweep hits the service road`).toBe(false);
        for(const o of VILLA_AIRFIELD_OBSTACLES){
          expect(hits(sweep,o),`${k} sweep hits ${o.id}`).toBe(false);
          expect(hits(channel,o),`${k} channel hits ${o.id}`).toBe(false);
          if(gap(sweep,o)<tightest){tightest=gap(sweep,o);tightestWhere=k+' -> '+o.id;}}}
      // The MANOEUVRE sweep: the swing an arriving aeroplane makes while it
      // turns on its main gear. It may cross this aeroplane's OWN boarding
      // branch, because the aeroplane only moves when the player is in the
      // cockpit and nobody is on the walk then; it may cross nothing else.
      for(const other of VILLA_PRIVATE_STANDS.filter(o=>o.id!==stand.id)){
        expect(circleHitsRect(pivot,other),`${k} pivot hits ${other.id}`).toBe(false);
        if(circleGap(pivot,other)<pivotTightest){pivotTightest=circleGap(pivot,other);pivotWhere=k+' -> '+other.id;}}
      for(const panel of through){
        expect(circleHitsRect(pivot,panel),`${k} pivot crosses the walkway`).toBe(false);
        if(circleGap(pivot,panel)<pivotTightest){pivotTightest=circleGap(pivot,panel);pivotWhere=k+' -> walkway';}}
      for(const park of [VILLA_APRON_CAR_PARK,...VILLA_APRON_CAR_PARK.bays,
        VILLA_APRON_CAR_PARK_NORTH,...VILLA_APRON_CAR_PARK_NORTH.bays,
        VILLA_APRON_CAR_PARK_MID,...VILLA_APRON_CAR_PARK_MID.bays]){
        expect(circleHitsRect(pivot,park),`${k} pivot hits the car park`).toBe(false);
        if(circleGap(pivot,park)<pivotTightest){pivotTightest=circleGap(pivot,park);pivotWhere=k+' -> car park';}}
      for(const road of [VILLA_APRON_SERVICE_ROAD,VILLA_APRON_SERVICE_ROAD_EAST,VILLA_APRON_NORTH_LINK,VILLA_APRON_NORTH_ALLEY])expect(circleHitsRect(pivot,road),`${k} pivot hits the service road`).toBe(false);
      for(const o of VILLA_AIRFIELD_OBSTACLES){
        expect(circleHitsRect(pivot,o),`${k} pivot hits ${o.id}`).toBe(false);
        if(circleGap(pivot,o)<pivotTightest){pivotTightest=circleGap(pivot,o);pivotWhere=k+' -> '+o.id;}}
      // Only this stand's OWN boarding branch may lie inside its own swing.
      expect(OWN[k].map(branch).some(p=>circleHitsRect(pivot,p)),`${k} has no boarding branch inside its own pivot`).toBe(true);
      // Only this stand's OWN boarding branch may lie inside its own sweep: the
      // passenger boards inside the wingspan, which no layout can avoid.
      expect(OWN[k].map(branch).some(p=>sweeps.some(s=>hits(s,p))),`${k} has no boarding branch inside its own sweep`).toBe(true);
      // No fuselage presses on the walkway.
      const fuselage:Rect={minX:stand.x-a.tailZ,maxX:stand.x-a.noseZ,minZ:stand.z-a.fuselageHalf,maxZ:stand.z+a.fuselageHalf};
      for(const panel of allPaths)expect(hits(fuselage,panel),`${k} fuselage presses on the walkway`).toBe(false);
    }
    // No path passes under a wing that hangs below head height. The Willow's
    // wing rides at 2.33 m and may pass over a path; the two jets' wings hang
    // at 1.16 m and may not.
    for(const k of KINDS){
      const stand=st(k),a=ac(k);
      for(const side of [-1,1] as const)for(let i=1;i<a.wing.length;i++){
        const r=a.wing[i-1]!,s=a.wing[i]!,underside=Math.min(villaPrivateWingUnderside(r),villaPrivateWingUnderside(s));
        if(underside>VILLA_PRIVATE_WING_HEADROOM)continue;
        const poly=[{x:stand.x-r.leading,z:stand.z+side*r.span},{x:stand.x-r.trailing,z:stand.z+side*r.span},
          {x:stand.x-s.trailing,z:stand.z+side*s.span},{x:stand.x-s.leading,z:stand.z+side*s.span}];
        for(const panel of allPaths)expect(polyHitsRect(poly,panel),`${k} wing at ${underside.toFixed(2)} m hangs over the walkway`).toBe(false);}
      if(a.tailplane){const t=a.tailplane,underside=villaPrivateWingUnderside(t);
        if(underside<=VILLA_PRIVATE_WING_HEADROOM){const poly=[{x:stand.x-t.trailing,z:stand.z-t.span},{x:stand.x-t.trailing,z:stand.z+t.span},
          {x:stand.x-t.leading,z:stand.z+t.span},{x:stand.x-t.leading,z:stand.z-t.span}];
          for(const panel of allPaths)expect(polyHitsRect(poly,panel),`${k} tailplane at ${underside.toFixed(2)} m hangs over the walkway`).toBe(false);}}
    }
    // Measured on this layout: the tightest clearance of a swept body and
    // wingspan to anything it may not touch is 2.665 m (the Willow's sweep to
    // the car park); with the stated 1.5 m channel margin the same pair stands
    // 1.165 m apart.
    expect(tightest).toBeGreaterThan(2.6);expect(tightestChannel).toBeGreaterThan(1.1);
    // The manoeuvre sweep keeps a full metre of daylight behind the grand
    // tourer's swing, which is why the promenade sits half a metre further west.
    expect(pivotTightest).toBeGreaterThan(1.0);
    if(process.env.VILLA_AIRPORT_AUDIT)console.info('taxi-out sweep',{tightest,tightestWhere,tightestChannel,pivotTightest,pivotWhere});
  });
});
