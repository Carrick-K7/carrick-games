import {installed} from './attachments.js?v=2.22.23'
import {groups,groupIndex,equipped,slotShort} from './loadout.js?v=2.22.23'
import {kits,clamp} from './world.js?v=2.22.23'
import {silhouette} from './ui.js?v=2.22.23'
import {workbench,bindBench} from './workbench.js?v=2.22.23'

// The editor owns input while the match continues behind the preview.
export class Redeploy{
 constructor(choose,touch,modify,hold,preview,spawn){
  Object.assign(this,{choose,touch,modify,hold,preview,spawn,held:false})
  this.root=document.getElementById('deployment')
  this.cursor=document.getElementById('cursor')
  const find=sel=>this.root.querySelector(sel)
  this.loadout=find('.deployLoadout')
  this.slots=find('.deploySlots');this.choices=find('.deployChoices')
  this.bench=find('.deployBench');this.timer=find('.deployTime b')
  this.status=find('.deployTime span');this.track=find('.deployTrack i')
  this.pause=find('[data-hold]');this.edit=find('[data-edit]')
  this.root.classList.toggle('touch',touch)
  this.root.addEventListener('click',e=>{
   e.stopPropagation()
   const b=e.target.closest('button')
   if(!b||!this.r)return
   if(b===this.pause)this.confirm()
   else if(b===this.edit)this.editGun()
   else if(this.held&&b.dataset.pick!=null)this.choose(+b.dataset.pick)
  })
 }
 enter(r){
  this.r=r;this.root.hidden=false;this.held=false
  this.prompt()
  const rect=this.edit.getBoundingClientRect()
  this.x=rect.left-14;this.y=rect.top+rect.height/2
 }
 prompt(){
  const bomb=this.r.format===2
  this.root.classList.toggle('held',this.held)
  this.loadout.hidden=!this.held
  this.pause.innerHTML=(bomb?(this.held?'确认并观战':'继续观战'):this.held?'确认并复活':'立即复活')+' <kbd>Enter</kbd>'
  this.edit.hidden=this.held
  this.status.textContent=this.held?'战斗进行中':bomb?'下回合部署':'自动复活'
  this.update(this.r)
 }
 editGun(){
  const r=this.r
  if(!r||this.held)return
  this.held=true;this.hold(true)
  this.highlight?.classList.remove('hover');this.highlight=null
  this.prompt()
  this.mark(r.pending,equipped(r.pending)[r.slot])
 }
 confirm(){
  if(!this.r)return
  if(this.r.format!==2)this.spawn()
  const editing=this.held
  this.leave()
  if(editing)this.hold(false)
 }
 toggle(){if(this.held)this.confirm();else this.editGun()}
 count(item){
  return kits[item].melee?'':installed(item,this.r.pendingMods[item]||0).length+' 件'
 }
 mark(pending,id){
  const slot=groupIndex(id),primary=pending.kit
  this.slots.innerHTML=equipped(pending).map((item,i)=>
   '<button data-pick="'+item+'" aria-pressed="'+(i===slot)+'"><span><kbd>'+(i+1)+'</kbd>'+slotShort[i]+
   (item===primary?'<em>出场</em>':'')+'</span>'+silhouette(item)+'<strong>'+kits[item].name+'<small>'+this.count(item)+'</small></strong></button>').join('')
  this.choices.innerHTML=groups[slot].map(item=>'<button data-pick="'+item+'" aria-pressed="'+(item===id)+'">'+kits[item].name+'</button>').join('')
  this.closePreview?.();this.closePreview=null
  this.bench.replaceChildren()
  this.openPreview(id)
 }
 async openPreview(id){
  const k=kits[id],host=this.bench,mask=this.r.pendingMods[id]||0
  host.innerHTML='<div class="deployName"><strong>'+k.name+'</strong><span>'+k.type+'</span></div>'+
   '<div class="deployArt">'+silhouette(id)+'<canvas id="deployStage" aria-label="'+k.name+' 模型"></canvas></div>'+
   (k.melee?'<div class="deployBlade">F　检视　 ·　 长按连续转刀</div>':workbench(id))
  const cv=host.querySelector('canvas')
  bindBench(host,id,mask,null,bits=>{
   this.modify(id,bits)
   this.slots.querySelector('[data-pick="'+id+'"] small').textContent=this.count(id)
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
  if(!this.r||this.root.hidden)return
  const bomb=r.format===2
  const seconds=Math.max(0,Math.ceil(r.left))
  this.timer.textContent=this.held&&!r.pauseLeft?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):bomb?(r.pauseLeft?'下回合 '+r.pauseLeft.toFixed(1)+' s':r.living[r.team]+' 对 '+r.living[1-r.team]):Math.max(.1,r.p.dead).toFixed(1)+' s'
  this.track.style.transform='scaleX('+(bomb?1:clamp(r.p.dead/Math.max(.1,r.respawnSeconds-(r.deploymentAt-r.p.lastDamage))))+')'
  if(this.held||!document.pointerLockElement)this.cursor.hidden=true
 }
 move(dx,dy){
  if(this.root.hidden||this.held||!document.pointerLockElement)return
  this.cursor.hidden=false
  this.x=clamp(this.x+dx,2,innerWidth-2);this.y=clamp(this.y+dy,2,innerHeight-2)
  this.cursor.style.transform='translate('+this.x+'px,'+this.y+'px)'
  const b=document.elementFromPoint(this.x,this.y)?.closest('button')
  this.highlight?.classList.remove('hover')
  this.highlight=b&&this.root.contains(b)?b:null
  this.highlight?.classList.add('hover')
 }
 press(){
  if(!this.r||this.held)return
  this.highlight?.click()
 }
 leave(){
  this.highlight?.classList.remove('hover')
  this.closePreview?.();this.closePreview=this.r=this.highlight=null
  this.bench.replaceChildren();this.held=false
  this.cursor.hidden=this.root.hidden=true
 }
}
