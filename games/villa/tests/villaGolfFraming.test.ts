import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { advanceGolf, createVillaGolf, golfAction, golfView, startGolf, type VillaGolfState } from '../src/villaGolf.js';
import { VILLA_GOLF } from '../src/villaSouth.js';
import { golfSolid } from '../src/villaGolfCourse.js';
import { golfCartClear } from '../src/villaGolfRoute.js';
import { GOLF_GROVES } from '../src/villaGolfGroveLayout.js';
import { southRailContact } from '../src/villaSouthRoads.js';

const aspects=[390/844,320/568,4/3,16/9];
const still={rain:false,aim:0,power:0};
function cameraAt(s:VillaGolfState,aspect:number){
  const v=golfView(s,aspect)!;
  const c=new PerspectiveCamera(v.fov,aspect,.065,1020);
  c.rotation.set(v.pitch,v.yaw,0,'YXZ');
  c.position.set(v.x,v.y,v.z);c.updateMatrixWorld(true);return c;
}

describe('Golf course framing and shared bounds',()=>{
  it('keeps the golfer and aim line clear across both nines and phone orientations',()=>{
    const s=createVillaGolf();
    for(const h of VILLA_GOLF){
      startGolf(s,h.number);
      for(let n=0;n<9&&s.phase==='aim';n++){
        golfAction(s,'align');
        for(const ratio of aspects){
          const c=cameraAt(s,ratio);
          for(const y of [-.04,1.73])for(const z of [-.54,.20]){
            const p=new Vector3(-1.23,y,z).applyAxisAngle(new Vector3(0,1,0),s.heading).add(s.origin).project(c);
            expect(Math.abs(p.x)).toBeLessThan(.985);
            expect(Math.abs(p.y)).toBeLessThan(.905);
            expect(Math.abs(p.z)).toBeLessThan(1);
          }
          const ball=new Vector3().copy(s.ball).project(c);
          expect(Math.abs(ball.x)).toBeLessThan(.005);
          expect(ball.y).toBeLessThan(-.12);expect(ball.y).toBeGreaterThan(-.57);
        }
        golfAction(s,'swing');
        for(let j=0;j<250&&s.shot;j++)advanceGolf(s,.1,still);
        if((s.phase as string)==='rest')golfAction(s,'continue');
      }
      expect(s.event).toBe('cup');
    }
  });
  it('keeps a continuous north–south riding corridor to the east of the sixteenth green',()=>{
    for(let z=900;z<=1950;z+=2)for(const x of [1295,1300,1305])expect(southRailContact({x,z},0,1,2.8)).toBe(false);
  });
  it('keeps even the outer grove verges solid for a pedestrian, the buggy and road vehicles',()=>{
    expect(GOLF_GROVES.length).toBeGreaterThan(20);
    for(const o of GOLF_GROVES){
      expect(golfCartClear(o)).toBe(false);
      const edge={x:o.x+o.rx+.13,z:o.z};
      expect(golfSolid(edge,0,.23,.23)).toBe(true);
      expect(southRailContact(edge,.22,.91,2.31)).toBe(true);
    }
  });
});
