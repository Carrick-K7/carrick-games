import * as THREE from 'three';
import { VILLA_AIRFIELD } from './villaAirfieldLayout.js';
import type { VillaFlightState } from './villaFlight.js';
import { VILLA_FLIGHT_SCENIC, VILLA_FLIGHT_RETURN } from './villaFlightRoute.js';
import { VILLA_EXECUTIVE_JET as jet } from './villaExecutiveJetModelDatums.js';
import { EXECUTIVE_DISPLAYS as screens } from './villaExecutiveCabinLayout.js';
import { CabinBatch, type CabinShop, type P2, type P3, ellipseInPlan, mix, mount, palette as C, plan, trimPlate } from './villaExecutiveCabinStock.js';
import { roundedLoop } from './villaVehicleSections.js';
import { upholsteredSeat } from './villaExecutiveCabinSaloon.js';

export type CabinFlightState = Pick<VillaFlightState,'speed'|'y'|'groundY'|'pitch'|'bank'|'heading'|'x'|'z'>;
const ink = { black:0x0d1c24, navy:0x20394a, cyan:0x9cd2ce, white:0xedf4ea, minor:0x92a5a4,
  sky:0x6598ad, earth:0x87694d, horizon:0xe0e5cc, bug:0xffd16e, map:0x284744, contour:0x496660, water:0x597c80 };
