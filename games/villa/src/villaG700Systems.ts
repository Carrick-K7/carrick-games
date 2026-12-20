import {hangarTow,TOW_SECONDS} from './villaHangar.js';
import type { VillaFlightState } from './villaFlight.js';
import { VILLA_PRIVATE_G700 as stand, VILLA_TOUCHDOWN } from './villaAirfieldLayout.js';

type Control={id:string;label:string};
const approach=(x:number,target:number,d:number)=>x+Math.sign(target-x)*Math.min(d,Math.abs(target-x));

/** Villa's simplified ground services and crew controls. Quantities are for
 * gameplay only. No checklists, performance or limits for real aircraft. */
export class G700Systems {
  groundPower=true;
  hangarOpen=true;
  opening=1;
  stored=false;
  towProgress=0;
  panel=0;
  engines=[true,true];
  fuel=100;
  flaps=0;
  landingLights=false;
  aux=false;
  rightSeat=false;
  hud=0;
  display=0;
  brightness=1;
  version=0;
  blocksWalk(x:number,z:number) {
    if(!this.towing)return false;
    const jet=hangarTow(stand,this.towProgress);
    return Math.hypot(x-jet.x,z-jet.z)<18;
  }
  get towing(){return this.towProgress!==Number(this.stored);}
  get dispatch(){return this.engines.every(Boolean)&&this.fuel>0&&!this.towing&&!this.stored;}
  get live(){return this.groundPower||this.aux||this.engines.some(Boolean);}
  tick(s:VillaFlightState,dt:number,door:number){
    if(!Number.isFinite(dt)||dt<=0)return;
    this.opening=approach(this.opening,Number(this.hangarOpen),dt/4);
    if(s.phase==='parked'){
      if(this.towing&&this.opening===1&&!door){
        const before=this.towProgress;
        this.towProgress=approach(before,Number(this.stored),dt/TOW_SECONDS);
        const pose=hangarTow(stand,this.towProgress);
        const travel=pose.s-hangarTow(stand,before).s;
        s.wheelAngle+=travel/.425;s.noseWheelAngle+=travel/.25;
        s.x=pose.x;s.z=pose.z;s.heading=pose.heading;
        if(!this.towing){this.groundPower=true;this.version++;}
      }
      return;
    }
    this.groundPower=false;
    // A low reserve is protected until the aircraft is safely parked.
    this.fuel=Math.max(0,this.fuel-dt*(.002+.019*s.engineSpool));
  }
  controls(ground:boolean,zh:boolean){
    const out:Control[]=[];
    const add=(id:string,cn:string,en:string)=>out.push({id,label:zh?cn:en});
    if(ground){
      add('tow',this.stored?'牵引出库':'牵引入库',this.stored?'Tow to apron':'Tow into hangar');
      add('hangar',this.hangarOpen?'关闭机库':'开启机库',this.hangarOpen?'Shut hangar':'Open hangar');
      add('service','补油、清水与排污','Fuel & water service');
      add('gpu',this.groundPower?'断开地面电源':'接入地面电源',this.groundPower?'Unplug GPU':'Connect GPU');
    }else{
      add('seat',this.rightSeat?'转到左座':'转到右座',this.rightSeat?'Left seat':'Right seat');
      add('display',['切换到系统页','切换到着陆页','切换到航图'][this.display],['Systems page','Landing page','Map page'][this.display]);
      add('hud',['开启抬显','地平线与引导','关闭抬显'][this.hud],['HUD on','Flight director','HUD off'][this.hud]);
      add('bright','显示亮度 '+Math.round(this.brightness*100)+'%','Brightness '+Math.round(this.brightness*100)+'%');
      add('flaps','襟翼 · '+['自动','收回','半开','放下'][this.flaps],'Flaps · '+['Auto','Up','Half','Down'][this.flaps]);
      add('lamps',this.landingLights?'关着陆灯':'开着陆灯',this.landingLights?'Lights off':'Lights on');
      for(const [i,on] of this.engines.entries())add('engine'+i,(on?'关停':'启动')+(i?'右':'左')+'发动机',(on?'Stop ':'Start ')+'engine '+(i+1));
      add('aux',this.aux?'关闭辅助电源':'开启辅助电源',this.aux?'APU off':'APU on');
      add('service','补油、清水与排污','Fuel & water service');
    }
    return out;
  }
  operate(id:string,s:VillaFlightState,door:number,zh:boolean){
    const ground=s.phase==='parked'&&!s.airborne&&s.speed===0&&!s.autopilot;
    if(!ground&&/^(engine|seat|service|tow|hangar|gpu)/.test(id))return zh?'请先回机位停稳':'Park at the stand first';
    if(this.towing)return zh?'正在牵引，请保持步道畅通':'Towing in progress';
    switch(id){
      case 'tow':
        if(door||this.opening!==1||!this.hangarOpen)return zh?'请收梯并完全打开机库门':'Stow stairs and open the hangar';
        this.groundPower=false;this.stored=!this.stored;break;
      case 'hangar':this.hangarOpen=!this.hangarOpen;break;
      case 'service':this.fuel=100;this.groundPower=true;break;
      case 'gpu':this.groundPower=!this.groundPower;break;
      case 'aux':this.aux=!this.aux;break;
      case 'seat':this.rightSeat=!this.rightSeat;break;
      case 'hud':this.hud=(this.hud+1)%3;break;
      case 'display':this.display=(this.display+1)%3;break;
      case 'bright':this.brightness=this.brightness<=.5?1:this.brightness-.25;break;
      case 'flaps':this.flaps=(this.flaps+1)%4;break;
      case 'lamps':this.landingLights=!this.landingLights;break;
      case 'engine0':case 'engine1':{
        const i=Number(id.slice(-1));this.engines[i]=!this.engines[i];break;
      }
      default:return zh?'无此设备':'Unavailable';
    }
    this.version++;return '';
  }
  readout(s:VillaFlightState,zh:boolean){
    if(this.display===1){
      const engines=this.engines.map((on,i)=>(i+1)+' '+(on?Math.round(s.engineSpool*100)+'%':'OFF')).join(' · ');
      return 'E'+engines+'  '+(zh?'燃油 ':'Fuel ')+Math.round(this.fuel)+'%'+(this.groundPower?' GPU':'')+(this.aux?' APU':'');
    }
    if(this.display===2){
      const miss=Math.abs(s.z-VILLA_TOUCHDOWN.z);
      if(s.phase!=='approach'||s.verticalSpeed>=-.05)return zh?'等待最后进近':'Awaiting final approach';
      const start=s.x+s.speed*Math.sin(s.heading)*(s.y-s.groundY)/-s.verticalSpeed;
      const alert=miss>6||start<300||start>2300||s.gearExtension<.99;
      return (alert?(zh?'检查进近':'CHECK APPROACH'):(zh?'预计接地':'Touchdown'))+' · '+Math.round(2300-start)+' m';
    }
    return '';
  }
}
