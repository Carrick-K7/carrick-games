import {referenceFor} from './parking-guide.js'
import {entryPose,garages} from './sg-garages.js'
import {parkingBeacon,parkingLots,assess,slot,pose,bayWidth,bayLength} from './parking.js'
const $=id=>document.getElementById(id)
const distance=d=>d<1000?Math.round(d)+' m':(d/1000).toFixed(1)+' km'
const css=`
.mapActions{margin-left:auto;display:flex;gap:7px;align-items:center}
.mapActions button{background:#b6d3ed16;border:1px solid #e6f8ff25;color:#edf9ff;border-radius:9px;font-size:14px;padding:8px 13px;min-height:34px;line-height:1.15}
.mapActions #openLots{color:#cefb7c}
.mapActions button:hover,#lots button:hover{background:#354e5c}
#mapActions+button{margin-left:10px;flex-shrink:0}
#lots{width:min(450px,94vw);max-height:92dvh;background:#10202b;color:#f4f9fb;border:1px solid #c6d6f337;box-shadow:0 30px 80px #08111cab;border-radius:22px;padding:25px;box-sizing:border-box;text-align:left;font-size:15px;overflow:auto;touch-action:pan-y;overscroll-behavior:contain}
#lots .bearing{display:grid;grid-template-columns:1fr 1fr;gap:5px;background:#0b1922;padding:4px;border-radius:13px;margin-top:14px}
#lots .bearing button{font-size:14px;padding:8px;background:none;color:#b4c7d4}
#lots .bearing [aria-pressed=true]{color:#d1ff82;background:#2a414c;box-shadow:inset 0 0 0 1px #789f8199}
#lots::backdrop{background:#06111b88;backdrop-filter:blur(7px)}
#lots .topLine{display:flex;gap:12px;align-items:center;font-size:22px;margin-bottom:22px}
#lots .topLine b{flex:1}#lots .topLine i{font:bold 24px/34px Arial;width:34px;text-align:center;background:#1366b9;border:2px solid #f0f5fc;border-radius:7px}
#lots button,#parkHint{color:inherit;background:#233643;display:flex;align-items:center;justify-content:center;line-height:1.35;border:0;padding:12px;border-radius:11px;cursor:pointer;min-height:42px;font:inherit}
#lots #lotsClose{font:22px Arial;min-height:34px;width:34px;height:34px;border-radius:50%}
#lots label,#lots .sub{display:block;color:#abc1ce;font-size:13px;margin:0 0 9px;line-height:1.55}
#lotList{color-scheme:dark;background:#081721;color:#fff;font:inherit;font-weight:600;border:1px solid #ffffff27;padding:12px;width:100%;border-radius:10px;margin-bottom:17px;cursor:pointer}
#lots #bays,#lots .buttons{display:grid;grid-template-columns:repeat(3,1fr);gap:9px}
#lots #bays button{height:77px;flex-direction:column;gap:5px;font:600 20px Arial;border:1px solid #cadfef25}
#lots #bays small{font:12px sans-serif;color:#b9cdd9}
#lots #bays [aria-pressed=true]{color:#ceff75;background:#c1ff6413;border:1px solid #bbee62}
#lots .buttons{grid-template-columns:1fr 1fr}#lots #parkNow{background:#cafa72;color:#112416;font-weight:700}
#lots #parkNow:hover{background:#dbff99}#lots button:disabled{opacity:.45;cursor:default}
#lots #lotGuide{font-size:14px;line-height:1.7;margin:18px 0;color:#d9e7ee}
#lots .location{margin:-6px 0 16px;padding:10px 12px;border:1px solid #84bfd22b;border-radius:12px;background:#0b1922;font-size:13px;line-height:1.5}
#lots .location summary{cursor:pointer;color:#cee6ed}
#lots .location div{margin:7px 0 2px;color:#a7c3ce;white-space:pre-line;overflow-wrap:anywhere}
#lots #parkGate{width:100%;background:#233e4e;color:#dcf7ff;margin-bottom:9px}
#lots #parkGate[hidden]{display:none}
#lots .sub{margin:14px 0 0;text-align:center;font-size:12px}
#parkHint{position:fixed;z-index:5;top:clamp(76px,12vh,122px);left:50%;transform:translateX(-50%);color:white;box-shadow:0 10px 28px #06182240;background:#081923ec;gap:12px;font-size:14px;text-align:left;padding:9px 16px;max-width:94vw;width:max-content;pointer-events:auto;border:1px solid #d4f6ff29}
#parkHint strong{color:#cbf875;display:block;font-size:15px;margin-bottom:4px}#parkHint small{color:#d8e9ed;font-size:13px}
#parkHint canvas{width:94px;height:105px;position:static;pointer-events:none;border-radius:7px}
body.clean #parkHint,body.hide #parkHint{display:none}
@media(max-width:640px){.mapActions{gap:4px}.mapActions button{padding:6px;font-size:12px}#mapActions+button{margin-left:1px}#panel .bar:has(#mapActions:not([hidden])){gap:4px}#panel .bar:has(#mapActions:not([hidden])) h2{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1;font-size:16px}#lots{padding:17px}#parkHint{gap:8px;padding:7px 10px}#parkHint canvas{width:72px;height:81px}#parkHint small{font-size:12px}}
@media(max-height:545px){#parkHint{left:12px;transform:none;top:67px;gap:7px;padding:5px 8px}#parkHint canvas{width:64px;height:72px}#parkHint small{font-size:12px}#lots{padding:14px}#lots .topLine,#lots #lotList{margin-bottom:8px}#lots #bays button{height:54px}#lots #lotGuide{margin:7px 0}}
`
function diagram(canvas,q,car,size){
 const g=canvas.getContext('2d')
 g.setTransform(1,0,0,1,0,0);g.fillStyle='#172f3c';g.fillRect(0,0,188,210)
 g.translate(94,51);g.scale(13.2,13.2);g.lineWidth=.125
 for(let i=1;i<=3;i++){
  const x=(i-2)*bayWidth
  const target=car.parkingAim===slot(q.lot,i)||!car.parkingAim&&q.bay===i
  g.strokeStyle=target?'#d1ff85':'#89a1aa';g.fillStyle=target?'#c7ff801c':'#091d29'
  g.fillRect(x-bayWidth/2,-bayLength/2,bayWidth,bayLength)
  g.strokeRect(x-bayWidth/2,-bayLength/2,bayWidth,bayLength)
  g.fillStyle=target?'#d1ff85':'#c7dade';g.font='bold .85px Arial';g.textAlign='center';g.fillText('0'+i,x,4.28)
 }
 g.translate(q.dx,q.dz);g.rotate(car.h-q.lot.h)
 g.fillStyle=q.fits?'#c4fb64':'#f7fbff';g.beginPath();g.roundRect(-size.W,-size.L,2*size.W,2*size.L,.27);g.fill()
 g.fillStyle='#224050';g.fillRect(-size.W*.82,-size.L*.57,size.W*1.64,size.L*.92)
 g.fillStyle='#fff';g.beginPath();g.moveTo(0,-size.L*.5);g.lineTo(.45,.12);g.lineTo(-.45,.12);g.fill()
}
export function mountParking(city,api){
 const style=document.createElement('style');style.textContent=css;document.head.append(style)
 const dlg=document.createElement('dialog'),hint=document.createElement('button')
 dlg.id='lots';dlg.setAttribute('aria-label','停车场')
 dlg.innerHTML='<div class="topLine"><i>P</i><b>停车场</b><button id="lotsClose" aria-label="关闭停车场">×</button></div><label for="lotList">选择停车场 · 按直线距离排列</label><select id="lotList"></select><details class="location"><summary id="lotSummary"></summary><div id="lotInfo"></div></details><label id="bayLabel">选择车位</label><div id="bays" role="group" aria-labelledby="bayLabel"></div><div class="bearing" role="group" aria-label="入位方向"><button id="reverseIn" aria-pressed="true">倒车入位</button><button id="frontIn" aria-pressed="false">车头入位</button></div><div id="lotGuide"></div><button id="parkGate" hidden>从闸口驶入</button><div class="buttons"><button id="parkManual">手动泊车</button><button id="parkNow">一键停放</button></div><div class="sub">模拟车位 · 仅限小客车与空载出租车</div>'
 hint.id='parkHint';hint.hidden=true
 hint.innerHTML='<canvas width="188" height="210" aria-label="泊车俯视图"></canvas><span><strong></strong><small></small></span>'
 document.body.append(dlg,hint)
 const list=$('lotList'),guide=$('lotGuide')
 let chosen=2,noseIn=false
 const selected=()=>parkingLots(city).find(l=>l.id===list.value)
 function pick(n){
  chosen=n
  const blocked=api.blocked()
  $('parkNow').disabled=$('parkManual').disabled=!!blocked
  const lot=selected(),ref=referenceFor(lot)
  $('parkGate').hidden=!lot.level&&!lot.approach
  $('parkGate').disabled=!!blocked
  if(lot.approach)$('parkGate').textContent='从入口驶入　·　限高 '+ref.height+' m'
  else if(lot.level){
   const g=garages[lot.source]
   $('parkGate').textContent='从闸口驶入　·　'+lot.level+'　'+(ref.height?'':'模拟')+'限高 '+g.clearance+' m'
  }
  $('lotSummary').textContent=(lot.level||(lot.approach?'模拟一层':'模拟地面场'))+' · '+(ref.height?'限高 '+ref.height+' 米':'现实净高待核')+'　查看依据'
  const gap=!lot.level&&ref.gap!=null?'与地图参照点相距约 '+ref.gap+' 米。':''
  $('lotInfo').textContent=[ref.name+'　'+ref.reviewed,ref.entry,ref.rule,gap+'游戏车位和通行均为模拟，不代表实际空位。'].join('\n')
  $('reverseIn').setAttribute('aria-pressed',!noseIn)
  $('frontIn').setAttribute('aria-pressed',noseIn)
  guide.textContent=blocked||'手动泊车从车位前开始。'+(noseIn?'按 W 前进':'降至 R 挡，按 W 倒车')+'，按 S 制动。四角入线并停稳后自动驻车。'
  for(let i=1;i<=3;i++){
   const b=$('bays').children[i-1]
   b.setAttribute('aria-pressed',n===i)
   b.lastChild.textContent=api.car().parked===slot(lot,i)?'我的车':'可停放'
  }
 }
 for(let i=1;i<=3;i++){
  const b=document.createElement('button');b.innerHTML='0'+i+'<small></small>';b.onclick=()=>pick(i);$('bays').append(b)
 }
 $('frontIn').onclick=()=>{noseIn=true;pick(chosen)}
 $('reverseIn').onclick=()=>{noseIn=false;pick(chosen)}
 list.onchange=()=>pick(2)
 function open(id){
  if(dlg.open)return
  api.stop()
  const p=api.player(),dist=t=>Math.hypot(p.x-t.x,p.z-t.z)
  list.replaceChildren(...parkingLots(city).slice().sort((a,b)=>dist(a)-dist(b)).map(t=>new Option(t.name+'　'+distance(dist(t)),t.id)))
  const active=api.car().parked||api.car().parkingAim
  if(id||active)list.value=id||active.split('-')[0]
  pick(active?.startsWith(list.value+'-')?Number(active.at(-1)):2)
  dlg.showModal()
 }
 function choose(manual){
  if(api.blocked())return
  const lot=selected(),code=slot(lot,chosen)
  dlg.close()
  api.move({...pose(lot,chosen,manual,noseIn),parked:manual?null:code,parkingAim:manual?code:null,released:false,parkTime:0},manual)
  update()
 }
 $('parkGate').onclick=()=>{
  const lot=selected(),code=slot(lot,chosen)
  if(api.blocked()||!lot.level&&!lot.approach)return
  dlg.close()
  const start=lot.approach||entryPose(lot,code)
  api.move({...start,parked:null,parkingAim:code,released:false,parkTime:0},false)
  api.toast(lot.approach?'从绿色 IN 驶入，左转找 '+code:'靠左排队，在闸杆前停稳。抬杆后驶向 '+lot.level+' '+code)
  update()
 }
 function action(){
  const c=api.car()
  if(c.parked&&api.driving()){
   c.parked=null;c.released=true;api.stop();api.resume();api.save();api.toast('已解除驻车');update();return
  }
  if(c.parked){api.board();return}
  open()
 }
 function update(){
  const car=api.car(),size=api.size(),q=assess(city,car,size)
  const beacon=!api.driving()&&parkingBeacon(city,car,api.player())
  hint.hidden=!beacon&&(!q||!!api.blocked()||!api.driving()||!!car.released)
  if(hint.hidden)return
  const title=hint.querySelector('strong'),info=hint.querySelector('small'),screen=hint.querySelector('canvas')
  if(beacon){
   screen.hidden=true
   const {arrow,metres,code,name,level}=beacon
   const label=beacon.via?arrow+'　'+beacon.via:metres==null?name:metres<3?'车辆就在身边':arrow+'　直线 '+distance(metres)
   const head='我的车 · '+level+' '+code,sub=label+(car.garage?'　·　靠近按 F':'　·　K 返回车内')
   if(title.textContent!==head)title.textContent=head
   if(info.textContent!==sub)info.textContent=sub
   return
  }
  screen.hidden=!!car.parked
  title.textContent=(car.parked?'已驻车 · ':q.fits?'已入位 · ':'泊车 · ')+q.code
  if(car.parked){info.textContent='K 驶离　·　F 下车';return}
  diagram(screen,q,car,size)
  const adjust=q.slope>=.075?'请驶离斜坡':q.angle>12?'请回正车身':q.side<.04?'车身压线':q.dz<0&&!q.fits?'请向出口挪车':'距中心 '+Math.abs(q.dz).toFixed(1)+' m'
  const [l,r]=q.clear.map(x=>Math.max(0,Math.round(x*100)))
  info.textContent=q.fits?(q.stopped?'保持停稳…':'左 '+l+' · 右 '+r+' cm　空格制动'):adjust+'　·　K 停车场'
 }
 $('lotsClose').onclick=()=>dlg.close()
 $('parkManual').onclick=()=>choose(true);$('parkNow').onclick=()=>choose(false)
 dlg.onclose=()=>{api.stop();api.resume();document.activeElement?.blur()}
 $('openLots').onclick=()=>open()
 document.addEventListener('lotselect',e=>open(e.detail))
 hint.onclick=action
 return {open,action,update,get visible(){return dlg.open}}
}
