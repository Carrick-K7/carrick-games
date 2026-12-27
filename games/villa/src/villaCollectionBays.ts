import * as THREE from 'three';
import { VILLA_GARAGE_ALL_BAYS } from './villaEstateLayout.js';
import { tintVillaLamp } from './villaHouseLightOptics.js';

// Positions of the paired ceiling fittings in villaHomeModel and the inlaid
// tracks below. Both reflections stay in the room as a door or hood swings.
const rail = 1.78;
const reflection = `
if (villaDisplay.z > 0.001) {
  vec3 bayView = normalize(vViewPosition);
  vec3 bayRay = reflect(-bayView, normal) * mat3(viewMatrix);
  vec3 bayPoint = cameraPosition - vViewPosition * mat3(viewMatrix);
  bool bayTop = bayRay.y > 0.;
  float bayHeight = bayTop ? 6.973 - bayPoint.y : bayPoint.y - 0.023;
  vec2 bayHit = bayPoint.xz - villaDisplay.xy + bayRay.xz * max(0.0,bayHeight) / max(abs(bayRay.y),0.055);
  float baySpan = bayTop ? 1.65 : ${rail};
  float bayBlur = (bayTop ? 0.065 : 0.034) + 0.55 * roughness;
  float bayCut = 1.0 - smoothstep(0.024, bayBlur, abs(abs(bayHit.x) - baySpan));
  float bayEnds = 1.0 - smoothstep(bayTop ? 3.18 : 2.76, bayTop ? 3.55 : 3.14, abs(bayHit.y - (bayTop ? 0.0 : 0.18)));
  float bayGrazing = 1.0 - clamp(dot(bayView,normal),0.0,1.0);
  float bayStripe = bayCut * bayEnds * smoothstep(0.055,0.25,abs(bayRay.y));
  float bayUp = max(0.0,dot(normal,viewMatrix[1].xyz));
  outgoingLight += villaDisplayTint * villaDisplay.z * (
    diffuseColor.rgb * (0.035 + 0.11 * bayUp)
    + vec3(bayStripe * (0.30 + 0.80 * bayGrazing * bayGrazing) * (bayTop ? 1.0 : 0.55))
  );
}
`;

/** Finite, view-dependent highlights on the actual clearcoat. This hook
 * composes with the estate sunlight receiver and needs no extra light slots,
 * reflection textures or render passes. Uniforms belong to one paint stock. */
export function reflectVillaBay(paint: THREE.MeshPhysicalMaterial) {
  const display = { value: new THREE.Vector3() }, tint = { value: new THREE.Color() };
  const previous = paint.onBeforeCompile.bind(paint), key = paint.customProgramCacheKey();
  paint.onBeforeCompile = (shader, renderer) => {
    previous(shader, renderer);
    shader.uniforms.villaDisplay = display;
    shader.uniforms.villaDisplayTint = tint;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 villaDisplay;\nuniform vec3 villaDisplayTint;')
      .replace('#include <opaque_fragment>', reflection + '\n#include <opaque_fragment>');
  };
  paint.customProgramCacheKey = () => key + '|villa-display-rails-v1';
  return { position: display.value, color: tint.value, proximity: 0 };
}

type Lamp = ReturnType<typeof reflectVillaBay>;
type Point = [number, number];
type Stock = { xyz: number[]; rgb: number[] };
const brass = new THREE.Color(0xbe9f72), slate = new THREE.Color(0x373c3d), edge = new THREE.Color(0xe2d8b9);
const white = new THREE.Color();
const signature = [0xd1edfb, 0xffce91, 0xffe3bc, 0xffc6ac, 0xbcdedc];

/** Flush metalwork and a shallow light falloff on the stone. The luminous
 * sheet carries per-vertex opacity for the soft edges in one additive draw. */
