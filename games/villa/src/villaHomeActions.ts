import type { VillaPosition } from './villaWorld.js';
import type { VillaSceneState } from './villaScene.js';
import { isTeaRoomSeat } from './villaTeaRoom.js';
import { canStrokeCompanion } from './villaCompanions.js';
import { curtainNear } from './villaCurtains.js';

export interface VillaHomeAction {
  id:'read'|'draw-linen'|'take-bar'|'take-room'|'sip'|'stroke'|'call'|'cook';
  key:'f'|'b'|'x';
  label:string;
}

/** A second gesture can never steal the ordinary Use command from a seat,
 * a meal or the tea table. Touch hit rectangles come from the same actions. */
export function homeActions(state:VillaSceneState,p:VillaPosition,near:string|undefined,zh:boolean) {
  const actions:VillaHomeAction[]=[];
  if(!state.carriedTea || !state.curtains || state.seated&&!state.relaxSeatId || state.snookerActive ||
    state.badminton?.phase!=='idle' || state.outdoor?.camping.carried) return actions;
  const room=curtainNear(p);
  const add=(id:VillaHomeAction['id'],key:VillaHomeAction['key'],cn:string,en:string)=>
    actions.push({id,key,label:zh?cn:en});
  if(state.carriedTea.source) add('sip','f','啜饮','Sip');
  else if(!state.seated&&near?.startsWith('grill-'))add('cook','f','烧烤','Cook');
  else if(near==='tea-bar' && state.tea?.phase==='ready') add('take-bar','f','端走','Take cup');
  else if((near==='tea-service'||isTeaRoomSeat(state.relaxSeatId))&&state.teaRoom?.phase==='served') add('take-room','f','端走','Take cup');
  else if(near==='pet-dog'||near==='pet-cat') {
    const pet=state.pets.pets.find(v=>'pet-'+v.id===near);
    if(pet&&canStrokeCompanion(pet,state.pets,p))add('stroke','f','抚摸','Pet');
  } else if(room) {
    if(state.curtains.closed[room])add('draw-linen','f','拉开窗帘','Open drapes');
    else add('draw-linen','f','合上窗帘','Close drapes');
  }
  if(state.relaxSeatId && state.relaxSeatId!=='chair-pc' && !isTeaRoomSeat(state.relaxSeatId)) add('read','b','读书','Read');
  if(!actions.some(a=>a.key==='f') && Math.abs(p.y)<.32 && (
    state.relaxSeatId==='sofa-living' ||
    !state.seated && !near && p.z>8.7 && p.z<22 && p.x>-14 && p.x<3.5
  ))add('call','x','唤猫狗','Call pets');
  return actions;
}
