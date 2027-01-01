import * as THREE from 'three';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { beforeFurnishedScene } from './villaFurnishedScene.js';
import { furnishVilla } from '../src/villaFurnishings.js';
import { cottonRounds, spatula } from '../src/villaTreatmentTray.js';
import { mitredEdge } from '../src/villaTablemaker.js';
import { FINE_CUT, ROOM_CUT } from '../src/villaTableCuts.js';

const scene=new THREE.Scene();
const M=(name:string)=>scene.getObjectByName('salon/'+name) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
const down=new THREE.Vector3(0,-1,0);
let f:ReturnType<typeof furnishVilla>;
const tables=[
  [-7.6,0,3.55,2.2,1.25,.44],[-11.35,3.6,6.65,1.05,1.45,.43],[-10.5,3.6,-12.2,1.7,.85,.43],
  [24.6,3.6,4.4,1.5,.9,.42],[20.8,3.6,-4.6,1.75,.8,.46],[20.4,3.6,3.2,1.15,.75,.46],
  [24.05,3.6,-14.1,.62,.44,.7],[20.5,3.6,-11,.54,.54,.47,.3],
];
beforeFurnishedScene('Marquetry', ()=>{
  const ctx=new Proxy({}, {get:()=>()=>{},set:()=>true});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  try{f=furnishVilla(scene);}finally{vi.unstubAllGlobals();}
  scene.updateMatrixWorld(true);
});
afterAll(()=>{
  const geo=new Set<THREE.BufferGeometry>(),mat=new Set<THREE.Material>(),tex=new Set<THREE.Texture>();
  scene.traverse(o=>{if(o instanceof THREE.Mesh){geo.add(o.geometry);for(const m of [o.material].flat())mat.add(m);}});
  for(const m of mat){for(const t of Object.values(m))if(t instanceof THREE.Texture)tex.add(t);m.dispose();}
  for(const t of tex)t.dispose();
  for(const g of geo)g.dispose();
  scene.clear();
});

describe('Matching the bound centre, inlay and feet of the low tables',()=>{
  it('matches the profile, tangent and end of every mitre from below as well as above',()=>{
    for(const [profile,n]of [[FINE_CUT,10],[ROOM_CUT,3]] as const){
      const a=mitredEdge(2.2,1.25,.066,profile,n,0),b=mitredEdge(1.25,2.2,.066,profile,n,0).rotateY(Math.PI/2);
      const p=a.getAttribute('position'),q=b.getAttribute('position'),norm=a.getAttribute('normal');
      const v=new THREE.Vector3(),w=new THREE.Vector3(),ix=a.index!;
      const stride=2*(n+1);
      let gap=0,face=1;
      for(let i=0;i<p.count;i+=stride)gap=Math.max(gap,v.fromBufferAttribute(p,i+stride-1).distanceTo(w.fromBufferAttribute(q,i)));
      const origin=new THREE.Vector3(),normal=new THREE.Vector3();
      for(let i=0;i<ix.count;i+=3){
        const j=ix.getX(i);
        origin.fromBufferAttribute(p,j);
        v.fromBufferAttribute(p,ix.getX(i+1)).sub(origin);
        w.fromBufferAttribute(p,ix.getX(i+2)).sub(origin);
        normal.fromBufferAttribute(norm,j);
        face=Math.min(face,v.cross(w).normalize().dot(normal));
      }
      expect(gap).toBeLessThan(.000001);
      expect(face).toBeGreaterThan(.87);
      a.dispose();b.dispose();
    }
  });
  it('locates each of the eight horizontal tops on the old datum, from book field to brass to round-over',()=>{
    const wood=[M('table-walnut'),M('table-oak')],bead=M('table-satin');
    for(const m of wood){
      expect((m.material as THREE.MeshPhysicalMaterial).clearcoat).toBeGreaterThan(.12);
      expect(m.geometry.hasAttribute('uv1')).toBe(true);
    }
    const cast=new THREE.Raycaster();
    const measure=()=>{
      for(const [x,y,z,w,d,h,a=0] of tables){
        for(const side of [-1,1])for(const along of [true,false]){
          const reach=(along?d:w)/2;
          const shoot=(u:number)=>{
            const point=new THREE.Vector3(along?0:side*(reach-u),h+.01,along?side*(reach-u):0);
            point.applyAxisAngle(new THREE.Vector3(0,1,0),a).add(new THREE.Vector3(x,y,z));
            cast.set(point,down);cast.far=.081;
            return cast.intersectObjects([...wood,bead],false)[0];
          };
          for(const u of [.134,.059,.053,.043,.0405,.038,.009]){
            const hit=shoot(u);
            expect(hit?.point.y).toBeCloseTo(y+h,5);
            expect(hit?.object===bead).toBe(u===.0405);
          }
          expect(shoot(.0001).point.y).toBeLessThan(y+h-.003);
          expect(shoot(-.0003)).toBeUndefined();
        }
      }
    };
    measure();f.closeStock.withFine(measure);
  });
  it('stands all thirty glides on the measured pile or the exposed floor',()=>{
    const mats=scene.getObjectsByProperty('name','Batched villa details').filter(o=>o instanceof THREE.Mesh&&o.material===f.sewn);
    expect(mats.length).toBe(1);
    const pad=M('table-pad');
    const caster=new THREE.Raycaster();
    const inspect=()=>{
      const touches:number[]=[];
      for(const [x,y,z,w,d]of tables){
        const shoes=new Map<string,THREE.Vector3>();
        const a=pad.geometry.getAttribute('position');
        for(let i=0;i<a.count;i++){
          const v=new THREE.Vector3().fromBufferAttribute(a,i);
          if(Math.abs(v.x-x)>w*.53||Math.abs(v.z-z)>d*.53||Math.abs(v.y-y)>.04)continue;
          const k=w<.8?(v.x>x+.056?'right':v.z>z?'rear':'front'):[v.x>x,v.z>z].join();
          const old=shoes.get(k);
          if(!old||v.y<old.y)shoes.set(k,v);
        }
        expect(shoes.size).toBe(w<.8?3:4);
        for(const v of shoes.values()){
          caster.set(v.clone().addScaledVector(down,-.045),down);caster.far=.092;
          const support=caster.intersectObjects(mats,false)[0]?.point.y??y;
          touches.push((support-v.y)*1e3);
        }
      }
      expect(touches).toHaveLength(30);
      expect(Math.min(...touches)).toBeGreaterThan(-.03);
      expect(Math.max(...touches)).toBeLessThan(2.05);
    };
    inspect();f.closeStock.withFine(inspect);
  });
});

