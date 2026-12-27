import { GRAND_TOURS, getGrandTour, selectGrandTour } from './villaGrandTour.js';
import type { VillaFlightState } from './villaFlight.js';

export const VILLA_GRAND_JOURNAL='carrick:villa:grand-journeys:v1';
type Store=Pick<Storage,'getItem'|'setItem'>|null;
type Entry={route:string;minute:number;metres:number;seconds:number;night:boolean;crew:boolean};
type Recording=Entry & {from:number;landings:number};

function storage():Store {
  try{return window.localStorage;}catch{return null;}
}
const whole=(n:unknown,top:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=top;
function valid(item:unknown):item is Entry{
  if(!item||typeof item!=='object')return false;
  const t=item as Partial<Entry>;
  return GRAND_TOURS.some(r=>r.id===t.route)&&whole(t.minute,1439)&&whole(t.metres,2e9)&&whole(t.seconds,4e7)&&
    typeof t.night==='boolean'&&typeof t.crew==='boolean';
}

/** A private log of completed returns. A pending boarding, a ground tow
 * and a game reset never create an entry. Flight control always lives
 * with the actual aircraft, including while the guest is in the cabin. */
export class GrandJournal{
  readonly entries:Entry[]=[];
  private current:Recording|null=null;
  private flight:VillaFlightState;
  private preferred='';
  saved=true;
  constructor(f:VillaFlightState,private readonly store=storage()){
    this.flight=f;
    try{
      const raw=store?.getItem(VILLA_GRAND_JOURNAL);
      if(!raw||raw.length>16384)return;
      const data=JSON.parse(raw);if(data?.schema!==1)return;
      if(typeof data.preferred==='string'&&selectGrandTour(f,data.preferred))this.preferred=data.preferred;
      if(Array.isArray(data.log)){
        for(const e of data.log.slice(0,8))if(valid(e))this.entries.push({
          route:e.route,minute:e.minute,metres:e.metres,seconds:e.seconds,night:e.night,crew:e.crew
        });
      }
    }catch{/* Corrupt local history must not interfere with boarding. */}
  }
  private save(){
    this.saved=false;
    try{
      if(!this.store)return;
      this.store.setItem(VILLA_GRAND_JOURNAL,JSON.stringify({schema:1,preferred:this.preferred,log:this.entries}));
      this.saved=true;
    }catch{/* Retain the itinerary and log only in memory if the store is full. */}
  }
  choose(f:VillaFlightState,id:string){
    if(!selectGrandTour(f,id))return false;
    this.preferred=id;this.save();return true;
  }
  get underway(){return this.current;}
  update(f:VillaFlightState,dt:number,minute:number,night:boolean,crew:boolean){
    if(this.flight!==f){
      this.current=null;this.flight=f;
      if(this.preferred)selectGrandTour(f,this.preferred);
    }
    if(!(dt>0)||!Number.isFinite(dt)||f.aircraft!=='g700')return false;
    if(!this.current){
      if(!f.airborne||!Number.isFinite(minute))return false;
      this.current={route:getGrandTour(f).id,minute:((Math.floor(minute)%1440)+1440)%1440,
        from:f.distance,metres:0,seconds:0,landings:f.landings,night,crew};
    }
    const rec=this.current;
    if(f.airborne){
      rec.metres=Math.max(0,f.distance-rec.from);
      rec.seconds+=dt;rec.crew ||= crew;rec.night ||= night;
    }
    if(f.phase!=='parked'||f.airborne)return false;
    this.current=null;
    if(f.landings<=rec.landings||rec.metres<1)return false;
    const entry={route:rec.route,minute:rec.minute,metres:Math.round(rec.metres),seconds:Math.round(rec.seconds),night:rec.night,crew:rec.crew};
    if(!valid(entry))return false;
    this.entries.unshift(entry);if(this.entries.length>8)this.entries.length=8;
    this.save();return true;
  }
}
