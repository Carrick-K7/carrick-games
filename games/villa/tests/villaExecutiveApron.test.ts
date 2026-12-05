import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { VILLA_AIRFIELD as field, VILLA_AIRPORT_DROPOFF as court, VILLA_APRON_SERVICE_Y, villaPrivateApronContains, villaPrivateWalkContains } from '../src/villaAirfieldLayout.js';
import { VILLA_EXECUTIVE_APRON as site, VILLA_EXECUTIVE_WALK as walk, villaExecutivePavementContains,
  villaExecutiveTaxiFits, villaExecutiveWalkContains } from '../src/villaExecutiveApron.js';
import { villaAirportApproachContains, villaAirportApproachEdgeDistance } from '../src/villaAirportApproachLayout.js';
import { villaBrookBankClearance } from '../src/villaBrookSurvey.js';
import { villaFlightGroundHeight, villaRegionalMeadowHeight } from '../src/villaDownlandRelief.js';
import { EXECUTIVE_TAXI_HOME, EXECUTIVE_TAXI_OUT } from '../src/villaExecutiveFlightProfile.js';
import { VILLA_FLIGHT_RUNWAY_X as rx } from '../src/villaFlightRoute.js';
import { addVillaValleyAirfield } from '../src/villaValleyAirfield.js';
import { advanceVillaFlight, toggleVillaFlightAutopilot, villaFlightControls } from '../src/villaFlight.js';
import { createVillaExecutiveFlight } from '../src/villaExecutiveFlight.js';
import { createVillaExecutiveJetModel } from '../src/villaExecutiveJetModel.js';
import { createVillaPrivatePlane } from '../src/villaPrivatePlane.js';
import { EXECUTIVE_WING } from '../src/villaExecutiveJetShellFlyingSurfaces.js';
import { VILLA_EXECUTIVE_JET as jet } from '../src/villaExecutiveJetModelDatums.js';
import { moveVillaPlayer, PLAYER_RADIUS, villaCollides, villaRoomAt, villaSupportAt, type VillaCollider } from '../src/villaWorld.js';
import { villaDrivingPoseBlocked } from '../src/villaDriving.js';
import { villaPickupPoseBlocked } from '../src/villaPickup.js';
import { villaSuvPoseBlocked } from '../src/villaSuv.js';
import { villaScooterPoseBlocked } from '../src/villaScooter.js';

const root=new THREE.Group(), y=site.pavementY, pad=site.pad, rw=field.runway;
let ground:THREE.Mesh, fleet:THREE.Mesh, jetRig:ReturnType<typeof createVillaExecutiveJetModel>;
const parked=createVillaExecutiveFlight(),fleetColliders:VillaCollider[]=[];
const cast=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
const down=(mesh:THREE.Mesh,x:number,z:number)=>{cast.ray.origin.set(x,26,z);return cast.intersectObject(mesh,false)[0]?.point.y??-Infinity;};
const solids:{tri:THREE.Triangle;box:THREE.Box3}[]=[];
beforeAll(()=>{
  const air=addVillaValleyAirfield(root);ground=air.getObjectByName('airfield / apron-runway-and-terminal/surface') as THREE.Mesh;
  fleet=air.getObjectByName('airfield / parked civilian aircraft/surface') as THREE.Mesh;
  fleetColliders.push(...createVillaPrivatePlane(root).colliders);root.updateMatrixWorld(true);
  // Actual submitted world triangles, including original tower/windsock,
  // signposts, standing fleet and Willow, not bounds invented by the validator.
  root.traverse(o=>{if(!(o instanceof THREE.Mesh))return;
    const g=o.geometry as THREE.BufferGeometry,ix=g.index,p=g.getAttribute('position');
    const at=(k:number)=>o.getVertexPosition(ix?.getX(k)??k,new THREE.Vector3()).applyMatrix4(o.matrixWorld);
    for(let i=0;i<(ix?.count??p.count);i+=3){const tri=new THREE.Triangle(at(i),at(i+1),at(i+2)),box=new THREE.Box3().setFromPoints([tri.a,tri.b,tri.c]);
      if(box.min.x<1065 && box.max.x>1002 && box.max.y>y+.20)solids.push({tri,box});}
  });
  jetRig=createVillaExecutiveJetModel(root);fleetColliders.push(...jetRig.colliders);
});
afterAll(()=>{jetRig.dispose();const materials=new Set<THREE.Material>();root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});for(const m of materials)m.dispose();root.clear();});