it('beds the three ceramic feet on the actual low table or dining top on either side of a camera cut',()=>{
  const wood=[M('table-walnut'),M('table-oak'),...scene.getObjectsByProperty('name','Batched villa details').filter(
    o=>o instanceof THREE.Mesh&&o.material.userData.villaMillStock==='oak')];
  const plant=M('cut-quince'),wheels=M('thrown-porcelain');
  const far=[wheels.geometry,plant.geometry];
  const camera=new THREE.PerspectiveCamera(46,16/9,.03,80);
  const cast=new THREE.Raycaster();
  for(const [x,y,z,scale]of [[-7.55,.44,3.30,1],[-8.5,.76,-2.8,42/46],[24.25,4.02,4.40,42/46]]){
    const check=(fine:boolean)=>{
      expect(plant.geometry!==far[1]).toBe(fine);
      expect(wheels.geometry!==far[0]).toBe(fine);
      const p=wheels.geometry.getAttribute('position');
      const touched=new Set<number>();
      for(let i=0;i<p.count;i++){
        const dx=p.getX(i)-x,dz=p.getZ(i)-z,r=Math.hypot(dx,dz);
        if(r>.12||Math.abs(p.getY(i)-y)>.00004)continue;
        if(r<.043*scale)continue;
        expect(r/scale).toBeCloseTo(.04635,5);
        const a=Math.round(Math.atan2(dx,dz)*8/Math.PI);
        if(touched.has(a))continue;
        touched.add(a);
        cast.set(new THREE.Vector3(x+dx,y+.005,z+dz),down);cast.far=.013;
        const top=cast.intersectObjects(wood)[0];
        expect(top?.point.y).toBeCloseTo(p.getY(i),5);
      }
      expect(touched.size).toBeGreaterThanOrEqual(16);
      cast.set(new THREE.Vector3(x,y+.175*scale,z),down);cast.far=.09;
      const face=cast.intersectObject(wheels)[0];
      expect(face.point.y).toBeCloseTo(y+.129*scale,5);
    };
    check(false);
    camera.position.set(x+.16,y+.64,z-.22);camera.lookAt(x,y,z);camera.updateMatrixWorld();
    f.closeStock.draw(camera,()=>check(true),1080);
  }
});

