import { smoothStock } from './villaGeometryAssembly.js';
import * as THREE from 'three';

export type ShadeForm='gathered'|'bedside'|'rice';
const tau=Math.PI*2;
type Node=readonly [lift:number,offset:number,gather:number,binding?:number];

/** Cross the outer hem, climb the fabric, fold over the top ring and
 * descend inside. The seam at either end is a UV seam, never a cap. */
const outside:Node[]=[
  [0,-.004,0,1],[.002,-.0008,0,1],[.006,.0003,0,1],
  [.011,.0004,0,2],[.016,.0003,0,2],[.019,.00025,0,1],[.026,-.0004,0,1],
  [.029,-.0023,.06],[.047,-.002,.46],[.102,-.002,1],
  [.219,-.002,1],[.323,-.002,1],[.456,-.002,1],[.61,-.002,1],[.78,-.002,1],
  [.906,-.002,1],[.954,-.002,.45],[.968,-.0018,.06],
  [.971,-.0004,0,1],[.978,.00025,0,1],[.983,.0003,0,2],[.988,.0004,0,2],
  [.992,.0003,0,1],[.998,-.0008,0,1],[1,-.004,0,1]
];
const lining:Node[]=[
  [1,-.0065,0,1],[.996,-.0079,0,1],[.973,-.0079,0,1],
  [.966,-.006,.09],[.944,-.0055,.58],[.886,-.0055,1],
  [.724,-.0055,1],[.525,-.0055,1],[.33,-.0055,1],[.217,-.0055,1],
  [.108,-.0055,1],[.053,-.0055,.58],[.033,-.006,.08],
  [.027,-.0079,0,1],[.006,-.0079,0,1],[0,-.0065,0,1],outside[0]
];


// Paper diffuses the shadow of each bamboo hoop through a few mm
// of fibres. Register the shadow to the actual ring elevation, without
// a shared texture running across the cylinder seam.
export const paperHoops=[.012,.197,.391,.592,.793,.988];
function paperRows(input:Node[],reverse:boolean,near:boolean){
  // The waist is a fitting datum on both dies. Keep its crest
  // on the 216 mm pedestrian envelope, even at a glancing angle.
  const extra:Node[]=[[paperWaist,reverse?-.0055:-.002,1]];
  for(const h of paperHoops.slice(1,-1)){
    for(const t of (near?[-.018,-.008,-.003,0,.003,.008,.018]:[-.014,0,.014])){
      const v=h+t;
      if(input.every(p=>Math.abs(p[0]-v)>.002))
        extra.push([v,reverse?-.0055:-.002,1]);
    }
  }
  return input.concat(extra).sort((a,b)=>reverse?b[0]-a[0]:a[0]-b[0]);
}

const paperWaist=.538;
function bow(u:number){
  const t=2*u-1;
  return .073*(1-t*t)*(.93+.17*t)+.010*Math.sin(Math.PI*u);
}
const stretch=.078/bow(paperWaist);

export function shadeFormer(form:ShadeForm,u:number){
  if(form==='rice')return .14+stretch*bow(u);
  return form==='gathered'?.337-.131*u:.189-.080*u;
}

