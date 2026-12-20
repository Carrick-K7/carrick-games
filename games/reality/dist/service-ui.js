import {gearLabel} from './driver.js'
import {S,C,PI,clamp} from './geo.js'
import {markets,routeByNo,platforms,routes,shopNearby} from './network.js'
import {shopLayout} from './shop-model.js'
import {busText} from './bus.js'
import {assignments,busFor,vehicleLabel} from './bus-fleet.js'
import {portraits} from './fleet-views.js'
const $=id=>document.getElementById(id),write=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text}
const fullName=r=>r.no==='高峰221'?'高峰专线221号':r.no==='高快32'?'高快巴士32号':r.no
let selected=null,point=0,from=null,coach=null
function showCoach(){
 const m=coach,r=selected,opts=assignments[r.no]
 write('assignedName',vehicleLabel(m))
 write('coachSpec',m.relative?'约 '+m.edition:m.edition)
 write('coachFinish',m.op+' · '+m.paint+(m.batch?' · '+m.batch:''))
 const img=$('busProfile')
 img.src=portraits[r.no+'-'+m.code]
 img.alt=vehicleLabel(m)+' · '+m.paint
 $('dutyBus').title=vehicleLabel(m)+'　'+(m.relative?'约 ':'')+m.dim.slice(0,3).join(' × ')+' mm　轴距'+(m.estimated?'约':' ')+m.dim[3]+' mm'
 const button=$('pickCoach')
 button.hidden=opts.length<2
 write('pickCoach','换车型　'+(opts.indexOf(m)+1)+'/'+opts.length)
}
export function services({bus,open,interact,doors,cam}){
 for(let id of ['busGarage','lineHead'])$(id).onclick=()=>open('bus')
 $('connection').onclick=()=>bus(routeByNo('M198'),0,false)
 $('bothDoors').onclick=()=>doors('both')
 $('frontDoor').onclick=()=>doors('front')
 $('rearDoor').onclick=()=>doors('rear')
 $('busCam').onclick=cam
 $('interact').onclick=$('exitShop').onclick=interact
 $('pickCoach').onclick=()=>{
  const choices=assignments[selected.no]
  coach=choices[(choices.indexOf(coach)+1)%choices.length]
  showCoach()
 }
 $('manualStart').onclick=()=>bus(selected,point,false,coach.code)
 $('reverseBus').onclick=()=>{
  selected=routeByNo(selected.no,1-selected.rev);point=0;from=null;linePicker()
 }

}
export function pickLine(c,platform=null,preferred=null){
 let b=c.bus
 from=platform?.name||(b&&b.dwell?b.route.stops[b.index].name:null)
 selected=platform?routeByNo(platform.lines[0][0],platform.lines[0][2]):b?.route||routes[0]
 coach=busFor(selected.no,b?.route.no===selected.no?b.spec.code:null)
 if(preferred){
  if(preferred.no!==selected.no){selected=routeByNo(preferred.no);from=null}
  coach=busFor(selected.no,preferred.spec.code)
 }
 point=Math.max(0,selected.stops.findIndex(o=>o.name===from))
 if(point===selected.stops.length-1){selected=routeByNo(selected.no,1-selected.rev);point=Math.max(0,selected.stops.findIndex(o=>o.name===from));if(point===selected.stops.length-1)point=0}
 linePicker()
}
function linePicker(){
 const r=selected,st=r.stops
 showCoach()
 $('lineList').replaceChildren()
 let last=''
 for(let route of routes.filter(q=>!q.rev)){
  if(last!==route.kind){
   let h=document.createElement('h4');h.textContent=route.kind;$('lineList').append(h);last=route.kind
  }
  let b=document.createElement('button'),q=routeByNo(route.no,r.rev)
  const find=o=>o.stops.findIndex((s,i)=>s.name===from&&i<o.stops.length-1)
  if(from&&find(q)<0&&find(routeByNo(q.no,1-q.rev))>=0)q=routeByNo(q.no,1-q.rev)
  let i=find(q)
  b.innerHTML='<b>'+fullName(route)+'</b><small>'+(route.no==='M568'?'历史区间':i>=0?'同站可乘':q.stops.length+' 站')+'</small>'
  b.classList.toggle('active',route.no===r.no)
  b.onclick=()=>{if(selected.no!==q.no)coach=busFor(q.no);selected=q;point=Math.max(0,i);linePicker()}
  $('lineList').append(b)
 }
 write('routeBadge',r.no)
 write('routeName',st[0].name+' → '+st.at(-1).name)
 const note=r.no==='M568'?'历史区间 · 现已调整为高峰专线 68 号':r.no==='M198'?'直达区间':['M288','M453','M505'].includes(r.no)?(r.rev?'换乘至坂田旭景佳园总站':'在珠江旭景佳园换乘 M198'):r.kind==='旭景佳园接驳'?r.no==='M385'&&!r.rev?'此方向不经珠江旭景佳园':'可选同名站换乘':r.no==='M309'?'园区外围 · 岗头地铁站仅回程停靠':r.kind==='园区周边'?'园区周边 · 可在坂田交警中队下车':r.no==='M547'?'可在扬马市场换乘':r.no==='E27'?'可在金洲嘉丽园换乘':'可在坂田地铁站换乘'
 write('journeyInfo',note+'　·　'+(r.length/1000).toFixed(1)+' km')
 $('stationList').replaceChildren()
 for(let [i,s] of st.entries()){
  const b=document.createElement('button'),start=i===point
  b.className=start?'depart':i<point?'previous':''
  b.innerHTML='<span>'+String(i+1).padStart(2,'0')+'</span><i></i><b>'+s.name+'</b><em>'+(start?'从此站发车':i===st.length-1?'终点':s.name===from?'当前站':Math.round(s.at-st[i-1]?.at||0)+' m')+'</em>'
  b.disabled=i===st.length-1
  b.onclick=()=>{point=i;highlight()}
  $('stationList').append(b)
 }
 highlight()
 function highlight(){
  for(let [i,n] of Array.from($('stationList').children).entries()){
   n.className=i===point?'depart':i<point?'previous':''
   n.querySelector('em').textContent=i===point?'从此站发车':i===st.length-1?'终点':st[i].name===from?'当前站':i===0?'首站':Math.round(st[i].at-st[i-1].at)+' m'
  }
 }
 requestAnimationFrame(()=>{
  $('stationList').scrollTop=Math.max(0,point*38-56)
  const list=$('lineList'),active=list.querySelector('.active')
  if(active){
   const box=active.getBoundingClientRect(),frame=list.getBoundingClientRect()
   if(box.bottom>frame.bottom||box.top<frame.top)list.scrollTop+=box.top-frame.top-100
   if(box.right>frame.right||box.left<frame.left)list.scrollLeft+=box.left-frame.left-50
  }
 })
}
export function contact(p){
 if(p.shop!=null)return {exit:true}
 const store=shopNearby(p.x,p.z,p.elev)
 if(store>=0)return {store}
 const platform=platforms.find(o=>Math.hypot(o.x-p.x,o.z-p.z)<8.3)
 return platform?{platform}:null
}
let at=0
export function serviceHud(c,p,drive,t,special,force=false){
 if(!force&&t<at)return
 at=t+.077
 const b=c.bus,show=!!b&&drive,shop=p.shop!=null
 document.body.classList.toggle('busMode',show)
 document.body.classList.toggle('inMarket',shop)
 $('service').hidden=!show;$('inShop').hidden=!shop
 if(shop)write('shopStatus','点击商品查看详情')
 const o=drive?null:contact(p)
 $('interact').hidden=!o||!!o.exit
 if(o&&!o.exit)write('interact',o.platform?'E　'+o.platform.name+' · 选择公交':'步行进店　·　E 进入沃集鲜')
 if(!show)return
 const info=busText(c)
 write('lineCode',info.route+(info.route==='M568'?' · 历史':'')+'  ›');write('stopType',info.stage);write('stopName',info.name);write('stopHint',info.hint)
 $('lineProgress').firstElementChild.style.width=(100*b.at/b.route.length).toFixed(2)+'%'
 $('frontDoor').hidden=$('rearDoor').hidden=b.spec.single
 $('bothDoors').title=b.spec.single?'开关塞拉门 (T)':'同时开关前后门 (T)'
 write('bothDoors',(b.frontCmd||b.rearCmd?'关':'开')+(b.spec.single?'车门':'双门'))
 write('busCam',special==='inside'?'看车门':special==='doors'?'驾驶位':'车厢')
 for(let k of ['front','rear']){
  const el=$(k+'Door'),on=b[k+'Cmd']
  el.setAttribute('aria-pressed',String(on));el.disabled=Math.abs(c.v)>.09
  write(k+'Door',(on?'关':'开')+(k==='front'?'前':'后')+'门')
 }
 $('bothDoors').disabled=Math.abs(c.v)>.09
 const km=Math.round(Math.abs(c.v)*3.6)
 write('busSpeed',gearLabel(c)+'　'+km+' km/h')
 const connection=b.dwell&&!b.route.rev&&info.name==='珠江旭景佳园'&&b.route.no!=='M198'
 $('connection').hidden=!connection
 write('busAt',b.done?'已到终点 · 点站名选线返程':(b.index+1)+' / '+b.route.stops.length+'　往 '+info.end+(b.dwell&&b.frontCmd?'　·　T 关门起步':''))
}
export function canWalk(room,x,z){
 if(Math.abs(x)>room.w/2-.37||Math.abs(z)>room.d/2-.37)return false
 for(let [a,b,w,d] of room.obstacles)if(Math.abs(x-a)<w/2+.315&&Math.abs(z-b)<d/2+.315)return false
 return true
}
export function indoorMap(p){
 const m=markets[p.shop],r=shopLayout(p.shop)
 let zone='',near=3.1
 for(let o of r.zones){let d=Math.hypot(o.x-p.x,o.z-p.z);if(d<near){near=d;zone=o.name}}
 write('street',m.name+(zone?' · '+zone:''))
 const cv=$('radar'),g=cv.getContext('2d'),w=cv.width,h=cv.height,s=Math.min((h-46)/r.d,(w-78)/r.w)
 g.save();g.fillStyle='#0f2634';g.fillRect(0,0,w,h);g.translate(w/2,h/2)
 g.fillStyle='#223f50';g.fillRect(-s*r.w/2,-s*r.d/2,s*r.w,s*r.d)
 for(let [x,z,u,v] of r.obstacles){g.fillStyle='#5e8290';g.beginPath();g.roundRect((x-u/2)*s,(z-v/2)*s,u*s,v*s,2);g.fill()}
 g.font='bold 23px "Microsoft YaHei",sans-serif';g.textAlign='center';g.textBaseline='middle'
 for(let l of r.zones.filter(q=>['出口','时令水果','自助收银','烧腊坊','冷冻食品','休闲零食'].includes(q.name))){
  g.fillStyle=l.name==='出口'?'#ffd451':'#e6f5ff';g.fillText(l.name.slice(0,2),l.x*s,l.z*s)
 }
 g.translate(p.x*s,p.z*s);g.rotate(p.h);g.lineWidth=3;g.strokeStyle='#1a2833';g.fillStyle='#c5fc62';g.beginPath();g.moveTo(0,-17);g.lineTo(12,11);g.lineTo(0,7);g.lineTo(-12,11);g.closePath();g.fill();g.stroke();g.restore()
}

