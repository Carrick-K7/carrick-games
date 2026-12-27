import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { VILLA_PRIVATE_G700, VILLA_AIRFIELD } from '../src/villaAirfieldLayout.js';
import { VILLA_FLIGHT_LAND_BOUNDS } from '../src/villaDownlandRelief.js';
import {
  advanceVillaFlight as advance, createVillaFlight, toggleVillaFlightAutopilot as toggle,
  villaFlightControls, villaFlightExit, villaFlightLocalPoint, villaFlightSurfaceY,
  villaFlightTelemetry, villaFlightView, type VillaFlightState,
} from '../src/villaFlight.js';
import { flightDistance, VILLA_FLIGHT_RETURN, VILLA_FLIGHT_SCENIC } from '../src/villaFlightRoute.js';
import { buildGolfGrove } from '../src/villaGolfGrove.js';
import { createVillaGrandJetFlight } from '../src/villaGrandJetFlight.js';
import { createVillaGrandJetModel } from '../src/villaGrandJetModel.js';
import { VILLA_GRAND_JET } from '../src/villaGrandJetModelDatums.js';
import { VillaGrandJetVisit } from '../src/villaGrandJetVisit.js';
import { grandWindowView } from '../src/villaGrandPassage.js';
import { getGrandTour, GRAND_TOURS, grandTourRoute, selectGrandTour } from '../src/villaGrandTour.js';
import { VILLA_CIRCUITS, VILLA_GOLF, type SurveyPoint } from '../src/villaSouth.js';
import { createVillaSouth } from '../src/villaSouthGround.js';

const neutral = villaFlightControls(0,0,false,false);
const dt = .25;

function depart(id:string) {
  const f = createVillaGrandJetFlight(), v = new VillaGrandJetVisit();
  v.board({...VILLA_GRAND_JET.door.foot},1.60);
  for(let i=0;i<60 && v.phase!=='cabin';i++)v.advance(dt);
  for(let i=0;i<24;i++)v.walk(1,0,0,dt);
  if(!v.enterPilotSeat())throw Error('Could not enter pilot seat');
  for(let i=0;i<60 && !v.readyToFly;i++)v.advance(dt);
  if(!v.readyToFly || !selectGrandTour(f,id) || !toggle(f))throw Error('Could not depart on '+id);
  const track:VillaFlightState[]=[], phases=new Set<string>(), guides=new Map<number,string>();
  let seconds=0, maxStep=0, minStep=Infinity, wing=Infinity, touchdown:VillaFlightState|undefined;
  const bounds=VILLA_FLIGHT_LAND_BOUNDS;
  while(seconds<500){
    seconds+=dt;
    const prior={...f};
    advance(f,neutral,dt);
    if(f.phase==='scenic' && !v.suite.crew){
      if(!f.autopilot || !v.stand())throw Error('Could not hand over to the crew');
      v.suite.crew=true;v.suite.groundDoor=false;
    }
    v.advance(dt);
    v.suite.systems.tick(f,dt,v.door);
    if(v.suite.crew&&v.door!==0)throw Error('Door opened during crew control');
    if(!phases.has(f.phase)&&f.phase!=='parked' && selectGrandTour(f,id==='golf'?'circuit':'golf'))
      throw Error('Allowed a tour change in '+f.phase);
    phases.add(f.phase);
    if(f.phase==='parked')break;
    if(prior.airborne&&!f.airborne)touchdown={...f};
    if(!f.airborne)continue;
    if(f.x<bounds.minX || f.x>bounds.maxX || f.z<bounds.minZ || f.z>bounds.maxZ || f.assist==='boundary')
      throw Error('Left the estate flight corridor');
    const delta=flightDistance(f,prior);
    maxStep=Math.max(maxStep,delta/dt);
    if(prior.airborne)minStep=Math.min(minStep,delta/dt);
    if(f.phase!=='scenic')continue;
    if(!guides.has(f.leg))guides.set(f.leg,villaFlightTelemetry(f).guide);
    track.push({...f});
    if(f.leg>0)for(const side of [-1,0,1]){
      const p=villaFlightLocalPoint(f,side*VILLA_GRAND_JET.halfSpan,0,3.6);
      wing=Math.min(wing,p.y-villaFlightSurfaceY(p.x,p.z));
    }
  }
  return {f,v,track,phases,guides,seconds,minStep,maxStep,wing,touchdown};
}

