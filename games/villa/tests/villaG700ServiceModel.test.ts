import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createGrandJetCabin } from '../src/villaGrandJetCabin.js';
import { G700_SEATS } from '../src/villaGrandJetCabinLayout.js';
import { G700Suite } from '../src/villaG700Suite.js';
import { VILLA_GRAND_JET_BUDGET } from '../src/villaGrandJetModel.js';
import { VILLA_GRAND_JET as jet, grandJetSkinX } from '../src/villaGrandJetModelDatums.js';
import { GRAND_TOURS } from '../src/villaGrandTour.js';
import { serviceChart } from '../src/villaG700ServiceChart.js';

const floor=jet.floorY;
const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
type Section={name:string;start:number;count:number};
const sections=(m:THREE.Mesh)=>m.geometry.userData.cabinSections as Section[]??[];
function body(){
  const cabin=createGrandJetCabin(),s=new G700Suite(),eye={x:0,y:floor+1.5,z:-5.1};
  const flight={tour:'valley',x:160,z:60,y:0,groundY:0,pitch:0,bank:0,speed:0,heading:0};
  const update=()=>{cabin.update(flight,.22,s);cabin.root.updateMatrixWorld(true);};
  const meshes=cabin.root.children.filter((m):m is THREE.Mesh=>m instanceof THREE.Mesh);
  const use=(...ids:string[])=>{
    for(const id of ids)expect(s.use(id,eye,false,true),id+' · '+eye.z).toMatch(/✓$/);
    update();
  };
  const part=(name:string)=>{
    const m=meshes.find(m=>sections(m).some(p=>p.name===name))!;
    const {index}=m.geometry,p=m.geometry.getAttribute('position'),c=m.geometry.getAttribute('color');
    const field=sections(m).find(o=>o.name===name)!;
    const box=new THREE.Box3(),points:THREE.Vector3[]=[];
    let rgb=v();
    for(let i=field.start;i<field.start+field.count;i++){
      const k=index!.getX(i),q=v().fromBufferAttribute(p,k);
      points.push(q);
      box.expandByPoint(q);
      rgb.add(v().fromBufferAttribute(c,k));
    }
    rgb=rgb.divideScalar(field.count);
    return {box,points,rgb,visible:box.getSize(v()).lengthSq()>1e-8};
  };
  const pick=(eye:THREE.Vector3,f:THREE.Vector3)=>{
    const hit=new THREE.Raycaster(eye,f,.001,3).intersectObjects(meshes,false)[0];
    if(!hit)return [];
    const k=hit.faceIndex!*3;
    return sections(hit.object as THREE.Mesh).filter(p=>k>=p.start&&k<p.start+p.count).map(p=>p.name);
  };
  const sight=(equipment?:string)=>{
    const {x,y,z}=s.pose(eye),{pitch,yaw}=(equipment?s.equipmentView(equipment,eye):s.serviceView(eye))!;
    return pick(v(x,y,z),v(0,0,-1).applyEuler(new THREE.Euler(pitch,yaw,0,'YXZ')));
  };
  const above=(x:number,z:number)=>{
    const p=s.service.place;
    return pick(v(x,.22,z).applyAxisAngle(v(0,1,0),p.yaw).add(v(p.x,floor+p.y,p.z)),v(0,-1,0));
  };
  update();
  return {cabin,s,eye,flight,meshes,update,use,part,sight,above};
}

