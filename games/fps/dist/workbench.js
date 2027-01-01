import {ratingNames,weaponRatings} from './ratings.js?v=2.22.58'
import {hasOptic,loadPlan} from './handling.js?v=2.22.58'
import {sockets,fullMask,customize,installed,opticChoices,sightCode,withSight,variantsFor,pickAttachment,aimRate} from './attachments.js?v=2.22.58'
import {kits} from './world.js?v=2.22.58'

// Small engraved side profiles for each slot. The stage uses the actual meshes.
const outlines=[
 'M3 6h6l5 3h12l3-2h5v10h-5l-3-2H14l-5 3H3ZM7 6v12m24-11v10m-15-8v6m8-6v6m-6-6V5h4v4M14 15v4h12v-4',
 'M3 7h22l2 2h6v6h-6l-2 2H3ZM7 7v10m14-10v10m3-10v10m4-8v6M10 10h8m-8 4h8',
 'M3 5h29v5H3Zm4 5 2 2 13 7h6l-3-9m-11 0 7 4-1-4m-4-5V3h11v2',
 'M4 8h5l3-2h14l5 4v8H9v-3H4ZM8 8v7m7-6h5v4h-5zm9-1v10M1 11h3m9 4h7',
 'M10 4h12c0 6 3 11 7 14l-11 4c-6-5-8-11-8-18Zm4 3c0 5 3 10 6 12M9 4h15M17 21l12-4',
 'M4 6h10l12-3h5v18h-5L12 13H4ZM26 3v18m-5-13-9 2 9 4zm8 0v9'
]
const variants={
 pod:'M3 4h30M13 4v4h10V4M15 8l-8 11h4l6-11m4 0 8 11h-4L19 8M6 20h6m12 0h6',
 wrap:'M14 3h14v5h-4l-4 13H8l3-9 2-1 1-8ZM12 14h9m-10 3h9m-9 2h9',
 drum:'M14 6V3h8v3M9 13a9 9 0 1 0 18 0 9 9 0 1 0-18 0m6 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 loops:'M5 8h26v9H5Zm2-3v15h3V5L8.5 3Zm6 0v15h3V5l-1.5-2Zm6 0v15h3V5l-1.5-2Zm6 0v15h3V5l-1.5-2Z',
 beam:outlines[3]
}
variants.chargerCase=variants.belt=variants.pouch='M6 6h24v14H6ZM6 6l4-3h16l4 3M6 11h9m6 0h9m-15-3h6v6h-6ZM9 17h18'
variants.reflex=variants.holo='M4 15h28v4H4ZM9 15V5l3-2h4l3 8h8l2 4m-16-9v7m8 3v2'
variants.micro='M5 6h23l3 2v8H5ZM9 6v10m17-10v10m-10-10V3h6v3M10 16v4h17v-4M14 11a4 4 0 1 0 8 0 4 4 0 1 0-8 0'
Object.assign(variants,{
 vertical:'M6 4h24v4H6Zm6 4h12v3l-2 2v7H12l1-9Zm3 6h5m-5 3h5',
 tape:'M13 4h13l-5 16H8Zm-2 5 12 4M9 13l12 4M13 5l12 4',
 brake:'M3 6h22l4 3h4v6h-4l-4 3H3Zm5 3h3v6H8zm8 0h3v6h-3zm7-3v12',
 comp:'M6 7h18l3 2h4v6h-4l-3 2H6Zm4 0v4m4-4v4m4-4v4m4-4v4M10 14h9',
 flash:'M3 5h16l6 3h7v8h-7l-6 3H3v-3h13v-3H3v-2h13V8H3Zm20 3v8',
 miniBeam:'M7 8h7l2-3h10v4h4v8H15v-2H7ZM7 8v7m5-7v7m7-7h4M3 9h4m-3 4h3',
 greenBeam:'M4 7h23l4 4v6H10v-2H4Zm5 0v8m5-5h4v4h-4zm8-3v10M2 8h2m-3 5h3',
 pull:'M10 5h16v8H10Zm1 8-2 4 3 4h12l3-4-2-4m-11-1v5h8v-5',
 cheek:'M4 10h26v10h-4l-7-5H4Zm4-6h17l4 3H8Zm5 3v3m11-3v3',
 iron:'M4 7v9h10m8 0h10V7M18 20V8m-2 2 2-3 2 3',
 vmx:'M5 18h26v3H5ZM11 18V9l4-5h5l4 10v4m-11 0v-6m8 3v3',
 empty:'M7 12h22'
})
variants.ranger=variants.pull
variants.shortCan=variants.pbs=outlines[1]
variants.enclosed=variants.reflex
const glyph=(path,extra='')=>'<svg viewBox="0 0 36 24" aria-hidden="true"><path d="'+path+'"/>'+extra+'</svg>'
// A small sample of the reticle is also visible before fitting a sight.
const rings={
 iron:variants.iron,factory:'M18 2v20M8 12h20M10 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0',
 prism:'M11 18l7-10 7 10m-14-6H7m18 0h4M18 16v6',holo:'M11 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0M18 2v3m0 14v3M8 12h3m14 0h3',
 compact:'M12 17a8 8 0 1 1 12 0M18 16v5m-5-9h2m6 0h2',vmx:'M8 16V8l3-4h14l3 4v8M13 19h10',
 micro:'M9 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0',reflex:'M8 19V9l3-4h14l3 4v10Z'
}
rings.enclosed=rings.holo
rings.precision=rings.variable=rings.factory
const factoryReticle={15:'micro',17:'holo',20:'compact'}
function picture(id,p){
 const key=p.key==='factory'?factoryReticle[id]||p.key:p.key
 if(!rings[key])return glyph(variants[p.key]||outlines[Math.log2(p.bit)])
 const dot=p.key==='iron'||p.key==='prism'?'':'<circle cx="18" cy="12" r="1.68" fill="'+(p.key==='enclosed'?'#82ffab':'#ff735b')+'"/>'
 return glyph(rings[key],dot)
}
// Surface the main benefit and penalty, with the complete effect on focus.
const hints={
 iron:['机械瞄具'],factory:['原配镜组'],pbs:['消音','瞄速 −5%'],brake:['后坐 −18%','瞄速 −3%'],
 comp:['后坐 −15%','瞄速 −2%'],flash:['焰光 −85%','后坐 −6%'],
 grip:['移射更稳','后坐 −9%'],vertical:['后坐 −16%','瞄速 −4%'],pod:['卧姿后坐 −40%'],wrap:['后坐 −12%','瞄速 +6%'],tape:['移射更稳','瞄速 +10%'],
 beam:['腰射散布 −25%'],miniBeam:['散布 −19%','瞄速 +4%'],greenBeam:['散布 −32%','瞄速 −4%'],
 ranger:['换弹 −12%','瞄速 +6%'],pad:['后坐 −12%','瞄速 −3%'],cheek:['瞄速 +6%','后坐 −4%']
}
hints.can=hints.shortCan=hints.pbs
function hintsFor(id,p){
 if(p.bit===1){
  const rate=Math.round(100*(aimRate(customize(id,p.code))/aimRate(kits[id])-1))
  return ['瞄速 '+signed(rate)+'%']
 }
 if(p.bit===16){
  const g=customize(id,pickAttachment(id,0,16,p.key))
  if(g.mag>kits[id].mag)return [g.mag+' 发','换弹 +8%']
  if(g.handling===1.04)return ['换弹 −10%','瞄速 +4%']
  if(g.handling===1)return ['换弹 −18%']
 }
 return hints[p.key]||['保持原装']
}
const signed=n=>n>0?'+'+n:n<0?'−'+Math.abs(n):'0'
function choice(id,p,optical){
 const [benefit,trade]=hintsFor(id,p)
 const info=p.name+' · '+p.effect
 const attr=optical?'data-sight="'+p.code+'"':'data-part="'+p.key+'"'
 return '<button type="button" '+attr+' aria-label="'+p.short+'" aria-description="'+info+'" title="'+info+'">'+picture(id,p)+
  '<span>'+p.short+'</span><small aria-hidden="true" data-gain="'+benefit+'"'+(trade?' data-extra="'+trade+'"':'')+'></small></button>'
}
function card(p,i){
 return '<button type="button" data-mod="'+p.bit+'" aria-controls="parts-'+p.bit+'">'+
  glyph(variants[p.key]||outlines[i])+'<span>'+p.slot+'</span><strong></strong></button>'
}
const slotLabel={factory:'原配镜',vmx:'VMX',compact:'SLx',prism:'ACOG',micro:'T-2',precision:'Mark 4',greenBeam:'DBAL',vertical:'直握把',ranger:'快拔板',extended:'扩容'}
const empty={key:'empty',short:'原装',name:'拆下配件',effect:'此槽恢复原装'}
function rail(id,p){
 const isSight=p.bit===1
 const items=variantsFor(id,p.bit)
 return '<div class="partRail'+(isSight?' sightRail':'')+'" role="group" aria-label="'+p.slot+'选项" id="parts-'+p.bit+'" data-rail="'+p.bit+'"'+(isSight?'':' hidden')+'>'+
  (isSight?'':choice(id,empty,false))+items.map(item=>choice(id,item,isSight)).join('')+'</div>'
}
const performanceButton='<button type="button" data-performance aria-haspopup="dialog">武器性能 <span aria-hidden="true">↗</span></button>'
function scoreCard(id){
 const name=kits[id].name,wide=/[一-龥]{3}/.test(name)
 return '<dialog class="performance" aria-labelledby="scoreTitle">'+
  '<div class="scoreHero"><canvas aria-hidden="true"></canvas><div id="scoreTitle"><span>武器性能</span><strong'+(wide?' class="wide"':'')+'>'+name+'</strong></div>'+
  '<button type="button" data-dismiss aria-label="关闭武器性能">×</button></div>'+
  '<div class="scoreTabs" role="group" aria-label="查看配装"></div>'+
  '<dl class="scoreRows" aria-live="polite" aria-label="武器属性，满分 100"></dl>'+
  '<div class="scoreBase" role="group" aria-label="对比基准"><span>对比</span><button data-base="saved">已装</button>'+
  '<button data-base="stock">原厂</button><span>满分 100</span></div></dialog>'
}
export function workbench(id,studio=false){
 const slots=sockets[id]
 if(!slots)return ''
 const tools=studio?'<div class="studioTop"><button data-back><span>‹</span> <em>武器库</em> <kbd>ESC</kbd></button>'+
  '<h2>'+kits[id].name+'</h2><span class="sectionName"></span></div>'+
  '<svg class="leaders" aria-hidden="true">'+slots.map(p=>'<g data-pin="'+p.bit+'"><path/><circle r="3.5"/></g>').join('')+'</svg>'+
  '<section class="compareFit" aria-live="polite"><div class="decision"><span></span><strong></strong>'+performanceButton+'</div><p></p><dl></dl></section>'+
  '<div class="studioFoot"><button data-reset>复位 <kbd>R</kbd></button><span>拖动旋转　滚轮缩放</span><button data-apply>确认装配</button></div>':''
 return '<section class="bench" aria-label="改装配件">'+tools+'<div class="benchHead"><b></b><output aria-live="polite"></output>'+
 '<div class="builds" role="group" aria-label="快捷方案"><button data-fit="rush">突击</button><button data-fit="steady">稳射</button>'+
 '<button data-fit="fill" title="按当前配置装满空槽">全部装配</button><button data-fit="clear" title="恢复出厂配置">复原</button></div>'+(studio?performanceButton+'<button data-upgrade>改装武器 <span>↗</span></button>':'')+'</div>'+
 '<div class="slotBar" role="group" aria-label="配件槽">'+card(slots[0],0)+'<div class="sockets">'+slots.slice(1).map((p,i)=>card(p,i+1)).join('')+'</div></div>'+
 slots.map(p=>rail(id,p)).join('')+'</section>'+(studio?scoreCard(id):'')
}
function preset(id,rush){
 const preferred=rush?[
  ['vmx'],['comp','flash'],['grip','tape'],['miniBeam'],['pull','ranger','chargerCase','loops','pouch'],['cheek']
 ]:[
  ['precision','prism','compact','enclosed'],['brake','comp'],['vertical','wrap'],['greenBeam'],[],['pad']
 ]
 return sockets[id].reduce((mask,p,i)=>{
  const options=variantsFor(id,p.bit)
  const key=preferred[i].find(k=>options.some(o=>o.key===k))||p.key
  return pickAttachment(id,mask,p.bit,key)
 },0)
}
const mechanism=(id,g)=>['弧形弹匣',g.mag===71?'弹鼓':'弧形弹匣','栓动 · 弹匣','C96 · 桥夹','',
 hasOptic(g)?'顶部逐发':'桥夹 / 逐发','漏夹','弹链','直弹匣','握把弹匣',null,null,null,
 '弧形弹匣','弧形弹匣','后置弹匣','弧形弹匣','顶部弹匣','弧形弹匣','后置弹匣','弹链'][id]
