import * as THREE from 'three';
import type { VillaHomeState } from './villaHome.js';
import { drift, mix, smooth } from './villaRiparianGround.js';
import { villaRegionalMeadowHeight } from './villaDownlandRelief.js';
import { villaRegionalGrassColor } from './villaRollingDowns.js';

/** An actual ridge system beyond the north downs, in world metres. The pass,
 * western teeth and central horn share continuous ground on BOTH sides. */
export const VILLA_ALPINE_EXTENT = { minX: -776, maxX: 776, minZ: -744, maxZ: -264, pitch: 8 } as const;
const { minX, maxX, minZ, maxZ, pitch } = VILLA_ALPINE_EXTENT;
const nx = (maxX - minX) / pitch + 1, nz = (maxZ - minZ) / pitch + 1, foot = -2.4;
type Knot = readonly [x: number, z: number, height: number];
type Ridge = readonly [leftFall: number, rightFall: number, knots: readonly Knot[]];
const ridges: readonly Ridge[] = [
  // Main watershed: the long snow saddle opens a window between the two high families.
  [.91,1.18,[[-744,-596,0],[-672,-600,61],[-636,-576,83],[-607,-566,69],[-551,-553,123],[-533,-561,118],[-511,-549,141],[-478,-523,104],[-442,-526,93],[-405,-547,67],[-375,-550,77],[-322,-541,110],[-292,-520,142],[-278,-522,134],[-259,-521,150],[-240,-505,122],[-207,-508,111],[-176,-515,130],[-151,-509,151],[-130,-509,159],[-112,-512,187],[-91,-525,153],[-72,-529,162],[-47,-539,127],[-19,-552,108],[18,-555,92],[53,-571,116],[75,-575,121],[100,-571,102],[145,-584,100],[182,-570,136],[208,-554,120],[251,-545,91],[302,-547,83],[342,-558,108],[385,-552,139],[403,-558,126],[426,-552,130],[469,-563,95],[529,-569,79],[568,-560,107],[596,-544,96],[660,-565,72],[743,-582,0]]],
  // Foreshortened spurs interrupt the face. They are not duplicates of the skyline;
  // a visitor flying round a spur sees the cirque behind it and its back wall.
  [.86,1.13,[[-511,-549,141],[-495,-507,108],[-461,-468,80],[-449,-414,36],[-423,-369,0]]],
  [1.3,.92,[[-292,-520,142],[-305,-482,115],[-333,-457,88],[-342,-427,61],[-366,-383,24],[-370,-350,0]]],
  [1.38,1.05,[[-112,-512,187],[-123,-482,153],[-101,-456,122],[-92,-447,125],[-79,-421,96],[-63,-395,69],[-43,-373,49],[-30,-341,20],[6,-318,0]]],
  [.97,1.19,[[75,-575,121],[66,-528,92],[86,-491,63],[108,-451,49],[133,-415,0]]],
  [1.23,.86,[[182,-570,136],[214,-539,108],[220,-496,81],[257,-454,50],[291,-421,8]]],
  [.92,1.12,[[385,-552,139],[366,-516,116],[372,-491,85],[341,-464,67],[349,-424,45],[319,-385,0]]],
  [.83,1.21,[[568,-560,107],[538,-525,80],[517,-485,48],[476,-458,19],[455,-432,0]]],
  // Higher, offset northern divides appear through the lower notches, not as an even wall.
  [.94,1.13,[[-708,-653,6],[-508,-662,62],[-424,-647,98],[-380,-649,126],[-333,-638,97],[-262,-652,101],[-181,-647,154],[-147,-632,143],[-97,-636,125],[-36,-646,139],[9,-653,118],[88,-647,88],[163,-659,96],[242,-646,121],[300,-647,102],[377,-663,72],[514,-635,93],[666,-638,39],[735,-646,0]]],
];

// Avalanche chutes split the south faces into projecting ribs. Each begins at
// a different headwall, broadens and runs out on its own talus fan (metres).
const couloirs=[[-533,-550,-563,-462,14,17],[-502,-541,-516,-427,17,23],[-475,-523,-452,-448,11,13],
  [-299,-518,-276,-416,17,25],[-247,-514,-219,-431,15,21],[-165,-498,-190,-406,16,23],[-144,-500,-157,-397,14,29],
  [-117,-492,-135,-414,12,19],[-98,-509,-71,-418,13,24],[-74,-512,-24,-422,16,24],
  [63,-554,27,-488,15,17],[177,-555,151,-469,16,21],[201,-537,184,-457,14,15],
  [381,-534,402,-453,15,24],[414,-537,456,-463,14,21],[557,-542,567,-474,14,14]] as const;

