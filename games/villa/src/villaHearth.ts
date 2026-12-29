import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HEARTH_FLAMES, flameTongue } from './villaInteriorHearth.js';
import { sample01 } from './villaWeatheredFinish.js';
import { bindHearthSurfaces } from './villaHearthSurface.js';

function plumes(rootsOnLog: readonly number[]) {
  const sections = rootsOnLog.map(i => {
    const [x,y,z,w,h] = HEARTH_FLAMES[i];
    const part = flameTongue(i), p = part.getAttribute('position');
    const roots: number[] = [];
    for (let j = 0; j < p.count; j++) roots.push(Math.max(0, p.getY(j)), w, h, i);
    part.setAttribute('flameRoot', new THREE.Float32BufferAttribute(roots, 4));
    // Coordinates before scaling follow the moving section rather than the screen.
    const flow=new Float32Array(p.count*2);
    for(let j=0;j<p.count;j++){flow[j*2]=p.getX(j);flow[j*2+1]=p.getZ(j);}
    part.setAttribute('flameFlow',new THREE.BufferAttribute(flow,2));
    part.scale(w, h, w * .76).translate(x,y,z);
    return part;
  });
  const g = mergeGeometries(sections);
  for (const part of sections) part.dispose();
  // Conservative travel bounds include the shader's lateral and upward curl.
  g.computeBoundingSphere();
  g.boundingSphere!.radius += .25;
  return g;
}

const flameVaryings = `
  uniform vec4 villaFire;
  varying vec2 vHeat;
  varying vec3 vFold;
  varying vec3 vEye;
  varying vec3 vFlow;`;

const flameVertex = `
    float h = flameRoot.x, index = flameRoot.w, seed = 2.4 * index;
    // The near-log boundary stays attached. A column narrows while
    // climbing, and a faster shear travels through it from the base.
    float t = villaFire.x;
    float gust = sin(t*19.-2.2*h) + .32*sin(67.*t-5.6*h);
    float churn = sin(37.*t+seed-3.1*h+.45*gust);
    float front = (139.+mod(index,7.)*11.)*t - 10.1*h + seed;
    float billow = sin(front+.83*churn+.52*gust);
    float lift = sin((91.+mod(index,5.)*13.)*t+seed+.93*churn);
    float flicker = cos(t*251.+seed-15.6*h+.55*gust);
    float pinch = (.20*billow+.09*flicker-.108*lift)*smoothstep(.01,.23,h);
    vec2 wisp = vec2(.43*churn+.35*gust+.18*billow, .24*cos(front)+.21*churn);
    // Brief horizontal flare along the grain, then a slender jet. The low
    // mantle shares the fuel's position even when the hot crest detaches.
    float low = smoothstep(.0,.165,h)*(1.-smoothstep(.24,.72,h));
    float flare = low*(.365+.181*churn+.192*billow) - .128*h;
    transformed.xz += flameRoot.y*(wisp*h+pinch*flameFlow);
    transformed.x += flameRoot.y*flare*(flameFlow.x+.42*billow);
    transformed.y += h * flameRoot.z * (.245*lift+.080*churn+.036*gust+
      .154*flameFlow.x*billow-.103*flameFlow.y*flicker);
    #include <project_vertex>
    vEye = -mvPosition.xyz;
    vFold = normalMatrix * normal;
    vFlow = vec3(flameFlow,seed);
    vHeat = vec2(1.+.17*billow+.09*flicker,h);`;

const flameNoise = `// Object-space value noise. The advected coordinate advances by an integral
// number of cells in one clock revolution, including the last two corners.
float plumeRand(vec3 k) {
  vec3 a=fract(k*vec3(.11317,.10931,.13787));
  a+=dot(a,a.yzx+29.83);
  return fract((a.x+a.y)*a.z);
}
float plumeCell(vec3 p,float span) {
  vec3 h=floor(p), d=fract(p);
  d=d*d*(3.-2.*d);
  vec3 a=vec3(h.xy,mod(h.z,span));
  vec3 b=vec3(h.xy,mod(h.z+1.,span));
  vec3 u=vec3(1.,0.,0.),v=u.yxz;
  vec4 low=vec4(plumeRand(a),plumeRand(a+u),plumeRand(a+v),plumeRand(a+u+v));
  vec4 high=vec4(plumeRand(b),plumeRand(b+u),plumeRand(b+v),plumeRand(b+u+v));
  vec4 s=mix(low,high,d.z);
  vec2 r=mix(s.xz,s.yw,d.x);
  return 2.*mix(r.x,r.y,d.y)-1.;
}`;