export function bindBench(parent,id,mask,other,apply,viewer){
 const bench=parent.querySelector('.bench')
 if(!bench)return
 const find=selector=>[...bench.querySelectorAll(selector)]
 const cards=find('[data-mod]'),rails=find('[data-rail]'),builds=find('[data-fit]')
 const readout=bench.querySelector('output'),base=kits[id],sights=opticChoices(id)
 const rush=preset(id,true),steady=preset(id,false)
 const layout=kind=>kind==='fill'?withSight(id,mask|fullMask(id),mask&1?sightCode(mask):1):kind==='rush'?rush:kind==='steady'?steady:0
 const load=parent.querySelector('[data-pose="load"]')
 let active=viewer?0:1,details,compact
 function summary(part){
  const text=part?part.name+'　'+part.effect:details
  readout.textContent=text;readout.title=text
  readout.dataset.compact=part?part.short+' · '+hintsFor(id,part).join(' '):compact
 }
 function select(bit){
  active=bit
  for(const card of cards)card.setAttribute('aria-expanded',+card.dataset.mod===bit)
  for(const rail of rails)rail.hidden=+rail.dataset.rail!==bit
 }
 function refresh(){
  const equipped=installed(id,mask),k=customize(id,mask)
  const feed=mechanism(id,k)+' · '+k.mag+' 发'
  if(viewer){
   details=feed;compact=k.mag+' 发'
   const scores=weaponRatings(id,k)
   for(const bar of parent.querySelectorAll('.ratings .bar')){
    const i=+bar.dataset.stat,v=scores[i],delta=other?v-other[i]:0,em=bar.querySelector('em')
    bar.querySelector('i').style.setProperty('--p',v+'%')
    em.className=delta>0?'positive':delta<0?'negative':''
    em.textContent=other?signed(delta):v
   }
  }else{
   const ads=Math.round(100*(aimRate(k)/aimRate(base)-1)),recoil=Math.round((k.kick/base.kick-1)*100)
   const time=loadPlan(id,k).span.toFixed(2),tail='后坐 '+signed(recoil)+'%　瞄速 '+signed(ads)+'%'
   details=feed+'　换弹 '+time+' 秒　'+tail
   compact=k.mag+'发 '+time+'s '+tail
  }
  if(load)load.title=feed+(id===5?' · 装镜逐发补弹，机瞄空仓使用桥夹':'')
  bench.querySelector('.benchHead b').textContent='改装 '+equipped.length+'/'+cards.length
  for(const [i,card] of cards.entries()){
   const defaultPart=sockets[id][i],bit=defaultPart.bit
   const part=bit===1?sights.find(p=>p.code===sightCode(mask)):equipped.find(p=>p.bit===bit)
   const short=slotLabel[part?.key]||part?.short?.split(' ')[0]||'原装'
   card.setAttribute('aria-pressed',!!(mask&bit))
   card.dataset.piece=part?.key||''
   card.setAttribute('aria-label',defaultPart.slot+' · '+short)
   card.querySelector('strong').textContent=short
   card.querySelector('path').setAttribute('d',variants[part?.key||defaultPart.key]||outlines[i])
   card.title=defaultPart.slot+'　'+(part?(viewer?part.name:part.name+' · '+part.effect):'原装')
   for(const b of rails[i].children){
    b.setAttribute('aria-pressed',bit===1?+b.dataset.sight===sightCode(mask):(part||empty).key===b.dataset.part)
   }
  }
  for(const b of builds){
   const name=b.dataset.fit,selection=layout(name)
   if(name==='clear'||name==='fill')b.disabled=mask===selection
   else{
    b.setAttribute('aria-pressed',selection===mask)
    b.title=installed(id,selection).map(p=>p.short).join(' · ')
   }
  }
  summary()
 }
 function commit(value){
  if(value===mask)return
  mask=value;refresh();apply(mask)
 }
 const studio=viewer&&workshop(parent,id,viewer,select,commit,()=>mask)
 for(const card of cards)card.addEventListener('click',()=>{
  if(studio)studio.show(+card.dataset.mod)
  else{select(+card.dataset.mod);summary()}
 })
 for(const rail of rails){
  const bit=+rail.dataset.rail
  const options=bit===1?sights:[empty,...variantsFor(id,bit)]
  for(const [index,b] of [...rail.children].entries()){
   const part=options[index]
   if(studio){
    b.dataset.piece=part.key
    studio.bindChoice(b,part,()=>bit===1?withSight(id,mask,part.code):pickAttachment(id,mask,bit,part===empty?null:part.key))
    continue
   }
   for(const ev of ['focus','pointerenter'])b.addEventListener(ev,()=>summary(part))
   for(const ev of ['blur','pointerleave'])b.addEventListener(ev,()=>summary())
   b.addEventListener('click',()=>{
    const current=b.getAttribute('aria-pressed')==='true'
    if(bit===1)commit(withSight(id,mask,current?sights[0].code:part.code))
    else commit(pickAttachment(id,mask,bit,current||part===empty?null:part.key))
   })
  }
 }
 for(const b of builds)b.addEventListener('click',()=>{commit(layout(b.dataset.fit));studio?.ready()})
 bench.addEventListener('keydown',e=>{
  if(e.code==='Space'&&e.target.closest('button'))e.stopPropagation()
  if(!e.key.startsWith('Arrow'))return
  const b=e.target.closest('button')
  if(!b||!b.closest('.partRail,.slotBar'))return
  e.preventDefault();e.stopPropagation()
  if(studio){
   const group=cards.includes(b)?cards:[...b.parentElement.children]
   const step=['ArrowUp','ArrowLeft'].includes(e.key)?-1:1
   group[(group.indexOf(b)+group.length+step)%group.length].focus()
   return
  }
  const slot=cards.find(c=>+c.dataset.mod===active)
  const row=rails.find(r=>+r.dataset.rail===active)
  if(e.key==='ArrowDown')row.querySelector('[aria-pressed=true]')?.focus()
  else if(e.key==='ArrowUp')slot.focus()
  else{
   const group=cards.includes(b)?cards:[...row.children]
   const to=group[(group.indexOf(b)+(e.key==='ArrowRight'?1:-1)+group.length)%group.length]
   to.focus()
   if(group===cards)select(+to.dataset.mod)
  }
 })
 select(active);refresh()
 return studio
}