// A compact immutable survey is shared with flight; no GPU/scene objects are shared.
let grid: Float32Array | undefined;
function survey() {
  if (grid) return grid;
  const field = new Float32Array(nx * nz); field.fill(foot);
  for (const [ls,rs,path] of ridges) {
    // Survey ACROSS each ridge, not radial distance to its summit. A conical
    // envelope centred on every knot swallows the cols and rounds off the teeth.
    const acrossZ=path[0]![0]<-700;
    for(let s=1;s<path.length;s++){
      const a=path[s-1]!,b=path[s]!,dx=b[0]-a[0],dz=b[1]-a[1];
      const reach=(Math.max(a[2],b[2])-foot)/Math.min(ls,rs)+9;
      const left=Math.max(0,Math.floor((Math.min(a[0],b[0])-(acrossZ?0:reach)-minX)/pitch));
      const right=Math.min(nx-1,Math.ceil((Math.max(a[0],b[0])+(acrossZ?0:reach)-minX)/pitch));
      const top=Math.max(0,Math.floor((Math.min(a[1],b[1])-(acrossZ?reach:0)-minZ)/pitch));
      const bottom=Math.min(nz-1,Math.ceil((Math.max(a[1],b[1])+(acrossZ?reach:0)-minZ)/pitch));
      for(let j=top;j<=bottom;j++) for(let i=left;i<=right;i++){
        const x=minX+i*pitch-a[0],z=minZ+j*pitch-a[1],t=acrossZ?x/dx:z/dz;
        if(t<0||t>1)continue;
        const cross=acrossZ?z-t*dz:x-t*dx,fall=(cross>0?ls:rs)*Math.abs(cross),crest=mix(a[2],b[2],t);
        // Broad talus below a relatively steep headwall; spur roofs cut across it.
        const d=fall/Math.max(1,crest),lift=crest-fall-(acrossZ?1:.62)*11*Math.sin(Math.PI*Math.min(1,d*1.45));
        const k=j*nx+i;if(lift>field[k]!)field[k]=lift;
      }
    }
  }
  for (let j=0;j<nz;j++) for (let i=0;i<nx;i++) {
    const x=minX+i*pitch, z=minZ+j*pitch, k=j*nx+i, h=field[k]!;
    if(h<=foot) continue;
    // Water-cut fluting descends obliquely; amplitude fades on the apron and at
    // the survey boundary, whose last stations plunge UNDER the regional ground.
    const grain=drift(x/29+.012*z+.44*Math.sin(z/43),z/64);
    const cleavage=1-Math.abs(2*drift(x/18-.008*z,z/51)-1);
    let ripples=(grain-.45)*16-5.8*cleavage+4.1*(drift(x/13,z/17)-.5);
    for(const [ax,az,bx,bz,w,depth] of couloirs){
      const dx=bx-ax,dz=bz-az,t=((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz);
      if(t<=0||t>=1)continue;
      const width=w*(.53+.69*t),d=Math.hypot(x-ax-dx*t,z-az-dz*t);
      if(d<width)ripples-=depth*(1-d/width)*Math.sin(Math.PI*t);
    }
    const edge=smooth(Math.min(x-minX,maxX-x,z-minZ,maxZ-z)/62);
    field[k]=foot+edge*(h-foot+smooth((h+1)/18)*ripples);
  }
  return grid=field;
}

function sample(field: Float32Array, x: number, z: number) {
  const fx=(x-minX)/pitch, fz=(z-minZ)/pitch;
  const i=Math.min(nx-2,Math.floor(fx)), j=Math.min(nz-2,Math.floor(fz));
  const u=fx-i,v=fz-j,k=j*nx+i,a=field[k]!,b=field[k+1]!,c=field[k+nx]!,d=field[k+nx+1]!;
  // The same alternating edges as the index buffer, not a bilinear surface floating over it.
  if ((i+j)%2) return u+v<=1 ? a+u*(b-a)+v*(c-a) : d+(1-u)*(c-d)+(1-v)*(b-d);
  return v<=u ? a+u*(b-a)+v*(d-b) : a+v*(c-a)+u*(d-c);
}
export function villaAlpineSurfaceHeight(x: number,z: number): number | null {
  if (!(x>=minX && x<=maxX && z>=minZ && z<=maxZ)) return null;
  const h=sample(survey(),x,z); return h>foot+.003 ? h : null;
}

const sunX=-Math.SQRT1_2, sunZ=Math.SQRT1_2;
function grazingVisibility(field:Float32Array,x:number,y:number,z:number) {
  let slope=-2;
  for (let run=8;run<330;run+=run<72?6:13) {
    const ax=x+sunX*run,az=z+sunZ*run;
    if(ax<minX||az>maxZ) break;
    slope=Math.max(slope,(sample(field,ax,az)-y)/run);
  }
  return smooth((.205-slope)/.094); // 9° low sun; soften only the penumbra at this terrain resolution.
}
function rangeMaterial() {
  // Irradiances are linear-light RGB. Actual snow/stone albedo, normals and the
  // measured obstruction toward the SW decide which facets catch golden light.
  const sky={value:new THREE.Vector3()}, beam={value:new THREE.Vector3()}, sun={value:new THREE.Vector3()};
  const air={value:new THREE.Vector3()}, climate={value:new THREE.Vector3()};
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.99});
  // The bottom is literally the same rough-grass BRDF, native lighting and
  // camera's current fog as the county it enters. Only uplifted rock/snow exit
  // the short local fog layer. This also works from the opposite side in flight.
  const vary='varying vec3 alpineN; varying vec3 stoneP; varying vec3 facies; varying float ridgeDistance;';
  material.customProgramCacheKey=()=>'alpine/divide-and-native-foreland-v1';
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{alpineSky:sky,alpineBeam:beam,alpineSun:sun,alpineAir:air,alpineClimate:climate});
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>\nattribute vec3 alpineGround; ${vary}`)
      .replace('#include <project_vertex>',`#include <project_vertex>\nalpineN=normal; stoneP=position; facies=alpineGround; ridgeDistance=length(mvPosition.xyz);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>\n${vary}\nuniform vec3 alpineSky,alpineBeam,alpineSun,alpineAir,alpineClimate;`)
      .replace('#include <opaque_fragment>',`// The V-shaped snow chutes lie BETWEEN actual projecting ribs.
        vec3 face=normalize(cross(dFdx(stoneP),dFdy(stoneP)));
        vec3 slope=normalize(mix(normalize(alpineN),face*(face.y<0.?-1.:1.),.45));
        float joint=sin(stoneP.x*.217-stoneP.z*.133+stoneP.y*.093+1.7*sin(stoneP.z*.056));
        float bedding=sin(stoneP.y*.27+stoneP.x*.105+stoneP.z*.077+1.9*sin(stoneP.x*.041));
        float rough=min(smoothstep(-.35,.84,joint),smoothstep(-.42,.79,bedding));
        float snow=smoothstep(.10,.79,min(facies.x,smoothstep(.50,.77,slope.y))+.15*bedding-.33*rough);
        vec3 shale=mix(vec3(.117,.137,.163),vec3(.34,.322,.287),.24+.41*rough+.19*bedding);
        vec3 albedo=mix(shale,vec3(.91,.94,.96),snow);
        float visibility=mix(1.,facies.y*(.56+.44*smoothstep(28.,133.,stoneP.y)),alpineClimate.x);
        float direct=max(dot(slope,alpineSun),0.)*visibility;
        vec3 fill=alpineSky*(.53+.42*slope.y);
        vec3 reflected=albedo*(fill+alpineBeam*direct);
        float low=1.-smoothstep(14.,110.,stoneP.y),farAir=smoothstep(195.,1600.,ridgeDistance);
        float mist=clamp(.021+.19*low+.23*farAir+alpineClimate.y*(.40+.40*farAir+.14*low),0.,.94);
        float high=smoothstep(.4,37.+5.*joint,facies.z);
        outgoingLight=mix(outgoingLight,mix(reflected,alpineAir,mist),high);
        #include <opaque_fragment>`)
      .replace('#include <fog_fragment>',`vec3 summitColor=gl_FragColor.rgb;\n#include <fog_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,summitColor,high);`);
  };
  material.name='alpine / snow cornices and split gneiss';
  const blend=(v:THREE.Vector3, from:readonly number[], to:readonly number[], t:number)=>v.set(mix(from[0]!,to[0]!,t),mix(from[1]!,to[1]!,t),mix(from[2]!,to[2]!,t));
  const noonSky=[.51,.59,.70],lateSky=[.074,.135,.213],nightSky=[.051,.081,.139];
  const noonBeam=[1.12,1.115,1.09],lateBeam=[2.84,.88,.015],nightBeam=[.088,.136,.222];
  const noonAir=[.50,.60,.67],lateAir=[.25,.315,.426],nightAir=[.070,.097,.144];
  const wetSky=new THREE.Vector3(.31,.37,.43),wetAir=new THREE.Vector3(.30,.37,.41);
  return {material,update(home:Pick<VillaHomeState,'rain'|'darkness'>){
    const d=Math.max(0,Math.min(1,home.darkness)), r=Math.max(0,Math.min(1,home.rain));
    const day=d<=.43, t=day?smooth(d/.43):smooth((d-.43)/.57);
    const late=day?t:1-smooth((d-.43)/.31),night=day?0:t;
    blend(sky.value,day?noonSky:lateSky,day?lateSky:nightSky,t).lerp(wetSky,r*(1-.85*night));
    // The last pink beam drops below the divide before full night; the valley
    // keeps a brief blue hour rather than retaining orange snow until midnight.
    blend(beam.value,day?noonBeam:nightBeam,lateBeam,late).multiplyScalar(1-.96*r);
    blend(air.value,day?noonAir:lateAir,day?lateAir:nightAir,t).lerp(wetAir,r*(1-.78*night));
    sun.value.set(sunX,mix(.99,.158,late),sunZ).normalize(); climate.value.set(late,r,night);
  }};
}

