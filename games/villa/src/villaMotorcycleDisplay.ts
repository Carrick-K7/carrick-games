import * as THREE from 'three';
import { VillaModelBuilder } from './villaModel.js';
import { gaugeDigits } from './villaCockpitArchitecture.js';
import { villaRoadInkSheet } from './villaRoadSightInk.js';
import { villaBikeDrive } from './villaHandling.js';
import type { MotorcycleFinish } from './villaScooterPresswork.js';
import type { P3 } from './villaVehicleSections.js';

/** The TFT stays fixed behind the windscreen, independently of the fork.
 * Panel, legends, selected gear and rev bar share a single draw call. */
export function motorcycleDisplay(b:VillaModelBuilder,m:MotorcycleFinish) {
  const y=.986,z=.537,tip=.476,cos=Math.cos(tip),sin=Math.sin(tip);
  b.beam([0,.821,.59],[0,y,z],.023,m.frame);
  b.geometry(new THREE.BoxGeometry(.168,.098,.026),m.carbon,[0,y,z],[tip,0,0]);
  const point=(x:number,v:number,d=.015):P3=>[x,y+v*cos+d*sin,z+v*sin-d*cos];
  const layer=(name:'paper'|'neutral'|'rpm')=>{
    const positions:number[]=[],rgb:number[]=[];
    const quad=(x:number,v:number,dx:number,dy:number,skew:number,c:number,d=.0145)=>{
      const tint=new THREE.Color(c);
      const corners=[point(x,v,d),point(x+dx,v,d),point(x+dx+skew,v+dy,d),point(x+skew,v+dy,d)];
      for(const i of [0,2,1,0,3,2]){
        positions.push(...corners[i]);rgb.push(tint.r,tint.g,tint.b);
      }
    };
    const bar=(x:number,v:number,w:number,h:number,c:number)=>quad(x,v,w,h,0,c);
    if(name==='neutral'){
      const green=0x71f7ad;
      bar(.038,-.017,.005,.025,green);
      bar(.053,-.017,.005,.025,green);
      quad(.038,-.017,.005,.025,.015,green);
    }else{
      const fixed=name==='paper';
      if(fixed){
        quad(-.074,-.039,.148,.078,0,0x0a1725,.0136);
        bar(.026,-.032,.001,.049,0x588198);
        bar(-.065,-.032,.079,.001,0x345a6a);
        bar(-.065,-.031,.019,.002,0xe03d27);
        for(let i=0;i<7;i++)bar(-.062+i*.019,.019,.001,.003,0xabc0ca);
        // Small km/h legend. The rider sees the panel from -Z, so +X reads left.
        const ink=0x97bed0;
        for(const x of [-.050,-.066])bar(x,-.018,.00135,.009,ink);
        quad(-.054,-.018,.0015,.004,.004,ink);
        quad(-.050,-.014,.0015,.003,-.0035,ink);
        for(const x of [-.055,-.058,-.061,-.070])bar(x,-.018,.0013,.006,ink);
        bar(-.061,-.013,.007,.0013,ink);
        bar(-.070,-.013,.004,.0013,ink);
        quad(-.062,-.019,.0013,.01,-.0026,ink);
      }
      for(let i=0;i<28;i++){
        const color=fixed?0x243847:i<23?0x6de3eb:0xff4b39;
        quad(.060-i*.00455,.025,.0039,.006,-.001,color,fixed?.0145:.0155);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    return g;
  };
  const speed=gaugeDigits((x,v)=>point(-.010+x,v-.005),.016);
  const gear=gaugeDigits((x,v)=>point(.048+x,v-.005),.012,1);
  const rpm=layer('rpm'),neutral=layer('neutral');
  const cluster=new THREE.Group();cluster.name='820RR/TFT';b.root.add(cluster);
  const refresh=villaRoadInkSheet(cluster,{paper:layer('paper'),speed:speed.geometry,gear:gear.geometry,neutral,rpm});
  let last=-1;
  return (velocity:number,running:boolean)=>{
    cluster.visible=running;
    if(!running)return;
    const drive=villaBikeDrive(velocity);
    const updated=speed.set(Math.abs(velocity)*3.6),shifted=gear.set(drive.gear);
    const bars=Math.round(drive.rpm/13000*28);
    if(!updated&&!shifted&&bars===last)return;
    if(!drive.gear)gear.geometry.setDrawRange(0,0);
    neutral.setDrawRange(0,drive.gear?0:18);
    rpm.setDrawRange(0,bars*6);
    last=bars;refresh();
  };
}
