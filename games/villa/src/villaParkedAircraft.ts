import { ovalLoop, roundedLoop, turnedSection, type P3 } from './villaVehicleSections.js';
import { AirportStock } from './villaAirportStock.js';

export type CivilAirframe='regional'|'commuter'|'club';
const tau=Math.PI*2, lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const ink=0x314c5a, aluminium=0xb4bdbb, steel=0x919b9b, rubber=0x424c50;
type Station=readonly[z:number,centre:number,halfWidth:number,halfHeight:number];
interface Drawing { length:number; width:number; height:number; shellY:number; span:number; fin:number; windows:number; top:number; accent:number; accentLight:number }
const drawings:Record<CivilAirframe,Drawing>={
  regional:{length:26.6,width:1.48,height:1.55,shellY:3.05,span:25.6,fin:7.55,windows:13,top:0xf1eee4,accent:0x357d89,accentLight:0x91c7c4},
  commuter:{length:20.4,width:1.20,height:1.34,shellY:2.46,span:23.2,fin:6.25,windows:9,top:0xe8e4d5,accent:0xb76545,accentLight:0xf0b166},
  club:{length:8.9,width:.77,height:.76,shellY:1.49,span:11.5,fin:2.94,windows:2,top:0xf0e8d6,accent:0x38687b,accentLight:0xc38d56},
};
const foil:P3[]=[[0,0,0],[.022,.56,0],[.106,.96,0],[.34,1,0],[.72,.53,0],[1,.025,0],[.958,-.09,0],[.57,-.30,0],[.17,-.40,0],[.035,-.26,0]];
function shoe(b:AirportStock,x:number,y:number,z:number,r:number,w:number) {
  b.put(turnedSection([[-.42*w,.57*r],[-.52*w,.80*r],[-.36*w,r],[.36*w,r],[.52*w,.80*r],[.42*w,.57*r]],12),rubber,[x,y,z]);
  b.rod([x-w*.54,y,z],[x+w*.54,y,z],r*.58,aluminium,10);
}
/** Original static civilian silhouettes for looking across a valley, not flyable
 * vehicles. The wing is a cambered airfoil narrowing outboard; the nose and
 * sweeping livery use the fuselage sections, so windows cannot float off it. */
