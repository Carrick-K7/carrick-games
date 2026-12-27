import { villaTap } from './villaTap.js';
import { holidayKinds, holidayLabels, holidaySpots, isGarden, type VillaHoliday } from './villaHoliday.js';
import { gardenHud, setSeason } from './villaHusbandry.js';
import { cardTotal, scoreSummary, saveHolidayBook } from './villaHolidayBook.js';
import type { HolidayKind, HolidaySpot } from './villaHolidayTypes.js';
import { VILLA_GOLF } from './villaSouth.js';
import { holidayPrint } from './villaHolidayPrint.js';
import { holidayGuideStyle } from './villaHolidayStyle.js';

const intro:Record<HolidayKind,[string,string]>={
  golf:['看风向，试挥第一杆。沿球道开车去找落点，前后九洞都回到林间。','Read the wind, play a shot and drive the cart to your ball. Both nines return to the grove.'],
  orchard:['枝头的果子熟了就摘下，浇过水再来看看。果树在你游玩时生长。','Pick ripe fruit and water the tree. It grows while you spend time here.'],
  beds:['照看四畦蔬菜。采收后重新播种，遇到下雨可以省下一趟浇水。','Tend four beds. Sow after picking and water the seedlings, or let the rain do it.'],
  stream:['在北溪听一会儿水声。浮标下沉时提竿，再慢慢收线。','Listen to the brook. Lift the rod as the float dips, then reel in.'],
  pond:['去南塘试一竿。鱼咬钩后及时提竿，收线把鱼带回岸边。','Cast into the south pond. Set the hook on a bite and reel your catch to shore.'],
  grill:['挑一份庄园的收获，或烤一片面包。看好火候，翻面后装盘。','Choose fresh produce, fish or a slice of bread. Turn the food over and pack it for a picnic.'],
  meadow:['带着刚烤好的食物，到南塘边的草甸上野餐。','Bring a freshly grilled meal to the meadow by the south pond.'],
  pool:['躺到浮床上，借水波慢慢漂。用方向键或摇杆划水。','Float in the pool. Paddle with the arrow keys or the on-screen stick.']
};
const seasons=[['春','Spring'],['夏','Summer'],['秋','Autumn'],['冬','Winter']] as const;
const accents=['#94b6a0','#658b70','#bd804e','#8aa3b1'];
export function put<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,t:K,css='',label=''){
  const item=document.createElement(t);
  if(css)item.className=css;
  if(label)item.textContent=label;
  parent.append(item);return item;
}
export function holidayButton(parent:HTMLElement,key:string,text:string,run:()=>void,scroll=false){
  const el=put(parent,'button','',text);el.type='button';el.dataset.vh=key;
  villaTap(el,run,scroll);
  return el;
}
function relative(n:number){return n>0?'+'+n:n===0?'E':String(n);}
function scorecard(parent:HTMLElement,s:VillaHoliday,zh:boolean){
  const t=(z:string,en:string)=>zh?z:en,h=s.book;
  const live=s.focus?.kind==='golf', current=live?s.golf.scores:h.current;
  const activeHole=live?s.golf.hole:h.next;
  const summary=scoreSummary(current);
  const header=put(parent,'div','vh-subhead');
  put(header,'b','',t('记分卡','Scorecard'));
  put(header,'span','',summary.played?summary.played+' / 18　'+summary.strokes+t(' 杆',' strokes')+'　'+relative(summary.relative):t('标准杆 72 · 6,492 米','Par 72 · 6,492 m'));
  for(const start of [0,9]){
    const nine=VILLA_GOLF.slice(start,start+9),total=scoreSummary(current,start,start+9);
    const row=put(parent,'div','vh-nine');
    const cells=(label:string,values:string[],sum:string)=>{
      put(row,'strong','',label);
      values.forEach((v,i)=>put(row,'span',i+start+1===activeHole?'vh-ink':'',v));
      put(row,'b','',sum);
    };
    cells(start?t('后九','In'):t('前九','Out'),nine.map(h=>String(h.number)),'Σ');
    cells(t('标准','Par'),nine.map(h=>String(h.par)),'36');
    cells(t('本轮','Now'),nine.map(h=>String(current[h.number-1]||'–')),total.played?String(total.strokes):'–');
    if(h.last[0])cells(t('上轮','Last'),nine.map(v=>String(h.last[v.number-1])),String(scoreSummary(h.last,start,start+9).strokes));
  }
  if(h.best[0])put(parent,'div','vh-hint',t('个人最佳 ','Best ')+cardTotal(h.best)+t(' 杆　共 ',' strokes　')+h.rounds+t(' 轮',' rounds'));
}
function panorama(c:HTMLCanvasElement,season:number){
  c.width=720;c.height=176;
  const x=c.getContext('2d');if(!x)return;
  const path=(d:string,tint:string)=>{x.fillStyle=tint;x.fill(new Path2D(d));};
  const shade=['#d8e4c4','#f6daa1','#efbf89','#cbdad8'][season];
  const sky=x.createLinearGradient(0,0,0,176);
  sky.addColorStop(0,shade);sky.addColorStop(1,'#fff3d9');x.fillStyle=sky;x.fillRect(0,0,720,176);
  x.fillStyle='#fff4cf';x.beginPath();x.arc(510,65,37,0,Math.PI*2);x.fill();
  path('M0 76Q105 14 240 87Q330 18 514 105Q660 34 720 52V176H0Z','#a5b3a0');
  path('M0 100Q138 76 342 124Q600 44 720 97V176H0Z',accents[season]);
  for(let i=0;i<32;i++){
    const a=10+23*i+Math.sin(i*7)*8,b=131+Math.cos(i)*10,h=19+(i*23)%64;
    if(a>160&&a<465)continue;
    x.fillStyle=i%3===0?'#526d5b':'#3a594c';x.fillRect(a-2,b-h/2,4,h*.6);
    x.beginPath();x.ellipse(a,b-.65*h,8+(i%5)*3,h*.49,(i%3-1)*.12,0,Math.PI*2);x.fill();
  }
  path('M0 126Q225 80 720 154V176H0Z','#658675');
  x.fillStyle='#fae5bc';x.fillRect(171,73,258,50);x.fillRect(264,42,95,49);
  x.fillStyle='#9b6742';x.fillRect(177,94,248,4);x.fillRect(274,52,74,43);
  x.fillStyle='#344b40';x.fillRect(157,67,280,8);x.fillRect(255,36,114,7);
  for(let i=0;i<12;i++){const a=184+20*i;x.fillStyle=i%4===0?'#f3b560':'#5b6758';x.fillRect(a,79,15,13);x.fillRect(a,101,15,20);}
  x.fillStyle='#ffc979';for(let i=0;i<4;i++)x.fillRect(279+i*17,55,13,16);
  path('M0 119Q126 156 302 131Q608 81 720 144V176H0Z','#304d41');
  path('M292 120Q345 125 301 143Q225 166 352 176H452Q270 167 332 144Q363 126 306 120Z','#e1c695');
}

