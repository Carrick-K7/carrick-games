import * as THREE from 'three';
import { rippleNormals } from './villaRiparianMotion.js';
import { GOLF_TREES } from './villaGolfCourse.js';
import { southHeight } from './villaSouth.js';

const sat = (v: number) => Math.max(0, Math.min(v, 1));
const smooth = (v: number) => (v = sat(v), v*v*(3 - 2*v));
function generator(seed: number) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
}
function periodic(stations: number, random: () => number) {
  const field = Float32Array.from({ length: stations**2 }, random);
  return (u: number, v: number) => {
    const x = u*stations, y = v*stations, i = Math.floor(x), j = Math.floor(y);
    const a = smooth(x-i), b = smooth(y-j);
    const row = (k: number) => field[k*stations+i]*(1-a) + field[k*stations+(i+1)%stations]*a;
    return row(j)*(1-b) + row((j+1)%stations)*b;
  };
}
function tile(data: Uint8Array, n: number, name: string) {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.name = name;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Pack individual clippings, grain, root clusters and irrigation patches
 * in a single linear, filtered 256 KiB swatch. Sample at different bearings
 * and periods to keep the close cuts grounded during a long tracking shot. */
function grassTile() {
  const n = 256, pixels = new Uint8Array(n*n*4), random = generator(412032);
  const roots = periodic(28, random), patch = periodic(7, random);
  for (let j=0; j<n; j++) for (let i=0; i<n; i++) {
    const k = (j*n+i)*4;
    pixels[k] = 127;
    pixels[k+1] = random()*255;
    pixels[k+2] = roots(i/n,j/n)*255;
    pixels[k+3] = patch(i/n,j/n)*255;
  }
  for (let i=0; i<n*n; i++) {
    const x = random()*n, y = random()*n, tilt = random()*1.74 - .79;
    const length = 1 + Math.floor(4*random()), value = 255*random();
    for (let j=0; j<length; j++) {
      const k = ((Math.floor(y+j)%n)*n + (Math.floor(x+tilt*j)+n)%n)*4;
      pixels[k] = Math.min(255, value*(.83 + .36*j/length));
    }
  }
  return tile(pixels, n, 'golf/clippings-grain-root-mottle');
}

const cut = `
  vec2 pGrass = vMapUv;
  vec4 blade = texture2D(map, pGrass * .46);
  vec4 bed = texture2D(map, mat2(.89, .46, -.46, .89) * pGrass * .086);
  vec4 reach = texture2D(map, mat2(.96, -.28, .28, .96) * pGrass * .011);
  float swath = smoothstep(-.32, .32, sin(dot(pGrass,vec2(1.16,.86)) + bed.a*.08));
  float lightGrass = .99 + dot(blade - .5, vec4(.78,.33,.33,.13))
    + dot(bed.ba - .5, vec2(.24,.19)) + dot(reach.ba - .5, vec2(.23,.19)) + (swath-.5)*.115;
  diffuseColor.rgb *= vec3(max(.28,lightGrass)) + (bed.a - .5) * vec3(.15, .025, -.08);
`;
const rough = `
  vec2 pGrass = vMapUv;
  vec4 blade = texture2D(map, pGrass * .245);
  vec4 bed = texture2D(map, mat2(.89, .46, -.46, .89) * pGrass * .063);
  vec4 reach = texture2D(map, mat2(.96, -.28, .28, .96) * pGrass * .008);
  float lightGrass = 1.0 + dot(blade - .5, vec4(.87,.35,.39,.19))
    + dot(bed.ba - .5, vec2(.37,.29)) + dot(reach.ba - .5, vec2(.43,.38));
  diffuseColor.rgb *= vec3(max(.24,lightGrass)) + (reach.a-.5) * vec3(.26, .02, -.14);
`;
const sand = `
  vec4 grain = texture2D(map, vMapUv * .4);
  vec4 bed = texture2D(map, vMapUv * .055);
  float across = dot(vMapUv,vec2(118.,-57.)) + 2.8*bed.a + .37*grain.a;
  float furrows = sin(across) * (1.-smoothstep(.7, 3., fwidth(across)));
  diffuseColor.rgb *= 1. + dot(grain.gb - .5, vec2(.53, .14)) + (bed.a-.5)*.17 + .085*furrows;
`;

/** AirportStock and the meadow store vertices in survey coordinates.
 * Keep all three ground finishes in metres, including across sector joins. */
function surface(name: string, map: THREE.Texture, chunk: string) {
  const m = new THREE.MeshStandardMaterial({vertexColors:true, side:THREE.DoubleSide, roughness:.94, map});
  m.name = 'golf/' + name;
  m.customProgramCacheKey = () => 'villa-golf/' + name;
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = position.xz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', chunk);
  };
  return m;
}

