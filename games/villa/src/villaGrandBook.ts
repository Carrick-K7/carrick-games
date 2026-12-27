import { villaFlightExit, villaFlightHud, type VillaFlightState } from './villaFlight.js';
import { getGrandTour, GRAND_TOURS } from './villaGrandTour.js';
import { GRAND_STOPS, type GrandPassage } from './villaGrandPassage.js';
import { G700_ZONES, g700Zone } from './villaGrandJetCabinLayout.js';
import { paintGrandChart, paintGrandCabin } from './villaGrandAtlas.js';
import { paintGrandCover } from './villaGrandCover.js';
import { grandBookStyle } from './villaGrandBookStyle.js';
import type { GrandJournal } from './villaGrandJournal.js';
import type { VillaGrandJetVisit } from './villaGrandJetVisit.js';

interface GrandHost {
  zh:boolean;flight:VillaFlightState;visit:VillaGrandJetVisit;log:GrandJournal;passage:GrandPassage;
  minute:number;ground:boolean;atDoor:boolean;car:boolean;foot:boolean;
  time:(minute:number)=>void;
  done:(native:boolean,action?:string)=>void;
}
function add<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K,name='',text=''){
  const el=document.createElement(tag);
  if(name)el.className=name;
  if(text)el.textContent=text;
  parent.append(el);return el;
}
const nn=(n:number)=>String(n).padStart(2,'0');
const stamp=(n:number)=>nn(Math.floor(n/60))+':'+nn(Math.floor(n%60));
const distance=(n:number)=>(n/1000).toFixed(1)+' km';
const pressed=(b:HTMLElement,value:boolean)=>b.setAttribute('aria-pressed',String(value));

export function grandSecuring(v:VillaGrandJetVisit,zh:boolean){
  const s=v.suite,list:string[]=[];
  const need=(value:boolean,cn:string,en:string)=>{if(value)list.push(zh?cn:en);};
  need(s.service.active,'收回客舱服务','Clear service');
  need(s.meal==='served'||s.cutlery,'餐区收餐','Clear dining');
  need(s.cup!=='shelf','前厨洗杯','Wash cup in galley');
  need(s.heat>0||s.fridge,'前厨收尾','Finish galley');
  need(s.tap||s.shower,'关水','Turn water off');
  s.converted.forEach((on,i)=>need(on,(G700_ZONES[i]?.zh??'')+'收床','Stow berths'));
  s.drawers.forEach((on,i)=>need(on,G700_ZONES[i].zh+'关抽屉',G700_ZONES[i].en+' drawer'));
  need(s.tables.some(Boolean),'收桌板','Fold tables');
  return list.join(zh?'、':' · ');
}

