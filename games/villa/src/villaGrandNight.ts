import * as THREE from 'three';
import { villaTerrainGroundHeight } from './villaEstateLayout.js';
import type { VillaFlightState } from './villaFlight.js';
import { grandNightSurvey, type GrandLightSet } from './villaGrandNightLayout.js';
import { addGrandNightSky } from './villaGrandNightSky.js';
import { villaPathCircuit } from './villaPathLights.js';
import { southHeight } from './villaSouth.js';

const smooth = THREE.MathUtils.smoothstep;
const level = (v: number) => Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;

/** Each fixture has a soft pool ON the road and a much smaller optical core
 * at its real position. Keeping the minimum core size in device pixels
 * prevents a distant string of runway lights from blinking between pixels. */
function lampGeometry({ area, lamps }: GrandLightSet) {
  const positions: number[] = [], coords: number[] = [], optics: number[] = [], ink: number[] = [], indices: number[] = [];
  const tint = new THREE.Color(), field = area === 'runway' ? 2 : area === 'garden' ? 1 : 0;
  const slope = area === 'garden' || area === 'drive' ? villaTerrainGroundHeight :
    area === 'nordschleife' || area === 'avenue' || area === 'shanghai' ? southHeight : null;
  for (const light of lamps) {
    const { x, z, spread, heading, bed, y } = light, dx = Math.sin(heading), dz = Math.cos(heading);
    const ground = slope?.(x, z) ?? 0;
    tint.setHex(light.color);
    for (let lens = 0; lens <= 1; lens++) {
      const start = positions.length / 3;
      for (const v of [-1, 1]) for (const u of [-1, 1]) {
        if (lens) positions.push(x, y, z);
        else {
          const along = spread * u + (light.throw ?? 0), across = (light.across ?? spread * .63) * v;
          const px = x + dx * along - dz * across, pz = z + dz * along + dx * across;
          const rise = slope ? slope(px, pz) - ground : 0;
          positions.push(px, bed + .028 + rise, pz);
        }
        coords.push(u, v);
        ink.push(tint.r, tint.g, tint.b);
        optics.push(light.power, lens, light.face ?? 0, field);
      }
      indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(coords, 2));
  g.setAttribute('aOptic', new THREE.Float32BufferAttribute(optics, 4));
  g.setAttribute('aTint', new THREE.Float32BufferAttribute(ink, 3));
  g.setIndex(indices);
  g.computeBoundingSphere();
  return g;
}

const lampVertex = `
  uniform vec4 climate;  // brightness, rain, sight distance, garden circuit
  uniform vec4 viewport;
  attribute vec4 aOptic;
  attribute vec3 aTint;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec2 vLamp;
  void main() {
    vec4 eye = modelViewMatrix * vec4(position, 1.);
    float d = length(eye.xyz);
    float lens = aOptic.y;
    float reach = aOptic.w > 1.5 ? max(climate.z, 1440. - 910. * climate.y) : climate.z;
    float signal = 1. - smoothstep(.21 * reach, reach, d);
    signal *= smoothstep(2., 6., d) * climate.x * aOptic.x;
    if (aOptic.w > .5 && aOptic.w < 1.5) signal *= climate.w;
    if (lens > .5) {
      float pixel = max(0.00001, -2. * eye.z / (viewport.w * projectionMatrix[1][1]));
      float radius = clamp(.49 / pixel, 4.35, 18.) * pixel;
      eye.xy += uv * radius;
    } else {
      signal *= 1. - smoothstep(125., 630., d);
    }
    vUv = uv;
    vColor = aTint;
    if (abs(aOptic.z) > .5) {
      float arrival = smoothstep(-5., 5., (cameraPosition.x - position.x) * aOptic.z);
      vColor = mix(vec3(1., .036, .012), aTint, arrival);
    }
    vLamp = vec2(lens, signal);
    gl_Position = projectionMatrix * eye;
  }`;
const lampFragment = `
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec2 vLamp;
  void main() {
    float d2 = dot(vUv, vUv);
    if (d2 >= 1. || vLamp.y <= .001) discard;
    float pool = .29 * pow(1. - d2, 2.6);
    float core = .20 * exp(-5.8 * d2) + 1.18 * exp(-34. * d2);
    float a = mix(pool, core, vLamp.x) * vLamp.y;
    gl_FragColor = vec4(vColor, min(.96, a));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function build(scene: THREE.Scene) {
  const root = new THREE.Group();
  root.name = 'G700/night-flight';
  // Transparent geometry sorts before the aircraft glazing. All exterior
  // surfaces respect opaque cabin, blind, terrain and wing depth.
  root.renderOrder = -8;
  const climate = new THREE.Vector4(), viewport = new THREE.Vector4(0, 0, 1280, 800);
  const material = new THREE.ShaderMaterial({
    vertexShader: lampVertex, fragmentShader: lampFragment, uniforms: { climate: { value: climate }, viewport: { value: viewport } },
    blending: THREE.AdditiveBlending, transparent: true, side: THREE.DoubleSide, depthTest: true, depthWrite: false,
  });
  material.forceSinglePass = true;
  material.name = 'G700/surveyed-lanterns';
  const measure = (renderer: THREE.WebGLRenderer) => { renderer.getCurrentViewport(viewport); };
  const sectors = grandNightSurvey().map(set => {
    const mesh = new THREE.Mesh(lampGeometry(set), material);
    mesh.name = 'G700/night/' + set.area;
    mesh.onBeforeRender = measure;
    root.add(mesh);
    return { mesh, area: set.area, bound: mesh.geometry.boundingSphere! };
  });
  const sky = addGrandNightSky(root, viewport);
  scene.add(root);
  return {
    root,
    update(flight: VillaFlightState, darkness: number, rain: number, time: number, garden: number) {
      const lift = smooth(flight.y, 5, 78);
      const range = (365 + 1920 * lift) * (1 - .72 * rain);
      const guide = Math.max(range, 1440 - 910 * rain);
      climate.set(smooth(darkness, .07, .62), rain, range, garden * villaPathCircuit(darkness));
      for (const { mesh, area, bound } of sectors) {
        const dx = flight.x - bound.center.x, dz = flight.z - bound.center.z;
        const reach = bound.radius + (area === 'runway' ? guide : range) + 24;
        mesh.visible = (area !== 'garden' || garden > .001) && dx * dx + dz * dz < reach * reach;
      }
      sky(darkness, rain, time, lift);
    },
  };
}

/** No scene allocation, timer or draw cost on the ground at the house. The
 * scene owns all the eventual geometries/materials and its standard disposal
 * pass releases them. Security views and other aircraft do not opt in. */
export function createGrandNight(scene: THREE.Scene) {
  let display: ReturnType<typeof build> | undefined;
  return (flight: VillaFlightState, active: boolean, darkness: number, rain: number, time: number, garden = 1) => {
    const dusk = level(darkness);
    if (!active || flight.aircraft !== 'g700' || dusk <= .07 || !Number.isFinite(flight.x + flight.y + flight.z)) {
      if (display) display.root.visible = false;
      return;
    }
    display ??= build(scene);
    display.root.visible = true;
    display.update(flight, dusk, level(rain), Number.isFinite(time) ? time : 0, level(garden));
  };
}
