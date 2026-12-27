import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { advanceBuggy, brakeBuggy, buggyView, callBuggy, createBuggy, parkBuggy, toggleBuggyPath } from '../src/villaBuggy';
import { createBuggyModel } from '../src/villaBuggyModel';
import { VILLA_GOLF } from '../src/villaSouth';
import { golfHeight } from '../src/villaGolfCourse';
import { golfCartClear } from '../src/villaGolfRoute';

function treadDepth(body: THREE.Mesh[], rise: number, steer: number) {
  // Clip shell edges to the volume between the two sidewalls, then check
  // the full chord against the tread, including the middle of long edges.
  const a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3();
  let depth = 0;
  for (const end of [-1,1]) for (const side of [-1,1]) {
    const yaw = end > 0 ? steer : 0;
    const centre = new THREE.Vector3(side*.552,.223+rise,end*.84);
    const axis = new THREE.Vector3(0,1,0);
    for (const piece of body) {
      const g=piece.geometry, pos=g.attributes.position;
      for (let i=0; i<(g.index?.count??pos.count); i++) {
        const next = i%3===2 ? i-2 : i+1;
        a.fromBufferAttribute(pos,g.index?.getX(i)??i);
        b.fromBufferAttribute(pos,g.index?.getX(next)??next);
        if (Math.min(a.y,b.y)>.51 || Math.max(a.z*end,b.z*end)<.57 ||
            Math.max(a.x*side,b.x*side)<.29) continue;
        a.sub(centre).applyAxisAngle(axis,-yaw);
        b.sub(centre).applyAxisAngle(axis,-yaw);
        if (a.x>b.x) {p.copy(a);a.copy(b);b.copy(p)}
        if (a.x>.094 || b.x<-.094) continue;
        if (a.x<-.094) a.lerp(b,(-.094-a.x)/(b.x-a.x));
        if (b.x>.094) b.lerp(a,(.094-b.x)/(a.x-b.x));
        a.x=b.x=0;
        if (Math.max(a.lengthSq(),b.lengthSq()) < .128**2) continue;
        p.subVectors(b,a);
        const d=a.addScaledVector(p,THREE.MathUtils.clamp(-a.dot(p)/(p.lengthSq()||1),0,1)).length();
        depth=Math.max(depth,.223-d);
      }
    }
  }
  return depth;
}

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
  it('keeps a parked cart for close inspection unless it covers a golf sightline',()=>{
    const b=createBuggy(),h=VILLA_GOLF[0],scene=new THREE.Group(),show=createBuggyModel(scene);
    Object.assign(b,h.tee,{parked:true});
    for(const yaw of [0,.8,Math.PI/2]){
      b.yaw=yaw;
      const point=(x:number,z:number,height=1.55)=>({
        x:b.x+x*Math.cos(yaw)+z*Math.sin(yaw),z:b.z-x*Math.sin(yaw)+z*Math.cos(yaw),y:golfHeight(b)+height,
      });
      const ball=point(0,2,.022);
      for(const eye of [point(.91,0),point(0,1.36),point(0,-1.51),point(0,0,2.4)]){
        show(b,eye);
        expect(scene.children[0].visible).toBe(true);
      }
      show(b,point(0,0));expect(scene.children[0].visible).toBe(false);
      show(b,point(0,-2.6),ball);expect(scene.children[0].visible).toBe(false);
      show(b,point(2,-2.6),point(2,2,.022));expect(scene.children[0].visible).toBe(true);
      show(b,point(0,0,4),ball);expect(scene.children[0].visible).toBe(false);
      show(b,point(0,0,3),point(0,4,.022));expect(scene.children[0].visible).toBe(true);
      show(b,point(-151,0));expect(scene.children[0].visible).toBe(false);
    }
  });
  it('keeps tread clear of the fenders, bag tray and shafts across the turf step and steering range',()=>{
    const b=createBuggy(),h=VILLA_GOLF[0],scene=new THREE.Group(),show=createBuggyModel(scene);
    Object.assign(b,h.tee,{active:true,yaw:.82,steer:-.65,travel:2.23});
    show(b,h.tee);
    const cart=scene.getObjectByName('villa/golf-cart')!;
    const body=cart.children.filter((n): n is THREE.Mesh=>n instanceof THREE.Mesh&&!n.material.transparent);
    expect(body.length).toBeGreaterThan(5);
    for(const rise of [-.06,0,.06])for(const steer of [-.65,-.32,0,.32,.65])
      expect(treadDepth(body,rise,steer)).toBeLessThan(1e-6);
    const tyres: THREE.Object3D[]=[];
    cart.traverse(n=>{if(n.name==='buggy/tyre')tyres.push(n)});
    expect(tyres.length).toBe(4);
    let span=0;
    for(let j=4;j<=9;j+=.25){
      b.x=h.tee.x+j;
      show(b,h.tee);
      const contacts=tyres.map(t=>{
        const p=t.getWorldPosition(new THREE.Vector3());
        expect(p.y-.223).toBeCloseTo(golfHeight(p),6);
        expect(t.rotation.x).toBeCloseTo(10,5);
        expect(t.parent!.rotation.y).toBe(t.parent!.position.z>0?b.steer:0);
        return p.y-.223;
      });
      expect(cart.position.y).toBeCloseTo(contacts.reduce((a,v)=>a+v,0)/4,6);
      span=Math.max(span,Math.max(...contacts)-Math.min(...contacts));
    }
    expect(span).toBeGreaterThan(.04);
    let draws=0,triangles=0;
    cart.traverse(n=>{if(n instanceof THREE.Mesh){draws++;triangles+=(n.geometry.index?.count??n.geometry.attributes.position.count)/3;}});
    expect(draws).toBeLessThanOrEqual(25);
    expect(triangles).toBeLessThan(23000);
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
