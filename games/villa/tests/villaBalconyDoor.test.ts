import * as THREE from 'three';
import {afterAll,expect,it} from 'vitest';
import {VillaModelBuilder,villaMaterial} from '../src/villaModel.js';
import {faceVillaStone} from '../src/villaAshlar.js';
import {hangLoggia,loggiaMember} from '../src/villaBalconyDoor.js';
import {loggiaCuts} from '../src/villaLoggiaCuts.js';
import {satinBronze} from '../src/villaDrawnBronze.js';
import {casePassage,fitFixedLight} from '../src/villaOpeningStock.js';
import {VILLA_OPENING_SCHEDULE,STOREY} from '../src/villaWorld.js';

const scene=new THREE.Scene();
const m={metal:satinBronze(),gasket:villaMaterial('#343736',.87),glass:villaMaterial('#d6e9ef',.13),
  timber:villaMaterial('#988173',.58),stone:villaMaterial('#dedbca',.74)};
const opening=VILLA_OPENING_SCHEDULE.filter(s=>s.door&&s.axis==='x'&&s.fixed===9&&s.base===STOREY);
const door=opening[0],w=door.to-door.from;
const bay=new VillaModelBuilder(scene,'balcony');
hangLoggia(bay,w,34,m);
const leaf=bay.finish();
const frame=new VillaModelBuilder(scene,'opening');
casePassage(frame,w,true,21,m);
frame.at(-3.05,0,0,0,()=>fitFixedLight(frame,3.2,67,m));
const surround=frame.finish();
scene.updateMatrixWorld(true);
const ray=(x:number,y:number,z:number,dx:number,dy:number,dz:number,length=1)=>
  new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(dx,dy,dz),0,length);
const axis=.222;
afterAll(()=>{
  scene.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
  for(const a of Object.values(m)){
    for(const t of Object.values(a))if(t instanceof THREE.Texture)t.dispose();
    a.dispose();
  }
});

it.each(Object.keys(loggiaCuts) as (keyof typeof loggiaCuts)[])('retains the open channels and volume of the %s die',key=>{
  const g=loggiaMember(key,11);
  const p=g.getAttribute('position'),uv=g.getAttribute('uv'),idx=g.index;
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),n=a.clone();
  let volume=0,bad=0;
  for(let i=0;i<(idx??p).count;i+=3){
    const u=idx?.getX(i)??i,v=idx?.getX(i+1)??i+1,t=idx?.getX(i+2)??i+2;
    a.fromBufferAttribute(p,u);b.fromBufferAttribute(p,v);c.fromBufferAttribute(p,t);
    volume+=a.dot(n.crossVectors(b,c))/6;
    const area=n.crossVectors(c.sub(a),b.sub(a)).length();
    const map=Math.abs((uv.getX(v)-uv.getX(u))*(uv.getY(t)-uv.getY(u))-
      (uv.getY(v)-uv.getY(u))*(uv.getX(t)-uv.getX(u)));
    if(!(area>1e-12&&map>1e-13))bad++;
  }
  expect(bad).toBe(0);
  expect(Math.abs(1e9*volume/loggiaCuts[key].volume-1)).toBeLessThan(.0006);
  g.dispose();
});

it('keeps the full cased opening, the reveal and the adjacent sill clear',()=>{
  expect(opening).toHaveLength(1);
  expect(door.from).toBeCloseTo(-8.5,6);expect(w).toBeCloseTo(2.3,6);
  expect(leaf.children).toHaveLength(3);
  const bounds=new THREE.Box3().setFromObject(leaf);
  expect(bounds.max.z).toBeCloseTo(.266,6);
  expect(bounds.min.y).toBeCloseTo(0,6);
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone();
  const clear=new THREE.Box3(new THREE.Vector3(-w/2+.00001,.013,-.32),new THREE.Vector3(w/2-.00001,2.959,.32));
  let crossed=0;
  for(const m of leaf.children as THREE.Mesh[]){
    const p=m.geometry.getAttribute('position');
    for(let i=0;i<p.count;i+=3){
      a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2);
      if(clear.intersectsTriangle(new THREE.Triangle(a,b,c)))crossed++;
    }
  }
  expect(crossed).toBe(0);
  for(let i=0;i<=32;i++){
    const x=-3.45+i*.059;
    const fixed=ray(x,.309,axis,0,0,-1).intersectObject(surround)[0];
    const parked=ray(x,.309,0,0,0,1).intersectObject(leaf)[0];
    expect(parked.point.z-fixed.point.z).toBeGreaterThan(.019);
  }
  for(const x of [-1.14,0,1.14]){
    const sill=ray(x,.32,.08,0,-1,0).intersectObject(surround)[0];
    expect(sill.point.y).toBeLessThanOrEqual(.012);
    expect(sill.point.y).toBeGreaterThan(.007);
  }
});

