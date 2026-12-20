import * as THREE from 'three';
import { indexVillaRigidSurfaces } from '../src/villaIndexedSurface.js';
import { describe,it,expect } from 'vitest';
import {addVillaValleyAirfield,createVillaApronService,VILLA_AIRFIELD_OBSTACLES} from '../src/villaValleyAirfield.js';
import {VILLA_AIRFIELD as field,VILLA_PRIVATE_STANDS,VILLA_HANGAR as hangar,
  VILLA_PRIVATE_AIRCRAFT,villaAirfieldPavementContains,villaPrivateTaxiFits} from '../src/villaAirfieldLayout.js';
import {createVillaFlight,advanceVillaFlight,toggleVillaFlightAutopilot,villaFlightControls} from '../src/villaFlight.js';
const root=addVillaValleyAirfield(new THREE.Group());root.updateMatrixWorld(true);
const down=(x:number,z:number)=>new THREE.Raycaster(new THREE.Vector3(x,20,z),new THREE.Vector3(0,-1,0)).intersectObject(root,true)[0]?.point.y;
describe('the estate runway, paved taxi lanes and private hangar',()=>{
  it('uses two opaque batches and no extra cameras, textures or lights',()=>{
    let draws=0,tris=0;
    root.traverse(o=>{
      expect(o instanceof THREE.Light||o instanceof THREE.Camera||o instanceof THREE.Sprite).toBe(false);
      if(!(o instanceof THREE.Mesh))return;
      expect(o.material.transparent).toBe(false);expect(o.material.map).toBeNull();
      expect(Array.from(o.geometry.attributes.position.array).every(Number.isFinite)).toBe(true);
      draws++;tris+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
    });
    expect(draws).toBe(2);expect(tris).toBeLessThan(20000);
  });
  it('places a hangar behind the aircraft with clearance for the complete G700',()=>{
    expect(VILLA_AIRFIELD_OBSTACLES).toHaveLength(1);
    expect(hangar.width).toBeGreaterThan(31.39);expect(hangar.depth).toBeGreaterThan(33.48);
    expect(down(hangar.x,hangar.z)).toBeGreaterThan(11);
    const gate=new THREE.Raycaster(new THREE.Vector3(hangar.x-35,7.76,hangar.z),new THREE.Vector3(1,0,0),0,44);
    expect(gate.intersectObject(root,true)).toHaveLength(0);
    for(const stand of VILLA_PRIVATE_STANDS){
      expect(stand.heading).toBe(0);expect(stand.maxX+90).toBeLessThan(hangar.x-hangar.depth/2);
      for(const p of VILLA_PRIVATE_AIRCRAFT[stand.id as keyof typeof VILLA_PRIVATE_AIRCRAFT].gear)
        expect(Math.abs(down(stand.x+p.x,stand.z+p.z)-field.pavementY)).toBeLessThan(.02);
    }
  });
  it('keeps the rigid hangar panels clear of both wingtips after opening and couples the tug to the nose',()=>{
    const scene=new THREE.Scene(),update=createVillaApronService(scene);
    // Exercise the same post-processing step as VillaScene before checking
    // the visible door and the clearance through it.
    indexVillaRigidSurfaces(scene);
    const tug=scene.getObjectByName('G700 / ground tug')!;
    const ray=(x:number)=>new THREE.Raycaster(new THREE.Vector3(hangar.x-35,6,hangar.z+x),new THREE.Vector3(1,0,0),0,25);
    for(const opening of [1,.5,0,1]){
      update(opening,false,160,60,0);
      scene.updateMatrixWorld(true);
      const hit=(dx:number)=>ray(dx).intersectObject(scene,true).length>0;
      expect(hit(.3)).toBe(opening===0);
      for(const sign of [-1,1]){
        expect(hit(sign*15.7)).toBe(opening!==1);
        expect(hit(sign*19.5)).toBe(true);
      }
    }
    expect(tug.visible).toBe(false);
    update(1,true,120,150,Math.PI/2);
    expect(tug.visible).toBe(true);
    const coupler=tug.localToWorld(new THREE.Vector3(0,.27,3.67));
    expect(coupler.x).toBeCloseTo(120+8.33);
    expect(coupler.z).toBeCloseTo(150);
  });
  it('supports 2000 by 45 metres, with thresholds, interrupted centreline and edge markings',()=>{
    const r=field.runway;
    expect(r.maxX-r.minX).toBe(2000);expect(r.maxZ-r.minZ).toBe(45);
    for(let x=300.2;x<2300;x+=3.91)for(const z of [238,249,260,271,282]){
      expect(villaAirfieldPavementContains(x,z)).toBe(true);
      expect(down(x,z)).toBeGreaterThanOrEqual(.039);
    }
    expect(down(370,260)).toBeGreaterThan(down(390,260));
    for(const x of [323,2277])expect(down(x,263)).toBeGreaterThan(down(x,260));
    for(const z of [239.1,280.9])expect(down(1280,z)).toBeGreaterThan(.05);
  });
  it.each(['g700','skylark','willow'] as const)('checks every wheel throughout a real pushback and taxi for %s',id=>{
    const s=createVillaFlight(id),stand=VILLA_PRIVATE_STANDS.find(a=>a.id===id)!,craft=VILLA_PRIVATE_AIRCRAFT[id];
    const neutral=villaFlightControls(0,0,false,false);toggleVillaFlightAutopilot(s);
    for(let i=0;i<1300&&!s.airborne;i++){
      advanceVillaFlight(s,neutral,.1);
      if(s.airborne)break;
      expect(villaPrivateTaxiFits(s.x,s.z,s.heading,stand,craft)).toBe(true);
      for(const r of [...VILLA_PRIVATE_STANDS.filter(a=>a!==stand),...VILLA_AIRFIELD_OBSTACLES])
        expect(s.x<r.minX||s.x>r.maxX||s.z<r.minZ||s.z>r.maxZ).toBe(true);
      if(i%7===0)for(const g of craft.gear){
        const x=s.x+Math.cos(s.heading)*g.x-Math.sin(s.heading)*g.z;
        const z=s.z+Math.cos(s.heading)*g.z+Math.sin(s.heading)*g.x;
        expect(down(x,z),[x,z].join()).toBeGreaterThan(0);
      }
    }
    expect(s.airborne).toBe(true);
  });
});
