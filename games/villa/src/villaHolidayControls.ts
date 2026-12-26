import type { HolidayAction } from './villaHolidayTypes.js';
import { canRide, holidayHud, type VillaHoliday } from './villaHoliday.js';
import { holidayButton, put } from './villaHolidayGuide.js';
import { outingStyle } from './villaOutingStyle.js';
import { plotHolidayHole } from './villaHolidayMap.js';

export type OutingAction=HolidayAction|'cart'|'guide'|'leave'|'brake';
const keys:Record<OutingAction,string>={primary:'E',secondary:'Q',extra:'F',prev:'Z',next:'X',cart:'V',brake:'␣',guide:'U',leave:'R'};
const replace=(el:HTMLElement,v:string)=>{if(el.textContent!==v)el.textContent=v;};

export class VillaHolidayControls {
  private root?:HTMLElement;
  private show?:(s:VillaHoliday,zh:boolean,touch:boolean)=>void;
  private resetStick?:()=>void;
  private tap?:(action:OutingAction)=>void;
  side=0;forward=0;
  clear(){this.side=this.forward=0;this.resetStick?.();}
  hide(){if(this.root){this.clear();this.root.hidden=true;}}
  remove(){this.clear();this.root?.remove();this.root=this.show=this.tap=this.resetStick=undefined;}
  key(k:string,repeat:boolean){
    if(!this.root||this.root.hidden)return false;
    const action=k===' '?'brake':(Object.keys(keys) as OutingAction[]).find(n=>keys[n].toLowerCase()===k);
    if(!action)return false;
    if(!repeat)this.tap?.(action);
    return true;
  }
  update(host:HTMLElement,state:VillaHoliday,zh:boolean,touch:boolean,run:(a:OutingAction)=>void){
    if(!this.root)this.mount(host,run);
    this.root!.hidden=false;
    this.show!(state,zh,touch);
  }
  private mount(host:HTMLElement,run:(a:OutingAction)=>void){
    const root=this.root=put(host,'section','villa-outing');
    put(root,'style','',outingStyle);
    const head=put(root,'div','vo-head');
    const title=put(head,'h2'),detail=put(head,'div','vo-detail');
    const track=put(head,'div','vo-track'),target=put(track,'div','vo-target'),value=put(track,'i');
    const top=put(root,'div','vo-nav'),footer=put(root,'div','vo-tools');
    const actions=put(footer,'div','vo-actions');
    const note=put(footer,'div','vo-tip');
    const map=put(root,'canvas','vo-map');
    map.width=240;map.height=392;map.setAttribute('aria-hidden','true');
    const buttons=new Map<OutingAction,HTMLButtonElement>();
    let token='',confirm=false,caption='',chinese=true,viewSignature='';
    const trigger=this.tap=(a:OutingAction)=>{
      if(root.hidden)return;
      const button=buttons.get(a);
      if(!button||button.hidden||button.disabled)return;
      if(a==='extra'&&root.dataset.pickup==='yes'&&!confirm){
        confirm=true;note.textContent=chinese?'捡球会按标准杆加五记分，再按一次确认。':'Pick up for par + 5. Press again to confirm.';
        replace(button.querySelector('span')!,chinese?'确认捡球':'Confirm');return;
      }
      confirm=false;run(a);
    };
    for(const action of ['guide','leave','prev','next','secondary','cart','brake','extra','primary'] as const){
      const button=holidayButton(action==='guide'||action==='leave'?top:actions,action,'',()=>trigger(action));
      put(button,'kbd','',keys[action]);put(button,'span');buttons.set(action,button);
    }
    const stick=put(root,'div','vo-stick'),knob=put(stick,'i');
    stick.setAttribute('role','group');
    const captions=put(stick,'div','vo-stick-label');
    let drag:number|null=null;
    const move=(e:PointerEvent)=>{
      if(e.pointerId!==drag)return;
      const r=stick.getBoundingClientRect(),span=r.width*.32;
      if(span<1)return;
      const dx=(e.clientX-r.left-r.width*.5)/span,dz=(r.top+r.height*.5-e.clientY)/span;
      const len=Math.max(1,Math.hypot(dx,dz));
      this.side=Math.abs(dx/len)<.09?0:dx/len;this.forward=Math.abs(dz/len)<.09?0:dz/len;
      knob.style.transform='translate('+this.side*span+'px,'+-this.forward*span+'px)';
    };
    this.resetStick=()=>{
      const id=drag;drag=null;
      if(id!=null&&stick.hasPointerCapture(id))stick.releasePointerCapture(id);
      knob.style.transform='';
    };
    stick.onpointerdown=e=>{
      if(e.button||drag!==null)return;e.preventDefault();
      drag=e.pointerId;stick.setPointerCapture(drag);move(e);
    };
    stick.onpointermove=move;
    stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{if(drag===e.pointerId)this.clear();};
    for(const event of ['pointerdown','pointerup','mousedown','mouseup','click','touchstart','touchend'])
      root.addEventListener(event,e=>e.stopPropagation());
    this.show=(s,zh,touch)=>{
      const k=s.focus?.kind;if(!k)return;
      const t=(z:string,en:string)=>zh?z:en;
      const hud=holidayHud(s,zh),g=s.golf,cart=s.buggy.active,golf=k==='golf';
      const golfAim=golf&&!cart&&g.phase==='aim',showStick=cart||golfAim||k==='pool';
      const serial=[zh,touch,s.serial,k,g.phase,cart].join('/');
      if(token!==serial){
        token=serial;confirm=false;chinese=zh;root.lang=zh?'zh-CN':'en';
        root.dataset.kind=k;root.dataset.touch=String(touch);
        root.dataset.cart=String(cart);root.dataset.pickup=golfAim?'yes':'no';
        root.dataset.stick=String(showStick);
        if(!showStick)this.clear();
        stick.hidden=!showStick;map.hidden=!golf;
        replace(captions,golfAim?t('方向 · 力度','Aim · Power'):cart?t('驾驶','Drive'):t('划水','Paddle'));
        stick.setAttribute('aria-label',captions.textContent!);
      }
      replace(title,hud.title);replace(detail,hud.detail);
      const labels:Partial<Record<OutingAction,string>>={
        primary:hud.primary,prev:hud.prev,next:hud.next,extra:hud.extra,secondary:hud.secondary,
        guide:golf?t('记分卡','Scorecard'):t('庄园假日','Outings'),leave:t('离开','Leave'),
        cart:!cart&&canRide(s)?t('坐球车','Cart'):undefined,brake:cart?t('刹车','Brake'):undefined
      };
      for(const [action,b] of buttons){
        const label=labels[action];if(b.hidden===!!label)b.hidden=!label;
        if(label&&!(action==='extra'&&confirm))replace(b.querySelector('span')!,label);
      }
      caption=hud.note??(golfAim?t('左右瞄准，上下调整力度。','Aim left or right. Adjust power up or down.'):'');
      if(!s.book.saved)caption=t('存储受限，本次记录只在本页保留。','Storage is unavailable. This visit stays in memory.');
      if(!confirm)replace(note,caption);
      track.hidden=hud.value==null;
      if(hud.value!=null){
        const f=Math.min(1,Math.max(0,hud.value));value.style.width=(100*f).toFixed(2)+'%';
        target.hidden=!hud.target;
        if(hud.target){target.style.left=100*hud.target[0]+'%';target.style.width=100*(hud.target[1]-hud.target[0])+'%';}
      }
      if(golf){
        const v=[s.serial,g.ball.x.toFixed(1),g.ball.z.toFixed(1),g.heading.toFixed(3),g.power.toFixed(3),
          s.buggy.x.toFixed(1),s.buggy.z.toFixed(1)].join('/');
        if(v!==viewSignature){viewSignature=v;plotHolidayHole(map,s);}
      }
    };
  }
}
