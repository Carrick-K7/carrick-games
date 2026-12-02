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

// The same broad SW key models the stone all day. Trace its actual obstruction;
// the soft penumbra spans the uncertainty of an eight-metre survey station.
const sunX = -Math.SQRT1_2, sunZ = Math.SQRT1_2, keyRise = .80;
function terrainVisibility(field: Float32Array, x: number, y: number, z: number) {
  let horizon = -2;
  for (let run=8; run<330; run+=run<72?6:13) {
    const ax=x+sunX*run, az=z+sunZ*run;
    if (ax<minX || az>maxZ) break;
    horizon=Math.max(horizon,(sample(field,ax,az)-y)/run);
  }
  return smooth((keyRise+.13-horizon)/.26);
}

/** The source chutes already cut into the relief above. They carry a narrow
 * tongue of old snow down to the widening fan; beyond the fan it melts out. */
function chuteLoad(x: number, z: number) {
  let load=0;
  for (const [ax,az,bx,bz,w] of couloirs) {
    const dx=bx-ax, dz=bz-az, len2=dx*dx+dz*dz;
    const t=((x-ax)*dx+(z-az)*dz)/len2;
    if (t<=0 || t>=1) continue;
    const side=Math.abs((x-ax)*dz-(z-az)*dx)/Math.sqrt(len2);
    const floor=1-smooth(side/(w*(.44+.72*t)));
    load=Math.max(load,floor*smooth(t/.12)*smooth((1-t)/.23));
  }
  return load;
}

// Each field carries its height (x) and analytic gradient per survey metre
// (yzw). Differencing a narrow joint between fragment lanes makes its normal
// alternate in screen-sized steps, especially along the grazing cockpit view.
const alpineRelief = /* glsl */`
  float alpineHash(vec2 p) {
    vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
  }
  vec4 alpineField(vec2 p,vec3 axisX,vec3 axisY) {
    vec2 i=floor(p), f=fract(p), w=f*f*(3.-2.*f), dw=6.*f*(1.-f);
    float a=alpineHash(i), b=alpineHash(i+vec2(1.,0.));
    float c=alpineHash(i+vec2(0.,1.)), d=alpineHash(i+vec2(1.,1.));
    float bottom=mix(a,b,w.x), top=mix(c,d,w.x);
    return vec4(mix(bottom,top,w.y),axisX*(dw.x*mix(b-a,d-c,w.y))+axisY*(dw.y*(top-bottom)));
  }
  vec4 alpineGroove(vec4 field,float center,float width,vec3 dx,vec3 dy) {
    // Add the projected pixel variance to the width of THIS hollow. A narrow
    // seam fades into the rock under minification; the massif itself stays sharp.
    vec2 footprint=vec2(dot(field.yzw,dx),dot(field.yzw,dy));
    float offset=field.x-center, variance=width*width+dot(footprint,footprint)/12.;
    float hollow=width*inversesqrt(variance)*exp(-.5*offset*offset/variance);
    return vec4(hollow,field.yzw*(-hollow*offset/variance));
  }
  vec3 alpineReliefNormal(vec3 n,vec3 gradient,float resolved) {
    vec3 tangent=gradient-n*dot(gradient,n);
    return normalize(n-tangent*(resolved/max(1.,length(tangent)/.49)));
  }`;