const finite = (n:number) => Number.isFinite(n)?n:0;
const clamp = (v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
// One metric scale on both axes: moving 100 m east must not plot longer than
// 100 m north. The scenic and return tracks fit this fixed north-up survey.
const plot = (x:number,z:number):P2 => [clamp((x-520)*.000136,-.171,.171),clamp(.010+(-230-z)*.000136,-.040,.063)];
/** Physical face, +X is the pilot's RIGHT. Height/rake shared by bezel, face,
 * legend and actual glyphs, never a screen-space projection or depth override. */
export const executiveDisplayPoint = (screen:number,u:number,v:number,layer=0):P3 =>
  [screens[screen].x+u,screens[screen].y+v,screens[screen].z-.19*v+layer];
export function executiveCabinReadings(s:CabinFlightState) {
  return { knots:clamp(Math.round(Math.abs(finite(s.speed))*3600/1852),0,999),
    aglFeet:clamp(Math.round(Math.max(0,finite(s.y)-finite(s.groundY))/.3048),0,9999),
    heading:((Math.round(finite(s.heading)*180/Math.PI)%360)+360)%360,
    pitch:clamp(finite(s.pitch),-Math.PI/2,Math.PI/2), bank:finite(s.bank) };
}

function deckFurniture(shop:CabinShop) {
  const {soft:b,satin}=shop, floor=jet.floorY, py=jet.pilotPfd.y-floor, pz=jet.pilotPfd.z;
  // Front-left and front-right real crew seats have much narrower cushion backs
  // than the club seats and retain the walk-up between their inboard shoulders.
  for(const sg of [-1,1]) {
    mount(shop,sg<0?'captain seat':'copilot seat',sg*Math.abs(jet.eye.x),0,jet.eye.z-.060,0,()=>{
      upholsteredSeat(shop,true);
      satin.tube([[sg*.214,.361,.155],[sg*.253,.498,.134],[sg*.258,.596,.074]],.019,C.slate);
      trimPlate(b,sg*.258,.614,.014,.077,.055,.290,.030,C.basalt);
    });
  }
  // A continuous wing-shaped glareshield. The lip curls DOWN only at the two
  // shoulders, outside all three screen edges; its arc stays below the horizon.
  const wing=[[-.915,-.131,-.084],[-.812,-.037,-.033],[-.673,0,-.010],[-.395,.012,0],[-.17,.018,-.001],[.17,.018,-.001],[.395,.012,0],[.673,0,-.010],[.812,-.037,-.033],[.915,-.131,-.084]];
  b.loft(wing.map(([x,dy,dz]):P3[]=>[[x,py+.159+dy,pz+dz-.32],[x,py+.172+dy,pz+dz-.18],[x,py+.166+dy,pz+dz+.037],
    [x,py+.159+dy,pz+dz+.061],[x,py+.142+dy,pz+dz+.063],[x,py+.140+dy,pz+dz+.046],[x,py+.128+dy,pz+dz-.30]]),C.ink,[1,0,0]);
  const fascia=(z:number,k:number):P3[]=>[[-.911,py-.24],[-.900,py+.015],[-.823,py+.077],[-.662,py+.130],[-.391,py+.147],
    [.391,py+.147],[.662,py+.130],[.823,py+.077],[.900,py+.015],[.911,py-.24],[.752,py-.281],[-.752,py-.281]]
    .map(([x,y]):P3=>[x*k,y,z-(y-py)*.19]);
  b.loft([fascia(pz-.395,.91),fascia(pz-.105,1),fascia(pz-.020,1)],C.basalt,[0,0,1]);
  for(const [i,s] of screens.entries()) {
    const rim=(dw:number,dh:number,r:number,layer:number)=>roundedLoop(s.width+dw,s.height+dh,r,3)
      .map(([u,v]):P3=>[s.x+u,s.y-floor+v,s.z-.19*v+layer]);
    b.loft([rim(.030,.028,.018,-.024),rim(.031,.027,.016,.005),rim(.021,.020,.013,.010),rim(.002,.002,.006,.008),rim(0,0,.005,.002)],C.ink,[0,0,1],true,false);
    for(const sg of [-1,1]) for(const h of [-1,1]) {
      const x=s.x+sg*(s.width/2+.0075),y=py+h*(s.height/2+.006),z=s.z-.19*(y-py);
      satin.tube([[x,y,z+.005],[x,y,z+.010]],.0027,C.slate,6);
    }
    // A recessed row of tactile keys below each screen, on the metal fascia.
    for(let j=0;j<6;j++){
      const x=s.x+(j-2.5)*.038; b.box(x,py-.156,pz+.019,.031,.016,.022,C.ink);
      if(j%2===0)satin.box(x,py-.154,pz+.031,.012,.003,.002,C.silver);
    }
    if(i===1)for(const sg of [-1,1])satin.tube([[sg*.156,py-.156,pz+.010],[sg*.156,py-.156,pz+.041]],.012,C.slate,12);
  }
  // Sculpted (not closed-wheel) yokes. The highest grip and the hood are tested
  // against actual front-facing numeral vertices, not a nominal dashboard box.
  for(const sg of [-1,1]) {
    const x=sg*Math.abs(jet.eye.x),y=.821,z=pz+.273;
    satin.tube([[x,.697,pz-.038],[x,.733,pz+.085],[x,y,z-.038]],.025,C.slate,10);
    b.loft([[-.051,0],[-.029,1],[.009,1],[.029,.92]].map(([d,k0])=>{const k=k0||.72;
      return roundedLoop(.149*k,.070*k,.018,3).map(([u,v]):P3=>[x+u,y+v,z+d]);}),C.ink,[0,0,1]);
    for(const side of [-1,1]) {
      const grip=(u:number,v:number,d:number):P3=>[x+side*u,y+v,z+d];
      satin.tube([grip(.052,-.009,0),grip(.094,-.039,.006),grip(.126,-.036,.014),grip(.143,-.017,.018)],.014,C.silver);
      b.tube([grip(.130,-.030,.014),grip(.145,-.012,.016),grip(.151,.042,.021),grip(.150,.076,.016),grip(.140,.094,.010)],.0185,C.seal,9);
      satin.tube([grip(.144,.078,.026),grip(.144,.078,.035)],.009,C.silver,8);
    }
    for(const side of [-1,1]) {
      const px=x+side*.107;
      satin.tube([[px,.059,pz+.062],[px,.198,pz-.032]],.014,C.slate);
      b.box(px,.212,pz-.044,.132,.083,.032,C.seal);
      for(const h of [-.023,0,.023])satin.box(px,.212+h,pz-.025,.096,.005,.005,C.slate);
    }
  }
  // Pedestal under the panel: the levers, guards and latches lie BELOW the
  // three screens. The access corridor between seat backs remains entirely open.
  const stations=[[-6.04,.62,.175],[-5.89,.66,.180],[-5.68,.575,.154],[-5.46,.52,.149],[-5.27,.47,.136],[-5.18,.40,.114]];
  b.loft(stations.map(([z,h,w]):P3[]=>[[-w*.78,.035,z],[-w,h-.047,z],[-w*.94,h-.007,z],[-w*.80,h,z],
    [w*.80,h,z],[w*.94,h-.007,z],[w,h-.047,z],[w*.78,.035,z]]),C.basalt,[0,0,1]);
  for(const sg of [-1,1]) {
    const x=sg*.044;
    b.tube([[x,.534,-5.478],[x,.572,-5.539],[x,.585,-5.599]],.014,C.ink);
    satin.tube([[x,.561,-5.51],[x,.641,-5.539],[x,.667,-5.560]],.009,C.silver,8);
    trimPlate(b,x,.667,-5.565,.064,.040,.066,.013,C.seal);
    satin.tube([[sg*.103,.53,-5.48],[sg*.106,.568,-5.557],[sg*.112,.582,-5.62]],.006,C.silver);
  }
}

// Vector lettering made expressly for the short, fixed face legends. A unit
// coordinate spans one cap height; no bitmap/canvas/font download at any DPI.
const fonts:Record<string,number[][]> = {
 A:[[0,15,22,19,4],[10,14]], D:[[0,20,22,19,9,2,0]],
 E:[[4,0,20,24],[10,13]], F:[[0,20,24],[10,13]], G:[[24,21,15,5,1,3,9,8]], H:[[0,20],[10,14],[4,24]],
 K:[[0,20],[24,10,4]], L:[[20,0,4]], M:[[0,20,12,24,4]], N:[[0,20,4,24]], P:[[0,20,23,19,14,10]],
 S:[[24,21,15,11,13,9,3,0]], T:[[20,24],[22,2]], V:[[20,10,2,14,24]], W:[[20,5,1,12,3,9,24]],
};
function legend(b:CabinBatch,i:number,text:string,cx:number,cy:number,h:number,color:number) {
  const pitch=h*.84, width=h*.55;
  for(let j=0;j<text.length;j++)for(const stroke of fonts[text[j]]??[])for(let k=1;k<stroke.length;k++) {
    const xy=(n:number):P2=>[cx+(j-(text.length-1)/2)*pitch+(n%5/4-.5)*width,cy+(Math.floor(n/5)/4-.5)*h];
    stroke2(b,i,xy(stroke[k-1]),xy(stroke[k]),h*.132,color,.0050);
  }
}
function rect(b:CabinBatch,i:number,l:number,bot:number,r:number,top:number,col:number,z:number) {
  const p=(x:number,y:number)=>executiveDisplayPoint(i,x,y,z);
  b.quad(p(l,bot),p(r,bot),p(r,top),p(l,top),col,[0,0,1]);
}
function stroke2(b:CabinBatch,i:number,a:P2,d:P2,w:number,col:number,z:number) {
  const dx=d[0]-a[0],dy=d[1]-a[1],length=Math.hypot(dx,dy); if(length<1e-8)return;
  const x=-dy*.5*w/length,y=dx*.5*w/length,p=(u:number,v:number)=>executiveDisplayPoint(i,u,v,z);
  b.quad(p(a[0]-x,a[1]-y),p(d[0]-x,d[1]-y),p(d[0]+x,d[1]+y),p(a[0]+x,a[1]+y),col,[0,0,1]);
}
const attitude={left:-.159,right:.159,top:.071,bottom:-.019};
function fixedFaces() {
  const b=new CabinBatch();
  screens.forEach((screen,i)=>b.part(screen.id,()=>{
    const w=screen.width,h=screen.height;
    b.face(roundedLoop(w,h,.0055,4).map(([u,v])=>executiveDisplayPoint(i,u,v,.0006)),ink.black,[0,0,1]);
    if(i===1){
      rect(b,i,-.182,-.046,.182,.071,ink.map,.0009);
      for(let j=0;j<4;j++) rect(b,i,-.156+j*.088,-.043,-.155+j*.088,.069,ink.contour,.0012);
      for(let j=0;j<3;j++)rect(b,i,-.180,-.032+j*.041,.179,-.031+j*.041,ink.contour,.0012);
      // Geographic chart (north up). Terrain/airport symbols stay on the real
      // survey grid; the little aircraft moves and turns on that same projection.
      const trace=(points:P2[],w:number,col:number)=>{for(let k=1;k<points.length;k++)stroke2(b,i,plot(...points[k-1]),plot(...points[k]),w,col,.0020);};
      const rw=VILLA_AIRFIELD.runway,rx=(rw.minX+rw.maxX)/2;
      const route=(points:readonly {x:number;z:number}[])=>points.map(({x,z}):P2=>[x,z]);
      const outbound:P2[]=[[rx,rw.minZ],...route(VILLA_FLIGHT_SCENIC)],inbound:P2[]=[outbound[outbound.length-1],...route(VILLA_FLIGHT_RETURN),[rx,rw.minZ]];
      trace(outbound,.0024,ink.cyan);trace(inbound,.0016,ink.minor);
      for(const [x,z] of outbound.slice(1)){const [u,v]=plot(x,z);b.face([[u+.0027,v],[u,v+.0027],[u-.0027,v],[u,v-.0027]].map(([a,d])=>executiveDisplayPoint(i,a,d,.0022)),ink.white,[0,0,1]);}
      trace([[rx,rw.minZ],[rx,rw.maxZ]],.0046,ink.white);
      const t=VILLA_AIRFIELD.terminal,pt=plot(t.x,t.z);rect(b,i,pt[0]-.0037,pt[1]-.0020,pt[0]+.0037,pt[1]+.0020,ink.bug,.0024);
      const villa=plot(0,0); rect(b,i,villa[0]-.0037,villa[1]-.0025,villa[0]+.0037,villa[1]+.0025,ink.cyan,.0024);
      legend(b,i,'NAV',-.147,.091,.017,ink.cyan);legend(b,i,'N',.166,.057,.011,ink.white);
      legend(b,i,'HDG',-.090,-.079,.021,ink.cyan);
    } else {
      rect(b,i,attitude.left,attitude.bottom,attitude.right,attitude.top,ink.sky,.0009);
      // Light rails and unlabelled graduations terminate exactly at the display,
      // leaving a distinct gap between them and the large primary number band.
      for(const sg of [-1,1]){
        rect(b,i,sg<0?-.186:.163,-.019,sg<0?-.163:.186,.070,ink.navy,.0010);
        for(let n=0;n<9;n++)stroke2(b,i,[sg*.166,-.014+n*.0097],[sg*(n%2===0?.181:.175),-.014+n*.0097],.0014,ink.minor,.0017);
        stroke2(b,i,[sg*.154,.027],[sg*.143,.027],.0035,ink.bug,.0050);
        stroke2(b,i,[sg*.066,.026],[sg*.021,.026],.0044,ink.bug,.0050);
        stroke2(b,i,[sg*.021,.026],[sg*.010,.017],.0044,ink.bug,.0050);
      }
      legend(b,i,'PFD',-.155,.092,.016,ink.cyan);legend(b,i,'HDG',.062,.090,.0135,ink.cyan);
      rect(b,i,-.186,-.104,-.008,-.029,ink.navy,.0009);rect(b,i,.008,-.104,.186,-.029,ink.navy,.0009);
      legend(b,i,'SPD KT',-.098,-.041,.0134,ink.cyan);legend(b,i,'AGL FT',.096,-.041,.0134,ink.cyan);
    }
  }));
  return b;
}
export const EXECUTIVE_DIGIT_MASKS = [0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f] as const;
type Quantity = 'knots'|'aglFeet'|'heading';
function numberInk(mat:THREE.MeshBasicMaterial) {
  const vertices:number[]=[], fields:{key:Quantity;places:number;start:number;padded:boolean;screen:number}[]=[];
  // Each segment is a bevel-ended hexagon with an actual gap to its neighbour.
  // Its positive z winding matches the background glass. A digit has 42 fixed
  // vertices. Only the tiny index range changes when a rounded value changes.
  const add=(i:number,key:Quantity,n:number,cx:number,cy:number,height:number,padded=false)=>{
    const w=height*.565,stroke=height*.134,gap=height*.042,pitch=w+height*.178;
    fields.push({key,places:n,start:vertices.length/3,padded,screen:i});
    const L=-w*.5+stroke*.48,R=w*.5-stroke*.48,B=-height*.5+stroke*.48,T=height*.5-stroke*.48;
    const ends:P2[][]=[[[L,T],[R,T]],[[R,T],[R,0]],[[R,0],[R,B]],[[R,B],[L,B]],[[L,B],[L,0]],[[L,0],[L,T]],[[L,0],[R,0]]];
    for(let j=0;j<n;j++) for(const [p,q] of ends){
      const dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy),x=dx/len,y=dy/len;
      const face:P2[]=[[gap,0],[gap+stroke*.46,-stroke*.5],[len-gap-stroke*.46,-stroke*.5],[len-gap,0],[len-gap-stroke*.46,stroke*.5],[gap+stroke*.46,stroke*.5]];
      for(const [u,v] of face)vertices.push(...executiveDisplayPoint(i,cx+(j-(n-1)/2)*pitch+p[0]+x*u-y*v,cy+p[1]+y*u+x*v,.0056));
    }
  };
  for(const i of [0,2]){add(i,'knots',3,-.096,-.077,.046);add(i,'aglFeet',4,.096,-.077,.046);add(i,'heading',3,.144,.090,.027,true);}
  add(1,'heading',3,.044,-.078,.042,true);
  const g=new THREE.BufferGeometry(),count=vertices.length/3;
  const idx=new THREE.BufferAttribute(new Uint16Array(count*2),1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(idx);
  const colors=new Float32Array(count*3),white=new THREE.Color(ink.white);for(let j=0;j<count;j++)white.toArray(colors,3*j);
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));g.computeBoundingBox();g.computeBoundingSphere();g.userData.fields=fields;
  const mesh=new THREE.Mesh(g,mat);mesh.name='exec-avionics-numerals';
  let lastK=-1,lastF=-1,lastH=-1;
  const update=(k:number,f:number,h:number)=>{
    if(k===lastK&&f===lastF&&h===lastH)return;lastK=k;lastF=f;lastH=h;
    let n=0;
    for(const field of fields){const value=field.key==='knots'?k:field.key==='aglFeet'?f:h;
      for(let j=0;j<field.places;j++){
        const divisor=10**(field.places-1-j);if(!field.padded&&divisor>1&&value<divisor)continue;
        const mask=EXECUTIVE_DIGIT_MASKS[Math.floor(value/divisor)%10];
        for(let s=0;s<7;s++)if(mask&(1<<s)){
          const a=field.start+(j*7+s)*6;
          for(const offset of [0,1,2,0,2,3,0,3,4,0,4,5])idx.array[n++]=a+offset;
        }
      }
    }
    idx.clearUpdateRanges();idx.addUpdateRange(0,n);idx.needsUpdate=true;g.setDrawRange(0,n);
  };
  return {mesh,update};
}
const corners:P2[]=[[attitude.left,attitude.bottom],[attitude.right,attitude.bottom],[attitude.right,attitude.top],[attitude.left,attitude.top]];
function director(mat:THREE.MeshBasicMaterial) {
  // Below: indexed numerals remain untouched during roll. Only a small list of
  // bounded triangles moves (both clipped earth halves, horizon, small nav bug).
  const g=new THREE.BufferGeometry(),cap=108;
  const pos=new THREE.BufferAttribute(new Float32Array(cap*3),3).setUsage(THREE.DynamicDrawUsage),col=new THREE.BufferAttribute(new Float32Array(cap*3),3);
  g.setAttribute('position',pos);g.setAttribute('color',col);
  const tones=[new THREE.Color(ink.earth),new THREE.Color(ink.horizon),new THREE.Color(ink.bug)];
  // Fixed slots so even colours stay immutable. Emit degenerate triangles for
  // any unused corners; no large upload, clipping plane or stencil pass.
  for(let i=0;i<cap;i++)tones[i>=96?2:i%48<12?0:1].toArray(col.array,3*i);
  const mesh=new THREE.Mesh(g,mat);mesh.name='exec-avionics-flight-director';
  g.boundingBox=new THREE.Box3(new THREE.Vector3(-.64,2.22,-5.96),new THREE.Vector3(.64,2.39,-5.90));g.boundingSphere=g.boundingBox.getBoundingSphere(new THREE.Sphere());
  let prevPitch=NaN,prevBank=NaN,prevX=NaN,prevZ=NaN,prevHeading=NaN;
  const update=(pitch:number,bank:number,s:CabinFlightState)=>{
    // At the size of the physical glass < 0.08 degree is a fraction of a pixel.
    const p=Math.round(pitch*740)/740,r=Math.round(bank*740)/740;
    const x=Math.round(finite(s.x)),z=Math.round(finite(s.z)),h=Math.round(finite(s.heading)*360)/360;
    const changed=p!==prevPitch||r!==prevBank, moved=x!==prevX||z!==prevZ||h!==prevHeading;
    if(!changed&&!moved)return;
    // A cached software frame can skip several independent updates before the
    // next GPU submission. Accumulate at most two ranges until Three flushes
    // them; clearing the earlier attitude range here could leave stale pixels.
    const dirty=(start:number,count:number)=>{if(!pos.updateRanges.some(q=>q.start===start&&q.count===count))pos.addUpdateRange(start,count);};
    const emit=(k:number,i:number,pt:P2,layer:number)=>pos.setXYZ(k,...executiveDisplayPoint(i,...pt,layer));
    if(changed){
      prevPitch=p;prevBank=r;
      // World horizon expressed in the banked display: positive nose pitch
      // brings more sky; a right bank raises the real horizon on the right.
      const co=Math.cos(r),si=Math.sin(r),cy=.026, offset=p*.219;
      const signed=(q:P2,level:number)=>co*(q[1]-cy)-si*q[0]+offset-level;
      const half=(level:number)=>{
        const earth:P2[]=[],cross:P2[]=[];
        for(let j=0;j<4;j++){
          const a=corners[j],b=corners[(j+1)%4],da=signed(a,level),db=signed(b,level);
          if(da<=0)earth.push(a);if((da<0)!==(db<0)){const t=da/(da-db),q:P2=[mix(a[0],b[0],t),mix(a[1],b[1],t)];earth.push(q);cross.push(q);}
        }return {earth,cross};
      };
      const {earth,cross}=half(0);
      for(const [k,i] of [0,2].entries()){
        const start=k*48;for(let j=0;j<48;j++)emit(start+j,i,[0,cy],.0023);
        let n=start;for(let j=2;j<earth.length;j++)for(const q of [earth[0],earth[j-1],earth[j]])emit(n++,i,q,.0023);
        n=start+12;
        const segment=(a:P2,b:P2,w:number)=>{
          const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);if(!len)return;
          const x=-dy/len*w*.5,y=dx/len*w*.5;
          const face:P2[]=[[a[0]-x,a[1]-y],[b[0]-x,b[1]-y],[b[0]+x,b[1]+y],[a[0]+x,a[1]+y]];
          for(const j of [0,1,2,0,2,3])emit(n++,i,[clamp(face[j][0],attitude.left,attitude.right),clamp(face[j][1],attitude.bottom,attitude.top)],.0032);
        };
        if(cross.length===2)segment(cross[0],cross[1],.0028);
        for(const mark of [-2,-1,1,2]){
          const y=mark*.022-offset,w=Math.abs(mark)===2?.028:.016;
          const a:P2=[-w*co-si*y,cy-w*si+co*y],b:P2=[w*co-si*y,cy+w*si+co*y];
          if([a,b].every(q=>q[1]>attitude.bottom+.001&&q[1]<attitude.top-.001&&Math.abs(q[0])<attitude.right))segment(a,b,.0018);
        }
      }
      dirty(0,96*3);
    }
    if(moved){prevX=x;prevZ=z;prevHeading=h;
      const [u,v]=plot(x,z),c=Math.cos(h),sine=Math.sin(h);
      const mark:P2[]=[[0,.010],[.007,-.006],[.001,-.003],[-.001,-.003],[-.007,-.006]];
      for(const [j,id] of [0,2,1,0,3,2,0,4,3,0,0,0].entries()){
        const [a,b]=mark[id];emit(96+j,1,[u+c*a+sine*b,v-sine*a+c*b],.0043);
      }
      dirty(96*3,12*3);
    }
    pos.needsUpdate=true;
  };
  return {mesh,update};
}
export function fitExecutiveAvionics(shop:CabinShop,root:THREE.Group) {
  mount(shop,'flight deck',0,jet.floorY,0,0,()=>deckFurniture(shop));
  const material=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});material.name='installed displays · bonded phosphor glass';
  const print=fixedFaces().build(material,'exec-avionics-print'), nums=numberInk(material), attitude=director(material);
  root.add(print,attitude.mesh,nums.mesh);
  return (s:CabinFlightState,night:number)=>{
    const v=executiveCabinReadings(s);nums.update(v.knots,v.aglFeet,v.heading);attitude.update(v.pitch,v.bank,s);
    // A dimmed instrument retains ratios and actual numeral shapes at night.
    material.color.setScalar(1-night*.42);
  };
}
