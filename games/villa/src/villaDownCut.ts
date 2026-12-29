import * as THREE from 'three';
import { waddingTension } from './villaDuvetTension.js';

const mix=THREE.MathUtils.lerp;
const ramp=THREE.MathUtils.smoothstep;
const prep=atob(waddingTension);
const pixel=(u:number,v:number)=>prep.charCodeAt(Math.max(0,Math.min(191,v))*224+Math.max(0,Math.min(223,u)));
/** One non-periodic Material Maker impression for the whole top. The
 * irradiance dye has its own mips; never use a low mip as vertex height. */
function tension(a:number,b:number){
  const u=32*a-.5,v=32*b-.5,i=Math.floor(u),j=Math.floor(v);
  return mix(mix(pixel(i,j),pixel(i+1,j),u-i),mix(pixel(i,j+1),pixel(i+1,j+1),u-i),v-j)/255;
}

export function quiltU(u:number,guest:boolean){
  const across=.5+.46*u+Math.sign(u)*.04*rampLinear((Math.abs(u)-.89)/.11);
  return guest?(1-across)*6/7:across;
}
function rampLinear(t:number){return Math.max(0,Math.min(1,t));}
function fromCell(a:number,guest:boolean){
  const p=(guest?.5-a/6:a/7-.5);
  const d=Math.abs(p),turn=.46*.89;
  return Math.sign(p)*(d<=turn?d/.46:.89+(d-turn)/(.46+.04/.11));
}
/** Invert the small offsets from the drawn seams in residence-baffle.
 * Each narrow stitch follows a row of vertices even along the S bends.
 * Relax the mesh into the shoulder before turning the four tight hems. */
function register(u:number,v:number,guest:boolean){
  const blend=(1-ramp(Math.abs(u),.742,.89))*(1-ramp(Math.abs(v),.743,.859));
  if(blend<=0)return [u,v];
  const x=7*quiltU(u,guest),y=(1-v)*3;
  let a=x,b=y;
  for(let j=0;j<5;j++){
    const p=x-.042*Math.sin(1.74*b+a)-.029*Math.cos(3.4*a+1.5*b);
    b=y-.045*Math.cos(2.83*a+b)-.021*Math.sin(1.44*a-2.4*b);a=p;
  }
  return [mix(u,fromCell(a,guest),blend),mix(v,1-b/3,blend)];
}

const bell=(v:number)=>Math.exp(-v*v);
export interface DownCut{
  u:number; v:number; warp:number; weft:number;
  fill:number; dye:number;
}
export function cellAt(rawU:number,rawV:number,guest:boolean):DownCut{
  const [u,v]=register(rawU,rawV,guest);
  const x=7*quiltU(u,guest),y=3*(1-v);
  const a=x+.042*Math.sin(1.74*y+x)+.029*Math.cos(3.4*x+1.5*y);
  const b=y+.045*Math.cos(2.83*x+y)+.021*Math.sin(1.44*x-2.4*y);
  const s=Math.abs(a-Math.round(a)),t=Math.abs(b-Math.round(b));
  const shoulder=(1-ramp(Math.abs(u),.837,.959))*(1-ramp(Math.abs(v),.816,.938));
  const curl=bell(s/.035),dart=bell(t/.034),corner=bell(s/.134)*bell(t/.136);
  const tack=Math.max(curl,dart);
  const lift=Math.pow(Math.abs(Math.sin(Math.PI*a)*Math.sin(Math.PI*b)),.63);
  const thread=tension(x,y);
  const high=(guest?.030:.036)*(.94+.07*Math.sin(5.20*a-.38*b)+.045*Math.sin(4.21*b+.702*a));
  const crease=.00285*Math.sin(39.8*a+8*b)*bell(t/.097)+.00247*Math.sin(41*b-4*a)*bell(s/.11);
  const volume=high*lift+.014*(thread-.65)-.0078*tack-.0054*corner+crease;
  return {u,v,warp:x/7,weft:y/6,fill:volume*shoulder,
    dye:1+shoulder*(.064*(thread-.87)-.112*tack-.075*corner)};
}

function stations(fixed:number[],work:number[],gap:number){
  const kept=fixed.slice();
  for(const value of work)if(kept.every(v=>Math.abs(value-v)>gap))kept.push(value);
  kept.sort((a,b)=>a-b);
  return kept;
}
const hem=(a:number,b:number)=>Array.from({length:5},(_,j)=>a+(b-a)*j/4);
export function fitted(guest:boolean,fine:boolean){
  const chord=fine?[0,.024,.056,.101,.168,.252,.351,.438,.5,.568,.657,.749,.832,.899,.944,.976]:
    [0,.062,.158,.308,.5,.692,.842,.938];
  const across:number[]=[],down:number[]=[];
  for(let i=0;i<(guest?6:7);i++)for(const u of chord)across.push(fromCell(i+u,guest));
  for(let j=0;j<6;j++)for(const v of chord)down.push(1-(j+v)/3);
  // Register the shoulder, raised bead and flat boxing by elevation,
  // then permit the last length of fabric to drape to its free corner.
  const falls=[.95,.953,.955,.957,.959,.961,.964,.968,.973,.98,.988,.996,1];
  const turn=fine?[.794,.817,.836,.859,.875,.89,.898,.906,.914,.919,.925,.931,.935,.94,.943,.945,.947,.948,...falls]:
    [.794,.817,.852,.881,.89,.906,.918,.928,.934,.94,.944,.947,.948,...falls];
  const columns=stations([0,...turn,...turn.map(x=>-x)],across.filter(x=>Math.abs(x)<.79),.003);
  const rim=[...falls.map(x=>-x).reverse(),-.948,-.947,-.945,-.943,-.94,-.938,-.934,-.931,-.928,
    -.924,-.918,-.91,-.901,-.895,-.886,-.875,-.86,-.841,-.814];
  const whole=stations([...rim,...hem(-.72,-.69),...hem(-.35,-.31),...hem(.56,.60),.922,.954,.982,.994,1],
    down.filter(y=>y>-.814&&y<.93&&(y>-.689||y<-.721)&&(y>-.309||y<-.351)&&(y>.601||y<.559)),.004);
  const part=(a:number,b:number)=>whole.filter(y=>y>=a-1e-10&&y<=b+1e-10);
  return {columns,whole,scarf:part(-.72,-.31),facing:part(.56,1)};
}
