import { CIRCUITS, CIRCUIT_SPLITS, type CircuitTrial } from './villaCircuit.js';
import { lapClock } from './villaMotorClub.js';
import { UI_FONT, DATA_FONT } from './villaTypography.js';

interface TimingStrip {
  x:number; y:number; scale:number; compact:boolean; zh:boolean;
  speed:string; braking:boolean; handbrake:boolean;
}
/** In a corner the eye can stay on the line. The elapsed clock never
 * changes width and the delta always has a sign as well as a colour. */
export function drawCircuitHud(ctx:CanvasRenderingContext2D,t:CircuitTrial,strip:TimingStrip){
  if(!t.id)return;
  const {x,y,scale,compact,zh,speed,braking,handbrake}=strip,track=CIRCUITS[t.id];
  const running=t.phase==='running',invalid=t.phase==='invalid';
  const width=compact?210:294,small=compact?12:14,clock=compact?20:26;
  const row=compact?18:22,inner=width-20;
  const warm='#ffda9b',paper='#fff8e7',green='#8be7c9',coral='#ffb39c';
  const bottom=running&&t.best;
  const height=row*2+clock+19+(bottom?row:0);
  ctx.save();
  ctx.translate(x,y);ctx.scale(scale,scale);
  ctx.fillStyle='rgba(17,31,31,.9)';ctx.beginPath();ctx.roundRect(0,0,width,height,9);ctx.fill();
  ctx.textBaseline='middle';
  const label=(str:string,left:number,mid:number,max:number,size:number,color:string,mono=false,right=false)=>{
    ctx.textAlign=right?'right':'left';ctx.fillStyle=color;
    ctx.font='600 '+size+'px '+(mono?DATA_FONT:UI_FONT);ctx.fillText(str,left,mid,max);
  };
  label(speed,10,6+row*.5,inner-40,small,warm,true);
  const flag=handbrake?(zh?'急刹':'STOP'):braking?(zh?'刹车':'BRAKE'):running?'S'+(1+t.splits.length):'';
  label(flag,width-10,6+row*.5,44,small,handbrake||braking?coral:paper,false,true);
  const middle=10+row+clock*.5;
  if(running){
    label(lapClock(t.elapsed),10,middle,inner*.68,clock,paper,true);
    const delta=t.delta;
    if(delta!=null){
      const sign=delta<0?'−':'+';
      label(sign+Math.abs(delta).toFixed(2),width-10,middle,inner*.3,compact?14:18,delta>0?coral:green,true,true);
    }
  }else{
    const msg=t.reason==='wrong-way'?(zh?'逆行':'Wrong way'):t.reason==='shortcut'?(zh?'抄近路':'Shortcut'):(zh?'驶出赛道':'Off course');
    label(invalid?msg+(zh?' · 本圈无效':' · lap void'):(zh?'越过起线开始计时':'Cross the line to start'),10,middle,inner,small+2,invalid?coral:paper);
  }
  const name=t.id==='shanghai'?(zh?'上海':'Shanghai'):(zh?'纽北':'Nordschleife');
  const at=11+row*1.5+clock;
  label(name,10,at,inner*.45,small,paper);
  label((running?(t.progress/1000).toFixed(2)+' / ':'')+(track.metres/1000).toFixed(3)+' km',width-10,at,inner*.65,small,paper,true,true);
  if(bottom) {
    label('PB  '+lapClock(bottom.time),10,at+row,inner*.53,small,green,true);
    if(t.last)label((zh?'上圈 ':'Last ')+lapClock(t.last.time),width-10,at+row,inner*.45,small,paper,false,true);
  }
  ctx.fillStyle='#58605a';ctx.fillRect(10,height-7,inner,3);
  ctx.fillStyle=invalid?coral:warm;ctx.fillRect(10,height-7,Math.min(1,t.progress/track.metres)*inner,3);
  ctx.fillStyle=paper;
  for(const s of CIRCUIT_SPLITS[t.id])ctx.fillRect(9+inner*s/track.metres,height-8,2,5);
  ctx.restore();
}
