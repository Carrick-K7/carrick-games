import type { G700Pose, G700Suite } from './villaG700Suite.js';
import { G700_SEATS, G700_ZONES, g700Zone } from './villaGrandJetCabinLayout.js';
import { VILLA_GRAND_JET as jet } from './villaGrandJetModelDatums.js';

export const G700_TABLES=[{x:.72,z:-5},{x:-.72,z:-5},{x:.755,z:.55},{x:-.53,z:.55}];
export const G700_MENU = [
  {zh:'黄油蛋卷',en:'Butter omelette',drinkZh:'鲜橙汁',drinkEn:'Orange juice',seconds:4},
  {zh:'香草鲑鱼',en:'Herb salmon',drinkZh:'柠檬气泡水',drinkEn:'Sparkling lemon water',seconds:6},
  {zh:'莓果挞',en:'Berry tart',drinkZh:'红茶',drinkEn:'Black tea',seconds:3},
] as const;

type Add = (id:string,cn:string,en:string)=>void;
type ServicePlace = {x:number;y:number;z:number;yaw:number;table:number};
const atRest = ():ServicePlace => ({x:0,y:0,z:0,yaw:0,table:-1});

/** The tray's +Z edge faces the diner. The club and conference tables
 * already exist; in the cinema and suite a small shelf slides out from
 * the credenza. Keep both clear of the aisle, screen and drawer below. */
function destination(s:G700Suite,zone:number,eye:G700Pose):ServicePlace {
  const seat = G700_SEATS[s.seat];
  if(zone===2)return {x:.585,y:.68,z:(seat?.z??eye.z)<-2.2?-3.043:-1.413,yaw:-Math.PI/2,table:-1};
  if(zone===4)return {x:.646,y:.61,z:3.42,yaw:-Math.PI/2,table:-1};
  const first = zone===1?0:2;
  const port = seat ? seat.x<0 : s.tables[first+1]&&!s.tables[first];
  const table = first + Number(port),p = G700_TABLES[table];
  return {
    x:table===3&&seat ? (seat.x<-.53?-.755:-.31) : p.x,
    y:.746,z:p.z,yaw:seat ? (seat.z<p.z?Math.PI:0) : -Math.sign(p.x)*Math.PI/2,table,
  };
}

/** One local order at a time. A held reservation and the manual galley
 * cannot both own a place, an oven or a cup. Only restore the leaf the
 * service itself opened, even if the guest has since changed zones. */
export class G700Service {
  phase:'idle'|'preparing'|'served'|'finished'='idle';
  zone=-1;
  dish=-1;
  remaining=0;
  ate=false;
  sipped=false;
  place=atRest();
  private opened=false;
  private flightPhase?:string;

  get active(){return this.phase!=='idle';}
  get delivered(){return this.phase==='served'||this.phase==='finished';}
  get status(){
    return {phase:this.phase,zone:this.zone,dish:this.dish,remaining:Math.ceil(this.remaining),
      ate:this.ate,sipped:this.sipped,table:this.place.table};
  }

  view(s:G700Suite,eye:G700Pose){
    if(!this.active||g700Zone(eye.z)!==this.zone)return null;
    const p=s.pose(eye), dx=this.place.x-p.x, dz=this.place.z-p.z;
    return {yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(jet.floorY+this.place.y+.055-p.y,Math.hypot(dx,dz))};
  }

  choices(zone:number,add:Add,powered:boolean){
    if(!this.active){
      if(zone>0&&zone<5)G700_MENU.forEach((m,i)=>
        add('service'+i,m.zh+' · '+m.drinkZh+' · '+m.seconds+' s',m.en+' · '+m.drinkEn+' · '+m.seconds+' s'));
      return;
    }
    const area=G700_ZONES[this.zone],m=G700_MENU[this.dish];
    if(this.phase==='preparing'){
      const wait=Math.ceil(this.remaining)+' s';
      add('serviceCancel','取消 · '+area.zh+' · '+(powered?wait:'等待供电'),
        'Cancel · '+area.en+' · '+(powered?wait:'No power'));
      return;
    }
    if(this.zone===zone){
      if(!this.ate)add('serviceTaste','品尝'+m.zh,'Taste '+m.en.toLowerCase());
      if(!this.sipped)add('serviceSip','喝'+m.drinkZh,'Sip '+m.drinkEn.toLowerCase());
    }
    add('serviceClear','收回'+area.zh+'餐盘','Clear tray · '+area.en);
  }

