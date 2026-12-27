import * as THREE from 'three';
import { describe,it,expect } from 'vitest';
import { GrandPassage,GRAND_STOPS,grandWindowView,nearGrandPane } from '../src/villaGrandPassage.js';
import { VillaGrandJetVisit } from '../src/villaGrandJetVisit.js';
import { VILLA_GRAND_JET as jet } from '../src/villaGrandJetModelDatums.js';
import { G700_ZONES, g700Zone } from '../src/villaGrandJetCabinLayout.js';
import { createVillaGrandJetModel } from '../src/villaGrandJetModel.js';
import { createVillaGrandJetFlight } from '../src/villaGrandJetFlight.js';
import { villaFlightView } from '../src/villaFlight.js';

function aboard(){
  const v=new VillaGrandJetVisit();
  expect(v.board(jet.door.foot,1.55)).toBe(true);
  for(let i=0;i<130&&v.phase!=='cabin';i++)v.advance(.1);
  expect(v.phase).toBe('cabin');return v;
}
function walk(p:GrandPassage,v:VillaGrandJetVisit,id:string){
  expect(p.request(v,id,true),id).toBe('');
  for(let i=0;i<540&&p.walking;i++){
    const eye=v.eye,dt=[.05,.14,.032][i%3];
    const step=p.step(v,dt)!;
    if(!step||step.blocked||Math.hypot(eye.x-v.eye.x,eye.z-v.eye.z)>1.18*dt+.008)
      throw Error('Movement blocked or excessive speed at '+JSON.stringify({eye,after:v.eye,step,id,dt}));
  }
  expect(p.walking,id).toBe('');
}
describe('G700 assisted walk',()=>{
  it('uses the ramp vestibule, flight deck and all six aisles in both directions',()=>{
    const v=aboard(),p=new GrandPassage();
    expect(GRAND_STOPS).toHaveLength(8);
    for(const list of [GRAND_STOPS,GRAND_STOPS.slice().reverse()]){
      for(const dest of list){
        walk(p,v,dest.id);
        if(dest.id==='pilot'||dest.id==='door')expect(v.action).toBe(dest.id);
        else expect(g700Zone(v.eye.z)).toBe(G700_ZONES.findIndex(z=>z.en===dest.en));
      }
    }
  });
  it('will not cross a secured door or move through a seat',()=>{
    const v=aboard(),p=new GrandPassage();
    v.suite.crew=true;expect(p.request(v,'door',true)).toContain('锁');
    v.suite.divider=true;expect(p.request(v,'pane6',false)).toContain('partition');
    walk(p,v,'zone3');v.suite.divider=false;
    walk(p,v,'zone5');v.suite.lavLock=true;
    expect(p.request(v,'zone4',false)).toContain('Unlock');
    v.suite.lavLock=false;walk(p,v,'zone1');
    v.suite.seat=0;v.suite.belt=true;
    expect(p.request(v,'pilot',false)).toContain('Unbuckle');
    const eye=v.eye,slot=nearGrandPane(v.suite.pose(eye).z);
    expect(p.request(v,'pane'+slot,true)).toBe('');expect(p.window).toBe(slot);expect(v.eye).toBe(eye);
    p.cancel();expect(p.looking).toBe(false);
    v.suite.belt=false;expect(p.request(v,'zone2',false)).toContain('Stand');
  });
  it('selects and operates both shades at the passenger head, returning to the same aisle station',()=>{
    const v=aboard(),p=new GrandPassage(),s=v.suite;
    const use=(id:string)=>expect(s.use(id,v.eye,false,true),id).toMatch(/✓$/);
    const row=(index:number)=>{
      expect(s.windowRow(v.eye.z)).toBe(index);
      const shades=s.choices(v.eye.z,false).filter(o=>o.id.startsWith('blind')).map(o=>o.id);
      expect(shades).toEqual(['blind'+index,'blind'+(index+10)]);
      for(const slot of [index,index+10]){
        expect(p.request(v,'pane'+slot,false)).toBe('');
        expect(p.window).toBe(slot);expect(p.walking).toBe('');
        use('blind'+slot);expect(s.blinds[slot]).toBe(true);
        use('blind'+slot);expect(s.blinds[slot]).toBe(false);
      }
      p.cancel();
    };
    walk(p,v,'zone1');
    const aisle={...v.eye};
    expect(s.windowRow(aisle.z)).toBe(1);
    use('seat0');use('belt');
    expect(p.request(v,'pane1',false)).toContain('Unbuckle');
    row(0);
    use('belt');use('rise');
    expect(v.eye).toEqual(aisle);expect(s.windowRow(v.eye.z)).toBe(1);
    use('convert');use('nap0');row(0);use('rise');use('convert');
    walk(p,v,'pane6');p.cancel();
    expect(s.windowRow(v.eye.z)).toBe(6);
    use('bed');row(7);use('roll');row(7);use('rise');
    expect(s.windowRow(v.eye.z)).toBe(6);
  });
  it('does not advance while paused or after cancellation',()=>{
    const v=aboard(),p=new GrandPassage(),eye=v.eye;
    expect(p.request(v,'pane19',false)).toBe('');
    for(const dt of [NaN,Infinity,0,-1])expect(p.step(v,dt)).toBeNull();
    p.cancel();expect(p.step(v,.05)).toBeNull();expect(v.eye).toEqual(eye);
    for(const id of ['pane20','pane-1','pane7.8','pane','seat77'])expect(p.request(v,id,true)).toBeTruthy();
  });
  it('looks through every installed pane from inside the cabin and respects its own shade',()=>{
    const v=aboard(),p=new GrandPassage(),f=createVillaGrandJetFlight();
    f.x=f.y=f.z=f.heading=0;
    const rig=createVillaGrandJetModel(new THREE.Group(),f);
    const parts:THREE.Mesh[]=[];
    rig.root.traverse(o=>{if(o instanceof THREE.Mesh)parts.push(o);});
    const windowName='grandjet-clear-glazing';
    try{
      for(let i=0;i<20;i++){
        walk(p,v,'pane'+i);
        expect(p.window).toBe(i);
        expect(nearGrandPane(v.eye.z)).toBe(i%10);
        const q=grandWindowView(i)!,cam=villaFlightView(f,q.yaw,q.pitch,q);
        expect(cam.z).toBe(jet.windows.z[i%10]);
        const origin=new THREE.Vector3(cam.x,cam.y,cam.z);
        const direction=new THREE.Vector3(0,0,-1).applyEuler(new THREE.Euler(cam.pitch,cam.yaw,cam.roll,'YXZ'));
        const cast=()=>new THREE.Raycaster(origin,direction,.001,.56).intersectObjects(parts,false)[0];
        for(const shut of [false,true]){
          v.suite.blinds[i]=shut;v.suite.revision++;
          rig.update(f,0,.3,true,v.suite);rig.root.updateMatrixWorld(true);
          const first=cast();
          if(shut){
            expect(first,'shade '+i).toBeDefined();expect(first.object.name).not.toBe(windowName);
          }else expect(first?.object.name,'pane '+i).toBe(windowName);
        }
        v.suite.blinds[i]=false;
      }
    }finally{rig.dispose();}
  });
});
