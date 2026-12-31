import * as THREE from 'three';
import { board, stock, turn } from './villaFurnitureForms.js';
import { along } from './villaCabinetmaker.js';
import { steamCut, bentYoke, fairGrip, type Axis, type Section, type Crest } from './villaBentTimber.js';
import { chairTop, boxedSeat, type ChairPattern } from './villaChairCover.js';

export type SeatFinish='oak'|'walnut'|'ferrule'|'felt'|'cover';
export type Upright=(part:SeatFinish,solid:THREE.BufferGeometry,label:string)=>void;
const posts=(h:number)=>[.221+(h-.442)*.053,.218+(h-.442)*.110];
const centre:Record<Crest,number>={spindle:.924,ladderLow:.642,ladderMid:.774,ladder:.925,desk:.963,reading:.913};

/** Seat dimensions refer to the top of the wooden carrier. All four feet
 * end on the measured floor of the house, even when it is covered by pile.
 * Rear stiles share their neutral axis with the shoulder bores of the back. */
export function upright(put:Upright,pattern:ChairPattern,near:boolean,offset:number,seed:number){
  const stool=pattern==='rush-stool',ladder=pattern==='ladder',arm=pattern==='reading';
  const wood=stool||ladder?'oak':'walnut',key=wood==='oak'?'walnut':'oak';
  const top=chairTop(pattern),w=stool?.462:.557,d=stool?.43:.536;
  const fx=stool?.168:.221,fz=stool?.154:.218;
  const bottom=top-.043,side=near?4:1,round=near?32:10;
  let serial=seed;
  function cut(axis:Axis,a:Section[],label:string,surface:SeatFinish=wood){
    // Both profiles follow the same wrist hollow and rounded nose.
    // The two room-scale elbow pieces share the armrest's tangent.
    const grip=label==='arm'||label==='elbow';
    if(grip&&axis==='z'){
      const s=Math.sign(a[0][0]);
      a.unshift([s*.277,.685,-.231,.019,.009,.004],[s*.277,.6852,-.230,.031,.014,.006]);
    }
    const rows=grip?fairGrip(a,axis==='z'?2:1,near):a;
    put(surface,steamCut(axis,rows,grip?(near?8:3):side,(serial+=.1637)%1),label);
  }
  const footY=offset+.0046;
  const stretcher=stool?.269:ladder?.194:.156;
  const feet=(u:number,v:number)=>[fx+u*.021,fz+v*.029] as const;
  const [lx,lz]=feet(1,1);
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const x=lx*sx,z=lz*sz;
    put('felt',turn([[0,offset],[.012,offset],[.014,offset+.0012],[.014,footY],[0,footY]],round).translate(x,0,z),'glide');
    cut('y',[[x,footY,z,.029,.030,.006],[x,footY+.0016,z,.034,.035,.007],
      [x,footY+.012,z,.034,.035,.007],[x,footY+.0134,z,.032,.033,.007]],'shoe','ferrule');
    const rear=sz>0&&!stool;
    const lengths:Section[]=[
      [x,footY+.0134,z,.032,.033,.007],[sx*(lx-.001),footY+.022,sz*(lz-.002),.033,.034,.007],
      [sx*(fx+.013),stretcher,sz*(fz+.016),.036,.039,.008],
      [sx*(fx+.001),bottom-.054,sz*(fz+.001),.045,.046,.009],
      [sx*fx,bottom+.008,sz*fz,.048,.049,.009]
    ];
    if(rear){
      const join=pattern==='desk'?.933:ladder?.898:arm?.884:.891;
      for(const y of [.442,.507,.626,.787,join]){
        const t=(y-.442)/.5,[tx,tz]=posts(y);
        lengths.push([sx*tx,y,tz,.048-.011*t,.049-.015*t,.009-.003*t]);
      }
    }
    cut('y',lengths,rear?'stile':'post');
    // A round cross pin set into the wide side at the front and rear
    // shoulders of the apron. The outside end is slightly domed.
    const py=bottom-.023;
    const peg=turn([[.0064,0],[.0064,.0103],[.0052,.0114],[0,.0116]],round)
      .rotateZ(-sx*Math.PI/2).translate((fx+.014)*sx,py,(fz+.001)*sz);
    put(key,along(peg,'x',seed),'drawbore');
  }
  for(const s of [-1,1]){
    const railX=s*(fx+.013);
    cut('z',[ -1,1 ].map(q=>[railX,stretcher,q*(fz+.016),.026,.032,.006]),'stretcher');
    cut('z',[-1,1].map(q=>[s*fx,bottom-.021,q*fz,.029,.045,.004]),'side apron');
    cut('x',[-1,1].map(q=>[q*fx,bottom-.021,s*fz,.045,.031,.004]),'end apron');
    if(stool){
      const z=s*(fz+.016);
      put('ferrule',stock([[-fx-.01,stretcher,z,.0155],[-fx+.014,stretcher,z,.0155],
        [-fx+.017,stretcher,z,.012],[fx-.017,stretcher,z,.012],[fx-.014,stretcher,z,.0155],
        [fx+.01,stretcher,z,.0155]],round),'tread');
    }
  }
  if(!stool)cut('x',[-1,1].map(q=>[q*(fx+.013),stretcher,.042,.029,.031,.006]),'cross tie');
  const carrier=board(w,d,.043,stool?.071:.062,.008);
  put(wood,along(carrier,'x',seed).translate(0,top-.0215,stool?0:-.007),'pan');
  put('cover',boxedSeat(pattern,near,seed),'seat');
  if(stool)return;
  for(const shape of ladder?['ladderLow','ladderMid','ladder'] as const:[pattern]){
    put(wood,bentYoke(shape,near,seed+.57*centre[shape]),shape);
    if(shape==='ladderLow'||shape==='ladderMid'){
      const y=centre[shape], [px,pz]=posts(y);
      // The pair of shoulders pierce their mortises, leaving a short
      // tenon beyond the rear stile. The transverse pin crosses both.
      for(const s of [-1,1])put(key,along(turn([[.005,0],[.005,.0135],[.004,.014],[0,.014]],round)
        .rotateX(Math.PI/2).translate(s*px,y,pz+.009),'z',seed),'lock');
    }
  }
  if(ladder)return;
  const desk=pattern==='desk';
  for(const s of [-1,1]){
    if(desk)cut('y',[
      [s*.127,top-.009,.228,.036,.024,.005],
      [s*.122,.504,.236,.042,.024,.005],
      [s*.091,.590,.251,.044,.023,.005],
      [s*.055,.682,.268,.042,.022,.005],
      [s*.049,.731,.279,.037,.022,.005],
      [s*.067,.792,.289,.034,.021,.005],
      [s*.115,.892,.308,.051,.024,.006],
      [s*.122,.955,.317,.066,.025,.006]
    ],'splat',key);
    else {
      const i=arm?.121:.079;
      const rod=stock([[s*i,top-.006,.225,.015],[s*i,.471,.231,.015],
        [s*(i+.001),.48,.232,.0124],[s*(i+.003),.522,.239,.0115],
        [s*(i+.008),.623,.251,.0124],[s*(i+.021),.765,.279,.0141],
        [s*(i+.044),.873,.307,.0118],[s*(i+.045),.921,arm?.310:.321,.011]],round);
      put(key,along(rod,'y',seed),'spindle');
    }
    if(!arm)continue;
    cut('y',[
      [s*.265,top-.018,-.171,.036,.035,.010],
      [s*.277,top+.001,-.171,.030,.037,.011],
      [s*.283,top+.039,-.164,.028,.035,.012],
      [s*.286,.558,-.151,.031,.035,.011],
      [s*.284,.64,-.129,.032,.038,.011],
      [s*.280,.705,-.116,.042,.046,.012]
    ],'elbow');
    cut('z',[
      [s*.277,.686,-.226,.045,.020,.008],
      [s*.277,.689,-.219,.060,.031,.012],
      [s*.279,.703,-.14,.066,.042,.016],
      [s*.282,.714,-.062,.061,.038,.014],
      [s*.276,.721,.078,.049,.037,.013],
      [s*.256,.751,.188,.043,.039,.011],
      [s*.238,.776,.255,.036,.045,.010]
    ],'arm');
  }
}