export function addVillaAlpineRange(parent:THREE.Object3D) {
  const root=new THREE.Group(); root.name='alpine-divide'; parent.add(root);
  const field=survey(),finish=rangeMaterial(),meadow=new THREE.Color('#829066');
  // Four immutable sectors share a finish. Adjacent sectors consult the full
  // survey for normals, terrain shadow and snow retention, including their seams.
  for (let left=0;left<nx-1;left+=49) {
    const right=Math.min(nx-1,left+49),width=right-left+1;
    const pos:number[]=[],normals:number[]=[],ground:number[]=[],rgb:number[]=[],ix:number[]=[];
    const vertex=new Int32Array(nz*width).fill(-1);
    const emit=(i:number,j:number)=>{
      const slot=j*width+i-left; if(vertex[slot]!>=0)return vertex[slot]!;
      const x=minX+i*pitch,z=minZ+j*pitch,y=field[j*nx+i]!;
      const lo=Math.max(i-1,0),hi=Math.min(i+1,nx-1),a=Math.max(j-1,0),b=Math.min(j+1,nz-1);
      const dx=(field[j*nx+hi]!-field[j*nx+lo]!)/((hi-lo)*pitch),dz=(field[b*nx+i]!-field[a*nx+i]!)/((b-a)*pitch);
      const inv=1/Math.hypot(dx,1,dz),skyward=inv;
      const accumulation=28*(drift((x+.23*z)/41,z/29)-.48)+11*(drift(x/16,z/27)-.5);
      const snow=smooth((y-64+accumulation)/35)*smooth((skyward-.542)/.239);
      const k=pos.length/3;pos.push(x,y,z);normals.push(-dx*inv,inv,-dz*inv);
      ground.push(snow,grazingVisibility(field,x,y,z),y-villaRegionalMeadowHeight(x,z));
      villaRegionalGrassColor(x,z,meadow);rgb.push(meadow.r,meadow.g,meadow.b);vertex[slot]=k;return k;
    };
    for(let j=0;j<nz-1;j++)for(let i=left;i<right;i++) {
      const k=j*nx+i; if(Math.max(field[k]!,field[k+1]!,field[k+nx]!,field[k+nx+1]!)<=foot+.003)continue;
      const a=emit(i,j),b=emit(i+1,j),c=emit(i,j+1),d=emit(i+1,j+1);
      if((i+j)%2)ix.push(a,c,b,b,c,d);else ix.push(a,d,b,a,c,d);
    }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3)); g.setAttribute('alpineGround',new THREE.Float32BufferAttribute(ground,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));g.setIndex(ix);g.computeBoundingSphere();g.computeBoundingBox();
    const m=new THREE.Mesh(g,finish.material);m.name=`massif-${left}`;m.renderOrder=9200;m.matrixAutoUpdate=false;root.add(m);
  }
  finish.update({darkness:.43,rain:0}); return {root,update:finish.update};
}
