import {lots,parkingPins} from './parking.js'
import {cloudPlaces} from './cloud-district.js'
import {endStreets} from './access.js'
import {setupAtlas,resetAtlas,atlasFocus,shown,atlasFilter,clearFocus} from './atlas.js'
import {retail} from './retail.js'
import {cloudBuildings,heightReference,parkReference,onCloudWalk,inPark,drawParkPlan} from './cloud-park.js'
import {ARTS,works,hallSource} from './civic.js'
import {roadLabel,laneBoundary} from './streets.js'
import {corners} from './city.js'
import {platforms,markets} from './network.js'
import {indoorMap} from './service-ui.js'
import {clearance,surfaces} from './dynamics.js'
import {fleet} from './motors.js'
import {material} from './city.js'
import {approaches,phase,speedLimits,rules,ruleName} from './signals.js'
let worldTime=0
import {PI,T,C,S,clamp} from './geo.js'
import {road,hits,inside,markedCrossings,street,project,nearRoad,pointIn} from './city.js'
import {outline,coverage,stationData,paths,roads,buildings,land,bridges,pois,bounds} from './geodata.js'
export const $=id=>document.getElementById(id)
const dial=$('dial');
const pos=a=>[100+91*C(a),100+91*S(a)].join(' ');
const begin=PI*.727,range=PI*1.546;
const path=(p,q,color,w,id='')=>'<path id="'+id+'" d="M '+pos(begin+p*range)+' A91 91 0 '+(q-p>.6468?1:0)+' 1 '+pos(begin+range*q)+'" stroke="'+color+'" stroke-width="'+w+'" />';
let markup=path(0,1,'#effaff62',5.2);
for(let j=0;j<=50;j++){let a=begin+range*j/50,l=j%5==0?9:4;
 markup+='<line x1="'+(100+81*C(a))+'" y1="'+(100+81*S(a))+'" x2="'+(100+(81-l)*C(a))+'" y2="'+(100+(81-l)*S(a))+'" stroke="'+(j%5==0?'white':'#ffffff91')+'" stroke-width="'+(j%5==0?'2.3':'1.5')+'"/>'}
