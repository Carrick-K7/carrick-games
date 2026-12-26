import { afterEach, describe, expect, it, vi } from 'vitest';
import { SOUTH_ROADS } from '../src/villaSouthRoads.js';
import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES } from '../src/villaFleet.js';
import { villaScooterPoseBlocked } from '../src/villaScooter.js';
import {
  advanceCircuit, armCircuit, cancelCircuit, CIRCUITS, CIRCUIT_SPLITS, circuitAt, circuitBest, circuitGhostAt,
  circuitPose, createCircuitTrial, setCircuitGhost, type CircuitId, type CircuitTrial, type CircuitVehicle,
} from '../src/villaCircuit.js';
import { circuitKey, CircuitRecorder, ghostPose, readCircuitRecord } from '../src/villaCircuitRecords.js';

const sh='shanghai', north='nordschleife';
function storage() {
  const values = new Map<string,string>();
  vi.stubGlobal('window',{localStorage:{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v)}});
  return values;
}
afterEach(()=>vi.unstubAllGlobals());

/** Time reference independent of the lap controller, including a fractional
 * start and finish. The full chassis witness is in villaCircuitDriving. */
function lap(t:CircuitTrial,id:CircuitId,vehicle:CircuitVehicle,speed:number) {
  armCircuit(t,id,vehicle);
  const step=speed*.05;
  let s=-.39, p=circuitPose(id,s);
  const events:string[]=[];
  while(s<CIRCUITS[id].metres+.03) {
    const q=circuitPose(id,s+=step);
    const e=advanceCircuit(t,vehicle,p,q,.05);
    if(e)events.push(e);
    p=q;
  }
  // The incoming and outgoing tangents differ slightly at the painted
  // line. The vehicle crosses along the chord between the final two poses.
  const beyond=s-CIRCUITS[id].metres;
  const approach=circuitPose(id,-step).yaw, line=circuitPose(id,0).yaw;
  return {events,beyond,rest:.05*beyond/(beyond+(step-beyond)*Math.cos(approach-line))};
}

