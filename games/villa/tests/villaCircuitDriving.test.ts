import { afterEach, describe, expect, it, vi } from 'vitest';
import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES } from '../src/villaFleet.js';
import { createVillaScooter, advanceVillaScooter } from '../src/villaScooter.js';
import { advanceCircuit, armCircuit, CIRCUITS, circuitAt, circuitGhostAt, circuitGrid, circuitPose, createCircuitTrial } from '../src/villaCircuit.js';
import { createCircuitDriver } from './villaCircuitDriver.js';

afterEach(()=>vi.unstubAllGlobals());

describe('full manual-input laps on the two southern roads',()=>{
  for(const id of ['shanghai','nordschleife'] as const) for(const vehicle of [...VILLA_ROAD_VEHICLES,'scooter'] as const) {
    it(id+' · '+vehicle+' clears the start with a straight launch from the grid',()=>{
      const spec=vehicle==='scooter'?{create:createVillaScooter,advance:advanceVillaScooter}:VILLA_ROAD_SPECS[vehicle];
      const car=Object.assign(spec.create(),circuitGrid(id)),trial=createCircuitTrial();
      armCircuit(trial,id,vehicle);
      for(let i=0;i<240&&car.distance<65;i++){
        const prev={...car};
        spec.advance(car,{throttle:1,steer:0,brake:false},.05,[]);
        advanceCircuit(trial,vehicle,prev,car,.05);
      }
      expect(car.collisions).toBe(0);
      expect(trial.phase).toBe('running');expect(trial.progress).toBeGreaterThan(17);
    });
    it(id+' · '+vehicle+' crosses both timing lines, clears the real rails and returns on its own tyres',()=>{
      const saves=new Map<string,string>();
      vi.stubGlobal('window',{localStorage:{
        getItem:(key:string)=>saves.get(key)??null,
        setItem:(key:string,raw:string)=>saves.set(key,raw),
      }});
      const spec=vehicle==='scooter'?{create:createVillaScooter,advance:advanceVillaScooter}:VILLA_ROAD_SPECS[vehicle];
      const car=Object.assign(spec.create(),circuitGrid(id));
      const driver=createCircuitDriver(id,vehicle), trial=createCircuitTrial();
      armCircuit(trial,id,vehicle);
      const events:string[]=[];
      let furthest=0;
      for(let j=0;j<40000 && trial.laps===0;j++) {
        const input=driver(car);
        if(input.automatic)throw Error('Unexpected automatic steering');
        const prev={...car};
        spec.advance(car,input,.05,[]);
        const event=advanceCircuit(trial,vehicle,prev,car,.05);
        const p=circuitAt(car);
        if(!p?.onRoad||event==='invalid'||car.contact)throw Error('Invalid at '+JSON.stringify({p,car,reason:trial.reason}));
        furthest=Math.max(furthest,Math.abs(p.lateral));
        if(event)events.push(event);
      }
      expect(furthest).toBeLessThan(CIRCUITS[id].width/2);
      expect(car.collisions).toBe(0);
      expect(events).toEqual(['start','split','split','best']);
      expect(trial.laps).toBe(1);
      expect(trial.best!.splits).toHaveLength(2);
      expect(trial.best!.time).toBeGreaterThan(trial.best!.splits[1]);
      const fresh=createCircuitTrial();
      advanceCircuit(fresh,vehicle,circuitPose(id,-.3),circuitPose(id,.3),.05);
      expect(fresh.best).toEqual(trial.best);
      for(const at of [0,...trial.best!.splits,trial.best!.time/2,trial.best!.time]) {
        const p=circuitGhostAt(fresh,at);
        expect(p).not.toBeNull();
        expect(p).toEqual(circuitGhostAt(trial,at));
        expect(circuitAt(p!)?.onRoad).toBe(true);
      }
    },45000);
  }
});
