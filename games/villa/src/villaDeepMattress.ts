import { cutFaces, smoothStock } from './villaGeometryAssembly.js';
import * as THREE from 'three';
import { loft,type Ring } from './villaFurnitureForms.js';

const square=(x:number)=>x*x;
const smooth=THREE.MathUtils.smoothstep;
const mix=THREE.MathUtils.lerp;
const depth=1.775;
// Scale is measured on both half axes, with a constant 180 mm turn.
// Both the edge of the ticking and the underside of the quilt use the
// same shoulder. Dimensions refer to the local floor, in metres.
const shoulder=[
  [1,.732],[.9994,.7354],[.9978,.7385],[.9953,.741],[.994,.745],[.9934,.749],
  [.9925,.756],[.9905,.762],[.9864,.769],[.977,.780],[.965,.788],
  [.948,.796],[.927,.801],[.903,.805],[.868,.807]
] as const;
const field=.868;

export function bedPressure(x:number,z:number,guest:boolean){
  // A broad, level seat under the single pillow and two distinctly
  // different dressings under the length of the quilt.
  const seat=.00104*(1-smooth(Math.abs(x),guest?.34:.387,.55))*(1-smooth(Math.abs(z-1.25),.15,.312));
  const heel=square((x+(guest?.09:-.165))/.484)+square((z+.928)/.448);
  const side=square((x-(guest?.05:-.21))/.573)+square((z-.06)/.530);
  return seat+Math.exp(-heel)*(guest?.00186:.0034)+Math.exp(-side)*(guest?.00155:.0046)*(1-smooth(z,.39,.68));
}

function distance(x:number,z:number,w:number,scale:number){
  const dx=Math.abs(x)-w*scale/2+.18,dz=Math.abs(z)-depth*scale+.18;
  return Math.hypot(Math.max(0,dx),Math.max(0,dz))+Math.min(0,Math.max(dx,dz))-.18;
}
function flex(x:number,z:number,w:number,guest:boolean){
  return smooth(-distance(x,z,w,field),0,.087)*bedPressure(x,z,guest);
}
export function bearing(x:number,z:number,w:number,guest:boolean){
  let d=distance(x,z,w,field);
  if(d<=0)return .807-flex(x,z,w,guest);
  for(let i=shoulder.length-2;i>=0;i--){
    const [size,y]=shoulder[i],next=distance(x,z,w,size);
    if(next<=0)return mix(shoulder[i+1][1],y,d/(d-next));
    d=next;
  }
  return shoulder[0][1];
}

type Station=[ratio:number,y:number,shade:number];
const body:Station[]=[
  [.953,.437,.72],[.969,.44,.85],[.982,.446,.91],[.991,.455,.95],[.995,.466,.87],
  [.996,.477,.81],[.992,.483,.64],[.993,.486,.84],[.997,.49,.94],
  [.999,.494,1],[1,.498,.96],[.9993,.502,.95],[.996,.506,.93],[.992,.509,.65],
  [.992,.512,.87],[.994,.515,.94],[.994,.518,.91],[.993,.522,.98],[.993,.553,1],
  [.992,.560,.93],[.989,.564,.71],[.989,.567,.66],[.992,.571,.96],[.994,.575,1],
  [.994,.58,1],[.993,.584,.95],[.993,.637,.98],[.993,.672,1],
  [.993,.676,.99],[.994,.679,.91],[.994,.682,.95],[.993,.685,.78],[.992,.687,.72],
  [.993,.69,.93],[.993,.714,.95],[.993,.717,.97],[.9918,.72,.78],[.992,.723,.72],
  [.995,.724,.92],[.998,.727,.98],[.9994,.729,1]
];
const jacket:Station[]=[...body,...shoulder.map(([q,y]):Station=>[q,y,y>.748?1:y>.739?.95:.996])];
const keep=new Set([0,2,4,5,6,8,10,12,13,15,17,19,20,21,23,25,27,29,31,32,33,35,36,37,39]);
// The fitted sheet continues over both head corners. Fold the seam
// allowance towards the side, with two smaller tension lines that die out
// before the pillow footprint. The fitted return shares the actual casing
// instead of laying a nearly coplanar second sheet over the sprung deck.
export function turnIn(x:number,z:number,w:number,guest:boolean){
  const a=Math.abs(x)-w*.5+.18,b=z-depth+.18;
  if(a<-.164||b<-.254)return {take:0,shade:1,s:0};
  const guestShift=guest?-.019:.016;
  const distance=.18-(a+b)*Math.SQRT1_2;
  const orientation=x>0?1:-1;
  const line=(a-b)*Math.SQRT1_2+(orientation*.224-.11)*distance+guestShift;
  const taut=Math.exp(-square(distance/.213))*smooth(a,-.164,-.034)*smooth(b,-.254,-.053);
  const main=Math.exp(-square(line/.016)),returnFold=Math.exp(-square((line-.025)/.016));
  const curl=Math.exp(-square((line+.071+.20*distance)/.029));
  const wrinkle=Math.exp(-square((line-.088-.41*distance)/.023));
  const take=(.00461*main-.00118*returnFold+.00291*curl+.00201*wrinkle+.00121)*taut;
  return {take,shade:1+taut*(.063*returnFold-.202*main-.043*curl-.024*wrinkle),s:line};
}
function boxLoop(w:number,station:Station,fine:boolean,guest:boolean,shrink=1){
  const [ratio,y]=station,u=w*.5*ratio-.18,v=depth*ratio-.18;
  const round=fine?26:16,long=fine?72:29,short=fine?58:22;
  const points:Ring=[];
  function point(a:number,b:number){
    const x=a*shrink,z=b*shrink;
    const sag=shrink<1?flex(x,z,w,guest):0;
    const {take}=turnIn(x,z,w,guest);
    const rest=smooth(y,.704,.748),shoulder=smooth(y,.750,.789);
    const edge=take*rest*(1-shoulder);
    const angle=Math.atan2(Math.max(0,z-depth+.18),Math.max(0,Math.abs(x)-w*.5+.18));
    points.push([x-Math.sign(x)*Math.cos(angle)*edge,y-sag-shoulder*take,z-Math.sin(angle)*edge]);
  }
  for(let q=0;q<4;q++){
    const a=q===0||q===3?u:-u,b=q<2?-v:v;
    for(let j=0;j<=round;j++){
      const angle=-(q+j/round)*Math.PI/2;
      point(a+.18*Math.cos(angle),b+.18*Math.sin(angle));
    }
    const n=q%2===0?short:long;
    for(let j=1;j<n;j++){
      const t=1-2*j/n;
      if(q%2===0)point(a*t,b+Math.sign(b)*.18);
      else point(a+Math.sign(a)*.18,b*t);
    }
  }
  return points;
}

