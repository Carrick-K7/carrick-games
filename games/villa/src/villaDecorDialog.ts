import { villaTap } from './villaTap.js';
import { DATA_FONT, TITLE_FONT, UI_FONT } from './villaTypography.js';
import { beginDecor, chooseDecor, collectDecor, endDecor, moveDecor, selectDecorSite, selectedDecor, turnDecor, undoDecor, type VillaDecor } from './villaDecor.js';
import { DECOR_ART, type DecorArtId } from './villaDecorArt.js';
import { DECOR_SUPPORTS, decorSupport } from './villaDecorLayout.js';
import { decorPointAt, pickDecor } from './villaDecorScene.js';

const css=`
dialog.villa-decor{position:fixed;inset:0;margin:0;width:100%;height:100%;max-width:none;max-height:none;
 background:transparent;color:#fff6e6;border:0;padding:0;overflow:hidden;color-scheme:light;pointer-events:auto;
 font:500 15px/1.3 ${UI_FONT};touch-action:none;user-select:none;box-sizing:border-box}
dialog.villa-decor::backdrop{background:transparent}
.villa-decor *{box-sizing:border-box}
.villa-decor .vd-stage{position:absolute;inset:0;cursor:grab;touch-action:none}
.villa-decor .vd-stage:active{cursor:grabbing}
.villa-decor .vd-bar{position:absolute;left:50%;transform:translateX(-50%);border-radius:18px;
 box-shadow:0 4px 20px #1b180e35;border:1px solid #edd9b538;background:#233731f5;
 padding:7px;display:flex;align-items:center;gap:6px;max-width:calc(100% - 22px)}
.villa-decor .vd-header{top:max(env(safe-area-inset-top),14px);width:760px}
.villa-decor h2{padding:0 14px;margin:0;font:600 21px/1.2 ${TITLE_FONT};white-space:nowrap}
.villa-decor select,.villa-decor button{font:500 15px ${UI_FONT};white-space:nowrap;
 min-height:44px;min-width:44px;color:inherit;border:0;border-radius:11px;padding:0 13px;margin:0;
 background:#ffffff13;cursor:pointer;line-height:1.2;text-overflow:ellipsis}
.villa-decor select{flex:1;color:#fff8e8;background:#ffffff12;font-size:16px;min-width:80px;
 max-width:100%;padding-inline:11px 5px}
.villa-decor option{background:#fbf5e8;color:#1e362f}
.villa-decor button:disabled{opacity:.48;cursor:default}
.villa-decor button:focus-visible,.villa-decor select:focus-visible{outline:2px solid #f7d897;outline-offset:1px}
.villa-decor button:enabled:hover{background:#fcf5e52b}
.villa-decor [data-villa-decor-save]{background:#efdda9;color:#22372d;font-weight:700}
.villa-decor [data-villa-decor-save]:hover:enabled{background:#f9edcc}
.villa-decor .vd-tray{bottom:max(env(safe-area-inset-bottom),16px);width:790px;flex-wrap:wrap}
.villa-decor .vd-tray select{min-width:145px;text-align:center}
.villa-decor .vd-row{display:flex;gap:6px;align-items:center;flex:1;min-width:265px}
.villa-decor .vd-edit{flex:0 1 auto;justify-content:center;min-width:0}
.villa-decor .vd-turn{font:500 15px ${DATA_FONT}}
.villa-decor .vd-label{font:500 13px/1.3 ${UI_FONT};color:#f7e9ca;text-align:center;
 margin:0;width:100%;padding:3px 4px 1px;letter-spacing:.025em}
.villa-decor .vd-label[data-warning=true]{color:#ffdb93}
.villa-decor [hidden]{display:none!important}
@media(max-width:760px){
 .villa-decor h2{display:none}
 .villa-decor .vd-tray{justify-content:center;width:min(520px,calc(100% - 16px))}
 .villa-decor .vd-edit{width:100%}
 .villa-decor .vd-edit button{flex:1}
 .villa-decor button{padding:0 7px}
 .villa-decor .vd-bar{max-width:calc(100% - 14px);gap:5px}
 .villa-decor .vd-label{font-size:12px}
}
@media(max-width:440px){
 .villa-decor .vd-bar{padding:5px}
 .villa-decor .vd-edit{gap:4px}
 .villa-decor .vd-edit button{padding:0 4px;font-size:13px}
 .villa-decor .vd-tray select{min-width:95px}
}
@media(max-height:470px) and (orientation:landscape){
 .villa-decor h2,.villa-decor .vd-label:not([data-warning=true]){display:none}
 .villa-decor .vd-label[data-warning=true]{position:absolute;bottom:100%;background:#233731ef;padding:6px;border-radius:9px}
 .villa-decor .vd-bar{max-width:calc(100% - 2 * max(6px,env(safe-area-inset-left),env(safe-area-inset-right)));
   padding:4px;gap:4px;border-radius:14px;width:672px}
 .villa-decor .vd-header{top:max(4px,env(safe-area-inset-top));width:560px}
 .villa-decor .vd-tray{bottom:max(4px,env(safe-area-inset-bottom));flex-wrap:nowrap}
 .villa-decor .vd-row{min-width:0;gap:3px}
 .villa-decor .vd-edit{width:auto;flex-shrink:0}
 .villa-decor button{padding:0 6px;font-size:13px}
 .villa-decor .vd-tray select{min-width:68px;font-size:14px}
}`;

