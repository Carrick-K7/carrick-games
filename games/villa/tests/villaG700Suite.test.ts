import { describe, expect, it } from 'vitest';
import { Group, Mesh, MeshBasicMaterial } from 'three';
import { G700Suite } from '../src/villaG700Suite.js';
import { G700_BERTHS, G700_SEATS, g700Zone } from '../src/villaGrandJetCabinLayout.js';
import { VILLA_GRAND_JET as jet } from '../src/villaGrandJetModelDatums.js';
import { createVillaGrandJetFlight } from '../src/villaGrandJetFlight.js';
import { createVillaGrandJetModel } from '../src/villaGrandJetModel.js';
import { VILLA_HANGAR, VILLA_PRIVATE_G700 } from '../src/villaAirfieldLayout.js';
import { VillaGrandJetVisit } from '../src/villaGrandJetVisit.js';

function guest() {
  const suite = new G700Suite();
  const eye = { x: 0, y: jet.floorY + 1.5, z: -8 };
  const use = (id:string, parked=true) => suite.use(id, eye, false, parked);
  const doAll = (...ids:string[]) => {
    for (const id of ids) expect(use(id), id+' at '+eye.z).toMatch(/✓$/);
  };
  return { suite, eye, use, doAll };
}

describe('G700 · guest equipment', () => {
  it('offers all 13 places from their aisle and unbuckles before returning to that exact point', () => {
    const { suite, eye, doAll, use } = guest();
    expect(G700_SEATS).toHaveLength(13);
    G700_SEATS.forEach(({x,z}, i) => {
      eye.z=z;
      const aisle={...eye};
      doAll('seat'+i);
      expect(suite.pose(eye)).toMatchObject({x,z});
      doAll('belt','recline');
      expect(suite.pose(eye).y).toBeLessThan(jet.floorY+1);
      if(i<4) {
        doAll('rotate','slide','legs');
        expect(suite.pose(eye).z).not.toBe(z);
        expect(use('table0')).toMatch(/upright/);
      }
      expect(use('rise')).toMatch(/Unbuckle/);
      doAll('belt','rise');
      expect(suite.resting).toBe(false);
      expect(eye).toEqual(aisle);
    });
  });

  it('converts the paired seats and divan to six berths and lets the owner use either side of the permanent bed', () => {
    const {suite, eye, doAll, use} = guest();
    eye.z=-5;
    doAll('table1');
    expect(use('convert')).toMatch(/Stow/);
    doAll('table1');
    const positions = new Set<string>();
    G700_BERTHS.forEach(({x,z},i) => {
      eye.z=z;
      if(!suite.converted[g700Zone(z)])doAll('convert');
      expect(suite.secure).toBe(false);
      expect(suite.choices(z,true).some(o=>/^(seat|table)/.test(o.id))).toBe(false);
      doAll('nap'+i,'reading');
      const pose=suite.pose(eye);
      expect(pose.x).toBe(x);
      positions.add([pose.x,pose.z].join());
      doAll('rise');
    });
    eye.z=3;
    doAll('bed','alarm','wake');
    for(let i=0;i<2;i++){
      const pose=suite.pose(eye);
      positions.add([pose.x,pose.z].join());
      doAll('roll');
    }
    expect(positions.size).toBe(jet.cabin.sleeps);
    doAll('rise');
    for(const z of [-5,-2,.55]){eye.z=z;doAll('convert');}
    expect(suite.secure).toBe(true);
  });

  it('uses the actual table, cup, heat timer and locks out stowage with crockery on the table', () => {
    const {suite,eye,doAll,use} = guest();
    doAll('fridge','coffee','brew','ice','coffee','coffee','oven');
    expect(suite.cup).toBe('hand');
    suite.tick(4);
    doAll('power');
    suite.tick(50);
    expect(suite.heat).toBe(4);
    expect(use('tap')).toMatch(/power/);
    doAll('power');
    suite.tick(4);
    eye.z=.55;
    doAll('table2','table3','cutlery','place2','meal');
    expect(suite.meal).toBe('served');
    expect(use('table3')).toMatch(/Clear/);
    doAll('meal','cutlery');
    expect(use('table2')).toMatch(/Clear/);
    doAll('drink','table2','table3');
    eye.z=-8;
    doAll('coffee');
    expect(suite.cup).toBe('shelf');
    expect(suite.secure).toBe(true);
    expect(suite.water).toBe(98);
  });

  it('moves the divider and bath door independently and services both lavatories only at the stand', () => {
    const v=new VillaGrandJetVisit();
    v.phase='cabin';
    v.eye={x:.169,y:jet.floorY+1.5,z:3};
    const act=(id:string)=>v.suite.use(id,v.eye,false,true);
    act('divider');
    for(let i=0;i<40;i++)v.walk(1,0,0,.05);
    expect(v.eye.z).toBeGreaterThan(2.15);
    act('divider');
    for(let i=0;i<60;i++)v.walk(1,0,Math.PI,.05);
    act('lock');act('lid');act('flush');act('temp');act('screen');act('shower');act('tap');
    expect(v.suite.water).toBe(99);
    v.suite.tick(100);
    expect(v.suite.waste).toBe(100);
    expect(v.suite.shower||v.suite.tap).toBe(false);
    for(let i=0;i<50;i++)v.walk(1,0,0,.05);
    expect(v.eye.z).toBeGreaterThanOrEqual(4.87);
    act('lock');
    for(let i=0;i<230;i++)v.walk(1,0,0,.05);
    expect(v.suite.use('refill',v.eye,false,false)).toMatch(/Park/);
    expect(v.suite.use('door',v.eye,false,false)).toMatch(/locked/);
    act('refill');act('lid');act('flush');
    expect(v.suite.lid).toEqual([true,true]);
    expect(v.suite.water).toBe(99);
  });

  it('keeps twenty shades, scenes, entertainment, air and offline conference controls local to this aircraft', () => {
    const {suite,eye,doAll,use}=guest();
    const revision=suite.revision;
    suite.tick(11);
    expect(suite.revision).toBe(revision);
    jet.windows.z.forEach((z,i)=>{eye.z=z;doAll('blind'+i,'blind'+(i+10));});
    expect(suite.status.shades).toBe(20);
    doAll('night','night');
    expect(suite.status.shades).toBe(0);
    eye.z=.55;
    expect(use('conference')).toMatch(/network/);
    doAll('wifi','conference','charge','climate','fresh');
    suite.tick(30,2400);
    expect(suite.media).toBe(2);
    expect(suite.charge).toBeGreaterThan(12);
    expect(suite.air).toBeGreaterThan(22);
    expect(suite.altitude).toBeGreaterThan(0);
    doAll('wifi');
    expect(suite.media).toBe(0);
    expect(new G700Suite().charge).toBe(12);
  });
});

