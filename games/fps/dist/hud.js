import {roofs,roofAt} from './roofs.js?v=2.22.65'
import {armorHP} from './armor.js?v=2.22.65'
import {cast,fuseLeft} from './handling.js?v=2.22.65'
import {support,sightName} from './attachments.js?v=2.22.65'
import {badges} from './ui.js?v=2.22.65'
const icons=new Map()
function itemGlyph(c,id,x,y,scale,tint){
 if(typeof Path2D==='undefined'||!badges[id])return
 if(!icons.has(id))icons.set(id,new Path2D(badges[id]))
 c.save();c.translate(x,y);c.scale(scale,scale);c.fillStyle=tint;c.fill(icons.get(id),'evenodd');c.restore()
}
import {formats,stations,sideName} from './matches.js?v=2.22.65'
import {spans,spanAt,overhang,dispatch,dispatchFloor} from './elevation.js?v=2.22.65'
import {coast,sectorName,tracks} from './harbour.js?v=2.22.65'
import {cueLayer,Confirmation,DamageIndicator} from './confirmation.js?v=2.22.65'
import {galleries,galleryAt,flightAt,upperLevel} from './gallery.js?v=2.22.65'
import {roomAt,deckAt} from './layout.js?v=2.22.65'
import {clamp,zones,dist,clear,kits} from './world.js?v=2.22.65';
const PI=Math.PI,blue='#5ad8ff',green='#6af0ad',red='#ff694d',white='#f5fafc',gray='#b6c4ce',dark='#07141cba',gold='#ffc33b';
const font='Arial,"Microsoft YaHei","Noto Sans CJK SC",sans-serif';
const time=t=>String(Math.max(0,t/60|0)).padStart(2,'0')+':'+String(Math.max(0,t%60|0)).padStart(2,'0');
function label(c,msg,x,y,sz=15,col=white,align='center',type=font,bold=700){
 c.font=bold+' '+sz+'px '+type;c.fillStyle=col;c.textAlign=align;c.textBaseline='middle';
 c.shadowColor='#010911de';c.shadowBlur=3;c.shadowOffsetY=1;c.fillText(msg,x,y);c.shadowBlur=0;c.shadowOffsetY=0
}
function fill(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function line(c,x,y,u,v,col,width=1){c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()}
function circle(c,x,y,r,col,w=0){
 c.beginPath();c.arc(x,y,r,0,2*PI);if(w){c.strokeStyle=col;c.lineWidth=w;c.stroke()}else{c.fillStyle=col;c.fill()}
}
function tag(c,x,y,text,color,size=26,filled=true){
 c.save();c.translate(x,y);c.rotate(PI/4);fill(c,-size/2,-size/2,size,size,filled?color:dark);c.strokeStyle=color;c.lineWidth=1.7;c.strokeRect(-size/2,-size/2,size,size);c.restore();label(c,text,x,y+1,size*.8,filled?'#0b1720':white,'center','Barlow')
}
const pointColor=(q,r)=>q.owner==null||q.owner<0?gold:q.owner===r.team?blue:red
function points(r){
 return r.format===3?r.zones||formats[3].zones:r.format===1?[]:r.format===2?(r.station?[r.station]:stations):zones
}
function statusBar(c,r,x,alive){
 for(const [i,q] of r.zones.entries()){
  const u=x+(i-1)*40,col=pointColor(q,r)
  const contested=q.contested||q.owner>=0&&q.challenger>=0
  if(contested)circle(c,u,59,15.6,gold,1.25+Math.sin(r.time*6)*.6)
  tag(c,u,59,q.id,col,15,q.owner>=0)
  if(q.fill>0){
   fill(c,u-13,76,26,2.5,'#223541')
   fill(c,u-13,76,26*q.fill,2.5,q.challenger===r.team?blue:red)
  }
 }
 if(!alive)return
 const q=r.local
 if(!q){
  if(r.time<8){
   fill(c,x-122,87,244,26,'#04151ebf')
   label(c,'占领并守住据点   ·   目标 '+r.rules.cap+' 分',x,100,14)
  }
  return
 }
 const ours=q.owner===r.team,winning=q.challenger===r.team
 const action=q.contested?'争夺中':ours?(q.fill>0?'稳固中':'已控制'):q.owner>=0?'降旗中':!winning&&q.fill>0?'夺回中':'占领中'
 const fraction=q.contested?q.fill:ours||!winning&&q.owner<0?1-q.fill:q.fill
 const message=q.id+'  '+q.label+'    '+action+(q.contested?'':!q.fill&&ours?'':'  '+Math.floor(100*clamp(fraction))+'%')
 fill(c,x-127,86,254,33,'#041521de')
 label(c,message,x,102,15,q.contested?gold:white)
 fill(c,x-127,119,254,3,'#30444a')
 fill(c,x-127,119,254*clamp(fraction),3,q.contested?gold:blue)
}
// North-up detail of the galleries. The tactical chart stays at harbour
// scale while these insets use a common scale for the three buildings.
function floorPlans(c,r,x,y,w,h){
 const step=(h-44)/3,scale=Math.min((step-38)/27,(w-24)/29)
 if(step<126||w<180)return
 fill(c,x,y,w,h,'#10242eea')
 label(c,'二层回廊',x+14,y+21,16,white,'left')
 label(c,'金色为上行楼梯',x+w-13,y+21,12,gold,'right')
 for(const [i,g] of galleries.entries()){
  const q=r.zones[i],a=g.room,top=y+43+i*step,col=pointColor(q,r)
  const player=galleryAt(r.p.x,r.p.z)===g
  fill(c,x+12,top,w-24,1,'#c7e3ef3b')
  tag(c,x+24,top+18,q.id,col,13,q.owner!==-1)
  label(c,q.label,x+43,top+19,14,white,'left')
  if(player)label(c,'当前位置',x+w-13,top+19,13,green,'right')
  c.save()
  c.translate(x+w/2,top+step/2+15)
  c.scale(scale,scale)
  fill(c,-a.w/2,-a.d/2,a.w,a.d,'#03111ad6')
  c.lineWidth=.19;c.strokeStyle='#b5cbd2';c.strokeRect(-a.w/2,-a.d/2,a.w,a.d)
  for(const b of g.landings)fill(c,b.x-a.x-b.w/2,b.z-a.z-b.d/2,b.w,b.d,'#8ca4ab')
  for(const b of g.guards)fill(c,b.x-a.x-b.w/2,b.z-a.z-b.d/2,Math.max(b.w,.34),Math.max(b.d,.34),'#34494f')
  for(const p of g.windows)fill(c,p.x-a.x-p.w/2,p.z-a.z-.23,p.w,.46,'#bdeaff')
  for(const f of g.flights){
   c.save();c.translate(f.x-a.x,f.z-a.z);c.rotate(g.cross?-f.s*PI/2:f.s<0?PI:0)
   fill(c,-1.3,-3,2.6,6,gold)
   for(const v of [-1.4,.25,1.9])for(const s of [-1,1])line(c,s*.88,v-.44,0,v+.44,'#49381d',.31)
   c.restore()
  }
  for(const u of r.units)if(u.team===r.team&&u.hp>0&&galleryAt(u.x,u.z)===g&&u.y>=3.5&&u.i)circle(c,u.x-a.x,u.z-a.z,.52,green)
  if(player){
   const x0=r.p.x-a.x,z0=r.p.z-a.z
   circle(c,x0,z0,1.03,'#071620');circle(c,x0,z0,.69,white)
   line(c,x0,z0,x0+2.1*Math.sin(r.p.yaw),z0-2.1*Math.cos(r.p.yaw),white,.41)
  }
  c.restore()
 }
}
function interiorMap(c,r,ox,oz,scale,full){
 for(const roof of roofs){
  if(!full&&dist(r.p,roof)>85)continue
  const active=r.p&&roofAt(r.p.x,r.p.z)===roof
  fill(c,ox+(roof.x-roof.w/2)*scale,oz+(roof.z-roof.d/2)*scale,roof.w*scale,roof.d*scale,active?'#bedeee95':'#b5d6f52b')
  const l=roof.ladder,lx=ox+l.x*scale,lz=oz+(l.z+l.s*.84)*scale
  fill(c,lx-5,lz-6,10,12,'#10202bee')
  for(const k of [-3,3])line(c,lx+k,lz-5,lx+k,lz+5,gold,1.5)
  for(const k of [-3,0,3])line(c,lx-3,lz+k,lx+3,lz+k,gold,1.1)
  for(const f of roof.flights){
   const a=f.point(0),b=f.point(12)
   const x=ox+a.x*scale,z=oz+a.z*scale,end=oz+b.z*scale
   line(c,x,z,x,end,'#ffc344b8',Math.max(3,f.w*scale))
   for(const sign of [-1,1])line(c,x+sign*2,end-3*f.s,x,end,'#fff4ce',1.45)
  }
 }
 for(const g of galleries){
  const active=r.p&&galleryAt(r.p.x,r.p.z)===g
  if(!full&&!active&&dist(r.p,g.room)>62)continue
  if(active&&!full)for(const b of g.landings){
   fill(c,ox+(b.x-b.w/2)*scale,oz+(b.z-b.d/2)*scale,b.w*scale,b.d*scale,r.p.y>3.4?'#bedeee95':'#b5d6f52b')
  }
  for(const f of g.flights){
   c.save();c.translate(ox+f.x*scale,oz+f.z*scale)
   c.rotate(g.cross?-f.s*PI/2:f.s<0?PI:0)
   const dim=Math.max(1.3,scale)
   fill(c,-1.3*dim,-3*dim,2.6*dim,6*dim,'#ffc344a8')
   for(const d of [-1,1])for(const k of [-1,1])line(c,k*dim,(d-.5)*dim,0,(d+.38)*dim,'#fff4ce',1.15)
   c.restore()
  }
 }
}
// A fractional clip and a gradient with fractional edges can both stall
// the first accelerated overlay. Round each edge in physical pixels, then
// map it back. Leave the projection, text and gradient stops untouched.
function panelRect(c,x,y,w,h){
 const m=c.getTransform?.()
 if(!m||m.b||m.c||!m.a||!m.d)return [x,y,w,h]
 const left=Math.round(m.e+x*m.a),top=Math.round(m.f+y*m.d)
 const right=Math.round(m.e+(x+w)*m.a),bottom=Math.round(m.f+(y+h)*m.d)
 return [(left-m.e)/m.a,(top-m.f)/m.d,(right-left)/m.a,(bottom-top)/m.d]
}
export function chart(c,r,x,y,w,h,full=true){
 const p=r.p,scale=full?Math.min(w/(coast.x*2+10),h/(coast.z*2+14)):w/(galleryAt(p.x,p.z)?43:102),ox=x+w/2-(full?0:p.x)*scale,oz=y+h/2-(full?0:p.z)*scale;
 c.save();c.beginPath()
 if(full)c.rect(x,y,w,h)
 else c.rect(...panelRect(c,x,y,w,h))
 c.clip()
 fill(c,x,y,w,h,'#081821cd');fill(c,ox-coast.x*scale,oz-coast.z*scale,2*coast.x*scale,2*coast.z*scale,'#314249c7');
 for(const a of tracks)for(const s of [-1,1])line(c,ox+(a+s)*scale,oz+96*scale,ox+(a+s)*scale,oz+coast.z*scale,'#afc3c6aa',.9)
 if(full){
  for(const i of [-49,49])line(c,ox+i*scale,oz-(coast.z-3)*scale,ox+i*scale,oz+(coast.z-3)*scale,'#192e389c',6*scale)
  for(const i of [-85,94])line(c,ox-105*scale,oz+i*scale,ox+105*scale,oz+i*scale,'#192e389c',7*scale)
 }
 for(let j=-250;j<=250;j+=full?25:10){
  line(c,x,oz+j*scale,x+w,oz+j*scale,'#a4ced81b');line(c,ox+j*scale,y,ox+j*scale,y+h,'#a4ced81b')
 }
 for(const b of r.boxes)if(!b.dead&&!b.y){
  if(!full&&(Math.abs(b.x-p.x)>54+b.w*.5||Math.abs(b.z-p.z)>54+b.d*.5))continue
  if(b.type==='tank'){circle(c,ox+b.x*scale,oz+b.z*scale,b.w*.5*scale,'#98aba8');continue}
  const deck=b.type==='deck',panel=b.type==='panel'
  fill(c,ox+b.minX*scale,oz+b.minZ*scale,b.w*scale,Math.max(b.d*scale,panel?1.5:.5),deck?'#8babba6e':panel?'#ffb555':b.h>2?'#a5b2b1ab':'#7b898d99')
 }
 for(const a of spans){
  if(!full&&(Math.abs(a.x-p.x)>54+a.dx||Math.abs(a.z-p.z)>54+a.dz))continue
  c.save();c.translate(ox+a.x*scale,oz+a.z*scale);if(a.cross)c.rotate(-Math.PI/2)
  const e=a.w*scale/2
  fill(c,-e,-a.len*scale,e*2,a.len*2*scale,'#d9aa5d77')
  for(const s of [-1,1]){
   line(c,s*e,-a.len*scale,s*e,a.len*scale,'#ecd398b7',1)
   for(const f of [.38,.63]){
    const v=(a.flat+a.run*f)*scale
    for(const m of [-1,1])line(c,m*e*.63,s*(v+1.2*scale),0,s*v,'#fff2bd',1.45)
   }
  }
  c.restore()
 }
 for(const f of dispatch.flights){
  const x=ox+f.x*scale,y=oz+f.z*scale
  fill(c,x,y-f.w*scale/2,f.run*scale,f.w*scale,'#d9aa5d99')
  for(const s of [-1,1])line(c,x+f.run*scale*.72,y+s*scale,x+f.run*scale*.38,y,'#fff2bd',1.3)
 }
 interiorMap(c,r,ox,oz,scale,full)
 if(full&&r.format===3){
  formats[3].bases.forEach(([u,v],t)=>{
   const bx=ox+u*scale,bz=oz+v*scale,color=r.team===t?blue:red
   circle(c,bx,bz,5,color);circle(c,bx,bz,8,color,1.5)
   label(c,t===r.team?'我方':'对方',bx,bz+20,13,color)
  })
 }
 if(full&&!r.format)for(let k=1;k<zones.length;k++){
  const a=zones[k-1],b=zones[k]
  c.setLineDash([5,5]);line(c,ox+a.x*scale,oz+a.z*scale,ox+b.x*scale,oz+b.z*scale,'#e7f2ff9e',1.85);c.setLineDash([])
 }
 if(full&&r.format===1){
  const hall=formats[1].zones[0]
  label(c,hall.label,ox+hall.x*scale,oz+hall.z*scale-21,14,white)
 }
 const marks=points(r)
 for(const [i,q] of marks.entries()){
  if(!r.format&&!full&&i!==r.phase)continue;
  const col=r.format===3?pointColor(q,r):r.format?gold:(i<r.phase?0:1)===r.team?blue:red;
  const tx=ox+q.x*scale,tz=oz+q.z*scale;
  circle(c,tx,tz,q.r*scale,col+'33');circle(c,tx,tz,q.r*scale,q.contested?gold:col,q.contested?2.6:1.2)
  const local=!full&&r.format===3,ratio=local?Math.max(1,Math.abs(tx-x-w/2)/(w/2-14),Math.abs(tz-y-h/2)/(h/2-14)):1
  const cx=x+w/2+(tx-x-w/2)/ratio,cz=y+h/2+(tz-y-h/2)/ratio
  if(!local||dist(p,q)>q.r)tag(c,full?tx:clamp(cx,x+14,x+w-14),full?tz:clamp(cz,y+14,y+h-14),q.id,col,full?20:14,q.owner!==-1)
  if(full){
   const left=r.format===2?q.id==='A':r.format===3?q.x<0:q.x>2
   if(r.format===3&&q.id==='B'){
    line(c,tx+10,tz-10,tx+21,tz-25,col,1.3)
    label(c,q.label,tx+25,tz-27,14,white,'left')
   }else label(c,q.label,tx+(left?-23:23),tz+1,14,white,left?'right':'left')
  }
 }
 if(r.vehicle?.hp>0&&!p.ride){const X=ox+r.vehicle.x*scale,Z=oz+r.vehicle.z*scale;fill(c,X-3,Z-5,7,10,'#e2e9be')}
 if(r.units){
  for(const a of r.units)if(a.i&&a.hp>0&&a.team===r.team){
   const tx=ox+a.x*scale,tz=oz+a.z*scale;
   if(a===r.carrier)circle(c,tx,tz,6,gold,2)
   circle(c,tx,tz,full?3.4:2.65,a===r.carrier?gold:green);circle(c,tx,tz,full?3.5:2.85,'#122d22',.8)
  }
  if(r.dropped&&r.attack===r.team)caseIcon(c,ox+r.dropped.x*scale,oz+r.dropped.z*scale,.68)
  c.save();c.translate(ox+p.x*scale,oz+p.z*scale);c.rotate(p.yaw);
  c.beginPath();c.moveTo(0,0);c.arc(0,0,full?25:42,-2.35,-.79);c.fillStyle='#ffffff33';c.fill();
  c.beginPath();c.moveTo(0,-10);c.lineTo(6,7);c.lineTo(0,4);c.lineTo(-6,7);c.closePath();c.strokeStyle='#071422';c.lineWidth=2;c.stroke();c.fillStyle=p===r.carrier?gold:white;c.fill();
  c.restore()
 }
 c.restore();c.strokeStyle='#cfecff6e';c.lineWidth=1;c.strokeRect(x+.5,y+.5,w-1,h-1);label(c,'N',x+13,y+14,15,white,'center','Barlow')
}
function caseIcon(c,x,y,scale){
 c.save();c.translate(x,y);c.scale(scale,scale)
 fill(c,-12,-8,24,17,'#0b1822');fill(c,-10,-6,20,13,gold)
 fill(c,-6,-9,12,3,gold);fill(c,-5,-6,2,13,dark);fill(c,3,-6,2,13,dark)
 c.restore()
}
function demolitionStatus(c,r,x){
 const atk=r.attack===r.team,own=r.operator?.team===r.team
 const duration=r.sent?7:4
 const holding=r.carrier===r.p
 const stopped=r.contest&&!!(r.sent||atk)
 const active=own&&r.focus
 let text
 if(stopped)text='区域争夺中'
 else if(active)text=r.focus.id+' 区  ·  '+(r.sent?'正在拆除':'正在安装')+'   '+(duration-r.channel).toFixed(1)+' s'
 else if(r.sent)text=r.station.id+' 区已安装  ·  '+(atk?'保护炸弹':'前往拆除')
 else if(!atk)text='防守 A 和 B 区'
 else if(r.dropped)text='炸弹掉落  ·  靠近拾取'
 else if(holding)text='你携带炸弹  ·  前往 A 或 B 区'
 else text='护送  '+(r.carrier?.name||'持包队友')
 const width=Math.max(130,text.length*15+30)
 fill(c,x-width/2,86,width,30,'#05141ed3')
 label(c,text,x,101,15,active&&r.sent?blue:holding||r.sent||r.dropped&&atk?gold:white)
 if(r.channel&&(active||stopped&&r.focus&&(r.sent?!atk:atk))){
  fill(c,x-width/2,116,width,3,dark)
  fill(c,x-width/2,116,width*clamp(r.channel/duration),3,r.sent?blue:gold)
 }
}
export function drawSight(c,x,y,w,h,r){
 const g=r.visualGun
 if(r.p.hp<=0||g.melee||r.p.ride||r.throwTime||r.swap||r.inspectTime)return
 if(r.scopeMix>.003){glass(c,x,y,w,h,r);return}
 if(r.cycling||r.reload||r.sprint>.5)return
 // A visible surface in range is required for the optional laser spot.
 if(r.ads<.62&&r.laserOn){
  const d=r.laserDistance?.()
  if(d>0){
   const size=clamp(h*.006/Math.sqrt(1+d*.16),1.2,5)
   const u=x+h*.018/Math.max(d,1),v=y+h*.027/Math.max(d,1)
   c.save();c.globalAlpha=(1-r.ads/.62)*clamp(1-d/100)
   const flare=c.createRadialGradient(u,v,0,u,v,size*4)
   const tint=g.laserColor??'#73ff54'
   flare.addColorStop(0,'#ffffff');flare.addColorStop(.23,tint+'cf');flare.addColorStop(1,tint+'00')
   circle(c,u,v,size*4,flare);circle(c,u,v,size*.55,'#ffffff');c.restore()
  }
 }
 // Iron sights are entirely physical. No HUD graphics on the open sight line.
 if(r.ads<.86||!g.reticle||g.scope)return
 c.save();c.globalAlpha=clamp((r.ads-.86)/.14)
 if(g.reticle==='vmx'){
  // Keep a small, sharp centre even over a white wall or a dark doorway.
  const dot=clamp(h/410,1.3,4.3)
  const bloom=c.createRadialGradient(x,y,0,x,y,dot*4.2)
  bloom.addColorStop(0,'#ff2a10cf');bloom.addColorStop(.27,'#ff20155e')
  bloom.addColorStop(.56,'#ff181823');bloom.addColorStop(1,'#ff181800')
  circle(c,x,y,dot*4.2,bloom)
  circle(c,x,y,dot*1.28,'#6a130e98')
  circle(c,x,y,dot,'#ff1c0c')
  circle(c,x,y,dot*.45,'#ffad6b')
  c.restore()
  return
 }
 const green=g.reticle==='green',ring=green||g.reticle==='ring',stockRing=g.factory&&ring&&!(g.mask&1)
 const s=clamp(h/720,.38,2.25),radius=stockRing?10:green?10.5:14,color=stockRing?'#ffad57':green?'#67f28d':'#ff4328'
 c.translate(x,y);c.scale(s,s)
 const tint=c.createRadialGradient(0,0,0,0,0,radius)
 tint.addColorStop(0,color+'77');tint.addColorStop(.45,color+'20');tint.addColorStop(1,color+'00')
 circle(c,0,0,radius,tint)
 c.shadowColor=color;c.shadowBlur=2*s
 if(ring){
  circle(c,0,0,radius,color,green?1.2:1.38)
  if(!stockRing)for(let j=0;j<4;j++){line(c,0,radius,0,radius+(green?2.8:5),color,1.5);c.rotate(PI/2)}
 }
 circle(c,0,0,ring?1.65:2.45,green?'#39e579':'#ff2911')
 circle(c,0,0,ring?.72:1.05,green?'#d0ffcd':'#ffce93')
 c.restore()
}
function glass(c,x,y,w,h,r){
 const bolt=r.visualGun.bolt, mix=r.scopeMix, radius=Math.min(w,h)*(bolt?.444:.438)*(1+.43*(1-mix))
 const recoil=Math.min(1,r.recoil||0)
 c.save()
 c.globalAlpha=mix
 c.fillStyle='#030609fc';c.beginPath();c.rect(0,0,w,h);c.arc(x,y,radius,0,PI*2,true);c.fill('evenodd')
 circle(c,x,y,radius+8,'#080c0f',18);circle(c,x,y,radius+6,'#36404a',1.9)
 circle(c,x,y,radius+1,'#637179',1.35)
 c.beginPath();c.arc(x,y,radius,0,PI*2);c.clip()
 const fade=c.createRadialGradient(x+radius*.07,y-radius*.04,radius*.51,x,y,radius)
 fade.addColorStop(0,'#0000');fade.addColorStop(.68,'#030b1218');fade.addColorStop(.90,'#050c146c');fade.addColorStop(1,'#05080af7')
 circle(c,x,y,radius,fade)
 c.beginPath();c.arc(x,y,radius-5,3.47,4.9);c.lineWidth=2.7;c.strokeStyle='#b4dfec54';c.stroke()
 if(recoil)circle(c,x,y,radius,'rgba(255,192,110,'+(.094*recoil**3)+')')
 c.translate(x,y)
 const mode=r.visualGun.reticle
 if(mode==='chevron'||mode==='grid'||mode==='mil'||mode==='horse'||mode==='annulus'){
  const scale=radius/300
  c.scale(scale,scale)
  const tone='#141719',light='#f14d20'
  if(mode==='annulus'){
   circle(c,0,0,16,'#f7edca99',5.4)
   circle(c,0,0,16,tone,3.8)
   circle(c,0,0,1.65,tone)
  }else if(mode==='horse'){
   for(const side of [-1,1]){
    line(c,side*300,0,side*91,0,tone,3.4)
    line(c,side*91,0,side*46,0,tone,1.32)
    for(let n=0;n<3;n++)line(c,side*(70+19*n),-4,side*(70+19*n),4,tone,1.35)
   }
   c.beginPath();c.arc(0,0,23,.78*PI,2.22*PI)
   c.strokeStyle=tone;c.lineWidth=6.3;c.stroke()
   c.strokeStyle=light;c.lineWidth=4.4;c.stroke()
   circle(c,0,0,2.7,tone);circle(c,0,0,2.05,light)
   line(c,0,12,0,120,tone,1.45)
   for(let n=0;n<5;n++){
    const y=20+14*n+n*n*1.5,b=13-1.9*n
    line(c,-b,y,b,y,tone,1.9)
   }
  }else if(mode==='chevron'){
   for(const side of [-1,1]){
    line(c,side*300,0,side*92,0,tone,3.2)
    line(c,side*92,0,side*48,0,tone,1.2)
    line(c,0,0,side*9,9,tone,4.6);line(c,0,0,side*9,9,light,3)
   }
   line(c,0,14,0,142,tone,1.45)
   for(let j=0;j<6;j++){
    const y=19+12*j+j*j*1.75,a=14-j*1.82
    line(c,-a,y,a,y,tone,1.65)
    if(j%2)label(c,String(j+3),a+9,y,10,tone)
   }
  }else{
   for(let j=0;j<4;j++){
    line(c,0,5,0,300,tone,1.12);line(c,0,191,0,300,tone,4.3)
    for(let i=1;i<=8;i++){
     const y=i*20,a=i%5?4:8
     if(mode==='mil'&&i%5)circle(c,0,y,2.25,tone)
     else line(c,-a,y,a,y,tone,1.22)
     if(mode==='grid'){
      line(c,-2,y-10,2,y-10,tone,1)
      if(j===0)for(let b=1;b<=i;b++)for(let v of [-1,1])circle(c,b*v*18,y,b===i?1.55:.92,tone)
     }
    }
    c.rotate(PI/2)
   }
   circle(c,0,0,1.85,mode==='grid'?light:tone)
  }
  label(c,r.visualGun.zoom+'×',0,232,14,'#ced7cd','center','Barlow')
  c.restore();return
 }
 // Original scope markings.
 const ink='#101411'
 c.shadowBlur=1;c.shadowColor='#d2c9ad'
 line(c,-radius,0,radius,0,ink,1.44);line(c,0,-radius,0,radius,ink,1.42)
 if(r.visualKit===5){
  for(const v of [-1,1])line(c,v*radius*.42,0,v*radius,0,ink,4.1)
  line(c,0,radius*.27,0,radius,ink,4.8)
 }else{
  for(let i=-5;i<=5;i++)if(i){
   const u=i*radius*.099
   line(c,u,-3.5,u,3.5,ink,1.4);line(c,-3.5,u,3.5,u,ink,1.4)
  }
  for(let j=0;j<4;j++){line(c,radius*.64,0,radius,0,ink,5);c.rotate(PI/2)}
 }
 c.restore()
}
// The simulation owns healing. The pulse follows missing health, so it
// clears on recovery, pauses with the match and never changes camera motion.
function woundEdges(c,w,h,r,layers){
 const p=r.p,loss=clamp(1-p.hp/100)
 if(!loss||p.ride)return
 const age=Math.max(0,r.time-p.lastDamage),flash=clamp(1-age/.48)**2
 const breath=.85-.15*Math.cos(age*3.5)
 const wound=r.format===2?0:loss*(.19+.52*loss)*breath
 const alpha=wound+(1-wound)*flash*.64
 if(alpha<.002)return
 c.save();c.globalAlpha*=alpha
 c.drawImage(layers.wound??=cueLayer(384,384,woundMask),0,0,w,h);c.restore()
}
function woundMask(c){
 c.translate(192,192);c.scale(192,192)
 const edge=c.createRadialGradient(0,0,.55,0,0,1.42)
 edge.addColorStop(0,'#790e0c00');edge.addColorStop(.29,'#a41b1115')
 edge.addColorStop(.52,'#ce241778');edge.addColorStop(.76,'#961008d4')
 edge.addColorStop(1,'#51060a')
 fill(c,-1,-1,2,2,edge)
}
// Optical centres of the armory paths. Short weapons keep their proportions
// and the names move closer together, without stretching the gun or blade.
const feedShapes={
 0:[117,46,.32],1:[115,47,.33],2:[118,41,.35],3:[115,45,.38],4:[121,44,.31],
 5:[118,41,.35],6:[118,42,.33],7:[118,44,.33],8:[113,45,.32],9:[115,44,.38],
 10:[118,43,.29],11:[120,43,.27],13:[118,43,.31],14:[118,42,.30],
 15:[117,43,.31],16:[118,43,.32],17:[116,45,.30],18:[118,41,.32],
 19:[118,43,.34],20:[118,42,.33],frag:[117,46,.35],rpg:[118,42,.33]
}
// Each row stretches one of two gradients. Baking these as strips also
// keeps the first translucent fade off the browser's gradient shader path.
const feedBackground=[]
function feedBand(own){
 return feedBackground[+own]??=cueLayer(256,1,c=>{
  const bg=c.createLinearGradient(0,0,256,0)
  bg.addColorStop(0,'#07121c00')
  bg.addColorStop(.17,own?'#081620ce':'#08162090')
  bg.addColorStop(1,own?'#0d1b25de':'#07131db0')
  fill(c,0,0,256,1,bg)
 })
}
function killRow(c,k,r,w,i){
 const age=r.time-k.t,own=k.a===r.p&&k.v!==r.p
 const key=k.source===12||k.source==='rpgBlast'?'rpg':k.source
 const [cx,cy,scale]=feedShapes[key]||feedShapes[0]
 const half=key==='frag'?11:key===3||key===9?24:key===11?26:key===16?22:key===17?29:Math.ceil(113*scale)
 const accent=k.head?'#ffcf6a':own?'#ffffff':'#e1e9ed'
 const tint=a=>a===r.p?'#fff3cd':a.team===r.team?'#a3dcff':'#ffad97'
 c.save()
 c.globalAlpha*=clamp((4.5-age)/.64)
 c.translate(w-20+12*(1-clamp(age/.16))**3,49+i*31)
 c.font='700 15px '+font
 const end=-12,start=end-Math.ceil(c.measureText(k.v.name).width)
 const gx=start-12-half-(k.head?20:0),ax=gx-half-12
 const left=ax-Math.ceil(c.measureText(k.a.name).width)-24
 c.drawImage(feedBand(own),left,-14,-left,28)
 if(own)fill(c,-2,-14,2,28,gold)
 label(c,k.a.name,ax,.5,15,tint(k.a),'right')
 label(c,k.v.name,end,.5,15,tint(k.v),'right')
 itemGlyph(c,key,gx-cx*scale,-cy*scale,scale,accent)
 if(k.head){
  const x=start-17
  circle(c,x,0,5,accent,1.4)
  for(const sign of [-1,1]){
   line(c,x+sign*3,0,x+sign*8,0,accent,1.5)
   line(c,x,sign*3,x,sign*8,accent,1.5)
  }
 }
 c.restore()
}
// Timers and scores can change on the last simulation tick, after the
// last rendered weapon pose. Keep them off the frozen sight / reticle.
function matchStatus(c,r,x,w,touch){
 const p=r.p,q=r.zone,alive=p.hp>0,hud=(...args)=>label(c,...args)
 const attackColor=r.team?red:blue,defColor=r.team?blue:red;
 const width=Math.min(454,w*(touch?.56:.72))
 // Keep the timer and both team totals legible against bright cloud and smoke.
 const extent=width*.5,cap=width*.275
 const grad=c.createLinearGradient(x-extent,0,x+extent,0)
 grad.addColorStop(0,'#0616233d');grad.addColorStop(.12,'#071723d9')
 grad.addColorStop(.5,'#071723ec');grad.addColorStop(.88,'#071723d9');grad.addColorStop(1,'#0616233d')
 c.fillStyle=grad;c.beginPath();c.moveTo(x-extent,14);c.lineTo(x+extent,14)
 c.lineTo(x+extent-14,76);c.lineTo(x-extent+14,76);c.closePath();c.fill()
 fill(c,x-extent+14,14,extent-cap-14,3,r.format?blue:attackColor)
 fill(c,x+cap,14,extent-cap-14,3,r.format?red:'#e0e9ebbd')
 for(const sign of [-1,1])line(c,x+sign*cap,26,x+sign*cap,64,'#bfd9ea4d')
 if(r.format){
  const signal=r.format===2,slot=.365*width
  const bar=width*.17
  for(const [i,color] of [[0,blue],[1,red]]){
   const score=r.scores[i?1-r.team:r.team],start=x+(i?1:-1)*slot-bar/2
   fill(c,start,73,bar,3,'#acc2d238')
   const length=bar*clamp(score/r.rules.cap)
   fill(c,i?start+bar-length:start,73,length,3,color)
  }
  hud(r.scores[r.team],x-slot,35,27,blue,'center','Barlow')
  hud(r.scores[1-r.team],x+slot,35,27,red,'center','Barlow')
  hud(signal?'我方  '+r.living[r.team]+' 人':r.format===3?'我方  +'+r.held[r.team]:'我方',x-slot,59,13,white)
  hud(signal?'对方  '+r.living[1-r.team]+' 人':r.format===3?'对方  +'+r.held[1-r.team]:'对方',x+slot,59,13,white)
  if(r.pauseLeft)hud((r.set===6?'换边  ':'下一回合  ')+Math.ceil(r.pauseLeft)+' s',x,35,17,gold)
  else hud(time(r.left),x,34,25,r.sent||r.left<16?gold:white,'center','Barlow')
  if(r.format===3)statusBar(c,r,x,alive)
  else hud(signal?'第 '+r.set+' 回合  ·  '+sideName(r):'团队竞技  ·  60 分',x,60,14)
  if(signal){
   if(r.pauseLeft){
    const [result,reason]=r.lastSet.split('  ·  '),ink=result==='回合胜利'?'#ffebbc':'#ede6df'
    const glow=c.createLinearGradient(x-200,0,x+200,0)
    ;['#04101800','#05131bc4','#041018eb','#05131bc4','#04101800'].forEach((color,i)=>glow.addColorStop(i/4,color))
    fill(c,x-200,85,400,74,glow)
    for(const sign of [-1,1])fill(c,x+sign*98-28,112,56,1,ink)
    hud(result,x,112,24,ink)
    hud(reason,x,140,14,white)
   }else demolitionStatus(c,r,x)
  }
 }else{
  const dir=r.team?'防守':'进攻',left=r.tickets,slot=.36*width;
  hud(left,x-slot,35,26,attackColor,'center','Barlow');
  hud('增援',x-slot,59,13,white);
  hud(time(r.left),x+slot,35,24,white,'center','Barlow');hud('剩余时间',x+slot,59,13,white);
  const gap=Math.min(36,width*.45/(zones.length-1))
  for(const [i,zone] of zones.entries())tag(c,x+(i-(zones.length-1)/2)*gap,36,zone.id,i<r.phase?attackColor:defColor,i===r.phase?Math.min(22,gap*.68):Math.min(16,gap*.61),i<=r.phase);
  hud(dir+'  ·  '+q.label,x,64,15);
  fill(c,x-99,79,198,6,'#06121bc9');fill(c,x-98,80,196,4,defColor);fill(c,x-98,80,196*r.progress,4,attackColor);
  for(const step of [1/3,2/3])fill(c,x-99+196*step,79,2,6,r.secured>=step?white:'#091e29')
  if(dist(p,q)<q.r&&alive){
   const ad=r.inside[0]-r.inside[1];
   hud((ad>0?'正在占领':ad<0?'正在防守':'双方争夺')+'   '+Math.round(r.progress*100)+'%',x,107,16,ad>0?attackColor:ad<0?defColor:white)
  }
 }
}
function drawStrip(state,r,w,scale,ratio){
 const {strip,bar,touch}=state
 // The widest bar is 454 units. The inter-round banner ends at y = 159.
 const unit=scale*ratio,width=Math.ceil(228*unit)*2,height=Math.ceil(162*unit)
 if(strip.width!==width||strip.height!==height||state.barRatio!==ratio){
  strip.width=width;strip.height=height;state.barRatio=ratio
  strip.style.width=width/ratio+'px';strip.style.height=height/ratio+'px'
 }
 bar.setTransform(unit,0,0,unit,0,0)
 bar.clearRect(0,0,width/unit,height/unit)
 matchStatus(bar,r,width/(2*unit),w,touch)
}
export class Interface{
 constructor(canvas,touch,strip,replay){
  this.strip=strip;this.bar=strip?.getContext('2d',{willReadFrequently:true});this.replay=replay
  this.canvas=canvas;this.c=canvas.getContext('2d');this.touch=touch;this.reset()
 }
 reset(){
  this.selector=null
  this.killfeed=[];this.msg=[];this.damage=new DamageIndicator();this.confirmation=new Confirmation();this.prompt=0;this.text='';this.map=false;this.scores=false
 }
 event(k,e,r){
  const t=r.time;
  if(k==='fireMode')this.selector={at:t,single:e.single}
  if(k==='death'||k==='respawn'||k==='switch'||k==='set')this.selector=null
  if(k==='death'||k==='respawn'){this.confirmation.reset();this.damage.reset()}
  if(k==='kill'){
   if(e.a===r.p&&e.v!==r.p&&r.p.hp>0)this.confirmation.register(t,e)
   this.killfeed.unshift({t,v:e.v,a:e.a,head:e.head,source:e.source});this.killfeed.length=Math.min(4,this.killfeed.length)
  }else if(k==='hit'){
   this.confirmation.hit(t,e)
  }else if(k==='control'){
   this.msg.push({t:t+2.65,txt:e.id+'  '+e.label+'  ·  '+(e.neutral?'已转为中立':e.team===r.team?'我方占领':'对方占领')})
   if(this.msg.length>2)this.msg.shift()
  }else if(k==='vehicleHit'){
   this.msg.push({t:t+1.35,txt:e.destroyed?'装甲车已摧毁':'装甲受损'})
  }else if(k==='hurt')this.damage.register(t,r.p,e.a)
  else if(k==='zone'||k==='respawn'){
   this.msg.push({t:t+2.8,txt:k==='zone'?(r.team?'防线后撤  ·  守住 ':'突破成功  ·  进攻 ')+r.zone.id+'  '+r.zone.label:'重新部署  ·  '+r.gun.name});if(this.msg.length>3)this.msg.shift()
  }
 }
 draw(r,view,ms,cfg){

  const c=this.c,cv=this.canvas,ratio=Math.min(1.5,devicePixelRatio||1);
  let scale=clamp(Math.min(innerWidth/1330,innerHeight/820),.68,1.38);
  if(innerWidth<560)scale=.62;
  const w=innerWidth/scale,h=innerHeight/scale,x=w/2,y=h/2;
  if(cv.width!==Math.round(innerWidth*ratio)||cv.height!==Math.round(innerHeight*ratio)){cv.width=Math.round(innerWidth*ratio);cv.height=Math.round(innerHeight*ratio)}
  c.setTransform(scale*ratio,0,0,scale*ratio,0,0);c.clearRect(0,0,w,h);
  const t=r.time,p=r.p,q=r.zone,alive=p.hp>0,scope=r.scoped;
  const hud=(...args)=>label(c,...args);
  let fog=c.createRadialGradient(x,y,Math.min(w,h)*.27,x,y,Math.hypot(x,y));
  fog.addColorStop(0,'#03132100');fog.addColorStop(.75,'#03121e0b');fog.addColorStop(1,'#01091361');c.fillStyle=fog;c.fillRect(0,0,w,h);
  const fallen=!alive&&r.downBody&&!r.ready
  if(this.strip){
   const covered=!!fallen||this.map||this.scores
   if(this.strip.hidden!==covered)this.strip.hidden=covered
   if(!covered)drawStrip(this,r,w,scale,ratio)
  }
  if(this.replay&&r.replaying){
   const text=!alive&&!fallen?(r.format===2?'等待下回合':'重新部署  '+Math.max(0,p.dead).toFixed(1)+' s'):'本局回放'
   if(text!==this.replay.textContent)this.replay.textContent=text
  }
  if(fallen)return
  const operating=r.format===2&&p===r.operator
  if(alive&&!operating&&!p.ride&&!p.climb&&r.scopeMix<.992)view.drawGlass?.(c,w,h)
  if(alive&&!operating&&!p.climb)drawSight(c,x,y,w,h,r)
  if(alive){
   // Nearest visible marker wins when silhouettes overlap in a scope.
   const marked=[]
   const friends=r.units.filter(a=>a.i&&a.team===r.team&&a.hp>0)
   if(r.ads>.4)friends.sort((a,b)=>dist(a,p)-dist(b,p))
   for(const a of friends){
    let d=dist(a,p);if(d>56||d<1.35)continue;
    const [u,v,on]=view.project(a.x,(a.markerY||1.85)+.02,a.z),px=u/scale,py=v/scale-11;
    if(!on||px<15||px>w-15||py<85||py>h||!clear(r.boxes,r.sight,a,r.eye,a.y+1.78-.38*a.duck))continue;
    if(scope&&Math.hypot(px-x,py-y)>.38*Math.min(w,h))continue;
    const compact=r.ads>.4&&Math.hypot(px-x,py-y)<130
    const len=compact?5:clamp(9-d*.1,4,8)
    const labelY=compact&&Math.abs(px-x)<33&&Math.abs(py-y)<46?y-49:py
    if(marked.some(m=>Math.abs(m.x-px)<(compact?28:19)&&Math.abs(m.y-labelY)<(compact?49:18)))continue
    if(compact&&scope&&marked.some(m=>m.compact&&Math.abs(m.x-px)<23))continue
    marked.push({x:px,y:labelY,compact})
    c.lineWidth=1.8;c.beginPath();c.moveTo(px-len,labelY-4);c.lineTo(px,labelY+1);c.lineTo(px+len,labelY-4);c.strokeStyle='#0b2323';c.lineWidth=4.4;c.stroke();c.strokeStyle=a===r.carrier?gold:green;c.lineWidth=2.7;c.stroke();
    if(!compact&&d<14&&r.ads<.5)hud(a.name,px,py-16,13,green)
   }
   const objectiveLabels=[]
   const objectives=r.format?points(r):[q]
   const recover=r.dropped&&r.attack===r.team
   for(const q of (recover?[r.dropped,...objectives]:objectives)){
   const dropped=q===r.dropped
   let d=dist(p,q),[u,v,on]=view.project(q.x,dropped?q.y+1.2:4.6+deckAt(q.x,q.z),q.z);
   let px=u/scale,py=v/scale;
   const inside=d<q.r,off=!on||px<42||px>w-42;
   if(!inside&&r.ads<.7){
    if(off){
     let angle=Math.atan2(q.x-p.x,p.z-q.z)-p.yaw;px=Math.sin(angle)>0?w-47:47;py=y-42
    }
    px=clamp(px,47,w-47);py=clamp(py,153,h-165);
    if(Math.abs(px-x)<68&&py>y-102&&py<y+104)py=y-105
    for(const offset of [0,69,-69,138,-138]){
     if(Math.abs(px-x)<68&&Math.abs(py+offset-y)<104)continue
     if(this.damage.overlaps(px-x,py+offset-y+12,t,p.yaw))continue
     if(py+offset>105&&py+offset<h-88&&!objectiveLabels.some(m=>Math.abs(px-m.px)<54&&Math.abs(py+offset-m.py)<64)){
      py+=offset;break
     }
    }
    objectiveLabels.push({px,py})
    c.globalAlpha=.91*clamp(1-r.ads*1.55);
    if(q.contested)circle(c,px,py,19,gold,1.6)
    if(dropped)caseIcon(c,px,py,1.15)
    else tag(c,px,py,q.id,r.format===3?pointColor(q,r):r.format?gold:r.team?blue:red,r.format===3?21:25,q.owner!==-1);
    hud((dropped&&Math.abs(q.y-p.y)>2?(q.y>p.y?'↑ ':'↓ '):'')+Math.round(d)+' m',px,py+32,14);c.globalAlpha=1
   }
   }
   if(p.ride){
    for(let a=0;a<4;a++){c.save();c.translate(x,y);c.rotate(a*PI/2);line(c,32,64,64,64,green,1.6);line(c,64,64,64,32,green,1.6);c.restore()}
    circle(c,x,y,13,green,1.3);
    hud(Math.abs(r.vehicle.v*3.6).toFixed()+' km/h',x-123,y+68,17,green)
   }
   const drop=r.nearbyDrop(),ladder=r.ladder
   if(ladder&&(!drop||p.climb)){
    const top=p.y===ladder.h
    const hint=p.climb?(this.touch?'上推 / 下拉　跳跃离梯':'W / S  上下　空格离梯'):
     top?(this.touch?'下拉　下梯':'S　下梯'):(this.touch?'上推　攀爬':'W　攀爬')
    const half=p.climb?105:66,base=this.touch?h*.67:h-132
    fill(c,x-half,base-16,2*half,32,'#07131dce')
    fill(c,x-half,base-16,3,32,gold)
    hud(hint,x,base,15)
   }else if(drop){
    const same=r.items.includes(drop.id),base=this.touch?h*.67:h-132
    const prompt=(this.touch?'':'X   ')+(same?'备弹 +'+(drop.mag+drop.spare):'拾取')+'    '+kits[drop.id].name
    const [cx,cy]=feedShapes[drop.id]
    fill(c,x-128,base-17,256,34,'#07131dd9')
    itemGlyph(c,drop.id,x-85-cx*.29,base-cy*.29,.29,gold)
    hud(prompt,x+39,base,15)
   }else if(p.ride||r.ads<.32&&!r.cycling&&r.vehicle.hp>0&&dist(r.vehicle,p)<5.6){
    let str=p.ride?'V   离开装甲车':'V   驾驶装甲车';
    if(this.touch)str=p.ride?'点按载具键下车':'点按载具键上车';
    fill(c,x-86,h-148,172,32,'#091720b9');hud(str,x,h-132,15)
   }
   this.damage.draw(c,x,y,t,p.yaw)
   woundEdges(c,w,h,r,this)
  }
  if(alive)this.confirmation.draw(c,x,y,t)
  if(alive&&!operating){
   const left=fuseLeft(r),age=this.selector?t-this.selector.at:Infinity
   const pos=y+Math.min(148,h*.21)
   if(left>0){
    const color=left<.7?red:gold
    c.save();c.translate(x,pos)
    fill(c,-52,-19,104,38,'#06131cce')
    circle(c,-30,0,11,'#cddde23d',2.5)
    c.beginPath();c.arc(-30,0,11,-PI/2,PI*(2*left/cast.fuse-.5))
    c.strokeStyle=color;c.lineWidth=2.5;c.stroke()
    hud(left.toFixed(1),4,0,23,color,'center','Barlow')
    hud('秒',31,0,13);c.restore()
   }else if(age<1.25&&r.canSelectFire&&!r.throwTime){
    c.save()
    c.globalAlpha=clamp((1.25-age)/.28)
    c.translate(x,pos+5*(1-clamp(age/.12)))
    fill(c,-47,-16,94,32,'#05131cc4')
    c.save();c.transform(1,0,-.22,1,0,0)
    for(let j=-1;j<=1;j++)fill(c,-22+6*j,-6,3,12,j&&this.selector.single?'#ffffff36':gold)
    c.restore()
    hud(this.selector.single?'单发':'连发',13,0,15)
    c.restore()
   }
  }
  if(!this.strip)matchStatus(c,r,x,w,this.touch)
  // Local bearings
  if(alive&&w>800&&!this.touch&&!operating){
   let deg=(p.yaw*180/PI%360+360)%360;
   for(let i=Math.floor(deg/5)-9;i<deg/5+10;i++){
    let a=(i*5+360)%360,px=x+(i*5-deg)*3.65;
    c.globalAlpha=clamp(1-Math.abs(px-x)/180);
    if(!(i%3))hud(a%90?String(a):['北','东','南','西'][a/90],px,h-43,14);
    line(c,px,h-28,px,h-23,white)
   }c.globalAlpha=1;line(c,x,h-35,x,h-19,gold,2);if(p.ride){const diff=Math.atan2(Math.sin(r.vehicle.yaw-p.yaw),Math.cos(r.vehicle.yaw-p.yaw));hud('车头',x+clamp(diff*195,-167,167),h-62,13,green)}
  }
  const side=30,base=h-31,mini=this.touch?106:w<770?130:180;
  if(alive&&!this.touch)chart(c,r,side,base-mini,mini,mini,false);
  if(alive&&!this.touch){
   const room=roomAt(p.x,p.z),roof=roofAt(p.x,p.z)
   const floor=galleries[room],storey=floor?(flightAt(floor,p.x,p.z)?' · 楼梯':p.y>=upperLevel-.25?' · 2F':' · 1F'):''
   const local=p.climb?(p.climb.ladder.s>0?'西库':'东库')+' · 直梯':roof?(p.y>=roof.h-.1?roof.name:roof.name.slice(0,2)+' · 外梯'):room>=0?['西侧维修库','转运大厅','港务中心','北堤泵房'][room]+storey:
    dispatchFloor(p.x,p.z)!==undefined?'闸口调度台':overhang(p.x,p.z,p.y)<Infinity?'桥下通道':deckAt(p.x,p.z,p.y)>.1?(spanAt(p.x,p.z)?.name||'引桥'):dist(p,q)<q.r?q.label:sectorName(p)
   const head=base-mini-32
   fill(c,side,head,mini,32,'#071a26e3')
   fill(c,side,head,3,32,gold)
   hud(local,side+10,head+16,mini<150?12:14,white,'left')
   c.strokeStyle='#c6d6dc87';c.lineWidth=1;c.strokeRect(side+mini-28.5,head+7.5,19,17)
   hud('M',side+mini-19,head+16,13,white)
  }
  if(alive){
   const meter=p.ride||r.format===2,extra=meter?26:0
   const ts=this.touch?.79:1,hy=this.touch?(w<735?258:143):base
   c.save();c.translate(w-side,hy);c.scale(ts,ts);c.translate(0,-extra)
   const lean=Math.abs(p.lean)>.17?(p.lean<0?'左侧头':'右侧头'):''
   const pose=p.slideTime?'滑铲':p.flat?(p.moving>.3?'匍匐':'卧姿'):p.duck>.64?'蹲姿':''
   if(!p.ride&&(pose||lean)){
    const status=[pose,lean,p.flat&&!this.touch?'Ctrl 起身':''].filter(Boolean).join('  ·  ')
    c.font='700 14px '+font
    const len=Math.ceil(c.measureText(status).width)+24,py=this.touch?extra+16:-118
    fill(c,-len,py-12,len,24,'#03111ca3');hud(status,-len/2,py,14,white)
   }
   if(!this.touch&&!p.ride&&!operating&&!p.climb){
    const count=r.slotOrder.length,step=228/(count+(r.format?0:1))
    for(let i=0;i<count;i++){
     const active=!r.launcher&&r.number===i+1,left=-228+i*step
     const tint=active?gold:'#d7e2e8'
     fill(c,left,-102,step-1,25,active?'#152637ec':'#071926b9')
     if(active)fill(c,left,-79,step-1,2,gold)
     hud(String(i+1),left+10,-90,14,tint,'center','Barlow')
     itemGlyph(c,r.items[r.slotOrder[i]],left+step/2-11,-97,.16,tint)
    }
    if(!r.format){
     fill(c,-step,-102,step,25,r.launcher?'#152637ec':'#071926b9')
     if(r.launcher)fill(c,-step,-79,step,2,gold)
     hud('5  RPG',-step/2,-90,13,r.launcher?gold:r.rounds?white:gray,'center','Barlow')
    }
   }
   const plate=c.createLinearGradient(-228,0,0,0)
   plate.addColorStop(0,'#07182496');plate.addColorStop(1,'#071623dd')
   const top=operating||p.climb?0:-76
   fill(c,...panelRect(c,-228,top,228,extra-top),plate)
   if(!operating&&!p.climb){
    hud(r.gun.name,-213,-59,18,white,'left','Barlow,'+font)
    const status=support(r)>.9?'脚架展开':r.gun.mask?sightName(r.gun)+(r.gun.laser?(r.laserOn?' · L 开':' · L 关'):''):r.gun.type
    hud(p.ride?'车载炮':status,-14,-59,13,r.laserOn?r.gun.laserColor??green:'#c7d6df','right')
    if(r.launcher){
     const waiting=r.rpgReady-t
     hud(String(r.rounds).padStart(2,'0'),-214,-27,41,r.rounds?white:gold,'left','Barlow')
     hud(!r.rounds?'已用尽':waiting>0?'装填 '+waiting.toFixed(1)+' s':'火箭弹',-164,-25,14,gold,'left')
    }else if(r.gun.melee){
     itemGlyph(c,r.activeKit,-216,-41,.32,white)
     hud(this.touch?'检视':'F 检视',-135,-25,13,'#cedde6','left')
    }else{
     const supply=r.supply[r.mag],low=supply<=r.gun.mag*.22
     hud(String(supply).padStart(2,'0'),-214,-27,44,low?gold:white,'left','Barlow')
     const offset=supply>=100?-148:-165
     if(r.canSelectFire)hud((this.touch?'':'B  ')+(r.isSingle?'单发':'连发'),offset,-38,12,r.isSingle?gold:'#c5d4db','left')
     hud('/ '+r.reserve[r.mag],offset,-19,21,'#c5d4db','left','Barlow')
    }
    if(p.ride){
     if(r.units.some(a=>a.tracking>.34&&a.hp>0))hud('RPG 瞄准中',-14,-26,15,red,'right')
    }else if(r.launcher)hud(this.touch?'收起':'5 收起',-14,-26,14,gray,'right')
    else{
     if(!this.touch)hud('G',-76,-25,14,'#c5d4db','center','Barlow')
     itemGlyph(c,'frag',-83,-35,.23,white)
     hud('× '+r.frags,-14,-25,17,r.frags?white:gray,'right')
    }
   }
   if(meter){
    const hp=clamp(p.ride?r.vehicle.hp/armorHP:p.hp/100),tint=hp<.35?red:p.ride?blue:white
    if(p.ride)hud('装甲',-213,10,13,tint,'left')
    else{fill(c,-213,8,12,4,tint);fill(c,-209,4,4,12,tint)}
    const start=p.ride?-179:-192
    for(let i=0;i<5;i++){
     const x=start+i*25
     fill(c,x,7,23,6,'#c5d1d84d');fill(c,x,7,23*clamp(hp*5-i),6,tint)
    }
    hud(String(Math.ceil(p.ride?hp*100:p.hp)),-14,10,20,tint,'right','Barlow')
   }
   c.restore()
  }
  this.killfeed=this.killfeed.filter(k=>t-k.t<4.5);
  if(w>900&&!this.touch)this.killfeed.forEach((k,i)=>killRow(c,k,r,w,i))
  this.msg=this.msg.filter(m=>m.t>t);if(alive)this.msg.forEach((m,j)=>{c.globalAlpha=clamp((m.t-t)*1.7);hud(m.txt,x,h-98-24*j,16,white);c.globalAlpha=1});

  if(alive&&!cfg.fps&&!r.replaying&&!this.touch&&t<4.5&&r.ads<.2&&w>910){
   c.globalAlpha=clamp(4.5-t);fill(c,26,54,219,93,'#04141cbb');fill(c,26,54,3,93,gold)
   hud('WASD  移动     Shift  冲刺',39,75,14,white,'left')
   hud('C  蹲 / 滑铲     Ctrl  卧倒',39,100,14,white,'left')
   hud('Q / E  侧头      H  操作',39,125,14,white,'left');c.globalAlpha=1
  }
  if(!alive){
   const fade=c.createLinearGradient(0,0,0,h)
   fade.addColorStop(0,'#04101944');fade.addColorStop(.47,'#0a162126');fade.addColorStop(1,'#041018e3')
   fill(c,0,0,w,h,fade)
   const ally=r.watchingAlly
   if(ally){
    fill(c,x-142,121,284,35,dark)
    hud('观战  '+ally.name+'   ·   '+Math.ceil(ally.hp)+' HP'+(!this.touch&&!r.replaying?'    Q / E  切换':''),x,138,14,green)
   }
  }
  if(this.map){
   let height=Math.min(h*.84,w*1.51),width=height*.59
   fill(c,0,0,w,h,'#00101ada')
   const plans=r.format===3&&height>430&&w>width+315
   const column=plans?Math.min(286,w-width-72):0,left=x-(width+column+(plans?16:0))/2
   chart(c,r,left,y-height*.5,width,height,true)
   if(plans)floorPlans(c,r,left+width+16,y-height*.5,column,height)
   hud('东岬港   /   '+coast.x*2+' × '+coast.z*2+' m   /   M  关闭地图',x,h-24,17)
  }
  if(this.scores){
   fill(c,0,0,w,h,'#06141def');const sw=Math.min(1080,w*.92),row=Math.min(33,h/21.5);
   for(let i=0;i<2;i++){
    const lx=x-sw/2+sw*i/2,rx=lx+sw*.47;
    hud(i?'敌军':'我军',lx,h*.09,23,i?red:blue,'left');
    if(r.format===3)hud('占领',lx+(rx-lx)*.5,h*.09,15)
    for(const [str,off] of [['击杀',.64],['助攻',.78],['阵亡',.92]])hud(str,lx+(rx-lx)*off,h*.09,15);
    r.units.filter(a=>(a.team===r.team?0:1)===i).sort((a,b)=>(r.format===3?b.captures-a.captures:0)||b.kills-a.kills||b.assists-a.assists||a.deaths-b.deaths).forEach((a,k)=>{
     const y0=h*.157+k*row,col=a.i?white:gold;
     fill(c,lx,y0-row*.46,rx-lx,row*.92,a.i?'#edf8ff0a':'#ff934728');
     hud(a.name,lx+11,y0,15,col,'left');
     if(r.format===3)hud(a.captures,lx+(rx-lx)*.5,y0,16,col,'center','Barlow')
     ;[a.kills,a.assists,a.deaths].forEach((n,j)=>hud(''+n,lx+(rx-lx)*(.64+.14*j),y0,16,col,'center','Barlow'))
    })
   }
  }
 }
}
