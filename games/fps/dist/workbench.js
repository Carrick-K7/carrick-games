import {hasOptic,loadPlan} from './handling.js?v=2.15.0'
import {sockets,fullMask,customize,installed,opticChoices,sightCode,withSight} from './attachments.js?v=2.15.0'
import {kits} from './world.js?v=2.15.0'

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
function card(p,i){
 return '<button type="button" data-mod="'+p.bit+'" title="'+p.name+' · '+p.effect+'" aria-label="'+p.slot+' '+p.name+'">'+
  '<span>'+p.slot+'</span><svg viewBox="0 0 36 24" aria-hidden="true"><path d="'+(variants[p.key]||outlines[i])+'"/></svg><strong>'+p.short+'</strong></button>'
}
export function workbench(id){
 if(!sockets[id])return ''
 return '<section class="bench" aria-label="改装配件"><div class="benchHead"><b></b><output aria-live="polite"></output><button data-fit="fill">全部装配</button><button data-fit="clear">原装</button></div>'+
  '<div class="sightRail" role="group" aria-label="瞄具"><span>瞄具</span>'+opticChoices(id).map(p=>
   '<button type="button" data-sight="'+p.code+'" title="'+p.name+' · '+p.effect+(p.key==='iron'?'':' · 再按一次拆下')+'">'+p.short+'</button>'
  ).join('')+'</div><div class="sockets">'+sockets[id].slice(1).map((p,i)=>card(p,i+1)).join('')+'</div></section>'
}
export function bindBench(parent,id,mask,other,apply){
 const bench=parent.querySelector('.bench')
 if(!bench)return
 const cards=[...bench.querySelectorAll('[data-mod]')],readout=bench.querySelector('output')
 const parts=sockets[id],base=kits[id],sights=opticChoices(id)
 const selectors=[...bench.querySelectorAll('[data-sight]')]
 const fill=()=>withSight(id,fullMask(id),mask&1?sightCode(mask):1)
 const mechanism=k=>['弧形弹匣',mask&16?'弹鼓':'弧形弹匣','栓动 · 弹匣','C96 · 桥夹','',
  hasOptic(k)?'顶部逐发':'桥夹 / 逐发','漏夹','弹链','直弹匣','握把弹匣',null,null,null,'弧形弹匣'][id]
 let pinned=null
 function summary(p){
  const g=customize(id,mask)
  const amount=Math.round((1-g.kick/base.kick)*100)
  const text=p?p.name+'　'+p.effect:mechanism(g)+' · '+g.mag+' 发　换弹 '+loadPlan(id,g).span.toFixed(2)+' 秒　后坐力 '+(amount?'−'+amount+'%':'原装')
  readout.textContent=text;readout.title=text
 }
 function refresh(){
  bench.querySelector('.benchHead b').textContent='配件 '+installed(id,mask).length+'/'+parts.length
  for(const b of cards)b.setAttribute('aria-pressed',!!(mask&Number(b.dataset.mod)))
  for(const b of selectors)b.setAttribute('aria-pressed',sightCode(mask)===Number(b.dataset.sight))
  bench.querySelector('[data-fit=fill]').disabled=mask===fill()
  bench.querySelector('[data-fit=clear]').disabled=!mask
  const k=customize(id,mask)
  const load=parent.querySelector('[data-pose="load"]')
  if(load)load.title=mechanism(k)+' · '+k.mag+' 发'+(id===5?' · 装镜逐发补弹，机瞄空仓使用桥夹':'')
  parent.querySelectorAll('.ratings .bar').forEach((bar,i)=>{
   const v=k.stats[i],delta=other?v-other.stats[i]:0,em=bar.querySelector('em')
   bar.querySelector('i').style.setProperty('--p',v+'%')
   em.className=delta>0?'positive':delta<0?'negative':''
   em.textContent=other?(delta>0?'+':'')+delta:v
  })
  summary(pinned)
 }
 for(const [i,b] of selectors.entries()){
  const p=sights[i]
  for(const ev of ['focus','pointerenter'])b.addEventListener(ev,()=>summary(p))
  for(const ev of ['blur','pointerleave'])b.addEventListener(ev,()=>{pinned=null;summary()})
  b.addEventListener('click',()=>{
   pinned=sightCode(mask)===p.code?sights[0]:p
   mask=withSight(id,mask,pinned.code)
   refresh();apply(mask)
  })
 }
 for(const [i,card] of cards.entries()){
  const p=parts[i+1]
  for(const ev of ['focus','pointerenter'])card.addEventListener(ev,()=>summary(p))
  for(const ev of ['blur','pointerleave'])card.addEventListener(ev,()=>{pinned=null;summary()})
  card.addEventListener('click',()=>{pinned=p;mask^=p.bit;refresh();apply(mask)})
 }
 for(const b of bench.querySelectorAll('[data-fit]'))b.addEventListener('click',()=>{
  pinned=null;mask=b.dataset.fit==='fill'?fill():0;refresh();apply(mask)
 })
 refresh()
}
