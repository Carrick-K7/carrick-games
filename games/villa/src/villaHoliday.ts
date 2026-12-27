import { callBuggy, createBuggy, advanceBuggy, parkBuggy, buggyHud, buggyView, toggleBuggyPath } from './villaBuggy.js';
import { advanceGolf, createVillaGolf, golfAction, golfHud, golfSpot, golfTarget, golfView, leaveGolf, startGolf } from './villaGolf.js';
import { advanceGarden, gardenAction, gardenHud, gardenSpots, gardenTarget, gardenView, leaveGarden, startGarden } from './villaHusbandry.js';
import { advanceLeisure, createVillaLeisure, leaveLeisure, leisureAction, leisureHud, leisureSpots, leisureTarget,
  leisureView, startLeisure } from './villaLeisure.js';
import { finishHolidayHole, openHolidayBook, saveHolidayBook, holidayStore, newCard } from './villaHolidayBook.js';
import type { HolidayAction, HolidayHud, HolidayInput, HolidayKind, HolidaySpot } from './villaHolidayTypes.js';
import { southHeight, VILLA_GOLF, type SurveyPoint } from './villaSouth.js';
import type { VillaPosition } from './villaWorld.js';
import type { VillaInteractionCue } from './villaInteractionAudio.js';

export const holidayLabels:Record<HolidayKind,[string,string]>={
  golf:['南苑球场','South course'],orchard:['果园采摘','Orchard'],beds:['菜圃时光','Kitchen garden'],
  stream:['溪边垂钓','Brook fishing'],pond:['池塘垂钓','Pond fishing'],grill:['天台烧烤','Rooftop grill'],
  meadow:['草甸野餐','Meadow picnic'],pool:['泳池漂浮','Pool float']
};
export const holidayKinds=Object.keys(holidayLabels) as HolidayKind[];
export const isGarden=(kind:HolidayKind)=>kind==='orchard'||kind==='beds';
const tees:HolidaySpot[]=VILLA_GOLF.map(h=>({
  kind:'golf',id:h.number,x:h.tee.x,y:southHeight(h.tee.x,h.tee.z),z:h.tee.z,
  yaw:Math.atan2(h.tee.x-h.green.x,h.tee.z-h.green.z)
}));
export function holidaySpots(k:HolidayKind){
  return k==='golf'?tees:(isGarden(k)?gardenSpots:leisureSpots).filter(p=>p.kind===k);
}
export function holidayTarget(p:VillaPosition) {
  if(p.z>500){
    const hole=golfTarget(p);return hole?tees[hole-1]??null:null;
  }
  if(p.z>=-30&&p.z<112){
    const garden=gardenTarget(p);if(garden)return garden;
  }
  return leisureTarget(p);
}
export function createHoliday(store=holidayStore()){
  const book=openHolidayBook(store),leisure=createVillaLeisure();
  leisure.prepared=book.prepared;
  return {store,book,golf:createVillaGolf(),leisure,
    buggy:createBuggy(),focus:null as HolidaySpot|null,serial:0,sound:null as VillaInteractionCue|null,
    changed:false,cartFrom:{x:0,z:0} as SurveyPoint};
}
export type VillaHoliday=ReturnType<typeof createHoliday>;
export function flushHoliday(s:VillaHoliday) {
  if(!s.changed)return;
  s.changed=!saveHolidayBook(s.book,s.store);
}
function save(s:VillaHoliday){s.changed=true;flushHoliday(s);}
export function enterHoliday(s:VillaHoliday,p:HolidaySpot,lids:boolean[],resume=false){
  if(s.focus)return false;
  if(p.kind==='golf'){
    if(!tees[p.id-1])return false;
    const h=s.book;
    if(resume&&h.current[p.id-1])return false;
    startGolf(s.golf,p.id);
    if(resume)s.golf.scores.splice(0,18,...h.current);
    else h.current=newCard();
    h.next=p.id;s.buggy=createBuggy();s.cartFrom={...VILLA_GOLF[p.id-1].tee};save(s);
  }else if(isGarden(p.kind)){if(!startGarden(s.book.garden,p))return false;}
  else if(!startLeisure(s.leisure,p,lids))return false;
  s.focus=p;s.serial++;s.sound='sit';return true;
}
export function exitHoliday(s:VillaHoliday,lids:boolean[]){
  if(!s.focus)return;
  if(s.focus.kind==='golf'){
    parkBuggy(s.buggy);s.buggy.parked=false;leaveGolf(s.golf);
  }else if(isGarden(s.focus.kind))leaveGarden(s.book.garden);
  else leaveLeisure(s.leisure,lids);
  s.focus=null;s.sound=null;s.serial++;flushHoliday(s);
}
export function holidayView(s:VillaHoliday,aspect=1.6){
  if(!s.focus)return null;
  if(s.focus.kind==='golf')return s.buggy.active?buggyView(s.buggy):golfView(s.golf,aspect);
  if(isGarden(s.focus.kind))return gardenView(s.book.garden);
  return leisureView(s.leisure);
}
export function holidayHud(s:VillaHoliday,zh:boolean):HolidayHud{
  const k=s.focus!.kind;
  if(k==='golf')return s.buggy.active?buggyHud(s.buggy,zh):golfHud(s.golf,zh);
  return isGarden(k)?gardenHud(s.book.garden,zh,s.book.basket):leisureHud(s.leisure,zh,s.book.basket);
}
export function canRide(s:VillaHoliday){
  return s.focus?.kind==='golf'&&(s.golf.phase==='rest'||s.golf.phase==='holed'||s.golf.phase==='aim');
}
function golfChanged(s:VillaHoliday){
  const g=s.golf;
  if(g.phase==='holed'||g.phase==='complete'){
    finishHolidayHole(s.book,g.scores,g.hole);
    save(s);
  }
}
function golfFeedback(s:VillaHoliday,phase:string,sequence:number){
  const g=s.golf;
  if(g.sequence===sequence&&phase===g.phase)return;
  s.serial++;
  if(g.phase!==phase)golfChanged(s);
  if(g.event==='water')s.sound='holiday-splash';
  else if(g.event==='strike')s.sound='holiday-swing';
  else if(g.event==='bounce'||g.event==='sand'||g.event==='tree')s.sound='holiday-bounce';
  else if(g.event==='cup'||g.phase==='complete')s.sound='holiday-cup';
}
function playGolf(s:VillaHoliday,a:HolidayAction){
  const g=s.golf,{phase,sequence}=g;
  if(phase==='flight'||phase==='roll'||phase==='complete')return false;
  const stroke=a==='primary'?(phase==='aim'?'swing':'continue'):a==='secondary'?'align':a==='extra'?'pickup':a;
  const from={x:g.ball.x,z:g.ball.z};
  const ok=golfAction(g,stroke);
  if(ok&&stroke==='swing')s.cartFrom=from;
  if(ok&&stroke==='continue'&&phase==='holed'){
    s.focus=tees[g.hole-1];s.cartFrom={...VILLA_GOLF[g.hole-1].tee};
    if(!s.buggy.active&&s.buggy.left>2)s.buggy.parked=false;
  }
  golfFeedback(s,phase,sequence);return ok;
}
const basketStamp=(s:VillaHoliday)=>{
  const b=s.book.basket;
  return ((b.fruit*100+b.vegetables)*100+b.fish)*100+b.meals;
};
export function holidayAction(s:VillaHoliday,a:HolidayAction|'cart'|'brake',lids:boolean[]){
  const k=s.focus?.kind;if(!k)return false;
  const b=s.buggy;
  let ok=false;
  if(b.active){
    if(a==='secondary')toggleBuggyPath(b);
    else if(a==='brake'){b.speed=0;b.following=false;}
    else if(a==='extra')b.cab=!b.cab;
    else if(a==='primary'||a==='cart'){
      parkBuggy(b);
      if(s.golf.phase==='holed'||s.golf.phase==='rest')playGolf(s,'primary');
    }else return false;
    ok=true;
  }else if(a==='cart'){
    if(!canRide(s))return false;
    const target=s.golf.phase==='holed'?VILLA_GOLF[s.book.next-1].tee:s.golf.ball;
    const from=s.golf.phase==='holed'?s.golf.ball:s.cartFrom;
    ok=callBuggy(b,from,target);
  }else if(a==='brake')return false;
  else if(k==='golf')ok=playGolf(s,a);
  else if(isGarden(k)){
    ok=gardenAction(s.book.garden,a,s.book.basket);
    if(ok){if(a==='primary')s.sound='holiday-pick';save(s);}
    if(a==='secondary')ok=true;
  }else{
    const prior=basketStamp(s);
    ok=leisureAction(s.leisure,a,s.book.basket,lids);
    if(ok&&prior!==basketStamp(s))save(s);
    if(ok&&a==='primary')s.sound=k==='grill'?'holiday-grill':k==='meadow'?'tea-drink':'holiday-splash';
  }
  if(ok){s.serial++;s.sound??='setting';}
  return ok;
}
export function advanceHoliday(s:VillaHoliday,dt:number,input:HolidayInput,lids:boolean[]){
  if(!Number.isFinite(dt)||dt<=0)return;
  if(advanceGarden(s.book.garden,dt,input)){s.serial++;save(s);}
  const k=s.focus?.kind;
  if(!k||isGarden(k))return;
  if(s.buggy.active)advanceBuggy(s.buggy,dt,input);
  else if(k==='golf'){
    const {phase,sequence}=s.golf;
    advanceGolf(s.golf,dt,{aim:input.side,power:input.forward,rain:input.rain});
    golfFeedback(s,phase,sequence);
  }else{
    const phase=s.leisure.phase,prior=basketStamp(s);
    advanceLeisure(s.leisure,dt,input,s.book.basket,lids);
    if(phase!==s.leisure.phase){
      s.serial++;
      if(s.leisure.phase==='bite')s.sound='holiday-bite';
    }
    if(prior!==basketStamp(s))save(s);
  }
}
export function holidayFeet(s:VillaHoliday):VillaPosition|null{
  return s.focus?.kind==='golf'?golfSpot(s.golf):s.focus;
}