describe('stand 02 · landside access and airside pavement',()=>{
  it('walks a standing circle continuously from the real drop-off to the stair foot and back; the rest is not opened',()=>{
    let p={x:court.x,z:court.z,y};const path=[...walk,...walk.slice(0,-1).reverse(),court];
    for(const goal of path){const start=p,n=Math.ceil(Math.hypot(goal.x-p.x,goal.z-p.z)/.51);
      for(let i=1;i<=n;i++){
        const x=start.x+(goal.x-start.x)*i/n,z=start.z+(goal.z-start.z)*i/n;p=moveVillaPlayer(p,x-p.x,z-p.z,fleetColliders);
        expect(Math.hypot(x-p.x,z-p.z)).toBeLessThan(1e-7);
        // The route now crosses the apron service road, whose surveyed surface
        // is the service datum; everywhere else it is the stand's pavement datum.
        expect(p.y).toBe(villaExecutiveWalkContains(p.x,p.z,PLAYER_RADIUS)?y:(villaPrivateApronContains(p.x,p.z)?VILLA_APRON_SERVICE_Y:y));
        if(villaExecutiveWalkContains(x,z,PLAYER_RADIUS)){
          expect(x>=rw.minX&&x<=rw.maxX&&z>=rw.minZ&&z<=rw.maxZ).toBe(false);
          expect(villaPrivateWalkContains(x,z)).toBe(false);expect(villaRoomAt(p).id).toBe('executive-stand');
          expect(down(ground,x,z)).toBeCloseTo(y+.025,2);expect(down(fleet,x,z)).toBe(-Infinity);
          // The apron service road and its car park now cross this legacy
          // strip; the service road is the one place a chassis may stand.
          if(!villaAirportApproachContains(x,z,0,true) && !villaPrivateApronContains(x,z)) for(const blocked of [villaDrivingPoseBlocked,villaPickupPoseBlocked,villaSuvPoseBlocked,villaScooterPoseBlocked])expect(blocked({...p,yaw:0},[])).toBe(true);
        }
      }
      if(goal===site.boarding){
        for(const opening of [0,.25,.5,.75,1]){jetRig.update(parked,opening);expect(villaCollides(p,fleetColliders)).toBe(false);}
      }
    }
    expect(villaBrookBankClearance(site.stand.x,site.stand.z)).toBeGreaterThan(400);
    const lane=walk[1].x,corner=walk[1].z;
    expect(villaExecutiveWalkContains(lane-1.2+.13,corner+1.2-.13,PLAYER_RADIUS)).toBe(false);
    for(const [x,z] of [[lane+1.55,117],[site.stand.x,site.stand.z],[rx,0],[rx,rw.maxZ+4],[1017,35],[1000,9]]){
      expect(villaSupportAt(x,z,y),`${x},${z}`).toBeNull();
    }
    // The car park is the one place this forbidden list yields to: it is the
    // car park's own surface, not the old stand's airside pavement.
    expect(villaSupportAt(lane+1,141,y)).toBe(VILLA_APRON_SERVICE_Y);
    expect(villaExecutiveWalkContains(site.boarding.x,site.boarding.z,PLAYER_RADIUS)).toBe(true);
    expect(villaExecutiveWalkContains(site.boarding.x,site.boarding.z,1.0)).toBe(false);
  });
  it('places actual slab under EVERY wheel along the two turning guides; asphalt and public road remain separate',()=>{
    let samples=0,under=Infinity,roadClear=Infinity;
    for(let z=pad.minZ+.33;z<pad.maxZ;z+=1.7)for(let x=pad.minX+.27;x<pad.maxX;x+=1.7)if(villaExecutivePavementContains(x,z,.20)){
      under=Math.min(under,down(ground,x,z)-villaRegionalMeadowHeight(x,z));roadClear=Math.min(roadClear,villaAirportApproachEdgeDistance(x,z));
    }
    expect(under).toBeGreaterThan(.22);expect(roadClear).toBeGreaterThan(2);
    for(const track of [EXECUTIVE_TAXI_OUT,EXECUTIVE_TAXI_HOME])for(let i=1;i<track.length;i++){
      const a=track[i-1],b=track[i],d=b.s-a.s,dx=(b.x-a.x)/d,dz=(b.z-a.z)/d;
      for(let k=.03;k<d;k+=1.32){const x=a.x+dx*k,z=a.z+dz*k;if(z<rw.maxZ-4)continue;
        expect(villaExecutiveTaxiFits(x,z,Math.atan2(dx,-dz)),`${x},${z}`).toBe(true);
        for(const g of jet.gear){const wx=x-dz*g.x-dx*g.z,wz=z+dx*g.x-dz*g.z;
          expect(villaExecutivePavementContains(wx,wz,.12)).toBe(true);expect(villaFlightGroundHeight(wx,wz)).toBe(y);
          expect(Math.abs(down(ground,wx,wz)-y)).toBeLessThan(.04);samples++;}
      }
    }
    if(process.env.VILLA_AIRPORT_AUDIT)console.info('Skylark apron',{wheelProbes:samples,turfClearance:under,roadEdgeClearance:roadClear});
    expect(samples).toBeGreaterThan(230);expect(rw.maxZ-rw.minZ).toBe(450);
    expect(villaExecutiveTaxiFits(field.privateStand.x,field.privateStand.z,field.privateStand.heading)).toBe(false);
  });
  it('rejects actual wing/solid intersections even where all tyres fit, and clears the old stock on the legal headings',()=>{
    // Enclose successive physical wing profiles in 3D (not a ground-height
    // rectangle 21.4 m wide). Test them against actual obstacle triangles on
    // the strip and apron. A tip may overfly a low sign without hitting it.
    const box=(x0:number,x1:number,y0:number,y1:number,z0:number,z1:number)=>new THREE.Box3(new THREE.Vector3(x0,y0,z0),new THREE.Vector3(x1,y1,z1));
    const parts=[box(-1.22,1.22,.95,3.37,jet.noseZ,jet.tailZ),box(-2.53,2.53,2.08,3.37,3.92,6.86),box(-3.64,3.64,5.51,5.88,7.02,9.29)];
    for(const side of [-1,1])for(let i=1;i<EXECUTIVE_WING.length;i++){
      const a=EXECUTIVE_WING[i-1],b=EXECUTIVE_WING[i],n=Math.ceil((b[0]-a[0])/.22);
      // Interpolate the actual loft, especially at the turning-up tip: its
      // low edge at 9.55m may not be extended all the way to 9.96m.
      for(let j=0;j<n;j++){const s=a.map((v,k)=>v+(b[k]-v)*j/n),t=a.map((v,k)=>v+(b[k]-v)*(j+1)/n);
        parts.push(box(Math.min(s[0]*side,t[0]*side),Math.max(s[0]*side,t[0]*side),
          Math.min(s[1]-s[4]*.40,t[1]-t[4]*.40),Math.max(s[1]+s[4],t[1]+t[4]),Math.min(s[2],t[2]),Math.max(s[3],t[3])));
      }
    }
    const inv=new THREE.Matrix4(),scratch=new THREE.Triangle(),reach=12,angles=new THREE.Euler(0,0,0,'YXZ');
    const candidates=new Map<string,typeof solids>(),localBounds=new THREE.Box3();
    const strikes=(x:number,z:number,h:number,height=y,pitch=0,bank=0)=>{
      inv.makeRotationFromEuler(angles.set(pitch,-h,-bank,'YXZ')).setPosition(x,height,z).invert();
      const tx=Math.floor(x/8),tz=Math.floor(z/8),key=`${tx}/${tz}`;let nearby=candidates.get(key);
      if(!nearby){nearby=solids.filter(({box})=>box.min.x<(tx+1)*8+reach && box.max.x>tx*8-reach && box.min.z<(tz+1)*8+reach && box.max.z>tz*8-reach);candidates.set(key,nearby);}
      for(const {tri,box} of nearby){if(box.min.x>x+reach||box.max.x<x-reach||box.min.z>z+reach||box.max.z<z-reach)continue;
        scratch.copy(tri);scratch.a.applyMatrix4(inv);scratch.b.applyMatrix4(inv);scratch.c.applyMatrix4(inv);
        localBounds.makeEmpty().expandByPoint(scratch.a).expandByPoint(scratch.b).expandByPoint(scratch.c);
        if(parts.some(b=>b.intersectsBox(localBounds) && b.intersectsTriangle(scratch)))return true;
      }return false;
    };
    expect(solids.length).toBeGreaterThan(350);
    let clear=0,blockedHit=0;
    for(const z of [-58,-54,-49,10,35,42,46,54,58,61,64,75,134,145,154,160,169])for(const offset of [-2,-1.1,0,1.1,2])for(const h of [0,.31,1.13,1.57,2.58,Math.PI,-1.7]){
      const x=rx+offset,permitted=villaExecutiveTaxiFits(x,z,h),hit=strikes(x,z,h);
      if(permitted){expect(hit,`wing hit rendered stock on allowed centre ${x},${z},${h}`).toBe(false);clear++;}
      else if(hit){const c=Math.cos(h),s=Math.sin(h);if(jet.gear.every(g=>villaExecutivePavementContains(x+c*g.x-s*g.z,z+s*g.x+c*g.z,.12)))blockedHit++;}
    }
    for(const side of [-1,0,1]){
      const s=createVillaExecutiveFlight(),neutral=villaFlightControls(0,0,false,false);toggleVillaFlightAutopilot(s);
      for(let i=0;i<1600 && !s.airborne;i++)advanceVillaFlight(s,neutral,1/30);
      expect(s.airborne).toBe(true);toggleVillaFlightAutopilot(s);
      for(let i=0;i<220;i++){
        advanceVillaFlight(s,villaFlightControls(-1,side,false,false),1/30);
        if(i%3===0 && s.y<16 && s.z<85 && s.z>-75)expect(strikes(s.x,s.z,s.heading,s.y,s.pitch,s.bank),`low departure into stock at ${JSON.stringify(s)}`).toBe(false);
      }
    }
    if(process.env.VILLA_AIRPORT_AUDIT)console.info('Skylark obstacle sweep',{triangles:solids.length,clear,blockedHits:blockedHit});
    expect(clear).toBeGreaterThan(260);expect(blockedHit).toBeGreaterThan(2);expect(strikes(site.stand.x,site.stand.z,site.stand.heading)).toBe(false);
  });
});
