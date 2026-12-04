import { VILLA_CLOCK_PRESETS, villaDayPart, villaMinuteFromInput, villaTimeInput, type VillaHouseClock } from './villaHouseClock.js';
import { VILLA_FEEDER_SCHEDULE, type VillaPetFeeders } from './villaPetFeeders.js';
import { VILLA_PET_IDS, VILLA_PET_LABELS, villaPetRestLabel, villaPetRestHint, type VillaPet, type VillaPetKind } from './villaPets.js';
import type { VillaTerminalActions } from './villaTerminal.js';

const words={night:['Night','夜晚'],dawn:['Dawn','清晨'],day:['Day','白天'],evening:['Evening','傍晚']} as const;
const kinds:Record<VillaPetKind,readonly [string,string]>={dog:['Dog','犬粮'],cat:['Cat','猫粮'],parrot:['Parrots','鹦鹉餐'],rabbit:['Rabbits','兔补充颗粒']};
const routines:Record<string,readonly [string,string]>={active:['Active','活动中'],'to-rest':['Heading to bed','正在找窝'],settling:['Settling down','准备休息'],asleep:['Asleep','安睡中'],waking:['Waking up','慢慢醒来'],'to-bowl':['Heading to the dish','去食盘'],returning:['Returning','返回活动区']};
function node<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K,cls='') {const n=document.createElement(tag);n.className=cls;parent.append(n);return n;}
function button(parent:HTMLElement,run:()=>void) {const b=node(parent,'button');b.type='button';b.addEventListener('click',run);return b;}
function text(n:HTMLElement,t:string){if(n.textContent!==t)n.textContent=t;}
function pressed(b:HTMLButtonElement,value:boolean){if(b.getAttribute('aria-pressed')!==String(value))b.setAttribute('aria-pressed',String(value));}
function clockInput(parent:HTMLElement){const i=node(parent,'input');i.type='time';i.step='60';i.pattern='([01][0-9]|2[0-3]):[0-5][0-9]';i.placeholder='HH:MM';return i;}

/** Native buttons/time fields. No second timer: one update per relevant civil minute or command.
 * Never overwrite a draft in the middle of typing, even while a new real minute arrives. */
export function createClockControls(page:HTMLElement,actions:VillaTerminalActions){
  const h=node(page,'h3'), read=node(page,'p','vt-clock-reading'), modes=node(page,'div','vt-pair');read.dataset.villaClockReadout='';
  const real=button(modes,()=>actions.clockMode('real')),custom=button(modes,()=>actions.clockMode('custom'));real.dataset.villaClockMode='real';custom.dataset.villaClockMode='custom';
  const help=node(page,'p','vt-note'),presets=node(page,'div','vt-weather vt-presets');
  const bs=(['day','evening','night'] as const).map(id=>{const b=button(presets,()=>{dirty=false;actions.time(id);});b.dataset.villaTime=id;return [id,b] as const;});
  const row=node(page,'div','vt-time-row'),label=node(row,'label'),caption=node(label,'span'),i=clockInput(label);i.dataset.villaCustomTime='';
  let dirty=false,last='',zh=false;i.addEventListener('input',()=>{dirty=true;});
  function apply(){const m=villaMinuteFromInput(i.value);if(m===null){i.setCustomValidity(zh?'请输入 00:00 至 23:59 之间的时刻。':'Enter a time between 00:00 and 23:59.');i.reportValidity?.();return;}i.setCustomValidity('');dirty=false;last='';actions.clockMinute(m);}
  const save=button(row,apply);save.dataset.villaApplyTime='';i.addEventListener('input',()=>i.setCustomValidity(''));
  return (c:VillaHouseClock,lang:boolean)=>{const k=`${lang}/${c.mode}/${c.minute}/${c.customMinute}/${c.discontinuity}`;if(last===k)return;last=k;zh=lang;const l=lang?1:0;
    text(h,lang?'别墅时间':'House clock');text(real,lang?'跟随本地时间':'Use device time');text(custom,lang?'自定义时间':'Custom time');pressed(real,c.mode==='real');pressed(custom,c.mode==='custom');
    text(read,`${c.mode==='real'?(lang?'本地':'Local'):(lang?'自定义':'Custom')}  ${villaTimeInput(c.minute)} · ${words[villaDayPart(c.minute)][l]}`);
    text(help,lang?'默认使用设备所在时区。选预设或输入时刻即可切换为自定义，时钟随游玩向前走。':'Defaults to your device’s local time. Choose a preset or a starting time to use the custom clock, which advances during play.');
    for(const [id,b]of bs){text(b,words[id][l]);pressed(b,c.mode==='custom'&&VILLA_CLOCK_PRESETS[id]===c.minute);}
    text(caption,lang?'自定义起始时刻':'Custom start time');text(save,lang?'应用时刻':'Apply time');
    if(!dirty && document.activeElement!==i)i.value=villaTimeInput(c.mode==='custom'?c.minute:c.customMinute);
  };
}

