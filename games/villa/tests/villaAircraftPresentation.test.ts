import * as THREE from 'three';
import {describe,it,expect,vi} from 'vitest';
import {VillaScene} from '../src/villaScene.js';
import {createVillaExecutiveFlight} from '../src/villaExecutiveFlight.js';
import {VILLA_AIRFIELD as field, VILLA_PRIVATE_SKYLARK} from '../src/villaAirfieldLayout.js';
import {drawVillaApronGuide,nearVillaPassengerGates} from '../src/villaApronGuide.js';
import type {VillaCollider} from '../src/villaWorld.js';

/** The jet's own door on the private apron. */
const gate={...VILLA_PRIVATE_SKYLARK.boarding,y:field.pavementY};

describe('airfield presentation stays local to both marked visitor stands',()=>{
  it('shows the apron from the villa and culls it beyond the estate, the real rig and live broad phases are installed exactly once',()=>{
    const lists:VillaCollider[][]=Array.from({length:6},()=>[]), jet=createVillaExecutiveFlight();
    const host=Object.assign(Object.create(VillaScene.prototype),{scene:new THREE.Scene(),lowSpec:true,primaryView:{x:-1700,y:0,z:12},
      colliders:lists[0],petObstacles:lists[1],drivingObstacles:lists[2],pickupObstacles:lists[3],suvObstacles:lists[4],scooterObstacles:lists[5]});
    const state={jet,jetVisit:{phase:'outside',door:0},seated:null};host.updateExecutiveJet(state,0);expect(host.scene.children).toHaveLength(0);expect(lists.every(xs=>xs.length===0)).toBe(true);
    host.primaryView={...gate};host.updateExecutiveJet(state,0);const rig=host.executiveJet,foot=host.scene.getObjectByName('skylark-ground-contact') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
    try{
      expect(rig.root.position.toArray()).toEqual([jet.x,jet.y,jet.z]);expect(foot.visible).toBe(true);expect(foot.material.vertexColors).toBe(true);
      expect(lists.every(xs=>xs.length===rig.colliders.length&&xs[0]===rig.colliders[0])).toBe(true);
      const bytes=foot.geometry,mat=foot.material;Object.assign(jet,{x:jet.x+2,y:jet.y+8,airborne:true});host.updateExecutiveJet(state,.5);
      expect(foot.visible).toBe(false);expect(foot.geometry).toBe(bytes);expect(foot.material).toBe(mat);expect(host.executiveJet).toBe(rig);
      host.primaryView={x:0,y:0,z:12};host.updateExecutiveJet({...state,jet:createVillaExecutiveFlight()},0);expect(rig.root.visible).toBe(true);
      host.primaryView={x:-1700,y:0,z:12};host.updateExecutiveJet({...state,jet:createVillaExecutiveFlight()},0);expect(rig.root.visible).toBe(false);expect(rig.root.position.y).toBe(field.pavementY);
      expect(lists.every(xs=>xs.length===rig.colliders.length&&xs[0]===rig.colliders[0])).toBe(true);
    }finally{rig.dispose();host.jetFootprint.dispose();}expect(host.scene.children).toHaveLength(0);
  });
  it('names three separate pedestrian gates in each language on the local map, not while flying or at the villa',()=>{
    expect(nearVillaPassengerGates({...gate})).toBe(true);expect(nearVillaPassengerGates({...field.boarding,y:field.pavementY})).toBe(true);
    expect(nearVillaPassengerGates({...gate,y:48})).toBe(false);expect(nearVillaPassengerGates({x:34,y:0,z:10})).toBe(false);
    const labels:string[]=[];const ctx=new Proxy({},{get:(_o,k)=>k==='fillText'?(x:string)=>labels.push(x):vi.fn(),set:()=>true}) as CanvasRenderingContext2D;
    for(const zh of [true,false]){drawVillaApronGuide(ctx,{panel:{x:12,y:68,w:296,h:488},scale:1,zh,dark:true,compact:true,position:gate,yaw:0} as Parameters<typeof drawVillaApronGuide>[1]);
      expect(labels).toContain('G700');expect(labels).toContain(zh?'云雀公务机':'Skylark jet');expect(labels).toContain('G700');expect(labels).toContain(zh?'柳莺旅行机':'Willow tourer');}
  });
});
