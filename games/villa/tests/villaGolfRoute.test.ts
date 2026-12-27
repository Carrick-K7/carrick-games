import { describe, expect, it } from 'vitest';
import { GOLF_FIELDS, GOLF_TREES, golfCuts, golfLieAt, golfPoint, type GolfOval } from '../src/villaGolfCourse.js';
import { golfCartClear, golfCartRoute } from '../src/villaGolfRoute.js';
import { SOUTH_DRIVE, VILLA_GOLF, southLocation, type SurveyPoint } from '../src/villaSouth.js';
import { southRailContact } from '../src/villaSouthRoads.js';

const distance=(a:SurveyPoint,b:SurveyPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
const plays=VILLA_GOLF.flatMap(h=>[h.tee,golfPoint(h,0,h.metres*.45),h.green]);
function checkRoute(a:SurveyPoint,b:SurveyPoint){
  const path=golfCartRoute(a,b);
  expect(path.length).toBeGreaterThanOrEqual(2);
  expect(distance(path[0],a)).toBeLessThan(23);
  expect(distance(path[path.length-1],b)).toBeLessThan(23);
  for(let i=1;i<path.length;i++){
    const p=path[i-1],q=path[i],steps=Math.max(1,Math.ceil(distance(p,q)*3));
    for(let n=0;n<=steps;n++){
      const x=p.x+(q.x-p.x)*n/steps,z=p.z+(q.z-p.z)*n/steps;
      if(!golfCartClear({x,z})||southRailContact({x,z},Math.atan2(q.x-p.x,q.z-p.z),.75,1.5))
        throw Error('Blocked path at '+[x,z]+', '+JSON.stringify(path));
    }
  }
  return path;
}
describe('Two returning nines share one surveyed golf park',()=>{
  it('keeps all 54 tee, landing and flag trips on dry ground, including the tree line between holes 9 and 10',()=>{
    let here=SOUTH_DRIVE[SOUTH_DRIVE.length-1];
    for(const p of [...plays,plays[0]]){
      const path=checkRoute(here,p);here=path[path.length-1];
    }
  },10000);
  it('takes a longer continuous route around the water and never projects a parked buggy into the lake',()=>{
    const h=VILLA_GOLF[1],to=(z:number)=>golfPoint(h,-27,.54*h.metres+z);
    expect(checkRoute(to(-80),to(80)).length).toBeGreaterThan(2);
    checkRoute(to(0),to(70));checkRoute(to(120),to(0));
    expect(golfCartClear(to(0))).toBe(false);
    expect(golfCartRoute({x:NaN,z:0},h.tee)).toEqual([]);
  });
  it('detects pedestrians, angled bumpers and trees, keeping all playable areas free of trunks',()=>{
    for(const f of GOLF_FIELDS){
      const {hole,water}=f;
      expect(southLocation(hole.tee.x,hole.tee.z).id).toBe('golf');
      expect(golfLieAt(hole.tee)).toBe('tee');
      expect(golfLieAt(hole.green)).toBe('green');
      expect(golfLieAt(golfPoint(hole,0,.5*hole.metres))).toBe('fairway');
      expect(southRailContact(hole.tee,0,.23,.23)).toBe(false);
      expect(southRailContact(hole.green,0,.23,.23)).toBe(false);
      for(const o of f.sand)expect(golfLieAt(o)).toBe('sand');
      if(!water)continue;
      expect(golfLieAt(water)).toBe('water');
      expect(southRailContact(water,0,.23,.23)).toBe(true);
      const nose={x:water.x+water.rx+2.12,z:water.z};
      expect(southRailContact(nose,.91,1.2,2.86)).toBe(true);
      expect(southRailContact(nose,0,1.2,2.86)).toBe(false);
      expect(southRailContact({x:water.x+water.rx+.1,z:water.z},0,.23,.23)).toBe(true);
    }
    for(const trunk of GOLF_TREES.flat()){
      expect(southRailContact(trunk,0,.23,.23)).toBe(true);
      expect(golfLieAt(trunk)).toBe('rough');
    }
  });
  it('handles degenerate point tests and tangential edges consistently',()=>{
    const o:GolfOval={x:13,z:48,rx:11,rz:44},p={x:2,z:48};
    expect(golfCuts(p,p,o)).toBe(true);
    expect(golfCuts({x:1,z:48},{x:1,z:52},o)).toBe(false);
    expect(golfCuts({x:2,z:-4},{x:2,z:97},o)).toBe(true);
  });
});