function lake() {
  const m = surface('sheltered-water', rippleNormals(true), `
    vec4 creekA = texture2D(map, vMapUv / 4.32);
    vec4 creekB = texture2D(map, mat2(.82,.57,-.57,.82) * vMapUv / 1.93);
    vec2 ripple = (creekA.rb - .5)*1.8 + (creekB.rb - .5)*.86;
    diffuseColor.rgb *= 1. + .49*creekA.a + .16*creekB.a + .52*ripple.x;
  `);
  m.roughness = .24;
  const original = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    original(shader, renderer);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * vec3(ripple.x,1.,ripple.y));')
      .replace('#include <opaque_fragment>', `
        #if NUM_HEMI_LIGHTS > 0
          float glance = 1. - clamp(dot(normal,geometryViewDir),0.,1.);
          float reflection = dot(reflect(-geometryViewDir,normal),hemisphereLights[0].direction);
          vec3 bank = mix(hemisphereLights[0].groundColor*.1, hemisphereLights[0].skyColor*.37, smoothstep(-.10,.29,reflection));
          outgoingLight = mix(outgoingLight,bank,.06 + .67*glance*glance*glance);
        #endif
        #include <opaque_fragment>`);
  };
  return m;
}

export function golfFinishes() {
  const grass = grassTile();
  return { rough:surface('rough',grass,rough), cut:surface('cut',grass,cut),
    sand:surface('raked-sand',grass,sand), water:lake() };
}

/** The estate's shadow cameras only cover the house. On the southern
 * plateau the fixed sun projects towards +X/-Z. One instanced pass lays
 * down the soft trunk, broken canopy and dark contact below every tree. */
export function golfTreeShadows(root: THREE.Object3D) {
  const n=128, texels=new Uint8Array(n*n*4);
  const random=generator(8431), foliage=periodic(17,random), branch=periodic(7,random);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=(i+.5)/n, v=(j+.5)/n, x=u-.15, z=v-.5;
    const light=foliage(u,v), b=branch(u,v), scatter=(light-.5)*.25+(b-.5)*.28;
    const crown=(1-smooth((Math.hypot((x-.49)*3.12,z*2.29)+scatter-.46)/.59))*(.57+.43*light);
    const trunk=(1-smooth((Math.abs(z)-.022)/.048))*smooth(x/.04)*(1-smooth((x-.24)/.19));
    const base=1-smooth(Math.hypot(x*7.5,z*3.9));
    const shade=Math.max(.53*crown,.39*trunk,.74*base);
    const k=(j*n+i)*4;
    texels[k]=texels[k+1]=texels[k+2]=255;
    texels[k+3]=Math.round(shade*255);
  }
  const map=tile(texels,n,'golf/canopy-and-root-shadow');
  map.wrapS=map.wrapT=THREE.ClampToEdgeWrapping;
  const material=new THREE.MeshBasicMaterial({map,color:0x14261e,transparent:true,depthWrite:false});
  const rows=GOLF_TREES.flat(), dummy=new THREE.Object3D();
  const shadows=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),material,rows.length);
  shadows.name='golf/tree-shadows';
  for(const [i,t] of rows.entries()){
    const l=t.height*1.83, offset=l*.35*Math.SQRT1_2;
    dummy.scale.set(l,1,t.crown*2.83);
    dummy.rotation.y=Math.PI/4;
    dummy.position.set(t.x+offset,southHeight(t.x,t.z)-.004,t.z-offset);
    dummy.updateMatrix();
    shadows.setMatrixAt(i,dummy.matrix);
  }
  root.add(shadows);
}
