import { G700Service } from './villaG700Service.js';
import { G700Systems } from './villaG700Systems.js';
import { nearGrandPane } from './villaGrandPassage.js';
import { g700Zone, G700_BERTHS, G700_SEATS, G700_ZONES } from './villaGrandJetCabinLayout.js';
import { VILLA_GRAND_JET as jet } from './villaGrandJetModelDatums.js';

type CabinItem={id:string;label:string};
export { G700_TABLES } from './villaG700Service.js';
export const g700TablesAt=(zone:number)=>zone===1?[0,1]:zone===3?[2,3]:[];
export type G700Pose={x:number;y:number;z:number};

/** Instance-local passenger equipment. The actual G700 is configurable.
 * Appliance choices and consumable rates here are Villa gameplay, not aviation data. */
export class G700Suite {
  revision=0;tapZone=0;readZone=0;elapsed=0;
  readonly systems=new G700Systems();
  readonly service=new G700Service();
  turndown=false;
  power=true;crew=false;
  coat=false; ice=false;drink=0; cutlery=false;conference=false;
  slide=false;legRest=false;side=0;wakeHour=7;flow=1;showerDoor=false;
  lid=[false,false];
  air=22;fresh=true;altitude=0;
  private statusTime=0;
  lights=[true,true,true,true,true,true];blinds=Array<boolean>(20).fill(false);
  tables=[false,false,false,false];drawers=[false,false,false,false,false,false];
  divider=false;shower=false;water=100;waste=0;temperature=38;climate=22;
  fridge=false;meal:'cold'|'heating'|'ready'|'served'|'eaten'='cold';heat=0;
  cup:'shelf'|'machine'|'full'|'hand'|'served'|'dirty'='shelf';cupTable=-1;
  media=0;volume=2;bedTV=false;bag=false;charging=false;charge=12;
  converted=[false,false,false,false]; berth=-1;
  seat=-1;belt=false;reclining=false;swivel=false;bed=false;
  reading=false;wifi=false;lavLock=false;mirror=false;
  groundDoor=true; tap=false;night=false;
  private aisle:G700Pose|null=null;
  get resting(){return this.seat>=0||this.bed;}
  get powered(){return this.power&&(this.systems.live||this.crew);}
  get secure(){return !this.service.active&&!this.converted.some(Boolean)&&!this.shower&&!this.tap&&
    !this.drawers.includes(true)&&!this.fridge&&!this.tables.includes(true)&&this.cup==='shelf'&&
    this.heat===0&&this.meal!=='served'&&!this.cutlery;}
  serviceView(eye:G700Pose){return this.service.view(this,eye);}
  equipmentView(id:string,eye:G700Pose){
    const zone=g700Zone(eye.z),p=this.pose(eye);
    const aim=(x:number,y:number,z:number)=>({
      yaw:Math.atan2(p.x-x,p.z-z),pitch:Math.atan2(jet.floorY+y-p.y,Math.hypot(x-p.x,z-p.z)),
    });
    if(id==='media'&&zone===2&&this.media)return aim(.537,1.014,-2.2);
    if(id==='bedtv'&&zone===4&&this.bedTV)return aim(-.505,1.12,4.547);
    if(id==='turndown'&&zone===4){
      if(this.bed)return aim(-.568,.681,3.73);
      return aim(-.588,.729,p.z<2.98?3.445:p.z>3.8?3.065:2.756);
    }
    return null;
  }
  get status(){return {service:this.service.status,turndown:this.turndown,seat:this.seat+1,belt:this.belt,bed:this.bed,berth:this.berth,converted:this.converted,divider:this.divider,power:this.powered,
    shades:this.blinds.filter(Boolean).length,lights:this.lights,media:this.media,cup:this.cup,meal:this.meal,
    water:Math.round(this.water),waste:Math.round(this.waste),shower:this.shower,crew:this.crew,bag:this.bag,tables:this.tables,climate:this.climate,air:this.air,wifi:this.wifi,volume:this.volume,charging:this.charging,charge:this.charge,
    fuel:this.systems.fuel,groundPower:this.systems.groundPower,tow:this.systems.towProgress,hangar:this.systems.opening,
    engines:this.systems.engines,flaps:this.systems.flaps,reading:this.reading,bedTV:this.bedTV};}