const flameFragment = `
    float core=clamp(dot(normalize(vFold),normalize(vEye)),0.,1.);
    float h=vHeat.y, seed=vFlow.z, t=villaFire.x;
    float clock=t*.15915494309;
    vec2 gas=vec2(vFlow.x+.37*vFlow.y,vFlow.y-.27*vFlow.x);
    float roll=sin(9.*h-t*87.+seed+.86*gas.x);
    float twist=cos(13.*h-t*127.+seed+gas.y+roll);
    vec2 jet=gas+vec2(.155*roll,.149*twist)*(.4+.6*h);
    float large=plumeCell(vec3(1.76*jet+seed,3.33*h-321.*clock),321.);
    float mid=plumeCell(vec3(3.84*jet+seed*1.79,5.25*h-473.*clock+.64*large),473.);
    float thin=plumeCell(vec3(7.34*jet+seed*2.35,10.3*h-738.*clock+.38*mid),738.);
    float curl=.75*large+.43*mid+.18*thin;
    float envelope=.72+.165*sin(seed+37.*t+1.1*roll)+.067*twist;
    float vein=sin(4.1*gas.x+1.15*large+1.28*roll+seed+2.51*gas.y);
    float burn=.48*core+(.57+.42*h)*curl+envelope-1.49*h-.18+.242*vein;
    float fuel=smoothstep(.0,.163,h);
    float edge=smoothstep(.02,.85,core);
    float plume=smoothstep(-.13,.167,burn);
    float rim=1.-smoothstep(.016,.13,abs(burn-.023));
    float veil=smoothstep(-.41,.45,burn+.25*mid);
    float fade=1.-smoothstep(.74,1.,h);
    float density=edge*fuel*fade*(plume*(.55+.24*curl)+.245*rim+.107*veil);
    float inner=smoothstep(.12,.74,burn+.13*mid);
    outgoingLight*=vHeat.x*vec3(1.,.38+.54*inner,.23+.59*inner)*(1.+.23*villaFire.z);
    outgoingLight+=vec3(.037,.06,.137)*(1.-smoothstep(.063,.248,h));
    float breath=smoothstep(.0,.82,.73+.34*roll+.47*large+.16*cos(seed+29.*t));
    diffuseColor.a*=clamp(density,0.,.91)*villaFire.y*(.24+.84*breath);
    #include <opaque_fragment>`;

class FlameMaterial extends THREE.MeshBasicMaterial {
  constructor(readonly fire: THREE.IUniform<THREE.Vector4>) {
    super({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    this.onBeforeCompile = shader => {
      shader.uniforms.villaFire = fire;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n' + flameVaryings + '\nattribute vec4 flameRoot; attribute vec2 flameFlow;')
        .replace('#include <project_vertex>', flameVertex);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + flameVaryings + '\n' + flameNoise)
        .replace('#include <opaque_fragment>', flameFragment);
    };
    this.customProgramCacheKey = () => 'villa-hearth-flame-v3';
  }
}

export function bindVillaHearthReflection(scene: THREE.Scene) {
  const flame = scene.getObjectByName('fireplace/flames');
  if (flame instanceof THREE.Mesh && flame.material instanceof FlameMaterial) bindHearthSurfaces(scene, flame.material.fire);
}

function cinders() {
  const shards = HEARTH_FLAMES.map(([x, y, z], i) => {
    const radius = .0015 + .0025 * sample01(i, 51);
    const g = new THREE.OctahedronGeometry(1);
    g.scale(radius, radius * (2.1 + 2.2*sample01(i, 33)), radius);
    g.translate(x, y + .042, z);
    const path: number[] = [];
    for (let k = 0; k < g.getAttribute('position').count; k++) {
      path.push(sample01(i,90), 31 + Math.floor(sample01(i,85)*31), .39 + .265*sample01(i,23), i);
    }
    g.setAttribute('sparkPath', new THREE.Float32BufferAttribute(path,4));
    return g;
  });
  const g = mergeGeometries(shards);
  for (const part of shards) part.dispose();
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.82,.4), .94);
  return g;
}

const sparkVertex = `
  uniform vec4 villaFire;
  attribute vec4 sparkPath;
  varying float vLife;
  void main(){
    float cycle = fract(villaFire.x * .1591549431 * sparkPath.y + sparkPath.x);
    float t = min(1., cycle / .229);
    float turn = sparkPath.w + 7.1*t;
    vec3 p = position;
    p.x += t * (.062*sin(turn) + .053*cos(villaFire.x * 47. + sparkPath.w));
    p.y += sparkPath.z * (1.34*t - .34*t*t);
    p.z += .048*t * cos(turn);
    vLife = smoothstep(0.,.12,t) * (1. - smoothstep(.26,1.,t));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
  }`;

const sparkFragment = `
  uniform vec4 villaFire;
  varying float vLife;
  void main(){
    gl_FragColor = vec4(2., .075 + .48*vLife,.026, vLife*villaFire.y);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** One batch per log and the existing short-range bulb. Sparks, log heat,
 * reflected light and flames all read one bounded phase from game time. */
export function createVillaHearth(parent: THREE.Object3D, x: number) {
  const fire = { value: new THREE.Vector4(0, 0, 0, x) };
  const make = (name: string, geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.x = x;
    parent.add(mesh);
    return mesh;
  };
  const flame = new FlameMaterial(fire);
  const batches = [
    make('fireplace/flames', plumes([0,2,5]), flame),
    make('fireplace/front-flames', plumes([1,4,6,8,9,11]), flame),
    make('fireplace/crown-flames', plumes([3,7,10]), flame),
    make('fireplace/sparks', cinders(), new THREE.ShaderMaterial({
      uniforms: { villaFire: fire }, vertexShader: sparkVertex, fragmentShader: sparkFragment,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    })),
  ];
  const light = new THREE.PointLight('#ffae62', 0, 5.9, 2);
  light.name = 'fireplace/light';
  parent.add(light);

  function update(time: number, lit: boolean, night: number) {
    const phase = (Number.isFinite(time) ? Math.max(0,time) % 120 : 0) * (Math.PI / 60);
    const darkness = Number.isFinite(night) ? THREE.MathUtils.clamp(night, 0, 1) : 0;
    const swell = Math.sin(phase * 43);
    const pulse = lit ? .946 + swell*.045 + Math.sin(phase*91)*.041 + Math.cos(phase*163)*.029 : 0;
    for (const mesh of batches) mesh.visible = lit;
    fire.value.set(phase, pulse, darkness, x);
    light.position.set(x + .036*swell, .69 + .017*Math.sin(phase*91), .62 + .009*Math.sin(phase*63));
    light.color.setRGB(1, .41 + .29*(pulse-.93), .111 + .075*(pulse-.93));
    light.intensity = (1.8 + darkness*5.9) * pulse;
  }
  update(0, true, 0);
  return { update };
}
