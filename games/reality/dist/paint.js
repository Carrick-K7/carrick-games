import {surface,materials} from './render.js'
import {entrances,stationData} from './geodata.js'
import {r,pick,PI,T,C,S} from './geo.js'
export const mats={},facades=[],trees=[],palms=[],signs=[],shops=[],boards=[];
export function rect(g,c,x,y,w,h){g.fillStyle=c;g.fillRect(x,y,w,h)}
export function txt(g,str,x,y,size,color='#fff',max=2000,weight=700){
 g.font=weight+' '+size+'px "Microsoft YaHei", "Noto Sans CJK SC",sans-serif';g.fillStyle=color;g.textAlign='center';g.textBaseline='middle';g.fillText(str,x,y,max)
}
function gradient(g,stops,size,hor=false){
 let gr=g.createLinearGradient(0,0,hor?size:0,hor?0:size);
 stops.forEach((s,i)=>gr.addColorStop(i/(stops.length-1),s));return gr
}
function noise(g,n=14){
 let {width:w,height:h}=g.canvas,im=g.getImageData(0,0,w,h),v=im.data;
 for(let i=0;i<v.length;i+=4){let f=(r()+r()-1)*n;v[i]+=f;v[i+1]+=f;v[i+2]+=f}
 g.putImageData(im,0,0)
}
export function label(str,bg,fg='#fff',ratio=4,sub='',flag=0){
 return surface(512,512/ratio,(g,w,h)=>{if(bg)rect(g,bg,0,0,w,h);txt(g,str,w/2,sub?h*.4:h*.49,h*(sub?.57:.73),fg,w*.94,800);
 if(sub)txt(g,sub,w/2,h*.807,h*.227,fg,w*.95,600)},flag)
}
// Sun shades, window hardware, curtains and reflected light at different scales.
// A private generator keeps this work independent of traffic and plant locations.
function elevation(g,i,a,b,nx,ny){
 let seed=21041+i
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 if(i<5){
  for(let j=0;j<nx;j++){
   const x=j*a,offset=(S(j*.7+i)+1)*.13+.32
   const sky=g.createLinearGradient(x,0,x,1024)
   sky.addColorStop(0,'#98d4e52e');sky.addColorStop(offset,'#f7f6dd53')
   sky.addColorStop(offset+.015,'#315b7540');sky.addColorStop(.81,'#12324c43');sky.addColorStop(1,'#91c2d738')
   rect(g,sky,x+6,1,a-8,1023)
   for(let k=0;k<ny;k++){
    const y=k*b,z=y+b*.73
    rect(g,'#14293963',x+5,y+4,a-6,5);rect(g,'#edf6f880',x+3,z-3,a-3,1.5)
    rect(g,'#152b3d61',x+4,z,a-4,1.9)
    if(rnd()<.26){
     let w=18+rnd()*22
     rect(g,'#10283748',x+5,y+12,w,b*.56)
     for(let n=0;n<9;n++)rect(g,'#c4d4cb47',x+8,y+13+4*n,w-3,1.8)
    }
    if(rnd()<.18)rect(g,'#ffeecd91',x+15,y+13,29,2.1)
    if(i===3||i===1)rect(g,'#122a4166',x+a-4,y+5,3,b-6)
   }
  }
  return
 }
 for(let y=0;y<1024;y+=8)rect(g,'#695f5011',0,y,512,.89)
 for(let x=0;x<512;x+=16)rect(g,'#51483912',x,0,.92,1024)
 for(let j=0;j<4;j++){
  const x=a*j
  if((j+i)%2===0){
   rect(g,'#302f306e',x+3,0,5,1024);rect(g,'#e7dfd6',x+1,0,3,1024);rect(g,'#ffffff90',x+1,0,1.3,1024)
   for(let y=0;y<1024;y+=64)rect(g,'#887e74',x,y,5,2.3)
  }
  for(let k=0;k<8;k++){
   let y=b*k
   const balcony=(i===5||i===7||i===9)&&(j===0||j===3)
   const l=x+(balcony?5:18),w=a-(balcony?10:36)
   const shade=g.createLinearGradient(0,y+17,0,y+90)
   shade.addColorStop(0,'#0d1c2cab');shade.addColorStop(.61,'#0b1d3006');shade.addColorStop(1,'#162d3957')
   rect(g,shade,l,y+17,w,75)
   if(rnd()<.63){
    const width=5+rnd()*w*.37,at=rnd()>.5?l+3:l+w-width-2
    rect(g,rnd()>.52?'#efe5c56b':'#abbcc292',at,y+24,width,64)
    for(let j=2;j<width;j+=4)rect(g,'#21344142',at+j,y+26,1.8,60)
   }
   rect(g,'#112739b5',l+w*.49,y+17,3,75);rect(g,'#f5f2e7aa',l+w*.49+3,y+17,1,75)
   rect(g,'#dcebed96',l+2,y+38,w-4,.94)
   if(i===10||i===11||i===8){
    rect(g,'#343d405e',l+1,y+42,w-3,2)
    for(let k=0;k<w;k+=9)rect(g,'#363d4199',l+k,y+43,1.38,48)
   }
   if(balcony){
    if(rnd()>.31){
     rect(g,'#202d35',x+12,y+43,86,1.9)
     for(let k=0;k<3;k++)rect(g,['#b8cdbc','#8cb6cb','#cc957d','#526978','#e9e7d7'][Math.floor(rnd()*5)],x+16+k*20,y+45,17,19+rnd()*12)
    }
    rect(g,'#25445761',x+4,y+74,a-5,24);rect(g,'#ededec88',x+3,y+66,a-3,1.6)
   }
   let over=g.createLinearGradient(0,y+100,0,y+128)
   over.addColorStop(0,'#2d251b40');over.addColorStop(1,'#4f494100')
   rect(g,over,l-1,y+103,w+5,25)
   for(let n=0;n<8;n++)rect(g,'#2c272017',l+rnd()*w,y+103,rnd()*3,2+rnd()*13)
  }
 }
}
function facade(i){
 let glass=i<5;
 return surface(512,1024,(g,w,h)=>{
  const refl=pick([['#7ca8b9','#467790','#93c2d7','#497082','#83adbe'],['#78abc3','#9bc8d7','#5a8397','#8ebace','#466683'],['#5c828e','#8bbabd','#6092a7','#417587','#709fac']]);
  const wall=['#d3e4e9','#98bdc8','#59899f','#aec3c9','#dbd9cd','#f3eddc','#ecdbbd','#ebefef','#cbc1ac','#d6dfe2','#e4c3ae','#b8c6c9'][i];
  rect(g,glass?gradient(g,refl,w,true):wall,0,0,w,h);
  const nx=glass?8:4,ny=glass?10:8;
  let a=w/nx,b=h/ny;
  if(glass){
    for(let j=0;j<11;j++){let x=r()*w;rect(g,'#effcff2d',x,0,r()*90,1024)}
    for(let j=0;j<28;j++){let x=r()*w,y=200+r()*850;
     g.beginPath();g.moveTo(x,y);g.lineTo(x+62,y-18);g.lineTo(x+62,1024);g.lineTo(x,1024);g.fillStyle='rgba(18,54,77,'+r()*.215+')';g.fill()}
  }
  for(let k=0;k<ny;k++)for(let j=0;j<nx;j++){
    let x=j*a,y=k*b;
    if(glass){
      rect(g,r()<.08?'#dfecdf6f':pick(['#213d5821','#172b4540','#e1f7ff0a','#f6fcff22','#133e572d']),x,y,a,b);
      rect(g,'#1c384d',x,y,a,3);rect(g,'#edfbff85',x,y+3,a,1.5);
      if(i!=1)rect(g,i===2?'#2c566d':'#b5cfd563',x,y+b*.73,a,b*.25);
      if(i==3||i==4)rect(g,wall,x,y+b-10,a,9)
      rect(g,'#264255',x,y,3,b);rect(g,'#d3edfaca',x+3,y,2,b);
      if(j%2===0&&i!=2){rect(g,'#233c5050',x+7,y,8,b);rect(g,wall,x,y,i==1?5:9,b)}
      if(r()<.11)rect(g,'#fff5da55',x+9,y+6,a-12,b*r()*.62)
    }else{
      let balc=(i==5||i==7||i==9)&&(j===0||j===3);
      if(j==2||i==11&&j==0)rect(g,['#bdc8cb','#a69584','#cdb599','#a6a7a5','#c7bda9'][i%5],x,y,a,b);
      rect(g,'#6b625229',x,y,a,5);rect(g,'#fff5',x,y+b-3,a,3);
      const l=x+(balc?3:18),wid=a-(balc?6:36);
      rect(g,'#3b4955',l-3,y+14,wid+6,84);
      rect(g,gradient(g,[pick(['#2b4656','#2d424c','#305567','#5e7679']),'#94abaf'],h),l,y+20,wid,74);
      rect(g,pick(['#75959f','#bad1d1','#dbd4bc','#465b63','#55707a','#96b4bf','#2e4251']),l+3,y+21,r()*.9*wid,66);
      rect(g,'#e3e4df',l+wid*.52,y+18,4,74);rect(g,'#233c48',l,y+35,wid,3);
      rect(g,'#262f3a5e',l,y+16,wid,10);
      rect(g,'#504b477a',l-3,y+97,wid+8,8);rect(g,'#eee9de',l-5,y+92,wid+10,6);
      if(balc){
        rect(g,'#3f687ad9',x+1,y+65,a-2,42);
        for(let s=0;s<a;s+=13)rect(g,'#243c4a',x+s,y+64,2,39);
        rect(g,'#152f3c',x,y+62,a,4);rect(g,'#5e6e73',x,y+105,a,10);
        rect(g,'#f1f0e4',x,y+101,a,8);
        if(r()<.5){rect(g,'#324739',x+8,y+44,28,22);rect(g,'#668d46',x+20,y+40,20,15)}
      }else if(r()<.35){
        rect(g,'#5a6971',x+60,y+83,48,31);rect(g,'#d6d5c9',x+62,y+81,43,27);
        g.fillStyle='#7f8b86';g.beginPath();g.arc(x+76,y+94,10,0,T);g.fill()
      }
    }
  }elevation(g,i,a,b,nx,ny);noise(g,7)
 },i<5?8:0)
}
export function nightWindows(){
 let seed=71;
 const localRand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 for(let i=0;i<facades.length;i++){
  const m=materials[facades[i]],glass=i<5;
  m.night=surface(256,512,(g,w,h)=>{
   g.drawImage(m.c,0,0,w,h);let pixels=g.getImageData(0,0,w,h);
   for(let j=0;j<pixels.data.length;j+=4){pixels.data[j]*=.26;pixels.data[j+1]*=.38;pixels.data[j+2]*=.56}
   g.putImageData(pixels,0,0);
   let nx=glass?8:4,ny=glass?10:8;
   for(let k=0;k<ny;k++)for(let j=0;j<nx;j++){
    if(localRand()>.31)continue;
    let x=w*j/nx+(glass?4:11),y=h*k/ny+(glass?2:11);
    let a=glass?26:42,b=glass?32:33;
    let t=localRand();g.globalAlpha=.4+localRand()*.54;let warm=t>.28;
    rect(g,warm?'#ffe3a2':'#aaddff',x,y,a,b);rect(g,warm?'#fff6d1':'#d6f5ff',x,y,a,4);
    if(t>.6)rect(g,'#cba17b',x,y,a*.38,b);
    rect(g,'#304154',x+a*.48,y,2,b);rect(g,'#304154',x,y+b*.69,a,2);
   }
  },2)
 }
}
function tree(type){
 const palm=type>3;
 return surface(512,512,(g)=>{
  function branch(x,y,a,len,w,d){
    let x2=x+C(a)*len,y2=y+S(a)*len;
    g.strokeStyle=d>3?'#514937':'#434730';g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke();
    if(d>0){branch(x2,y2,a-.2-r()*.65,len*(.63+r()*.2),w*.66,d-1);branch(x2,y2,a+.3+r()*.51,len*(.61+r()*.25),w*.65,d-1)}
  }
  if(palm){
    let ox=256,oy=141;g.lineCap='round';
    const frond=(a,len,curve,i)=>{
      let base=pick(['#2b6331','#365926','#3a7729','#75a534','#549039','#749a30','#376c2d']);
      let dir=i%2?1:-1,dy=S(a),dx=C(a)*dir;
      let x=ox,y=oy;
      for(let j=0;j<68;j++){
        let u=j/68,px=x,py=y;
        x=ox+dx*len*u;y=oy+dy*len*u+curve*u*u*len;
        g.strokeStyle=base;g.lineWidth=5-u*4;g.beginPath();g.moveTo(px,py);g.lineTo(x,y);g.stroke();
        for(let side of [-1,1]){
          let l=(.2+r()*.27)*Math.pow(S(u*PI),.58)*len*.59;
          let tx=x+dx*l*.76-side*l*(dy+curve*u*2)*.42,ty=y+(dy*.52+curve*u+.41)*l+side*l*.5;
          g.beginPath();g.moveTo(x,y);g.quadraticCurveTo((x+tx)/2,(y+ty)/2-9,tx,ty);g.lineWidth=.8+1.5*r();g.strokeStyle=r()<.18?'#b1be49':base;g.stroke()
        }
      }
    }
    for(let j=0;j<23;j++)frond(-1.29+r()*1.64,127+r()*122,.44+r()*.27,j)
  }else{
    // Irregular crowns with distinct scaffolding and separate, backlit shoots.
    const pal=[['#152f2c','#204939','#396038','#5e853f','#8fa944','#c2d676'],['#163534','#234738','#346748','#498351','#78a747','#accc76'],['#263531','#40502e','#566c33','#78933a','#99b747','#c2cf65'],['#342e2e','#5b3441','#872e4a','#b83654','#db5360','#fc8393']][type]
    const groups=[],lift=type===2?-.15:0
    for(let j=0;j<18;j++){
     const t=j*2.4,d=j<10?.83:.37,ax=249+C(t)*d*197+(r()-.5)*32,ay=197+S(t)*d*139+(r()-.5)*48
     const px=251+(ax-248)*.35,py=306+(ay-207)*.45
     g.strokeStyle=j%2?'#53473c':'#49433c';g.lineWidth=7;g.beginPath();g.moveTo(255,388+j%5*7);g.quadraticCurveTo(px,py+32,ax,ay);g.stroke()
     branch(px,py+.5,Math.atan2(ay-py,ax-px),24,3.7,3)
     for(let i=0;i<8;i++){
      let a=r()*T,s=40*Math.sqrt(r()),x=ax+C(a)*s,y=ay+S(a)*s*.7
      groups.push([Math.max(53,Math.min(456,x)),Math.max(40,y),r()*33+22,j*.73])
     }
    }
    groups.sort((a,b)=>b[1]-a[1])
    for(let [x,y,s,phase] of groups){
     let key=(308-y)/118+S(phase)*.58+lift
     for(let k=0;k<118;k++){
      let a=r()*T,ds=Math.sqrt(r()),dy=ds*S(a),dx=ds*C(a),off=key-dy*1.35-dx*.64+r()*1.95
      let light=Math.max(0,Math.min(5,Math.floor(off)))
      let u=x+dx*s,v=y+dy*s*.79
      g.fillStyle=pal[light];g.beginPath();g.ellipse(u,v,(ds<.77?4:1.6)+r()*5.8,1.65+r()*3.9,a,0,T);g.fill()
      if(k%2===0){
       g.fillStyle=pal[Math.min(5,light+1)];g.beginPath();g.ellipse(u+4,v-5,3.5,1.7,a-.4,0,T);g.fill()
      }
     }
    }
  }
 },0,6)
}
const clampColor=n=>Math.max(0,Math.min(4,Math.floor(n)));
function roadboard(a,b,c,st,side){
 return surface(1024,512,(g,w,h)=>{
  rect(g,'#0755ac',0,0,w,h);g.strokeStyle='white';g.lineWidth=9;g.beginPath();g.roundRect(8,8,w-16,h-16,19);g.stroke();
  txt(g,a,512,83,86,'white',740);
  txt(g,st,512,161,44,'white',700,500);
  g.strokeStyle='white';g.lineWidth=19;g.lineJoin='miter';g.beginPath();
  g.moveTo(512,478);g.lineTo(512,222);g.moveTo(472,262);g.lineTo(512,221);g.lineTo(552,262);
  g.moveTo(289,360);g.lineTo(735,360);g.moveTo(333,319);g.lineTo(289,360);g.lineTo(333,401);g.moveTo(691,319);g.lineTo(735,360);g.lineTo(691,401);g.stroke();
  txt(g,b,171,279,65,'#fff',275);txt(g,c,853,279,65,'#fff',275);
  txt(g,'深 圳',921,82,45);
  txt(g,side,158,408,33,'#fff',245,500);txt(g,side,865,408,33,'#fff',245,500);
 },2)
}
export function initPaint(baseOnly=false){
 mats.turf=surface(512,512,(g,w,h)=>{
  let seed=857,noise=()=>(seed=Math.imul(seed,16807)>>>0)/4294967296
  rect(g,'#ecf1dc',0,0,w,h)
  for(let i=0;i<6200;i++){
   let x=noise()*w,y=noise()*h,d=2+noise()*15
   g.fillStyle=i%3?'#81976417':'#fff6c931'
   g.beginPath();g.ellipse(x,y,d,d*.72,noise()*3.14,0,T);g.fill()
  }
  for(let i=0;i<83333;i++){
   let x=noise()*w,y=noise()*h
   g.strokeStyle=i%3?'#75845466':'#ffffddb0';g.lineWidth=.5+noise()
   g.beginPath();g.moveTo(x,y);g.lineTo(x+3*noise()-1,y-1-3*noise());g.stroke()
  }
 },1)
 mats.road=surface(512,512,(g,w,h)=>{rect(g,'#666b74',0,0,w,h);for(let j=0;j<95;j++)rect(g,pick(['#10233609','#fff2be07']),r()*512,0,r()*11,512);
  for(let i=0;i<1800;i++)rect(g,'#15181123',r()*512,r()*512,r()*2,r()*3);
  noise(g,27)},1);
 mats.pave=surface(256,256,(g)=>{rect(g,'#9f9e97',0,0,256,256);
  for(let y=0;y<8;y++)for(let x=-1;x<4;x++)rect(g,pick(['#c8c7bf','#d2d1c9','#ccccc6','#c8c5bc']),x*64+y%2*32,y*32,63,31);noise(g,14)},1);
 mats.lawn=surface(256,256,g=>{rect(g,'#87ad4f',0,0,256,256);noise(g,45)},1);
 mats.leaves=surface(256,128,g=>{rect(g,'#406524',0,0,256,128);for(let i=0;i<4500;i++)rect(g,pick(['#58852f','#385e2b','#81ac3a','#628632','#9cbc36']),r()*256,r()*128,6,5)},0);
 mats.flowers=surface(256,128,g=>{rect(g,'#435b27',0,0,256,128);for(let i=0;i<3000;i++)rect(g,pick(['#436d34','#214c2d','#d52254','#e14a65','#fd8191','#7d9733']),r()*256,r()*128,7,6)},0);
 for(let i=0;i<12;i++)facades.push(facade(i));
 for(let j=0;j<4;j++)trees.push(tree(j));palms.push(tree(4),tree(5));
 mats.arrow=surface(128,256,(g)=>{
 g.fillStyle='white';g.beginPath();g.moveTo(64,0);g.lineTo(124,103);g.lineTo(77,82);g.lineTo(77,256);g.lineTo(51,256);g.lineTo(51,82);g.lineTo(4,103);g.fill()
 },1)
 mats.shade=surface(128,128,(g)=>{let c=g.createRadialGradient(64,64,0,64,64,64);c.addColorStop(0,'#040e1aff');c.addColorStop(.62,'#08101bcd');c.addColorStop(.83,'#06101b77');c.addColorStop(1,'#08132000');rect(g,c,0,0,128,128)},4);
 mats.glow=surface(64,64,(g)=>{let c=g.createRadialGradient(32,32,0,32,32,32);c.addColorStop(0,'#fffedaed');c.addColorStop(1,'#ffb46400');rect(g,c,0,0,64,64)},6);
 if(baseOnly)return
 boards.push(roadboard('布龙路','民治','杨美','Bulong Rd','Bulong Rd'),
 roadboard('坂雪岗大道','雅园路','吉华路','Banxuegang Ave','Banxuegang Ave'));
 // Reference for the composition of the south elevation: CSCEC completion photographs, October 2024.
 mats.fins=surface(512,512,g=>{
  rect(g,gradient(g,['#b2a468','#dfcf8e','#c2b672','#b7a964'],512,true),0,0,512,512);
  for(let x=0;x<512;x+=16){rect(g,'#726837',x,0,4,512);rect(g,'#f0e7b7',x+5,0,4,512)}
  for(let y=128;y<512;y+=128)rect(g,'#403a232b',0,y,512,2);
  noise(g,8)
 });
 mats.rhombus=surface(512,512,g=>{
  rect(g,'#ebeae5',0,0,512,512);g.lineWidth=2;g.strokeStyle='#adafa8';
  for(let i=-512;i<=1024;i+=64){
   g.beginPath();g.moveTo(i,0);g.lineTo(i+256,512);g.moveTo(i,0);g.lineTo(i-256,512);g.stroke()
  }
  noise(g,13)
 });
 mats.screen=surface(512,256,g=>{
  rect(g,gradient(g,['#101820','#203339','#14191e'],256),0,0,512,256);
  for(let x=0;x<512;x+=16)for(let y=0;y<256;y+=16)rect(g,'#b7c9bb17',x,y,15,15)
 });
 mats.vanke=surface(512,256,g=>{
  txt(g,'vanke',217,101,141,'#ffffff',380,600);txt(g,'坂田万科广场',230,199,48,'#ffffff',370,600);
  for(let i=0;i<4;i++){
   g.save();g.translate(436,111);g.rotate(i*PI/2+.21);
   g.beginPath();g.moveTo(0,0);g.bezierCurveTo(-18,-24,-15,-58,16,-64);g.bezierCurveTo(34,-42,25,-16,0,0);
   g.fillStyle=['#51be65','#97dd3a','#039877','#5ba735'][i];g.fill();g.restore()
  }
 },2)
 mats.signs={mall:label('坂田万科广场',null,'white',4,'VANKE  MALL',2),rainbow:label('天 虹','#c3263b','#fff',2,'Rainbow',2),max:label('MAX CITY',null,'white',4,'百佳华购物中心',2)}
 mats.hw=label('H U A W E I','#234c50','#eef3f5',8,'',2)
 mats.cloud=label('天 安 云 谷','#344e62','#fff',8,'TIAN AN CLOUD PARK',2)
 mats.sub=label("M","#00846e","white",1,"",2);
 mats.metro=entrances.map(([, ,i,exit])=>surface(512,128,g=>{const station=stationData[i][0];rect(g,'#006854',0,0,512,128);txt(g,station,170,44,59);txt(g,stationData[i][1],170,96,28);rect(g,'#75c653',0,118,512,10);
  g.fillStyle='white';g.beginPath();g.arc(53,58,34,0,T);g.fill();txt(g,'M',53,56,44,'#007766');
  rect(g,i===2||i>=4?'#e45d8d':'#995bbd',277,30,58,58);txt(g,i===2||i>=4?'10':'5',306,58,37);
  if(i==1){rect(g,'#fa6996',341,30,58,58);txt(g,'10',370,58,32)}
  rect(g,'#07503e',414,0,98,118);txt(g,exit,464,56,exit.length===1?74:53,'#ffe574')
 },2))
}
