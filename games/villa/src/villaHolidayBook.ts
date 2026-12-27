import { VILLA_GOLF } from './villaSouth.js';
import { createVillaHusbandry, gardenRecord, restoreGarden } from './villaHusbandry.js';
import type { PreparedMeal } from './villaLeisure.js';
import type { HolidayBasket } from './villaHolidayTypes.js';

/** One atomic write keeps the harvest, the beds that produced it and the
 * scorecard in step. No real-world timestamp is used for growth. */
export const VILLA_HOLIDAY_KEY='carrick:villa:holidays:v1';
export type HolidayStore=Pick<Storage,'getItem'|'setItem'>|null;
export function holidayStore():HolidayStore {
  try{return window.localStorage;}catch{return null;}
}
export function newCard(){return VILLA_GOLF.map(()=>0);}
export function cardTotal(scores:readonly number[]){return scores.reduce((sum,n)=>sum+n,0);}
export function scoreSummary(scores:readonly number[],from=0,to=18){
  let strokes=0,par=0,played=0;
  for(let i=from;i<to;i++)if(scores[i]){strokes+=scores[i];par+=VILLA_GOLF[i].par;played++;}
  return {strokes,par,played,relative:strokes-par};
}
export function nextHole(scores:readonly number[],current:number){
  for(let step=1;step<=18;step++){
    const i=(current+step-1)%18;
    if(!scores[i])return i+1;
  }
  return 0;
}
const bounded=(v:unknown,cap=99)=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=cap?v:0;
const readCard=(raw:unknown,full=false):number[]=>{
  if(!Array.isArray(raw)||raw.length!==18)return newCard();
  const result=VILLA_GOLF.map((h,i)=>bounded(raw[i],h.par+5));
  return full!==result.every(n=>n>0)?newCard():result;
};
export function openHolidayBook(store=holidayStore()){
  const garden=createVillaHusbandry();
  const basket:HolidayBasket={fruit:0,vegetables:0,fish:0,meals:0};
  const prepared:PreparedMeal[]=[];
  const record={garden,basket,prepared,current:newCard(),next:1,best:newCard(),last:newCard(),rounds:0,saved:true};
  try{
    const raw=store?.getItem(VILLA_HOLIDAY_KEY);
    if(!raw||raw.length>48000)return record;
    const data=JSON.parse(raw);
    if(data?.v!==1)return record;
    for(const k of Object.keys(basket) as (keyof HolidayBasket)[])basket[k]=bounded(data.basket?.[k]);
    if(Array.isArray(data.prepared)&&basket.meals){
      for(const food of data.prepared.slice(-basket.meals))
        if(food==='fish'||food==='vegetables'||food==='fruit'||food==='bread')prepared.push(food);
    }
    record.current=readCard(data.current);
    record.last=readCard(data.last,true);record.best=readCard(data.best,true);
    record.rounds=bounded(data.rounds,999999);
    const next=bounded(data.next,18);
    record.next=next&&!record.current[next-1]?next:nextHole(record.current,18);
    restoreGarden(garden,data.garden);
  }catch{/* A missing origin, corrupt entry or unavailable storage leaves a playable visit. */}
  return record;
}
export type HolidayBook=ReturnType<typeof openHolidayBook>;
export function saveHolidayBook(s:HolidayBook,store=holidayStore()){
  try{
    if(store){
      const {basket,prepared,current,next,best,last,rounds}=s;
      store.setItem(VILLA_HOLIDAY_KEY,JSON.stringify({v:1,garden:gardenRecord(s.garden),basket,prepared,current,next,best,last,rounds}));
      return s.saved=true;
    }
  }catch{/* Keep the player's current basket and game in memory on quota failure. */}
  return s.saved=false;
}

/** Called on the transition to 'holed' or 'complete', never per frame. */
export function finishHolidayHole(s:HolidayBook,scores:readonly number[],hole:number){
  const next=nextHole(scores,hole);
  if(next){
    s.current=scores.slice();s.next=next;
  }else{
    s.rounds=Math.min(999999,s.rounds+1);s.last=scores.slice();
    if(!s.best[0]||cardTotal(scores)<cardTotal(s.best))s.best=scores.slice();
    s.current=newCard();s.next=1;
  }
}
