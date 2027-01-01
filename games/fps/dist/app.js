import {outcome} from './outcome.js?v=2.22.63'
import {readMods,customize} from './attachments.js?v=2.22.63'
import {ratingNames,weaponRatings} from './ratings.js?v=2.22.63'
import {workbench,bindBench} from './workbench.js?v=2.22.63'
import {modeTiles,serviceRecord} from './deck.js?v=2.22.63'
import {transfers} from './profile.js?v=2.22.63'
import {formats,sideName} from './matches.js?v=2.22.63'
import {tricks} from './tricks.js?v=2.22.63'
import {Redeploy} from './redeploy.js?v=2.22.63'
import {Confirmation,confirmationDuration} from './confirmation.js?v=2.22.63'
import {coast,breakthrough} from './harbour.js?v=2.22.63'
import {icon,embers,silhouette,statusLine} from './ui.js?v=2.22.63';
import {Pace,FrameLoop} from './pace.js?v=2.22.63'
import {Tape,action as drive} from './tape.js?v=2.22.63'
import {prepare,queueModules,loadModule,watchModules,compactStart,slowStart,refineField} from './preparation.js?v=2.22.63'
import {media,playHints,rackHints} from './resources.js?v=2.22.63'
import {groups,equipment as galleryItems,slotShort,slotNames,groupIndex,loadout,equipped,choose,cycleChoice,hotKey,nextKey} from './loadout.js?v=2.22.63'
import {kits,kitSlot,zones,clamp,makePort,mobility} from './world.js?v=2.22.63';
import {Interface,chart} from './hud.js?v=2.22.63';
import {AudioEngine} from './sound.js?v=2.22.63';