/** A transparent sheet owns gestures without commandeering the player's view.
 * Native dismissal rolls back every draft, including drafts on other surfaces. */
export class VillaDecorDialog {
  private dismiss?:()=>void;
  get visible(){return !!this.dismiss;}
  close(){this.dismiss?.();}

  open(host:HTMLElement,canvas:HTMLCanvasElement,d:VillaDecor,site:string,zh:boolean,update:()=>void,done:(native:boolean,saved:boolean,durable:boolean)=>void){
    if(this.visible)return false;
    const doc=host.ownerDocument,root=doc.createElement('dialog');
    if(!root.showModal||!beginDecor(d,site))return false;
    const t=(cn:string,en:string)=>zh?cn:en;
    const add=<K extends keyof HTMLElementTagNameMap>(tag:K,parent:HTMLElement=root,text='',className='')=>{
      const el=doc.createElement(tag);el.textContent=text;el.className=className;parent.append(el);
      return el;
    };
    const button=(parent:HTMLElement,id:string,text:string,fire:()=>void)=>{
      const b=add('button',parent,text);b.type='button';
      b.setAttribute('data-villa-decor-'+id,'');villaTap(b,fire);
      return b;
    };
    const name=t('布置房间','Arrange the house');
    root.className='villa-decor';
    root.setAttribute('aria-label',name);root.lang=zh?'zh-CN':'en';
    add('style',root,css);
    const stage=add('div',root,'','vd-stage');
    stage.setAttribute('data-villa-decor-stage','');
    const head=add('header',root,'','vd-bar vd-header');
    add('h2',head,name);
    const area=add('select',head);
    area.setAttribute('aria-label',t('摆放位置','Surface'));area.dataset.villaDecorSite='';
    for(const s of DECOR_SUPPORTS)add('option',area,t(s.zh,s.name)).value=s.id;
    const finish=(native:boolean,save=false)=>{
      if(!this.dismiss)return;
      this.dismiss=undefined;
      const durable=endDecor(d,save);
      if(root.open)root.close();
      root.remove();done(native,save,durable);
    };
    button(head,'cancel',t('取消','Cancel'),()=>finish(true));
    button(head,'save',t('完成','Save'),()=>finish(true,true));
    const tray=add('footer',root,'','vd-bar vd-tray');
    const status=add('p',tray,'','vd-label');status.setAttribute('role','status');
    const choices=add('div',tray,'','vd-row');
    const piece=add('select',choices);
    piece.setAttribute('aria-label',t('已摆放的物件','Placed pieces'));piece.dataset.villaDecorPiece='';
    const art=add('select',choices);
    art.setAttribute('aria-label',t('选择藏品','Choose a piece'));art.dataset.villaDecorArt='';
    const edit=add('div',tray,'','vd-row vd-edit');
    const turn=(a:number)=>notify(turnDecor(d,a));
    const left=button(edit,'left','−15°',()=>turn(-15)),right=button(edit,'right','+15°',()=>turn(15));
    left.className=right.className='vd-turn';
    left.setAttribute('aria-label',t('向左转十五度','Turn left 15 degrees'));
    right.setAttribute('aria-label',t('向右转十五度','Turn right 15 degrees'));
    const remove=button(edit,'collect',t('收回','Remove'),()=>notify(collectDecor(d)));
    const undo=button(edit,'undo',t('撤销','Undo'),()=>notify(undoDecor(d)));
    let currentSite='';
    const help=t('拖动摆放，方向键微调','Drag to place · arrow keys to nudge');
    const notify=(success=true)=>{
      if(!d.edit)return;
      const s=decorSupport(d.edit.site)!,selected=selectedDecor(d);
      if(currentSite!==s.id){
        currentSite=area.value=s.id;
        art.replaceChildren();
        const option=add('option',art,t('挑选藏品','Choose a piece'));option.value='';option.disabled=true;
        for(const a of DECOR_ART)if(a.mount===s.mount)add('option',art,t(a.zh,a.name)).value=a.id;
      }
      art.value=selected?.art??'';
      piece.replaceChildren();
      let n=0;
      d.items.forEach((p,i)=>{
        if(p.site===s.id)add('option',piece,t('物件 '+(++n),'Piece '+n)).value=String(i);
      });
      add('option',piece,t('＋ 新增','＋ Add')).value='-1';
      piece.value=String(d.edit.index);
      left.hidden=right.hidden=s.mount==='wall';
      left.disabled=right.disabled=remove.disabled=!selected;
      undo.disabled=!d.edit.history.length;
      status.dataset.warning=String(!success);
      status.textContent=!success?t('这里放不下，试试换个位置或转个角度。','No room here. Move the piece or change its angle.')
        :!selected?t('选一件藏品试摆','Choose a piece to preview')
        :help+(s.mount==='wall'?'':'    ·    '+selected.turn+'°');
      update();
    };
    area.onchange=()=>notify(selectDecorSite(d,area.value));
    piece.onchange=()=>notify(selectDecorSite(d,area.value,Number(piece.value)));
    art.onchange=()=>notify(chooseDecor(d,art.value as DecorArtId));

    const point=(e:PointerEvent,dx=0,dy=0)=>{
      const rect=canvas.getBoundingClientRect();
      return decorPointAt(decorSupport(d.edit!.site)!,rect.width,rect.height,e.clientX-rect.left+dx,e.clientY-rect.top+dy);
    };
    let drag:{id:number;u:number;v:number;x:number;y:number;dx:number;dy:number;grabbed:boolean;changed:boolean}|null=null;
    stage.onpointerdown=e=>{
      if(drag||e.button!==0||!d.edit)return;
      const r=canvas.getBoundingClientRect();
      const grab=pickDecor(d,r.width,r.height,e.clientX-r.left,e.clientY-r.top);
      if(grab&&grab.index!==d.edit.index)notify(selectDecorSite(d,d.edit.site,grab.index));
      const dx=grab?.dx??0,dy=grab?.dy??0;
      const hit=point(e,dx,dy),sel=selectedDecor(d);
      if(!hit||!sel)return;
      e.preventDefault();stage.focus({preventScroll:true});stage.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,dx,dy,grabbed:!!grab,u:sel.u-hit.u,v:sel.v-hit.v,x:e.clientX,y:e.clientY,changed:false};
    };
    stage.onpointermove=e=>{
      if(!d.edit||drag?.id!==e.pointerId||Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<2)return;
      const hit=point(e,drag.dx,drag.dy);
      if(hit&&moveDecor(d,hit.u+drag.u,hit.v+drag.v,!drag.changed)){
        drag.changed=true;update();
      }
    };
    stage.onpointerup=e=>{
      if(!d.edit||drag?.id!==e.pointerId)return;
      const moved=drag.changed||drag.grabbed;drag=null;
      if(moved){notify();return;}
      const hit=point(e,0);
      if(!hit)return;
      const selected=selectedDecor(d);
      if(selected&&Math.hypot(selected.u-hit.u,selected.v-hit.v)>.002)notify(moveDecor(d,hit.u,hit.v));
    };
    stage.onlostpointercapture=stage.onpointercancel=()=>{drag=null;};