it('models both 20 mm deep hand recesses, the pressure gaskets and the glazing independently',()=>{
  for(const side of [-1,1]){
    const face=(x:number,y:number)=>ray(x,y,axis+side*.156,0,0,-side).intersectObject(leaf)[0];
    const inside=face(-1.241,1.04),edge=face(-1.262,1.04);
    expect((inside.object as THREE.Mesh).material).toBe(m.gasket);
    expect((edge.object as THREE.Mesh).material).toBe(m.metal);
    expect(inside.distance-edge.distance).toBeCloseTo(.02052,5);
    const window=face(-2.395,1.41);
    expect((window.object as THREE.Mesh).material).toBe(m.glass);
    expect(window.uv!.x).toBeCloseTo(side<0?6.5:3.5,5);
    expect((window.point.z-axis)*side).toBeCloseTo(.008,6);
    expect((face(-1.329,1.41).object as THREE.Mesh).material).toBe(m.gasket);
    expect((face(-1.321,1.41).object as THREE.Mesh).material).toBe(m.metal);
  }
});

it('seats all five rail brackets on the actual facing, with exposed returns and recessed drives',()=>{
  const facing=new VillaModelBuilder(scene,'facing');
  faceVillaStone(facing,m.stone);
  const lintel=facing.finish();
  lintel.position.set(-(door.from+door.to)/2,-door.base,-door.fixed);
  lintel.updateMatrixWorld(true);
  const face=(x:number,y:number,o:THREE.Object3D)=>ray(x,y,.35,0,0,-1).intersectObject(o)[0].point.z;
  for(const x of [-3.317,-2.352,-1.264,-.13,1.114]){
    const top=face(x,3.096,leaf);
    for(const dx of [-.044,-.026,0,.026,.044]){
      const front=face(x+dx,3.096,lintel);
      const back=ray(x+dx,3.096,.11,0,0,1).intersectObject(leaf)[0];
      expect((back.object as THREE.Mesh).material).toBe(m.gasket);
      expect(back.point.z).toBeCloseTo(front,5);
      expect(top-front).toBeCloseTo(.0135,5);
    }
    for(const dx of [-.026,.026]){
      const rim=face(x+dx+.006,3.114,leaf);
      expect(rim-top).toBeCloseTo(.0051,5);
      expect(rim-face(x+dx+.0004,3.114,leaf)).toBeCloseTo(.00355,5);
    }
    const rest=ray(x,3.04,.214,0,1,0).intersectObject(leaf)[0].point.y;
    expect(rest).toBeCloseTo(3.046,5);
  }
});

it('carries both hangers on paired treads, leaves the suspension slot and the shoe groove hollow',()=>{
  for(const x of [-3.367,-1.345])for(const side of [-1,1]){
    const z=axis+side*.019;
    const wheel=ray(x,3.031,z,0,-1,0).intersectObject(leaf)[0];
    expect((wheel.object as THREE.Mesh).material).toBe(m.gasket);
    expect(wheel.point.y).toBeCloseTo(3.016,5);
    const tread=ray(x+.046,3.03,z,0,-1,0).intersectObject(leaf)[0];
    expect(tread.point.y).toBeCloseTo(2.978,6);
    expect(wheel.point.y-tread.point.y).toBeCloseTo(.038,5);
  }
  expect(ray(-2.395,2.95,axis,0,1,0).intersectObject(leaf)[0].point.y).toBeCloseTo(3.039,6);
  expect(ray(-2.395,.001,axis,0,1,0).intersectObject(leaf)[0].point.y).toBeCloseTo(.034,6);
  const guide=ray(-1.397,.033,axis,0,-1,0).intersectObject(leaf)[0];
  expect(guide.point.y).toBeCloseTo(.032,6);
  expect(ray(-1.397,.033,axis+.004,0,-1,0).intersectObject(leaf)[0].point.y).toBeCloseTo(.008,6);
});