const $=id=>document.getElementById(id),touch=matchMedia('(pointer:coarse)').matches;
function restore(key,defaults){
 try{return {...defaults,...JSON.parse(localStorage.getItem(key)||'{}')}}catch{return {...defaults}}
}
const cfg=restore('breakwater-settings-v1',{volume:68,music:60,feedback:80,brightness:75,mute:false,sens:45,quality:1,shake:1,fps:0,fov:66,format:0,team:0,level:1,kit:0,sidearm:3});
cfg.mods=readMods(cfg.mods)
const stats=restore('breakwater-career-v1',{played:0,wins:0,downs:0,assists:0,deaths:0,seconds:0});
delete stats.points
function save(){
 try{localStorage.setItem('breakwater-settings-v1',JSON.stringify(cfg));localStorage.setItem('breakwater-career-v1',JSON.stringify(stats))}catch{}
}
if(!Number.isInteger(cfg.format)||!formats[cfg.format])cfg.format=0
Object.assign(cfg,loadout(cfg))
if(!Array.isArray(stats.byMode))stats.byMode=[{played:stats.played,wins:stats.wins,downs:stats.downs}]
for(let i=0;i<formats.length;i++)stats.byMode[i]??={played:0,wins:0,downs:0}
const startMs=performance.now(),link=navigator.connection
const compact=compactStart(startMs,link),opening=compact&&slowStart(startMs,link)
// Keep the small cover visible until the full image is decoded. On slow
// connections let the first match finish loading before spending more data.
let cover
function refineCover(){
 if(cover||mode!=='home'||navigator.connection?.saveData)return
 const img=cover=new Image()
 img.fetchPriority='low'
 img.src=media('carrick-fps.webp')
 img.decode().then(()=>{$('keyart').style.backgroundImage='url("'+img.src+'")'})
  .catch(()=>{cover=null})
}
const hud=new Interface($('hud'),touch,$('matchBar'),$('replayState')),sfx=new AudioEngine(cfg,compact,opening)
$('loading').classList.toggle('compact',compact)
$('formats').innerHTML=modeTiles(formats)
const difficulties=['简单','标准','老兵'],teams=['进攻方','防守方'];
let mode='home',dialog='',panel='home',round,view,keys={},last=0,clock=0,edgeTurn=0,starting=false,locked=false,retryLock=0,chosen=null;
let canvas=$('view');
const loop=new FrameLoop(frame)
let toldSoft=false,pace=new Pace(),watching=null,recording=null,previous=null,position=0
const issue=op=>{if(mode==='fight'&&!watching&&(!round.pauseLeft||typeof op==='number'||typeof op==='object'))drive(round,recording,op)}
const swapSlot=(step=1)=>issue(nextKey(round,step))
const waiting=()=>mode==='fight'&&!watching&&round?.p.hp<=0
const redeploy=new Redeploy(id=>{
 if(!waiting()||!galleryItems.includes(id))return
 view?.equip(id);issue(id);redeploy.mark(round.pending,id);sfx.ui()
},touch,(id,mask)=>{
 if(!waiting())return
 issue({id,mask});sfx.ui()
},held=>{
 if(!waiting())return
 if(held)unlock()
 else{clearInput();lock()}
},async id=>{
 const [art,mod]=await previewAssets('rack',[id])
 return art&&((host,mask)=>mod.showcase(art,host,id,sfx,mask))
},()=>issue('respawnNow'))
sfx.onTrack=scoreStatus
function scoreStatus(){
 const score=sfx.score,playing=!!score?.playing
 const b=$('scoreName'),title=score?.title||'雾港'
 const waiting=!playing&&!!score?.gain&&!sfx.suspended&&!!(score.loading||score.stream?.waiting)
 const failed=!playing&&!waiting&&!!score?.gain&&score.failed.size>0
 b.setAttribute('aria-pressed',String(playing))
 b.setAttribute('aria-busy',String(waiting))
 $('trackTitle').textContent=waiting?'缓冲中':failed?'重试配乐':title
 b.title=(playing?'关闭':waiting?'正在缓冲':failed?'重试':'播放')+'配乐《'+title+'》'
 b.setAttribute('aria-label',b.title)
}
function unlockMusic(){
 const scene=mode==='home'?(panel==='home'?'lobby':'armory'):mode==='start'?'loading':mode
 if(mode!=='fight')sfx.music(scene)
 sfx.init()
 sfx.score?.retry()
 scoreStatus()
}
function activateAudio(e){
 if(e.code==='Enter'&&mode==='home'&&!e.target.matches('button'))return
 if(e.target.closest?.('[data-do=music],[data-do=musicNext],[data-do=play]'))return
 if(!sfx.ctx||sfx.suspended)unlockMusic()
}
for(const event of ['pointerdown','pointerup','keydown'])document.addEventListener(event,activateAudio)
let surfaceQueue
window.addEventListener('online',async()=>{
 if(document.hidden)return
 sfx.score?.retry()
 const active=round
 if(!active)return
 // Revisit any missed maps after the current pass, never the next match.
 await surfaceQueue
 if(round===active&&(mode==='fight'||mode==='pause')&&!document.hidden&&!navigator.connection?.saveData)
  surfaceQueue=refineField(round.visualKit)
})
let demoFrame
const sampleMark=new Confirmation()
function showConfirmation(kill){
 cancelAnimationFrame(demoFrame)
 const cv=$('feedbackDemo'),ctx=cv.getContext('2d'),at=performance.now()
 const box=$('kitStage').getBoundingClientRect(),mid=box.left+box.width/2
 const size=Math.min(420,box.width+20,Math.max(247,box.height*1.85))
 cv.style.width=size+'px';cv.style.left=mid+'px'
 cv.style.top=box.top+box.height*.8-size*.017+'px'
 const head=false
 sampleMark.reset()
 if(kill)sampleMark.register(at*.001,{v:true,head})
 else sampleMark.hit(at*.001,{head})
 cv.hidden=false
 function tick(now){
  const t=(now-at)/1000
  ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,420,270)
  if(panel!=='armory'||mode!=='home'||dialog||t>confirmationDuration){cv.hidden=true;return}
  sampleMark.draw(ctx,210,48,now*.001)
  demoFrame=requestAnimationFrame(tick)
 }
 demoFrame=requestAnimationFrame(tick)
 return {head}
}
const page=$('page'),lobby=$('lobby'),field=$('field'),overlay=$('overlay');
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i));
embers($('embers'));
const loadStage=document.querySelector('#loading span')
// The lobby needs neither Three nor the simulation. Start their requests in
// parallel with the art, reusing native module and per-file caches on play.
async function battlefield(report){
 const pending=Promise.all([
  loadModule('render',fragment=>import('./render.js?v=2.22.63'+fragment)),
  loadModule('sim',fragment=>import('./sim.js?v=2.22.63'+fragment)),
  prepare(compact?'field':'play',[],report,{opening}),
  // Avoid a serial round trip through the renderer, then three.module, then core.
  loadModule('vendor/three.module',()=>import('./vendor/three.module.js')),
  loadModule('vendor/three.core',()=>import('./vendor/three.core.js'))
 ])
 queueModules(playHints)
 const [render,simulation,art]=await pending
 return {Display:render.Display,Round:simulation.Round,art}
}
function previewAssets(which,ids){
 // The rack and catalog draw with Raster. Start their shared core now.
 // Only the battlefield needs WebGLRenderer and its shader library.
 const ready=Promise.all([
  prepare(which,ids,undefined,{deferPortrait:true,compactPreview:compact||which==='catalog'}),
  loadModule('showcase',fragment=>import('./showcase.js?v=2.22.63'+fragment)),
  loadModule('vendor/three.core',()=>import('./vendor/three.core.js'))
 ])
 queueModules(rackHints)
 return ready
}
let coldPreview=true
function pendingModel(host,id){
 const frame=document.createElement('div'),operator=id==null
 frame.className='modelPending'
 frame.setAttribute('role','status')
 frame.innerHTML=(operator?'':silhouette(id))+'<span>'+(operator?'突击队员':'原装外观')+' · 正在加载 3D</span>'
 host.append(frame)
 // Queue the first small image ahead of the large 3D transfers on slow links.
 // Later switches usually have the scene already, so give it a short head start.
 const show=()=>{
  if(!frame.isConnected||mode!=='home')return
  const image=new Image()
  image.alt='';image.fetchPriority='high'
  image.src=media('preview'+(operator?'-recon':id)+'.webp')
  image.decode().then(()=>{
   if(!frame.isConnected)return
   frame.querySelector('svg')?.remove()
   frame.prepend(image)
  }).catch(()=>{}) // The 3D viewer never depends on this optional image.
 }
 if(compact&&coldPreview)show()
 else setTimeout(show,compact?90:180)
 coldPreview=false
 return frame
}
const notice=statusLine($('notice')),{note}=notice
function sync(){
 $('difficulty').textContent=difficulties[cfg.level]+'难度';
 const load=equipped(cfg)
 $('kitName').innerHTML=load.map((id,i)=>'<span><b>'+(i+1)+'</b>'+kits[id].name+'</span>').join('')
 $('kitBadge').title=load.map((id,i)=>(i+1)+' '+kits[id].name).join('　')
 $('kitArt').innerHTML=silhouette(cfg.kit)
 document.querySelector('[data-do=sound]').innerHTML=icon(cfg.mute||!cfg.volume?'mute':'volume');
 for(const b of $('formats').children)b.setAttribute('aria-pressed',String(+b.dataset.val===cfg.format))
 $('side').textContent=cfg.format===1||cfg.format===3?['蓝队','红队'][cfg.team]:teams[cfg.team]
 const sound=document.querySelector('[data-do=sound]')
 sound.setAttribute('aria-pressed',String(!cfg.mute&&!!cfg.volume))
 sound.title=cfg.mute||!cfg.volume?'打开声音':'关闭声音'
 sfx.level();scoreStatus();save()
}
sync();
const ribbon=msg=>'<div class="eyebrow"><i class="slashes"></i>'+msg+'</div>';
let closeGallery,studio,watchList,featured=cfg.kit;
const compared=groups.map(()=>null)
const armoryLinks=Object.fromEntries(Object.entries({
 ak47:0,ppsh41:1,awp:2,c96:3,mosin:5,m1:6,mg42:7,mp40:8,deagle:9,butterfly:10,claw:11,
 qbz191:13,m4a1:14,aug:15,auga1:15,mp5k:16,p90:17,qbu191:18,qbu88:19,qjy201:20
}).map(([slug,id])=>['#armory/'+slug,id]))
function visit(where,begin=null){
 notice.dismiss()
 // Clean up a direct menu link on return, so a reload opens the screen in view.
 const linked=Object.hasOwn(armoryLinks,location.hash)?'armory':{
  '#export':'record','#career':'record','#armory':'armory','#models':'inspect','#rime':'inspect','#butterfly':'inspect','#claw':'inspect'
 }[location.hash]
 if(linked&&linked!==where){
  try{history.replaceState(null,'',location.pathname+location.search)}catch{}
 }
 if(panel==='armory'){studio?.dispose();studio=null;watchList?.disconnect();watchList=null;sfx.clear();sampleMark.reset();cancelAnimationFrame(demoFrame);$('feedbackDemo').hidden=true}
 sfx.music(where==='home'?'lobby':'armory')
 page.classList.toggle('armory',where==='armory')
 closeGallery?.();closeGallery=null;
 page.classList.toggle('museum',where==='inspect');
 lobby.classList.toggle('tour',where==='inspect');
 if(where!=='inspect')page.replaceChildren();
 panel=where;page.hidden=where==='home';$('hero').hidden=!page.hidden;
 lobby.classList.toggle('sub',!page.hidden)
 document.querySelectorAll('#nav button').forEach(b=>{
  b.classList.toggle('active',b.dataset.do===where)
  if(b.dataset.do===where)b.setAttribute('aria-current','page')
  else b.removeAttribute('aria-current')
 })
 if(where==='armory'){
  if(!compact)sfx.effects()
  const id=featured=galleryItems.includes(begin)?begin:cfg.kit,k=customize(id,cfg.mods[id])
  const selected=equipped(cfg)
  const group=(items,slot)=>'<div class="slot"><h3><b>'+(slot+1)+'</b>'+slotNames[slot]+'</h3>'+items.map(i=>{
   const on=selected.includes(i)
   return '<button class="pick '+(i===id?'focused':'')+'" data-do="kit'+i+'" aria-pressed="'+on+'" aria-label="'+kitSlot(i)+' '+kits[i].name+'">'+silhouette(i)+'<strong>'+kits[i].name+'</strong><small>'+kits[i].type+'</small>'+(on?icon('check'):'')+'</button>'
  }).join('')+'</div>'
  const alt=compared[groupIndex(id)]
  const other=!k.melee&&kits[alt]?weaponRatings(alt,customize(alt,cfg.mods[alt])):null
  const bars=k.melee?'<div class="bladeFinish"><i></i><i></i><i></i><span>'+(id===10?'冰蓝 · 银':'赤铜 · 墨')+'</span></div>':[0,1,3].map(i=>
   '<span class="bar" data-stat="'+i+'">'+ratingNames[i]+'<i>'+(other?'<b style="left:'+other[i]+'%"></b>':'')+'</i><em></em></span>'
  ).join('')+(other?'<button data-do="compare" title="清除对比">对比　'+kits[alt].name+'　×</button>':'')
  const credits=['同系列实录','同系列实录','多源拟音','授权混音 · Astronaut77890','','同系列实录','实地录音 · MPierluissi','授权混音 · Lubini','历史影像采样','授权混音 · vabadus',null,null,null,'多源拟音',...Array(7).fill('多源拟音')]
  const actions=k.melee?[['swing','挥击'],['contact','击中'],['inspect','检视']]:[['fire','露天枪声'],['room','库内枪声'],['far','远处枪声']]
  const auditions=[...actions,['hit','命中提示'],['down','击杀']].map(([k,title])=>
    '<button data-sample="'+k+'" aria-label="试听'+title+'"><i class="wave" aria-hidden="true"><b></b><b></b><b></b><b></b><b></b></i>'+title+'</button>').join('')
  const credit=k.melee?'<span class="voiceCredit">F 轮换转刀　 /　 长按连续检视</span>':
   '<a class="voiceCredit" href="art/AUDIO-CREDITS.txt" target="_blank" rel="noopener" title="查看声音来源和授权">枪声 · '+credits[id]+'　动作 · 实录混音 ↗</a>'
  const poses=[['hold','第一人称'],...(k.melee?[...tricks[id].map((p,i)=>['inspect',p.name,i]),['swing','挥击']]:[['aim','瞄准'],['inspect','检视 F'],['load','换弹']])]
  if(k.bolt)poses.push(['cycle','拉栓'])
  if(!k.melee)poses.push(['cast','投掷'])
  const jumps=selected.map((item,i)=>'<button data-jump="'+item+'" aria-pressed="'+(i===groupIndex(id))+'" title="查看'+slotShort[i]+' · '+kits[item].name+'"><b>'+(i+1)+'</b>'+slotShort[i]+'</button>').join('')
  page.innerHTML='<div class="locker"><div class="weaponPicker"><div class="weaponTabs" role="group" aria-label="查看已装备的武器">'+jumps+'</div>'+
   '<aside>'+groups.map(group).join('')+'</aside></div><div class="rack" data-model="'+id+'">'+
   '<div class="plate"><div>'+ribbon('0'+(groupIndex(id)+1)+'　/　'+k.type+'　·　'+k.weight.toFixed(1)+' kg　·　移速 '+Math.round(mobility(k)*100)+'%')+'<h2>'+k.name+'</h2>'+credit+'</div><div class="ratings">'+bars+'</div></div>'+
   '<div class="stage"><canvas id="kitStage" aria-label="'+k.name+' 模型"></canvas></div><div class="poses">'+
   poses.map(([action,title,trick])=>'<button '+(trick==null?'':'data-trick="'+trick+'" ')+'data-pose="'+action+'" aria-pressed="false">'+title+'</button>').join('')+'</div>'+workbench(id,true)+'</div></div>'+
   '<div class="dispatch"><div class="listen"><span>试听</span>'+auditions+'</div><button data-do="play" class="primary action">进入战场<kbd>ENTER</kbd></button></div>'
  studio=bindBench(page,id,cfg.mods[id]||0,other,mask=>{
   if(mask)cfg.mods[id]=mask
   else delete cfg.mods[id]
   sync();closeGallery?.fit?.(mask)
  },()=>closeGallery)
  const stage=$('kitStage')
  const pending=pendingModel(stage.parentElement,id)
  const posesPanel=page.querySelector('.poses')
  for(const button of posesPanel.children)button.disabled=true
  for(const jump of page.querySelectorAll('[data-jump]'))jump.addEventListener('click',()=>visit('armory',+jump.dataset.jump))
  const list=page.querySelector('.weaponPicker aside'),focused=list.querySelector('.pick.focused')
  const hint=()=>list.parentElement.classList.toggle('more',list.scrollHeight>list.scrollTop+list.clientHeight+2)
  list.addEventListener('scroll',hint,{passive:true})
  watchList=new ResizeObserver(()=>{
   // Scroll only this list. Keep the fitted gun centred on narrow devices.
   const slot=focused.parentElement
   if(slot.clientWidth)slot.scrollLeft=focused.offsetLeft-slot.clientWidth/2+focused.clientWidth/2
   else{
    list.scrollTop+=slot.querySelector('.pick').getBoundingClientRect().top-list.getBoundingClientRect().top-slot.firstChild.clientHeight
    const overflow=focused.getBoundingClientRect().bottom-list.getBoundingClientRect().bottom+18
    if(overflow>0)list.scrollTop+=overflow
   }
   hint()
  })
  watchList.observe(list)
  previewAssets('rack',[id]).then(([art,module])=>{
   if(!stage.isConnected||mode!=='home')return
   closeGallery=module.showcase(art,page,id,sfx,cfg.mods[id]||0,compact)
   pending.remove()
   studio?.ready()
   for(const button of posesPanel.children)button.disabled=false
  }).catch(error=>{
   if(!stage.isConnected)return
   pending.querySelector('span').textContent='模型加载失败，重新选择即可重试'
   console.error(error)
  })
 }else if(where==='inspect'){
  page.replaceChildren()
  const pending=pendingModel(page,begin>=3?galleryItems[begin-3]:null)
  previewAssets('catalog').then(([art,mod])=>{
   if(!pending.isConnected||panel!=='inspect'||mode!=='home')return
   closeGallery?.();closeGallery=mod.gallery(art,page,begin??0,cfg.mods)
  }).catch(error=>{
   if(!pending.isConnected)return
   page.innerHTML='<h2>模型加载失败</h2><button data-do="inspect">重试</button>'
   console.warn('Preview unavailable',error)
  })
 }else if(where==='record'){
  page.innerHTML=serviceRecord(stats,formats)
  transfers(page,cfg,stats,({settings,career})=>{
   delete cfg.previousMusic
   Object.assign(cfg,settings);cfg.mods=readMods(settings.mods);Object.assign(stats,career)
   featured=cfg.kit;pace=new Pace();sync();visit('record')
  },note)
  if(location.hash==='#export'||location.hash==='#career')page.querySelector('.profileTools').scrollIntoView({block:'nearest'})
 }
}
function row(l,v){return '<div class="row"><span>'+l+'</span><span>'+v+'</span></div>'}
const option=(title,key,opts)=>row(title,'<span class="segment">'+opts.map((s,n)=>'<button aria-pressed="'+String(cfg[key]===n)+'" class="'+(cfg[key]===n?'on':'')+'" data-config="'+key+'" data-val="'+n+'">'+s+'</button>').join('')+'</span>');
const slider=(title,key,min,max)=>row(title,'<input type="range" aria-label="'+title+'" min="'+min+'" max="'+max+'" value="'+cfg[key]+'" data-slider="'+key+'"><output>'+cfg[key]+'</output>');
function command(action,text,cls=''){return '<button class="menuItem '+cls+'" data-do="'+action+'">'+text+'</button>'}
const confirm=(title='完成',action='close')=>'<button class="action primary" data-do="'+action+'">'+title+'</button>';
function performanceRows(){
 if(!cfg.fps||!view||pace.n<20)return ''
 const {fps,p95,slow}=pace.report()
 return row((view.soft?'CPU':'WebGL 2')+'　平均渲染帧率',fps+' FPS')+
  row('P95 帧时 / 超过 50 ms',(p95>=1000?'≥ 1000':p95)+' ms　/　'+slow.toFixed(1)+'%')+
  row('主线程 · 模拟 / 场景 / 界面',pace.detail)+(pace.fallback?row('刷新回调延迟时的定时绘制',Math.round(100*pace.fallback/pace.n)+'%'):'')
}
let backdropDown=false
function show(id){
 notice.dismiss()
 backdropDown=false
 dialog=id;const wide=['help','brief'].includes(id);overlay.hidden=false;overlay.querySelector('.dialog').classList.toggle('wide',wide);
 delete overlay.dataset.outcome
 let title='',content='',badge=''
 if(id==='help'){
  title='操作指南';
  const keys=[['移动','W A S D'],['转动视角','鼠标 / 方向键'],['开火','左键'],['切换瞄准','右键'],['冲刺','Shift'],['跳跃 / 离梯','空格'],['攀梯 / 下梯','W / S'],['蹲下 / 起身','点按 C'],['滑铲','冲刺时按 C'],['左右侧头','按住 Q / E'],['卧倒 / 起身','点按 Ctrl'],['切换单发 / 连发','B'],['换弹','R'],['拾取武器 / 同款补弹','X'],['主武器 / 副武器 / 刀','1 / 2 / 3'],['循环切换','滚轮'],['检视 / 连续检视','点按 / 按住 F'],['收回检视','R'],['挥击 / 检视刀具','左键 / 右键'],['开关激光','L'],['手雷','点按 G 快投，按住拉环，松手投出，拔销后 5 秒引爆'],['进入 / 离开装甲车','V'],['反装甲 RPG · 突破模式','5'],['战术地图','M'],['倒地后换装','空格或 B，按 1 – 3 换装'],['立即复活 / 继续观战','Enter'],['性能详情','F8'],['对局战绩','按住 Tab'],['暂停','Esc / P']];
  content=touch?'<p>左侧摇杆移动，推到最上方冲刺。贴近直梯上推攀爬，下拉下梯，点跳跃离梯。点按投掷键快投，按住拉环，松手投出。拔销后 5 秒引爆。点按蹲键切换蹲下和起身，冲刺时按蹲键滑铲。突破模式点按 RPG 取出或收起反装甲武器。点按卧倒后推摇杆匍匐，点起身恢复站姿，按住左探或右探侧头。滑动右侧转动视角。横屏点按底部装备栏，窄屏点按切换。点按检视看一次，按住连续检视，开火立即打断。自动武器可点按左上角的射击模式切换单发和连发。装配激光器后，点按左上角的激光键开关。建议横屏游玩。</p>':'<div class="controls">'+keys.map(([s,key])=>row(s,'<kbd>'+key+'</kbd>')).join('')+'</div>';
  content+='<p class="tip">装甲车停在初始部署点旁。上车后前后移动，左右转向，视角独立控制。友军有青色臂带和头顶标记。副武器可选一把狙击枪、射手步枪或手枪。脱离交火后自动回血，爆破模式显示生命值，其他模式看画面边缘的变化。</p>'
 }else if(id==='options'){
  title='游戏设置';content=slider('主音量','volume',0,100)+slider('配乐音量','music',0,100)+slider('命中与击杀提示','feedback',0,100)+slider('视角灵敏度','sens',5,100)+slider('战场亮度','brightness',0,100)+slider('视野范围','fov',54,88)+option('画面质量','quality',['流畅','自动','高清'])+option('爆炸震动','shake',['关','开'])+option('帧率显示','fps',['关','开'])+
   '<p class="tip">'+(view?.soft?'当前使用软件渲染。自动模式会根据帧率调整分辨率。':'自动模式会根据帧率调整战场分辨率。')+'对局中按 F8 查看渲染器、帧时与 GPU 耗时。</p>'+confirm()
 }else if(id==='match'){
  const q=formats[cfg.format]
  title='对局设置';content=option('模式','format',formats.map(x=>x.title))+option('所在阵营','team',cfg.format===1||cfg.format===3?['蓝队','红队']:teams)+option('AI 难度','level',difficulties)+'<p class="tip">单人作战　/　'+q.size+' 对 '+q.size+'　/　'+(q.size*2-1)+' 名 AI</p><p>'+q.detail+'</p>'+confirm()
 }else if(id==='brief'){
  const q=formats[cfg.format]
  title='作战简报';content=cfg.format?'<div class="brief"><canvas width="610" height="980" id="chart" aria-label="东岬港作战区域"></canvas><div><h3>东岬港　/　'+q.title+'</h3><p>'+(cfg.format===3?'三处据点':q.zones[0].label)+'　·　'+q.size+' 对 '+q.size+'</p><p>'+q.detail+'</p>'+(cfg.format===3?'<p>三个据点均可从两侧登上二层。东库、西库的外梯通往屋顶，按 M 查看上行箭头。</p>':'')+option('所在阵营','team',cfg.format===1||cfg.format===3?['蓝队','红队']:teams)+option('AI 难度','level',difficulties)+confirm('进入战场','play')+'</div></div>':'<div class="brief"><canvas width="610" height="980" id="chart" aria-label="东岬港六区地图"></canvas><div><h3>东岬港　/　突破模式</h3><p>'+coast.x*2+' × '+coast.z*2+' 米　·　'+zones.length+' 个据点　·　16 对 16</p><p>从南部编组场出发，绕过调度楼进入南堤货站，经船坞、转运大厅、港务中心和西岸油库抵达北堤泵房。金色箭头指向高处，东库、西库的外梯通往屋顶。装甲车只受 RPG 直击伤害，每次部署携带两发。</p><h3>占领规则</h3><p>进攻方在圈内人数占优时推进，每完成三分之一即保留该段。每占一处，增加 '+breakthrough.ticketBonus+' 点增援和 '+breakthrough.timeBonus+' 秒。守方耗尽对方增援或时间即胜。</p>'+option('所在阵营','team',teams)+option('AI 难度','level',difficulties)+confirm('进入战场','play')+'</div></div>'
 }else if(id==='pause'){
  title=watching?'回放暂停':'战斗暂停';content='<p>东岬港　/　'+round.rules.title+'　/　'+sideName(round)+'　/　'+(round.format===3?(round.local?.label||'三点争夺'):(round.format?'':round.zone.id+' ')+round.zone.label)+'</p>'+performanceRows()+'<br>'+command('resume',watching?'继续回放':'继续战斗','hot')+command('help','操作指南')+command('options','游戏设置')+command('full','切换全屏')+(watching?command('leave','结束回放','dim'):command('exit','退出对局','dim'))
 }else if(id==='exit'){
  title='退出对局';content='<p>退出将结束本场战斗，本局数据不会计入生涯战绩。</p><br>'+command('resume',watching?'继续回放':'继续战斗','hot')+command('leave','返回大厅')
 }else if(id==='end'){
  const result=outcome(round,watching,performanceRows())
  overlay.dataset.outcome=result.state
  title=result.title;content=result.content;badge=result.badge
 }
 $('dialogTitle').textContent=title
 if(id==='end')$('dialogTitle').innerHTML=badge+'<span>'+title+'</span>'
 $('dialogBody').innerHTML=content;
 if(id==='brief')briefMap()
 overlay.querySelector('.dialog').scrollTop=0
}
function briefMap(){
 const ctx=$('chart').getContext('2d')
 ctx.setTransform(2,0,0,2,0,0)
 chart(ctx,{boxes:makePort(),phase:0,team:cfg.team,format:cfg.format},0,0,305,490,true)
}
function hide(){dialog='';overlay.hidden=true}
function close(){
 if(mode==='end'){leave();return}
 if(mode==='pause'){
  if(dialog==='pause')resume();else show('pause')
 }else hide()
}
async function full(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{note('浏览器未提供全屏权限，可使用 F11')}
}
function clearInput(transition=''){
 // Key repeats are ignored. Only carry movement that is physically held across
 // a life boundary. Never carry one-shot actions or a hidden touch control.
 const previous=keys
 edgeTurn=0;keys={};hud.scores=hud.map=false;chosen=null
 if(transition){
  for(const name of ['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']){
   if(previous[name])keys[name]=true
  }
 }
 let stickHeld=false
 for(const [id,t] of touches){
  if(transition&&transition!=='death'&&(t.k==='stick'||t.k==='look')){
   if(t.k==='stick')stickHeld=true
  }else touches.delete(id)
 }
 if(stickHeld){
  keys.forward=previous.forward||0;keys.right=previous.right||0;keys.run=!!previous.run
 }else document.querySelector('#stick i').style.transform='none'
}
function unlock(){locked=false;clearInput();if(document.pointerLockElement)document.exitPointerLock()}
function lock(){
 if(watching||touch||document.pointerLockElement||!canvas.requestPointerLock)return;
 try{const p=canvas.requestPointerLock();if(p?.catch)p.catch(()=>{retryLock=performance.now()+1300})}catch{retryLock=performance.now()+1300}
}
function pause(){
 if(mode!=='fight')return;
 mode='pause';loop.stop();unlock();$('cursor').hidden=true;sfx.music('pause');sfx.ambient(false);show('pause')
}
function resume(){
 hide();mode='fight';clearInput()
 pace.skip=true;last=performance.now()
 if(!redeploy.held)lock()
 sfx.init();sfx.ambient(true);loop.start(view.soft)
}
function leave(){
 hide();redeploy.leave();loop.stop();mode='home';round=null;watching=recording=null;$('observe').hidden=true;sfx.ambient(false);unlock();field.hidden=true;lobby.hidden=false;visit('home');sync()
 refineCover()
}
function finish(){
 if(mode==='end')return;
 mode='end';redeploy.leave();sfx.music('end');loop.stop();sfx.ambient(false);sfx.outcome?.(round);unlock();$('observe').hidden=true
 if(recording)previous=recording
 if(!watching){
  const record=stats.byMode[round.format];record.played++;record.wins+=+round.win;record.downs+=round.p.kills
  stats.played++;stats.wins+=+round.win;stats.downs+=round.p.kills;stats.assists+=round.p.assists;stats.deaths+=round.p.deaths;stats.seconds+=Math.round(round.time);
 }
 sync()
 // Leave the last rendered frame intact. The simulation and scoring have
 // already stopped, including when the final elimination ends a replay.
 const match=round,banner=$('verdict')
 // The scope and reticle are painted on the HUD over the last world frame.
 for(const id of ['mobile','notice','telemetry','matchBar'])$(id).hidden=true
 banner.dataset.result=round.draw?'draw':round.win?'victory':'loss'
 banner.querySelector('strong').textContent=round.draw?'平局':round.win?'胜利':'失败'
 banner.querySelector('span').textContent=round.rules.title+'　·　'+(round.format?
  round.scores[round.team]+'　—　'+round.scores[1-round.team]:sideName(round))
 banner.hidden=false
 setTimeout(()=>{
  if(mode!=='end'||round!==match)return
  banner.hidden=true
  show('end')
 },3000)
}
function roundEvent(k,e){
 view?.event(k,e,round);hud.event(k,e,round);sfx.event(k,e,round);
 if(k==='set'){clearInput(k);$('notice').hidden=true}
 if(k==='roundStart')note('第 '+round.set+' 回合　·　'+sideName(round)+(round.set===7?'　·　已换边':''),2300)
 if(k==='deploy'&&!watching)redeploy.enter(round)
 if(k==='fireMode')shownKit=null
 if(k==='pickup')note(kits[e.id].name+(e.rounds?'　备弹 +'+e.rounds:'　已拾取'),1050)
 if(k==='laser'){shownKit=null;note(e.on?'激光已开启':'激光已关闭',850)}
 if(k==='transfer')note(e.id+' 区炸弹已安装',1800)
 if(k==='bombDrop'&&round.attack===round.team)note('炸弹掉落，跟随金色箱标拾取',1750)
 if(k==='bombPickup'&&round.attack===round.team)note((e.a===round.p?'你':e.a.name)+'已拾取炸弹',1600)
 if(k==='end')finish()
 if(k==='death'||k==='respawn'){
  clearInput(k)
  if(!watching){
   if(k==='death'){
    $('mobile').hidden=true;$('notice').hidden=true
   }else{
    redeploy.leave();$('mobile').hidden=!touch
    Object.assign(cfg,loadout(round),{mods:{...round.mods}});sync()
   }
  }
 }
}
function renewCanvas(){
 const swap=canvas.cloneNode(false);canvas.replaceWith(swap);canvas=swap
}
async function play(source=null){
 if(starting||mode==='fight')return;
 notice.dismiss()
 closeGallery?.();closeGallery=null;
 watching=null;recording=null;position=0;pace=new Pace();$('observe').hidden=true
 redeploy.leave();sfx.clear();starting=true;mode='start';hide();clearInput();hud.reset();sfx.music('loading');sfx.init();scoreStatus();lobby.hidden=true;field.hidden=false;$('mobile').hidden=!touch;
 const settings=source?.cfg||cfg,match=formats[settings.format]
 $('loadingMeta').textContent=match.title+'　 /　'+match.size+' VS '+match.size+'　 /　'+(settings.format===1||settings.format===3?['蓝队','红队']:teams)[settings.team]
 $('loadingGoal').textContent=match.detail
 loadStage.textContent='正在准备港区'
 $('loading').hidden=false;$('notice').hidden=true;if(!source)lock();
 try{
  await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)));
  let progress=loadStage.textContent,reconnect=0
  const refresh=()=>{loadStage.textContent=reconnect?'正在重连　'+reconnect+' / 2':progress}
  const stop=watchModules(n=>{reconnect=n;refresh()})
  let active=true
  const {Display,Round,art}=await battlefield((pending,n,retryFile,kb)=>{
   if(!active)return
   const amount=kb?'　'+(kb/1024).toFixed(2)+' MB':''
   const status=pending.length?(n-pending.length)+' / '+n+'　'+pending.join(' · ')+amount:'正在准备画面'
   progress=retryFile?'正在重试 '+retryFile+'　·　'+status:status
   refresh()
  }).finally(()=>{active=false;stop()})
  if(source)watching=source
  else recording=new Tape({...cfg,seed:Math.floor(Math.random()*4294967296)})
  round=new Round({...cfg,...(watching||recording).cfg},roundEvent);round.replaying=!!watching
  $('mobile').hidden=!touch||!!watching
  $('observe').hidden=!watching
  let painted=false
  if(!view){
   let context=null;
   try{context=canvas.getContext('webgl2',{antialias:cfg.quality!==0,powerPreference:'high-performance',alpha:false})}catch{}
   try{view=new Display(canvas,context,art,round,cfg);view.draw(round,0);painted=true}
   catch(e){
    if(!context)throw e;
    renewCanvas();view=new Display(canvas,null,art,round,cfg)
   }
  }else view.reset();
  if(!painted)view.draw(round,0)
  $('telemetry').hidden=true;$('telemetry').textContent=''
  hud.draw(round,view,16,cfg);
  if(!navigator.connection?.saveData)surfaceQueue=refineField(round.visualKit)
  last=performance.now();clock=0;mode='fight';sfx.ambient(true);sfx.event('respawn',{},round);
  if(document.hidden){pause();return}
  loop.start(view.soft)
  if(view.soft&&!toldSoft){
   toldSoft=true
   note('当前使用 CPU 渲染，启用浏览器硬件加速可改善帧率',3400)
  }else if(!watching&&!touch&&!document.pointerLockElement)note('点击画面锁定鼠标，也可用方向键转动视角',3400)
 }catch(e){
  console.error(e);leave()
  const file=e.message?.match(/(?:mesh:|资源不可用 )([a-z0-9-]+)/i)?.[1]
  if(e.transport||e.cause?.transport){
   // A blocked dependency may stay in the browser module map. A user
   // gesture opens a fresh document without launching or locking the view.
   const retry=document.createElement('button')
   retry.textContent='重新连接'
   retry.addEventListener('click',()=>location.reload())
   notice.offer('战场连接中断',retry)
  }
  else note(file?'模型 '+file+' 加载失败，请重试':'战场准备中断，请刷新后重试',5000)
 }finally{starting=false;$('loading').hidden=true}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||b.dataset.key)return;
 const act=b.dataset.do
 if(act==='musicNext'){
  cfg.music=cfg.music||cfg.previousMusic||60;cfg.mute=false;if(!cfg.volume)cfg.volume=68
  unlockMusic();sync();sfx.score?.next();scoreStatus();return
 }
 if(act==='music'){
  const initial=!sfx.score,playing=sfx.score?.playing||sfx.score?.loading||sfx.score?.stream?.waiting
  if(playing){cfg.previousMusic=cfg.music;cfg.music=0}
  else{cfg.music=cfg.music||cfg.previousMusic||60;cfg.mute=false;if(!cfg.volume)cfg.volume=68}
  unlockMusic();sync();if(!initial&&!playing)sfx.score?.play();scoreStatus();return
 }
 if(b.dataset.pose){sampleMark.reset();cancelAnimationFrame(demoFrame);$('feedbackDemo').hidden=true;return}
 if(b.dataset.sample){
  const mode=b.dataset.sample
  const detail=['down','hit'].includes(mode)?showConfirmation(mode==='down'):null
  if(!detail){sampleMark.reset();cancelAnimationFrame(demoFrame);$('feedbackDemo').hidden=true}
  if(['hit','down'].includes(mode)&&!cfg.feedback)return note('命中与击杀提示音已关闭，可在游戏设置中调整')
  for(const x of page.querySelectorAll('[data-sample]'))x.classList.remove('playing')
  sfx.audition(featured,mode,detail,customize(featured,cfg.mods[featured])).then(status=>{
   if(!b.isConnected||status==='cancelled')return
   if(status==='muted')return note('当前已静音，可在右上角打开声音')
   if(status==='unavailable')return note('音频尚未就绪，请重新试听')
   b.classList.add('playing')
   clearTimeout(b.stopping)
   b.stopping=setTimeout(()=>b.classList.remove('playing'),(mode==='fire'||mode==='room'||mode==='far')?(kits[featured].scope?1740:1100):mode==='hit'?320:640)
  })
  return
 }
 if(act==='play')sfx.music('loading')
 sfx.init();if(act!=='sound')sfx.ui();
 if(b.dataset.config){
  if(['fps','quality'].includes(b.dataset.config)&&Number(b.dataset.val)!==cfg[b.dataset.config])pace=new Pace()
  cfg[b.dataset.config]=Number(b.dataset.val);if(!cfg.fps)view?.diagnostics?.clear();sync();
  if(b.parentNode===$('formats')){if(e.detail)b.blur()}
  else for(const node of b.parentNode.children){node.classList.toggle('on',node===b);node.setAttribute('aria-pressed',String(node===b))}
  if(dialog==='match'&&b.dataset.config==='format')show('match')
  if(dialog==='brief')briefMap()
  return
 }
 if(act==='play')play();
 else if(act==='again'&&(watching||previous))play(watching||previous)
 else if(act==='stopWatch')pause()
 else if(act==='close')close();
 else if(act==='full')full();
 else if(act==='sound'){if(!cfg.volume){cfg.volume=68;cfg.mute=false}else cfg.mute=!cfg.mute;sync();sfx.ui();note(cfg.mute?'声音已关闭':'声音已开启')}
 else if(act==='resume')resume();
 else if(act==='leave')leave();
 else if(['home','record','armory','inspect'].includes(act))visit(act);
 else if(act==='compare'){compared[groupIndex(featured)]=null;visit('armory',featured)}
 else if(act?.startsWith('kit')){
  const id=Number(act.slice(3)),slot=groupIndex(id)
  if(slot<0)return
  const prior=equipped(cfg)[slot]
  if(prior!==id)compared[slot]=prior
  choose(cfg,id);sync();visit('armory',id)
 }
 else if(act)show(act)
});
// Pause opens on pointerdown, even if another finger is on the stick.
// The same tap can dispatch its click onto the newly visible backdrop.
overlay.addEventListener('pointerdown',e=>{backdropDown=e.target===overlay})
overlay.addEventListener('pointercancel',()=>{backdropDown=false})
overlay.addEventListener('click',e=>{
 const dismiss=backdropDown&&e.target===overlay
 backdropDown=false
 if(dismiss)close()
})
$('dialogBody').addEventListener('input',e=>{
 const k=e.target.dataset.slider;if(!k)return;
 cfg[k]=Number(e.target.value);e.target.nextElementSibling.textContent=cfg[k];if(k==='volume')cfg.mute=false;sync()
});
document.addEventListener('pointerlockchange',()=>{
 const has=document.pointerLockElement===canvas,old=locked;locked=has;edgeTurn=0;
 if(has&&mode!=='fight'&&mode!=='start')return unlock()
 if(has)$('notice').hidden=true;
 if(!has&&old&&mode==='fight')pause()
});
document.addEventListener('pointerlockerror',()=>{retryLock=performance.now()+1200});
function look(dx,dy){
 if(mode!=='fight'||watching||round.p.hp<=0)return;
 const speed=(.00036+cfg.sens*.000041)/round.magnification;
 round.p.yaw+=clamp(dx,-280,280)*speed;round.p.pitch=clamp(round.p.pitch-clamp(dy,-240,240)*speed,-1.43,1.43)
}
document.addEventListener('mousemove',e=>{
 if(mode!=='fight'||watching||touch)return;
 if(waiting()){redeploy.move(e.movementX,e.movementY);return}
 edgeTurn=!locked&&e.clientX<10?-1:!locked&&e.clientX>innerWidth-10?1:0;
 if(locked||e.target===canvas&&Math.abs(e.movementX)<210&&Math.abs(e.movementY)<210)look(e.movementX,e.movementY)
});
function aim(){if(mode==='fight'&&!watching&&!round.pauseLeft&&round.p.hp>0&&!round.p.climb&&!round.reload&&!round.throwTime){if(round.gun.melee)return issue('inspect');round.aim=!round.aim;keys.ShiftLeft=keys.ShiftRight=keys.run=false}}
field.addEventListener('mousedown',e=>{
 if(mode!=='fight'||watching||touch)return;
 if(waiting()){if(locked&&e.button===0){e.preventDefault();redeploy.press()}return}
 e.preventDefault();
 if(!locked&&performance.now()>retryLock)lock();
 if(e.button===0){keys.fire=true;keys.tap=true}
 if(e.button===2){if(round.gun.melee)keys.inspectHold=true;aim()}
});
document.addEventListener('mouseup',e=>{if(e.button===0)keys.fire=false;if(e.button===2)keys.inspectHold=false});
field.addEventListener('wheel',e=>{
 if(mode!=='fight'||watching||redeploy.held)return
 e.preventDefault()
 if(!waiting()&&!round.swap&&e.deltaY)swapSlot(e.deltaY)
},{passive:false});
document.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('keydown',e=>{
 const k=e.code;if(e.metaKey||e.altKey||e.ctrlKey&&mode!=='fight')return;
 if(k==='Escape'){
  if(e.repeat)return;
  if(mode==='fight'){if(hud.map)hud.map=false;else pause()}
  else if(dialog)close();else if(mode==='home'&&!studio?.back())visit('home');
  return
 }
 if(mode!=='fight'){
  if(e.repeat)return;
  if(dialog){if(k==='KeyP'&&mode==='pause')resume();return}
  if(mode==='home'&&panel==='armory'){
   if(studio?.open){
    if(k==='KeyR')closeGallery?.reset?.()
    if(k==='KeyV')page.querySelector('[data-pose=aim]').click()
    return
   }
   if(k==='KeyF')closeGallery?.inspect?.(true)
   if(k==='KeyR')closeGallery?.cancelInspect?.()
  }
  if(k==='Enter'&&mode==='home'&&!e.target.matches('button,a'))play();
  if(k==='KeyH'&&mode==='home')show('help');
  return
 }
 if(k==='F8'){
  e.preventDefault()
  if(!e.repeat){cfg.fps=+!cfg.fps;pace=new Pace();if(!cfg.fps)view.diagnostics?.clear();sync()}
  return
 }
 if((k==='Tab'&&!redeploy.held)||k==='Space'||k.startsWith('Arrow')||e.ctrlKey&&/^(Control|Key[WASDQEZC])/.test(k))e.preventDefault();
 if(e.repeat)return;
 if(watching){
  if(k==='Space'){pause();return}
  if(!['KeyP','KeyH','Tab','KeyM'].includes(k))return
 }
 if(waiting()&&!['KeyP','KeyH'].includes(k)){
  if(!redeploy.held&&/^(Key[WASD]|ShiftLeft|ShiftRight|Arrow(Left|Right|Up|Down))$/.test(k))keys[k]=true
  if(!round.ready)return
  if(!redeploy.r&&(k==='Space'||k==='KeyB'||/^(Digit|Numpad)[1-3]$/.test(k)))redeploy.enter(round)
  if(k==='Enter'&&!e.target?.closest('button')){e.preventDefault();redeploy.confirm();return}
  if(k==='Space'){e.preventDefault();redeploy.toggle();return}
  if(k==='KeyB'){e.preventDefault();redeploy.editGun();return}
  if(!redeploy.held&&(k==='KeyQ'||k==='KeyE'))round.followAlly(k==='KeyQ'?-1:1)
  const digit=/^(?:Digit|Numpad)([1-3])$/.exec(k)
  if(digit){redeploy.editGun();redeploy.choose(cycleChoice(round.pending,+digit[1]-1));e.preventDefault()}
  return
 }
 if(/^(Digit|Numpad)[1-3]$/.test(k)){issue(hotKey[+k.at(-1)-1]);e.preventDefault();return}
 keys[k]=true;
 switch(k){
  case 'KeyP':pause();break;
  case 'KeyH':pause();show('help');break;
  case 'Digit5':case 'Numpad5':issue('launcher');break
  case 'KeyB':issue('fireMode');break;
  case 'KeyF':issue('inspect');break;
  case 'KeyL':issue('laser');break;
  case 'Space':keys.jump=true;break;
  case 'KeyR':issue('load');break;
  case 'KeyG':issue('toss');break;
  case 'KeyV':issue('ride');break;
  case 'KeyX':issue('pickup');break;
  case 'KeyC':keys.crouchTap=true;break;
  case 'ControlLeft':case 'ControlRight':keys.proneTap=true;break;
  case 'Tab':hud.scores=true;break;
  case 'KeyM':hud.map=!hud.map;break;
 }
});
window.addEventListener('keyup',e=>{keys[e.code]=false;if(e.code==='KeyF'&&mode==='home'&&panel==='armory')closeGallery?.inspect?.(false);if(e.code==='Tab')hud.scores=false});
window.addEventListener('blur',()=>{if(mode==='fight')pause();else closeGallery?.inspect?.(false)});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){pause();sfx.music('hidden')}
 else if(sfx.ctx)unlockMusic()
});
const mobile=$('mobile'),stick=$('stick'),belt=$('touchBelt')
let shownKit
function updateBelt(){
 const slot=round.p.ride?0:round.launcher?5:round.number
 const flat=!!round.p.flat,prone=mobile.querySelector('[data-key="prone"]')
 if(prone.getAttribute('aria-pressed')!==String(flat)){
  prone.textContent=flat?'起身':'卧倒'
  prone.setAttribute('aria-pressed',String(flat))
 }
 prone.hidden=!!round.p.ride
 mobile.querySelector('[data-key="pickup"]').hidden=!round.nearbyDrop()
 if(mobile.dataset.slot===String(slot)&&shownKit===round.items)return
 mobile.dataset.slot=String(slot)
 shownKit=round.items
 const laser=mobile.querySelector('[data-key="laser"]')
 laser.hidden=!round.gun.laser
 laser.setAttribute('aria-pressed',!!round.laserOn)
 const trigger=mobile.querySelector('[data-key="fireMode"]')
 trigger.hidden=!round.canSelectFire;trigger.textContent=round.isSingle?'单发':'连发'
 trigger.style.left='calc(3% + var(--gap)*'+(laser.hidden?2:3)+')'
 const melee=!!round.gun.melee
 const check=mobile.querySelector('[data-key="inspect"]')
 check.hidden=melee||!!round.p.ride||round.launcher
 const launcher=mobile.querySelector('[data-key="launcher"]')
 launcher.hidden=!!round.format||!!round.p.ride
 launcher.textContent=round.launcher?'收起':'RPG'
 mobile.querySelector('[data-key="frag"]').hidden=round.launcher
 check.style.left=laser.hidden?'calc(3% + var(--gap))':'calc(3% + var(--gap)*2)'
 mobile.querySelector('[data-key="aim"]').textContent=melee?'检视':'瞄'
 mobile.querySelector('[data-key="reload"]').hidden=melee||round.launcher
 mobile.querySelector('[data-key="fire"]').textContent=melee?'挥击':'开火'
 belt.hidden=!!round.p.ride
 belt.innerHTML=round.slotOrder.map((index,i)=>{
  const id=round.items[index]
  return '<button data-key="'+hotKey[i]+'" aria-label="'+kits[id].name+'" aria-pressed="'+(slot===i+1)+'">'+silhouette(id)+slotShort[i]+'</button>'
 }).join('')
}
function moveStick(e){
 const rect=stick.getBoundingClientRect(),a=(e.clientX-rect.left-rect.width/2)/48,b=(e.clientY-rect.top-rect.height/2)/48,l=Math.max(1,Math.hypot(a,b));
 keys.forward=-b/l;keys.right=a/l;keys.run=-b>1.06;stick.firstChild.style.transform='translate('+36*a/l+'px,'+36*b/l+'px)'
}
const touches=new Map();
mobile.addEventListener('pointerdown',e=>{
 if(mode!=='fight')return;
 e.preventDefault();mobile.setPointerCapture(e.pointerId);
 const k=e.target.closest('button')?.dataset.key||(e.target.closest('#stick')?'stick':'look');
 touches.set(e.pointerId,{k,x:e.clientX,y:e.clientY});
 if(k==='stick')moveStick(e);
 if(k==='crouch')keys.crouchTap=keys.KeyC=true
 if(k==='prone')keys.proneTap=true
 if(k==='KeyQ'||k==='KeyE')keys[k]=true
 if(k==='inspect'||k==='aim'&&round.gun.melee){keys.inspectHold=true;issue('inspect')}
 else if(k==='aim')aim()
 if(k==='jump')keys.jump=true;if(k==='fire')keys.tap=keys.fire=true;
 if(hotKey.includes(k))issue(k)
 if(k==='laser'||k==='fireMode'||k==='launcher'||k==='pickup')issue(k)
 if(k==='frag'){keys.KeyG=true;issue('toss')}
 if(k==='slot')swapSlot();if(k==='reload')issue('load');if(k==='ride')issue('ride');if(k==='pause')pause()
});
mobile.addEventListener('pointermove',e=>{
 const a=touches.get(e.pointerId);if(!a||mode!=='fight')return;
 if(a.k==='stick')moveStick(e);
 if(['look','fire','KeyE','KeyQ','crouch'].includes(a.k)){look((e.clientX-a.x)*2.5,(e.clientY-a.y)*2.5);a.x=e.clientX;a.y=e.clientY}
});
for(const name of ['pointerup','pointercancel','lostpointercapture'])mobile.addEventListener(name,e=>{
 const a=touches.get(e.pointerId);if(!a)return;
 if(a.k==='stick'){keys.right=keys.forward=0;keys.run=false;stick.firstChild.style.transform='none'}
 touches.delete(e.pointerId)
 if([...touches.values()].some(t=>t.k===a.k))return
 if(a.k==='fire')keys.fire=false
 if(a.k==='frag')keys.KeyG=false
 if(a.k==='inspect'||a.k==='aim')keys.inspectHold=false
 if(a.k==='crouch')keys.KeyC=false
 if(a.k==='KeyQ'||a.k==='KeyE')keys[a.k]=false
});
function frame(t,fallback){
 if(mode!=='fight')return;
 const frameMS=Math.max(1,t-last),ms=Math.min(frameMS,188);last=t;clock+=ms*.001;
 const start=cfg.fps?performance.now():0
 if(cfg.fps)pace.observe(frameMS,fallback)
 if(edgeTurn&&!locked)look(edgeTurn*ms*.97,0);
 const step=1/60;
 while(clock>=step&&mode==='fight'){
  const held=keys.fire;if(keys.tap)keys.fire=true;
  if(watching){
   if(position>=watching.frames.length){finish();return}
   round.update(step,watching.read(round,position++))
  }
  else{
   const current=redeploy.held?{editLoadout:true}:keys
   if(recording)recording.capture(round,current)
   round.update(step,current)
   if(current===keys){keys.tap=keys.crouchTap=keys.proneTap=keys.jump=false;keys.fire=held}
  }
  clock-=step
 }
 if(mode!=='fight')return;
 const simulated=cfg.fps?performance.now():0
 if(cfg.fps)view.diagnostics?.begin(true)
 try{view.draw(round,ms*.001)}finally{if(cfg.fps)view.diagnostics?.end()}
 const overlayPerf=$('telemetry')
 overlayPerf.hidden=!cfg.fps
 if(cfg.fps&&(!overlayPerf.textContent||pace.n===2||pace.n%12===0)){
  const d=view.diagnostics,gpu=d?.gpuMs??-1,detail=pace.report()||{fps:"–",p95:"–"}
  overlayPerf.textContent=[view.soft?'CPU 软件渲染':(d?.device||'WebGL 2'),detail.fps+' FPS    P95 '+detail.p95+' ms    '+Math.round(innerWidth*view.scale)+' × '+Math.round(innerHeight*view.scale)+'   '+Math.round(100*view.scale)+'%','模拟 / 场景 / UI  '+pace.detail,'GPU  '+(gpu<0?'无计时数据':gpu.toFixed(2)+' ms')+(view.gl.info?'   draw '+view.drawCount+'    △ '+Math.round(view.triangles/1000)+'k':'')].join('\n')
 }
 const drawn=cfg.fps?performance.now():0
 if(touch&&!mobile.hidden)updateBelt()
 if(waiting())redeploy.update(round)
 hud.draw(round,view,frameMS,cfg);view.adapt(frameMS);sfx.step(round)
 if(cfg.fps)pace.cost(start,simulated,drawn,performance.now())
}

