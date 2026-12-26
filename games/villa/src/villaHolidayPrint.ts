import type { HolidayKind } from './villaHolidayTypes.js';

/** Small two-colour linocut landscapes in the outing guide. */
export function holidayPrint(canvas:HTMLCanvasElement,kind:HolidayKind,season:number){
  canvas.width=860;canvas.height=276;
  canvas.setAttribute('aria-hidden','true');
  const c=canvas.getContext('2d');if(!c)return;
  const ink='#194d47',cream='#fff0c9',sun='#fff7dc',brick='#b15332',peach='#f3aa61';
  const leaf=['#80a37e','#628a60','#c18554','#9bb2ac'][season];
  const pale=['#c4dba4','#a9bf8c','#f3c37f','#c3d9d4'][season];
  const path=(fill:string,d:string)=>{c.fillStyle=fill;c.fill(new Path2D(d));};
  const line=(color:string,w:number,d:string)=>{c.strokeStyle=color;c.lineWidth=w;c.stroke(new Path2D(d));};
  const oval=(color:string,x:number,y:number,w:number,h=w,angle=0)=>{
    c.beginPath();c.ellipse(x,y,w,h,angle,0,Math.PI*2);c.fillStyle=color;c.fill();
  };
  const box=(color:string,x:number,y:number,w:number,h:number)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  c.lineCap='round';c.lineJoin='round';
  const pool=kind==='pool',meadow=kind==='meadow',grill=kind==='grill';
  const sky=c.createLinearGradient(0,0,0,186);
  sky.addColorStop(0,pool?'#86c4cb':grill?'#dfa072':'#bed5c7');sky.addColorStop(1,cream);
  c.fillStyle=sky;c.fillRect(0,0,860,276);
  oval(sun,grill?690:610,76,50);
  path(pale,'M0 110Q193 43 395 121Q635 46 860 83V195H0Z');
  path(leaf,'M0 90Q166 121 336 120Q567 87 617 133Q755 72 860 72V167H0Z');
  for(let i=0;i<33;i++){
    const x=12+26*i+9*Math.sin(i*1.8),y=120+5*Math.cos(i*.8),h=20+(i*23)%54;
    if(x>246&&x<640)continue;
    oval(i%4?'#386856':ink,x,y-h*.42,11+(i%3)*3,h*.66,.12*Math.sin(i));
    line(ink,4,'M'+x+' '+(y-h*.5)+'v'+(h*.9));
  }
  path(ink,'M0 118Q357 123 860 116V159H0Z');
  if(meadow||grill){
    box(grill?'#d1a078':pale,0,132,860,144);
    if(grill){
      for(let n=0;n<14;n++)box(ink,16+64*n,108,6,87);
      box(ink,0,103,860,9);box('#805542',0,185,860,6);
      line(ink,10,'M295 172L267 292M558 172L580 292');
      path(ink,'M213 144Q228 227 426 227Q622 223 640 144Z');
      oval('#823d29',426,144,214,38);oval(peach,426,145,176,29);
      for(let n=0;n<10;n++)line(ink,5,'M'+(243+39*n)+' '+(128-17*Math.sin(n/3))+'l18 '+(30+30*Math.sin(n/3)));
      for(let i=0;i<3;i++){
        const x=277+i*84,y=138+6*(i%2);
        line(cream,4,'M'+x+' '+y+'l112 24');
        for(let j=0;j<4;j++)oval([leaf,brick,cream,brick][j],x+j*18+13,y+j*4+2,10,15,.2);
        line(cream,5,'M'+(x+32)+' 101c-34 -23 30 -28 1 -63');
      }
    }else{
      path('#659282','M0 119Q344 146 860 120V146Q624 167 0 147Z');
      path(leaf,'M0 178Q580 223 860 147V276H0Z');
      path(cream,'M186 177H657L826 281H28Z');
      for(let i=0;i<6;i++)line('#da8d70',24,'M'+(228+80*i)+' 189l'+((i-2.5)*49)+' 98');
      for(let i=0;i<3;i++)box(brick,196-i*55,185+34*i,447+i*112,11);
      line(ink,9,'M265 180Q312 24 395 165');
      oval(ink,336,161,94,19);
      oval(peach,349,149,30,24);oval(brick,293,156,22);oval(cream,387,142,25,58,.45);
      line(peach,5,'M377 112l23 8M370 129l24 8M364 147l24 8');
      path('#b97138','M242 161Q321 184 430 161L404 222Q337 238 267 222Z');
      line(peach,6,'M257 184Q332 200 418 184M266 205Q327 219 411 205');
      oval(ink,554,233,87,20);oval(sun,554,227,91,24);oval(peach,551,222,66,17);oval(brick,551,217,40,9);
      box(ink,555,130,42,70);oval(ink,576,129,21,12);box(cream,558,117,36,11);
      for(let i=0;i<2;i++)for(let j=0;j<5;j++){
        const x=75+690*i+24*Math.sin(6+j*2),y=196+28*Math.cos(j);
        oval(cream,x,y,9);oval(peach,x,y,4);
      }
    }
    return;
  }
  box(pool?'#68b7b2':'#67a098',0,129,860,147);
  for(let n=0;n<36;n++)box(n%3?'#9accc0':'#43867d',(n*247)%837,135+(n*17)%145,18+(n*31)%76,4);
  if(pool){
    box(cream,0,121,860,21);box(ink,0,136,860,5);
    for(const x of [146,219]){
      line(ink,12,'M'+x+' 130q12 -76 45 -37q9 11 -6 83');
      line(sun,5,'M'+x+' 125q10 -64 39 -36');
    }
    c.save();c.translate(508,205);c.rotate(-.11);c.scale(1,.52);
    oval('#317572',8,22,212,84);oval(cream,0,0,211,82);oval(ink,0,0,194,71);
    for(let i=-2;i<3;i++){
      const span=153-i*i*12;
      line(i%2?cream:'#6bb8a5',25,'M-'+span+' '+(i*27)+'H'+span);
    }
    c.restore();
    oval(peach,614,154,53,20);oval(cream,610,143,35,20);oval(brick,610,149,34,8);oval(peach,610,138,33,17);
    return;
  }
  const floatX=kind==='pond'?480:385;
  for(const [r,h] of [[105,23],[67,13],[44,8]]){
    c.beginPath();c.ellipse(floatX,213,r,h,0,0,Math.PI*2);c.strokeStyle=cream;c.lineWidth=3;c.stroke();
  }
  line(ink,10,'M-5 169Q131 36 344 28');line(cream,3,'M344 28Q'+floatX+' 80 '+floatX+' 174');
  oval(cream,floatX,185,17,31);oval(brick,floatX,176,16,23);box(cream,floatX-16,183,32,9);
  line(brick,6,'M'+floatX+' 164v-32');
  for(let i=0;i<12;i++){
    const x=666+i*19,y=155+i*29%80;
    line(ink,7,'M'+x+' 300Q'+(x-12)+' '+y+' '+(x-44)+' '+(y-48));oval(brick,x-43,y-46,8,25,-.45);
  }
}
