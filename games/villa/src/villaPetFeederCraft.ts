import * as THREE from 'three';
import { NatureMesh, type P3 } from './villaNatureGeometry.js';
import { Surface } from './villaCoatSurface.js';
import type { VillaModelBuilder } from './villaModel.js';
import type { VillaPetFeederSite } from './villaPetFeederLayout.js';

const PI = Math.PI, iron = 0x485955, gasket = 0x45504b, cream = 0xe5dfc9, zinc = 0xb4bcb3;
const paint = { dog: 0x789990, cat: 0xbb8068, parrot: 0x5b8579, rabbit: 0xb0996c };
export const feederGrain = { dog: 0x9d7149, cat: 0xa37a55, parrot: 0xc4a66e, rabbit: 0x8d8852 };
const noise = (i: number) => { const q = Math.sin(i * 73.31 + 11.47) * 4799.44; return q - Math.floor(q); };
/** Bevelled folded stock with a flat foot, real top/bottom, clipped corners and a light-catching return. */
function panel(w: number, h: number, d: number) {
  const m = new NatureMesh(), bevel = Math.min(w, h, d, .13) * .105;
  const ring = (y: number, cut: number): P3[] => {
    const x = w / 2 - cut, z = d / 2 - cut, k = Math.min(x, z) * .15;
    return [[x,y,z-k],[x,y,-z+k],[x-k,y,-z],[-x+k,y,-z],[-x,y,-z+k],[-x,y,z-k],[-x+k,y,z],[x-k,y,z]];
  };
  m.skin([[[0,-h/2,0]],ring(-h/2,bevel),ring(-h/2+bevel,0),ring(h/2-bevel,0),ring(h/2,bevel),[[0,h/2,0]]]);
  return m.geometry();
}
function spun(profile: [number, number][], sides = 20, zScale = 1) {
  const m = new NatureMesh(); m.round(profile, sides, (x,y,z) => [x,y,z*zScale]); return m.geometry();
}
function bar(s: Surface, from: P3, to: P3, width: number, color: number, sides = 6) {
  s.cord(color, [[...from, width], [...to, width]], sides);
}
function vessel(s: Surface, site: VillaPetFeederSite) {
  const { bowlRadius: r, kind, bowl: { y: h } } = site, bird = kind === 'parrot', cat = kind === 'cat';
  const foot = bird ? .048 : .014, pigment = paint[kind];
  // Non-slip foot, broad removable dish, rolled hollow lip and concave eating surface.
  s.put(spun([[.001,0],[.001,r*.64],[.009,r*.77],[foot+.008,r*.70],[foot+.009,0]]), gasket);
  s.put(spun([[foot,0],[foot,r*.66],[foot+.007,r*.79],[h-.044,r*(cat?.86:.80)],
    [h-.009,r],[h+.003,r*1.013],[h+.006,r*.997],[h+.006,r*.958],[h-.003,r*.94],
    [h-.021,r*.77],[h-.028,r*.45],[h-.028,0]], 24, cat ? .88 : 1), (_x,y) => y<h-.010 ? pigment : cream);
}
function raceway(s: Surface, steel: Surface, site: VillaPetFeederSite) {
  const h = site.bowl.y, w = site.kind === 'dog' ? .063 : .045;
  // One continuous open U-fold: the dry metering boot exits over the rear end, the rolled
  // front edges end above the rear half of the receiver. Nothing spans the animal's face.
  const tray = new NatureMesh(), rows = [[.343,h+.183,.042],[.257,h+.160,.040],[.139,h+.118,.033],[.049,h+.083,.020]];
  let prev: number[] = [];
  for (const [z,y,lip] of rows) {
    const front: P3[] = [[-w-.008,y+lip,z],[-w-.005,y-.005,z],[w+.005,y-.005,z],[w+.008,y+lip,z],
      [w+.002,y+lip+.002,z],[w,y,z],[-w,y,z],[-w-.002,y+lip+.002,z]];
    const next = front.map(p=>tray.point(p));
    if (prev.length) for (let j=0;j<8;j++) { const k=(j+1)%8; tray.tri(prev[j],next[j],prev[k]); tray.tri(prev[k],next[j],next[k]); }
    // Cap the sheet ends, but never cap the space through which food slides.
    if (!prev.length || z===rows[rows.length-1][0]) for(const [a,b,c,d] of [[0,1,6,7],[1,2,5,6],[2,3,4,5]]) {
      if (!prev.length) { tray.tri(next[a],next[b],next[c]); tray.tri(next[a],next[c],next[d]); }
      else { tray.tri(next[a],next[c],next[b]); tray.tri(next[a],next[d],next[c]); }
    }
    prev=next;
  }
  steel.put(tray.geometry(), zinc);
  const z = site.binZ;
  s.put(panel(.192,.118,.226), paint[site.kind], undefined, [0,h+.219,z-.105]);
  // A recessed throat inside a projecting shroud. The black is the back of an actual slot,
  // not a dial texture or a flat black rectangle pretending to be the entire mechanism.
  s.put(panel(2*w+.018,.046,.012), gasket, undefined, [0,h+.196,.304]);
  for (const side of [-1,1]) s.put(panel(.015,.077,.066), paint[site.kind], undefined, [side*(w+.015),h+.217,.29]);
  s.put(panel(2*w+.048,.015,.085), cream, undefined, [0,h+.254,.282]);
  bar(steel,[.087,h+.211,.397],[.123,h+.211,.397],.021,iron,10);
}
function hayCrib(s: Surface, steel: Surface) {
  // Covered downward-sloping magazine with a broad open-front manger. Bars are SIDE guards;
  // the rabbit bites loose ends in front of the opening, not through a narrowing V or a loop.
  const cx=-.30, wood=0xa78052;
  for (const side of [-1,1]) {
    const x=cx+side*.142;
    s.put(panel(.032,.39,.048),wood,undefined,[x,.201,.489]);
    s.put(panel(.032,.117,.048),wood,undefined,[x,.066,.012]);
    bar(steel,[x,.147,-.047],[x,.306,.48],.008,iron);
    bar(steel,[x,.22,.168],[x,.377,.482],.007,iron);
  }
  s.put(panel(.303,.023,.545),wood,undefined,[cx,.168,.222],[-.23,0,0]);
  s.put(panel(.292,.26,.035),wood,undefined,[cx,.275,.496]);
  s.put(panel(.324,.036,.039),wood,undefined,[cx,.114,-.042]);
  s.put(panel(.351,.035,.53),0x547668,undefined,[cx,.426,.276],[-.11,0,0]);
  s.put(panel(.34,.012,.035),cream,undefined,[cx,.391,.015],[-.11,0,0]);
}
/** Local origin = centre of the serving dish. Fixed parts of all seven stations share material batches. */
export function craftFeeder(b: VillaModelBuilder, matte: THREE.Material, bright: THREE.Material, window: THREE.Material, site: VillaPetFeederSite) {
  const s = new Surface(b, matte), steel = new Surface(b, bright);
  const { kind, binZ:z, binRadius:r, binBottom:y, binHeight:h } = site, top=y+h, pigment=paint[kind], bird=kind==='parrot';
  // Wet-ground foot with a contrasting rubber shoe. The flat body foot and tray foot both touch lawn.
  s.put(spun([[.002,0],[.002,r*1.09],[.013,r*1.10],[.025,r*1.06],[.025,0]],20),gasket,undefined,[0,0,z]);
  s.put(spun([[.016,0],[.016,r*1.05],[.04,r*1.08],[.061,r*.96],[.082,r*.72],
    [y-.14,r*(bird?.46:.75)],[y-.10,r*.58],[y-.095,0]],18),pigment,undefined,[0,0,z]);
  s.put(spun([[y-.137,0],[y-.137,r*.42],[y-.110,r*.52],[y-.038,r*.96],
    [y-.014,r*1.02],[y+.012,r*1.02],[y+.015,r*.96],[y+.012,0]],20),pigment,undefined,[0,0,z]);
  b.geometry(new THREE.CylinderGeometry(r,r*.97,h,20,1,true),window,[0,y+h/2,z]);
  // Gasket and overhanging sealed lid, low arched bail seated into the lid at both ends.
  s.put(spun([[top-.015,0],[top-.015,r],[top-.008,r*1.025],[top+.002,r*1.024],[top+.004,0]]),gasket,undefined,[0,0,z]);
  s.put(spun([[top,0],[top,r*1.057],[top+.006,r*(bird?1.23:1.09)],[top+.016,r*(bird?1.21:1.08)],
    [top+(bird?.043:.030),r*.90],[top+(bird?.057:.037),r*.50],[top+(bird?.058:.038),0]],22),pigment,undefined,[0,0,z]);
  const hy=top+(bird?.051:.033);
  steel.cord(cream,[[-r*.42,hy,z,.008],[-r*.35,hy+.023,z,.008],[-r*.22,hy+.031,z,.008],
    [r*.22,hy+.031,z,.008],[r*.35,hy+.023,z,.008],[r*.42,hy,z,.008]],6);
  for(const side of [-1,1]) {
    // Retaining strips protect the clear canister; narrow graduations leave the actual fill visible.
    bar(steel,[side*r*.84,y+.008,z+.45*r],[side*r*.86,top-.011,z+.45*r],.0065,zinc);
    s.put(panel(.017,.052,.023),iron,undefined,[side*r*.86,top-.007,z+.45*r]);
  }
  for(let j=1;j<5;j++) s.put(panel(j%2?.025:.043,.005,.004),cream,undefined,[0,y+j*h/5,z-r]);
  raceway(s,steel,site); vessel(s,site);
  if(site.hay) hayCrib(s,steel);
}

