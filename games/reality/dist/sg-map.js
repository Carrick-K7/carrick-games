import {boardingChoice,boardingRun} from './sg-detour.js'
import {terminals,terminal,streetTerminal} from './sg-terminals.js'
import {depot,depotAccess,lastPublic} from './sg-depots.js'
import {cargoStop,restrictedCall,visitorsEnd,visitorsLimit} from './sg-airline.js'
import {outbound,gates,gateX,eastV,world,berthIndex,boardingPoint} from './sg-boon.js'
import {kerb,diversionWalks} from './sg-kerbs.js'
import {hallWalks} from './sg-ntu-walk.js'
import {parkingLots,parkingPins} from './parking.js'
import {stations} from './sg-stations.js'
import {specialDay,timetable,dayType,midnight,dayMS,minuteAt,nextRun,nextCall,methodLabel,serviceWindows,vehicle,operators,exactCount,fullRosters,dateStr,hm,frequency,bandNames} from './sg-dispatch.js'
let scheduledOnly=false
import {db,marks,nearby,distTo,busTrip,worldStop,nearRoad} from './sg-net.js'
import {clamp} from './geo.js'
import {walkingPath,walkingFromCar,drivingPath,arrival,directions,guidance,metres,stillOpen} from './sg-navigation.js'

const $=id=>document.getElementById(id)
const map=$('map'),panel=$('panel'),rows=$('rows'),search=$('search')
const stationWalks=[...hallWalks,...diversionWalks]
const sea='#12384a',lime='#cdfa70'
const text=(tag,s,cls='')=>{let e=document.createElement(tag);e.className=cls;e.textContent=s;return e}
const button=(s,fn,cls='')=>{let e=text('button',s,cls);e.onclick=fn;return e}
const full={x:1650,z:1220,span:58000},center={...full}
const stopCounts=new Map(),stopServices=new Map()
const norm=s=>s.toLowerCase().replace(/[\s.,·#\-'/]/g,'')
const priority=['95','179','123','199','36','96','151','10','14','97','50','7','30','858']
const hints={95:'NUS · 国大',179:'NTU · 南大',123:'Sentosa · 圣淘沙',199:'NTU · 南大',36:'樟宜机场',96:'NUS · 国大'}
let atlas,groups,callbacks,tab='places',route=null,pin=null,hits=[],drag,mapView,pick=0
let plan=null,pending=0,guideHint
const toPixels=(v,x,z)=>[v.w/2+(x-v.x)*v.s,v.h/2+(z-v.z)*v.s]
function line(ctx,a,v){
 for(let i=0;i<a.length;i+=2){
  const x=v.w/2+(a[i]-v.x)*v.s,y=v.h/2+(a[i+1]-v.z)*v.s
  i?ctx.lineTo(x,y):ctx.moveTo(x,y)
 }
}
function overview(){
 const out=document.createElement('canvas')
 const v={w:out.width=3960,h:out.height=2820,x:0,z:1900,s:.066}
 const g=out.getContext('2d',{alpha:false})
 g.fillStyle=sea;g.fillRect(0,0,v.w,v.h)
 for(const [list,color]of [[db.coast,'#295447'],[db.water,sea]]){
  g.fillStyle=color
  for(let rings of list){g.beginPath();for(const a of rings){line(g,a,v);g.closePath()}g.fill('evenodd')}
 }
 for(let c=6;c>=0;c--){
  g.beginPath()
  for(const w of db.roads)if(w[0]===c)line(g,w[5],v)
  g.lineWidth=[2.95,2.2,1.9,1.28,1,.8,.58][c]
  g.strokeStyle=c<2?'#c9b888':c<4?'#82a4a9':'#54727b';g.stroke()
 }
 return {out,v}
}
function dot(g,x,y,r,fill,edge='#142b37'){
 g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();g.lineWidth=1.5;g.strokeStyle=edge;g.stroke()
}
function design(g,v,mini,trip,position){
 g.fillStyle=sea;g.fillRect(0,0,v.w,v.h)
 const a=atlas.v,k=v.s/a.s
 const [left,top]=toPixels(v,a.x,a.z)
 g.drawImage(atlas.out,left-k*a.w/2,top-k*a.h/2,a.w*k,a.h*k)
 const labels=[],bounds=[],printed=new Set()
 function label(x,y,s,c='#f4fcf9',size=13){
  if(!s||x<-40||x>v.w+40||y<8||y>v.h-12||printed.has(s))return false
  g.font='600 '+size+'px "Segoe UI",sans-serif'
  const r=g.measureText(s).width/2+8,t=size*.63
  if(x-r< -15||x+r>v.w+15||bounds.some(b=>Math.abs(b[0]-x)<r+b[2]&&Math.abs(b[1]-y)<t+b[3]))return false
  printed.add(s);bounds.push([x,y,r,t])
  g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=3;g.strokeStyle='#102832'
  g.strokeText(s,x,y);g.fillStyle=c;g.fillText(s,x,y)
  return true
 }
 if(v.s>.095){
  const near=[],max=Math.ceil(Math.max(v.w,v.h)/v.s/480)+1
  nearby(v.x,v.z,o=>near.push(o),max)
  if(v.s>.32){
   g.beginPath()
   // Footprints share a fill, never a stroke. fill() already closes every
   // subpath. On the radar avoid walking the growing path at every close.
   // Preserve every point, including polygons that enclose the entire view.
   for(const o of near)for(const b of o.b){
    line(g,b[3],v)
    if(!mini)g.closePath()
   }
   g.fillStyle='#416361';g.fill()
  }
  g.lineCap='round'
  for(let n=mini?6:7;n>=0;n--){
   g.strokeStyle=n<2?'#d8bc82':n<5?'#95acb2':n===7?'#537677':'#72969b'
   g.lineWidth=Math.max(n<3?1.8:.81,[14,12,10,8,7,5,3,2][n]*v.s)
   g.beginPath()
   // The radar visits every nearby segment once per road class. Avoid
   // unpacking rejected segments or allocating a new pair per projection.
   for(const o of near)for(const seg of o.r){
    const w=db.roads[seg[0]];if(w[0]!==n||w.duplicateOf!=null)continue
    const xx=v.w/2+(seg[1]-v.x)*v.s,yy=v.h/2+(seg[2]-v.z)*v.s
    const u=seg[3],t=seg[4],l=seg[5]
    g.moveTo(xx,yy);g.lineTo(xx+u*l*v.s,yy+t*l*v.s)
    if(n<6&&l*v.s>24&&w[4])labels.push([xx+u*l*v.s*.5,yy+t*l*v.s*.5,db.names[w[4]]])
   }
   g.stroke()
  }
  if(v.s>.38&&!mini)for(const o of near){
   for(const [x,z,n,street,id]of o.t){
    const stop=terminal(id)?.entry||kerb(id)?.wait||{x,z}
    const [u,t]=toPixels(v,stop.x,stop.z);dot(g,u,t,3,'#80cefe');hits.push([u,t,{...stop,name:n,street,id}])
   }
  }
 }
 if(!mini&&pin?.district){
  g.save()
  g.lineWidth=2;g.strokeStyle=lime;g.fillStyle='#cdfa7022'
  for(const {rings} of pin.district.shapes){
   g.beginPath()
   for(const r of rings){line(g,r,v);g.closePath()}
   g.fill('evenodd');g.stroke()
  }
  g.restore()
 }
 if(trip){
  g.beginPath();line(g,trip.path,v)
  g.lineCap='round';g.lineJoin='round';g.lineWidth=mini?10:7;g.strokeStyle='#192b45';g.stroke()
  g.lineWidth=mini?6:4.4;g.strokeStyle=trip.no?'#57dbff':trip.mode==='foot'?'#7bf3ec':'#cfff73';g.stroke()
  if(trip.walk?.path){
   g.save()
   g.beginPath();line(g,trip.walk.path,v)
   g.lineWidth=mini?9:6;g.strokeStyle='#112e3e';g.stroke()
   g.setLineDash(mini?[11,7]:[7,5]);g.lineWidth=mini?6:4;g.strokeStyle='#7bf3ec';g.stroke()
   g.restore()
   dot(g,...toPixels(v,trip.walk.end.x,trip.walk.end.z),5,'#7bf3ec')
  }
  if(trip.list){
   for(let s of trip.list){
    const stop=s.stand?s.platform:s.berth?s.bay:s.platform||s
    const [x,y]=toPixels(v,stop.x,stop.z)
    dot(g,x,y,s===trip.list[trip.index??pick]?6:3.5,'#f5ffff')
    if(!mini)hits.push([x,y,s])
   }
  }else dot(g,...toPixels(v,trip.path.at(-2),trip.path.at(-1)),8,lime)
 }
 if(!mini){
  if(v.s>.75)for(const t of terminals){
   const [a,b]=toPixels(v,t.entry.x,t.entry.z)
   const pad=t.radius*v.s
   if(a< -pad||b< -pad||a>v.w+pad||b>v.h+pad)continue
   g.save();g.lineWidth=2;g.setLineDash([4,3]);g.strokeStyle='#ffe296'
   for(const path of [...t.paths,...t.stands.map(s=>s.access)])if(path){
    g.beginPath();line(g,path.flat(),v);g.stroke()
   }
   g.restore();dot(g,a,b,4,'#ffe296');label(a,b+16,t.entry.name,'#ffe296',12)
   hits.push([a,b,{...t.entry,id:t.id}])
   for(const s of t.stands){
    const p=s.arrival?s.exit:s.wait
    const [x,y]=toPixels(v,p.x,p.z),color=s.arrival?'#ffaa87':'#71efd1'
    dot(g,x,y,4,color);label(x,y-13,s.label,color,12)
    hits.push([x,y,{...worldStop(t.id),stand:s,berth:s.label}])
   }
  }
  if(v.s>.72)for(const w of stationWalks){
   const [u,t]=toPixels(v,w.x,w.z)
   if(u< -200*v.s||t< -200*v.s||u>v.w+200*v.s||t>v.h+200*v.s)continue
   g.save();g.setLineDash([4,4]);g.lineWidth=2.1;g.strokeStyle='#f8df95'
   g.beginPath();line(g,w.path.flat(),v);g.stroke();g.restore()
   dot(g,u,t,3.4,'#f8df95');label(u,t-13,w.label,'#fff0be',12)
  }
  if(v.s>.105&&!trip)for(const [code,name,zh,x,z]of stations){
   const [u,t]=toPixels(v,x,z)
   if(u<0||t<0||u>v.w||t>v.h)continue
   const color=code.startsWith('EW')?'#30bc89':code.startsWith('NS')?'#fa706c':'#b8b6c6'
   dot(g,u,t,5,color);label(u,t-12,code+' '+(zh||name),'#f8ffee',12)
   hits.push([u,t,{x,z,name:code+' · '+name,zh}])
  }
  if(v.s>1.34&&Math.hypot(v.x+12746,v.z-1182)<600){
   for(let i=0;i<gates.length;i++){
    const [x,y]=toPixels(v,...(i<6?world(gateX(i),3.25):world(68.05,eastV(i)+2.72)))
    const name='B'+(i+1),col=['#ff8a8b','#ffe179','#d7b0ed','#6fdcb4','#ffba85'][i<6?i>>1:i<12?3:4]
    dot(g,x,y,4.8,col);label(i<6?x:x-24,i<6?y-14:y,name,col,13)
    hits.push([x,y,{...boardingPoint(i),name:'文礼 '+name+' · '+gates[i].join(' / '),gate:i,id:'22009'}])
   }
  }
  if(pin){let [x,y]=toPixels(v,pin.x,pin.z);dot(g,x,y,7,lime);label(x,y-19,pin.zh||pin.name,lime,14)}
  for(let t of marks){
   if(/^bl\d+/.test(t.slug))continue
   const [x,y]=toPixels(v,t.x,t.z)
   if(x<-5||x>v.w+5||y<-5||y>v.h+5)continue
   if(label(x,y-14,t.zh,lime,13)||v.s>.04){
    dot(g,x,y,4.5,lime);hits.push([x,y,t])
   }
  }
  if(v.s>.043)for(let [n,zone,x,z]of db.zones)label(...toPixels(v,x,z),v.s<.12?zone:n,'#b1c7c9',11)
 }
 for(const [x,y,n]of labels)label(x,y,n,'#edf4ed',mini?19:12)
 if(mini||v.s>.17)parkingPins(g,'sg',t=>toPixels(v,t.x,t.z),mini?12:9)
 const [x,y]=toPixels(v,position.x,position.z)
 g.save();g.translate(x,y);g.rotate(position.h||0)
 g.beginPath();g.moveTo(0,-14);g.lineTo(10,11);g.lineTo(0,7);g.lineTo(-10,11);g.closePath()
 g.strokeStyle='#163747';g.lineWidth=5;g.stroke();g.fillStyle='#fcffff';g.fill();g.restore()
 g.textAlign='left';g.textBaseline='top';g.font='600 '+(mini?19:12)+'px Arial';g.fillStyle='#eefaff'
 g.fillText('N ↑',15,13)
 if(!mini){
  const d=[10000,5000,2000,1000,500,250,100,50,25,10].find(d=>d*v.s<115)||10
  g.fillRect(15,48,d*v.s,2);g.fillText(d>=1000?d/1000+' km':d+' m',15,32)
  g.font='11px Arial';g.fillText('© OpenStreetMap contributors',13,v.h-19)
 }
}
function redraw(){
 if(!panel.open||$('atlas').hidden)return
 const w=map.clientWidth,h=map.clientHeight,scale=Math.min(2,devicePixelRatio||1)
 if(!w||!h)return
 map.width=Math.round(w*scale);map.height=Math.round(h*scale)
 let g=map.getContext('2d');g.scale(scale,scale)
 mapView={...center,w,h,s:Math.min(w,h*1.36)/center.span};hits=[]
 design(g,mapView,false,route||callbacks.route()||plan,callbacks.player())
}
function cancelGuide(){
 pending++;plan=null
 if(guideHint)guideHint.hidden=true
}
function stepGuide(p){
 if(!plan)return
 let top='',sub=''
 const car=callbacks.vehicle?.()||p,now=callbacks.gameNow()
 const key=Math.floor(now/60000)+'/'+car.spec
 if(plan.checked!==key){
  plan.blocked=!stillOpen(plan,car,now);plan.checked=key
 }
 if(plan.blocked){
  top='当前路线已受限';sub='点此重新规划'
 }else if(p.spec&&plan.mode==='foot'){
  top='停稳后按 F 下车'
  sub='步行 '+metres(plan.total)
 }else if(!p.spec&&plan.mode!=='foot'){
  if(plan.walk&&distTo(p,plan.landing)<9){
   const walk=walkingPath(p,plan.target,{now:callbacks.gameNow()})
   if(!walk){top='已离开车辆';sub='点此重算步行路线'}
   else{
    plan={...walk,target:plan.target,steps:directions(walk),at:0}
   }
  }else{
   top='上车后开始驾车导航'
   sub='驾车 '+metres(plan.total)+' · 步行 '+metres(plan.walk.total)
  }
 }
 if(!top){
  const step=guidance(plan,p,plan.at)
  plan.at=step.at
  const ahead=step.ahead>2?metres(step.ahead)+'　':''
  top=ahead+step.action
  sub=[step.lane,step.name].filter(Boolean).join(' · ')
  if(!sub&&step.remaining)sub='剩余 '+metres(step.remaining)
 }
 if(guideHint.firstChild.textContent!==top)guideHint.firstChild.textContent=top
 if(guideHint.lastChild.textContent!==sub)guideHint.lastChild.textContent=sub
 guideHint.hidden=false
}
export function guidanceLanding(car){
 if(!plan||!callbacks)return null
 return arrival(plan,car,callbacks.gameNow())
}
// Preserve the already drawn mini-map only for the exact same unplanned
// view. Guidance may change while the vehicle is stationary. Always step it
// and redraw every route, walking leg, selected stop or change of heading.
let stillRadar
function forgetRadar(){stillRadar=null}
export function radar(position,trip){
 if(!atlas)return
 if(trip&&plan)cancelGuide()
 if(!trip)stepGuide(position)
 const r=$('radar'),g=r.getContext('2d'),w=r.width,h=r.height
 const {x,z,h:heading}=position,active=trip||plan,key=stillRadar
 if(!active&&key&&key.g===g&&key.x===x&&key.z===z&&key.heading===heading&&
    key.w===w&&key.h===h)return
 stillRadar=null
 design(g,{w,h,s:trip?.no ? .67 : plan?.mode==='foot'?1.6:.88,x,z},true,active,position)
 if(!active&&!g.isContextLost?.())stillRadar={g,w,h,x,z,heading}
}
function fitGuide(){
 const a=plan.walk?[...plan.path,...plan.walk.path]:plan.path
 let x=plan.target.x,z=plan.target.z,X=x,Z=z
 for(let j=0;j<a.length;j+=2){
  x=Math.min(x,a[j]);z=Math.min(z,a[j+1]);X=Math.max(X,a[j]);Z=Math.max(Z,a[j+1])
 }
 const w=map.clientWidth,h=map.clientHeight
 const panelSpace=Math.min(h*.45,$('pin').offsetHeight+48)
 const fit=Math.min(w,h*1.36)
 center.span=clamp(1.18*Math.max((X-x)*fit/Math.max(1,w),(Z-z)*fit/Math.max(1,h-panelSpace)),190,69000)
 center.x=(x+X)/2;center.z=(z+Z)/2+panelSpace*center.span/(2*Math.max(1,fit))
}
function guideCard(){
 const box=$('pin'),target=plan.target
 pin=target
 const name=text('span',target.zh||target.name||'地图选点')
 const summary=plan.walk?'驾车 '+metres(plan.total)+' · 下车后步行 '+metres(plan.walk.total):'步行 '+metres(plan.total)
 const access=plan.walk?.label||plan.label
 name.append(text('small',summary+(access?' · '+access:'')+(plan.gap>3?' · 步道终点距选点 '+metres(plan.gap):'')))
 box.classList.add('guide')
 box.replaceChildren(name,
  button('继续',()=>panel.close()),
  button('重新规划',()=>makeGuide(target,plan.mode),'routePick'),
  button('结束导航',()=>{cancelGuide();locate(target,false)},'routePick'))
 box.hidden=false;fitGuide();redraw()
}
function makeGuide(t,mode){
 const box=$('pin'),token=++pending
 const target=restrictedCall(t)?worldStop('95131'):depot(t.id)?worldStop(t.publicId||depotAccess[t.id]):t
 box.replaceChildren(text('span',mode==='foot'?'正在检查步道和楼梯…':'正在检查通行方向、停靠点和步道…'))
 box.hidden=false
 // Show the request before the first graph expansion. Closing or changing
 // the selection cancels a stale request, without moving the player.
 requestAnimationFrame(()=>setTimeout(()=>{
  if(token!==pending||!panel.open||callbacks.route()||route)return
  const now=callbacks.gameNow(),p=callbacks.player()
  const car=callbacks.vehicle?.()||p
  let result,reason
  if(mode==='foot'){
   if(p.spec){
    if(Math.abs(p.v||0)<=.17)result=walkingFromCar(p,target,now)
    reason='请在安全处停稳并按 F 下车，再规划步行路线'
   }
   else if(p.scenic&&(!p.ok||p.y>28))reason='请先回到地面步道，再规划步行路线'
   else result=walkingPath(p,target,{now})
  }else result=drivingPath(car,target,{now})
  if(!result){
   reason=reason||(mode==='foot'?'未找到同层连通的步道，请靠近步道或改选入口':'未找到能停靠并衔接步道的路线，请换一处路边入口')
   box.replaceChildren(text('span',reason),button('返回',()=>locate(t,false)))
   return
  }
  plan={...result,steps:directions(result),target,at:0}
  guideCard()
  box.querySelector('button').textContent='开始导航'
 },0))
}
function locate(t,zoom=true){
 if(kerb(t.id))t={...t,...kerb(t.id).wait}
 const site=terminal(t.id)
 if(t.stand)t={...t,...(t.alight||t.stand.arrival?t.stand.exit:t.stand.wait),name:site.title+' · '+t.stand.label}
 else if(site)t={...t,x:site.entry.x,z:site.entry.z,name:(site.transfer||site.streetStops?t.id+' · ':'')+site.title+' · '+site.entry.name}
 else if(t.berth)t={...t,...(t.gate!=null?boardingPoint(t.gate):{x:t.bay.x,z:t.bay.z}),name:t.name+' · '+t.berth}
 pending++
 pin=t
 const box=$('pin'),name=text('span',t.zh||t.name||'地图选点')
 const district=t.district||db.areas?.at(t.x,t.z)
 if(district){
  const sub=t.district?district.area+' · URA 2019':district.name+' · '+district.area
  name.append(text('small',sub))
 }
 box.replaceChildren(name)
 const markerOnly=t.site&&!t.entrance
 if(markerOnly)name.append(text('small',t.address+' · 暂无安全步行入口'))
 const canPlan=!markerOnly&&!t.district&&!route&&!callbacks.route()&&!!db.walk
 box.classList.toggle('guide',canPlan)
 if(canPlan){
  box.append(button('驾车路线',()=>makeGuide(t,'car'),'routePick'),
   button('步行路线',()=>makeGuide(t,'foot'),'routePick'))
 }
 if(!t.district&&!markerOnly)box.append(button(depot(t.id)?'前往 '+(t.publicId||depotAccess[t.id]):restrictedCall(t)?'前往门岗 95131':'前往',()=>go(t)))
 else box.append(button('收起',()=>{pin=null;box.hidden=true;redraw()}))
 box.hidden=false
 if(t.stand)box.append(button('站台线路',()=>standChooser(t.stand)))
 else if(t.id==='22009'&&t.gate!=null)box.append(button('站台线路',()=>gateChooser(t.gate)))
 else if(stopServices.get(t.id)?.length&&!route)box.append(button('经停线路',()=>atStation(t)))
 if(t.district){
  const shapes=t.district.shapes
  const left=Math.min(...shapes.map(p=>p.x0)),right=Math.max(...shapes.map(p=>p.x1))
  const north=Math.min(...shapes.map(p=>p.z0)),bottom=Math.max(...shapes.map(p=>p.z1))
  center.x=(left+right)*.5;center.z=(north+bottom)*.5
  center.span=clamp(Math.max(right-left,(bottom-north)*1.36)*1.38,390,69000)
 }else if(zoom){
  const walk=stationWalks.find(w=>w.id===t.id)
  center.x=walk?(t.x+walk.x)/2:t.x
  center.z=walk?(t.z+walk.z)/2:t.z
  center.span=markerOnly?320:walk?Math.max(180,walk.metres*1.45):t.concourse||t.id==='22009'?184:1350
  if(site){
   center.x=(site.entry.x+site.stands[0].x+site.stands.at(-1).x)/3
   center.z=(site.entry.z+site.stands[0].z+site.stands.at(-1).z)/3
   center.span=site.radius*1.45
  }
 }
 redraw()
}
function go(t){if(callbacks.travel(t)!==false){cancelGuide();panel.close()}else $('pin').replaceChildren(text('span',t.site?'该建筑外尚无可确认的步行落点':t.road!=null?'该路段当前没有开放的行车落点':'附近没有可到达的陆地，请重新选点'))}
function reset(){pending++;pin=null;$('pin').hidden=true;Object.assign(center,full);redraw()}
export function kerbServices(id){
 const k=kerb(id)
 if(!k||!stopServices.get(id)?.length)return false
 openAtlas('stops')
 const t={...worldStop(id),...k.wait}
 locate(t);atStation(t)
 return true
}
export function gateChooser(i){
 openAtlas('lines')
 route=null;pin=null;$('pin').hidden=true
 const q=boardingPoint(i)
 Object.assign(center,{x:q.x,z:q.z,span:162});redraw()
 rows.replaceChildren(button('返回全部线路',()=>switchTab('lines')),text('div','文礼 · B'+(i+1)+'　'+(i<6?'西厅':'东厅'),'note'))
 for(const no of gates[i]){
  const t=outbound(db.lines,no)
  if(!t)continue
  const r=text('div','','row'),act=button('',()=>routeDetails(busTrip(t),t[3].indexOf('22009')))
  act.append(text('em',no),text('span',t[3].at(-1)==='22009'?t[2].split('⟲').at(-1).trim():db.stops[t[3].at(-1)][2]))
  stationBoard(act,t,t[3].indexOf('22009'))
  r.append(act,button('候车',()=>go({...q,name:'B'+(i+1),service:no}),'loc'));rows.append(r)
 }
 rows.scrollTop=0
}
export function standChooser(s){
 openAtlas('lines')
 const t=terminal(s.id)
 rows.replaceChildren(button('‹ 全部线路',()=>switchTab('lines')),text('div',t.title+' · '+s.label+(s.arrival?' 下客区':''),'note'))
 for(const [line,i]of stopServices.get(s.id)||[]){
  const b=busTrip(line),stop=b.list[i]
  if(stop.stand!==s&&!s.arrival||!stop.stand||stop.alight)continue
  const row=text('div','','row'),action=button('',()=>routeDetails(b,i))
  action.append(text('em',b.no),text('span',stop.stand.label+' · '+(t.direction?.(b.no,i)||'')+b.title))
  stationBoard(action,line,i)
  row.append(action,button('候车',()=>go(stop),'loc'));rows.append(row)
 }
 rows.scrollTop=0;locate({...worldStop(t.id),stand:s})
}
function stationBoard(action,line,i){
 if(i>=line[3].length-1)return
 const now=callbacks.gameNow(),run=boardingRun(line,now,i)
 if(!run)return
 const stamp=midnight(run.at)===midnight(now)?'':dateStr(run.at)+' '
 const label=i?'预计到站':methodLabel(run)
 action.querySelector('span')?.append(text('small',label+' '+stamp+hm(minuteAt(run.at))+(i&&!run.exact?' · '+methodLabel(run):''),'nextCall'))
}
function atStation(t){
 rows.replaceChildren(button('‹ 返回',renderList),text('div',t.name+' · '+t.id,'note'))
 const site=terminal(t.id)
 if(site?.transfer){
  const other=terminal(site.transfer)
  const target=worldStop(site.transfer)
  rows.append(text('div',site.note,'note'),button('查看 '+other.id+' '+other.title,()=>{
   locate(target);atStation(target)
  },'routePick'))
 }
 if(site?.streetStops){
  rows.append(text('div',site.note,'note'))
  for(const id of site.streetStops){
   const stop=worldStop(id)
   rows.append(button('查看路边站 '+id+' '+stop.name,()=>{locate(stop);atStation(stop)},'routePick'))
  }
 }
 const indoor=streetTerminal(t.id)
 if(indoor)rows.append(button('查看 '+indoor.id+' '+indoor.title,()=>{
  const stop=worldStop(indoor.id)
  locate(stop);atStation(stop)
 },'routePick'))
 if(depot(t.id))rows.append(text('div','车场内不办理上下客，请按线路前往首个载客站。','note'))
 if(cargoStop(t.id))rows.append(text('div',visitorsLimit,'note'))
 const k=kerb(t.id)
 if(k){
  const metres=Math.round(distTo(k.wait,worldStop(t.id)))
  if(metres>=10)rows.append(text('div','候车位置距站表参考点约 '+metres+' 米，沿道路找 '+t.id+' 站牌。','note'))
 }
 if(k)rows.append(text('div',t.id==='27211'?'南洋理工大学 · 沿有盖步道可至 The Arc 入口':
  (t.id==='51011'?'汤申路施工改道':t.id==='07551'?'福禄寿大厦临时站':k.area)+' · 候车位置为估算值','note'))
 const walk=stationWalks.find(p=>p.id===t.id)
 if(walk)rows.append(text('div','从站台背面沿黄色虚线走约 '+walk.metres+' 米到 '+walk.label+(t.id==='51011'?' 步道':' 入口')+(t.id==='27291'?'。Hall 6 在马路对面。':''),'note'))
 for(const [line,i] of stopServices.get(t.id)){
  const r=text('div','','row'),act=button('',()=>routeDetails(busTrip(line),i))
  if(terminal(t.id)){
   const b=busTrip(line),s=b.list[i].stand
   if(s){
    act.append(text('em',line[0]),text('span',s.label+' · '+(b.list[i].alight?'下客区':(site.direction?.(b.no,i)||'')+line[2])))
    if(!b.list[i].alight)stationBoard(act,line,i)
    r.append(act,button(b.list[i].alight?'前往':'候车',()=>go(b.list[i]),'loc'));rows.append(r)
    continue
   }
  }
  const gate=t.id==='22009'?berthIndex(line[0]):-1
  act.append(text('em',line[0]),text('span',(gate>=0?'B'+(gate+1)+' · ':'')+(t.id==='22009'&&line[3].at(-1)==='22009'?line[2].split('⟲').at(-1).trim():db.stops[line[3].at(-1)][2])))
  stationBoard(act,line,i)
  r.append(act);rows.append(r)
 }
 rows.scrollTop=0
}
function routeDetails(t,i=0){
 pick=clamp(i,0,t.list.length-2);route=t
 rows.replaceChildren()
 const action=text('div','','routeAct'),current=t.list[pick]
 const info=timetable(t.no,t.dir),now=callbacks.gameNow()
 const {line,i:original}=boardingChoice(t,pick,now)
 const closure=text('div','','review')
 let selected=pick===0?nextRun(info,now):null
 const run=auto=>{panel.close();callbacks.startBus(t,pick,auto,selected)}
 const driverOnly=lastPublic(current,t.list[pick+1])||cargoStop(current.id)||visitorsEnd(current,t.list[pick+1])
 action.append(button('‹ 线路',()=>switchTab('lines')),button('驾驶',()=>run(false),'primary'))
 if(!driverOnly)action.append(button('搭乘',()=>run(true)))
 const card=text('section','','departures')
 const cap=text('div','','runTitle')
 cap.append(text('strong',t.no+' 路'),text('span',(t.total/1000).toFixed(1)+' km · '+t.list.length+' 站'))
 card.append(cap,text('b',current.name+(current.berth?' · '+current.berth:'')+' → '+(t.list[0].id===t.list.at(-1).id?t.title.split('⟲').at(-1).trim():t.list.at(-1).name)))
 const border=t.list.find(s=>s.id==='46101'||s.id==='46109')
 for(const site of new Set(t.list.map(s=>terminal(s.id)).filter(Boolean))){
  card.append(text('div',site.note,'note'),button('从'+site.entry.name+'步行',()=>go(site.entry)))
 }
 if(t.list.some(s=>cargoStop(s.id))){
  card.append(text('div',visitorsLimit+' 区内站点只供模拟巴士司机使用。','note'))
  if(driverOnly)card.append(button('前往门岗 95131',()=>go(worldStop('95131'))))
 }
 if(border&&['160','170','170X','950'].includes(t.no))card.append(text('div','仅新加坡境内段 · '+(border===t.list[0]?'从':'至')+'兀兰关卡 '+border.id,'note'))
 if(t.list[0].id==='44989'){
  card.append(text('div','Gali Batu 总站不办理上下客。驾驶从总站空车出发，搭乘从 44069 Blk 634 CP 开始。','note'))
  if(!pick)card.append(button('步行前往 44069 候车区',()=>go(t.list[1])))
 }
 if(depot(t.list[0].id)&&t.list[0].id!=='44989'){
  const first=t.list[1]
  card.append(text('div',t.list[0].name+' 不办理上下客。驾驶从车场空车出发，搭乘从 '+first.id+' '+first.name+' 开始。','note'))
  if(!pick)card.append(button('步行前往 '+first.id+' 候车区',()=>go(first)))
 }
 if(depot(t.list.at(-1).id)){
  const last=t.list.at(-2)
  card.append(text('div','最后下客站为 '+last.id+' '+last.name+'，随后空车回场。','note'))
 }
 if(current.gate!=null&&!current.alight)card.append(button('步行前往 '+current.berth+' 候车区',()=>go(current)))
 if(current.east)card.append(text('small','文礼东厅 · 端头式泊位，出发时先倒车。泊位尺寸与操车轨迹为估算。'))
 if(current.platform&&!driverOnly)card.append(button('步行前往 '+current.id+(current.stand?' '+current.stand.label:'')+' 候车区',()=>go(current)))
 const fleet=text('div','','fleet'),when=text('div','','when'),controls=text('div','','times')
 const update=()=>{
  const {gap,closed}=boardingChoice(t,pick,now,selected)
  closure.textContent=gap?.until?'本班仍按原站序行驶，2026 年 12 月 27 日起增停 27111。':gap?'12 月 24 日 18:00 起经 Grange Rd、Orchard Link 绕行，跳过 '+gap.skip.join('、')+'。'+(closed?'本班不停本站。':''):''
  closure.hidden=!gap
  for(const b of Array.from(action.children).slice(1))b.disabled=!!closed
  for(const [j,r]of Array.from(rows.querySelectorAll('.row')).entries()){
   const ix=t.ordinals?.[j]??j
   r.classList.toggle('skipped',!!gap&&ix>=gap.from&&ix<=gap.to)
  }
  const c=vehicle(t.no,selected?.m,t.dir,selected?.ts,selected?.origin)
  fleet.textContent=(operators[c.operator]||c.operator||'')+' · '+c.note
  when.textContent=selected?dateStr(selected.ts)+' · '+(selected.origin?selected.origin+' ':'首站')+methodLabel(selected)+' '+hm(selected.m)+(pick?' · 本站预计 '+hm(minuteAt(selected.at)):''):pick?'从所选站自由出发':'自由出发 · 当前游戏时间'
  for(const b of controls.children)b.setAttribute('aria-pressed',b.dataset.at?selected?.at===+b.dataset.at&&(selected.origin||'')===(b.dataset.origin||''):b.dataset.time===(selected?String(selected.m):'free'))
 }
 card.append(closure,fleet)
 const e=specialDay(info,now)
 const upcoming=(kind=null)=>{
  controls.replaceChildren()
  let at=now
  for(let k=0;k<3;k++){
   const entry=boardingRun(line,at,original,kind)
   if(!entry)break
   const label=(midnight(entry.at)===midnight(now)?'':dateStr(entry.at)+' ')+hm(minuteAt(entry.at))
   for(const trip of [entry,...(entry.also||[])]){
    const b=button((trip.origin?'区间 '+trip.origin+' · ':pick?'预计到站':methodLabel(trip))+' '+label,()=>{selected=trip;update()})
    b.dataset.at=trip.at;b.dataset.origin=trip.origin||'';controls.append(b)
   }
   at=entry.at+1
  }
  const free=button('自由出发',()=>{selected=null;update()})
  free.dataset.time='free';controls.append(free)
  if(pick)controls.append(button('回首站选班次',()=>routeDetails(t,0)))
  update()
 }
 if(info.times){
  const days=text('div','','times')
  const schedules=[info.times,...(info.departures?.slice(1).map(d=>d.map(a=>a[0]))||[])]
  if(e)card.append(text('small','今日节前调班 · '+(e.exact?.map(hm).join(' / ')||e.window?.map(hm).join(' – ')+'，未公布逐班时间')))
  if(info.term)card.append(text('small',info.term==='MOE'?'仅中小学学期工作日 · 放假停驶':'南大学期工作日 · 休课周及假期停驶'))
  if(info.boarding)card.append(text('small','首站只发车，搭乘从 '+t.list[1].name+' 开始，约晚 3 分钟。'))
  if(info.partial)card.append(text('small','首站表仅列全程车。区间起点 '+info.partial.map(p=>p.origin).join('、')+' 可在下方站序选择。'))
  if(info.rosterSource)card.append(text('small','采用配车登记表，旧时刻表另列的 5 班未计入。'))
  if(!info.term&&schedules.filter(v=>v.length).length===1)card.append(text('small','工作日发车 · 周末及公共假日停驶'))
  if(!pick){
   const change=(type,initial=false)=>{
    controls.replaceChildren()
    if(!initial)selected=nextRun(info,now,null,type)
    for(let b of days.children)b.setAttribute('aria-pressed',String(+b.dataset.kind===type))
    if(e?.window&&type===0){
     const entry=nextCall(info,now)
     if(entry?.day===midnight(now)){
      if(initial)selected=entry
      const b=button(methodLabel(entry)+' '+hm(entry.m),()=>{selected=entry;update()})
      b.dataset.at=entry.at;controls.append(b)
     }
    }
    const slots=[...schedules[type]]
    if(e?.exact&&type===0)slots.unshift(...e.exact.filter(m=>m*60000>=now%86400000))
    for(const m of new Set(slots)){
     const b=button(hm(m),()=>{selected=nextRun(info,now,m,type);update()})
     b.dataset.time=m;b.disabled=!nextRun(info,now,m,type);controls.append(b)
    }
    const free=button('自由出发',()=>{selected=null;update()});free.dataset.time='free';controls.append(free)
    update()
   }
   if(schedules.filter(v=>v.length).length>1){
    schedules.forEach((list,i)=>{
     if(!list.length)return
     const b=button(['工作日','周六','周日及假日'][i],()=>change(i))
     b.dataset.kind=i;days.append(b)
    })
    card.append(days)
   }
   change(selected?dayType(selected.ts):0,true)
  }else{
   upcoming()
  }
  card.append(controls)
  if(info.review)card.append(text('small','部分时刻待复核 · 按 Land Transport Guru 表发车','review'))
 }else if(info.windows){
  if(info.partial)card.append(text('small','区间起点 '+info.partial.map(p=>p.origin).join('、')+' · 在站序中选择查看。'))
  let day=dayType(now)
  const days=text('div','','times'),slot=text('small','','interval')
  const change=()=>{
   let stamp=midnight(now)
   while(dayType(stamp)!==day)stamp+=dayMS
   const w=serviceWindows(info,stamp),f=frequency(info,stamp)
   for(const [i,b]of Array.from(days.children).entries())b.setAttribute('aria-pressed',i===day)
   slot.replaceChildren(text('b',w.length?('首站 '+w.map(([a,b])=>hm(a)+' – '+(b>=1440?'次日 ':'')+hm(b)).join(' / ')):'当日无班次'))
   if(specialDay(info,stamp))slot.append(text('small',dateStr(stamp)+' 节前调班'))
   if(w.length&&f)for(let j=0;j<4;j++){
    const a=f[j];if(!a)continue
    const item=text('span',bandNames[j])
    item.append(text('i',a[0]+(a[0]!==a[1]?'–'+a[1]:'')+' 分钟一班'));slot.append(item)
   }
   if(w.length)slot.append(text('small',f?'班距推算 · 非逐班时刻':'仅公布时段的班次按时段推算'))
   selected=null;upcoming(day)
  }
  ;['工作日','周六','周日及假日'].forEach((s,i)=>days.append(button(s,()=>{day=i;change()})))
  card.append(days,slot,controls);change()
 }
 card.append(when)
 const evidence=text('details',''),source=text('summary','资料来源')
 evidence.append(source)
 function link(s,url){
  const a=text('a',s);a.href=url;a.target='_blank';a.rel='noopener noreferrer';evidence.append(a)
 }
 if(t.list.some(s=>s.id==='22009'))link('文礼站台与施工调整','https://landtransportguru.net/boon-lay-bus-interchange/')
 if(t.wood?.length)link('兀兰站台与出口','https://landtransportguru.net/woodlands-integrated-transport-hub/')
 if(depot(t.list[0].id)||depot(t.list.at(-1).id))link('SimplyGo 首个载客站','https://travelguide.simplygo.com.sg/Bus/Info/'+t.no)
 if(t.list.some(s=>cargoStop(s.id)))link('机场货运区访客限制','https://landtransportguru.net/bus19/')
 for(const site of new Set(t.list.map(s=>terminal(s.id)).filter(Boolean)))link(site.title+'泊位与出入口',site.source)
 if(t.list.some(s=>s.id==='27111'))link('12 月 27 日南洋理工大学增站','https://www.smrt.com.sg/news-publications/newsroom/service-announcements/bus-services-179%2C-179a-and-179b-to-serve-additional-bus-stop/')
 if(info.lta)link('LTA 站序','https://www.lta.gov.sg/map/busService/bus_route_xml/'+t.no+'.xml')
 if(info.term==='MOE')link('教育部校历','https://www.moe.gov.sg/calendar')
 if(info.term==='NTU')link('南大校历','https://www.ntu.edu.sg/admissions/matriculation/academic-calendars')
 if(info.eve)link('节前调整','https://www.lta.gov.sg/content/dam/ltagov/Interactive_map/pdf/XmasNYEve_OpHrAdjustmentPM_20261224.pdf')
 if(info.times||info.bands||['177','454','455','456','460'].includes(t.no))link('时刻与班距','https://landtransportguru.net/bus'+t.no.toLowerCase()+'/')
 if(['95','123','660','660M'].includes(t.no))link('SBS Transit','https://www.sbstransit.com.sg/Service/BusService?Dir='+(t.dir+1)+'&ServiceNo='+t.no+'&ServiceType='+(['95','123'].includes(t.no)?'Basic':'Non-Basic'))
 const v=vehicle(t.no,null,t.dir)
 if(v.operatorSource)link('运营商服务时段',v.operatorSource)
 if(v.source)link('配车记录',v.source)
 if(t.no==='648'&&t.dir===0)link('工作日 07:33 配车复核',vehicle('648',453,0).source)
 if(v.photo)link('实拍',v.photo)
 evidence.append(text('small','2026 年 12 月资料。中途站的到达时间为估算，临时调车及延误未同步。'))
 card.append(evidence)
 rows.append(action,card);update()
 t.list.forEach((s,j)=>{
  const detail=depot(s.id)?{...s,publicId:(j?t.list[j-1]:t.list[j+1]).id}:s
  const r=addRow(s.name+(s.berth?' · '+s.berth:'')+(depot(s.id)?j?' · 空车回场':' · 仅发车':lastPublic(s,t.list[j+1])?' · 下客站':''),s.street+' · '+s.id,detail,j<t.list.length-1?()=>routeDetails(t,j):null,''+(j+1),j<t.list.length-1?'选为起点':'前往')
  if(j===pick)r.classList.add('selected')
 })
 update();rows.scrollTop=0
 const xs=t.list.map(s=>(s.platform||s).x),zs=t.list.map(s=>(s.platform||s).z)
 center.x=(Math.max(...xs)+Math.min(...xs))/2;center.z=(Math.max(...zs)+Math.min(...zs))/2
 center.span=Math.max(1600,(Math.max(...xs)-Math.min(...xs))*1.32,(Math.max(...zs)-Math.min(...zs))*1.81)
 pin=null;$('pin').hidden=true;redraw()
}
function addRow(title,sub,t,fn,number,action='前往'){
 const el=text('div','','row'),first=button('',()=>locate(t)),name=text('span',title)
 if(number)first.append(text('em',number))
 name.append(text('small',sub));first.append(name);el.append(first,button(action,fn||(()=>go(t)),'loc'))
 rows.append(el);return el
}
function renderList(){
 route=null;pin=null;$('pin').hidden=true;rows.replaceChildren()
 const q=norm(search.value)
 let list
 if(!q&&tab==='places')list=groups.places
 else if(!q&&tab==='lines')list=groups.lines
 else{
  const pos=callbacks.player()
  const order=q?[tab,...Object.keys(groups).filter(k=>k!==tab)]:[tab]
  list=[]
  for(const key of order){
   let results=groups[key].filter(t=>!q||t.key.includes(q))
   if(q&&key==='lines')results.sort((a,b)=>Number(b.line[0].toLowerCase()===q)-Number(a.line[0].toLowerCase()===q))
   else if(key!=='places')results.sort((a,b)=>distTo(pos,a)-distTo(pos,b))
   list.push(...results.slice(0,q?80:results.length))
  }
  if(q&&/^\d+[a-z]?$/.test(q))list.sort((a,b)=>Number(b.line?.[0].toLowerCase()===q)-Number(a.line?.[0].toLowerCase()===q))
 }
 if(tab==='lines'){
  const bar=text('div','','scheduleFilters')
  for(const [on,name]of [[false,'全部线路'],[true,'逐班时刻 · '+exactCount+' 条'],['roster','逐班配车 · '+fullRosters.size+' 条']]){
   const btn=button(name,()=>{scheduledOnly=on;renderList()})
   btn.setAttribute('aria-pressed',scheduledOnly===on)
   bar.append(btn)
  }
  rows.append(bar)
  if(scheduledOnly)list=list.filter(t=>t.line&&timetable(t.line[0],t.line[1]).times&&(scheduledOnly!=='roster'||fullRosters.has(t.line[0])))
 }
 function more(start=0){
  for(let t of list.slice(start,start+85)){
   if(t.site){
    // Only resolve the visible page. Keep the source POI for sorting, and
    // use the same reachable kerb for the map pin and route planner.
    const point=streetArrival(t)
    if(!point){
     addRow(t.zh||t.name,t.sub+' · 仅定位',t,()=>locate(t),'','查看')
     continue
    }
    t={...t,...point,sub:t.sub+' · '+point.entrance}
   }
   if(t.line){
    const r=text('div','','row'),a=button('',()=>{let trip=busTrip(t.line);if(trip)routeDetails(trip)})
    const desc=text('span',t.name);desc.append(text('small',t.sub));a.append(text('em',t.line[0]),desc);r.append(a);rows.append(r)
   }else if(t.district)addRow(t.name,t.sub,t,()=>locate(t),'','查看')
   else addRow(t.zh||t.name,t.sub||t.name,t)
  }
  if(start+85<list.length){let next=button('显示更多',()=>{next.remove();more(start+85)});rows.append(next)}
 }
 more();rows.scrollTop=0
 if(!list.length||!rows.querySelector('.row,button'))rows.append(text('p','未找到匹配项，试试英文路名或公交编号。','note'))
 redraw()
}
function switchTab(t){
 if(tab!==t)scheduledOnly=false
 tab=t;search.value=''
 for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',b.dataset.tab===tab)
 renderList()
}
function show(settings){
 callbacks.stop();$('heading').textContent=settings?'设置':'新加坡 · Singapore'
 $('mapActions').hidden=settings;$('prefs').hidden=!settings;$('atlas').hidden=settings
 if(!panel.open)panel.showModal()
}
export function openAtlas(t='places',trip=null){
 show(false);reset();switchTab(t)
 if(trip)routeDetails(trip,trip.index)
 else if(!callbacks.route()&&plan&&t==='places')guideCard()
 else if(callbacks.route()&&t==='places'){
  const {path}=callbacks.route(),p=callbacks.player()
  const xs=[p.x],zs=[p.z]
  for(let j=0;j<path.length;j+=2){xs.push(path[j]);zs.push(path[j+1])}
  const w=Math.max(...xs)-Math.min(...xs),h=Math.max(...zs)-Math.min(...zs)
  center.x=Math.min(...xs)+w/2;center.z=Math.min(...zs)+h/2
  center.span=clamp(Math.max(830,w*1.22,h*1.73),830,59000)
  redraw()
 }
}
export function preferences(){show(true)}
import {streetLabel} from './sg-property.js'
import {streetArrival} from './sg-arrival.js'
export function setupMap(api){
 callbacks=api;atlas=overview()
 forgetRadar()
 $('radar').addEventListener('contextrestored',forgetRadar)
 guideHint=button('',()=>openAtlas(),'chip')
 guideHint.id='routeHint';guideHint.hidden=true
 guideHint.append(text('strong',''),text('small',''))
 $('mini').after(guideHint)
 const index=t=>({...t,key:norm([t.name,t.zh,t.sub,t.slug,t.line?.[0]].join(' '))})
 const lines=db.lines.map(line=>{
  const [no,dir,title,ids]=line,a=db.stops[ids[0]],b=db.stops[ids.at(-1)]
  for(let i=0;i<ids.length;i++){
   const id=ids[i]
   if(!stopCounts.has(id)){stopCounts.set(id,new Set());stopServices.set(id,[])}
   stopCounts.get(id).add(no)
   if(i+1<ids.length)stopServices.get(id).push([line,i])
  }
  const row=timetable(no,dir),times=row.times
  const info=times?' · '+hm(times[0])+' – '+hm(times.at(-1))+' · 工作日 '+times.length+' 班':row.bands?' · 分时班距':''
  return index({line,name:a===b?title:a[2]+' → '+b[2],sub:(hints[no]?hints[no]+' · ':'')+ids.length+' 站'+info})
 })
 const rank=l=>priority.includes(l.line[0])?priority.indexOf(l.line[0]):99
 lines.sort((a,b)=>rank(a)-rank(b))
 const stops=Object.keys(db.stops).map(id=>{
  const s=worldStop(id)
  const local=terminal(id)?.title||(id==='74009'?'淡滨尼北巴士转换站':'')
  return index({...s,...kerb(id)?.wait,sub:(local?local+' · ':'')+(depot(id)?'仅调度 · 参看线路上车点 · ':id==='07551'?'福禄寿大厦 · ':id==='27211'?'李伟南图书馆 · NTU · ':'')+s.street+' · '+id+'　'+[...stopCounts.get(id)||[]].join(' / ')})
 })
 const poi=db.places.map(p=>{
  const [name,zh,cat,x,z]=p,site=p.site
  const address=site?streetLabel(db,site):''
  return index({name,zh,x,z,site,address,sub:(zh?name+' · ':'')+(address?address+' · ':'')+cat.replaceAll('_',' ')})
 })
 for(let [code,name,zh,x,z]of stations)poi.unshift(index({name:code+' · '+name,zh,x,z,sub:code+'  '+name+'  '+zh+'站'}))
 for(let [id,w]of db.roadIndex){
  const a=w[5],i=2*Math.floor(a.length/4)
  poi.push(index({name:db.names[id],x:a[i],z:a[i+1],road:w[8],sub:'道路'}))
 }
 for(let [name,sub,x,z]of db.zones){
  const district=db.areas?.at(x,z)
  poi.push(index({name,sub:'分区 · '+sub,x,z,district,slug:district?.code}))
 }
 groups={places:marks.map(index),poi,stops,lines}
 for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>switchTab(b.dataset.tab)
 search.oninput=()=>{scheduledOnly=false;renderList()}
 $('here').onclick=()=>{Object.assign(center,{x:api.player().x,z:api.player().z,span:1650});redraw()}
 $('reset').onclick=reset
 function zoom(f,x=mapView.w/2,y=mapView.h/2){
  let prev=center.span
  center.span=clamp(prev*f,140,69000)
  center.x+=(x-mapView.w/2)/mapView.s*(1-center.span/prev)
  center.z+=(y-mapView.h/2)/mapView.s*(1-center.span/prev)
  redraw()
 }
 $('plus').onclick=()=>zoom(.53);$('minus').onclick=()=>zoom(1.87)
 map.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?.76:1.34,e.offsetX,e.offsetY)}
 map.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,a:center.x,b:center.z};map.setPointerCapture(e.pointerId)}
 map.onpointermove=e=>{if(drag){center.x=drag.a-(e.clientX-drag.x)/mapView.s;center.z=drag.b-(e.clientY-drag.y)/mapView.s;redraw()}}
 map.onpointercancel=()=>drag=null
 map.onpointerup=e=>{
  if(!drag)return
  const click=Math.hypot(drag.x-e.clientX,drag.y-e.clientY)<6;drag=null
  if(!click)return
  const [u,v]=[e.offsetX,e.offsetY]
  if(mapView.s>.17){
   const distance=t=>{const [x,y]=toPixels(mapView,t.x,t.z);return Math.hypot(x-u,y-v)}
   const lot=parkingLots('sg').slice().sort((a,b)=>distance(a)-distance(b)).find(t=>distance(t)<13)
   if(lot){document.dispatchEvent(new CustomEvent('lotselect',{detail:lot.id}));return}
  }
  const match=hits.map(([x,y,t])=>[Math.hypot(x-u,y-v),t]).sort((a,b)=>a[0]-b[0])[0]
  if(match?.[0]<15){locate(match[1],false);return}
  const x=center.x+(u-mapView.w/2)/mapView.s,z=center.z+(v-mapView.h/2)/mapView.s
  const p=nearRoad(x,z)
  locate({x,z,name:p?.d<110&&p.name||'地图选点'},false)
 }
 addEventListener('resize',redraw)
}
