import { GOLF_FIELDS, golfLocal, golfStripe } from './villaGolfCourse.js';
import type { SurveyPoint } from './villaSouth.js';
import type { VillaHoliday } from './villaHoliday.js';

/** Tee at the bottom, flag at the top. The same survey describes the real
 * sand, water and fairway. The small diagram exaggerates width on long holes. */
export function plotHolidayHole(canvas:HTMLCanvasElement,s:VillaHoliday){
  const g=s.golf,b=s.buggy,h=GOLF_FIELDS[g.hole-1];
  const c=canvas.getContext('2d');if(!c||!h)return;
  const W=120,H=196,length=h.hole.metres,along=(H-38)/length;
  c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  c.clearRect(0,0,W,H);
  const pt=(p:SurveyPoint)=>{
    const q=golfLocal(h.hole,p);
    return {x:W/2-q.x*1.09,y:H-17-q.z*along};
  };
  c.lineCap='round';c.lineJoin='round';
  c.beginPath();
  for(const sign of [1,-1])for(let i=0;i<=40;i++){
    const t=.07+.91*(sign===1?i/40:1-i/40),v=golfStripe(t);
    c.lineTo(W/2-(v.x+sign*v.width)*1.09,H-17-t*length*along);
  }
  c.closePath();c.fillStyle='#55765a';c.fill();
  const oval=(q:SurveyPoint&{rx:number;rz:number},color:string)=>{
    const p=pt(q);c.beginPath();
    c.ellipse(p.x,p.y,Math.abs(h.axis.x)>.5?q.rz:q.rx,Math.max((Math.abs(h.axis.x)>.5?q.rx:q.rz)*along,3),0,0,Math.PI*2);
    c.fillStyle=color;c.fill();
  };
  oval(h.tee,'#8dac6c');oval(h.fringe,'#84a770');oval(h.green,'#a5c57e');
  for(const sand of h.sand)oval(sand,'#f0d69b');if(h.water)oval(h.water,'#7bbed2');
  const cup=pt(h.green);
  c.beginPath();c.moveTo(cup.x,cup.y);c.lineTo(cup.x,cup.y-14);
  c.strokeStyle='#fff4d6';c.lineWidth=1.7;c.stroke();
  c.beginPath();c.moveTo(cup.x,cup.y-14);c.lineTo(cup.x+11,cup.y-10);c.lineTo(cup.x,cup.y-7);
  c.fillStyle='#ff9b65';c.fill();
  const mark=(p:{x:number;y:number},color:string,r:number)=>{
    c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fillStyle=color;c.fill();
    c.lineWidth=1.4;c.strokeStyle='#17372f';c.stroke();
  };
  const ball=pt(g.ball);
  if(b.active){
    c.beginPath();c.moveTo(pt(b).x,pt(b).y);
    if(b.following)for(let i=b.next;i<b.path.length;i++){const p=pt(b.path[i]);c.lineTo(p.x,p.y);}
    c.lineWidth=1.7;c.strokeStyle='#f8bf76';c.stroke();mark(pt(b),'#f8bd6b',4);
  }else if(g.phase==='aim'&&g.preview){
    const preview=pt(g.preview);
    c.beginPath();c.moveTo(ball.x,ball.y);c.lineTo(preview.x,preview.y);
    c.lineWidth=1.7;c.setLineDash([3,4]);c.strokeStyle='#fff1bb';c.stroke();c.setLineDash([]);
    mark(preview,'#f9c979',3);
  }
  mark(ball,'#fffae8',4.3);
}
