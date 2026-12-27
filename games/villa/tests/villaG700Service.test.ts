import { describe, expect, it } from 'vitest';
import { G700_MENU } from '../src/villaG700Service.js';
import { G700Suite } from '../src/villaG700Suite.js';
import { G700_SEATS, g700Zone } from '../src/villaGrandJetCabinLayout.js';
import { VILLA_GRAND_JET as jet } from '../src/villaGrandJetModelDatums.js';

const stations=[-7.6,-5.1,-2.24,.55,3.47,5.9];
function guest(zone=1){
  const suite=new G700Suite();
  const eye={x:0,y:jet.floorY+1.5,z:stations[zone]};
  const at=(i:number)=>{eye.x=i===3||i===4?.169:0;eye.z=stations[i];};
  at(zone);
  const use=(id:string,parked=true)=>suite.use(id,eye,false,parked);
  const done=(...ids:string[])=>{for(const id of ids)expect(use(id),id+' at '+eye.z).toMatch(/✓$/);};
  const items=(zh=false)=>suite.choices(eye.z,zh);
  return {suite,eye,at,use,done,items};
}

describe('G700 private dining and turndown',()=>{
  it('offers paired plates in each living area, waits on the foreground clock and clears empty dishes',()=>{
    for(const zone of [1,2,3,4])for(const [dish,m] of G700_MENU.entries()){
      const {suite:s,eye,at,use,done,items}=guest(zone);
      const id='service'+dish;
      const label=(zh:boolean)=>items(zh).find(o=>o.id===id)!.label;
      expect(label(true)).toContain(m.zh);
      expect(label(true)).toContain(m.drinkZh);
      expect(label(false)).toContain(m.en);
      expect(label(false)).toContain(m.drinkEn);
      expect(s.serviceView(eye)).toBeNull();
      done(id);
      expect(s.status.service).toMatchObject({phase:'preparing',zone,dish,remaining:m.seconds});
      expect(s.secure).toBe(false);
      expect(s.serviceView(eye)).toBeTruthy();
      const revision=s.revision;
      for(const dt of [0,-1,NaN,Infinity])s.tick(dt);
      expect(s.revision).toBe(revision);
      expect(use(id)).not.toContain('✓');
      expect(use('serviceTaste')).not.toContain('✓');
      s.tick(m.seconds-.25);
      expect(s.service.phase).toBe('preparing');
      expect(s.status.service.remaining).toBe(1);
      expect(items().find(o=>o.id==='serviceCancel')?.label).toContain('1 s');
      s.tick(.25);
      expect(s.status.service).toMatchObject({phase:'served',ate:false,sipped:false,remaining:0});
      at(5);
      expect(s.serviceView(eye)).toBeNull();
      expect(use('serviceTaste')).not.toContain('✓');
      expect(items().some(o=>o.id==='serviceClear')).toBe(true);
      at(zone);
      const actions=dish%2?['serviceTaste','serviceSip']:['serviceSip','serviceTaste'];
      done(actions[0]);
      expect(use(actions[0])).not.toContain('✓');
      expect(s.service.phase).toBe('served');
      done(actions[1]);
      expect(s.status.service).toMatchObject({phase:'finished',ate:true,sipped:true});
      expect(s.secure).toBe(false);
      done('serviceClear');
      expect(s.status.service).toMatchObject({phase:'idle',zone:-1,dish:-1});
      expect(s.secure).toBe(true);
      expect(s.serviceView(eye)).toBeNull();
      expect(s.water).toBe(99);
      expect(s.waste).toBe(1);
    }
  });

  it('locates all thirteen seats at their own table or sideboard and respects a manually opened leaf',()=>{
    const {suite:s,eye,done,use}=guest();
    for(const [index,p] of G700_SEATS.entries()){
      eye.z=p.z;
      done('seat'+index,'service1');
      const {table,x,z}=s.service.place,zone=g700Zone(eye.z);
      if(zone===2){
        expect(table).toBe(-1);
        expect(Math.abs(z-p.z)).toBeLessThan(.9);
      }else{
        expect(table).toBe((zone===3?2:0)+Number(p.x<0));
        expect(s.tables[table]).toBe(true);
        expect(Math.abs(x-p.x)).toBeLessThan(.1);
        expect(use('table'+table)).toMatch(/clear the tray/);
        expect(use('recline')).toMatch(/Stow/);
      }
      done('rise');
      expect(use('convert')).toMatch(/clear the tray/);
      done('serviceCancel');
      expect(s.secure).toBe(true);
    }
    expect(s.water).toBe(100);
    expect(s.waste).toBe(0);
    eye.z=-5;
    done('table1','service0');
    expect(s.service.place.table).toBe(1);
    s.tick(4);
    done('serviceClear');
    expect(s.tables).toEqual([false,true,false,false]);
    expect(s.secure).toBe(false);
    done('table1');
    expect(s.secure).toBe(true);
  });

  it('reserves the galley in both directions, leaving no unsafe conversion or stranded order',()=>{
    const {suite:s,at,use,done}=guest(0);
    done('fridge');at(3);
    expect(use('service0')).toMatch(/manual/);
    at(0);done('oven');at(1);
    expect(use('service1')).toMatch(/manual/);
    s.tick(10);at(3);
    expect(use('service1')).toMatch(/manual/);
    done('table3','meal','meal','table3');
    at(0);done('coffee');
    expect(s.secure).toBe(false);
    at(2);
    expect(use('service0')).toMatch(/manual/);
    at(0);done('coffee','coffee','coffee','coffee');
    at(3);done('table2','table3','cutlery');
    expect(use('service2')).toMatch(/manual/);
    done('cutlery','table3','table2','convert');
    expect(use('service1')).toMatch(/Restore seats/);
    done('convert','service1');
    for(const id of ['meal','cutlery','convert'])expect(use(id)).toMatch(/Cancel/);
    at(0);
    for(const id of ['coffee','fridge','oven'])expect(use(id)).toMatch(/Cancel/);
    done('power');
    s.tick(12);
    expect(s.service.remaining).toBe(6);
    done('serviceCancel');
    expect(s.secure).toBe(true);
    at(1);expect(use('service2')).toMatch(/power/);
    at(0);done('power');
    at(1);done('service2');s.tick(5);
    at(0);done('power','serviceClear','power','fridge','oven');
    expect(s.heat).toBe(8);
  });

  it('permits parked or crew-led scenic service and secures a tray before descent, even on loss of power',()=>{
    const {suite:s,at,use,done}=guest(1);
    expect(use('service0',false)).toMatch(/cruise/);
    s.crew=true;
    s.tick(.1,250,'scenic');
    expect(use('service0',false)).toContain('✓');
    s.tick(2,250,'scenic');
    at(0);done('power');
    s.tick(1,250,'return');
    expect(s.service.active).toBe(false);
    expect(s.secure).toBe(true);
    expect(s.water).toBe(100);
    done('power');at(2);
    expect(use('service1',false)).toMatch(/scenic/);
    s.tick(1,250,'scenic');
    expect(use('service1',false)).toContain('✓');
    s.tick(10,250,'scenic');
    expect(s.service.phase).toBe('served');
    s.tick(.1,250,'approach');
    expect(s.secure).toBe(true);
    expect(s.water).toBe(99);
    expect(s.waste).toBe(1);
    expect(new G700Suite().service.active).toBe(false);
  });

  it('bounds the water reservation and keeps bedside service separate from fixed night linen',()=>{
    const {suite:s,at,use,done}=guest(4);
    s.water=.5;
    expect(use('service2')).toMatch(/water/);
    s.water=1;s.waste=99;
    done('bed','turndown','service2');
    expect(s.status.turndown).toBe(true);
    expect(s.secure).toBe(false);
    done('roll','rise');at(5);
    expect(use('tap')).toMatch(/water/);
    done('serviceCancel');
    expect(s.water).toBe(1);
    expect(s.waste).toBe(99);
    expect(s.secure).toBe(true);
    at(4);
    done('turndown','night');
    expect(s.turndown).toBe(true);
    expect(s.blinds.every(Boolean)).toBe(true);
    done('night');
    expect(s.turndown||s.night).toBe(false);
    expect(s.secure).toBe(true);
  });
});
