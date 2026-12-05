import * as THREE from 'three';
import { AlpineSkin } from './villaAlpineRetreatMesh.js';
import { brookWalkEdges } from './villaBrookWalkLayout.js';
import { villaTerrainGroundHeight } from './villaEstateLayout.js';
import { VILLA_PATH_LIGHTS } from './villaPathLights.js';
import { earthFinish, riparianSeed } from './villaRiparianGround.js';

type P = [number,number,number];
const tau=2*Math.PI;
const leaf=new THREE.Color('#73836a'),sunLeaf=new THREE.Color('#91a080'),throat=new THREE.Color('#75835d');
const cream=new THREE.Color('#d4c9af'),rose=new THREE.Color('#b59a9b'),dust=new THREE.Color('#b2a17d');
const whorl=new THREE.Color('#97899c'),bract=new THREE.Color('#8c8b73');
// Separate little colonies. A sizeable stretch beside the lamp and both ends
// are left open; there is no continuous ribbon of bedding crowding the walk.
const drifts = [
  {side:1,z:-20.67,n:7,spread:.59,d:.37}, {side:-1,z:-21.18,n:4,spread:.34,d:.46},
  {side:1,z:-23.36,n:11,spread:.84,d:.48}, {side:1,z:-24.92,n:5,spread:.38,d:.68},
  {side:-1,z:-25.79,n:8,spread:.57,d:.40}, {side:1,z:-26.89,n:4,spread:.33,d:.44},
] as const;
function blade(m:AlpineSkin,foot:P,a:number,len:number,h:number,w:number,ink:THREE.Color) {
  const c=Math.cos(a),s=Math.sin(a);
  const p=(t:number,side:number,y:number):P=>[foot[0]+c*len*t-s*side,foot[1]+y,foot[2]+s*len*t+c*side];
  const b=m.pt(foot,ink,.75),l=m.pt(p(.52,w,h*.78),ink,.89),r=m.pt(p(.47,-w,h*.74),ink),rib=m.pt(p(.53,0,h*.86),ink,1.08),tip=m.pt(p(1,-w*.19,h),ink,1.02);
  m.tri(b,l,rib);m.tri(b,rib,r);m.tri(l,tip,rib);m.tri(rib,tip,r);
}
/** Cream stellate flowers, a bruised-mauve spike, or fawn oat spikelets:
 * these change the outline and growth habit, not just the petal dye. */
