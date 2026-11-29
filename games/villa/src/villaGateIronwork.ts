import * as THREE from 'three';
import { VillaModelBuilder } from './villaModel.js';
import { bentRail, sectionLoft, type P3 } from './villaVehicleSections.js';

type GateStock={ iron:THREE.Material; bronze:THREE.Material; enamel:THREE.Material };
const mix=THREE.MathUtils.lerp;
const crown=(u:number)=>1.87+.70*u*u*(3-2*u)+.10*Math.sin(Math.PI*u);
/** A forged wing is a part of the leaf, with raised bronze ribs leading from
 * the centre stile into the picket field. It parts at the real closing seam. */
export function buildGateLeaf(b:VillaModelBuilder,side:number,{iron,bronze,enamel}:GateStock){
  const near=.016,far=6.225,L=far-near;
  const at=(u:number,h:number,z=0):P3=>[side*(far-L*u),h,z];
  for(const [y,h,d] of [[.23,.153,.15],[.60,.095,.123],[1.64,.076,.108]])b.box(side*(near+far)/2,y,0,L,h,d,iron,.006);
  // Flush kick plates have actual recessed panel fields and drafted frames,
  // separated by the bearing stiles, not a grid texture on an opaque rectangle.
  for(let j=0;j<3;j++){
    const xa=mix(near,far,j/3),xb=mix(near,far,(j+1)/3),mid=side*(xa+xb)/2;
    b.box(mid,.405,0,xb-xa-.084,.349,.072,enamel,.007);
    for(const z of [-.039,.039]){
      b.box(mid,.529,z,xb-xa-.138,.019,.013,bronze,0);b.box(mid,.286,z,xb-xa-.138,.019,.013,bronze,0);
      for(const x of [mid+(xb-xa-.155)/2,mid-(xb-xa-.155)/2])b.box(x,.407,z,.019,.244,.013,bronze,0);
    }
  }
  for(let j=0;j<=18;j++){
    const u=j/18,w=j%6===0?.099:j%3===0?.054:.037;
    const x=at(u,0)[0]+(j===0?-side*w*.5:j===18?side*w*.5:0),y=crown(u);
    b.box(x,(.26+y)/2,0,w,y-.26,j%6===0?.147:.064,iron,j%6===0?.005:0);
    if(j%3===0)for(const h of [.69,y-.20])b.box(x,h,0,w+.019,.043,j%6===0?.162:.091,bronze,.004);
  }
  // Cold-bent flat bar has a square section and returns, rather than a dotted
  // line of tubes. A narrow brass bead follows its upper edge on either side.
  const arch=(y:number,w:number,h:number,mat:THREE.Material,offset=0)=>{
    const rings=Array.from({length:19},(_,j)=>{const u=j/18,[x,v]=at(u,crown(u)+y);return [[x,v-h/2,offset-w/2],[x,v+h/2,offset-w/2],[x,v+h/2,offset+w/2],[x,v-h/2,offset+w/2]] as P3[];});
    b.geometry(sectionLoft(rings,true,true,[-side,0,0]),mat);
  };
  arch(0,.147,.098,iron);arch(.031,.016,.018,bronze,-.074);arch(.031,.016,.018,bronze,.074);arch(-.155,.076,.034,iron);
  for(let j=0;j<12;j++){
    const a=j/12,c=(j+.5)/12,end=(j+1)/12;
    b.beam(at(a,crown(a)-.132,-.012),at(c,crown(c)-.046,-.012),.015,bronze,5);
    b.beam(at(c,crown(c)-.046,-.012),at(end,crown(end)-.132,-.012),.015,bronze,5);
  }
  const atSeam=(r:number,h:number,z:number):P3=>[side*r,h,z];
  for(const z of [-.097,.097]){
    // Split circular escutcheon and an open fan on its two exposed faces.
    const arc=(r:number,rad:number,mat:THREE.Material)=>b.geometry(bentRail(Array.from({length:15},(_,j)=>{
      const a=-Math.PI/2+Math.PI*j/14;return atSeam(near+r*Math.cos(a),1.23+r*Math.sin(a),z);}),rad,7),mat);
    arc(.458,.035,bronze);arc(.367,.014,bronze);
    for(let j=-3;j<=3;j++){const a=j*Math.PI/8; b.beam(atSeam(.030,1.23,z),atSeam(.020+.345*Math.cos(a),1.23+.345*Math.sin(a),z),.010,bronze,5);}
    for(let j=0;j<3;j++){
      const len=1.96+.38*j,points:P3[]=Array.from({length:10},(_,i)=>{const u=i/9,x=.417+u*len;return atSeam(x,1.26+j*.075+.09*Math.sin(Math.PI*u)+u*(.04+j*.107),z);});
      b.geometry(bentRail(points,.016+j*.004,6),bronze);
    }
  }
  // Visible recessed rollers, a sill flange and its fixing pins.
  for(const u of [.11,.81]){
    const x=at(u,0)[0];b.cylinder(x,.167,0,.083,.083,.095,iron,[Math.PI/2,0,0],12);
    b.cylinder(x,.167,0,.035,.035,.112,bronze,[Math.PI/2,0,0],10);
  }
}

