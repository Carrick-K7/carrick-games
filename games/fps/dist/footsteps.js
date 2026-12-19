// V26 distance-driven footfalls. No audio generation, wall-clock loops or pitch shifts.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const FOOTSTEP_HEARING_RADIUS=24;
export function footstepSurface(surface='hard'){
 if(['gravel','dirt','soil','grass','sand','mud'].includes(surface))return 'gravel';
 if(surface==='metal')return 'metal';
 return 'hard';
}
export function createFootstepState(position=null,side='L'){
 return {position:position?{x:position.x,y:position.y??0,z:position.z}:null,distance:0,side:side==='R'?'R':'L',started:false};
}
/** Pure input/output planner. Store the returned state separately for each actor.
 * Call after movement, even when inactive, so pauses/respawns never accumulate steps.
 * position: actual post-collision feet position. grounded must describe feet, not camera.
 * L/R are alternating playback banks; source files do not all label anatomical foot.
 */
export function planFootsteps(previous,input={}){
 const {position,dt,active=true,alive=true,grounded=false,crouching=false,prone=false,sprinting=false,slowWalk=false,sliding=false,surface='hard'}=input;
 const old=previous||createFootstepState(),valid=position&&[position.x,position.z,position.y??0].every(Number.isFinite);
 const state={...old,position:valid?{x:position.x,y:position.y??0,z:position.z}:null};
 const silent=()=>({state:{...state,distance:0,started:false},events:[]});
 if(!valid||!old.position||!active||!alive||!grounded||sliding||!Number.isFinite(dt)||dt<=0||dt>.25)return silent();
 const travelled=Math.hypot(position.x-old.position.x,position.z-old.position.z),speed=travelled/dt;
 // Ignore sub-millimetre collision jitter, teleport/respawn and discontinuous falls.
 if(travelled<.0005||speed<.16||speed>12||Math.abs((position.y??0)-old.position.y)>.8)return silent();
 const stride=sprinting?2.05:prone?1.05:crouching?1.30:slowWalk?1.40:1.72;
 const power=(prone?.36:crouching?.62:slowWalk?.68:sprinting?1.50:1.18)*clamp(Math.sqrt(speed/(sprinting?6.8:prone?1.35:crouching?2.5:slowWalk?2:4.5)),.55,1.15);
 state.distance+=travelled;
 const threshold=state.started?stride:Math.min(.48,stride*.36),events=[];
 if(state.distance>=threshold){
  const material=footstepSurface(surface),side=state.side;
  events.push({kind:`footstep-${material}-${side}`,power,side,surface:material});
  state.distance=(state.distance-threshold)%stride;state.started=true;state.side=side==='L'?'R':'L';
 }
 return {state,events};
}
/** Extra close-range rolloff, before the game's shared distance/occlusion/pan route. */
export function footstepAudibility(distance,self=false){
 if(self)return 1;
 if(!Number.isFinite(distance)||distance<0||distance>=FOOTSTEP_HEARING_RADIUS)return 0;
 return .9*(1-distance/FOOTSTEP_HEARING_RADIUS)**2;
}

// Ramp and deck contact has priority over the ballast strip below it.
export function stepSurface(a){
 if(a.y>.04)return 'metal'
 if(a.z>=96&&Math.abs(Math.abs(a.x)-22)<2.2)return 'gravel'
 return 'hard'
}