// Situational effects are not part of the seven always-on weapon scores.
function partNote(part){
 if(part.bit===8)return '腰射更稳 · L 开关'
 if(part.key==='pod')return '静止卧姿更稳'
 if(['grip','tape'].includes(part.key))return '移射更稳'
 if(part.key==='flash')return '减弱枪口焰光'
 const note=part.effect.split(' · ')[0]
 return note.includes('%')?'':note
}
function scoreSheet(page,id,viewer){
 const card=page.querySelector('.performance'),tabs=card.querySelector('.scoreTabs')
 const canvas=card.querySelector('canvas'),rows=card.querySelector('.scoreRows')
 const scores={},masks={stock:0}
 let build,base,slot
 function portrait(){
  if(card.open)viewer()?.portrait(canvas,masks[build],slot)
 }
 function update(){
  for(const b of tabs.children)b.setAttribute('aria-pressed',b.dataset.build===build)
  for(const b of card.querySelectorAll('[data-base]'))b.setAttribute('aria-pressed',b.dataset.base===base)
  rows.innerHTML=scores[build].map((value,i)=>{
   const prior=scores[base][i],delta=value-prior
   const style='--filled:'+Math.min(prior,value)+'%;--change:'+Math.abs(delta)+'%'
   return '<div><dt>'+ratingNames[i]+'</dt><dd class="'+(delta<0?'loss':'gain')+'">'+
    '<i aria-hidden="true" style="'+style+'"></i><b>'+value+'</b>'+(delta?' <em>'+signed(delta)+'</em>':'')+'</dd></div>'
  }).join('')
 }
 function open(saved,trial,bit){
  slot=bit
  masks.saved=saved;masks.trial=trial
  for(const key in masks)scores[key]=weaponRatings(id,customize(id,masks[key]))
  const comparing=trial!==saved
  build=comparing?'trial':'saved'
  base=comparing?'saved':'stock'
  const tab=(key,label)=>{
   const mask=masks[key]
   const part=slot===1?opticChoices(id).find(p=>p.code===sightCode(mask)):installed(id,mask).find(p=>p.bit===slot)
   return '<button data-build="'+key+'"><span>'+(part?.key==='vmx'?'VMX 1×':(part||empty).short)+'</span><small>'+label+'</small></button>'
  }
  tabs.innerHTML=comparing?tab('saved','已装')+tab('trial','试装'):''
  card.querySelector('[data-base=saved]').hidden=!comparing
  card.querySelector('[data-base=stock]').disabled=!comparing
  update()
  card.showModal()
  portrait()
 }
 card.addEventListener('keydown',e=>e.stopPropagation())
 card.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b){
   const r=card.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)card.close()
  }else if(b.hasAttribute('data-dismiss'))card.close()
  else if(b.dataset.build&&build!==b.dataset.build){
   build=b.dataset.build;update();portrait()
  }else if(b.dataset.base){base=b.dataset.base;update()}
 })
 return {card,open,portrait}
}

