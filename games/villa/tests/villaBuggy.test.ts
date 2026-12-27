import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { advanceBuggy, brakeBuggy, buggyView, callBuggy, createBuggy, parkBuggy, toggleBuggyPath } from '../src/villaBuggy';
import { createBuggyModel } from '../src/villaBuggyModel';
import { VILLA_GOLF } from '../src/villaSouth';
import { golfCartClear } from '../src/villaGolfRoute';

const idle={forward:0,side:0,rain:false};
describe('The private two-seater',()=>{
  it('actually drives the eighteen holes and the transfers on firm ground',()=>{
    const b=createBuggy();let trips=0;
    for(const h of VILLA_GOLF){
      for(const [from,to] of [[h.tee,h.green],[h.green,VILLA_GOLF[h.number%18].tee]]){
        expect(callBuggy(b,from,to)).toBe(true);
        const length=b.left,before=b.travel;
        let frames=0;
        while(b.following&&frames++<4000){
          const {x,z}=b;
          advanceBuggy(b,.05,idle);
          if(!golfCartClear(b)||Math.hypot(x-b.x,z-b.z)>.441)throw Error('unsafe at hole '+h.number);
        }
        expect(b.blocked).toBe(false);
        expect(b.left).toBeLessThan(.11);
        expect(b.travel-before).toBeCloseTo(length,2);
        expect(b.speed).toBe(0);
        expect(Math.hypot(to.x-b.x,to.z-b.z)).toBeLessThan(32);
        parkBuggy(b);trips++;
      }
    }
    expect(trips).toBe(36);
  });
  it('takes manual turns, brakes without a direction change and can resume from a detour',()=>{
    const b=createBuggy(),h=VILLA_GOLF[1];
    expect(callBuggy(b,h.tee,h.green)).toBe(true);
    for(let i=0;i<125;i++)advanceBuggy(b,.05,idle);
    const yaw=b.yaw;
    advanceBuggy(b,.05,{...idle,forward:1,side:-1});
    expect(b.following).toBe(false);expect(b.yaw).not.toBe(yaw);
    brakeBuggy(b);expect(b.speed).toBe(0);const {x,z}=b;
    advanceBuggy(b,.05,idle);expect(b).toMatchObject({x,z,speed:0});
    toggleBuggyPath(b);expect(b.following).toBe(true);
    for(let i=0;i<2700&&b.following;i++)advanceBuggy(b,.05,idle);
    expect(b.blocked).toBe(false);expect(b.left).toBeLessThan(.05);
    const original={...b};advanceBuggy(b,NaN,idle);expect(b).toEqual(original);
    expect(callBuggy(b,b,{x:Infinity,z:0})).toBe(false);
  });
  it('has a glazed driving view, an exterior camera, rolling tyres and stows off course',()=>{
    const b=createBuggy(),h=VILLA_GOLF[0],scene=new THREE.Group(),show=createBuggyModel(scene);
    show(b,h.tee);expect(scene.children).toHaveLength(0);
    callBuggy(b,h.tee,h.green);show(b,buggyView(b));
    const root=scene.getObjectByName('villa/golf-cart')!;
    const wheels:THREE.Object3D[]=[];let glass=0;
    root.traverse(n=>{
      if(n.name==='buggy/tyre')wheels.push(n);
      if(n instanceof THREE.Mesh&&n.material.transparent&&n.material.side===THREE.DoubleSide)glass++;
    });
    expect(wheels.length).toBe(4);expect(glass).toBe(1);
    const chase=buggyView(b);
    for(let i=0;i<30;i++)advanceBuggy(b,.05,idle);
    b.cab=true;show(b,buggyView(b));const seat=buggyView(b);
    expect(seat.eyeHeight!).toBeLessThan(chase.eyeHeight!);
    expect(wheels.every(w=>w.rotation.x>0)).toBe(true);
    const dir=new THREE.Vector3(Math.sin(b.yaw),0,Math.cos(b.yaw));
    const eye=new THREE.Vector3(seat.x,seat.y+seat.eyeHeight!,seat.z);
    scene.updateMatrixWorld(true);
    const nearest=new THREE.Raycaster(eye,dir,0,2).intersectObject(root)[0];
    expect((nearest.object as THREE.Mesh<THREE.BufferGeometry,THREE.Material>).material.transparent).toBe(true);
    parkBuggy(b);show(b,{x:0,z:0});expect(root.visible).toBe(false);
  });
});