export class VillaGrandBook{
  private dismiss?:()=>void;
  get visible(){return !!this.dismiss;}
  close(){this.dismiss?.();}
  open(parent:HTMLElement,h:GrandHost){
    if(this.visible)return false;
    const root=document.createElement('dialog');
    if(!root.showModal)return false;
    const {zh,flight:f,visit:v,log,passage}=h,s=v.suite,sys=s.systems;
    const t=(cn:string,en:string)=>zh?cn:en;
    const title=t('私人航空','Private flights');
    root.className='villa-jetbook';root.lang=zh?'zh-CN':'en';root.setAttribute('aria-label',title);
    add(root,'style','',grandBookStyle);
    const finish=(native:boolean,action?:string)=>{
      if(this.dismiss!==dismiss)return;
      this.dismiss=undefined;root.onclose=null;
      if(root.open)root.close();root.remove();
      h.done(native,action);
    };
    const dismiss=()=>finish(false);
    const button=(el:HTMLElement,key:string,text:string,fn:()=>void,cls='')=>{
      const b=add(el,'button',cls,text);b.type='button';b.dataset.vj=key;
      b.onclick=()=>{if(this.dismiss===dismiss&&root.open&&root.contains(b))fn();};
      return b;
    };
    const bar=add(root,'div','vj-bar');add(bar,'b','','G700');add(bar,'h2','',title);
    button(bar,'close',t('合上','Close'),()=>finish(true));
    const tabs=add(root,'nav','vj-tabs'),body=add(root,'div','vj-body');
    const left=add(body,'div','vj-visual'),right=add(body,'div','vj-side');
    const foot=add(root,'div','vj-foot');foot.setAttribute('role','status');
    const say=(line:string,warn=false)=>{foot.textContent=line;foot.toggleAttribute('data-warn',warn);};
    const cabin=v.phase==='cabin',pilot=v.phase==='pilot',outside=v.phase==='outside';
    const parked=!!villaFlightExit(f)&&!sys.towing&&!sys.stored;
    let tab=cabin?'cabin':pilot||h.ground||h.atDoor?'prepare':'routes';
    let pane=passage.looking?passage.window%10:s.windowRow(v.eye.z);
    const nav=[['routes','航线','Routes'],['prepare','出发','Departure'],['cabin','客舱','Cabin'],['log','飞行记录','Logbook']]
      .map(([id,cn,en])=>button(tabs,id,t(cn,en),()=>{tab=id;render(id);}));
    function notes(){
      if(!log.saved)say(t('存储不可用，航线和日志仅本次保留。','Storage unavailable. This log lasts for this visit.'),true);
      else say(t('翻阅时庄园和飞行暂停。合上航程册后继续。','The estate and flight pause while this book is open. Close to resume.'));
    }
    function info(){
      const tour=getGrandTour(f);
      const row=add(left,'div','vj-info');add(row,'span','',t(tour.zh,tour.en));add(row,'span','vj-clock',stamp(h.minute));
      add(left,'p','',villaFlightHud(f,zh,true).title);
    }
    function routes(){
      paintGrandCover(add(left,'canvas','vj-cover'),h.minute>=1140||h.minute<360);
      info();paintGrandChart(add(left,'canvas'),f);
      add(left,'p','',t('由私人机坪出发，沿原跑道返回。','A round trip from your private apron.'));
      add(right,'h3','',t('今天想从空中看哪里？','Where shall we fly?'));
      for(const [i,tour] of GRAND_TOURS.entries()){
        const b=button(right,'route-'+tour.id,'',()=>{
          if(!parked||!log.choose(f,tour.id))return say(t('请回到机位停稳后选线。','Park at the stand before changing routes.'),true);
          render('route-'+tour.id);
          if(log.saved)say(t('已选','Selected · ')+t(tour.zh,tour.en));
        },'vj-route');
        pressed(b,getGrandTour(f).id===tour.id);
        add(b,'span','vj-number',nn(i+1));add(b,'strong','',t(tour.zh,tour.en));
        add(b,'small','',t(tour.descriptionZh,tour.descriptionEn));
      }
      button(right,'next',t('查看出发准备','Prepare for departure'),()=>{tab='prepare';render(tab);},'vj-cta');
    }
    function prepare(){
      paintGrandChart(add(left,'canvas'),f);info();
      const readout=villaFlightHud(f,zh,true);
      if(!parked)add(left,'p','',readout.telemetry+' · '+readout.guidance);
      if(parked){
        add(left,'p','',t('调整庄园时钟，选择出发的光景。','Change the estate clock for this departure.'));
        const time=add(left,'div','vj-grid');
        for(const [m,caption] of [[435,t('清晨','Morning')],[990,t('午后','Afternoon')],[1080,t('日落','Sunset')],[1275,t('夜航','Night')]] as const){
          const b=button(time,'time-'+m,caption+'  '+stamp(m),()=>{h.time(m);h.minute=m;render('time-'+m);});
          pressed(b,Math.floor(h.minute)===m);
        }
      }
      add(left,'p','',t('滑行时可选四倍速。观景巡航可离开驾驶位，由机组接替。','Use 4× taxi speed on the ground. The crew can take over during the scenic pass.'));
      add(right,'h3','',t('本次行程','Your flight'));
      const list=add(right,'div','vj-check');
      const check=(name:string,ok:boolean,value:string)=>{
        const row=add(list,'div');add(row,'span','',name);add(row,'b','',value).toggleAttribute('data-wait',!ok);
      };
      check(t('位置','Position'),!sys.stored&&!sys.towing,sys.towing?t('牵引中','Towing'):sys.stored?t('机库','Hangar'):
        parked?t('私人机坪','Apron'):f.airborne?t('飞行中','Airborne'):t('滑行道','Taxiway'));
      check(t('双发','Engines'),sys.engines.every(Boolean),sys.engines.map((on,i)=>(i?'R ':'L ')+(on?'ON':'OFF')).join('  ·  '));
      check(t('燃油 / 清水','Fuel / Water'),sys.fuel>0,Math.floor(sys.fuel)+'%  /  '+Math.floor(s.water)+'%');
      check(t('客舱','Cabin'),s.secure,s.secure?t('已收妥','Ready'):grandSecuring(v,zh));
      check(t('舷梯','Stairs'),v.door===0,v.door===0?t('已收起','Stowed'):t('入座后收起','Retracts on seating'));
      const act=(id:string,label:string)=>button(right,id,label,()=>finish(true,id),'vj-cta');
      if(outside){
        add(right,'p','',t('从东车库沿内路前往私人停机坪。下车后向南，第一条岔路向东，走到左舷梯。','Drive from the east garage to the private apron. Walk south, then east at the first fork to the port steps.'));
        if(h.atDoor)act('board',t('放梯登机','Board aircraft'));
        else if(h.car)act('drive',t('沿庄园内路自动前往','Drive to apron'));
        else if(h.foot&&parked)act('apron',t('快捷前往舷梯旁','Start beside the stairs'));
        else if(!h.ground&&h.foot)act('ground',t('前往地勤站','Go to ground services'));
      }else if(pilot){
        const ap=act('ap',f.autopilot?t('接管驾驶','Take control'):parked?t('自动出发','Start automatic flight'):t('开启自动驾驶','Engage autopilot'));
        ap.disabled=parked&&(!sys.dispatch||!v.readyToFly||!s.secure);
        if(parked||f.autopilot&&f.phase==='scenic')act('stand',parked?t('起身回舱','Stand up'):t('交给机组，进入客舱','Hand over to crew'));
      }else if(cabin)button(right,'see-cabin',t('打开客舱平面图','See cabin plan'),()=>{tab='cabin';render(tab);},'vj-cta');
      if(h.ground||pilot){
        const grid=add(right,'div','vj-grid');
        for(const item of sys.controls(h.ground,zh)){
          const id='sys-'+item.id;
          button(grid,id,item.label,()=>finish(true,id));
        }
      }
    }
    function cabinPage(){
      paintGrandCabin(add(left,'canvas'),v);
      const zone=g700Zone(v.eye.z);
      const walk=(id:string)=>{
        const reason=passage.request(v,id,zh);
        if(reason){say(reason,true);return;}
        finish(true,'walk');
      };
      if(cabin){
        const stops=add(left,'div','vj-stops');
        for(const dest of GRAND_STOPS){
          const b=button(stops,'walk-'+dest.id,t(dest.zh,dest.en),()=>walk(dest.id));
          const index=GRAND_STOPS.indexOf(dest)-1;
          if(index>0){const number=document.createElement('b');number.textContent=nn(index);b.prepend(number);}
          pressed(b,v.action?v.action===dest.id:dest.id==='zone'+zone);
        }
        const windows=add(left,'div','vj-windows');
        const choice=add(windows,'select');choice.dataset.vj='window';choice.setAttribute('aria-label',t('舷窗编号','Window row'));
        for(let i=0;i<10;i++)add(choice,'option','',t('舷窗 ','Row ')+nn(i+1)).value=String(i);
        choice.value=String(pane);choice.onchange=()=>{pane=Number(choice.value);};
        button(windows,'port',t('看左舷','Port'),()=>walk('pane'+pane));
        button(windows,'starboard',t('看右舷','Starboard'),()=>walk('pane'+(pane+10)));
        if(passage.looking)button(left,'aisle',t('离开舷窗','Back to cabin'),()=>finish(true,'aisle'));
        add(left,'p','',t('选择地点后沿过道步行。手动移动即可停止引导或离开舷窗。','Pick a stop to walk there. Move manually to stop or leave the window.'));
      }else{
        info();add(left,'p','',t('六个舱区  ·  十三席  ·  八个睡位','6 areas  ·  13 seats  ·  8 sleeping places'));
      }
      if(!cabin){
        add(right,'h3','',t('走进客舱','Inside the cabin'));
        add(right,'p','',t('登机后可选择舱区，点餐、休息或看窗外。','Board to walk to a room, order refreshments, rest or take a window view.'));
        for(const z of G700_ZONES)add(right,'p','',nn(G700_ZONES.indexOf(z)+1)+'　'+t(z.zh,z.en));
        if(pilot&&(parked||f.autopilot&&f.phase==='scenic'))button(right,'stand',t('进入客舱','Return to cabin'),()=>finish(true,'stand'),'vj-cta');
        return;
      }
      add(right,'h3','',v.action==='pilot'?t('驾驶舱','Flight deck'):v.action==='door'?t('门廊','Doorway'):t(G700_ZONES[zone].zh,G700_ZONES[zone].en));
      if(v.action){
        const pilot=v.action==='pilot';
        const gate=pilot&&!s.crew&&!s.secure?grandSecuring(v,zh):!pilot&&s.crew?t('飞行中舱门锁定','Door locked in flight'):'';
        if(gate)add(right,'p','',gate);
        button(right,'use',pilot?t('坐入驾驶位','Take pilot seat'):t('下机','Leave aircraft'),()=>finish(true,'use'),'vj-cta').disabled=!!gate;return;
      }
      const service=s.service;
      if(service.active)add(right,'p','',t(G700_ZONES[service.zone].zh,G700_ZONES[service.zone].en)+' · '+
        (service.phase==='preparing'?t('备餐中 ','Preparing ')+Math.ceil(service.remaining)+' s':service.phase==='finished'?t('待收餐','Ready to clear'):t('已上桌','Served')));
      const opts=s.choices(v.eye.z,zh);
      for(const [label,pattern] of [
        [t('休息与通行','Rest & access'),/^(rise|belt|divider|lock|lavLock|bed$|turndown)/],
        [t('客舱服务','Cabin service'),/^service/],
        [t('舷窗与灯光','Windows & light'),/^(blind|night|light|reading)/],
        [t('座位与卧铺','Seats & berths'),/^(seat|legs|rotate|recline|slide|convert|nap|alarm|roll|wake)/],
        [t('设备','Amenities'),/.*/]
      ] as const){
        const items=opts.filter(o=>pattern.test(o.id));if(!items.length)continue;
        const tools=add(right,'div','vj-tools');add(tools,'h3','',label);const grid=add(tools,'div','vj-grid');
        for(const item of items){
          opts.splice(opts.indexOf(item),1);
          button(grid,'use-'+item.id,item.label,()=>finish(true,'use-'+item.id));
        }
      }
    }
    function journal(){
      paintGrandCover(add(left,'canvas','vj-cover'),true);info();
      add(left,'p','',t('只在本机保留最近八次完整返场的记录。航时与里程只计空中部分。','The last eight completed trips stay on this device. Distance and time cover the airborne portion.'));
      if(log.underway)add(left,'p','',t('本次飞行  ','This flight  ')+distance(log.underway.metres)+' · '+stamp(log.underway.seconds));
      add(right,'h3','',t('飞行记录','Logbook'));
      if(!log.entries.length)add(right,'p','',t('第一次着陆并停回机位后，这里将出现行程。','Your first entry will appear after landing and parking at the stand.'));
      const list=add(right,'div','vj-log');
      for(const e of log.entries){
        const row=add(list,'div'),tour=getGrandTour({tour:e.route});
        add(row,'strong','',t(tour.zh,tour.en));add(row,'b','',distance(e.metres)+'  ·  '+stamp(e.seconds));
        add(row,'small','',stamp(e.minute)+t(' 起飞',' departure')+(e.night?t('  ·  夜航','  ·  Night'):'')+(e.crew?t('  ·  机组接管','  ·  Crew handover'):''));
      }
    }
    function render(key=''){
      left.replaceChildren();right.replaceChildren();body.scrollTop=left.scrollTop=right.scrollTop=0;
      for(const b of nav)pressed(b,b.dataset.vj===tab);
      notes();
      if(tab==='routes')routes();else if(tab==='prepare')prepare();else if(tab==='cabin')cabinPage();else journal();
      if(key)root.querySelector<HTMLElement>('[data-vj="'+key+'"]')?.focus({preventScroll:true});
    }
    root.onkeydown=e=>{
      if(e.key.toLowerCase()==='n'&&!e.repeat&&!(e.target instanceof HTMLSelectElement)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();finish(true);}
    };
    for(const event of ['pointerdown','pointerup','mousedown','mouseup','touchstart','touchend','keydown','keyup','click','wheel','contextmenu'])
      root.addEventListener(event,e=>e.stopPropagation());
    this.dismiss=dismiss;root.onclose=()=>finish(true);
    render();parent.append(root);
    try{root.showModal();}catch{finish(false);return false;}
    return true;
  }
}