describe('G700 estate tours',()=>{
  const trips=new Map<string,ReturnType<typeof depart>>();
  beforeAll(()=>{for(const t of GRAND_TOURS)trips.set(t.id,depart(t.id));},10000);

  it('keeps the original valley tour and restricts route changes to the parked G700',()=>{
    const jet=createVillaGrandJetFlight();
    expect(getGrandTour(jet).posts).toBe(VILLA_FLIGHT_SCENIC);
    expect(getGrandTour({tour:'obsolete'}).id).toBe('valley');
    for(const other of [createVillaFlight(),createVillaFlight('skylark')]){
      expect(selectGrandTour(other,'circuit')).toBe(false);
      expect(other.tour).toBeUndefined();
    }
    expect(selectGrandTour(jet,'golf')).toBe(true);
    expect(selectGrandTour(jet,'missing')).toBe(false);
    expect(getGrandTour(jet).id).toBe('golf');
    expect(selectGrandTour({...jet,x:318,z:18},'circuit')).toBe(false);
    expect(selectGrandTour({...jet,autopilot:true},'circuit')).toBe(false);
    expect(selectGrandTour({...jet,tow:.5},'circuit')).toBe(false);
    expect(new Set(GRAND_TOURS.map(t=>t.id))).toEqual(new Set(['valley','golf','circuit']));
  });

  for(const tour of GRAND_TOURS)it('flies '+tour.en+' in sequence from the stand to crew control and back',()=>{
    const {f,v,phases,seconds,maxStep,minStep,wing,touchdown,guides}=trips.get(tour.id)!;
    expect([...phases]).toEqual(['taxi','roll','takeoff','scenic','return','approach','landing','parking','parked']);
    expect([...guides.values()]).toEqual(tour.posts.map(p=>p.en));
    expect(getGrandTour(f)).toBe(tour);
    const chart=grandTourRoute(f);
    expect(chart[0]).toMatchObject({x:VILLA_PRIVATE_G700.x,z:VILLA_PRIVATE_G700.z});
    expect(chart[chart.length-1]).toEqual(chart[0]);
    const outbound=chart.findIndex(p=>flightDistance(p,tour.posts[0])<.01);
    expect(outbound).toBeGreaterThan(1);
    for(const [i,p] of [...tour.posts,...VILLA_FLIGHT_RETURN].entries())
      expect(flightDistance(p,chart[outbound+i])).toBeLessThan(.01);
    expect(v.phase).toBe('cabin');
    expect(v.suite.systems.fuel).toBeGreaterThan(93);
    expect(v.suite.systems.fuel).toBeLessThan(99);
    expect(seconds).toBeGreaterThan(350);expect(seconds).toBeLessThan(480);
    expect(minStep).toBeGreaterThan(18);expect(maxStep).toBeLessThan(69);
    expect(wing).toBeGreaterThan(50);
    expect(touchdown!.x).toBeGreaterThan(VILLA_AIRFIELD.runway.minX);
    expect(touchdown!.x).toBeLessThan(VILLA_AIRFIELD.runway.maxX);
    expect(touchdown!.z).toBeCloseTo(260,0);
    expect([f.flights,f.landings]).toEqual([1,1]);
    expect(flightDistance(f,VILLA_PRIVATE_G700)).toBeLessThan(.05);
    expect(villaFlightExit(f)).not.toBeNull();
    expect(selectGrandTour({...f},'valley')).toBe(true);
  });

  it('allows a manual takeover then rejoins the common return from either new route',()=>{
    for(const id of ['golf','circuit']){
      const track=trips.get(id)!.track;
      const f={...track[Math.floor(track.length*.5)]};
      expect(toggle(f)).toBe(false);
      for(let i=0;i<4;i++)advance(f,{...neutral,bank:.26},dt);
      const {x,y,z,heading}=f;
      expect(toggle(f)).toBe(true);
      expect(f).toMatchObject({x,y,z,heading,phase:'return',leg:0,tour:id});
      for(let i=0;i<340/dt && f.phase!=='parked';i++)advance(f,neutral,dt);
      expect(villaFlightExit(f)).not.toBeNull();
    }
  });

  it('frames actual greens and asphalt through the front port and starboard glass, clear of the wing and woods',()=>{
    const scene=new THREE.Group(), foliage=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
    const south=createVillaSouth(scene,foliage);
    buildGolfGrove(south,foliage);south.updateMatrixWorld(true);
    const jet=createVillaGrandJetModel(scene,createVillaGrandJetFlight());
    function check(id:string,slot:number,p:SurveyPoint,target:string){
      const destination=new THREE.Vector3(p.x,30.08,p.z),pane=grandWindowView(slot)!;
      const camera=new THREE.PerspectiveCamera(pane.fov,1,.05,3000);
      let best:VillaFlightState|undefined, error=Infinity, eye=new THREE.Vector3();
      for(const s of trips.get(id)!.track){
        if(s.leg===0)continue;
        const view=villaFlightView(s,pane.yaw,pane.pitch,pane);
        camera.position.set(view.x,view.y,view.z);
        camera.rotation.set(view.pitch,view.yaw,view.roll,'YXZ');
        camera.updateMatrixWorld();
        const ndc=destination.clone().project(camera), d=camera.position.distanceTo(destination);
        if(ndc.z<0||ndc.z>1||d>420)continue;
        const offset=Math.max(Math.abs(ndc.x),Math.abs(ndc.y));
        if(offset<error){error=offset;best=s;eye.copy(camera.position);}
      }
      expect(error).toBeLessThan(.5);
      jet.update(best!,0,0,true);jet.root.updateMatrixWorld(true);
      const ray=new THREE.Raycaster(eye,destination.clone().sub(eye).normalize(),.001,430);
      const window=ray.intersectObject(jet.root,true);
      expect(window.map(hit=>hit.object.name)).toEqual(['grandjet-clear-glazing']);
      const terrain=ray.intersectObject(south,true)[0];
      expect(terrain.object.name).toBe(target);
      expect(terrain.point.distanceTo(destination)).toBeLessThan(1);
    }
    try{
      check('golf',0,VILLA_GOLF[11].green,'golf/fixtures/surface');
      check('golf',10,VILLA_GOLF[8].green,'golf/fixtures/surface');
      check('circuit',0,VILLA_CIRCUITS[1].entry,'shanghai');
      check('circuit',10,VILLA_CIRCUITS[1].route[84],'shanghai');
    }finally{jet.dispose();}
  },10000);
});