describe('G700 private service on the installed airframe',()=>{
  it('plates all three meals and distinct drinks, removes them independently and reuses every batch',()=>{
    const {cabin,s,eye,meshes,update,use,part,above}=body();
    try{
      const triangles=meshes.reduce((n,{geometry:g})=>n+Math.min(g.drawRange.count,g.index?.count??g.getAttribute('position').count)/3,0);
      expect(meshes).toHaveLength(VILLA_GRAND_JET_BUDGET.cabinMeshes);
      expect(triangles).toBeLessThan(VILLA_GRAND_JET_BUDGET.derivedCabinTriangles);
      // Include all reserved digit indices even when only one numeral is lit.
      const capacity=meshes.reduce((n,{geometry:g})=>n+(g.index?.count??g.getAttribute('position').count)/3,0);
      expect(capacity).toBeLessThan(VILLA_GRAND_JET_BUDGET.derivedCabinTriangles);
      const hardware=meshes.map(m=>m.geometry);
      for(const z of [-5.06,-2.24,.55,3.47])for(const i of [0,1,2]){
        eye.z=z;eye.x=z<-.82?0:.169;
        use('service'+i);
        expect(part('service-setting').visible).toBe(true);
        expect(part('service-cover').visible).toBe(true);
        expect(part('service-board').visible).toBe(s.service.place.table<0);
        expect(part('service-food-'+i).visible).toBe(false);
        expect(part('service-liquid-'+i).visible).toBe(false);
        const p=s.service.place;
        const tray=part('service-setting');
        expect(tray.box.min.y).toBeCloseTo(floor+p.y,5);
        for(const q of tray.points){
          if(Math.abs(q.x)>grandJetSkinX(q.y,q.z))throw Error('Tray leaves the pressure shell');
        }
        const inside=tray.box.min.x>0?tray.box.min.x:-tray.box.max.x;
        expect(inside).toBeGreaterThan(eye.x+.19);
        s.tick(7);update();
        expect(part('service-cover').visible).toBe(false);
        expect(part('service-glass').visible).toBe(i!==2);
        expect(part('service-cup').visible).toBe(i===2);
        expect(above(0,.045)).toContain('service-food-'+i);
        expect(above(.098,-.137)).toContain('service-liquid-'+i);
        expect(part('service-food-'+i).box.min.y).toBeGreaterThan(tray.box.min.y+.018);
        expect(part('service-liquid-'+i).box.max.y).toBeGreaterThan(tray.box.min.y+.07);
        for(const other of [0,1,2])if(i!==other){
          expect(part('service-food-'+other).visible||part('service-liquid-'+other).visible).toBe(false);
        }
        use('serviceTaste');
        expect(above(0,.045)).toContain('service-setting');
        expect(part('service-food-'+i).visible).toBe(false);
        expect(part('service-liquid-'+i).visible).toBe(true);
        use('serviceSip');
        expect(above(.098,-.137)).toContain(i===2?'service-cup':'service-glass');
        expect(part('service-liquid-'+i).visible).toBe(false);
        expect(part('service-setting').visible).toBe(true);
        use('serviceClear');
        expect(part('service-setting').visible||part('service-board').visible).toBe(false);
        expect(meshes.every((m,j)=>m.geometry===hardware[j])).toBe(true);
      }
    }finally{cabin.dispose();}
  });

  it('picks the actual tray from every seat, both sides of the bed and all four aisle stops',()=>{
    const {cabin,s,eye,update,use,sight}=body();
    try{
      const check=(tag:string)=>{
        use('service1');
        expect(sight(),tag+' cover').toContain('service-cover');
        s.tick(6);update();
        expect(sight().some(n=>n==='service-food-1'||n==='service-setting'),tag+' sight '+sight().join()).toBe(true);
        use('serviceClear');
      };
      for(const [index,p] of G700_SEATS.entries()){
        eye.z=p.z;eye.x=p.z<-.82?0:.169;
        use('seat'+index);
        check('seat '+index);
        use('rise');
      }
      for(const z of [-5.06,-2.24,.55,3.47]){
        eye.z=z;eye.x=z<-.82?0:.169;
        check('zone '+z);
      }
      use('bed');
      check('bed left');
      use('roll');
      check('bed right');
    }finally{cabin.dispose();}
  });

  it('turns the visitor toward the actual bed and both display faces when switching equipment',()=>{
    const {cabin,s,eye,use,sight}=body();
    try{
      eye.x=.169;eye.z=3.47;
      expect(s.equipmentView('bedtv',eye)).toBeNull();
      use('turndown');
      expect(sight('turndown')).toContain('turn-open');
      use('turndown');
      expect(sight('turndown')).toContain('turn-made');
      use('bedtv');
      expect(sight('bedtv')).toContain('bed-tv');
      use('bed');
      expect(sight('bedtv')).toContain('bed-tv');
      use('rise');eye.x=0;eye.z=-2.24;
      expect(s.equipmentView('media',eye)).toBeNull();
      use('media');
      expect(sight('media')).toContain('cinema');
      use('media');
      expect(sight('media')).toContain('chart');
      use('seat5');
      expect(sight('media')).toContain('chart');
      use('media');
      expect(s.equipmentView('media',eye)).toBeNull();
    }finally{cabin.dispose();}
  });

  it('keeps every moulded liner inside the 44 mm airframe seal and the blind in its own recess',()=>{
    const {cabin,s,part,update}=body();
    try{
      s.blinds.fill(true);s.revision++;update();
      for(let slot=0;slot<20;slot++){
        const side=slot<10?'port':'starboard';
        const liner=part('window-'+side+'-'+slot%10),shade=part('shade-'+slot);
        const inset=(p:THREE.Vector3)=>grandJetSkinX(p.y,p.z)-Math.abs(p.x);
        const closest=Math.min(...liner.points.map(inset));
        expect(closest).toBeGreaterThan(.068);
        expect(Math.min(...shade.points.map(inset))).toBeGreaterThan(.05);
        expect(Math.max(...shade.points.map(inset))).toBeLessThan(closest-.009);
        const lip=liner.points.filter(p=>inset(p)<closest+.0001);
        expect(new Set(lip.map(q=>q.y+'/'+q.z)).size).toBeGreaterThanOrEqual(40);
      }
    }finally{cabin.dispose();}
  });

  it('turns down the quilt and bolsters while warming only the suite and preserving the aisle',()=>{
    const {cabin,eye,part,use}=body();
    try{
      eye.x=.169;eye.z=3.47;
      const day=part('turn-made');
      expect(day.visible).toBe(true);
      expect(part('turn-open').visible||part('turn-lamp').visible).toBe(false);
      const seat=part('seat-0').rgb;
      use('turndown');
      const bed=part('turn-open');
      expect(bed.visible&&part('turn-lamp').visible).toBe(true);
      expect(part('turn-made').visible).toBe(false);
      expect(bed.box.max.y).toBeLessThan(day.box.max.y);
      expect(bed.box.max.x).toBeLessThan(eye.x-.19);
      expect(bed.rgb.z/bed.rgb.x).toBeLessThan(day.rgb.z/day.rgb.x);
      expect(part('seat-0').rgb.distanceTo(seat)).toBeLessThan(1e-6);
      use('bed','reading');
      expect(part('turn-open').rgb.length()).toBeGreaterThan(bed.rgb.length());
      use('rise','turndown');
      expect(part('turn-made').box.equals(day.box)).toBe(true);
    }finally{cabin.dispose();}
  });

  it('plots the selected scenery and rotates the aircraft over a real waypoint without waiting for a movie frame',()=>{
    const {cabin,eye,flight,part,update,use}=body();
    try{
      eye.z=-2.19;
      use('media');
      expect(part('chart').visible).toBe(false);
      use('media');
      const scales=new Set<number>();
      for(const tour of GRAND_TOURS){
        flight.tour=tour.id;
        const post=tour.posts[Math.floor(tour.posts.length*.5)];
        flight.x=post.x;flight.z=post.z;flight.heading=0;update();
        const frame=serviceChart(tour.id);
        scales.add(frame.scale);
        const active=part('chart-route-'+tour.id);
        expect(active.visible).toBe(true);
        expect(part('sun-cinema').visible).toBe(false);
        for(const t of GRAND_TOURS)if(t!==tour)expect(part('chart-route-'+t.id).visible).toBe(false);
        const x=-2.2+frame.u(post.x),y=floor+1.014+frame.v(post.z);
        expect(active.points.some(p=>Math.hypot(p.y-y,p.z-x)<.00001)).toBe(true);
        const north=part('aircraft-marker').box;
        expect(north.max.y).toBeCloseTo(y+.035,5);
        flight.heading=Math.PI/2;update();
        const east=part('aircraft-marker').box;
        expect(east.max.z).toBeCloseTo(x+.035,5);
        expect(east.getCenter(v()).y).toBeCloseTo(y,5);
        flight.x+=17;update();
        expect(part('aircraft-marker').box.max.z-east.max.z).toBeCloseTo(17*frame.scale,5);
      }
      expect(scales.size).toBeGreaterThan(1);
      use('media');
      expect(part('chart').visible||part('aircraft-marker').visible).toBe(false);
    }finally{cabin.dispose();}
  });
});