// A trial is local to the currently displayed weapon. Only confirm writes
// through the existing loadout path. The in-round editor remains immediate.
function workshop(page,id,viewer,select,commit,saved){
 const get=s=>page.querySelector(s),back=get('[data-back]'),confirm=get('[data-apply]')
 const rail=bit=>get('[data-rail="'+bit+'"]')
 const focus=b=>b?.focus({preventScroll:true})
 const info=get('.compareFit'),upgrade=get('[data-upgrade]')
 let socket=0,trial=saved(),item=null,open=false,hover=0
 const choices=new Map(),sheet=scoreSheet(page,id,viewer)
 for(const b of page.querySelectorAll('[data-performance]'))b.onclick=()=>{
  clearTimeout(hover)
  sheet.open(saved(),socket?trial:saved(),socket)
 }
 function bindChoice(b,part,value){
  const preview=()=>tryPart(b,part,value())
  choices.set(b,{part,value,preview})
  b.title=[part.name,partNote(part)].filter(Boolean).join(' · ')
  b.setAttribute('aria-description',b.title)
  // Ignore flyovers on the way to another choice or the confirm control.
  // Keyboard, clicks and touch do not wait for the hover delay.
  b.addEventListener('pointerenter',e=>{
   if(e.pointerType!=='mouse')return
   clearTimeout(hover);hover=setTimeout(preview,85)
  })
  b.addEventListener('pointerleave',()=>clearTimeout(hover))
  for(const event of ['focus','click'])b.addEventListener(event,()=>{clearTimeout(hover);preview()})
  b.addEventListener('keydown',e=>{
   if(e.key==='Enter'){
    e.preventDefault()
    if(!e.repeat)confirm.click()
   }
  })
 }
 // Compare every visible option against the same saved build as the card.
 function labelChoices(bit){
  const before=weaponRatings(id,customize(id,saved()))
  for(const b of rail(bit).children){
   const {part,value}=choices.get(b),mask=value()
   const hint=b.querySelector('small')
   const after=weaponRatings(id,customize(id,mask))
   const i=after.findIndex((v,j)=>v!==before[j])
   const delta=i<0?0:after[i]-before[i]
   hint.dataset.gain=delta?ratingNames[i]+' '+signed(delta):mask===saved()?'已装':partNote(part)
   hint.className=delta>0?'gain':delta<0?'loss':''
  }
 }
 function tryPart(b,part,value){
  if(!socket||b.parentElement!==rail(socket)||item===b)return
  item=b;trial=value
  for(const el of b.parentElement.children)el.toggleAttribute('data-trial',el===b)
  const same=value===saved()
  info.querySelector('span').textContent=same?'当前装配':'试装中'
  info.querySelector('strong').textContent=part.name
  const before=weaponRatings(id,customize(id,saved())),after=weaponRatings(id,customize(id,value))
  const changed=ratingNames.flatMap((_,i)=>after[i]!==before[i]?[i]:[])
  const related={1:[5,6],2:[3,5],4:[3,5],8:[5],16:[2,4],32:[3,5]}
  info.querySelector('p').textContent=partNote(part)
  info.querySelector('dl').innerHTML=(changed.length?changed:related[socket]).map(i=>{
   const delta=after[i]-before[i]
   const mark=delta?' <em class="'+(delta>0?'gain':'loss')+'">'+signed(delta)+'</em>':''
   return '<div><dt>'+ratingNames[i]+'</dt><dd>'+after[i]+mark+'</dd></div>'
  }).join('')
  confirm.disabled=same
  confirm.setAttribute('aria-description',part.name)
  confirm.textContent=same?'已装配':part===empty?'确认拆下':'确认装配'
  viewer()?.fit(trial)
 }
 function ready(){
  const v=viewer()
  if(!v)return
  if(open)v.fit(socket?trial:saved())
  v.workshop(open,socket)
  sheet.portrait()
 }
 function show(bit){
  const previous=socket
  clearTimeout(hover)
  open=true;socket=bit;item=null;trial=saved()
  for(const b of page.querySelectorAll('[data-trial]'))b.removeAttribute('data-trial')
  page.dataset.studio=bit?'parts':'overview'
  page.scrollTop=0
  select(bit)
  back.querySelector('em').textContent=bit?'改装总览':'武器库'
  get('.sectionName').textContent=bit?sockets[id].find(p=>p.bit===bit).slot:'武器改装'
  if(bit){
   const current=rail(bit).querySelector('[aria-pressed=true]')
   labelChoices(bit)
   choices.get(current).preview()
   focus(current)
   current.scrollIntoView({block:'nearest',inline:'nearest'})
  }else focus(previous?get('[data-mod="'+previous+'"]'):back)
  ready()
 }
 function dispose(){
  clearTimeout(hover)
  if(sheet.card.open)sheet.card.close()
  open=false;socket=0;item=null
  delete page.dataset.studio
 }
 function leave(){
  if(!open)return false
  if(socket)show(0)
  else{
   dispose();ready();focus(upgrade)
  }
  return true
 }
 upgrade.onclick=()=>show(0)
 back.onclick=leave
 confirm.onclick=()=>{
  if(socket&&trial!==saved()){
   commit(trial)
   show(0)
  }
 }
 get('[data-reset]').onclick=()=>viewer()?.reset()
 return {show,ready,dispose,bindChoice,back:leave,get open(){return open}}
}
