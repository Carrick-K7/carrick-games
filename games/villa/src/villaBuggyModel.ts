import * as THREE from 'three';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { southHeight, type SurveyPoint } from './villaSouth.js';
import type { VillaBuggy } from './villaBuggy.js';

/** Short two-seat electric cart. Local +Z is the front bumper. */
function build(parent:THREE.Object3D){
  const b=new VillaModelBuilder(parent,'villa/golf-cart');
  const root=b.root;root.userData.animated=true;
  const enamel=villaMaterial('#165a4c',.26,.24),canvas=villaMaterial('#eadbbd',.73),
    hide=villaMaterial('#bd7542',.57),iron=villaMaterial('#24302e',.5,.38),
    hub=villaMaterial('#bfb69c',.28,.7),tyre=villaMaterial('#202526',.92),
    lamp=new THREE.MeshBasicMaterial({color:0xfff3c9}),tail=villaMaterial('#c7432e',.32,.24),
    wind=new THREE.MeshStandardMaterial({color:0x96c2be,opacity:.14,transparent:true,depthWrite:false,side:THREE.DoubleSide});
  b.box(0,.27,0,1.26,.13,2.18,iron);
  b.box(0,.345,.025,1.20,.04,1.86,tyre);
  b.box(0,.51,-.48,1.20,.36,.93,enamel,.065);
  b.box(0,.51,.90,1.24,.37,.43,enamel,.063);
  b.box(0,.696,.82,1.3,.136,.62,enamel,.075);
  b.box(0,.765,.63,1.19,.075,.29,iron);
  b.box(0,.4,1.18,1.25,.104,.086,iron);
  b.box(0,.537,1.121,.86,.048,.014,hub);
  b.box(0,.29,-1.17,1.28,.113,.404,iron);
  b.box(0,.34,-1.36,1.24,.071,.048,hub);
  b.box(0,1.858,-.02,1.46,.09,2.065,canvas,.059);
  b.box(0,1.815,-.02,1.433,.04,2.043,enamel);
  b.geometry(new THREE.BoxGeometry(1.17,.88,.009),wind,[0,1.228,.818],[-.18,0,0]);
  b.box(0,1.142,.834,1.207,.025,.025,iron);
  b.box(0,1.729,.657,.306,.102,.045,iron);
  b.beam([0,1.813,.692],[0,1.726,.68],.019,iron);
  b.box(0,1.73,.632,.28,.078,.01,hub);
  for(const side of [-1,1]){
    const sign=side*.586;
    b.beam([sign,.75,.899],[sign,1.816,.709],.022,iron);
    b.beam([sign,.48,-.746],[sign,1.816,-.771],.023,iron);
    b.box(side*.483,.622,1.119,.213,.083,.019,lamp);
    b.box(side*.52,.56,-.961,.13,.078,.02,tail);
    b.box(side*.293,.692,-.291,.557,.144,.52,hide,.067);
    b.box(side*.293,.741,-.281,.531,.079,.488,canvas,.05);
    b.box(side*.293,.949,-.537,.56,.397,.105,hide,.06);
    b.box(side*.293,.949,-.497,.5,.33,.048,canvas,.035);
    b.beam([sign,.681,-.473],[sign,.876,-.35],.018,iron);
    b.beam([sign,.876,-.35],[sign,.876,-.06],.018,iron);
    b.beam([sign,.876,-.06],[sign,.656,-.06],.018,iron);
    b.box(sign,.897,-.204,.06,.037,.325,hide);
    b.cylinder(side*.471,.814,.618,.06,.048,.026,tyre);
    // Stitched golf bags and a small fan of irons.
    const bagX=side*.291,bagZ=-1.14;
    b.cylinder(bagX,.747,bagZ,.151,.122,.79,side<0?hide:enamel);
    b.cylinder(bagX,.727,bagZ-.096,.103,.1,.42,canvas);
    for(const y of [.384,.66,.988,1.139])b.cylinder(bagX,y,bagZ,.158,.154,.042,iron);
    for(let k=0;k<6;k++){
      const a=k*Math.PI/3,dx=Math.cos(a),dz=Math.sin(a);
      const x=bagX+dx*.147,z=bagZ+dz*.14,y=1.29+k*.044;
      b.beam([bagX+dx*.085,1.09,bagZ+dz*.072],[x,y,z],.009,hub,6);
      b.geometry(new THREE.BoxGeometry(.082,k===5?.068:.032,.043),k===5?iron:hub,[x-side*.029,y,z],[.15,k*.68,.21]);
    }
  }
  const wheels:{axle:THREE.Group;front:boolean;rotor:THREE.Group}[]=[];
  for(const sign of [-1,1])for(const end of [-1,1]){
    const axle=new THREE.Group();root.add(axle);axle.position.set(sign*.552,.223,end*.84);
    const r=new VillaModelBuilder(axle,'buggy/tyre');
    r.cylinder(0,0,0,.223,.223,.182,tyre,[0,0,Math.PI/2],28);
    r.cylinder(sign*.094,0,0,.132,.132,.02,hub,[0,0,Math.PI/2],22);
    r.cylinder(sign*.106,0,0,.093,.093,.021,iron,[0,0,Math.PI/2]);
    for(let j=0;j<5;j++){
      const a=j*2*Math.PI/5;
      r.beam([sign*.12,0,0],[sign*.119,.105*Math.sin(a),.105*Math.cos(a)],.014,hub,6);
    }
    wheels.push({axle,front:end===1,rotor:r.finish()});
  }
  b.beam([-.322,.614,.595],[-.322,.934,.39],.041,iron);
  b.box(-.323,.84,.568,.231,.092,.043,tyre);
  for(let j=-3;j<=3;j++)b.box(-.323+j*.025,.843,.544,.016,.025,.005,j<2?lamp:enamel,0);
  const column=new THREE.Group();column.position.set(-.322,.952,.379);column.rotation.x=.903;root.add(column);
  const helm=new VillaModelBuilder(column,'buggy/steering-wheel');
  helm.geometry(new THREE.TorusGeometry(.161,.015,7,30),iron);
  helm.cylinder(0,0,0,.049,.045,.041,enamel,[Math.PI/2,0,0]);
  for(const a of [0,Math.PI,Math.PI*1.5])helm.beam([0,0,0],[.158*Math.cos(a),.158*Math.sin(a),0],.015,hub);
  const steering=helm.finish();
  const shade=new THREE.MeshBasicMaterial({color:0x192715,transparent:true,opacity:.28,depthWrite:false});
  const shadow=new THREE.CircleGeometry(1,32);shadow.scale(.88,1.39,1);
  b.geometry(shadow,shade,[0,.025,0],[-Math.PI/2,0,0]);
  b.finish();
  return {root,update(s:VillaBuggy){
    root.position.set(s.x,southHeight(s.x,s.z)+.038,s.z);root.rotation.y=s.yaw;
    for(const r of wheels){if(r.front)r.axle.rotation.y=s.steer;r.rotor.rotation.x=s.travel/.223;}
    steering.rotation.z=-s.steer*2;
  }};
}
export function createBuggyModel(parent:THREE.Object3D){
  let cart:ReturnType<typeof build>|undefined;
  return (s:VillaBuggy|undefined,camera:SurveyPoint)=>{
    const d=s?.parked?Math.hypot(s.x-camera.x,s.z-camera.z):Infinity;
    if(!s||!(s.active||(d>=3&&d<150))){if(cart)cart.root.visible=false;return;}
    cart??=build(parent);cart.root.visible=true;cart.update(s);
  };
}