interface GuideHost {
  zh:boolean; state:VillaHoliday; nearby:HolidaySpot|null;
  go:(spot:HolidaySpot,resume:boolean)=>string;
  done:(native:boolean)=>void; repaint:()=>void;
}
export class VillaHolidayGuide{
  private dismiss?:()=>void;
  get visible(){return !!this.dismiss;}
  close(){this.dismiss?.();}
  open(parent:HTMLElement,h:GuideHost){
    if(this.visible)return false;
    const root=document.createElement('dialog');
    if(!root.showModal)return false;
    const {state:s,zh}=h,book=s.book;
    const t=(z:string,en:string)=>zh?z:en;
    const title=t('庄园假日','A day on the estate');
    root.className='villa-guide';root.setAttribute('aria-label',title);root.lang=zh?'zh-CN':'en';
    put(root,'style','',holidayGuideStyle);
    const done=(native:boolean)=>{
      if(!this.visible)return;
      this.dismiss=undefined;root.onclose=null;
      if(root.open)root.close();root.remove();h.done(native);
    };
    const head=put(root,'header','vh-header');
    put(head,'h2','',title);
    const chips=put(head,'div','vh-seasons');
    const seasonButtons=seasons.map((name,i)=>holidayButton(chips,'season-'+i,t(name[0],name[1]),()=>{
      if(setSeason(book.garden,i as 0|1|2|3)){
        s.changed=!saveHolidayBook(book,s.store);s.serial++;refreshSeason();refresh();h.repaint();
      }
    }));
    holidayButton(head,'close',s.focus?t('继续','Resume'):t('合上','Close'),()=>done(true));
    const main=put(root,'div','vh-main'),left=put(main,'div','vh-left');
    const drawing=put(left,'canvas','vh-landscape');drawing.setAttribute('aria-hidden','true');
    const list=put(left,'div','vh-list');
    let kind:HolidayKind=s.focus?.kind??h.nearby?.kind??'golf';
    const picks=holidayKinds.map((k,i)=>{
      const btn=holidayButton(list,'spot-'+k,'',()=>{
        kind=k;refresh();
      },true);
      put(btn,'small','',String(i+1).padStart(2,'0'));put(btn,'span','',t(...holidayLabels[k]));
      return btn;
    });
    const bag=put(left,'div','vh-basket');
    const basket=book.basket;
    for(const [label,num] of [[t('鲜果','Fruit'),basket.fruit],[t('蔬菜','Greens'),basket.vegetables],
      [t('鱼获','Fish'),basket.fish],[t('便餐','Meals'),basket.meals]] as const){
      const entry=put(bag,'div');put(entry,'b','',String(num));put(entry,'span','',label);
    }
    const pane=put(main,'div','vh-detail'),body=put(pane,'div','vh-body');
    const foot=put(pane,'div','vh-go');
    const refreshSeason=()=>{
      seasonButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(book.garden.season===i)));
      panorama(drawing,book.garden.season);
    };
    const refresh=()=>{
      const golf=kind==='golf',points=holidaySpots(kind);
      picks.forEach((b,i)=>b.setAttribute('aria-pressed',String(holidayKinds[i]===kind)));
      body.replaceChildren();foot.replaceChildren();body.scrollTop=0;
      put(body,'h3','',t(...holidayLabels[kind]));
      put(body,'p','',t(...intro[kind]));
      const current=[s.focus,h.nearby].find(p=>p?.kind===kind);
      let selected=current?.id??(golf?book.next:kind==='orchard'?5:points[0].id);
      if(points.length>1){
        const choice=put(body,'select','vh-choice');choice.setAttribute('aria-label',t('选择地点','Choose a spot'));
        const labels=[t('西侧烤炉','West grill'),t('中间烤炉','Centre grill'),t('北侧烤炉','North grill')];
        for(const point of points){
          const hole=golf?VILLA_GOLF[point.id-1]:null;
          const name=hole?t('第 '+point.id+' 洞','Hole '+point.id)+'   ·   Par '+hole.par+'   ·   '+hole.metres+' m':
            isGarden(kind)?gardenHud({...book.garden,active:point},zh,basket).title+'   ·   '+String(point.id+1).padStart(2,'0'):labels[point.id];
          put(choice,'option','',name).value=String(point.id);
        }
        choice.value=String(selected);
        choice.onchange=()=>{selected=Number(choice.value);actions();};
      }
      if(golf)scorecard(body,s,zh);
      else if(isGarden(kind)){
        put(body,'div','vh-subhead',t('园中物候','In the garden'));
        const rows=put(body,'div','vh-plots');
        for(const p of points){
          const plot=gardenHud({...book.garden,active:p},zh,basket);
          const el=put(rows,'div');
          put(el,'b','',plot.title.split(' · ')[0]+' '+(p.id+1));
          put(el,'span','',plot.detail.split(' · ')[0]);
        }
      }else{
        holidayPrint(put(body,'canvas','vh-print'),kind,book.garden.season);
        const pool=kind==='pool',picnic=kind==='meadow',fire=kind==='grill';
        put(body,'div','vh-subhead',pool?t('留在水面','On the water'):picnic?t('篮里的午餐','In the hamper'):
          fire?t('今天的菜单','On the grill'):t('浮标下沉以后','When the float dips'));
        put(body,'p','',pool?t('轻划一下就能漂出一段。遇见喜欢的风景，停靠下来，随时可以俯看水面。离开时回到池畔。',
          'Paddle once and coast. Moor to enjoy the view or look down at the water. Leave to return to the pool deck.'):
          picnic?t('鲜果和蔬菜可以直接摆盘，鱼要先在天台烤熟。选好一道，尝一口，再躺下看看云。篮里总备有黄油面包。',
          'Enjoy fruit or a salad straight from the garden. Grill fish on the roof first. Try a bite and lie back to watch the clouds. There are always buttered rolls.'):
          fire?t('黄油面包随时都有，带上收获还能烤鱼、蔬菜串或果片。等两面都烤出焦纹，装盘带到草甸。',
          'Start with a buttered roll, or bring fish, vegetables or fruit. Grill both sides until golden and pack your dish for the meadow.'):
          t('等水面泛起涟漪再提竿，及时收线三次。可以把鱼放回水里，也可以带上天台做香草烤鱼。',
          'Wait for rings on the water, lift your rod and reel three times. Release your catch or take it to the roof for grilled herb fish.'));
      }
      const actions=()=>{
        foot.replaceChildren();
        const msg=put(foot,'div','vh-hint',book.saved?'':t('无法写入本机存档。','Storage unavailable.'));
        msg.setAttribute('role','status');
        const row=put(foot,'div','vh-row');
        const start=(p:HolidaySpot,resume=false)=>{
          const error=h.go(p,resume);
          if(error){msg.textContent=error;return;}
          done(true);
        };
        const here=points.find(p=>p.id===selected)!;
        const live=s.focus?.kind===kind&&(kind==='golf'||s.focus.id===selected);
        const underway=golf&&book.current.some(n=>n>0);
        if(live)holidayButton(row,'resume',t('继续','Resume'),()=>done(true)).className='vh-primary';
        else if(underway)holidayButton(row,'continue',t('续打第 '+book.next+' 洞','Resume hole '+book.next),()=>start(teesAt(book.next),true)).className='vh-primary';
        const button=holidayButton(row,'go',golf?t('从这里开球','Start here'):live?t('重新开始','Restart'):t('前往','Go'),()=>{
          if(golf&&(underway||live)&&!button.dataset.confirm){
            msg.textContent=t('重新开球会替换本轮进度。','Starting over will replace this round.');
            button.dataset.confirm='true';button.textContent=t('确认开新局','Start new round');return;
          }
          start(here);
        });
        if(!live&&!underway)button.className='vh-primary';
      };
      actions();
    };
    root.onkeydown=e=>{if(e.key.toLowerCase()==='u'&&!e.repeat&&!(e.target instanceof HTMLSelectElement)&&!e.ctrlKey&&!e.altKey&&!e.metaKey){e.preventDefault();done(true);}};
    for(const type of ['keydown','keyup','pointerdown','pointerup','mousedown','mouseup','touchstart','touchend','click','wheel'])
      root.addEventListener(type,e=>e.stopPropagation());
    this.dismiss=()=>done(false);root.onclose=()=>done(true);
    refreshSeason();refresh();parent.append(root);
    try{root.showModal();}catch{done(false);return false;}
    picks[holidayKinds.indexOf(kind)].focus({preventScroll:true});
    return true;
  }
}
function teesAt(hole:number){return holidaySpots('golf')[hole-1];}
