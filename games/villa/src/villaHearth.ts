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
  varying vec3 vEye;`;

const flameVertex = `
    float h = flameRoot.x, index = flameRoot.w, seed = 2.4 * index;
    float pulse = villaFire.x * (91. + mod(index,5.)*13.) + seed;
    float draft = sin(villaFire.x * 43. - 4.2*h);
    float curl = sin(pulse - 8.1*h + draft);
    float lift = sin(pulse + .59*sin(villaFire.x * 37. + seed));
    float flicker = cos(villaFire.x * 163. + seed - 6.6*h);
    transformed.x += h * flameRoot.y * (.49*curl + .27*draft + .14*flicker);
    transformed.y += h * flameRoot.z * (.17*lift + .05*curl + .037*flicker);
    transformed.z += h * flameRoot.y * (.17*cos(pulse-6.4*h) + .087*draft);
    #include <project_vertex>
    vEye = -mvPosition.xyz;
    vFold = normalMatrix * normal;
    vHeat = vec2(1. + .11*curl + .09*flicker, h);`;

const flameFragment = `
    float core = clamp(dot(normalize(vFold), normalize(vEye)),0.,1.);
    float h = vHeat.y;
    float foot = smoothstep(.0,.129,h);
    float fade = 1. - smoothstep(.43,1.,h);
    float density = (.18 + .64*core) * fade * foot;
    outgoingLight *= vHeat.x * vec3(1.,.52+.48*core,.38+.62*core) * (1. + .42 * villaFire.z);
    diffuseColor.a *= density * villaFire.y;
    #include <opaque_fragment>`;

class FlameMaterial extends THREE.MeshBasicMaterial {
  constructor(readonly fire: THREE.IUniform<THREE.Vector4>) {
    super({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    this.onBeforeCompile = shader => {
      shader.uniforms.villaFire = fire;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n' + flameVaryings + '\nattribute vec4 flameRoot;')
        .replace('#include <project_vertex>', flameVertex);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + flameVaryings)
        .replace('#include <opaque_fragment>', flameFragment);
    };
    this.customProgramCacheKey = () => 'villa-hearth-flame-v1';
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