export function parkedAircraft(b:AirportStock,kind:CivilAirframe) {
  const d=drawings[kind],regional=kind==='regional',club=kind==='club',prop=!regional,{length:L,width:W,height:H,shellY:Y}=d;
  const profiles:Station[]=[[-.50,Y+H*.81,.035,.048],[-.472,Y+H*.69,W*.17,H*.19],[-.421,Y+H*.48,W*.41,H*.44],
    [-.337,Y+H*.18,W*.74,H*.72],[-.247,Y+H*.02,W*.95,H*.92],[-.13,Y,W,H],
    [.14,Y,W,H],[.28,Y,W*.98,H*.97],[.344,Y-.015*H,W*.90,H*.90],
    [.397,Y-.070*H,W*.75,H*.73],[.449,Y-H*.16,W*.51,H*.51],[.483,Y-H*.245,W*.24,H*.257],[.5,Y-H*.27,.030,.037]].map(([z,cy,w,h])=>[z*L,cy,w,h]);
  const ring=([z,cy,w,h]:Station):P3[]=>ovalLoop(w,h,20,.94).map(([x,y])=>[x,cy+y,z]);
  b.loft(profiles.map(ring),(_x,y)=>y<Y-H*.56?0xc3c9c4:d.top,[0,0,1]);
  const sample=(z:number)=>{let k=1;while(k<profiles.length-1&&z>profiles[k][0])k++;const a=profiles[k-1],p=profiles[k],v=(z-a[0])/(p[0]-a[0]);return [lerp(a[1],p[1],v),lerp(a[2],p[2],v),lerp(a[3],p[3],v)];};
  for(const side of [-1,1]) {
    const skin=(z:number,h:number,stand:number):P3=>{const [c,w,r]=sample(z),v=Math.min(.94,Math.max(-.92,h));return [side*(w*(1-Math.abs(v)**(2/.94))**(.94/2)+stand),c+v*r,z];};
    const ribbon=(lo:number,hi:number,shade:number)=>b.sheet(22,2,(s,v)=>{
      const z=lerp(-.468,.384,s)*L,base=-.35+.45*(1-s)**2+.13*Math.sin(s*Math.PI),h=base+lerp(lo,hi,v)*Math.sin(.10+s*Math.PI*.90);
      return skin(z,h,.012);},shade,[side,0,0]);
    ribbon(-.20,.035,d.accent);ribbon(.047,.098,d.accentLight);
    // Split the cockpit windshield into a sloped windscreen and a separate side
    // light. The upper edge has a small rail of fuselage between the two sides.
    b.sheet(5,3,(u,v)=>{const z=L*(.385+.054*u-.016*v);return skin(z,.18+.64*v-.14*u,.016);},ink,[side,.25,.45]);
    b.sheet(4,3,(u,v)=>{const z=L*(.327+.052*u-.013*v);return skin(z,.19+.58*v-.037*u,.017);},0x446171,[side,.18,.2]);
    const rear=club?-.070:-.245,head=club?.227:.244;
    for(let k=0;k<d.windows;k++){
      const z=L*lerp(rear,head,(k+.5)/d.windows),size=club?.63:regional?.35:.42,hh=club?.47:regional?.405:.405;
      // Set glazing flush to the sloping skin. At a distant apron there is no
      // visible frame thickness: use the matching curved face, no extruded windows.
      const outline=roundedLoop(size,hh,Math.min(size,hh)*.36,2).map(([fore,up]):P3=>{const target=z+fore+.11*up;return skin(target,.31+up/H,.021);});
      b.fan(skin(z,.31,.024),outline,0x385365,[side,0,0]);
    }
    if(!club) for(const z of [L*.29,L*-.316]) {
      const edge=roundedLoop(.66,1.40,.15,2).map(([fore,up])=>skin(z+fore,up/H+.078,.019));
      // A thin recessed seal around a flush painted door; no black rectangle of glass down to the ground.
      const inner=roundedLoop(.603,1.342,.132,2).map(([fore,up])=>skin(z+fore,up/H+.078,.021));
      b.loft([edge,inner],0x829793,[side,0,0],false,false);
    }
    const wingStation=(at:number,lead:number,chord:number,y:number,thick:number,twist:number)=>foil.map(([s,h]):P3=>[side*at,y+h*thick+twist*s,lead-chord*s]);
    const high=club?Y+.60:prop?Y+H*.76:Y-H*.48;
    const A=d.span/2,lead=L*(regional?.103:.081),sweep=regional?.176:.055;
    b.loft([wingStation(W*.64,lead,L*.231,high,.24*H,0),wingStation(A*.34,lead-L*sweep*.32,L*.175,high+.09,.155*H,-.017),
      wingStation(A*.76,lead-L*sweep*.78,L*.097,high+.22*H,.081*H,-.024),wingStation(A,lead-L*sweep,L*(regional?.045:.079),high+.34*H,.054*H,-.035)],
      (_x,y)=>y<high-.01?0xa5b1b0:0xdbe0da,[side,0,0]);
    if(regional){const y=high+.34*H;b.loft([wingStation(A-.13,lead-L*sweep,L*.045,y,.070,-.012),wingStation(A+.33,lead-L*sweep-.32,L*.028,y+1.12,.042,0),
      wingStation(A+.44,lead-L*sweep-.48,L*.021,y+1.51,.024,0)],d.accent,[side,1,0]);}
    const ts=club?1.82:regional?4.45:3.45,tail=-(regional?.359:.385)*L,ty=regional?Y+1.51*H:Y+.54*H;
    b.loft([wingStation(W*.15,tail,L*.093,ty,H*.105,0),wingStation(ts*.68,tail-L*.032,L*.064,ty+.14,H*.068,0),
      wingStation(ts,tail-L*.059,L*.042,ty+.25,H*.041,-.015)],d.top,[side,0,0]);
    if(club){b.rod([side*W*.84,Y-.28,0],[side*A*.67,high+.03,lead-.50],.041,0xa7b3b0,5);}
    if(!club){
      const ex=side*A*(regional?.37:.325),ey=prop?high-.58:high-.73,ez=lead-.80,er=prop?.45:.57;
      const ann=(z:number,r:number):P3[]=>ovalLoop(r,r*.98,16).map(([a,h])=>[ex+a,ey+h,ez+z]);
      b.loft([ann(-1.53,er*.50),ann(-.92,er*.80),ann(.08,er*1.06),ann(1.05,er),ann(1.17,.90*er)],regional?0xd4dfdf:d.top,[0,0,1],true,false);
      b.loft([ann(1.17,.90*er),ann(1.20,.82*er),ann(.96,.67*er)],aluminium,[0,0,1],false,false);
      b.loft([ann(.97,.66*er),ann(.92,.62*er)],ink,[0,0,1],false,true);
      if(prop){propeller(b,[ex,ey,ez+1.39],1.31);}
      else {b.box(ex,ey+.55,ez-.14,.16,.55,1.55,0xa8b9be,[.10,0,0]);}
    }
    const tx=side*(club?.99:regional?2.28:1.80),tr=club?.215:.365,tz=-(club?.15:1.0);
    b.rod([tx,tr*1.16,tz],[side*(club?.49:W*.78),high-.04,tz],club?.065:.10,steel,7);
    shoe(b,tx,tr,tz,tr,club?.17:.262);
  }
  // Swept vertical stabiliser: thickness at the root, a soft leading edge, and
  // a fitted coloured panel separated from the upper tip by a climbing flash.
  const fin=(y:number,front:number,end:number,w:number):P3[]=>foil.map(([s,h])=>[h*w,y,L*lerp(front,end,s)]);
  const fy=Y+H*.65;const sections=[fin(fy,-.272,-.489,W*.183),fin(lerp(fy,d.fin,.24),-.329,-.49,W*.13),fin(lerp(fy,d.fin,.69),-.405,-.494,W*.083),fin(lerp(fy,d.fin,.81),-.425,-.495,W*.065),fin(d.fin,-.458,-.495,W*.035)];
  b.loft(sections.slice(0,3),d.accent,[0,1,0],true,false);b.loft(sections.slice(2,4),d.accentLight,[0,1,0],false,false);b.loft(sections.slice(3),d.accent,[0,1,0],false,true);
  const nr=club?.18:.31,nz=L*(club?.259:.327);b.rod([0,.99*nr,nz],[0,Y-H*.54,nz-.16],club?.047:.077,steel,7);shoe(b,0,nr,nz,nr,club?.14:.215);
  if(club)propeller(b,[0,Y-H*.23,L*.503],.93);
}
function propeller(b:AirportStock,[x,y,z]:P3,r:number){
  for(let k=0;k<3;k++){const a=.41+tau*k/3,rod=(s:number,offset:number):P3=>[x+s*r*Math.cos(a)-offset*Math.sin(a),y+s*r*Math.sin(a)+offset*Math.cos(a),z];
    b.rod(rod(.08,0),rod(.81,.066),.065,0x414e50,5,.044);b.rod(rod(.80,.066),rod(.98,.058),.045,0xd6ba86,5,.030);}
  b.rod([x,y,z-.13],[x,y,z+.21],.15,aluminium,12,.027);
}