function rangeMaterial() {
  const sky={value:new THREE.Vector3()}, beam={value:new THREE.Vector3()};
  const sun={value:new THREE.Vector3(sunX,keyRise,sunZ).normalize()};
  const air={value:new THREE.Vector3()}, climate={value:new THREE.Vector3()};
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.99});
  material.name='alpine / silver firn and slate';
  material.customProgramCacheKey=()=>'alpine/silver-firn-v3';
  // These unique, static sectors are already in survey metres. Snow and rock
  // use the same positions but not the same shading normals. vViewPosition is
  // Three's actual per-pass camera space (including the reverse view in flight).
  const vary='varying vec3 alpineN, stoneP, facies, firn;';
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{alpineSky:sky,alpineBeam:beam,alpineSun:sun,alpineAir:air,alpineClimate:climate});
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>\nattribute vec3 alpineGround, alpineFirn; ${vary}`)
      .replace('#include <project_vertex>',`#include <project_vertex>\nalpineN=normal; stoneP=position; facies=alpineGround; firn=alpineFirn;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>\n${vary}\nuniform vec3 alpineSky,alpineBeam,alpineSun,alpineAir,alpineClimate;\n${alpineRelief}`)
      .replace('#include <opaque_fragment>',`
        const vec3 bedX=vec3(.83,-.18,.30), bedY=vec3(-.27,.41,.64);
        vec2 jointPlane=vec2(dot(stoneP,bedX),dot(stoneP,bedY));
        vec4 slab=alpineField(jointPlane*.043,.043*bedX,.043*bedY);
        vec4 chip=alpineField(jointPlane*vec2(.17,.13)+vec2(1.6,-.8)*slab.x,
          .17*bedX+1.6*slab.yzw,.13*bedY-.8*slab.yzw);
        vec3 slope=normalize(alpineN), dx=dFdx(stoneP), dy=dFdy(stoneP);
        float resolved=1.-smoothstep(4.,17.,max(length(dx),length(dy)));

        // Gravity runs down both sides of the watershed. Project each furrow
        // along the slope, using the dominant fall direction instead of laying
        // the same brush stroke across every face. A smaller tributary forks
        // from the broad one where the bed turns; neither is a periodic wave.
        const vec3 zx=vec3(.091,0.,.009), zy=vec3(0.,.033,-.011);
        const vec3 xx=vec3(-.014,0.,.112), xy=vec3(.010,.037,0.);
        float east=abs(firn.x)/(abs(firn.x)+abs(firn.y)+.001);
        vec4 foldZ=alpineField(vec2(dot(stoneP,zx)+1.37*slab.x,dot(stoneP,zy)),zx+1.37*slab.yzw,zy);
        vec4 foldX=alpineField(vec2(dot(stoneP,xx)-1.22*slab.x,dot(stoneP,xy)),xx-1.22*slab.yzw,xy);
        vec4 fall=mix(foldZ,foldX,smoothstep(.18,.82,east));
        vec4 trunk=alpineGroove(fall,.49,.126,dx,dy);
        vec4 fork=.76*alpineGroove(fall+.31*chip,.49+.31*.46,.088,dx,dy);
        float join=clamp(.5+.5*(trunk.x-fork.x)/.12,0.,1.);
        vec4 flute=mix(fork,trunk,join); flute.x+=.12*join*(1.-join);
        flute*=.42+.58*slab.x;
        float cliff=1.-smoothstep(.45,.83,slope.y);
        vec4 fissure=alpineGroove(chip+.26*slab,.48+.26*.5,.102,dx,dy)*smoothstep(.15,.72,slab.x);

        // A shallow mantle thins to blue, snow-laced scree rather than ending
        // at a binary snow line. Ribs can break through above nearby snow tongues.
        float reliefZone=smoothstep(42.,86.,stoneP.y);
        float load=facies.x+reliefZone*(.37*flute.x+(.24*slab.x+.15*chip.x-.20)*resolved
          -(.14+.29*cliff)*(1.-firn.z)*(1.-.76*flute.x));
        float edge=min(.09,.55*fwidth(facies.x));
        float snow=.32*smoothstep(-.10-edge,.65+edge,load)+.68*smoothstep(.20-edge,.90+edge,load);
        float thick=smoothstep(.18,.89,load);

        // Valleys of the settled snow flute back into soft rolls; a joint in
        // slate has a short, harder return. These heights perturb *normals* in
        // metres, not pigment or the silhouette. Unresolved cuts lose contrast.
        vec3 face=normalize(cross(dx,dy));
        vec3 rockN=normalize(mix(slope,face*(face.y<0.?-1.:1.),.17));
        rockN=alpineReliefNormal(rockN,2.7*slab.yzw+.95*chip.yzw-1.85*fissure.yzw,resolved);
        vec3 snowN=normalize(vec3(-firn.x,1.05,-firn.y));
        snowN=alpineReliefNormal(snowN,2.6*fall.yzw-(1.7+1.65*cliff)*flute.yzw,resolved);
        float visibility=mix(1.,facies.y,alpineClimate.x);
        vec3 slate=mix(vec3(.145,.158,.177),vec3(.34,.354,.372),clamp(.23+.49*slab.x+.24*chip.x-.30*fissure.x,0.,1.));
        vec3 rockLight=slate*(alpineSky*(.54+.39*rockN.y)*(1.-.16*firn.z-.13*fissure.x*resolved)
          +alpineBeam*(max(0.,dot(rockN,alpineSun))*visibility));
        vec3 powder=mix(vec3(.52,.65,.76),vec3(.94,.955,.97),thick);
        float roundLight=max(0.,(dot(snowN,alpineSun)+.12)/1.12);
        float hollow=flute.x*(.42+.58*cliff)*resolved;
        vec3 snowLight=powder*(alpineSky*(.68+.32*snowN.y)*(1.-.14*firn.z-.10*hollow)
          +alpineBeam*(roundLight*visibility*(1.-.21*hollow)));

        // Haze separates the nearer ribs from the far divide; it increases with
        // the sightline and in the low cirques, not with a painted skyline mask.
        float low=1.-smoothstep(20.,119.,stoneP.y), farAir=smoothstep(245.,990.,length(vViewPosition));
        float mist=.016+.31*farAir+.13*low+.035*alpineClimate.z*farAir
          +alpineClimate.y*(.12+.36*farAir+.08*low);
        vec3 massif=mix(mix(rockLight,snowLight,snow),alpineAir,min(.90,mist));
        // Retain the native grass BRDF, fog and exact overlap at the foot.
        float toe=sin(stoneP.x*.217-stoneP.z*.133+stoneP.y*.093+1.7*sin(stoneP.z*.056));
        float high=smoothstep(.4,37.+5.*toe,facies.z);
        outgoingLight=mix(outgoingLight,massif,high);
        #include <opaque_fragment>`)
      .replace('#include <fog_fragment>',`vec3 summitColor=gl_FragColor.rgb;\n#include <fog_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,summitColor,high);`);
  };
  // Linear-light irradiance: a neutral key on snow, with blue skylight left in
  // the shadow. Overcast softens the relief without changing where snow lies.
  const daySky=new THREE.Vector3(.348,.437,.566), nightSky=new THREE.Vector3(.039,.057,.083);
  const dayBeam=new THREE.Vector3(1.34,1.35,1.36), nightBeam=new THREE.Vector3(.042,.054,.073);
  const dayAir=new THREE.Vector3(.46,.53,.61), nightAir=new THREE.Vector3(.045,.063,.090);
  return {material,update(home:Pick<VillaHomeState,'rain'|'darkness'>){
    const d=Math.max(0,Math.min(1,home.darkness)), r=Math.max(0,Math.min(1,home.rain)), shade=smooth(d);
    sky.value.lerpVectors(daySky,nightSky,shade).multiplyScalar(1-.17*r);
    beam.value.lerpVectors(dayBeam,nightBeam,shade).multiplyScalar(1-.92*r);
    air.value.lerpVectors(dayAir,nightAir,shade).multiplyScalar(1-.22*r);
    climate.value.set(1-.81*r,r,d);
  }};
}