it('supports five upper-floor settings at both distances, selecting the finer cuts per room',()=>{
  const wood=[M('table-walnut'),M('table-oak')];
  const cups=scene.getObjectsByProperty('name','salon/upper-service') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[];
  expect(cups).toHaveLength(5);
  expect(new Set(cups.map(m=>m.material)).size).toBe(1);
  const far=cups.map(m=>m.geometry);
  const camera=new THREE.PerspectiveCamera(74,16/9,.03,150),caster=new THREE.Raycaster();
  for(const [x,y,z] of [[24.94,4.02,4.4],[-11.35,4.03,6.35],[-10.05,4.03,-12.2],[21.08,4.06,-4.6],[20.7,4.06,3.2]]){
    const cup=cups.find(m=>m.geometry.boundingBox!.containsPoint(new THREE.Vector3(x,y+.04,z)))!;
    expect(cup).toBeDefined();
    const survey=(fine:boolean)=>{
      expect(cup.geometry!==far[cups.indexOf(cup)]).toBe(fine);
      const points=cup.geometry.getAttribute('position');
      const shoe=new Set<number>();
      for(let i=0;i<points.count;i++){
        if(points.getY(i)>y+.000002)continue;
        const dx=points.getX(i)-x,dz=points.getZ(i)-z;
        expect(points.getY(i)).toBeCloseTo(y,5);
        expect(Math.min(...[.051,.058].map(r=>Math.abs(Math.hypot(dx,dz)-r)))).toBeLessThan(.000003);
        const direction=Math.round(Math.atan2(dx,dz)*8/Math.PI);
        if(shoe.has(direction))continue;
        shoe.add(direction);
        caster.set(new THREE.Vector3(x+dx,y+.012,z+dz),down);
        caster.far=.020;
        expect(caster.intersectObjects(wood)[0]?.point.y).toBeCloseTo(y,5);
      }
      expect(shoe.size).toBeGreaterThanOrEqual(16);
      caster.set(new THREE.Vector3(x+.00022,y+.20,z-.00015),down);
      caster.far=.15;
      expect(caster.intersectObject(cup)[0]?.point.y).toBeCloseTo(y+.009499+.0797,5);
    };
    survey(false);
    camera.position.set(x-.25,y+.42,z+.37);camera.lookAt(x,y,z);camera.updateMatrixWorld();
    f.closeStock.draw(camera,()=>{
      survey(true);
      expect(cups.filter((m,i)=>m.geometry!==far[i])).toHaveLength(1);
    },1080);
    expect(cup.geometry===far[cups.indexOf(cup)]).toBe(true);
  }
  // At 2160 lines both cups on the east side cover enough pixels to
  // justify the fine cast even though their centres are 4.4 m apart.
  camera.position.set(21,4.55,3.1);camera.lookAt(24.94,4.02,4.4);camera.updateMatrixWorld();
  f.closeStock.draw(camera,()=>{
    expect(cups.filter((m,i)=>m.geometry!==far[i])).toHaveLength(2);
  },2160);
});

it('keeps the three projecting bookmarks above the lower volume or wood wherever the tape clears the case',()=>{
  const books=scene.getObjectsByProperty('name','Batched villa details').find(o=>
    o instanceof THREE.Mesh&&o.material.color.getHex()===0xede6d4&&o.material.vertexColors) as THREE.Mesh;
  expect(books).toBeDefined();
  const p=books.geometry.getAttribute('position'),tint=books.geometry.getAttribute('color');
  const local=new THREE.Vector3();
  for(const [x,y,z,depth,angle] of [[-8.03,.505,3.575,.34,.09],[-10.99,4.03,-12.164,.228,0],[20.07,4.06,3.222,.228,0]]){
    let lowest=Infinity,reach=0,projections=0;
    for(let i=0;i<p.count;i++){
      if(Math.abs(p.getY(i)-y-.014)>.018||Math.abs(p.getX(i)-x)>.19||tint.getZ(i)>.75)continue;
      local.fromBufferAttribute(p,i).sub(new THREE.Vector3(x,y,z)).applyAxisAngle(new THREE.Vector3(0,1,0),-angle);
      const extension=-local.z-depth*.5;
      if(extension<=0||extension>.055)continue;
      reach=Math.max(reach,extension);lowest=Math.min(lowest,local.y);projections++;
    }
    expect(projections).toBeGreaterThan(48);
    expect(reach).toBeCloseTo(.044,5);
    expect(lowest).toBeGreaterThan(.00045);
  }
});

