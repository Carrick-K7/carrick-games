import {assignments} from './bus-fleet.js'
import {busEye,prepareBusModel,drawBusModel,updateBusSigns} from './bus-model.js'
import {routeByNo} from './network.js'
import {fleet,paintCar} from './motors.js'
import {eye,drawCab,updates} from './cabin.js'
import {rearPass,view} from './render.js'
import {C,S,PI,clamp,showCity} from './geo.js'
import {daylight,asClock,phaseName,shenzhen} from './journey.js'

const $=id=>document.getElementById(id),many=s=>[...document.querySelectorAll(s)]
const inputKeys=[
 ['驾驶',[
 ['油门 / 刹车','W','S'],['升挡 / 降挡','Shift','Ctrl'],['倒车','R 挡','W'],['左右转向','A','D'],['手刹','空格'],['转向灯','Q','E'],['鸣笛','J'],['踏板特写','O'],['泊车 / 驶离','K'],['车辆脱困','P']
 ]],
 ['通用',[
 ['地图','M'],['上下车','F'],['车辆预览','G'],['问界 / 特斯拉 / 雷克萨斯','1','2','3'],['出租车 / 公交 / 迈巴赫','4','5','6'],['暂停与设置','Esc','H'],['隐藏或显示界面','U'],['静音 / 音量','N','−','+']
 ]],
 ['视角',[
 ['切换视角','V','C'],['左右看','Z','B'],['视线回正','X'],['升降与复位座椅','PgUp','PgDn','Home'],['缩放视野','滚轮'],['驾驶环顾','中键拖动'],['步行环顾','左键拖动']
 ]],
 ['步行与营运',[
 ['移动 / 奔跑','WASD','Shift'],['进出商店或站台选线','E'],['出租车出车或停运','Y'],['接客或结算','T'],['公交前门 / 后门','[',']'],['公交双门','T'],['重播站名','R'],['驾驶位 / 车厢 / 车门','I']
 ]],
 ['鼠标驾驶',[
 ['油门 / 刹车','W','S'],['转向','左右移动鼠标'],['方向回正','移到画面中央']
 ]]
]
let pick=0,angle=2.42,shot=0,pan=0,active,choose,refreshPending=false,sceneMode=''
const angles=[2.42,PI/2,.69,PI,0,0]
const quick=[1,2,3,4,6,5]
const buses=[]
for(const [no,models] of Object.entries(assignments))for(const spec of models){
 if(!buses.some(b=>b.spec.code===spec.code))buses.push({no,spec})
}
let coach=buses[0]
const selected=()=>pick===5?coach.spec:fleet[pick]
function schedule(){
 if(refreshPending)return
 refreshPending=true
 requestAnimationFrame(()=>{refreshPending=false;if(sceneMode==='garage'&&!$('overlay').hidden)preview()})
}
// Project a contact shadow from the actual axle locations and body envelope.
// Rendering behind the transparent canvas keeps the four contact patches aligned while orbiting.
function studioFloor(canvas,m,cam){
 const g=canvas.getContext('2d'),[ex,ey,ez,h,p,,fov]=cam,w=canvas.width,height=canvas.height
 const fy=.5*height/Math.tan(fov/2)
 const point=(x,z)=>{
  const depth=(x-ex)*S(h)-(z-ez)*C(h),scale=fy/(depth*C(p)+ey*S(p))
  return [w*.5+((x-ex)*C(h)+(z-ez)*S(h))*scale,height*.5+(ey*C(p)-depth*S(p))*scale]
 }
 g.save();g.globalCompositeOperation='destination-over'
 function shadow(x,z,rx,rz,corner,alpha){
  g.fillStyle='rgba(11,20,29,'+alpha+')';g.beginPath()
  for(let j=0;j<48;j++){
   const u=S(j*PI/24),v=C(j*PI/24)
   const pt=point(x+rx*Math.sign(u)*Math.abs(u)**corner,z+rz*Math.sign(v)*Math.abs(v)**corner)
   if(j)g.lineTo(...pt);else g.moveTo(...pt)
  }
  g.closePath();g.fill()
 }
 for(let j=0;j<16;j++){
  const t=j/15
  shadow(0,0,m.W*(.72+t*.55),m.L*(.81+t*.27),.41,.093*(1-t*.88))
 }
 for(let x of [-m.track/2,m.track/2])for(let z of [m.front,m.rear]){
  for(let k=0;k<8;k++)shadow(x,z,m.rubber*(.45+.135*k),m.radius*(.43+.108*k),.84,.21-.022*k)
 }
 g.restore()
}
function preview(){
 const screen=$('spinCar'),m=selected(),inCar=shot===5
 const aspect=screen.clientWidth/Math.max(1,screen.clientHeight)
 if(aspect<.3||!view.width)return
 const w=Math.min(view.width,Math.floor(view.height*aspect),Math.round(screen.clientWidth*devicePixelRatio*1.5),1250)
 screen.width=w;screen.height=Math.round(w/aspect)
 const c={model:pick,h:0,x:0,z:0,v:0,steer:0,rpm:660,clock:active.clock,minutes:active.minutes}
 if(pick===5){
  c.bus={spec:m,front:0,rear:0}
  const route=routeByNo(coach.no),next=route.stops[1].name,end=route.stops.at(-1).name
  prepareBusModel(m,coach.no,end,next)
  updateBusSigns(c,coach.no,end,next,'手动',0,$('radar'),null)
 }
 if(inCar){
  c.x=active.x;c.z=active.z;c.h=active.h;c.elev=active.elev||0
  const cam=(c.bus?busEye:eye)(c,pan,.12,.96,0,aspect)
  if(c.bus)updateBusSigns(c,coach.no,routeByNo(coach.no).stops.at(-1).name,routeByNo(coach.no).stops[1].name,'手动',0,$('radar'),(q,r)=>showCity(q,r,true,151),0,pan)
  else updates(c,pan,0,0,$('radar'),$('street').textContent,(q,r)=>showCity(q,r,true,151),true)
  rearPass(cam,screen,()=>{showCity(cam,aspect,true,180);if(c.bus)drawBusModel(c,true);else drawCab(c)},false)
 }else{
  // Perspective stage: preserve wheelbase, roof height and model scale between cars.
  // Fit the body, tyre contact patches and roof in the canvas even at oblique angles.
  const fov=.396,sy=Math.abs(S(angle)),cy=Math.abs(C(angle))
  const reach=sy*(m.W-.09)+cy*(m.L-.12)
  const eyeY=c.bus?m.H+.61:2.01,top=m.H+.025
  let dist=c.bus?m.L+6.6:6.6,pitch=0
  for(let j=0;j<90;j++){
   const lower=Math.atan2(eyeY,dist-reach),upper=Math.atan2(eyeY-top,dist+reach*(c.bus?1:.65))
   pitch=(lower+upper)*.5
   let wide=0
   for(let sign of [-1,1]){
    const dz=dist-sy*m.W+sign*cy*(m.L-.13)
    wide=Math.max(wide,Math.abs(cy*m.W+sign*sy*(m.L-.13))/dz)
   }
   if(lower-upper<fov*.835&&wide<.91*aspect*Math.tan(fov/2))break
   dist*=1.026
  }
  const cam=[-dist*S(angle),eyeY,dist*C(angle),angle,pitch,0,fov,0]
  rearPass(cam,screen,()=>c.bus?drawBusModel(c,false,true):paintCar(c),false,true)
  studioFloor(screen,m,cam)
 }
}
function showCar(id,viewId=0){
 pick=id;shot=viewId;angle=angles[viewId];pan=.145
 const m=selected()
 $('carName').textContent=id===5?m.short:m.title
 $('carEdition').textContent=id===5?coach.no+' · '+m.edition:m.edition
 $('changeBus').hidden=id!==5
 $('busGarage').hidden=id===5
 if(id===5)$('busIdx').textContent=(buses.findIndex(b=>b.spec.code===m.code)+1)+' / '+buses.length
 $('carScene').classList.toggle('cockpit',shot===5)
 $('spinCar').setAttribute('aria-label',m.title+' · 拖动查看'+(shot===5?'内饰':'外观'))
 let specs=[['车长',m.dim[0]+' mm'],['轴距',m.dim[3]+' mm'],['车宽 / 车高',m.dim[1]+' / '+m.dim[2]+' mm'],[id===1?'零百 · 扣除起步':id===3?'零百 · 估算':'0 – 100 km/h',(m.zero||11.95)+' s']]
 if(id===5){
  specs[3]=['座位',m.seats+' 座']
  if(m.estimated||m.relative)specs=specs.map(([k,v],i)=>[k,i<3?'约 '+v:v])
 }
 $('facts').innerHTML=specs.map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')
 many('[data-angle]').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===shot)))
 refreshGarage(active);schedule()
}
export function refreshGarage(car){
 if(!active)return
 const current=car.bus?pick===5&&car.bus.spec.key===coach.spec.key:car.model===pick
 for(let [i,b] of [...$('choices').children].entries()){
  b.setAttribute('aria-pressed',String(pick===i));b.classList.toggle('here',car.bus?i===5:car.model===i)
 }
 $('carUse').hidden=!current
 $('pickCar').textContent=pick===5?'选择线路':current?'继续驾驶':'切换车辆'
}
function drivingOptions(options){
 for(let [id,name] of [['mouseSwitch','mouse'],['pedalSwitch','pedals']]){
  const b=$(id)
  const set=()=>{
   b.setAttribute('aria-checked',String(options[name]))
   if(name==='mouse'){
    $('sensitivity').disabled=!options.mouse
    $('mouseTip').textContent=options.mouse?'W 油门，S 刹车。横移鼠标转向，移至画面中央回正，中键拖动环顾。':'W 油门，S 刹车。A / D 转向，移动鼠标环顾。'
   }
  }
  set();b.onclick=()=>{options.change(name,!options[name]);set()}
 }
 const sens=$('sensitivity')
 sens.value=options.sensitivity;$('sensitivityValue').textContent=sens.value+'%'
 sens.oninput=()=>{options.change('sensitivity',Number(sens.value));$('sensitivityValue').textContent=sens.value+'%'}
 $('realSwitch').onclick=()=>options.change('minute',options.minute==null?shenzhen():null)
 $('timeScrub').oninput=e=>options.change('minute',Number(e.target.value))
 many('[data-hour]').forEach(b=>{b.onclick=()=>options.change('minute',Number(b.dataset.hour)*60)})
}
export function setupGarage(car,select,options,openLines){
 active=car;choose=select
 for(const m of [...fleet,{id:5,short:'深圳公交'}]){
  let b=document.createElement('button');b.className='modelChoice'
  b.innerHTML='<div><b>'+m.short+'</b><small>'+['纯电 · 六座','Plaid','行政版','比亚迪 e6','S 680 4MATIC','10 款车型'][m.id]+'</small></div><kbd>'+quick[m.id]+'</kbd>'
  b.onclick=()=>showCar(m.id,shot)
  $('choices').append(b)
 }
 $('pickCar').onclick=()=>pick===5?openLines('bus',coach):choose(pick)
 for(const b of many('[data-coach]'))b.onclick=()=>{
  const n=buses.findIndex(o=>o.spec.code===coach.spec.code)
  coach=buses[(n+Number(b.dataset.coach)+buses.length)%buses.length]
  showCar(5,shot)
 }
 const tabs=many('[data-tab]')
 for(const [i,b] of tabs.entries()){
  b.onclick=()=>showSettings(b.dataset.tab)
  b.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight'].includes(e.key))return
   e.preventDefault();e.stopPropagation()
   const target=tabs[(i+(e.key==='ArrowLeft'?3:1))%4]
   target.click();target.focus()
  }
 }
 for(let b of many('[data-angle]'))b.onclick=()=>showCar(pick,+b.dataset.angle)
 const canvas=$('spinCar')
 let pos
 function spin(d){
  if(shot===5)pan=clamp(pan+.006*d,-1.63,1.92)
  else{
   angle+=d*.009
   many('[data-angle]').forEach(b=>b.setAttribute('aria-pressed','false'))
  }
  schedule()
 }
 canvas.onpointerdown=e=>{if(e.button)return;canvas.setPointerCapture(e.pointerId);pos=e.clientX}
 canvas.onpointermove=e=>{if(!canvas.hasPointerCapture(e.pointerId))return;spin(e.clientX-pos);pos=e.clientX}
 canvas.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();spin(e.key==='ArrowLeft'?-18:18)}}
 window.addEventListener('resize',schedule)
 $('bindings').innerHTML=inputKeys.map(([title,b])=>'<section><h3>'+title+'</h3>'+b.map(([name,...keys])=>'<div><span>'+name+'</span>'+keys.map(k=>'<kbd>'+k+'</kbd>').join('')+'</div>').join('')+'</section>').join('')
 drivingOptions(options)
}
export function showSettings(which){
 sceneMode=which
 for(const b of many('[data-tab]')){
  const on=b.dataset.tab===which
  b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1
 }
 for(const p of many('[data-page]'))p.hidden=p.dataset.page!==which
 if(which==='garage'){
  if(active.bus)coach={no:active.bus.route.no,spec:active.bus.spec}
  showCar(active.bus?5:active.model)
  const opts=$('choices'),node=opts.children[pick]
  opts.scrollLeft=node.offsetLeft-(opts.clientWidth-node.offsetWidth)/2
 }
 $('pages').scrollTop=0
}
let painted=-1
export function updateTimeFace(minute,auto){
 const h=asClock(minute),m=daylight(minute)
 $('gameTime').textContent=h
 $('sun').querySelector('use').setAttribute('href','#i-'+['sun','sunset','moon'][m])
 $('timeScrub').value=minute;$('timeScrub').setAttribute('aria-valuetext',h)
 $('realSwitch').setAttribute('aria-checked',String(auto))
 $('realTime').textContent=auto?'北京时间 · UTC+8':'手动时间 · 按真实速度流逝'
 $('wallClock').textContent=h;$('sunPhase').textContent=phaseName(minute)
 for(let b of many('[data-hour]'))b.classList.toggle('selected',minute>=60*(+b.dataset.hour)&&minute<60*(+b.dataset.hour+1))
 if(minute===painted)return
 painted=minute
 const g=$('skyClock').getContext('2d'),t=minute/1440,w=1560,height=424
 const tone=m===0?['#175188','#70b6dc','#dadbcf']:m===2?['#091327','#24315c','#806285']:['#393c6b','#cc7a6c','#ffc77b']
 let sky=g.createLinearGradient(0,0,0,height);tone.forEach((v,i)=>sky.addColorStop(i/2,v));g.fillStyle=sky;g.fillRect(0,0,w,height)
 let x=550+910*t,y=75+206*(1-Math.abs(C(t*PI*2)))
 const shine=g.createRadialGradient(x,y,5,x,y,296)
 shine.addColorStop(0,m===2?'#bad8f94d':'#ffe38aab');shine.addColorStop(1,'#fcd9ae00')
 g.fillStyle=shine;g.fillRect(0,0,w,height)
 g.beginPath();g.arc(x,y,m===2?19:33,0,2*PI);g.fillStyle=m===2?'#dceafa':'#fff7d0';g.fill()
 for(let k=0;k<3;k++){
  g.beginPath();g.moveTo(0,height)
  for(let j=0;j<=w;j+=5)g.lineTo(j,320+36*k+39*S(j*.008+k)+12*S(j*.026)+5*C(j*.081))
  g.lineTo(w,height);g.fillStyle=['#233d5b40','#15375188','#182b4199'][k];g.fill()
 }
 for(let j=0;j<50;j++){
  const xl=j*33,top=338-43*C(j*23)-Math.max(0,65*S(j*47))
  g.fillStyle='#122437';g.fillRect(xl,top,31,425-top)
  for(let l=0;l<3;l++)for(let i=0;i<17;i++)if(C(l*3+j*72+i*741)>.36){
   g.fillStyle=m?'#f4d39a91':'#66869e85';g.fillRect(xl+4+8*l,top+8+i*10,5,4)
  }
 }
 // Twin business towers and the raised garden walkway.
 for(let [xl,top,ww] of [[1108,149,77],[1201,189,65],[1274,177,57],[1392,217,74],[946,225,82]]){
  g.fillStyle='#172a3e';g.fillRect(xl,top,ww,424-top)
  g.fillStyle='#294359';g.fillRect(xl+4,top+4,ww*.68,420-top)
  for(let i=0;i<32;i++){g.fillStyle=m&&S(i*19+xl)>.32?'#f5dda9bb':'#132338d6';g.fillRect(xl+5,top+7+i*10,ww-11,4)}
 }
 g.fillStyle='#122333';g.fillRect(847,326,703,16)
 for(let j=0;j<6;j++)g.fillRect(875+120*j,339,11,85)
}