describe('physical courses and line timing',()=>{
  for(const id of [sh,north] as const) {
    it(id+' uses the south park grid and finite road sections, never the approach',()=>{
      const course=CIRCUITS[id], first=course.route[0], next=course.route[1];
      const line=circuitPose(id,0);
      expect(line).toEqual({...first,yaw:Math.atan2(next.x-first.x,next.z-first.z)});
      expect(circuitPose(id,course.metres)).toEqual(line);
      expect(circuitPose(id,-45)).toEqual(circuitPose(id,course.metres-45));
      expect(circuitAt({x:course.entry.x,z:course.entry.z-26})).toBeNull();
      expect(circuitAt(course.entry)!.s).toBeCloseTo(course.metres-(id===sh?427.29743:692.68192),3);
      for(const s of [-45,0,...CIRCUIT_SPLITS[id]]) {
        const pose=circuitPose(id,s);
        expect(circuitAt(pose)!.s).toBeCloseTo(s<0?course.metres+s:s,5);
        for(const v of VILLA_ROAD_VEHICLES)expect(VILLA_ROAD_SPECS[v].blocked(pose,[])).toBe(false);
        expect(villaScooterPoseBlocked(pose,[])).toBe(false);
      }
      const route=SOUTH_ROADS.find(r=>r.name===id)!;
      let worst=0;
      for(const p of route.sections) {
        const q=circuitAt(p);
        if(q?.id!==id||!q.onRoad)throw Error('Missing station '+JSON.stringify(p));
        const ref=circuitPose(id,q.s);
        worst=Math.max(worst,Math.hypot(p.x-ref.x,p.z-ref.z));
      }
      expect(worst).toBeLessThan(1e-5);
    });
    it(id+' interpolates the three lines, carries frame remainder and starts a second lap',()=>{
      const t=createCircuitTrial(), speed=31, length=CIRCUITS[id].metres;
      const {events,rest,beyond}=lap(t,id,'car',speed);
      expect(events).toEqual(['start','split','split','best']);
      expect(t.last?.time).toBeCloseTo(length/speed,3);
      expect(t.last?.splits).toEqual(CIRCUIT_SPLITS[id].map(s=>Math.round(1000*s/speed)/1000));
      expect(t.elapsed).toBeCloseTo(rest,7);
      expect(t.phase).toBe('running');
      const finish=length+beyond, p=circuitPose(id,finish);
      for(let i=0;i<50;i++)advanceCircuit(t,'car',p,p,0);
      expect(t.elapsed).toBeCloseTo(rest,7);
      advanceCircuit(t,'car',p,p,.05);
      expect(t.elapsed).toBeCloseTo(rest+.05,7);
      expect(t.delta).toBeCloseTo(.05,2);
      for(let i=1;i<=length;i++)advanceCircuit(t,'car',circuitPose(id,finish+i-1),circuitPose(id,finish+i),.05);
      expect(t.laps).toBe(2);
      expect(t.last?.time).toBeGreaterThan(t.best!.time);
      expect(t.best?.time).toBeCloseTo(length/speed,3);
    });
  }

  it('automatically arms a forward crossing and rejects reverse, rollback, a cut across the grass and a skipped approach',()=>{
    const t=createCircuitTrial();
    const drive=(a:number,b:number)=>advanceCircuit(t,'car',circuitPose(sh,a),circuitPose(sh,b),.05);
    expect(drive(1,-1)).toBe('invalid');
    expect(t.reason).toBe('wrong-way');
    expect(drive(-1,1)).toBe('start');
    drive(1,3); drive(3,5); drive(5,7);
    drive(7,5); drive(5,3);
    expect(drive(3,1)).toBe('invalid');
    expect(t.reason).toBe('wrong-way');
    drive(1,-1); drive(-1,1);
    const at=circuitPose(sh,1);
    const side=(u:number)=>({x:at.x+u*Math.cos(at.yaw),z:at.z-u*Math.sin(at.yaw),yaw:at.yaw});
    for(let i=0;i<8;i++)advanceCircuit(t,'car',side(i),side(i+1),.05);
    expect(t.phase).toBe('running'); // a tyre brushes the painted kerb
    expect(advanceCircuit(t,'car',side(8),side(9),.05)).toBe('invalid');
    expect(t.reason).toBe('off-track');
    advanceCircuit(t,'car',side(30),side(31),.05);
    expect(t.phase).toBe('idle');
    expect(drive(-1,1)).toBe('start');
    expect(drive(1,5400)).toBe('invalid');
    expect(t.reason).toBe('shortcut');
    drive(-1,1);
    expect(drive(-1,1)).toBe('invalid');
    expect(t.reason).toBe('shortcut');
    expect(t.best).toBeNull();
    expect(t.laps).toBe(0);
  });

  it('requires the front of the vehicle to cross forward, preserves paused time and cancels a change of seat',()=>{
    const t=createCircuitTrial();
    const a=circuitPose(sh,-1),b=circuitPose(sh,1);
    expect(advanceCircuit(t,'car',{...a,yaw:a.yaw+Math.PI},{...b,yaw:b.yaw+Math.PI},.05)).toBe('invalid');
    expect(advanceCircuit(t,'car',a,b,.05)).toBe('start');
    const elapsed=t.elapsed;
    expect(advanceCircuit(t,'car',b,b,NaN)).toBeNull();
    expect(t.elapsed).toBe(elapsed);
    advanceCircuit(t,'pickup',b,b,.05);
    expect(t.phase).toBe('ready');
    expect(t.vehicle).toBe('pickup');
    cancelCircuit(t);
    expect(t.phase).toBe('idle');
    expect(t.best).toBeNull();
  });
});

