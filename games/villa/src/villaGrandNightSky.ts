import * as THREE from 'three';
import { riparianSeed } from './villaRiparianGround.js';

/** Celestial directions have no camera translation. The sparse band is
 * fixed in the world, including when the cabin camera rolls or changes seat. */
function stars() {
  const positions: number[] = [], uv: number[] = [], magnitudes: number[] = [], indices: number[] = [];
  const random = riparianSeed(700255), tau = 2 * Math.PI;
  for (let i = 0; i < 1330; i++) {
    const a = tau * random();
    const y = i < 1050 ? .056 + .944 * random() : .28 + .23 * Math.sin(a + 1.1) + .18 * random();
    const r = Math.sqrt(1 - y * y), magnitude = random() ** 4, hue = random();
    const first = positions.length / 3;
    for (const v of [-1, 1]) for (const u of [-1, 1]) {
      positions.push(r * Math.cos(a), y, r * Math.sin(a));
      uv.push(u, v); magnitudes.push(magnitude, hue);
    }
    indices.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aStar', new THREE.Float32BufferAttribute(magnitudes, 2));
  g.setIndex(indices);
  return g;
}

const starVertex = `
  uniform vec4 viewport;
  attribute vec2 aStar;
  varying vec2 vUv;
  varying vec3 vStar;
  void main() {
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
    float px = (1.25 + 1.18 * aStar.x) * clamp(viewport.w / 840., .82, 2.2);
    clip.xy += 2. * px * uv * clip.w / viewport.zw;
    gl_Position = clip.xyww;
    vUv = uv;
    vStar = vec3(aStar, smoothstep(.045, .35, position.y));
  }`;
const starFragment = `
  uniform vec4 sky;
  varying vec2 vUv;
  varying vec3 vStar;
  void main() {
    float r = dot(vUv, vUv);
    float core = exp(-6.6 * r) + .095 * exp(-2.75 * r);
    vec3 c = mix(vec3(.64, .78, 1.), vec3(1., .83, .61), vStar.y);
    gl_FragColor = vec4(c, core * (.27 + .61 * vStar.x) * vStar.z * sky.x);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// Cloud centres, longitudinal half-length, half-depth, loft and bearing.
// Keep the snow saddle visible below the broken northern bank. The southern
// layers are higher above the golf park and the lap of the race circuit.
const banks = [
  [-1120, 310, -215, 392, 137, 36, -.31],
  [-295, 348, -817, 469, 146, 48, .14],
  [912, 328, -1010, 737, 173, 51, -.28],
  [1840, 358, -705, 393, 122, 33, .24],
  [3025, 373, -722, 651, 185, 49, .16],
  [3600, 349, 413, 406, 154, 42, -.37],
  [2320, 331, 1073, 504, 110, 34, -.52],
  [1030, 368, 1860, 729, 145, 47, -.21],
  [-412, 350, 1490, 493, 152, 44, .34],
] as const;

/** Irregular cross sections of thin, three-dimensional banks. Positions
 * remain in world metres, so passing under a bank gives real parallax.
 * The changing section, rim light and optical density soften the contour. */
function cloudGeometry() {
  const positions: number[] = [], density: number[] = [], indices: number[] = [];
  const rows = 32, sides = 12;
  for (const [i, [x, y, z, half, depth, loft, angle]] of banks.entries()) {
    const phase = i * 2.399, dx = Math.cos(angle), dz = Math.sin(angle);
    for (let row = 0; row <= rows; row++) {
      const t = row / rows, u = t * 2 - 1, taper = Math.sin(t * Math.PI) ** .68;
      const width = taper * (.86 + .13 * Math.sin(u * 11 + phase) + .07 * Math.cos(u * 23 + phase));
      const section = positions.length / 3;
      for (let k = 0; k < sides; k++) {
        const a = 2 * Math.PI * k / sides, up = Math.sin(a), side = Math.cos(a);
        const along = half * u, across = depth * (width * side + .24 * Math.sin(u * 5 + phase));
        const bulge = .93 + .18 * Math.sin(u * 16 + 2 * side + phase) + .059 * Math.sin(u * 35 + a * 3);
        const rise = loft * (.14 * Math.sin(6 * u + phase) + up * width * bulge);
        positions.push(x + dx * along - dz * across, y + rise, z + dz * along + dx * across);
        density.push(taper, up * .5 + .5, .5 + .5 * Math.cos(u * 10 + side * 3.1 + phase));
        if (row) {
          const p = section + k, q = section + (k + 1) % sides;
          indices.push(p - sides, p, q, p - sides, q, q - sides);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('aVapour', new THREE.Float32BufferAttribute(density, 3));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

const cloudVertex = `
  uniform vec4 sky;
  attribute vec3 aVapour;
  varying vec3 vVapour;
  varying vec3 vLocal;
  varying float vCoverage;
  void main() {
    vec3 p = position + vec3(sky.w, 0., .24 * sky.w);
    vec3 toward = cameraPosition - p;
    float d = length(toward);
    float edge = abs(dot(normal, normalize(toward)));
    vCoverage = smoothstep(.035, .62, edge) * (1. - smoothstep(1320., 2920., d));
    vLocal = position;
    vVapour = aVapour;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;
const cloudFragment = `
  uniform vec4 sky;
  varying vec3 vVapour;
  varying vec3 vLocal;
  varying float vCoverage;
  float hand(vec2 p) {
    p = fract(p * vec2(.1031, .11369));
    p += dot(p, p.yx + 31.71);
    return fract((p.x + p.y) * p.y);
  }
  float veil(vec2 p) {
    vec2 a = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hand(a), hand(a + vec2(1., 0.)), f.x),
               mix(hand(a + vec2(0., 1.)), hand(a + vec2(1.)), f.x), f.y);
  }
  void main() {
    vec2 p = (vLocal.xz + vLocal.y * vec2(.19, 1.32)) * vec2(.012, .022);
    float mist = .70 * veil(p) + .30 * veil(p * 3.61);
    float soft = smoothstep(.16, .80, mist * .76 + .32 * vVapour.z);
    float weight = smoothstep(.0, .75, vVapour.x) * soft * vCoverage;
    vec3 dusk = mix(vec3(.31, .35, .45), vec3(.98, .66, .43), .89 * vVapour.y + .11 * mist);
    vec3 blue = mix(vec3(.025, .044, .082), vec3(.145, .195, .297), .86 * vVapour.y + .14 * mist);
    gl_FragColor = vec4(mix(dusk, blue, sky.y), weight * sky.z);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function addGrandNightSky(root: THREE.Group, viewport: THREE.Vector4) {
  const sky = new THREE.Vector4();
  const starlight = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthTest: true, depthWrite: false,
    uniforms: { viewport: { value: viewport }, sky: { value: sky } }, vertexShader: starVertex, fragmentShader: starFragment,
  });
  const vapour = new THREE.ShaderMaterial({
    transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { sky: { value: sky } }, vertexShader: cloudVertex, fragmentShader: cloudFragment,
  });
  vapour.forceSinglePass = true;
  const field = new THREE.Mesh(stars(), starlight), clouds = new THREE.Mesh(cloudGeometry(), vapour);
  field.name = 'G700/night/stars'; field.frustumCulled = false; field.renderOrder = -4;
  field.onBeforeRender = renderer => { renderer.getCurrentViewport(viewport); };
  clouds.name = 'G700/night/veils'; clouds.renderOrder = -3;
  root.add(field, clouds);
  return (darkness: number, rain: number, time: number, lift: number) => {
    const night = THREE.MathUtils.smoothstep(darkness, .43, .96);
    sky.set(night * (1 - rain) ** 2, night,
      .37 * THREE.MathUtils.smoothstep(darkness, .07, .42) * (1 - .84 * rain) * (.47 + .53 * lift), 24 * Math.sin(time * .018));
    field.visible = sky.x > .003;
    clouds.visible = sky.z > .005;
  };
}
