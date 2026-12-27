import { villaTap } from './villaTap.js';
import { garageStyle } from './villaGarageStyle.js';
import { garageCamera, lapClock, sectorClock, type GarageCamera } from './villaMotorClub.js';
import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES, isVillaRoadVehicle, type VillaRoadVehicle } from './villaFleet.js';
import { type VillaRoadPanel, villaRoadPanelsFor } from './villaRoadPanels.js';
import { type VillaCollection, type VillaFinishField, previewVillaFinish, resetVillaFinish, villaFinishOptions, saveVillaFinish } from './villaCollection.js';
import { CIRCUITS, circuitBest, setCircuitGhost, type CircuitId, type CircuitTrial, type CircuitVehicle } from './villaCircuit.js';

interface Club {
  zh:boolean;
  id:CircuitVehicle;
  seated:CircuitVehicle|null;
  collection:VillaCollection;
  trial:CircuitTrial;
  panel:(id:VillaRoadVehicle,k:VillaRoadPanel)=>boolean;
  operate:(id:VillaRoadVehicle,k:VillaRoadPanel,open:boolean)=>string;
  start:(id:CircuitId)=>string;
  refresh:(id:CircuitVehicle)=>void;
  done:(native:boolean,started:boolean)=>void;
}

type Page=VillaFinishField|'panels'|'tracks';
const names:Record<Page,[string,string]>={
  paint:['车漆','Paint'],wheels:['轮毂','Wheels'],trim:['内饰','Cabin'],panels:['开合','Panels'],tracks:['赛道','Laps'],
};
function panelName(id:VillaRoadVehicle,k:VillaRoadPanel):[string,string]{
  const labels:Record<VillaRoadPanel,[string,string]>={
    driverDoor:['驾驶门','Driver door'],passengerDoor:['副驾门','Front right'],
    rearDriverDoor:['左后门','Rear left'],rearPassengerDoor:['右后门','Rear right'],
    driverWindow:['驾驶窗','Driver glass'],passengerWindow:['副驾窗','Right glass'],
    rearDriverWindow:['左后窗','Rear L glass'],rearPassengerWindow:['右后窗','Rear R glass'],
    front:id==='car'||id==='roadster'||id==='cabriolet'?['前备厢','Front boot']:['引擎盖','Hood'],
    rear:id==='pickup'?['货斗尾门','Tailgate']:id==='cabriolet'?['检修盖','Service lid']:['后备厢','Rear boot'],
    roof:id==='pickup'?['天窗','Sunroof']:id==='roadster'?['玻璃顶','Glass roof']:['软顶','Soft top'],
  };
  return labels[k];
}

export class VillaGarageDialog {
  private dismiss?:()=>void;
  private syncMovement?: (p:Readonly<Record<VillaRoadPanel,number>>)=>void;
  sync(p?:Readonly<Record<VillaRoadPanel,number>>){if(p)this.syncMovement?.(p);}
  camera?:GarageCamera;
  get visible(){return !!this.dismiss;}
  close(){this.dismiss?.();}