describe('best times, replay and persistence',()=>{
  it('isolates the twelve keys, does not replace a faster record and reloads an audited ghost',()=>{
    const local=storage(),t=createCircuitTrial(), key=circuitKey(sh,'scooter');
    expect(new Set([sh,north].flatMap(id=>[...VILLA_ROAD_VEHICLES,'scooter' as const].map(v=>circuitKey(id as CircuitId,v)))).size).toBe(12);
    lap(t,sh,'scooter',35);
    const record=local.get(key)!;
    expect(record.length).toBeLessThan(268001);
    expect(circuitBest(t,sh,'car')).toBeNull();
    expect(circuitBest(t,north,'scooter')).toBeNull();
    expect(lap(t,sh,'scooter',24).events.at(-1)).toBe('finish');
    expect(local.get(key)).toBe(record);
    const fresh=createCircuitTrial();
    armCircuit(fresh,sh,'scooter');
    advanceCircuit(fresh,'scooter',circuitPose(sh,-.8),circuitPose(sh,.8),.05);
    const replay=circuitGhostAt(fresh,5)!;
    expect(circuitAt(replay)!.s).toBeCloseTo(175,1);
    setCircuitGhost(fresh,false);
    expect(circuitGhostAt(fresh)).toBeNull();
    expect(createCircuitTrial().ghost).toBe(false);
    setCircuitGhost(fresh,true);
    expect(circuitGhostAt(fresh,fresh.best!.time+1)).toBeNull();
    expect(fresh.best).toEqual(t.best);
    expect(ghostPose([[0,0,0,3130,0,0],[100,100,100,-3130,10,100]],.05)!.yaw).toBeCloseTo(Math.PI,4);
  });

  it('handles truncated, oversized, future and impossible scores without feeding unsafe transforms into the scene',()=>{
    const local=storage(),t=createCircuitTrial();
    lap(t,north,'pickup',20);
    const raw=local.get(circuitKey(north,'pickup'))!, data=JSON.parse(raw);
    const read=(s:string)=>readCircuitRecord(s,north,'pickup');
    expect(read(raw)!.trail.length).toBeGreaterThan(20);
    for(const invalid of ['{','null',' '.repeat(270000)+raw,JSON.stringify({...data,v:2}),JSON.stringify({...data,time:1}),
      JSON.stringify({...data,splits:[300,299]}),JSON.stringify({...data,vehicle:'suv'})])expect(read(invalid)).toBeNull();
    for(const trail of [null,[data.trail[0]],new Array(6002).fill(null),
      [data.trail[0],data.trail.at(-1)],data.trail.slice(0,105).concat(data.trail.slice(150)),
      [data.trail[0],[1,1e8,0,0,0,0],data.trail.at(-1)],
      [data.trail[0],data.trail[0],data.trail.at(-1)]]) {
      expect(read(JSON.stringify({...data,trail}))).toEqual({...t.best,trail:[]});
    }
  });

  it('preserves arrival and departure across a long stop and bounds the sample count',()=>{
    const rec=new CircuitRecorder(),p=circuitPose(sh,0);
    for(let i=0;i<=18000;i++)rec.sample(p,i*.2,0);
    expect(rec.trail.map(p=>p[0])).toEqual([0,3600000]);
    expect(ghostPose(rec.trail,NaN)).toBeNull();
    for(let i=1;i<=20000;i++)rec.sample(circuitPose(sh,i/5),3600+i*.2,i/5);
    expect(rec.trail[0][0]).toBe(0);
    expect(rec.trail.length).toBeLessThanOrEqual(6000);
  });

  it('does not write over unreadable storage or an unrecognized future record',()=>{
    for(const getItem of [()=>{throw Error('storage denied');},()=>JSON.stringify({v:2})]) {
      const setItem=vi.fn();
      vi.stubGlobal('window',{localStorage:{getItem,setItem}});
      const t=createCircuitTrial();
      lap(t,sh,'car',30);
      expect(t.best?.time).toBeCloseTo(CIRCUITS[sh].metres/30,3);
      expect(setItem).not.toHaveBeenCalled();
    }
  });

  it('uses the fastest result if a second tab finishes and retains the session best on a quota error',()=>{
    storage();
    const slow=createCircuitTrial(),fast=createCircuitTrial();
    armCircuit(slow,sh,'roadster');
    for(let j=-1;j<500;j++)advanceCircuit(slow,'roadster',circuitPose(sh,j),circuitPose(sh,j+1),.05);
    lap(fast,sh,'roadster',40);
    for(let j=500;j<=5451;j++)advanceCircuit(slow,'roadster',circuitPose(sh,j),circuitPose(sh,j+1),.05);
    expect(slow.best).toEqual(fast.best);
    vi.stubGlobal('window',{localStorage:{getItem:()=>null,setItem:()=>{throw Error('quota');}}});
    const t=createCircuitTrial();
    lap(t,sh,'pickup',30); const old=t.best;
    cancelCircuit(t);
    expect(circuitBest(t,sh,'pickup')).toEqual(old);
  });
});
