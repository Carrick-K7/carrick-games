import { grandTourRoute } from './villaGrandTour.js';
import { VILLA_AIRFIELD, VILLA_PRIVATE_G700 } from './villaAirfieldLayout.js';
import { VILLA_CIRCUITS, VILLA_GOLF } from './villaSouth.js';
import { G700_SEATS, G700_ZONES } from './villaGrandJetCabinLayout.js';
import { VILLA_GRAND_JET as jet } from './villaGrandJetModelDatums.js';
import type { VillaFlightState } from './villaFlight.js';
import type { VillaGrandJetVisit } from './villaGrandJetVisit.js';
import { DATA_FONT } from './villaTypography.js';

type Point={x:number;z:number};
function frame(canvas:HTMLCanvasElement,h:number){
  canvas.width=1080;canvas.height=h*2;
  const c=canvas.getContext('2d');
  if(!c)return null;
  c.scale(2,2);c.lineCap=c.lineJoin='round';
  c.fillStyle='#162f40';c.fillRect(0,0,540,h);
  c.strokeStyle='#254452';
  for(let x=0;x<=540;x+=24)for(let y=0;y<h;y+=24)c.strokeRect(x,y,24,24);
  return c;
}

export function paintGrandChart(canvas:HTMLCanvasElement,f:VillaFlightState){
  const h=244,c=frame(canvas,h);
  if(!c)return;
  const points=grandTourRoute(f);
  const extent=[...points,f,{x:-100,z:-180},{x:100,z:760}];
  const xx=extent.map(p=>p.x),zz=extent.map(p=>p.z);
  const middle=(values:number[])=>(Math.max(...values)+Math.min(...values))*.5;
  const cx=middle(xx),cz=middle(zz);
  const k=Math.min(478/(Math.max(...xx)-Math.min(...xx)),194/(Math.max(...zz)-Math.min(...zz)));
  const x=(p:Point)=>270+(p.x-cx)*k,z=(p:Point)=>h/2+(p.z-cz)*k;
  const line=(pts:readonly Point[],ink:string,width:number)=>{
    c.strokeStyle=ink;c.lineWidth=width;c.beginPath();
    for(const p of pts)c.lineTo(x(p),z(p));
    c.stroke();
  };
  for(const track of VILLA_CIRCUITS)line(track.route,'#668795',2.6);
  for(const hole of VILLA_GOLF)line([hole.tee,hole.green],'#507b6e',Math.max(3,41*k));
  const field=VILLA_AIRFIELD.runway;
  const runway=[{x:field.minX,z:field.minZ+22.5},{x:field.maxX,z:field.minZ+22.5}];
  line(runway,'#87b5be',Math.max(6,45*k));
  c.setLineDash([5,6]);line(runway,'#172a37',1.5);c.setLineDash([]);
  line(points,'#162a33',5);line(points,'#ffc683',2.4);
  c.fillStyle='#ffe0b6';
  for(const p of points){c.beginPath();c.arc(x(p),z(p),3.1,0,Math.PI*2);c.fill();}
  c.fillStyle='#faf1da';c.font='500 15px '+DATA_FONT;
  c.fillText('N',19,47);
  c.fill(new Path2D('M23 8 30 29 23 24 16 29Z'));
  c.strokeStyle='#adc1c2';c.lineWidth=1.5;
  c.beginPath();c.moveTo(18,h-25);c.lineTo(18+500*k,h-25);c.stroke();c.fillText('500 m',18,h-7);
  c.beginPath();c.arc(x(VILLA_PRIVATE_G700),z(VILLA_PRIVATE_G700),8,0,Math.PI*2);c.stroke();
  c.translate(x(f),z(f));c.rotate(f.heading);
  const craft=new Path2D('M0-17Q3-16 3-5L16 3V6L3 2 2 10 7 14V16L0 14-7 16V14L-2 10-3 2-16 6V3L-3-5Q-3-16 0-17Z');
  c.strokeStyle='#132c37';c.lineWidth=3;c.stroke(craft);c.fillStyle='#fff8e6';c.fill(craft);
}

/** The drawing is a plan view. Station locations come from the same metres
 * as the aisle and the individual round windows on the two sides. */
export function paintGrandCabin(canvas:HTMLCanvasElement,v:VillaGrandJetVisit){
  const c=frame(canvas,196);
  if(!c)return;
  const u=(z:number)=>104+(z-jet.cabin.start)*23;
  const y=(x:number)=>93+32*x;
  const block=(x:number,z:number,w:number,d:number,fill:string,r=3)=>{
    c.fillStyle=fill;c.beginPath();c.roundRect(u(z-d/2),y(x-w/2),23*d,32*w,r);c.fill();
  };
  c.fillStyle='#daceb8';c.fill(new Path2D('M16 93Q37 48 95 48H483Q517 48 522 93Q517 138 483 138H95Q37 138 16 93Z'));
  c.fillStyle='#51443c';c.fill(new Path2D('M23 93Q44 54 95 54H483Q512 54 516 93Q512 132 483 132H95Q44 132 23 93Z'));
  block(0,-1.45,2.37,17,'#aa805d');block(.06,-1.4,.46,17.9,'#ebcf9f');
  for(const side of [-1,1]){
    block(.5*side,-11.25,.57,.72,'#adc4bd');
    for(const [j,z] of jet.windows.z.entries())block(1.32*side,z,.16,.67,v.suite.blinds[j+(side>0?10:0)]?'#798890':'#b5f1fa');
    block(.78*side,-7.65,.69,2.01,'#584335');
    block(side*.82,5.84,.66,1.93,'#e6d1b5');
  }
  for(const s of G700_SEATS){
    block(s.x,s.z,.52,.55,'#fff0d3');
    block(s.x,s.z-.23*Math.cos(s.yaw),.52,.10,'#c6b7a1',1);
  }
  block(.88,-2.2,.52,2.1,'#554a41');block(-.55,.55,1.05,.78,'#775947');
  block(-.56,3.29,1.09,2.01,'#fff1d9');block(-.56,3.66,1.09,1.09,'#8eabb1');
  block(.86,3.3,.53,2.24,'#5c4539');
  c.textAlign='center';c.font='500 17px '+DATA_FONT;
  for(const [i,s] of G700_ZONES.entries()){
    const end=G700_ZONES[i+1]?.start??jet.cabin.end;
    c.fillStyle='#ecd8af';c.fillText('0'+(i+1),u((s.start+end)*.5),168);
    if(i)block(0,s.start,2.39,.073,'#77604a',0);
  }
  if(v.phase!=='outside'){
    const p=v.phase==='pilot'?{x:0,z:-11.65}:v.eye;
    c.strokeStyle='#fff5d6';c.lineWidth=3;c.fillStyle='#13645e';
    c.beginPath();c.arc(u(p.z),y(p.x),6.6,0,Math.PI*2);c.fill();c.stroke();
  }
}