  open(host:HTMLElement,canvas:HTMLCanvasElement,h:Club){
    if(this.visible)return false;
    const root=document.createElement('dialog');
    if(!root.showModal)return false;
    const t=(zh:string,en:string)=>h.zh?zh:en;
    const add=<K extends keyof HTMLElementTagNameMap>(tag:K,parent:HTMLElement,cls='',s='')=>{
      const el=document.createElement(tag);parent.append(el);
      if(cls)el.className=cls;
      if(s)el.textContent=s;
      return el;
    };
    const button=(parent:HTMLElement,label:string,key:string,act:()=>void)=>{
      const b=add('button',parent,'',label);b.type='button';b.dataset.vg=key;villaTap(b,act,!!parent.closest('.vg-tray'));return b;
    };
    const pressed=(b:HTMLButtonElement,v:boolean)=>b.setAttribute('aria-pressed',String(v));
    const title=t('收藏车库','Motor collection');
    root.setAttribute('aria-label',title);root.className='villa-garage';root.lang=h.zh?'zh-CN':'en';
    add('style',root,'',garageStyle);
    let id=h.id,page:Page=id==='scooter'?'tracks':'paint';
    const camera=this.camera=garageCamera(id);
    let baseline=id==='scooter'?null:{...h.collection[id]};
    const revert=()=>{if(baseline&&isVillaRoadVehicle(id))Object.assign(h.collection[id],baseline);};
    const head=add('div',root,'vg-head');add('h2',head,'',title);
    const car=add('select',head);car.setAttribute('aria-label',t('选择车辆','Select a vehicle'));
    for(const key of [...VILLA_ROAD_VEHICLES,'scooter'] as const){
      const name=key==='scooter'?t('张雪 820RR','ZXMOTO 820RR'):t(VILLA_ROAD_SPECS[key].zh,VILLA_ROAD_SPECS[key].name);
      add('option',car,'',name).value=key;
    }
    car.value=id;
    const finish=(native:boolean,started=false)=>{
      if(!this.dismiss)return;
      this.dismiss=undefined;this.camera=undefined;this.syncMovement=undefined;
      revert();observer.disconnect();
      root.onclose=null;if(root.open)root.close();root.remove();
      h.done(native,started);
    };
    const save=()=>{
      if(id==='scooter')return;
      baseline={...h.collection[id]};
      message.textContent=saveVillaFinish(h.collection,id)?t('这辆车的选配已保存。','Saved for this car.'):
        t('存储受限，选配仅本次有效。','Storage blocked. Applied for this visit.');
    };
    const apply=button(head,t('保存选配','Save'), 'save',save);
    button(head,t('离开','Close'),'close',()=>finish(true));
    const stage=add('div',root,'vg-stage');stage.tabIndex=0;
    const help=t('拖动画面环顾，滚轮缩放。','Drag to look around or scroll to zoom.');
    stage.setAttribute('aria-label',help);
    const optics=add('div',stage,'vg-optics');
    const tray=add('div',root,'vg-tray');
    const tabs=add('div',tray,'vg-tabs');
    const grid=add('div',tray,'vg-grid');
    const foot=add('div',tray,'vg-foot');
    const message=document.createElement('span');message.className='vg-message';message.setAttribute('role','status');
    const frame=()=>{
      const r=stage.getBoundingClientRect(),a=canvas.getBoundingClientRect();
      if(!a.width||!a.height)return;
      camera.shiftX=Math.max(0,Math.min(.29,.5-(r.left+r.width/2-a.left)/a.width));
      const clear=Math.max(30,r.height-optics.offsetHeight-14);
      camera.clearHeight=clear/a.height;
      camera.shiftY=Math.max(-.08,Math.min(.29,.5-(r.top+clear*(page==='panels'?.545:.48)-a.top)/a.height));
      h.refresh(id);
    };
    const observer=new ResizeObserver(frame);
    const preset=(cabin:boolean,angle=id==='pickup'?.91:.8)=>{
      camera.cabin=cabin;camera.scale=1;camera.angle=cabin?-.42:angle;camera.elevation=cabin?-.15:.223;
      h.refresh(id);
    };
    const zoom=(delta:number)=>{camera.scale=Math.max(.76,Math.min(2.4,camera.scale*delta));h.refresh(id);};
    button(optics,t('前侧','Front'),'front',()=>preset(false));
    button(optics,t('后侧','Rear'),'rear',()=>preset(false,Math.PI-.58));
    const inside=button(optics,t('舱内','Seat'),'cabin',()=>preset(true));
    button(optics,'−','out',()=>zoom(.84)).setAttribute('aria-label',t('拉远','Zoom out'));
    button(optics,'＋','in',()=>zoom(1.19)).setAttribute('aria-label',t('靠近','Zoom in'));
    const draw=(focus?:string)=>{
      this.syncMovement=undefined;
      apply.hidden=inside.hidden=id==='scooter';
      tabs.replaceChildren();grid.replaceChildren();foot.replaceChildren();grid.dataset.page=page;
      for(const key of Object.keys(names) as Page[]){
        if(id==='scooter'&&key!=='tracks')continue;
        const b=button(tabs,t(...names[key]),key,()=>{
          if(key==='trim')preset(true);
          else if(key==='wheels'||key==='paint'||camera.cabin)preset(false,key==='wheels'?1.11:undefined);
          page=key;draw(key);
        });
        pressed(b,key===page);
      }
      tabs.append(message);message.textContent=help;
      if(page==='tracks'){
        message.textContent=h.seated===id?t('停稳后可前往起线，过线开始计时。','Stop to stage. Cross the line to start.'):
          t('坐上这辆车后可前往起线。','Take the driver’s seat to stage.');
        const current=id;
        for(const track of ['shanghai','nordschleife'] as const){
          const record=circuitBest(h.trial,track,id),info=CIRCUITS[track];
          const watch=add('section',grid,'vg-watch');
          const row=add('div',watch,'vg-row');
          add('strong',row,'',t(info.zh,info.name)+' · '+(info.metres/1000).toFixed(3)+' km');
          const start=button(row,t('前往起线','Stage'),track,()=>{
            if(h.seated!==current)return;
            const reason=h.start(track);
            if(reason){message.textContent=reason;return;}
            finish(true,true);
          });
          start.dataset.start=track;start.disabled=h.seated!==id;
          const previous=h.trial.id===track&&h.trial.vehicle===id?h.trial.last:null;
          add('p',watch,'vg-record',t('最佳','Best')+'  '+lapClock(record?.time)+(previous?'   ·   '+t('上圈','Last')+'  '+lapClock(previous.time):''));
          if(record)add('p',watch,'vg-record',sectorClock(record).map((s,i)=>'S'+(i+1)+'  '+s).join('   '));
        }
        add('span',foot,'',t('按车型保存个人成绩。逆行、抄近路或驶出赛道会使本圈无效。','Records are per vehicle. Shortcuts, reversing or leaving the track invalidate a lap.'));
        const ghost=button(foot,t('最佳圈幽灵车','Best lap ghost'),'ghost',()=>{
          setCircuitGhost(h.trial,!h.trial.ghost);pressed(ghost,h.trial.ghost);h.refresh(id);
        });pressed(ghost,h.trial.ghost);
      }else if(isVillaRoadVehicle(id)){
        const current=id;
        if(page==='panels'){
          message.textContent=t('开合即时生效，离开后保持。','Panels stay as you leave them.');
          const captions=new Map<VillaRoadPanel,HTMLElement>();
          for(const k of villaRoadPanelsFor(current)){
            const open=h.panel(current,k);
            const b=button(grid,'','panel-'+k,()=>{
              const reason=h.operate(current,k,!open);
              if(reason){message.textContent=reason;return;}
              draw('panel-'+k);h.refresh(current);
            });
            pressed(b,open);add('b',b,'',t(...panelName(current,k)));
            captions.set(k,add('small',b,'',t('待动','…')));
          }
          this.syncMovement=progress=>{
            const roofLinked=current==='roadster'&&progress.roof!==Number(h.panel(current,'roof'));
            for(const [k,caption] of captions){
              const f=progress[k],target=h.panel(current,k);
              const next=roofLinked&&k==='rear'?t('联动','Auto'):
                f===Number(target)?target?t('已开','Open'):t('已关','Shut'):
                (target?'↑':'↓')+Math.round(100*f)+'%';
              if(caption.textContent!==next)caption.textContent=next;
            }
          };
          add('span',foot,'',t('车门和舱盖关好后方可起步。','Close doors and lids before moving.'));
          button(foot,t('关闭车门和舱盖','Latch doors & lids'),'latch',()=>{
            let reason='';
            for(const k of villaRoadPanelsFor(current)){
              if(k==='roof'||k.endsWith('Window')||!h.panel(current,k))continue;
              reason=h.operate(current,k,false)||reason;
            }
            draw('latch');if(reason)message.textContent=reason;h.refresh(id);
          });
        }else{
          const field=page;
          villaFinishOptions(current,field).forEach((option,i)=>{
            const b=button(grid,'','option-'+i,()=>{
              previewVillaFinish(h.collection,current,field,i);draw('option-'+i);h.refresh(id);
            });
            pressed(b,i===h.collection[current][field]);
            const sample=add('i',b);sample.style.backgroundColor=option.color;
            add('b',b,'',t(option.zh,option.en));
          });
          add('span',foot,'',t('离开或换车时恢复未保存的选配。','Unsaved finishes revert when you switch cars or leave.'));
          button(foot,t('恢复原厂','Factory'),'factory',()=>{resetVillaFinish(h.collection,current);draw('factory');h.refresh(id);});
          button(foot,t('撤销试装','Undo'),'undo',()=>{revert();draw('undo');h.refresh(id);});
        }
      }
      if(focus)root.querySelector<HTMLElement>('[data-vg="'+focus+'"]')?.focus({preventScroll:true});
      if(!focus||focus===page)tray.scrollTop=0;
      if(root.open)frame();
    };
    car.onchange=()=>{
      const next=car.value;
      if(next!=='scooter'&&!isVillaRoadVehicle(next))return;
      revert();id=camera.id=next;baseline=id==='scooter'?null:{...h.collection[id]};
      if(id==='scooter')page='tracks';
      preset(page==='trim');draw();stage.focus({preventScroll:true});
    };
    let drag:{id:number;x:number;y:number}|null=null;
    const turn=(dx:number,dy:number)=>{
      camera.angle-=dx;
      if(camera.cabin)camera.angle=Math.min(2.05,Math.max(-2.35,camera.angle));
      camera.elevation=Math.min(camera.cabin?.76:1.17,Math.max(camera.cabin?-1.1:.02,camera.elevation+dy));
      h.refresh(id);
    };
    stage.onpointerdown=e=>{
      if(e.target!==stage||drag||e.button!==0)return;
      e.preventDefault();stage.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};stage.focus({preventScroll:true});
    };
    stage.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return;
      turn((e.clientX-drag.x)*.009,(e.clientY-drag.y)*(camera.cabin?-.006:.006));
      drag.x=e.clientX;drag.y=e.clientY;
    };
    stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null;};
    stage.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.92:1.085);};
    root.onkeydown=e=>{
      if(e.target===car||e.altKey||e.ctrlKey||e.metaKey)return;
      switch(e.key.toLowerCase()){
        case 'arrowleft':turn(-.18,0);break;
        case 'arrowright':turn(.18,0);break;
        case 'arrowup':turn(0,.07);break;
        case 'arrowdown':turn(0,-.07);break;
        case '+':case '=':zoom(1.11);break;
        case '-':zoom(.9);break;
        case 'y':if(!e.repeat)finish(true);break;
        default:return;
      }
      e.preventDefault();
    };
    for(const type of ['keydown','keyup','pointerdown','pointerup','mousedown','mouseup','touchstart','touchend','click','wheel','contextmenu'])
      root.addEventListener(type,e=>e.stopPropagation());
    root.onclose=()=>finish(true);
    this.dismiss=()=>finish(false);
    draw();host.append(root);
    try{root.showModal();}catch{finish(false);return false;}
    observer.observe(stage);frame();stage.focus({preventScroll:true});
    return true;
  }
}
