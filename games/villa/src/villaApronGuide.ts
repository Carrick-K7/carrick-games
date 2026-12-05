import { VILLA_AIRFIELD as field, VILLA_AIRPORT_DROPOFF as terminalCourt, VILLA_PRIVATE_APRON as privateApron,
  VILLA_APRON_CAR_PARK, VILLA_APRON_CAR_PARK_MID, VILLA_APRON_CAR_PARK_NORTH,
  VILLA_PRIVATE_BOARDING_ROUTES, VILLA_PRIVATE_G650, VILLA_PRIVATE_SKYLARK, VILLA_PRIVATE_WALK, VILLA_PRIVATE_WILLOW } from './villaAirfieldLayout.js';
import { VILLA_AIRPORT_ASPHALT_OUTLINE } from './villaAirportApproachLayout.js';
import type { VillaMapDrawOptions } from './villaMapUi.js';
import type { VillaPosition } from './villaWorld.js';

/** The two doors a visitor may actually board, and the grand tourer's reserved
 * stand: the passenger gates of the private apron. */
const GATES = [VILLA_PRIVATE_WILLOW.boarding, VILLA_PRIVATE_SKYLARK.boarding] as const;
const RESERVED = VILLA_PRIVATE_G650.boarding;
const gateX = [...GATES.map(g => g.x), RESERVED.x], gateZ = [...GATES.map(g => g.z), RESERVED.z];
/** A visitor at the terminal needs the two pedestrian routes, not a kilometre-wide chart. */
export function nearVillaPassengerGates(p:VillaPosition){
  return p.y<8 && p.x>field.terminal.x-19 && p.x<Math.max(...gateX)+8 && p.z>Math.min(...gateZ)-6 && p.z<Math.max(...gateZ)+6;
}
export function drawVillaApronGuide(ctx:CanvasRenderingContext2D,opts:VillaMapDrawOptions){
  const {panel,compact,scale:s,zh,dark,position,yaw}=opts;
  const y0=panel.y+(compact?57*s:133),h=Math.max(20,panel.y+panel.h-y0-31*s),w=Math.max(40,panel.w-30*s);
  const a={minX:field.terminal.x-46,maxX:Math.max(...gateX)+16,minZ:field.terminal.z-30,maxZ:Math.max(...gateZ)+16};
  const k=Math.min(w/(a.maxX-a.minX),h/(a.maxZ-a.minZ));
  const ox=panel.x+panel.w/2-(a.minX+a.maxX)*k/2,oz=y0+h/2-(a.minZ+a.maxZ)*k/2;
  const mx=(x:number)=>ox+x*k,mz=(z:number)=>oz+z*k;
  const rect=(x1:number,x2:number,z1:number,z2:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(mx(x1),mz(z1),(x2-x1)*k,(z2-z1)*k);};
  const path=(pts:readonly {x:number;z:number}[])=>{ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(mx(p.x),mz(p.z)):ctx.moveTo(mx(p.x),mz(p.z)));};
  ctx.save();ctx.beginPath();ctx.rect(panel.x+8*s,y0,panel.w-16*s,h);ctx.clip();
  rect(a.minX,a.maxX,a.minZ,a.maxZ,dark?'#34463c':'#d9dfce');
  const rw=field.runway,f=field.apron;rect(rw.minX,rw.maxX,a.minZ,rw.maxZ,'#7a8581');
  const cx=(rw.minX+rw.maxX)/2;for(let z=a.minZ;z<rw.maxZ-5;z+=12)rect(cx-.4,cx+.4,z,z+6,'#e9e9dc');
  rect(f.minX,f.maxX,a.minZ,f.maxZ,'#aaa99f');
  // The private apron is where every player aeroplane stands now.
  rect(privateApron.minX,privateApron.maxX,a.minZ,a.maxZ,'#aaa99f');
  path(VILLA_AIRPORT_ASPHALT_OUTLINE);ctx.closePath();ctx.fillStyle='#777f7b';ctx.fill();
  const t=field.terminal;rect(t.x-t.width/2,t.x+t.width/2,t.z-t.depth/2,t.z+t.depth/2,dark?'#958370':'#c4aa8a');
  // The three car parks: the eight southern bays and the four new ones.
  for(const p of [VILLA_APRON_CAR_PARK,VILLA_APRON_CAR_PARK_NORTH,VILLA_APRON_CAR_PARK_MID])rect(p.minX,p.maxX,p.minZ,p.maxZ,dark?'#6c716d':'#7f837c');
  for(const [route,color] of [[VILLA_PRIVATE_WALK,dark?'#e7bb8a':'#845628'],[VILLA_PRIVATE_BOARDING_ROUTES.skylark,dark?'#99dbd3':'#226d68']] as const){
    path(route);ctx.lineWidth=5*s;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=dark?'#22352e':'#fff9e9';ctx.stroke();ctx.strokeStyle=color;ctx.lineWidth=2.3*s;ctx.stroke();}
  const text=(str:string,x:number,z:number)=>{ctx.font=`600 ${12*s}px system-ui,sans-serif`;ctx.textBaseline='middle';ctx.textAlign='right';ctx.fillStyle=dark?'#fff4df':'#263a32';ctx.fillText(str,mx(x)-9*s,mz(z),Math.max(60*s,mx(x)-panel.x-22*s));};
  for(const [i,q] of [field.boarding,VILLA_PRIVATE_SKYLARK.boarding].entries()){
    ctx.beginPath();ctx.arc(mx(q.x),mz(q.z),5*s,0,2*Math.PI);ctx.fillStyle=i?'#24706a':'#8b6238';ctx.fill();ctx.lineWidth=2*s;ctx.strokeStyle='#fff4df';ctx.stroke();
    text(i?(zh?'云雀公务机':'Skylark jet'):(zh?'柳莺旅行机':'Willow tourer'),q.x,q.z);}
  text(zh?'落客区':'Drop-off',terminalCourt.x,terminalCourt.z);
  ctx.translate(mx(position.x),mz(position.z));ctx.rotate(-yaw);ctx.beginPath();ctx.moveTo(0,-8*s);ctx.lineTo(5*s,5*s);ctx.lineTo(0,2*s);ctx.lineTo(-5*s,5*s);ctx.closePath();ctx.fillStyle='#bb603d';ctx.fill();ctx.strokeStyle='#fff9e7';ctx.lineWidth=1.4*s;ctx.stroke();ctx.restore();
  ctx.font=`${12*s}px system-ui,sans-serif`;ctx.fillStyle=dark?'#e4e6d6':'#414f45';ctx.textAlign='left';ctx.fillText(zh?'机坪步道 · 北去云雀，南去柳莺':'Apron walks · Skylark north, Willow south',panel.x+9*s,panel.y+panel.h-12*s,panel.w-18*s);
}