export function lampCut(form:ShadeForm,near:boolean,phase=0){
  const paper=form==='rice',small=form==='bedside';
  const h=paper?.54:small?.227:.405,k=small?.63:1;
  const pleats=paper?12:small?44:72;
  const columns=near?pleats*(paper?12:6):(paper?36:small?32:48);
  const skin=near?outside:outside.filter((_,i)=>[0,6,10,12,14,18,24].includes(i));
  const reverse=near?lining:lining.filter((_,i)=>[0,2,7,13,16].includes(i));
  const sample=paper?paperRows(skin,false,near):skin;
  const back=paper?paperRows(reverse,true,near):reverse;
  const rows=sample.concat(back);
  const starts:number[]=[],sizes:number[]=[];
  const base=paper?1.28:-h/2,source=paper?.139:h*.28;
  const pos:number[]=[],ink:number[]=[],uv:number[]=[],levels:number[]=[],faces:number[]=[];
  const around=paper?4:small?3:6;
  for(let j=0;j<rows.length;j++){
    const [s,bias,fold,trim]=rows[j];
    const inner=j>=sample.length;
    const rad=shadeFormer(form,s);
    const deriv=(shadeFormer(form,s+.0001)-shadeFormer(form,s-.0001))/(.0002*h);
    // Preserve every gather. The unpleated bindings are concentric
    // circles. A 216-sided hem at r=337 mm deviates by under 36 microns.
    // Bridge 2-to-1 rows by a common midpoint, never by a T-junction.
    const size=near&&!paper&&fold===0?columns/2:columns;
    const start=levels.length;
    starts.push(start);sizes.push(size);
    for(let i=0;i<=size;i++){
      const a=tau*(i%size)/size;
      const roll=Math.cos(pleats*a+.032*Math.sin(a*3+s)+phase);
      const flute=paper?.0011:small?.00265:.00485;
      const tuck=near?flute*fold*(roll-(paper?1:.086)):0;
      const radius=rad+bias*k+tuck;
      const v=h*s,dy=v-source;
      const dst=radius*radius+dy*dy+.0023*k*k;
      const light=(radius-dy*deriv)/Math.sqrt((1+deriv*deriv)*dst);
      const rib=near?Math.exp(-45*(1-Math.cos((paper?6:3)*a))):0;
      const distance=paper?Math.min(...paperHoops.map(p=>Math.abs(p-s))):1;
      const ring=Math.exp(-((distance*distance)/.000038));
      const through=(trim===1?.089:trim===2?.27:1)*(1-.71*ring);
      const veil=(inner?1.04:.95)*(1-.43*rib)*(1+(near?.11*roll*fold:0));
      const t=(.22+.78*light*(paper?.055:small?.023:.084)/dst)*through*veil;
      pos.push(radius*Math.cos(a),base+v,-radius*Math.sin(a));
      uv.push(around*i/size,3*v);
      // Recess and hem darkening exist with the switch off. The rib
      // shadow and the spread from the bulb are carried by the circuit.
      const shadow=(.877+.123*Math.sin(s*Math.PI))*(inner?1.02:1)*(1-(paper?.159:.06)*rib-.174*ring+.102*fold*(near?roll:0));
      const trimColor=paper?[.33,.196,.104]:small?[.126,.237,.209]:[.289,.188,.113];
      if(trim===1)ink.push(...trimColor);
      else if(trim===2)ink.push(.977,.666,.307);
      else ink.push(shadow,shadow*(paper?.947:.985),shadow*(paper?.84:.935));
      levels.push(THREE.MathUtils.clamp(t,.028,1.63));
    }
    if(!j)continue;
    const last=starts[j-1],old=sizes[j-1],span=Math.min(size,old);
    for(let i=0;i<span;i++){
      const a=last+i*old/span,b=start+i*size/span;
      if(old<size)faces.push(a,a+1,b+1, a+1,b+2,b+1, a,b+1,b);
      else if(old>size)faces.push(a,a+1,b, a+1,b+1,b, a+1,a+2,b+1);
      else faces.push(a,a+1,b+1,a,b+1,b);
    }
  }
  const g=new THREE.BufferGeometry();
  for(const [name,values,size] of [['position',pos,3],['color',ink,3],['uv',uv,2]] as const)
    g.setAttribute(name,new THREE.Float32BufferAttribute(values,size));
  g.setIndex(faces);smoothStock(g);
  const normal=g.getAttribute('normal');
  function seam(a:number,b:number){
    const m=new THREE.Vector3().fromBufferAttribute(normal,a).add(new THREE.Vector3().fromBufferAttribute(normal,b)).normalize();
    normal.setXYZ(a,m.x,m.y,m.z);normal.setXYZ(b,m.x,m.y,m.z);
  }
  for(let i=0;i<=sizes[0];i++)seam(i,starts[rows.length-1]+i);
  for(let j=0;j<rows.length;j++)seam(starts[j],starts[j]+sizes[j]);
  g.userData.villaShadeFalloff=new Float32Array(levels);
  return g;
}