export function addVillaAlpineRange(parent:THREE.Object3D) {
  const root=new THREE.Group(); root.name='alpine-divide'; parent.add(root);
  const field=survey(),finish=rangeMaterial(),meadow=new THREE.Color('#829066');
  // Four immutable sectors share a finish. Adjacent sectors consult the full
  // survey for normals, terrain shadow and snow retention, including their seams.
  for (let left=0;left<nx-1;left+=49) {
    const right=Math.min(nx-1,left+49),width=right-left+1;
    const pos:number[]=[],normals:number[]=[],ground:number[]=[],firn:number[]=[],rgb:number[]=[],ix:number[]=[];
    const vertex=new Int32Array(nz*width).fill(-1);
    const emit=(i:number,j:number)=>{
      const slot=j*width+i-left; if(vertex[slot]!>=0)return vertex[slot]!;
      const x=minX+i*pitch,z=minZ+j*pitch,y=field[j*nx+i]!;
      const lo=Math.max(i-1,0),hi=Math.min(i+1,nx-1),a=Math.max(j-1,0),b=Math.min(j+1,nz-1);
      const dx=(field[j*nx+hi]!-field[j*nx+lo]!)/((hi-lo)*pitch),dz=(field[b*nx+i]!-field[a*nx+i]!)/((b-a)*pitch);
      const inv=1/Math.hypot(dx,1,dz);
      // Look *across* the fall line: positive relief is a catchment between ribs,
      // negative relief an exposed spine. A cold shelf can hold a broad apron;
      // on steep rock only the recessed chutes carry snow far down the face.
      const reach=Math.min(14,x-minX,maxX-x,z-minZ,maxZ-z)/(Math.hypot(dx,dz)||1);
      const sx=-dz*reach,sz=dx*reach;
      const hollow=Math.max(-1,Math.min(1,((sample(field,x+sx,z+sz)+sample(field,x-sx,z-sz))*.5-y)/12));
      const chute=y>40?chuteLoad(x,z):0, driftLine=drift((x+.31*z)/55,(z-.22*x)/47)-.5;
      const cold=smooth((y-53+18*hollow+26*chute+31*driftLine)/52)*smooth((y-40)/24);
      const grip=smooth((inv-.346+.117*hollow+.24*chute+.046*smooth((y-105)/54)+.12*driftLine)/.35);
      // The snowpack spans little rock steps. Measure its grade over a wider
      // footprint for shading only: no vertex moves off the flight triangles.
      const l=Math.max(0,i-2),r=Math.min(nx-1,i+2),t=Math.max(0,j-2),u=Math.min(nz-1,j+2);
      const wideX=(field[j*nx+r]!-field[j*nx+l]!)/((r-l)*pitch),wideZ=(field[u*nx+i]!-field[t*nx+i]!)/((u-t)*pitch);
      firn.push(mix(dx,wideX,.48),mix(dz,wideZ,.48),smooth((hollow+.16)/1.16));
      const k=pos.length/3;pos.push(x,y,z);normals.push(-dx*inv,inv,-dz*inv);
      ground.push(cold*grip,terrainVisibility(field,x,y,z),y-villaRegionalMeadowHeight(x,z));
      villaRegionalGrassColor(x,z,meadow);rgb.push(meadow.r,meadow.g,meadow.b);vertex[slot]=k;return k;
    };
    for(let j=0;j<nz-1;j++)for(let i=left;i<right;i++) {
      const k=j*nx+i; if(Math.max(field[k]!,field[k+1]!,field[k+nx]!,field[k+nx+1]!)<=foot+.003)continue;
      const a=emit(i,j),b=emit(i+1,j),c=emit(i,j+1),d=emit(i+1,j+1);
      if((i+j)%2)ix.push(a,c,b,b,c,d);else ix.push(a,d,b,a,c,d);
    }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3)); g.setAttribute('alpineGround',new THREE.Float32BufferAttribute(ground,3));
    g.setAttribute('alpineFirn',new THREE.Float32BufferAttribute(firn,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));g.setIndex(ix);g.computeBoundingSphere();g.computeBoundingBox();
    const m=new THREE.Mesh(g,finish.material);m.name=`massif-${left}`;m.renderOrder=9200;m.matrixAutoUpdate=false;root.add(m);
  }
  finish.update({darkness:.43,rain:0}); return {root,update:finish.update};
}