/** One continuous casing, three rolls and a recessed woven border.
 * At the seam unwrap the edge once and on the caps use planar cloth.
 * The grain spends the true distance over each welt rather than doubling
 * back when a piping turns inwards into the band. */
export function deepMattress(w:number,guest:boolean,fine:boolean){
  const pattern=jacket.filter((_,i)=>fine||keep.has(i)||i>=body.length);
  const n=pattern.length,turn=pattern.findIndex(s=>s[1]>=.739);
  const layers=pattern.map(section=>boxLoop(w,section,fine,guest));
  const slices=fine?35:14;
  for(let j=1;j<slices;j++)layers.push(boxLoop(w,pattern[n-1],fine,guest,1-j/slices));
  const count=layers[0].length;
  const raw=loft(layers),index=raw.index!;
  const p=raw.getAttribute('position');
  const hub=count*layers.length+count+1;
  p.setY(hub,bearing(0,0,w,guest));smoothStock(raw);
  const cut=cutFaces(raw),xyz=cut.getAttribute('position'),uv=cut.getAttribute('uv');
  const colour=new Float32Array(xyz.count*3);
  const at=(i:number)=>new THREE.Vector3().fromBufferAttribute(p,i);
  const metres=[0],drop=new Float64Array(count*n);
  for(let j=0;j<count;j++){
    const anchor=count*turn+j;
    metres.push(metres[j]+at(anchor).distanceTo(at(count*turn+(j+1)%count)));
    for(let i=1;i<n;i++){
      const k=count*i+j;
      drop[k]=drop[k-count]+at(k).distanceTo(at(k-count));
    }
  }
  for(let i=0;i<xyz.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
    const lo=Math.floor(Math.min(a,b,c)/count),hi=Math.floor(Math.max(a,b,c)/count);
    const edge=hi<=turn&&lo>=2;
    for(let t=i;t<i+3;t++){
      const key=index.getX(t),j=key%count,row=Math.floor(key/count);
      const x=xyz.getX(t),y=xyz.getY(t),z=xyz.getZ(t);
      let red=1,green=1,blue=1;
      const shift=guest?.643:.168;
      if(!edge)uv.setXY(t,x+shift,z+.644);
      else{
        const reaches=Math.max(a%count,b%count,c%count)===count-1;
        const u=metres[reaches&&j===0?count:j];
        uv.setXY(t,u+shift,drop[key]+.351);
        const piping=y>.487&&y<.507||y>.723&&y<.741;
        if(piping){
          red=guest?.789:.854;green=guest?.809:.847;blue=guest?.74:.685;
        }
        if(y>.563&&y<.569||y>.681&&y<.69){
          red=guest?.691:.669;green=guest?.517:.731;blue=guest?.431:.574;
        }
      }
      const light=row<pattern.length?pattern[row][2]:y<.438?.72:1;
      const fitted=mix(1,turnIn(x,z,w,guest).shade,smooth(y,.709,.753)),value=light*fitted;
      colour.set([value*red,value*green,value*blue],t*3);
    }
  }
  raw.dispose();
  cut.setAttribute('color',new THREE.BufferAttribute(colour,3));
  return cut;
}

/** Signed clearance relative to the fitted mattress. Above the spring
 * border test the crowned surface; along a drop test the horizontal
 * distance to the appropriate piecewise-conical ring. */
export function tickingGap(x:number,y:number,z:number,w:number,guest:boolean){
  if(y>.732)return Math.max(distance(x,z,w,1),y-bearing(x,z,w,guest));
  if(y<.437)return .437-y;
  for(let i=1;i<jacket.length;i++){
    if(jacket[i][1]<y)continue;
    const [a,u]=jacket[i-1],[b,v]=jacket[i];
    return distance(x,z,w,mix(a,b,(y-u)/(v-u)));
  }
  throw Error('Outside mattress elevation');
}

export function shellAt(y:number){
  for(let i=1;i<jacket.length;i++)if(y<=jacket[i][1]){
    const [a,u]=jacket[i-1],[b,v]=jacket[i];
    return mix(a,b,(y-u)/(v-u));
  }
  throw Error('Outside the border');
}