dial.innerHTML=markup+path(0,.029,'#c5fc62',6.4,'arc');
let meterKey='',lastGear,last=-1,nextMap=0,oldName,lastHold=false;
export function hud(pos,car,drive,time,force=false){
 worldTime=time;let n=Math.round(Math.abs(car.v)*3.6)
 if(drive&&!car.bus){
  const energy=car.brake&&n>0?-(car.controls?.brake??1):car.controls?.gas??0
  const pct=Math.round(Math.abs(energy)*28),regen=energy<0
  const label=car.stopped?'HOLD':regen?(car.model===4?'BRAKE':'CHG'):['EV','PLAID','HYBRID','EV','V12'][car.model]
  const key=car.model+' '+pct+' '+label
  if(meterKey!==key){
   meterKey=key
   const color=regen?'#71f8c9':['#8ce6ff','#e6edf2','#f3dba7','#6ee9ee','#f3c899'][car.model]
   $('speed').style?.setProperty('--tone',color)
   $('arc').setAttribute('stroke',color);$('modeRead').textContent=label
   if($('driveFill').style)$('driveFill').style.width=(pct/28*100)+'%'
  }
 }
 if(last!==n||force||lastHold!==car.stopped||lastGear!==car.controls?.gear){
   lastGear=car.controls?.gear;
   lastHold=car.stopped;
   $('number').textContent=n;$('gear').textContent=lastGear||(car.stopped?'D':n<1?'P':car.v<0?'R':'D');
   const p=.026+clamp(n/125,0,.97);
   $('arc').setAttribute('d','M '+posOf(begin)+' A91 91 0 '+(p>.6468?1:0)+' 1 '+posOf(begin+range*p));
   last=n
 }
 if(force||time>=nextMap){
  if(pos.shop!=null){indoorMap(pos);oldName=null;nextMap=time+.073;return}
  let name=!drive&&pos.elev>11.85&&inPark(pos.x,pos.z)?'天安云谷 · 3B 四层':!drive&&onCloudWalk(pos.x,pos.z,pos.elev)?'天安云谷 · 云平台':street(pos.x,pos.z)
  if(name==='坂田街道'&&inPark(pos.x,pos.z))name='天安云谷'
  if(name!==oldName){$('street').textContent=name;oldName=name}
  map(pos,car,drive);nextMap=time+.055
 }
}
const posOf=pos;
let scale,ox,oz,background,inspect=false,focusX=145,focusZ=-695,zoom=1,anchor=null,selected=null,viewArgs;
const centerX=145,centerZ=-695,baseScale=.51;
const shades={hall:'#eda952',plan:'#eda952',roof:'#eda952',osm:'#eda952',floors:'#78c8ec',retail:'#78c8ec',remote:'#479789',match:'#479789',group:'#479789',cmab:'#479789',unknown:'#58626b'};
function trace(g,p,closed=false){
 g.beginPath();g.moveTo(...p[0]);for(let j=1;j<p.length;j++)g.lineTo(...p[j]);if(closed)g.closePath()
}
let atlas=new Map()
function nearby(x,z){
 let id=Math.floor(x/245)+Math.floor(z/245)*64
 if(!atlas.has(id)){
  const a=Math.floor(x/245)*245,b=Math.floor(z/245)*245
  atlas.set(id,roads.filter(w=>w.n&&w.seg.some(q=>Math.max(q.x1,q.x)>=a-355&&Math.min(q.x1,q.x)<=a+600&&Math.max(q.z1,q.z)>=b-355&&Math.min(q.z1,q.z)<=b+600)))
 }
 return atlas.get(id)
}
let pins=[],shopPins=[],stopPins=[],focusedPin=null
function basemap(){
 background=document.createElement('canvas');background.width=Math.ceil((bounds[2]-bounds[0])*baseScale);background.height=Math.ceil((bounds[3]-bounds[1])*baseScale);
 const g=background.getContext('2d');g.scale(baseScale,baseScale);g.translate(-bounds[0],-bounds[1]);
 g.fillStyle='#182831';g.fillRect(...bounds.slice(0,2),4810,9590);
 for(let d of land){
  g.fillStyle=({water:'#19628b',wood:'#245348',grass:'#2f544a',park:'#306356',residential:'#21363c',commercial:'#293944',construction:'#392f30',school:'#2d3d3e',industrial:'#29363f'})[d.k]||'#203640';trace(g,d.p,true);g.fill()
 }
 for(let d of paths){
  trace(g,d.p);g.strokeStyle='#566565';g.lineWidth=2;g.stroke()
 }
 for(let d of buildings){
  trace(g,d.p,true);g.fillStyle=d.h?d.s==='plan'||d.s==='roof'?'#598381':'#3b505a':'#24313c';g.fill()
 }
 g.lineJoin='round';g.lineCap='round';
 for(let pass=0;pass<2;pass++)for(let d of roads){
  trace(g,d.p);g.lineWidth=d.w*2+(pass?0:2);g.strokeStyle=pass?d.k==='primary'?'#abb7c0':d.n?'#8295a0':'#576b76':'#192630';g.stroke()
 }
 for(let d of corners){trace(g,d.p,true);g.fillStyle='#91a0ab';g.fill()}
 for(let d of bridges){trace(g,d.p);g.lineWidth=2.85;g.strokeStyle='#d4d7c2';g.stroke()}
}
function map(pos,car,drive,large=false){
 const canvas=$(large?'map':'radar'),g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 let s=large?Math.min((w-36)/(bounds[2]-bounds[0]),(h-36)/(bounds[3]-bounds[1]))*zoom:drive?1.26:2.34,u=large?focusX:pos.x,v=large?focusZ:pos.z;
 const x=k=>(k-u)*s+w*.5,z=k=>(k-v)*s+h*.5;
 if(large){scale=s;ox=u;oz=v}
 if(!background)basemap()
 g.fillStyle='#13212b';g.fillRect(0,0,w,h);
 g.drawImage(background,x(bounds[0]),z(bounds[1]),(bounds[2]-bounds[0])*s,(bounds[3]-bounds[1])*s);
 if(large&&zoom>3){
  g.save();g.translate(x(0),z(0));g.scale(s,s);
  for(let q of roads){
   trace(g,q.p);g.strokeStyle=q.deck?'#b1bbc5':q.o?'#849aa4':'#74888e';g.lineWidth=q.w*2;g.stroke()
  }
  for(let d of corners){trace(g,d.p,true);g.fillStyle='#849aa4';g.fill()}
  for(let b of buildings)if(Math.abs(x(b.p[0][0])-w/2)<w*.81&&Math.abs(z(b.p[0][1])-h/2)<h*.8){
   trace(g,b.p,true);g.fillStyle='#3f555f';g.fill();g.strokeStyle='#73818a';g.lineWidth=.8/s;g.stroke()
  }
  g.restore()
 }
 if(!inspect&&s>.98&&(large||!drive&&inPark(pos.x,pos.z)))drawParkPlan(g,x,z,s,onCloudWalk(pos.x,pos.z,pos.elev))
 if(large&&inspect){
  g.save();g.translate(x(0),z(0));g.scale(s,s);
  for(let b of buildings){trace(g,b.p,true);g.fillStyle=shades[b.s]||shades.unknown;g.fill()}
  if(selected){
   trace(g,selected.p,!!selected.s);g.lineWidth=selected.s?4/s:2*selected.w+4/s;
   g.strokeStyle='#eeffa4';g.stroke();if(selected.s){g.fillStyle='#f3ffa977';g.fill()}
  }
  g.restore()
 }
 const text=(str,a,b,size,rotate=0,color='#f2f4f4')=>{
  g.save();g.translate(x(a),z(b));g.rotate(rotate);g.font='600 '+size+'px "Microsoft YaHei",sans-serif';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=large?6:5;g.strokeStyle='#152431e8';g.strokeText(str,0,0);g.fillStyle=color;g.fillText(str,0,0);g.restore()
 }
 if(large){
  g.save();g.translate(x(0),z(0));g.scale(s,s);
  trace(g,coverage,true);g.strokeStyle='#f9b456';g.lineWidth=3/s;g.stroke()
  trace(g,outline,true);g.lineWidth=2.4/s;g.strokeStyle='#abdb90';g.setLineDash([11/s,6/s]);g.stroke();g.restore()
  pins=[];shopPins=[];stopPins=[];focusedPin=null
  if(!inspect){
   let tags=[]
   const fits=(a,b,l,h)=>a-l>0&&a+l<w&&b-h>0&&b+h<canvas.height&&tags.every(([xx,zz,ll,hh])=>Math.abs(a-xx)>l+ll||Math.abs(b-zz)>h+hh)
   // Capitals highlight all metro stations, followed by destination labels without intersections.
   const order=pois.map((p,i)=>[p,i]).sort(([a,i],[b,j])=>Number(b[0].endsWith('站'))-Number(a[0].endsWith('站')))
   for(let [[name,a,b],i]of order){
    let xx=x(a),zz=z(b),metro=name.endsWith('站'),r=metro?13:9
    if(!shown(pois[i]))continue
    if(!fits(xx,zz,r+2,r+2))continue
    tags.push([xx,zz,r+2,r+2]);pins.push({i,a,b,xx,zz,metro,name})
    g.fillStyle=metro?'#62efd4':'#fdd78b';g.strokeStyle='#132835';g.lineWidth=3
    g.beginPath();g.arc(xx,zz,r,0,T);g.fill();g.stroke()
    if(metro){g.font='bold 17px Arial';g.fillStyle='#09393b';g.textAlign='center';g.textBaseline='middle';g.fillText('M',xx,zz+1)}
   }
   // Keep the two supermarket symbols from hiding a metro dot at district scale.
   for(const [idx,m] of markets.entries()){
    if(!shown(m))continue
    const ax=x(m.x),az=z(m.z)
    for(let [u,v] of [[0,0],[0,-31],[0,31],[31,0],[-31,0],[-25,-27],[25,-27]]){
     const xx=ax+u,zz=az+v
     if(!fits(xx,zz,16,16))continue
     if(u||v){
      g.beginPath();g.strokeStyle='#ffdc67';g.lineWidth=2;g.moveTo(ax,az);g.lineTo(xx,zz);g.stroke()
     }
     g.fillStyle='#075dc2';g.strokeStyle='#ffd450';g.lineWidth=2;g.beginPath();g.roundRect(xx-15,zz-15,30,30,7);g.fill();g.stroke()
     text('W',m.x+u/s,m.z+v/s,21,0,'#ffd450')
     tags.push([xx,zz,16,16]);shopPins.push({q:m,idx,xx,zz});break
    }
   }
   for(let pin of pins){
    let {name,a,b,xx,zz,metro}=pin,l=11*name.length+2
    for(let [dx,dz]of [[l+20,0],[-l-20,0],[0,33],[0,-33],[l+16,24],[-l-16,-24]]){
     if(!fits(xx+dx,zz+dz,l,14))continue
     tags.push([xx+dx,zz+dz,l,14]);pin.label=[xx+dx,zz+dz,l,14]
     text(name,a+dx/s,b+dz/s,22,0,metro?'#e6fffa':'#ffefd4');break
    }
   }
   for(const q of [...cloudPlaces,...retail]){
    if(!shown(q))continue
    let xx=x(q.x),zz=z(q.z)
    if(!fits(xx,zz,14,14))continue
    const pin={q,xx,zz};shopPins.push(pin);tags.push([xx,zz,14,14])
    g.fillStyle=q.landmark?'#f9d68b':'#ffae79';g.strokeStyle='#1a2d38';g.lineWidth=3;g.beginPath();g.roundRect(xx-13,zz-13,26,26,6);g.fill();g.stroke()
    g.fillStyle='#39271d';g.font='bold 18px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(q.landmark?'◆':q.floor||'店',xx,zz+1)
   }
   for(let p of shopPins){
    if(zoom<3&&atlasFilter(1)&&!$('search').value)continue
    const {q,xx,zz}=p,name=p.idx===undefined?q.name:'沃尔玛 · '+q.name,l=name.length*11+4
    for(const [d,dy] of [[l+19,0],[-l-19,0],[0,-33],[0,33],[l+13,-28],[-l-13,28]]){
     if(!fits(xx+d,zz+dy,l,15))continue
     tags.push([xx+d,zz+dy,l,15]);p.label=[xx+d,zz+dy,l,15]
     text(name,u+(xx+d-w*.5)/s,v+(zz+dy-h*.5)/s,22,0,p.idx===undefined?'#ffd4ae':'#fff7c8');break
    }
   }
   if(zoom>=2.1){
    let used=new Set()
    for(let way of roads){
     if(!way.n||used.has(way.n)||(!['primary','tertiary','secondary'].includes(way.k)&&zoom<8))continue
     for(let q of way.seg){
      let a=(q.x+q.x1)/2,b=(q.z+q.z1)/2,k=(q.a+PI*1.5)%PI;if(k>PI*.5)k-=PI
      let r=10*way.n.length,l=Math.abs(C(k))*r+12,d=Math.abs(S(k))*r+12
      if(!fits(x(a),z(b),l,d))continue
      text(roadLabel(way,a),a,b,19,k,'#e5efff');tags.push([x(a),z(b),l,d]);used.add(way.n);break
     }
    }
   }
  }
  let px=zoom>16?25:zoom>8?50:zoom>3?100:zoom>2?200:500;
  g.fillStyle='#f1fafb';g.fillRect(76,h-59,s*px,4);g.font='bold 21px Arial';g.textAlign='left';g.fillText(px+' m',77,h-70)
 }else{
  g.save();g.translate(x(0),z(0));g.scale(s,s)
  trace(g,coverage,true);g.strokeStyle='#121e2f';g.lineWidth=8/s;g.stroke()
  g.strokeStyle='#ffc66c';g.lineWidth=4/s;g.stroke();g.restore()
  const painted=new Set(),occupied=[];
  for(let q of nearby(u,v)){
   if(!q.n||painted.has(q.n))continue;
   for(let a of q.seg){
    let d=project(a,u,v),cx=a.x+a.u*d,cz=a.z+a.v*d;
    let rot=a.a+PI/2;while(rot>PI*.5)rot-=PI;while(rot<-PI*.5)rot+=PI;
    let ox=Math.cos(rot),oz=Math.sin(rot);
    let l=Math.abs(ox)>.7?-102:73;
    let xx=cx+(l*ox+24*oz)/s,zz=cz+(l*oz-24*ox)/s;
    if(x(xx)<47||z(zz)<32||x(xx)>w-55||z(zz)>h-22||Math.hypot(x(xx)-w/2,z(zz)-h/2)<54||d<.01||d>a.l-.01)continue;
    if(occupied.some(([a,b])=>Math.hypot(a-x(xx),b-z(zz))<108))continue;
    occupied.push([x(xx),z(zz)]);
    text(roadLabel(q,cx),xx,zz,q.k==='primary'?24:20,rot);painted.add(q.n);break
   }
  }
  for(let [i,[name,a,b]] of pois.entries()){
   if(!name.endsWith('站')||Math.abs(a-u)>255||Math.abs(b-v)>200)continue;
   g.fillStyle='#0b836f';g.beginPath();g.roundRect(x(a)-17,z(b)-17,34,34,7);g.fill();g.lineWidth=2;g.strokeStyle='#d3fffb';g.stroke();g.fillStyle='white';g.font='bold 25px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText('M',x(a),z(b)+1)
  }
 }
 if(large&&zoom>2.2&&(inspect||atlasFilter(5))){
  for(const e of endStreets){
   let px=x(e.x),pz=z(e.z)
   if(px<0||pz<0||px>w||pz>h)continue
   g.save();g.translate(px,pz);g.rotate(e.a)
   g.fillStyle='#102938';g.fillRect(-8,-5,16,7);g.fillRect(-3,0,6,9)
   g.fillStyle='#f6e6d9';g.fillRect(-1.55,-1,3.1,9)
   g.fillStyle='#ff8467';g.fillRect(-7,-4,14,4.6)
   g.restore()
  }
 }
 if(!large||inspect){
  if(large&&zoom>2)for(let way of roads)if(way.o)for(let q of way.seg)if(q.l*s>34){
   g.save();g.translate(x(q.x+q.u*q.l/2),z(q.z+q.v*q.l/2));g.rotate(q.a);g.beginPath();g.moveTo(-4,2);g.lineTo(0,-5);g.lineTo(4,2);g.strokeStyle='#142631';g.lineWidth=2.7;g.stroke();g.restore()
  }
  if(large&&zoom>1.5)for(let a of markedCrossings){
   g.save();g.translate(x(a.x),z(a.z));g.rotate(a.a);g.fillStyle='#f4efc3';
   for(let k=-2;k<=2;k++)g.fillRect(k*4-1.35,-6,2.7,12);g.restore()
  }
  for(let sig of approaches){
   const col=large?sig.id?'#7beaff':'#ffbd61':['#50ec97','#ffc04c','#ff4f54'][phase(sig,worldTime).status];
   g.save();g.translate(x(sig.x),z(sig.z));g.rotate(sig.h);g.fillStyle=col;g.strokeStyle='#0c1c26';g.lineWidth=large?3:2;
   let r=large?(selected===sig.w?11:7):6;g.beginPath();g.arc(0,0,r,0,T);g.fill();g.stroke();
   if(large&&zoom>1.5){g.beginPath();g.moveTo(-6,-10);g.lineTo(0,-20);g.lineTo(6,-10);g.fill();g.stroke()}
   g.restore()
  }
 }
 if(large&&inspect&&zoom>=3){
  if(zoom>=15){
   g.save()
   g.lineWidth=1.1;g.setLineDash([5,6])
   for(const way of roads)if(!way.deck&&way.l>1){
    g.strokeStyle=selected===way?'#507375':'#d7e9e999'
    g.beginPath()
    for(const q of way.seg){
     if(Math.abs(q.x-u)>w/s/2+q.l+10||Math.abs(q.z-v)>h/s/2+q.l+10)continue
     for(let j=1;j<way.l;j++){
      const off=laneBoundary(way,j)
      g.moveTo(x(q.x-q.v*off),z(q.z+q.u*off));g.lineTo(x(q.x1-q.v*off),z(q.z1+q.u*off))
     }
    }
    g.stroke()
   }
   g.restore()
  }
  for(const p of platforms){
   const a=x(p.x),b=z(p.z)
   if(a<-15||a>w+15||b<-15||b>h+15)continue
   const r=Math.min(10,3.5+zoom*.28)
   g.save();g.translate(a,b);g.rotate(p.h)
   g.beginPath();g.moveTo(0,-r*1.45);g.lineTo(r,r*.87);g.lineTo(0,r*.46);g.lineTo(-r,r*.87);g.closePath()
   g.fillStyle=p.reference?'#48f6bd':'#d7ebf4';g.strokeStyle='#163549';g.lineWidth=2;g.fill();g.stroke();g.restore()
  }
 }
 if(!large||!inspect){
  g.save()
  if(car.bus&&(!large||atlasFilter(4)&&atlasFilter(1)&&!$('search').value)){
   const b=car.bus,r=b.route
   g.lineJoin='round';g.lineCap='round';g.beginPath()
   for(let [a,d] of r.poly)g.lineTo(x(a),z(d))
   g.strokeStyle='#053c45';g.lineWidth=large?8:12;g.stroke();g.strokeStyle='#41ebca';g.lineWidth=large?4.5:7;g.stroke()
   for(let [i,st] of r.stops.entries()){
    let a=x(st.x),d=z(st.z);if(a<-24||a>w+24||d<-24||d>h+24)continue
    g.beginPath();g.fillStyle=i<b.index?'#789ca2':i===b.index?'#f4d069':'#fff';g.strokeStyle='#085553';g.lineWidth=3;g.arc(a,d,large?9:11,0,T);g.fill();g.stroke()
    if(large)stopPins.push({q:st.platform,xx:a,zz:d,label:zoom>3.7?[a,d-27,st.name.length*9,11]:null})
    if(!large||zoom>3.7)text(st.name,st.x,st.z-27/s,large?18:22,0,'#ebfffc')
   }
  }else if(!large||atlasFilter(4)&&(zoom>3.4||!atlasFilter(1))){
   for(let p of platforms){
    const a=x(p.x),d=z(p.z);if(a<0||a>w||d<0||d>h)continue
    if(large){
     if(!shown(p)||stopPins.some(b=>Math.hypot(b.xx-a,b.zz-d)<24))continue
     stopPins.push({q:p,xx:a,zz:d})
    }
    g.fillStyle='#007f78';g.beginPath();g.roundRect(a-13,d-13,26,26,5);g.fill();text('B',p.x,p.z,18)
   }
  }
  if(!large&&!drive){
   let used=[]
   const nearest=retail.filter(q=>Math.abs(q.y-pos.elev)<1.8&&Math.hypot(q.x-u,q.z-v)<80)
   nearest.sort((a,b)=>Math.hypot(a.x-u,a.z-v)-Math.hypot(b.x-u,b.z-v))
   for(const q of nearest){
    const a=x(q.x),b=z(q.z)
    g.fillStyle='#ffd1a6';g.beginPath();g.arc(a,b,5,0,T);g.fill()
    if(used.length>=4)continue
    const title=q.key==='beef'?'八合里':q.key==='seafood'?'79号渔船':q.name
    for(const offset of [-19,19]){
     const yy=b+offset,r=title.length*9
     if(yy<11||yy>h-11||a<r||a>w-r||Math.hypot(a-w/2,yy-h/2)<40||used.some(p=>Math.abs(a-p[0])<r+p[2]+5&&Math.abs(yy-p[1])<22))continue
     text(title,q.x,q.z+offset/s,18,0,'#ffe5c3');used.push([a,yy,r]);break
    }
   }
  }
  if(!large)for(let q of markets){
   const a=x(q.x),b=z(q.z)
   if(a<0||a>w||b<0||b>h)continue
   g.fillStyle='#075dc2';g.strokeStyle='#ffd450';g.lineWidth=2;g.beginPath();g.roundRect(a-15,b-15,30,30,7);g.fill();g.stroke()
   text('W',q.x,q.z,21,0,'#ffd450')
   text('沃尔玛 · '+q.name,q.x,q.z-32/s,20)
  }
  g.restore()
 }
 if(large&&!inspect&&atlasFocus()){
  const p=atlasFocus(),a=x(p.x),b=z(p.z)
  if(a>0&&a<w&&b>0&&b<h){
   g.save()
   g.lineWidth=4;g.strokeStyle='#ceff84';g.beginPath();g.arc(a,b,24,0,T);g.stroke()
   const l=Math.min(300,p.name.length*12+46),cx=clamp(a,l+4,w-l-4),cy=b<98?b+70:b-70
   g.fillStyle='#cbff75';g.beginPath();g.roundRect(cx-l,cy-24,l*2,48,14);g.fill()
   g.textAlign='center';g.textBaseline='middle';g.font='bold 24px sans-serif';g.fillStyle='#102419'
   g.fillText((p.obj?.floor?p.obj.floor+'   ':'')+p.name,cx,cy,l*2-15);g.restore()
   focusedPin={xx:a,zz:b,label:[cx,cy,l,24],run:p.run}
  }
 }
 const taxi=car.taxi
 if(taxi?.target&&taxi.state<2&&!(large&&inspect)){
  const p=taxi.target
  g.save();g.lineJoin='round';g.lineCap='round'
  if(taxi.path?.legs?.length){
   g.beginPath()
   for(let [i,leg]of taxi.path.legs.entries()){
    if(i===0)g.moveTo(x(leg.x),z(leg.z))
    g.lineTo(x(leg.x+leg.l*leg.u),z(leg.z+leg.l*leg.v))
   }
   g.lineTo(x(p.x),z(p.z))
   g.lineWidth=large?12:17;g.strokeStyle='#032951';g.stroke()
   g.lineWidth=large?7:11;g.strokeStyle='#24c9ff';g.stroke()
  }
  let xx=x(p.x),yy=z(p.z)
  g.translate(xx,yy);g.fillStyle='#159de4';g.strokeStyle='#f4ffff';g.lineWidth=3
  g.beginPath();g.arc(0,0,large?11:13,0,T);g.fill();g.stroke()
  g.fillStyle='#f0ffff';g.beginPath();g.arc(0,0,4,0,T);g.fill()
  if(large||taxi.distance>36){
   let title=(taxi.state?'下客 · ':'上客 · ')+p.name
   g.font='bold '+(large?20:22)+'px "Microsoft YaHei",sans-serif'
   g.textAlign='center';g.textBaseline='middle'
   let width=g.measureText(title).width+24,dx=clamp(xx,width/2+4,w-width/2-4)-xx
   g.fillStyle='#004271';g.beginPath();g.roundRect(dx-width/2,-55,width,32,9);g.fill()
   g.fillStyle='white';g.fillText(title,dx,-39)
  }
  g.restore()
 }
 if(!drive){
  let a=x(car.x),b=z(car.z);g.save();g.translate(a,b);g.rotate(car.h);g.fillStyle='#ffa321';g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.roundRect(-8,-15,16,30,5);g.fill();g.stroke();g.restore()
 }
 if((!large||zoom>=3&&!inspect))parkingPins(g,'sz',t=>[x(t.x),z(t.z)],large?14:12)
 g.save();g.translate(x(pos.x),z(pos.z));g.rotate(pos.h);if(large)g.scale(.72,.72);
 if(!large){
  let gra=g.createRadialGradient(0,0,0,0,0,109);gra.addColorStop(0,'#deff9e85');gra.addColorStop(1,'#c5fc6200');g.fillStyle=gra;
  g.beginPath();g.moveTo(0,0);g.arc(0,0,109,-2.15,-1);g.fill();
 }
 g.fillStyle='#c6ff56';g.strokeStyle='#10222c';g.lineWidth=5;g.lineJoin='round';g.beginPath();g.moveTo(0,-28);g.lineTo(19,19);g.lineTo(0,11);g.lineTo(-19,19);g.closePath();g.stroke();g.fill();g.restore();
 g.save();g.translate(w-41,42);g.fillStyle='#101e29dd';g.beginPath();g.arc(0,0,26,0,T);g.fill();g.fillStyle='white';g.font='bold 23px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText('N',0,3);g.fillStyle='#c7ff72';g.beginPath();g.moveTo(0,-24);g.lineTo(-6,-13);g.lineTo(6,-13);g.fill();g.restore()
}
export function bigMap(p,c,d){
 resetAtlas();viewArgs=[p,c,d,true];inspect=false;anchor=null;selected=null;$('objName').textContent='点选站台、信号灯、建筑或道路';$('objInfo').textContent='放大至 3 倍可点选站台。箭头表示行驶方向，绿色有公开站点参考，白色按沿线推定。';$('objSrc').hidden=true;$('heightSrc').hidden=true;resetZoom();refresh();
}
function resetZoom(){zoom=1;focusX=centerX;focusZ=centerZ}
function refresh(){
 $('inspect').classList.toggle('on',inspect);$('inspect').setAttribute('aria-pressed',!!inspect);
 $('storeFloors').hidden=inspect||atlasFilter(1)||!atlasFilter(2);$('categories').hidden=inspect;$('places').hidden=inspect;$('search').hidden=inspect;document.querySelector('.noresult').hidden=inspect||Array.from($('places').children).some(b=>!b.hidden);$('inspectArea').hidden=!inspect;
 if(viewArgs)map(...viewArgs)
}
function cursor(e){
 const rect=$('map').getBoundingClientRect();
 return [ox+((e.clientX-rect.left)/rect.width-.5)*$('map').width/scale,oz+((e.clientY-rect.top)/rect.height-.5)*$('map').height/scale]
}
function zoomAt(k,x,z){
 let old=zoom;zoom=clamp(zoom*k,1,42);
 focusX=clamp(x+(focusX-x)*old/zoom,bounds[0]+2405/zoom,bounds[2]-2405/zoom);
 focusZ=clamp(z+(focusZ-z)*old/zoom,bounds[1]+4795/zoom,bounds[3]-4795/zoom);
 refresh()
}
function nearestBay(x,z,px,active){
 let winner=null,best=px
 for(let p of platforms){
  let d=Math.hypot(p.x-x,p.z-z)*scale
  if(active&&active.stops.some(st=>st.platform===p))d=Math.max(0,d-2)
  if(d<best){winner=p;best=d}
 }
 return winner
}
function describe(x,z){
 anchor=[x,z];
 const bay=zoom>=3&&nearestBay(x,z,13)
 if(bay){
  selected=roads.find(w=>w.id===bay.way)
  const dir=['北','东北','东','东南','南','西南','西','西北'][(Math.round(bay.h*4/PI)+8)%8]
  $('objName').textContent=bay.name+' · 向'+dir
  $('objInfo').textContent=(selected&&roadLabel(selected,bay.x)||'连接道')+' · '+(bay.reference?'参考公开站点，分方向推定':'按站序和道路推定')+'。'+bay.lines.map(a=>a[0]).join(' / ')
  const link=$('objSrc');link.hidden=false;link.textContent='所在路段 #'+bay.way;link.href='https://www.openstreetmap.org/way/'+bay.way
  $('heightSrc').hidden=true;refresh();return
 }
 const zebra=zoom>1.5&&markedCrossings.find(a=>Math.hypot(a.x-x,a.z-z)*scale<8);
 if(zebra){
  selected=zebra.w;$('objName').textContent=zebra.controlled?'有信号灯的人行横道':'标线人行横道';
  $('objInfo').textContent=(zebra.w.n||'连接道')+' · '+(zebra.ref?'地图过街节点':'按邻近道路对齐')+'。斑马线宽度与条数为示意。';
  let link=$('objSrc');link.hidden=false;link.textContent='OSM 过街点 #'+zebra.id;link.href='https://www.openstreetmap.org/node/'+zebra.id;
  $('heightSrc').hidden=true;refresh();return
 }
 const hit=approaches.map(q=>[q,Math.hypot(q.x-x,q.z-z)*scale]).filter(k=>k[1]<13).sort((a,b)=>a[1]-b[1])[0]?.[0];
 if(hit){
  selected=hit.w;
  $('objName').textContent=hit.hub.name+' · 信号';
  let dir=['北','东北','东','东南','南','西南','西','西北'][(Math.round(hit.h*4/PI)+8)%8];
  $('objInfo').textContent=(hit.id?'地图点位':'推定点位')+' · 向'+dir+'。模拟周期 '+hit.hub.cycle+' 秒，直行绿灯 '+hit.hub.steps[hit.axis].length+' 秒'+(hit.left?'，左转绿灯 '+hit.hub.steps[hit.axis+1].length+' 秒':'')+'。无现场配时。'+hit.restrictions.map(r=>ruleName[r[5]]+'。').join('');
  let link=$('objSrc');link.hidden=false;link.textContent=hit.id?'OSM 信号点 #'+hit.id:'定位参考路段 #'+hit.w.id;link.href='https://www.openstreetmap.org/'+(hit.id?'node/'+hit.id:'way/'+hit.w.id);
  $('heightSrc').hidden=true;refresh();return
 }
 const a=buildings.find(b=>pointIn(b.p,x,z));
 const q=nearRoad(x,z),seg=q&&project(q,x,z);
 const w=q&&Math.hypot(x-q.x-seg*q.u,z-q.z-seg*q.v)<q.way.w+2?q.way:null;
 const b=a||(!w&&buildings.find(b=>pointIn(b.p,x,z,2.8/zoom)));
 selected=b||w||null;
 let name='未选中要素',info='点选楼栋或道路。空白处没有可核对的数据。',src='',link='';
 if(b){
  const isOSM=b.id>0;
  name=b.n||'建筑轮廓';
  info=({hall:'规划许可最高点，轮廓和立面模拟',plan:'公示图设计高度',roof:'裙房主屋面相对标高',osm:'地图标注高度',floors:'地图层数折算',retail:'公示商业层数折算',remote:'2020 遥感估算',match:'2020 遥感轮廓匹配',group:'2020 多栋匹配估算',cmab:'CMAB 影像匹配估算',nearby:'周围同尺度建筑中位高度估计',proxy:'按占地面积粗估高度'})[b.s];
  if(b.h)info+=' · '+Number(b.h.toFixed(2))+' 米';
  if(b.basePolys)info+='。底层通道由路网冲突推算';if(b.f)info+=' · '+b.f+' 层';
  if(b.ref)info+=(b.s==='cmab'?'。CMAB 记录 ':'。GloBFP 记录 ')+b.ref;
  src=isOSM?'OSM 轮廓 #'+b.id:'GloBFP 2265 · '+(-b.id);
  link=isOSM?'https://www.openstreetmap.org/way/'+b.id:'https://doi.org/10.6084/m9.figshare.28904453.v4'
  if(b.id===ARTS){src='工程规划许可证';link=hallSource}
 }else if(w){
  name=roadLabel(w,x)||'未命名道路';
  const basis=w.profile==='section'?'路段资料':w.profile==='paired'?'对向参照':w.tag?'地图标注':'按道路等级推定'
  info=(w.o?'单幅单向':'双向合计')+' '+w.l+' 车道 · '+basis+'。模拟路面宽 '+(w.w*2).toFixed(2)+' 米。'
  if(w.mappedLanes)info+='底图标注 '+w.mappedLanes+' 车道，模型按标准段处理。'
  if(w.deck)info+=w.deck<0?'隧道，埋深为推定值。':'高架，层高为推定值。';if(speedLimits[w.id])info+='标注限速 '+speedLimits[w.id]+' km/h。';
  const r=rules.filter(a=>a[1]===w.id);if(r.length)info+=r.map(a=>'节点限制 #'+a[0]+' '+ruleName[a[5]]).join('。');
  src='OSM 路段 #'+w.id;link='https://www.openstreetmap.org/way/'+w.id
  if(w.source){link=w.source;src='龙岗区建筑工务署 · 通车资料';info+='双向四车道。路口、线位与实际覆盖范围按游戏地形拟合。'}
  if(w.simulated){link='';src='模拟连接段';info='游戏内的支路回转通道，未核实实际通行权限。'}
  if(w.cut){src='龙岗区建筑工务署 · 通车资料';link=works;info='双向 3 车道，限速 20 km/h。20 米为红线宽度。线位、坡度、车道分配与 10.3 米路面为模拟。'}
 }
 const hsrc=$('heightSrc');hsrc.hidden=true
 if(b&&['plan','roof','retail','match','group','cmab'].includes(b.s)){
  hsrc.hidden=false;
  hsrc.href=['plan','roof'].includes(b.s)?'https://www.lg.gov.cn/lgcsgxj/attachment/1/1433/1433561/11221335.pdf':b.s==='cmab'?'https://doi.org/10.17632/b4t2wxhn2y.5':b.s==='retail'?'https://www.lg.gov.cn/bmzz/gxj/xxgk/ztzl/lgqdxsc/content/post_'+(b.id===1425710959?'1488642':'1488647')+'.html':'https://doi.org/10.6084/m9.figshare.28904453.v4'
  hsrc.textContent=['plan','roof'].includes(b.s)?'龙岗区公示图':b.s==='cmab'?'CMAB V5':b.s==='retail'?'商业层数资料':'3D-GloBFP'
 }
 if(b&&cloudBuildings.has(b.id)){
  const t=cloudBuildings.get(b.id)
  name='天安云谷 · '+t.name
  info=(t.reference?'参考楼宇资料':'游戏估算')+' · '+t.h+' 米 · '+t.f+' 层。'
  info+=b.id===717429912?'11 栋位置按园区布局推定。':'外立面及出入口为模拟。'
  hsrc.hidden=false;hsrc.href=t.reference?heightReference:parkReference;hsrc.textContent=t.reference?'楼宇资料':'园区设计'
  if(b.id===1560810227){hsrc.href='https://www.gooood.cn/pavilion-c-china-by-o-office-architects.htm';hsrc.textContent='建筑师图纸';info='3 座相连的悬挑展厅，首层架空。直径和高度按轮廓估算。'}
 }
 $('objName').textContent=name;$('objInfo').textContent=info;$('objSrc').textContent=src;
 $('objSrc').href=link;$('objSrc').hidden=!link;
 refresh()
}
export const demoPlaces=[
 ['草地试驾',110.603,466.824,110.603,466.824,.1275366,'马安堂中兴路'],
 ['边界试驾',2105.154,-3089.2024,2105.154,-3089.2024,1.549725,'坂李大道']
]
export function setPlaces(go,visit,transit,arrive){
 // Resolve the longest usable segment of each named road, excluding restricted entries.
 const found=new Map()
 for(const way of roads){
  if(!way.n||way.restricted||way.w<1.47||way.cut)continue
  for(const q of way.seg){
   const rank=q.l*(way.deck?.85:1)
   if(q.l<5||rank<=(found.get(way.n)?.rank||0))continue
   const off=way.l%2===0?way.w/way.l:0,u=q.x+q.u*q.l*.5-q.v*off,v=q.z+q.v*q.l*.5+q.u*off
   if([-1.7,0,1.7].some(d=>!road(u+d*q.u,v+d*q.v,1.01)||hits(u+d*q.u,v+d*q.v,1.02)))continue
   found.set(way.n,{rank,at:[way.n,u,v,u,v,q.a,way.n,way.deck?way.id:0]})
  }
 }
 function focus(x,z,k){
  zoom=k;focusX=clamp(x,bounds[0]+2405/k,bounds[2]-2405/k);focusZ=clamp(z,bounds[1]+4795/k,bounds[3]-4795/k)
  refresh()
 }
 setupAtlas({go,visit,transit,arrive,focus,redraw:refresh,demos:demoPlaces,
  roads:[...found].sort(([a],[b])=>a.localeCompare(b,'zh-CN'))})
 $('locate').onclick=()=>{clearFocus();anchor=null;const {x,z}=viewArgs[0];focus(x,z,10)}
 $('zoomLess').onclick=()=>zoomAt(1/1.75,focusX,focusZ)
 $('inspect').onclick=()=>{
  inspect=true;anchor=null;selected=null
  // The first close-up follows the current vehicle. A manually panned map
  // retains its own focus, and 全图 always restores the district view.
  if(zoom===1&&viewArgs?.[1]?.bus){
   const {x,z}=viewArgs[0]
   zoom=9
   focusX=clamp(x,bounds[0]+2405/zoom,bounds[2]-2405/zoom)
   focusZ=clamp(z,bounds[1]+4795/zoom,bounds[3]-4795/zoom)
  }
  refresh()
 };
 $('travel').onclick=()=>{inspect=false;resetZoom();refresh()};
 $('zoomIn').onclick=()=>zoomAt(1.75,anchor?anchor[0]:focusX,anchor?anchor[1]:focusZ);
 $('zoomOut').onclick=()=>{clearFocus();anchor=null;resetZoom();refresh()};
 $('map').onwheel=e=>{e.preventDefault();zoomAt(Math.exp(-e.deltaY*.0017),...cursor(e))};
 let drag=null,moved=false,pinch=0
 const canvas=$('map'),touches=new Map()
 const span=()=>{let [p,q]=touches.values();return Math.hypot(p.clientX-q.clientX,p.clientY-q.clientY)}
 canvas.onpointerdown=e=>{
  touches.set(e.pointerId,e);canvas.setPointerCapture(e.pointerId)
  if(touches.size===1){moved=false;drag=[e.clientX,e.clientY,focusX,focusZ]}
  else {moved=true;drag=null;pinch=span()}
 }
 canvas.onpointermove=e=>{
  if(!touches.has(e.pointerId))return
  touches.set(e.pointerId,e)
  if(touches.size===2){
   let [p,q]=touches.values(),d=span()
   if(pinch>2)zoomAt(d/pinch,...cursor({clientX:(p.clientX+q.clientX)/2,clientY:(p.clientY+q.clientY)/2}))
   pinch=d;return
  }
  if(!drag)return
  let dx=e.clientX-drag[0],dz=e.clientY-drag[1]
  if(Math.hypot(dx,dz)>4)moved=true
  if(!moved)return
  const r=canvas.getBoundingClientRect()
  focusX=clamp(drag[2]-dx*canvas.width/r.width/scale,bounds[0]+2405/zoom,bounds[2]-2405/zoom)
  focusZ=clamp(drag[3]-dz*canvas.height/r.height/scale,bounds[1]+4795/zoom,bounds[3]-4795/zoom)
  refresh()
 }
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{touches.delete(e.pointerId);drag=null}
 canvas.onclick=e=>{
  if(moved)return
  const [x,z]=cursor(e)
  if(inspect){describe(x,z);return}
  if(zoom>=3){
   const lot=lots.sz.find(t=>Math.hypot(x-t.x,z-t.z)*scale<17)
   if(lot){document.dispatchEvent(new CustomEvent('lotselect',{detail:lot.id}));return}
  }
  if(!e.shiftKey){
   const match=p=>p&&(Math.hypot(eToX(x)-p.xx,eToZ(z)-p.zz)<18||p.label&&Math.abs(eToX(x)-p.label[0])<p.label[2]&&Math.abs(eToZ(z)-p.label[1])<p.label[3])
   if(match(focusedPin)){focusedPin.run();return}
   const shop=shopPins.find(match)
   if(shop){if(shop.idx===undefined)arrive(shop.q);else visit(shop.idx,false);return}
   const poi=pins.find(match)
   if(poi){go(poi.i);return}
   const stop=stopPins.find(match)
   if(stop){arrive(stop.q);return}
  }
  function eToX(a){return (a-ox)*scale+canvas.width*.5}
  function eToZ(b){return (b-oz)*scale+canvas.height*.5}
  let best=null,cost=Infinity
  for(let way of roads)for(let q of way.seg){
   let t=project(q,x,z),off=(!way.o||way.l%2===0)?way.w/way.l:0
   if(way.w<1.08||way.restricted)continue
   const u=q.x+q.u*t-q.v*off,v=q.z+q.v*t+q.u*off,score=Math.hypot(u-x,v-z)+(way.deck?4:0)+(way.n?0:6)
   if(score>cost||score>Math.max(48,32/scale))continue
   if([-1.7,0,1.7].some(d=>!road(u+d*q.u,v+d*q.v,.97)||hits(u+d*q.u,v+d*q.v,1.02)))continue
   cost=score;best=[way.n||'街巷',x,z,u,v,q.a,way.n,way.deck?way.id:0]
  }
  if(!road(x,z,0)&&inside(x,z,3)&&(zoom>=3.5||!best||e.shiftKey)&&!hits(x,z,1.08)){
   const m=fleet[viewArgs[1].model],h=nearRoad(x,z)?.a||viewArgs[1].h
   for(const angle of [h,h+PI/2]){
    if(clearance(x,z,angle,m)){
     go([surfaces[material(x,z)].name,x,z,x,z,angle,'',0,true]);return
    }
   }
  }
  if(best){go(best);return}
  zoomAt(2.1,x,z)
 }
}
let toastTimer;
export function toast(str){
 $('toast').textContent=str;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,1850)
}
export function state(driving){
 $('speed').hidden=!driving;$('foot').hidden=driving;$('enterText').textContent=driving?'下车':'上车';
 $('moveText').textContent=driving?'驾驶':'移动';$('aux').textContent=driving?'空格':'Shift';$('auxText').textContent=driving?'手刹':'奔跑'
}