function route(){
 if(mode!=='home'||dialog)return
 if(location.hash==='#export'||location.hash==='#career')visit('record')
 else if(location.hash==='#models')visit('inspect')
 else if(location.hash==='#rime')visit('inspect',3+galleryItems.indexOf(5))
 else if(location.hash==='#butterfly'||location.hash==='#claw')visit('inspect',3+galleryItems.indexOf(location.hash==='#butterfly'?10:11))
 else if(Object.hasOwn(armoryLinks,location.hash))visit('armory',armoryLinks[location.hash])
 else if(location.hash==='#armory')visit('armory')
 else visit('home')
}
$('startup').hidden=true
lobby.removeAttribute('inert')
route()
window.dispatchEvent(new Event('carrick:ready'))
if(!compact)refineCover()
// Optional warm-up must not monopolize the connection during a song.
// The Play button always starts the foreground load immediately.
function warmField(){
 if(mode!=='home'||panel!=='home'||document.hidden||navigator.connection?.saveData)return
 const score=sfx.score
 if(score?.loading||score?.stream&&!score.stream.complete||compact&&score?.playing){
  setTimeout(warmField,1500)
  return
 }
 battlefield().then(refineCover).catch(error=>console.warn('Battle preload deferred',error))
}
setTimeout(warmField,compact?4000:650)
window.addEventListener('hashchange',route)