// Physical collar, plate, rim, pins and single-stroke cast lettering; same
// legibility on an offline renderer without Chinese/Latin system fonts.
const glyphs:Record<string,number[][]>={
  A:[[0,0,.43,1,.57,1,1,0],[.20,.38,.80,.38]],I:[[.1,1,.9,1],[.5,1,.5,0],[.1,0,.9,0]],
  R:[[0,0,0,1,.62,1,.93,.85,.93,.65,.63,.51,0,.51],[.45,.51,1,0]],
  P:[[0,0,0,1,.65,1,.94,.85,.94,.64,.67,.5,0,.5]],O:[[.27,0,.73,0,1,.23,1,.77,.73,1,.27,1,0,.77,0,.23,.27,0]],
  T:[[0,1,1,1],[.5,1,.5,0]],G:[[.91,.83,.70,1,.22,1,0,.75,0,.22,.23,0,.70,0,1,.25,1,.49,.58,.49]],
  E:[[1,1,0,1,0,0,1,0],[0,.5,.73,.5]],V:[[0,1,.48,0,.54,0,1,1]],L:[[.07,1,.07,0,1,0]],
};
function legend(b:VillaModelBuilder,text:string,cx:number,base:number,z:number,h:number,mat:THREE.Material){
  const adv=h*.84,w=.64*h,r=.041*h;
  for(let j=0;j<text.length;j++)for(const path of glyphs[text[j]]??[]){
    const at=(i:number):P3=>[cx+(j-(text.length-1)/2)*adv+(path[i]-.5)*w,base+path[i+1]*h,z];
    for(let i=2;i<path.length;i+=2)b.beam(at(i-2),at(i),r,mat,5);
  }
}
export function gatePlaques(b:VillaModelBuilder,{iron,bronze,enamel}:GateStock){
  for(const inside of [true,false]){
    // Right of the driver's lane in both directions. Text reads left->right
    // to someone actually looking at that face (+Z outbound, -Z returning).
    const side=inside?-1:1, cx=side*6.86;
    b.at(cx,1.73,side*.829,inside?Math.PI:0,()=>{
      b.box(0,0,0,1.049,.566,.072,iron,.021);b.box(0,0,.043,.998,.512,.032,bronze,.014);b.box(0,0,.062,.961,.48,.022,enamel,.013);
      legend(b,inside?'AIRPORT':'VILLA',0,-.126,.081,.117,bronze);
      if(inside){b.beam([0,.027,.082],[0,.196,.082],.012,bronze,6);for(const k of [-1,1])b.beam([k*.066,.13,.082],[0,.196,.082],.012,bronze,6);}
      else{for(const k of [-1,1])b.beam([k*.138,.079,.081],[0,.184,.081],.014,bronze,6);b.box(0,.066,.081,.199,.016,.020,bronze,0);}
      for(const x of [-.437,.437])for(const y of [-.197,.197])b.cylinder(x,y,.082,.011,.013,.014,bronze,[Math.PI/2,0,0],6);
    });
  }
}