function flowers(m:AlpineSkin,foot:P,a:number,h:number,kind:number,random:()=>number) {
  const c=Math.cos(a),s=Math.sin(a),end:P=[foot[0]+c*h*.37,foot[1]+h,foot[2]+s*h*.37];
  const neck:P=[foot[0]+c*h*.17,foot[1]+h*.63,foot[2]+s*h*.17];
  m.tube([[...foot,.0052],[...neck,.0039],[...end,.0026]],4,throat);
  blade(m,neck,a-1.08,.072,.050,.011,leaf);
  if(kind===0) {
    const pigment=random()<.22?rose:cream;
    for(let j=0;j<3;j++){
      const angle=a+j*tau/3+.22*random(),top:P=[end[0]+Math.cos(angle)*.029,end[1]+random()*.014,end[2]+Math.sin(angle)*.029];
      m.tube([[...end,.0026],[...top,.0017]],3,throat);
      const middle=m.pt(top,bract);
      for(let k=0;k<5;k++){
        const th=angle+k*tau/5,fl=(r:number,w:number,y:number):P=>[top[0]+r*Math.cos(th)-w*Math.sin(th),top[1]+y,top[2]+r*Math.sin(th)+w*Math.cos(th)];
        const l=m.pt(fl(.012,.005,.003),pigment),tip=m.pt(fl(.023,0,.009),pigment,1.04),r=m.pt(fl(.011,-.005,.002),pigment,.95);
        m.tri(middle,l,tip);m.tri(middle,tip,r);
      }
    }
  } else if(kind===1) {
    const tip:P=[end[0]+c*.026,end[1]+.084,end[2]+s*.026];m.tube([[...end,.0030],[...tip,.0018]],4,bract);
    for(let row=0;row<4;row++){
      const t=row/4,x=end[0]+(tip[0]-end[0])*t,y=end[1]+(tip[1]-end[1])*t,z=end[2]+(tip[2]-end[2])*t;
      for(let j=0;j<3;j++){
        const th=a+row*1.05+j*tau/3,u=Math.cos(th),v=Math.sin(th),w=.012*(1-.35*t);
        const p=m.vertex(x,y,z,bract,.85),l=m.vertex(x+u*.012-v*w,y+.018,z+v*.012+u*w,whorl),tip=m.vertex(x+u*.024,y+.022,z+v*.024,whorl,1.07),r=m.vertex(x+u*.012+v*w,y+.015,z+v*.012-u*w,whorl,.94);
        m.tri(p,l,tip);m.tri(p,tip,r);m.tri(l,r,tip);
      }
    }
  } else {
    for(let j=0;j<5;j++) {
      const angle=a+(j%2?1:-1)*(.35+.12*random()),u=Math.cos(angle),v=Math.sin(angle),t=j/5;
      const seed:P=[end[0]+c*.052*t+u*.034,end[1]+.011+.066*t,end[2]+s*.052*t+v*.034];
      m.tube([[...end,.0026],[...seed,.0065],[seed[0]+u*.029,seed[1]+.032,seed[2]+v*.029,0]],4,j%3?dust:bract);
    }
  }
}
// Loose geranium cushions at the two changes of direction. A flower here is a
// shallow, five-petalled bowl (wide, split/crumpled lips), not five thin spikes.
// Pedicels branch up from one rooted crown; keep enough leaves between flowers
// that cream and old-rose read as a mixed bed rather than dots on bare turf.
const chalk=new THREE.Color('#dccfae'),blush=new THREE.Color('#c3a3aa'),berry=new THREE.Color('#ac95ad'),anther=new THREE.Color('#b8996f');
function cushion(m:AlpineSkin,foot:P,random:()=>number,outline:number) {
  const phase=random()*tau,dx=.77+.23*random();
  for(let j=0;j<13;j++){
    const a=j*2.399+phase,len=(.10+.12*random())*dx,h=.035+.055*random(),w=.032+.018*random();
    blade(m,foot,a,len,h,w,leaf.clone().lerp(sunLeaf,.22+.50*random()));
    if(j%2===0)blade(m,[foot[0]+Math.cos(a)*len*.43,foot[1]+h*.75,foot[2]+Math.sin(a)*len*.43],a+.61,len*.56,h*.44,w*.62,sunLeaf);
  }
  for(let j=0;j<8;j++){
    const a=phase+j*2.399,c=Math.cos(a),s=Math.sin(a),w=(.045+.13*random())*dx,h=.145+.16*random();
    const neck:P=[foot[0]+c*w*.50,foot[1]+h*.72,foot[2]+s*w*.50],fl:P=[foot[0]+c*w,foot[1]+h,foot[2]+s*w];
    m.tube([[...foot,.0055],[...neck,.0042],[...fl,.0030]],3,leaf);blade(m,neck,a-1.18,.063,.028,.020,leaf);
    const size=.035+.015*random(),turn=a+.73*random(),pigment=j%5===0?berry:(j+outline)%4===1?blush:chalk;
    const cup=m.pt(fl,anther),pollen=m.vertex(fl[0],fl[1]+.008,fl[2],anther,1.08);
    for(let k=0;k<5;k++){
      const th=turn+k*tau/5,u=Math.cos(th),v=Math.sin(th);
      const p=(r:number,side:number,lift:number)=>m.vertex(fl[0]+size*(r*u-side*v),fl[1]+size*lift,fl[2]+size*(r*v+side*u),pigment);
      const heel=p(.18,0,.035),l=p(.70,.32,.17),leftLip=p(.98,.15,.31),cleft=p(.89,-.01,.22),rightLip=p(.97,-.23,.29),r=p(.55,-.28,.13);
      m.tri(cup,heel,pollen);m.tri(heel,l,cleft);m.tri(l,leftLip,cleft);m.tri(heel,cleft,r);m.tri(cleft,rightLip,r);
    }
  }
}
export function brookWalkMargin() {
  const m=new AlpineSkin(),random=riparianSeed(4518);
  for(const [i,patch] of drifts.entries())for(let n=0;n<patch.n;n++){
    const z=patch.z+(random()*2-1)*patch.spread, e=brookWalkEdges(z);
    const mass=(i===0||i===4)?n%2===0:i===2&&n%3===1;
    const x=(patch.side===1?e.right:e.left)+patch.side*((mass?Math.max(.60,patch.d):patch.d)+random()*.47);
    if(VILLA_PATH_LIGHTS.some(l=>Math.hypot(l.x-x,l.z-z)<.67))continue;
    const y=villaTerrainGroundHeight(x,z)-.022-.005,foot:P=[x,y,z],a=random()*tau,kind=(n===1||n===4)?2:i%3;
    if(mass){cushion(m,foot,random,i);continue;}
    const size=.69+random()*.38,local=leaf.clone().lerp(sunLeaf,random()*.66);
    for(let j=0;j<7;j++)blade(m,foot,a+j*2.399+.25*random(),size*(.067+random()*.10),size*(.031+random()*.071),kind===2?.009:.018+random()*.016,local);
    for(let j=0;j<1+(n%3===0?1:0);j++)flowers(m,foot,a+j*2.39,size*(kind===2?.23:.17)+random()*.085,kind,random);
  }
  const mat=earthFinish('brook-walk/sage-corymbs-and-oats',.97);mat.side=THREE.DoubleSide;mat.userData.villaPathReceiver=true;
  const mesh=new THREE.Mesh(m.finish(),mat);mesh.name='brook-walk/broken-herbaceous-margin';mesh.castShadow=true;return mesh;
}