  private clear(s:G700Suite){
    if(this.opened)s.tables[this.place.table]=false;
    // Release the reserved drink if the order never left the galley.
    if(this.phase==='preparing'){
      s.water=Math.min(100,s.water+1);s.waste=Math.max(0,s.waste-1);
    }
    this.opened=false;
    this.place=atRest();
    this.phase='idle';
    this.zone=this.dish=-1;
    this.ate=this.sipped=false;
    this.remaining=0;
  }

  /** A phase is supplied by the controller. Older standalone visits can
   * still authorise a crew-served scenic leg with the four-argument use. */
  tick(s:G700Suite,dt:number,phase?:string){
    this.flightPhase=phase;
    if(!this.active)return false;
    if(phase!==undefined&&phase!=='parked'&&phase!=='scenic'){
      this.clear(s);
      return true;
    }
    if(this.phase!=='preparing'||!s.powered)return false;
    const before=Math.ceil(this.remaining);
    this.remaining=Math.max(0,this.remaining-dt);
    if(this.remaining<1e-6){
      this.remaining=0;
      this.phase='served';
    }
    return before!==Math.ceil(this.remaining);
  }

  blocks(id:string,zone:number){
    return this.active&&(
      /^(coffee|brew|ice|fridge|oven|meal|place\d|drink|cutlery)$/.test(id)||
      id==='table'+this.place.table||
      id==='convert'&&zone===this.zone
    );
  }

  /** Called only for IDs in the current zone's live choices. */
  use(s:G700Suite,id:string,eye:G700Pose,parked:boolean,zh:boolean){
    const t=(cn:string,en:string)=>zh?cn:en;
    if(id==='serviceCancel'||id==='serviceClear'){
      this.clear(s);
      return '';
    }
    if(id==='serviceTaste'||id==='serviceSip'){
      if(id==='serviceTaste')this.ate=true;else this.sipped=true;
      if(this.ate&&this.sipped)this.phase='finished';
      return '';
    }
    if(!parked&&(!s.crew||this.flightPhase!==undefined&&this.flightPhase!=='scenic')||s.systems.towing)
      return t('停妥或机组观景巡航时可点餐','Order at the stand or during crew-led scenic cruise');
    if(!s.powered)return t('请先在前厨接通电源','Enable cabin power at the galley');
    if(s.fridge||s.cup!=='shelf'||s.heat||s.meal!=='cold'&&s.meal!=='eaten'||s.cutlery)
      return t('请先结束手动备餐，收杯盘并关冷藏柜','Finish manual service, return cups and close the fridge');
    if(s.water<1||s.waste>99)return t('请在前厨补水并排污','Service water in the galley');
    const zone=g700Zone(eye.z);
    if(s.converted[zone])return t('请先恢复座椅','Restore seats first');
    if(s.reclining||s.swivel||s.slide||s.legRest)return t('请先恢复坐姿','Return seat upright');
    this.zone=zone;
    this.dish=Number(id.slice(-1));
    this.place=destination(s,zone,eye);
    // Reserve one portion including rinse water before a tap elsewhere
    // can drain it. A cancelled order releases this reservation.
    s.water-=1;s.waste+=1;
    this.phase='preparing';
    this.remaining=G700_MENU[this.dish].seconds;
    const table=this.place.table;
    this.opened=table>=0&&!s.tables[table];
    if(this.opened)s.tables[table]=true;
    return '';
  }
}