  tick(dt:number,height=0,flightPhase?:string){
    if(!Number.isFinite(dt)||dt<=0)return;
    this.altitude+=(Math.max(0,height)*.22-this.altitude)*Math.min(1,dt*.32);
    this.air+=((this.powered?this.climate:25)-this.air)*Math.min(1,dt*(this.fresh?.085:.04));
    if(this.service.tick(this,dt,flightPhase))this.revision++;
    if(!this.powered)return;
    if(this.shower||this.tap||this.heat||this.charging&&this.charge<100){
      this.statusTime+=dt;
      if(this.statusTime>=1){this.statusTime%=1;this.revision++;}
    }
    if(this.media||this.bedTV)this.elapsed+=dt;
    if(this.heat>0 && (this.heat=Math.max(0,this.heat-dt))===0){this.meal='ready';this.revision++;}
    if(this.charging)this.charge=Math.min(100,this.charge+dt*.4);
    if(this.shower||this.tap){
      const use=Math.min(this.water,100-this.waste,dt*this.flow*((this.shower?1.5:0)+(this.tap?.42:0)));
      this.water-=use;this.waste+=use;
      if(this.water<=0||this.waste>=100){this.shower=this.tap=false;this.revision++;}
    }
  }
  // The aisle position is the place to stand up again. The window selector
  // and both shade controls follow the passenger's actual head position.
  windowRow(aisleZ:number){return nearGrandPane(this.restPose()?.z??aisleZ);}
  pose(eye:G700Pose){return this.restPose()??{...eye,yaw:null,pitch:null};}
  private restPose(){
    if(this.berth>=0){
      const {x,z}=G700_BERTHS[this.berth];
      return {x,y:jet.floorY+.78,z:z-.65,yaw:Math.PI,pitch:.15};
    }
    if(this.bed)return {x:this.side?-.78:-.334,y:jet.floorY+.85,z:2.88,yaw:Math.PI,pitch:.11};
    if(this.seat>=0){
      const p=G700_SEATS[this.seat];
      const yaw=this.swivel?(p.x<0?-Math.PI/2:Math.PI/2):p.yaw;
      return {x:p.x,y:jet.floorY+(this.reclining?.88:1.16),z:p.z-(this.slide?.13*Math.cos(p.yaw):0),yaw,pitch:this.reclining?.19:-.12};
    }
    return null;
  }
  choices(z:number,zh:boolean){
    const zone=g700Zone(z),options:CabinItem[]=[];
    const add=(id:string,cn:string,en:string)=>options.push({id,label:zh?cn:en});
    const toggle=(id:string,on:boolean,cn:string,en:string)=>add(id,(on?'关闭':'打开')+cn,(on?'Close ':'Open ')+en);
    if(this.resting){
      add('rise',this.bed?'起床':'离座',this.bed?'Get up':'Stand');
      if(!this.bed){
        add('belt',this.belt?'解开安全带':'系安全带',this.belt?'Unbuckle':'Fasten belt');
        add('recline',this.reclining?'恢复坐姿':'放倒靠背',this.reclining?'Sit upright':'Recline');
        if(this.seat<4){
          add('slide',this.slide?'座椅滑回':'座椅前移',this.slide?'Slide back':'Slide forward');
          add('legs',this.legRest?'收起腿托':'抬起腿托',this.legRest?'Lower leg rest':'Raise leg rest');
        }
        if(this.seat<4)add('rotate',this.swivel?'座椅回正':'转向过道',this.swivel?'Face table':'Swivel');
      }else{
        if(this.berth<0)add('roll','翻到另一侧','Change sides');
        add('alarm','闹钟 '+this.wakeHour+' 时','Alarm '+this.wakeHour+':00');
        add('wake','睡至 '+this.wakeHour+' 时','Sleep until '+this.wakeHour+':00');
      }
      toggle('reading',this.reading,'阅读灯','reading lamp');
    }else if(this.converted[zone]){
      G700_BERTHS.forEach((p,i)=>{
        if(g700Zone(p.z)===zone)add('nap'+i,'躺到 '+(i+1)+' 号卧铺','Lie on berth '+(i+1));
      });
    }else{
      G700_SEATS.map((p,i)=>({i,d:Math.abs(z-p.z)})).filter(p=>p.d<1.03&&g700Zone(G700_SEATS[p.i].z)===zone)
        .sort((a,b)=>a.d-b.d).forEach(({i})=>add('seat'+i,'坐入 '+(i+1)+' 号座','Sit · '+(i+1)));
    }
    if(zone===0){
      add('coffee',['取杯放入咖啡机','制作饮品','拿起饮品','喝饮品','取回杯子','洗杯归位'][['shelf','machine','full','hand','served','dirty'].indexOf(this.cup)],
        ['Place cup','Make drink','Take drink','Drink','Collect cup','Wash cup'][['shelf','machine','full','hand','served','dirty'].indexOf(this.cup)]);
      if(this.cup==='machine'){
        add('brew','饮品 · '+['咖啡','清水','果汁'][this.drink],'Drink · '+['Coffee','Water','Juice'][this.drink]);
        if(this.fridge)toggle('ice',this.ice,'制冰','ice');
      }
      toggle('fridge',this.fridge,'冷藏柜','fridge');
      add('oven',this.heat?'加热中 '+Math.ceil(this.heat)+' s':'取餐并加热',this.heat?'Heating '+Math.ceil(this.heat)+'s':'Heat meal');
      toggle('tap',this.tap,'水龙头','faucet');
      toggle('power',this.power,'客舱电源','cabin power');
      toggle('door',this.groundDoor,'客舱门','entry door');
      add('refill','补充清水与排污','Service water');
      add('coat',this.coat?'取回外套':'挂上外套',this.coat?'Take coat':'Hang coat');
      add('gpu',this.systems.groundPower?'断开地面电源':'接入地面电源',this.systems.groundPower?'Unplug GPU':'Connect GPU');
      add('flush','前洗手间冲水','Flush forward WC');
    }
    if(zone>=1&&zone<=3&&!this.resting){
      add('convert',this.converted[zone]?'恢复座椅':'铺设卧铺',this.converted[zone]?'Restore seats':'Make up berths');
    }
    if((zone===1||zone===3)&&!this.converted[zone]){
      for(const i of g700TablesAt(zone)){
        const port=i%2;
        toggle('table'+i,this.tables[i],(port?'左':'右')+'舷桌板',(port?'port':'starboard')+' table');
        if(this.tables[i]&&this.cup==='hand')add('place'+i,port?'放在左桌':'放在右桌',port?'Serve left':'Serve right');
      }
      if(zone===3){
        add('cutlery',this.cutlery?'收拾六套餐具':'摆六套餐具',this.cutlery?'Clear six settings':'Set six places');
        toggle('conference',this.conference,'会议模式','meeting');
      }
      if(zone===3)add('meal',this.meal==='served'?'用餐':'摆放餐食',this.meal==='served'?'Eat':'Serve meal');
      toggle('charge',this.charging,'充电 · '+Math.floor(this.charge)+'%','charger · '+Math.floor(this.charge)+'%');
    }
    if(this.cup==='hand'||this.cup==='served'&&g700TablesAt(zone).includes(this.cupTable))add('drink','喝饮品','Drink');
    if(zone===2||zone===4){
      if(zone===2)add('media',['升起屏幕 · 电影','切换航图','收回屏幕'][this.media],['Movie','Flight map','Stow display'][this.media]);
      else toggle('bedtv',this.bedTV,'床脚屏幕','bedroom TV');
      add('volume','音量 '+this.volume+' / 4','Volume '+this.volume+' / 4');
    }
    if(zone===4&&!this.resting)add('bed','躺到双人床上','Lie on double bed');
    if(Math.abs(z-1.95)<1.22||zone===4)toggle('divider',!this.divider,'套房隔门','suite door');
    if(zone===5){
      add('shower',(this.shower?'结束淋浴':'淋浴')+' · '+Math.floor(this.water)+' L',(this.shower?'Stop shower':'Shower')+' · '+Math.floor(this.water)+' L');
      add('screen',this.showerDoor?'打开淋浴门':'关闭淋浴门',this.showerDoor?'Open shower door':'Close shower door');
      add('temp','水温 '+this.temperature+'°C','Water '+this.temperature+'°C');
      toggle('tap',this.tap,'洗手台','tap');toggle('mirror',this.mirror,'镜灯','mirror light');
      add('lock',this.lavLock?'解除门锁':'锁上浴室',this.lavLock?'Unlock bath':'Lock bath');
      add('flush','后洗手间冲水','Flush aft WC');
      add('bag',this.bag?'取回行李':'存入行李',this.bag?'Retrieve bag':'Stow bag');
    }
    if(zone===0||zone===5){
      const i=zone?1:0;
      toggle('lid',this.lid[i],'马桶盖','lid');
      add('flow','水量 '+this.flow*100+'%','Flow '+this.flow*100+'%');
    }
    if([0,2,4,5].includes(zone))toggle('drawer',this.drawers[zone],'储物抽屉','drawer');
    toggle('light',this.lights[zone],G700_ZONES[zone].zh+'灯','zone light');
    if(zone){
      const near=this.windowRow(z);
      for(const i of [near,near+10]) toggle('blind'+i,!this.blinds[i],(i<10?'左':'右')+'舷 '+(near+1)+' 号帘',(i<10?'left':'right')+' shade '+(near+1));
    }
    add('night',this.night?'全舱晨间模式':'全舱睡眠模式',this.night?'Day scene':'Night scene');
    add('climate','空调 '+this.climate+'°C','Climate '+this.climate+'°C');
    toggle('fresh',this.fresh,'新风','fresh air');
    if(this.wifi)add('crew','呼叫机组 · 查询飞行状态','Call crew · flight info');
    toggle('wifi',this.wifi,'机内网络','local network');
    if(zone===4)add('turndown',this.turndown?'整理日床':'铺好夜床',this.turndown?'Dress for day':'Turn down bed');
    this.service.choices(zone,add,this.powered);
    return options;
  }
  use(id:string,eye:G700Pose,zh:boolean,parked:boolean){
    const zone=g700Zone(eye.z),say=(cn:string,en:string)=>zh?cn:en;
    const option=this.choices(eye.z,zh).find(o=>o.id===id);
    if(!option)return say('请靠近设备','Move closer');
    if(this.service.blocks(id,zone))return say('请先取消点餐或收回餐盘','Cancel the order or clear the tray first');
    if(id.startsWith('service')){
      const problem=this.service.use(this,id,eye,parked,zh);
      if(problem)return problem;
      this.revision++;
      return option.label+' ✓';
    }
    const needsPower=/^(light|reading|night|blind|temp|tap|shower|flush|media|bedtv|volume|fresh|crew|mirror|oven|climate|charge|wifi)/.test(id);
    if(needsPower&&!this.powered)return say('请先在前厨接通电源','Enable cabin power at the galley');
    const num=Number(id.match(/\d+$/)?.[0]??0);
    const dry=say('请在前厨补水并排污','Service water in galley');
    if(id.startsWith('seat')||id==='bed'||id.startsWith('nap')){
      this.aisle={...eye};
      this.seat=id.startsWith('seat')?num:-1;
      this.berth=id.startsWith('nap')?num:-1;
      this.bed=this.seat<0;
    }else if(id.startsWith('blind'))this.blinds[num]=!this.blinds[num];
    else if(id.startsWith('table')){
      if(num>1&&this.cutlery||this.cupTable===num||num===3&&this.meal==='served')return say('请先移走杯盘','Clear the table first');
      if(this.reclining||this.swivel||this.slide||this.legRest)return say('请先恢复坐姿','Return seat upright');
      this.tables[num]=!this.tables[num];
    }else if(id.startsWith('place')){this.cupTable=num;this.cup='served';}
    else switch(id){
      case 'convert':
        if(g700TablesAt(zone).some(i=>this.tables[i]))return say('请先收桌板','Stow tables first');
        this.converted[zone]=!this.converted[zone];break;
      case 'rise':
        if(this.belt)return say('请先解开安全带','Unbuckle first');
        if(this.aisle)Object.assign(eye,this.aisle);
        this.aisle=null;this.seat=this.berth=-1;this.bed=this.swivel=this.reclining=this.reading=this.slide=this.legRest=false;break;
      case 'belt':this.belt=!this.belt;break;
      case 'legs':case 'slide':case 'recline':case 'rotate':
        if(g700TablesAt(zone).some(i=>this.tables[i]))return say('请先收桌板','Stow tables first');
        if(id==='slide')this.slide=!this.slide;
        else if(id==='legs')this.legRest=!this.legRest;
        else if(id==='rotate')this.swivel=!this.swivel;else this.reclining=!this.reclining;break;
      case 'gpu':
        if(!parked)return say('仅限停机供电','Park for ground power');
        this.systems.groundPower=!this.systems.groundPower;break;
      case 'roll':this.side=1-this.side;break;
      case 'alarm':this.wakeHour=(this.wakeHour+1)%24;break;
      case 'wake':break;
      case 'fresh':this.fresh=!this.fresh;break;
      case 'coat':this.coat=!this.coat;break;
      case 'brew':this.drink=(this.drink+1)%3;break;
      case 'ice':this.ice=!this.ice;break;
      case 'cutlery':
        if(!this.tables[2]||!this.tables[3])return say('请先展开两侧餐桌','Open both dining tables');
        if(this.meal==='served')return say('请先用餐','Finish your meal');
        this.cutlery=!this.cutlery;break;
      case 'conference':
        if(!this.conference&&(!this.wifi||!this.powered))return say('请先连接机内网络','Connect to cabin network');
        this.conference=!this.conference;this.media=this.conference?2:0;break;
      case 'screen':this.showerDoor=!this.showerDoor;break;
      case 'flow':this.flow=this.flow===1?.5:1;break;
      case 'lid':this.lid[zone?1:0]=!this.lid[zone?1:0];break;
      case 'crew':return say('机组 · 舱内 ','Crew · Cabin ')+this.air.toFixed(1)+'°C · '+say('等效高度 ','Press. alt ')+Math.round(this.altitude)+' m';
      case 'power':this.power=!this.power;this.tap=this.shower=false;break;
      case 'door':
        if(!parked)return say('飞行中舱门锁定','Door locked in flight');
        this.groundDoor=!this.groundDoor;break;
      case 'drawer':this.drawers[zone]=!this.drawers[zone];break;
      case 'fridge':this.fridge=!this.fridge;break;
      case 'coffee':
        if(this.cup==='machine'||this.cup==='dirty'){
          if(!this.powered||this.water<1||this.waste>99)return say('请检查水电','Check water and power');
          this.water--;this.waste++;
        }
        this.cup=({shelf:'machine',machine:'full',full:'hand',hand:'dirty',served:'hand',dirty:'shelf'} as const)[this.cup];this.cupTable=-1;break;
      case 'drink':this.cup='dirty';this.cupTable=-1;break;
      case 'oven':
        if(!this.fridge||!['cold','eaten'].includes(this.meal))return say('先开冷藏柜，上一餐需用完','Open fridge and finish previous meal');
        this.heat=8;this.meal='heating';this.fridge=false;break;
      case 'meal':
        if(this.meal==='served')this.meal='eaten';
        else if(this.tables[3]&&this.meal==='ready')this.meal='served';
        else return say('请先加热餐食，展开左桌','Heat a meal and open the left table');break;
      case 'media':this.conference=false;this.media=(this.media+1)%3;break;
      case 'bedtv':this.bedTV=!this.bedTV;break;
      case 'volume':this.volume=(this.volume+1)%5;break;
      case 'divider':
        if(Math.abs(eye.z-1.95)<.22)return say('让开门口再关门','Step clear of the door');
        this.divider=!this.divider;break;
      case 'shower':case 'tap':
        if(this.water<=0||this.waste>=100)return dry;
        if(id==='shower')this.shower=!this.shower;else {this.tapZone=zone;this.tap=!this.tap;}break;
      case 'flush':
        if(this.water<1||this.waste>99)return dry;
        this.water--;this.waste++;break;
      case 'refill':
        if(!parked)return say('仅限停机补给','Park to refill');
        this.water=100;this.waste=0;break;
      case 'temp':this.temperature=this.temperature>=42?34:this.temperature+2;break;
      case 'lock':this.lavLock=!this.lavLock;break;
      case 'mirror':this.mirror=!this.mirror;break;
      case 'bag':this.bag=!this.bag;break;
      case 'light':this.lights[zone]=!this.lights[zone];break;
      case 'turndown':this.turndown=!this.turndown;break;
      case 'night':this.night=!this.night;this.turndown=this.night;this.lights.fill(!this.night);this.blinds.fill(this.night);break;
      case 'reading':this.readZone=zone;this.reading=!this.reading;break;
      case 'charge':this.charging=!this.charging;break;
      case 'climate':this.climate=this.climate>=26?18:this.climate+1;break;
      case 'wifi':this.wifi=!this.wifi;if(!this.wifi&&this.conference){this.conference=false;this.media=0;}break;
    }
    this.revision++;
    return option.label+' ✓';
  }
}