it.each([false,true])('seats both profiles of the walnut tray and separates the pot, cap, pump and spatula (near %s)',near=>{
  const fittings=scene.getObjectsByProperty('name','Batched villa details').filter(o=>o instanceof THREE.Mesh);
  const before=fittings.map(o=>(o as THREE.Mesh).geometry);
  const count=()=>fittings.reduce((sum,o)=>{
    const g=(o as THREE.Mesh).geometry;
    return sum+(g.index?.count??g.getAttribute('position').count)/3;
  },0);
  const base=count(),camera=new THREE.PerspectiveCamera(45,16/9,.05,80);
  const top=M('table-walnut'),caster=new THREE.Raycaster();
  const x=24.05,z=-14.1,h=4.3;
  camera.position.set(x+.29,near?h+.37:h+11,z+.14);
  camera.lookAt(x,h,z);camera.updateMatrixWorld();
  expect(base).toBeLessThanOrEqual(350000);
  f.closeStock.draw(camera,()=>{
    const swaps=fittings.filter((o,i)=>(o as THREE.Mesh).geometry!==before[i]);
    expect(swaps).toHaveLength(near?7:0);
    expect(count()-base).toBe(near?6546:0);
    const test=(u:number,v:number,from:number,dir:THREE.Vector3=down)=>{
      caster.set(new THREE.Vector3(x+u,h+from,z+v),dir);caster.far=.32;
      return caster.intersectObjects(fittings,false)[0]?.point.y-h;
    };
    for(const sign of [-1,1]){
      for(const dx of [.021,.168]){
        const u=dx*sign,v=-.094*sign;
        caster.set(new THREE.Vector3(x+u,h+.036,z+v),down);caster.far=.041;
        const surface=caster.intersectObject(top)[0]!.point.y;
        expect(h+test(u,v,-.015,new THREE.Vector3(0,1,0))).toBeCloseTo(surface,5);
      }
      // Probe horizontally through the open loop and move up into its grip.
      caster.set(new THREE.Vector3(x+sign*.265,h+.038,z+.009),new THREE.Vector3(-sign,0,0));
      caster.far=.076;
      expect(caster.intersectObjects(fittings,false)).toHaveLength(0);
      expect(test(sign*.226,.009,.095)).toBeCloseTo(.0627,3);
    }
    expect(test(-.119,-.027,.265)).toBeGreaterThan(.20);
    expect(test(-.169,-.027,.087)).toBeCloseTo(.0132,4);
    expect(test(.026,.012,.17)).toBeGreaterThan(.057);
    expect(test(.137,-.063,.119)).toBeCloseTo(.027,4);
    expect(test(.112,.088,.13)).toBeCloseTo(.015,4);
    // The centre line is 133.96 mm long for a 64 and a 65 mm
    // radius. Sample a 3 mm band centred halfway between those edges.
    const slope=Math.hypot(.111,.075);
    for(const delta of [-.0015,0,.0015]){
      const r=(.064+(slope-.065))*.5+delta;
      expect(test(.026+.111*r/slope,.012-.075*r/slope,.095)).toBeCloseTo(.009,4);
    }
  },1080);
  expect(fittings.every((o,i)=>(o as THREE.Mesh).geometry===before[i])).toBe(true);
});

it('rolls six rounds clear of the steel lip, and presses a concave bowl into the spa scoop',()=>{
  const pads=cottonRounds(),tool=spatula();
  const q=new THREE.Vector3(),r=q.clone(),s=q.clone();
  try{
    const c=pads.getAttribute('color'),p=pads.getAttribute('position');
    const n=pads.getAttribute('normal');
    let radius=0,low=Infinity,high=-Infinity,light=0,dark=Infinity,seams=0;
    for(let i=0;i<p.count;i++){
      q.fromBufferAttribute(p,i);
      radius=Math.max(radius,Math.hypot(q.x,q.z));
      low=Math.min(low,q.y); high=Math.max(high,q.y);
      light=Math.max(light,c.getX(i));dark=Math.min(dark,c.getX(i));
      if(i>0&&i<p.count-1&&(i-1)%53===0){
        expect(q.distanceTo(r.fromBufferAttribute(p,i+52))).toBeLessThan(.0000001);
        expect(r.fromBufferAttribute(n,i).distanceTo(s.fromBufferAttribute(n,i+52))).toBeLessThan(.00001);
        if(Math.abs(Math.abs(q.x)-.051)<.000001&&q.y<.053)seams++;
      }
    }
    expect(seams).toBe(6);
    expect(radius).toBeLessThan(.056);
    expect(high).toBeGreaterThan(.066);
    expect(high).toBeLessThan(.074);
    expect(low).toBeCloseTo(.009,6);
    expect(light-dark).toBeGreaterThan(.38);
    const brush=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
    try{
      const cast=new THREE.Raycaster(),body=new THREE.Mesh(tool,brush);
      const probe=(x:number,z:number)=>{
        cast.set(new THREE.Vector3(x,.02,z),down);
        const hits=cast.intersectObject(body).map(hit=>hit.point.y);
        return [Math.max(...hits),Math.min(...hits)];
      };
      const [lip]=probe(.053,.0146),[bowl,base]=probe(.053,0);
      expect(base).toBeCloseTo(0,6);
      expect(lip-bowl).toBeGreaterThan(.003);
      expect(bowl-base).toBeGreaterThan(.0024);
      expect(probe(-.042,0)[1]).toBeCloseTo(0,6);
    }finally{brush.dispose();}
  }finally{tool.dispose();pads.dispose();}
});