describe('G700 · hangar and cockpit',()=>{
  it('requires clear stairs and an open hangar, physically rolls to storage and back, and blocks the tug path',()=>{
    const f=createVillaGrandJetFlight(),s=new G700Suite().systems;
    const command=(id:string)=>s.operate(id,f,0,false);
    expect(s.operate('tow',f,1,false)).toMatch(/stairs/);
    command('hangar');s.tick(f,5,0);
    expect(command('tow')).toMatch(/open/);
    command('hangar');s.tick(f,4,0);
    command('tow');
    expect(s.groundPower||s.dispatch).toBe(false);
    expect(s.blocksWalk(160,43)).toBe(true);
    expect(s.blocksWalk(130,43)).toBe(false);
    s.tick(f,10,0);
    expect(f.heading).toBeGreaterThan(0);expect(f.heading).toBeLessThan(Math.PI/2);
    expect(f.x).toBeGreaterThan(VILLA_PRIVATE_G700.x);expect(f.z).toBeLessThan(VILLA_PRIVATE_G700.z);
    expect(command('hangar')).toMatch(/Towing/);
    s.tick(f,43,0);
    expect(f.x).toBe(VILLA_HANGAR.x);expect(f.heading).toBeCloseTo(Math.PI/2);
    expect(f.z).toBe(VILLA_HANGAR.z);
    expect(s.dispatch).toBe(false);
    command('tow');s.tick(f,53,0);
    expect(f.x).toBe(VILLA_PRIVATE_G700.x);expect(f.heading).toBe(0);
    expect(f.z).toBe(VILLA_PRIVATE_G700.z);
    expect(f.wheelAngle).toBeCloseTo(0);
    expect(s.dispatch&&s.groundPower).toBe(true);
    command('engine0');command('engine1');command('gpu');
    expect(s.live||s.dispatch).toBe(false);
    command('aux');
    expect(s.live).toBe(true);
    command('engine0');command('engine1');
    expect(s.dispatch).toBe(true);
    f.phase='scenic';f.airborne=true;
    s.tick(f,10,0);
    expect(s.fuel).toBeLessThan(100);
    for(const id of ['tow','service','gpu','engine0','seat'])expect(command(id)).toMatch(/Park/);
  });

  it('changes actual display output and the wing lamps on the existing airframe batch',()=>{
    const f=createVillaGrandJetFlight(),s=new G700Suite(),m=createVillaGrandJetModel(new Group(),f);
    try{
      const display=m.root.getObjectByName('grandjet-avionics-print') as Mesh;
      const colors=(m.root.getObjectByName('grandjet-pressure-airframe') as Mesh).geometry.getAttribute('color');
      const red=()=>colors.getX(colors.count-1);
      const initial=red();
      s.systems.operate('lamps',f,0,false);
      s.systems.operate('bright',f,0,false);
      m.update(f,0,0,false,s);
      expect((display.material as MeshBasicMaterial).color.r).toBe(.75);
      expect(red()).toBeGreaterThan(initial);
      s.systems.operate('lamps',f,0,false);
      m.update(f,0,0,false,s);
      expect(red()).toBeCloseTo(initial);
    }finally{m.dispose();}
  });
});
