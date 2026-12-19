import {groups,groupIndex,cycleChoice,equipped,slotShort} from './loadout.js?v=2.7.0'
import {kits,clamp} from './world.js?v=2.7.0'
import {silhouette} from './ui.js?v=2.7.0'
import {workbench,bindBench} from './workbench.js?v=2.7.0'

// Keep pointer lock during quick selection. Pausing opens the full workbench
// with the native pointer, including drag / zoom and touch focus.
export class Redeploy{
 constructor(choose,touch,modify,hold,preview){
  Object.assign(this,{choose,touch,modify,hold,preview,held:false})
  this.root=document.getElementById('deployment')
  this.cursor=document.getElementById('cursor')
  const find=sel=>this.root.querySelector(sel)
  this.slots=find('.deploySlots');this.choices=find('.deployChoices')
  this.bench=find('.deployBench');this.timer=find('.deployTime b')
  this.status=find('.deployTime span');this.track=find('.deployTrack i')
  this.pause=find('[data-hold]');this.edit=find('[data-edit]')
  this.root.classList.toggle('touch',touch)
  this.root.addEventListener('click',e=>{
   e.stopPropagation()
   const b=e.target.closest('button')
   if(!b||!this.r)return
   if(b===this.pause)this.toggle()
   else if(b===this.edit)this.editGun()
   else if(b.dataset.pick!=null)this.choose(+b.dataset.pick)
  })
 }
 enter(r){
  this.r=r;this.root.hidden=false;this.held=false
  this.mark(r.pending,r.pendingKit)
  const box=this.pause.getBoundingClientRect()
  this.x=box.x+box.width*.5;this.y=box.y+box.height*.5
  this.move(0,0)
 }
 toggle(){
  if(!this.r)return
  this.held=!this.held;this.hold(this.held)
  this.mark(this.r.pending,this.focus)
 }
 editGun(){
  if(kits[this.focus].melee)this.choose(this.r.pendingKit)
  if(!this.held)this.toggle()
 }
 mark(pending,id){
  const slot=groupIndex(id),primary=pending.kit
  this.focus=id
  this.highlight?.classList.remove('hover');this.highlight=null
  this.root.classList.toggle('held',this.held)
  this.pause.innerHTML=(this.held?'确认并继续':'暂停选装')+' <kbd>空格</kbd>'
  this.edit.hidden=this.held
  this.status.textContent=this.held?'对局已暂停':this.r.format===2?'下回合部署':'自动部署'
  this.slots.innerHTML=equipped(pending).map((item,i)=>
   '<button data-pick="'+item+'" aria-pressed="'+(i===slot)+'"><span><kbd>'+(i+1)+'</kbd>'+slotShort[i]+
   (item===primary?'<em>出场</em>':'')+'</span>'+silhouette(item)+'<strong>'+kits[item].name+'</strong></button>').join('')
  this.choices.innerHTML=groups[slot].map(item=>'<button data-pick="'+item+'" aria-pressed="'+(item===id)+'">'+kits[item].name+'</button>').join('')
  this.closePreview?.();this.closePreview=null
  this.bench.replaceChildren()
  if(this.held)this.openPreview(id)
  this.update(this.r)
  this.move(0,0)
 }
 async openPreview(id){
  const k=kits[id],host=this.bench,mask=this.r.pendingMods[id]||0
  host.innerHTML='<div class="deployName"><strong>'+k.name+'</strong><span>'+k.type+'</span></div>'+
   '<div class="deployArt">'+silhouette(id)+'<canvas id="deployStage" aria-label="'+k.name+' 模型"></canvas></div>'+
   (k.melee?'<div class="deployBlade">F　检视　 ·　 长按连续转刀</div>':workbench(id))
  const cv=host.querySelector('canvas')
  bindBench(host,id,mask,null,bits=>{
   this.modify(id,bits)
   this.closePreview?.fit(bits)
  })
  try{
   const mount=await this.preview(id)
   if(!cv.isConnected||!mount)return
   this.closePreview=mount(host,this.r.pendingMods[id]||0)
   cv.previousElementSibling.setAttribute('hidden','')
  }catch(err){console.warn('Loadout preview unavailable',err)}
 }
 update(r){
  const bomb=r.format===2
  this.timer.textContent=bomb?(r.pauseLeft?'下回合 '+r.pauseLeft.toFixed(1)+' s':r.living[r.team]+' 对 '+r.living[1-r.team]):Math.max(.1,r.p.dead).toFixed(1)+' s'
  this.track.style.transform='scaleX('+(bomb?1:clamp(1-r.p.dead/r.respawnSeconds))+')'
  this.cursor.hidden=this.held||!document.pointerLockElement
 }
 move(dx,dy){
  if(this.root.hidden||this.held||!document.pointerLockElement)return
  this.x=clamp(this.x+dx,2,innerWidth-2);this.y=clamp(this.y+dy,2,innerHeight-2)
  this.cursor.style.transform='translate('+this.x+'px,'+this.y+'px)'
  const b=document.elementFromPoint(this.x,this.y)?.closest('button')
  this.highlight?.classList.remove('hover')
  this.highlight=b&&this.root.contains(b)?b:null
  this.highlight?.classList.add('hover')
 }
 press(){if(!this.held)this.highlight?.click()}
 scroll(pending,step){
  if(step&&!this.held)this.choose(cycleChoice(pending,groupIndex(this.focus??pending.kit),step))
 }
 leave(){
  this.closePreview?.();this.closePreview=this.r=this.highlight=null
  this.bench.replaceChildren();this.held=false
  this.cursor.hidden=this.root.hidden=true
 }
}