export function createPetControls(page:HTMLElement,actions:VillaTerminalActions){
  const heading=node(page,'h3'), where=node(page,'p','vt-note'),delivery=node(page,'p','vt-clock-reading'),recent=node(page,'p','vt-note');delivery.dataset.villaNextMeal='';recent.dataset.villaLastMeal='';
  const care=node(page,'p','vt-note');care.dataset.villaFeederAccess='';
  const row=node(page,'div','vt-pair');let enabled=true,zh=false,last='',lastSchedule='';
  const toggle=button(row,()=>actions.automaticFeed(!enabled)),refill=button(row,()=>actions.refillFeeders());toggle.dataset.villaAutomaticFeed='';refill.dataset.villaRefillFeeders='';
  const schedule=node(page,'details','vt-care-fold'),summary=node(schedule,'summary'),editor=node(schedule,'div','vt-meals'),error=node(schedule,'p','vt-note');error.setAttribute('role','status');
  const mealEditors=VILLA_FEEDER_SCHEDULE.map((meal,index)=>{
    const wrap=node(editor,'div','vt-time-row'),label=node(wrap,'label'),name=node(label,'span'),i=clockInput(label);i.dataset.villaMealTime=String(index);
    const cell={meal,name,i,dirty:false,save:button(wrap,()=>{const m=villaMinuteFromInput(i.value);if(m===null||!actions.mealTime(index,m)){
      text(error,zh?'请使用有效时刻；同一动物的餐点须按顺序且不能重复。':'Use a valid time. Meals for each species must be in order and distinct.');return;}
      cell.dirty=false;text(error,zh?'已保存。从下一次自然到点开始，不补发。':'Saved. The next natural clock crossing applies; no backfill.');})};
    cell.save.dataset.villaSaveMeal=String(index);i.addEventListener('input',()=>{cell.dirty=true;text(error,'');});return cell;
  });
  const timetable=node(page,'p','vt-note');timetable.dataset.villaFeederSchedule='';const title=node(page,'h3'),list=node(page,'ul','vt-pet-list');
  const slots=new Map(VILLA_PET_IDS.map(id=>{const li=node(list,'li');li.dataset.villaPetStatus=id;return [id,[node(li,'strong'),node(li,'span'),node(li,'small'),node(li,'small')]] as const;}));
  const hint=node(page,'p','vt-note');
  return (c:VillaHouseClock,feeders:VillaPetFeeders,pets:readonly VillaPet[],lang:boolean,raining:boolean)=>{
    const k=`${lang}/${raining}/${c.dayKey}/${c.minute}/${c.mode}/${feeders.revision}/${pets.map(p=>`${p.id}:${p.routine}:${p.restSpot}:${p.mode}:${p.shelterSite}:${p.shelterPhase}`).join(',')}`;if(k===last)return;last=k;zh=lang;const l=lang?1:0, info=feeders.snapshot(c);enabled=info.enabled;
    text(heading,lang?'草坪喂食站':'Lawn feeding stations');text(where,lang?'前院宠物草坪南边，六只动物各有自己的粮仓和食盘。兔子的干草架全天供应。':'Along the south edge of the front pet lawn. Each animal has its own bin and dish; the rabbits also have all-day hay.');
    const when=(v:{dayKey:number,minute:number})=>{const days=v.dayKey-c.dayKey;return `${days===0?'':days===1?(lang?'明天 ':'Tomorrow '):days===-1?(lang?'昨天 ':'Yesterday '):lang?`${Math.abs(days)} 天${days<0?'前':'后'} `:`${Math.abs(days)} days ${days<0?'ago':'ahead'} `}${villaTimeInput(v.minute)}`;};
    text(delivery,!enabled?(lang?'自动出粮已暂停':'Automatic portions paused'):info.next?`${lang?'下一餐':'Next meal'}  ${when(info.next)} · ${kinds[info.next.kind][l]}`:(lang?'暂无可安排的餐次':'No upcoming meal'));
    text(recent,info.last?`${lang?'上次出粮':'Last delivery'}  ${when(info.last)} · ${kinds[info.last.kind][l]} · ${info.last.portions}${lang?' 份':' portion(s)'}`:(lang?'还没有自动出粮记录。':'No automatic deliveries yet.'));
    const note=!info.writable?(lang?'当前为只读。另一页正在照料时，关闭或隐藏那一页即可接管；这里仍可手喂。':'Read-only while another page is tending the feeders. Hide or close it to take over. You can still hand-feed here.'):
      !info.persistent?(lang?'当前环境仅在本页保留粮仓与餐点，关闭后可能不会保存。':'This session keeps its own food and meal times; they may not survive closing the page.') : '';
    text(care,note);care.hidden=!note;
    text(toggle,lang?'定时自动出粮':'Automatic feeding');pressed(toggle,enabled);toggle.disabled=!info.writable;
    text(refill,lang?'补满储粮仓':'Refill hoppers');refill.disabled=!info.writable||VILLA_PET_IDS.every(id=>info.stocks[id]>=info.capacity);
    for(const cell of mealEditors){cell.i.disabled=cell.save.disabled=!info.writable;}
    text(summary,lang?'调整每日餐点':'Edit meal times');const sc=info.schedule.map(s=>s.minute).join(':')+'/'+lang;
    if(sc!==lastSchedule){lastSchedule=sc;for(const [index,cell]of mealEditors.entries()){const s=info.schedule[index]!;text(cell.name,`${kinds[s.kind][l]} · ${lang?'餐点':'meal'} ${info.schedule.slice(0,index+1).filter(q=>q.kind===s.kind).length}`);if(!cell.dirty&&document.activeElement!==cell.i)cell.i.value=villaTimeInput(s.minute);text(cell.save,lang?'保存':'Save');}
      text(timetable,(['dog','cat','parrot','rabbit'] as const).map(kind=>`${kinds[kind][l]} ${info.schedule.filter(s=>s.kind===kind).map(s=>villaTimeInput(s.minute)).join(' / ')}`).join('　·　'));}
    text(title,lang?'宠物现在在哪里':'Where the pets are');
    for(const pet of pets){const [name,status,stock,habit]=slots.get(pet.id)!;text(habit,villaPetRestHint(pet.id,c,raining,lang));const a=VILLA_PET_LABELS[pet.id],rest=villaPetRestLabel(pet,lang);
      text(name,lang?a.zh:a.en);let behavior=(routines[pet.routine]??routines.active!)[l];
      if(pet.mode==='bowl-eating'||pet.mode==='eating')behavior=lang?'正在进食':'Eating';else if(pet.shelterPhase==='seeking')behavior=lang?'正在避雨':'Seeking shelter';
      const place=rest || (pet.shelterSite==='living'?(lang?'客厅':'Living room'):pet.shelterSite==='garage'?(lang?'车库避雨间':'Garage shelter'):pet.mode==='bowl-eating'?(lang?'草坪喂食站':'Lawn feeder'):(lang?'室外':'Outdoors'));
      text(status,`${behavior} · ${place}`);text(stock,`${lang?'储粮':'Bin'} ${info.stocks[pet.id]}/${info.capacity} · ${info.bowls[pet.id]?(lang?'盘中有粮':'Dish served'):(lang?'食盘空':'Dish empty')}`);}
    text(hint,lang?'按别墅时钟到点出粮；食盘有粮不会叠加。离线、调时、重开不会补发。仍可走近动物按互动手喂，熟睡时先轻唤。':'Meals follow the house clock. Occupied dishes do not stack; offline time and clock edits never replay meals. Use near a pet to hand-feed; gently wake a sleeping animal first.');
  };
}