    root.onkeydown=e=>{
      if(!d.edit)return;
      const key=e.key.toLowerCase(),p=selectedDecor(d),s=decorSupport(d.edit.site)!;
      if(e.target instanceof HTMLSelectElement&&['arrowleft','arrowright','arrowup','arrowdown','enter',' '].includes(key))return;
      if(key==='escape')return; // Native cancel owns Escape.
      if(key==='z'&&(e.ctrlKey||e.metaKey))notify(undoDecor(d));
      else if(e.ctrlKey||e.metaKey||e.altKey)return;
      else if(key==='enter'&&!(e.target instanceof HTMLButtonElement))finish(true,true);
      else if(key==='delete'||key==='backspace')notify(collectDecor(d));
      else if(s.mount==='table'&&['q','e'].includes(key))turn(key==='q'?-15:15);
      else if(p&&['arrowleft','arrowright','arrowup','arrowdown'].includes(key)){
        const step=e.shiftKey?.05:.01,up=s.mount==='wall'?1:-1;
        notify(moveDecor(d,p.u+(key==='arrowleft'?-step:key==='arrowright'?step:0),
          p.v+up*(key==='arrowup'?step:key==='arrowdown'?-step:0)));
      }else return;
      e.preventDefault();
    };
    for(const input of [art,area,piece])input.addEventListener('change',()=>stage.focus({preventScroll:true}));
    stage.tabIndex=0;
    stage.style.outline='none';stage.setAttribute('aria-label',help);
    for(const kind of ['keydown','keyup','pointerdown','pointerup','mousedown','mouseup','touchstart','touchend','click','wheel','contextmenu'])
      root.addEventListener(kind,e=>e.stopPropagation());
    root.onclose=()=>finish(true);
    this.dismiss=()=>finish(false);
    host.append(root);
    try{root.showModal();}catch{finish(false);return false;}
    notify();return true;
  }
}
