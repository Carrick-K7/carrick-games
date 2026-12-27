import * as THREE from 'three';
import { gongfuPourTime, GONGFU_PREP, tableSteepSeconds, TEA_TABLE, type TeaRoomState } from './villaTeaRoom.js';
import type { VillaView } from './villaScene.js';

export const ease = (t: number, a: number, b: number) => THREE.MathUtils.smoothstep(t,a,b);
export const arch = (t: number, a: number, b: number, c: number, d: number) => ease(t,a,b)*(1-ease(t,c,d));
export const cupOffsets = [[0,-.0304],[-.02633,.0152],[.02633,.0152]] as const;
export const potDish = { x:.412, z:-.115, radius:.098, height:.027 } as const;

// Two visits per guest followed by three distinct drops. Integrate the
// strokes on the game clock so a missed frame cannot favour the last cup.
export const gongfuStrokes = Array.from({ length: 9 }, (_, i) => {
  const drop = i >= 6, start = drop ? 3.72 + .50*(i-6) : .57 + .51*i;
  return { cup:i%3, start, duration:drop ? .135 : .296, share:drop ? .02 : .49, drop };
});
export function cupRatio(t: number, cup: number, reserve=false) {
  let amount = 0;
  for (const s of gongfuStrokes) if (s.cup===cup && !(reserve && s.drop))
    amount += (reserve ? .5 : s.share) * ease(t,s.start+.05,s.start+s.duration+.05);
  return Math.min(1,amount);
}

/** Frame the working bodies only during a gesture. No change to the player's
 * heading, input ownership or collision origin. The normal eye is restored
 * before each wait. Walking away releases the view even during an infusion. */
export function gongfuView(s: TeaRoomState, eye: VillaView, aspect: number, atTable: boolean): VillaView {
  if (s.gongfu===undefined || !atTable || (s.phase!=='steeping' && s.phase!=='pouring')) return eye;
  const pour=s.phase==='pouring', t=s.elapsed, end=pour?gongfuPourTime(s):tableSteepSeconds(s);
  const weight=arch(t,0,.52,end-.60,end);
  if (!weight) return eye;
  const tight=ease(t,0,.66);
  const pan=pour?tight:arch(t,1,1.75,2.85,3.65);
  const cx=pour?.105+.25*pan:-.052+.30*pan;
  const cz=pour?.018+.16*pan:.046+.061*pan;
  const width=pour?.75-(s.largePot?.33:.38)*pan:1.04-.40*pan-.40*ease(t,GONGFU_PREP-1,GONGFU_PREP+.55);
  const fov=43, pitch=pour?-.70:-.66;
  const range=Math.max(width/Math.max(.50,aspect),width*.66)/(2*Math.tan(fov*Math.PI/360));
  const mix=(a:number,b:number)=>THREE.MathUtils.lerp(a,b,weight);
  return {
    x:mix(eye.x,TEA_TABLE.x+cx), z:mix(eye.z,TEA_TABLE.z+cz+range*Math.cos(pitch)),
    y:mix(eye.y+(eye.eyeHeight??1.65),(pour?.56:.610)-range*Math.sin(pitch)),
    eyeHeight:0, fov:mix(eye.fov??64,fov), pitch:mix(eye.pitch,pitch),
    yaw:eye.yaw+Math.atan2(-Math.sin(eye.yaw),Math.cos(eye.yaw))*weight,
  };
}