function colored(m: NatureMesh, colors: number[]) {
  const g = m.geometry(); g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3)); return g;
}
/** A pile of discrete, differently-sized food pieces, not a decal hiding a solid closed plate top. */
export function servingGeometry(site: VillaPetFeederSite) {
  const kind=site.kind, bird=kind==='parrot', rabbit=kind==='rabbit', dog=kind==='dog', n=bird?42:rabbit?12:dog?27:31;
  const m=new NatureMesh(), colors:number[]=[], c=new THREE.Color();
  for(let i=0;i<n;i++) {
    const a=i*2.399+.42*noise(i+17), rr=site.bowlRadius*(rabbit?.55:.76)*Math.sqrt(i/(n-.25));
    const x=Math.cos(a)*rr,z=Math.sin(a)*rr*(kind==='cat'?.83:1), bulk=dog?.017:bird?.008:rabbit?.008:.012;
    const r=bulk*(.75+.43*noise(i+63)), ry=r*(bird?.56:rabbit?.76:.81), ay=-.017+.014*(1-rr/site.bowlRadius);
    const yaw=a+.8*noise(i+341), cs=Math.cos(yaw), sn=Math.sin(yaw), long=bird?1.5:rabbit?1.85:1.02;
    const from=m.positions.length/3;
    m.round([[-ry,0],[-ry*.72,r*.77],[ry*.12,r],[ry*.72,r*.78],[ry,0]],bird?6:dog?8:6,(px,py,pz,angle)=> {
      const shape=dog?1+.15*Math.cos(3*angle):1; px*=long*shape; pz*=shape;
      return [x+px*cs-pz*sn,ay+py,z+px*sn+pz*cs];
    });
    const key=bird?[0x9b8057,0xdabe87,0xa6a175,0x816544,0xc8aa70][i%5]:feederGrain[kind];
    c.setHex(key).multiplyScalar(.87+.20*noise(i+77));
    for(let j=from;j<m.positions.length/3;j++) colors.push(c.r,c.g,c.b);
  }
  return colored(m,colors);
}
/** Loose-grass blades curve from their covered magazine to muzzle height at the FRONT of the rack. */
export function hayGeometry() {
  const m=new NatureMesh(), colors:number[]=[], c=new THREE.Color();
  for(let i=0;i<77;i++) {
    const u=noise(i+4), f=noise(i+105), endX=(u-.5)*.246, tipY=.14+.056*noise(i+801), zTip=-.025+.098*f;
    const base:P3=[endX+(noise(i+214)-.5)*.068,.245+.108*noise(i+611),.427+.051*noise(i+318)];
    const tip:P3=[endX,tipY,zTip], mid:P3=[endX*.89,.219+.102*noise(i+81),.205+.063*f];
    const from=m.positions.length/3;
    if(i%4===0) m.stem([[...base,.0025],[...mid,.0022],[...tip,.0011]],4);
    else m.blade(base,[tip[0]-base[0],tip[1]-base[1],tip[2]-base[2]],.003+.0045*f,[[.23,.76],[.66,1],[.88,.37]],.026+.029*f,(u-.5)*.79);
    c.setHex([0xb5a55d,0xcfb875,0xa89b58,0xc3ab67,0x958a48][i%5]);
    for(let j=from;j<m.positions.length/3;j++) colors.push(c.r,c.g,c.b);
  }
  return colored(m,colors);
}
/** Grains against the clear wall, ridged free surface rising slightly at its centre. */
export function bulkGeometry() {
  const m=new NatureMesh();
  m.round([[0,0],[0,.95],[.035,.975],[.90,1],[.94,.98],[.97,.64],[1,0]],22,
    (x,y,z,a)=>[x,y+(y>.88&&y<1?.022*Math.sin(a*7)+.013*Math.cos(a*11):0),z]);
  const colors:number[]=[];
  for(let i=0;i<m.positions.length/3;i++) { const shade=.82+.16*m.positions[i*3+1]+.13*noise(i+37); colors.push(shade,shade,shade); }
  // Broken kernel faces are actually embedded in the dry bulk (the clear tube must not look
  // like a tank of brown liquid). Fit each hull to the local polygon side, not a floating ring.
  const half=PI/22;
  for(let i=0;i<64;i++) {
    const a=i*2.399, u=Math.cos(a), v=Math.sin(a), y=.08+.79*noise(i+317);
    const angle=((a+half)%(2*half))-half, radius=(.975+.025*(y-.035)/.865)*Math.cos(half)/Math.cos(half-Math.abs(angle));
    const hue=.70+.49*noise(i+121), w=.039+.035*noise(i+51), h=.011+.012*noise(i+93);
    const p=(along:number,up:number,depth:number,light:number)=>{ const shade=hue*light;colors.push(shade,shade*.98,shade*.94);return m.point([u*(radius+depth)-v*along,y+up,v*(radius+depth)+u*along]); };
    const high=p(-w*.17,h,-.004,.91),right=p(w,h*.21,-.005,.94),low=p(w*.20,-h,-.004,.83),left=p(-w,-h*.29,-.005,.88),keel=p(-w*.16,h*.16,.023,1.11);
    for(const [b,c] of [[high,right],[right,low],[low,left],[left,high]])m.tri(keel,b,c);
  }
  return colored(m,colors);
}

/** A contrasting rotor with four actual pockets/escapement paddles, rotating around the axle in +X. */
export function meterGeometry() {
  const m=new NatureMesh(), colors:number[]=[], c=new THREE.Color();
  m.round([[0,0],[0,1],[.22,1],[.25,.90],[.25,0]],16,(x,y,z)=>[y,x,-z]);
  c.setHex(0x525f59); for(let j=0;j<m.positions.length/3;j++) colors.push(c.r,c.g,c.b);
  for(let i=0;i<4;i++) {
    const a=i*PI*.5+.27, y=Math.cos(a), z=Math.sin(a), from=m.positions.length/3;
    m.stem([[.23,y*.26,z*.26,.105],[.32,y*.52,z*.52,.12],[.25,y*.80,z*.80,.074]],5);
    c.setHex(i===0?0xe4c78e:0xabb2a3); for(let j=from;j<m.positions.length/3;j++) colors.push(c.r,c.g,c.b);
  }
  return colored(m,colors);
}