function dressBay(stock: Stock, light: Stock, bay: Point, index: number) {
  const [cx, cz] = bay;
  const begin = light.xyz.length / 3;
  function line(a: Point, b: Point, width: number, y: number, color: THREE.Color,
                profile?: readonly (readonly [number, number])[]) {
    const dx = b[0] - a[0], dz = b[1] - a[1], r = width / Math.hypot(dx, dz);
    const batch = profile ? light : stock, rows = profile ?? [[-.5, 1], [.5, 1]];
    for (let i = 1; i < rows.length; i++) for (const k of [0, 1, 2, 0, 2, 3]) {
      const [side, alpha] = rows[k < 2 ? i - 1 : i], end = k === 1 || k === 2 ? b : a;
      batch.xyz.push(cx + end[0] + dz * side * r, y, cz + end[1] - dx * side * r);
      batch.rgb.push(color.r, color.g, color.b);
      if (profile) batch.rgb.push(alpha);
    }
  }
  const diffuser = [[-.5, 0], [-.13, .033], [-.034, .15], [-.025, .78],
    [.025, .78], [.034, .15], [.13, .033], [.5, 0]] as const;
  const strip = (a: Point, b: Point, width: number) => {
    line(a, b, width * .124, .020, brass);
    line(a, b, width * .086, .021, slate);
    line(a, b, width, .023, white, diffuser);
  };
  for (const sign of [-1, 1]) {
    const side = rail * sign;
    strip([side, -2.77], [side, 2.68], .66);
    strip([side, 2.76], [1.45 * sign, 3.1], .44);
    strip([1.38 * sign, 3.13], [.59 * sign, 3.13], .44);
    // Three short machined registration marks at the pedestrian end.
    for (let i = 0; i < 3; i++) {
      const x = (1.645 - i * .087) * sign;
      line([x, -2.75], [x - sign * .073, -2.56], .029, .021, brass);
    }
  }
  // Inlaid two-digit maker's plate. Its back edge clears the long truck's
  // nose, its forward edge stays within the stone plinth. Read from +Z.
  line([-.52, 3.13], [.52, 3.13], .426, .020, brass);
  line([-.50, 3.13], [.50, 3.13], .395, .021, slate);
  const digits = [
    [1, 2, 5, 8, 7, 6, 3, 0, 1], [3, 1, 7], [0, 2, 5, 3, 6, 8],
    [0, 2, 8, 6], [0, 3, 5, 2, 8], [2, 0, 3, 5, 8, 6],
  ];
  for (const [offset, digit] of [[-.129, 0], [.129, index + 1]]) {
    const mark = (k: number): Point => [offset + (k % 3 - 1) * .072, 3.13 + (Math.floor(k / 3) - 1) * .125];
    const trace = (a: number, b: number) => {
      line(mark(a), mark(b), .025, .0225, edge);
      line(mark(a), mark(b), .022, .024, white, [[-.5, .52], [.5, .52]]);
    };
    const path = digits[digit];
    for (let i = 1; i < path.length; i++) trace(path[i - 1], path[i]);
    if (digit === 3) trace(3, 5);
    if (digit === 1) trace(6, 8);
  }
  return { begin, end: light.xyz.length / 3 };
}

function batch(parent: THREE.Object3D, data: Stock, lit: boolean) {
  const g = new THREE.BufferGeometry();
  const colors = new THREE.Float32BufferAttribute(data.rgb, lit ? 4 : 3);
  if (lit) colors.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', new THREE.Float32BufferAttribute(data.xyz, 3));
  g.setAttribute('color', colors);
  g.computeVertexNormals();
  const material = lit
    ? new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .49 });
  const mesh = new THREE.Mesh(g, material);
  mesh.name = lit ? 'villa-collection/bay-light' : 'villa-collection/bay-inlays';
  mesh.receiveShadow = !lit;
  parent.add(mesh);
  return { mesh, colors };
}

export function createVillaBays(scene: THREE.Object3D) {
  const stock: Stock = { xyz: [], rgb: [] }, light: Stock = { xyz: [], rgb: [] };
  const bays = VILLA_GARAGE_ALL_BAYS.map(({ x, z }, i) => ({
    x, z, ...dressBay(stock, light, [x, z], i), tint: new THREE.Color(signature[i]),
    lamps: [] as Lamp[], occupancy: 0, focus: 0, brightness: -1, previous: -1, temperature: -1,
  }));
  batch(scene, stock, false);
  const { mesh, colors } = batch(scene, light, true);
  const tone = new THREE.Color();
  let lastTime = NaN;
  return {
    begin() {
      for (const bay of bays) {
        bay.lamps.length = 0;
        bay.occupancy = bay.focus = 0;
      }
    },
    park(lamp: Lamp, pose: { x: number; z: number }, focus: boolean) {
      // A visitor can leave one car in another car's spot. Bind by physical
      // overlap, fading the reflection as the vehicle crosses the threshold.
      lamp.position.z = 0;
      for (const bay of bays) {
        const x = Math.abs(pose.x - bay.x), z = Math.abs(pose.z - bay.z);
        if (x >= 2.44 || z >= 4.82) continue;
        const proximity = (1 - THREE.MathUtils.smoothstep(x, 1.14, 2.44)) *
          (1 - THREE.MathUtils.smoothstep(z, 1.94, 4.82));
        bay.occupancy = Math.max(bay.occupancy, proximity);
        if (focus) bay.focus = proximity;
        bay.lamps.push(lamp);
        lamp.proximity = proximity;
        break;
      }
    },
    illuminate(time: number, power: number, kelvin: number) {
      const level = THREE.MathUtils.clamp(power, 0, 1);
      const dt = time - lastTime;
      const follow = dt > 0 && dt < 1 ? 1 - Math.exp(-dt * 9) : 1;
      lastTime = time;
      const preview = bays.some(b => b.focus > 0);
      mesh.visible = level > .001;
      for (const bay of bays) {
        const target = .13 + bay.occupancy * (preview ? .18 : .56) + bay.focus * .83;
        bay.brightness = THREE.MathUtils.lerp(bay.brightness, target, follow);
        const brightness = Math.round(bay.brightness * level * 255) / 255;
        const temperature = Math.round(kelvin / 10) * 10;
        tintVillaLamp(tone.copy(bay.tint), temperature);
        for (const lamp of bay.lamps) {
          lamp.position.set(bay.x, bay.z, lamp.proximity * brightness);
          lamp.color.copy(tone);
        }
        if (bay.previous === brightness && bay.temperature === temperature) continue;
        bay.previous = brightness;
        bay.temperature = temperature;
        for (let i = bay.begin; i < bay.end; i++) {
          colors.setXYZW(i, tone.r, tone.g, tone.b, brightness * light.rgb[i * 4 + 3]);
        }
        colors.needsUpdate = true;
      }
    },
  };
}
