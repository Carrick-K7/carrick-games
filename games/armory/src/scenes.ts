import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { SceneId } from './manifest.js';

export type Quality = 'high' | 'low';

export interface CameraDefaults {
  theta: number;
  phi: number;
  /** Multiplier on the distance at which the gun fits the viewport. */
  fitScale: number;
  focus: THREE.Vector3;
}

export interface SceneInstance {
  id: SceneId;
  group: THREE.Group;
  /** Which prefiltered surround this preset is lit by. */
  environment: 'room' | 'studio';
  /** World height of the floor the spent cases bounce on. */
  floorY: number;
  camera: CameraDefaults;
  /** Background gradient, drawn by the renderer as a screen-space texture. */
  background: THREE.Texture;
  environmentIntensity: number;
  /** Tone-mapping exposure this preset was balanced for. */
  exposure: number;
  dispose(): void;
}

/**
 * One studio softbox, placed the way the model project's hero render places it: offsets
 * from the aim point in the camera's own frame (towards the wall, image right, up), a
 * rectangle size in metres and a radiant power in watts.
 */
export interface Softbox {
  at: readonly [number, number, number];
  size: readonly [number, number];
  power: number;
  color: readonly [number, number, number];
}

/** The four softboxes of `ak47_hero4k.py`, unchanged. */
export const STUDIO_SOFTBOXES: readonly Softbox[] = [
  { at: [-0.9, -1.9, 1.5], size: [1.2, 0.9], power: 300, color: [1.0, 0.94, 0.86] },
  { at: [1.4, 0.6, 1.1], size: [2.4, 0.4], power: 260, color: [0.78, 0.89, 1.0] },
  { at: [1.2, -1.5, 0.9], size: [1.8, 0.35], power: 120, color: [0.8, 0.9, 1.0] },
  { at: [-1.5, 2.0, 0.6], size: [2.5, 2.5], power: 12, color: [0.84, 0.91, 1.0] },
];

/** One softbox in world space: where it stands, how large it is and how bright it shines. */
export interface Panel {
  position: THREE.Vector3;
  size: readonly [number, number];
  radiance: number;
  color: readonly [number, number, number];
}

/** The point the hero render aims its camera and its softboxes at. */
export const AIM = new THREE.Vector3(0.2, -0.05, 0);

/**
 * The studio rig in world space. A Cycles area light of `power` watts over area `A` shines
 * with radiance `power / (pi * A)` — measured against a Cycles render of this rig — and the
 * stage bakes these panels into the studio surround, so the rifle reflects the same
 * softboxes the reference render shows.
 */
export function studioPanels(): Panel[] {
  const { theta, phi } = CONFIGS.studio.camera;
  const towards = new THREE.Vector3(Math.sin(phi) * Math.sin(theta), 0, Math.sin(phi) * Math.cos(theta)).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  // Image right of a camera that looks back along -towards; the hero render's own basis.
  const right = new THREE.Vector3().crossVectors(up, towards).normalize();
  return STUDIO_SOFTBOXES.map(spec => ({
    position: AIM.clone()
      .addScaledVector(towards, -spec.at[0])
      .addScaledVector(right, spec.at[1])
      .addScaledVector(up, spec.at[2]),
    size: spec.size,
    radiance: spec.power / (Math.PI * spec.size[0] * spec.size[1]),
    color: spec.color,
  }));
}

interface LightSpec {
  color: number;
  intensity: number;
  at: readonly [number, number, number];
}

interface SceneConfig {
  top: string;
  bottom: string;
  floorY: number;
  floorColor: number;
  floorRoughness: number;
  /** How much of the floor's dielectric reflection is kept; the studio floor is matte. */
  floorSpecular: number;
  /** Which prefiltered surround the stage hands to the renderer. */
  environment: 'room' | 'studio';
  environmentIntensity: number;
  exposure: number;
  /** Direct lights of the preset, the first one casting the shadow; the studio has none. */
  lights: readonly LightSpec[] | null;
  hemi: number;
  camera: { theta: number; phi: number; fitScale: number };
}

const CONFIGS: Record<SceneId, SceneConfig> = {
  studio: {
    top: '#0d0f12',
    bottom: '#050607',
    floorY: -0.45,
    floorColor: 0x1b1c1e,
    floorRoughness: 0.32,
    floorSpecular: 0.25,
    environment: 'studio',
    environmentIntensity: 1,
    exposure: 1,
    lights: null,
    hemi: 0,
    // The hero render's own camera: azimuth 48 deg, elevation 4 deg. The softbox rig is
    // placed from this basis, so the picture matches the reference render.
    camera: { theta: 0.733, phi: 1.5, fitScale: 1.22 },
  },
  bench: {
    top: '#2a2420',
    bottom: '#141110',
    floorY: -0.3,
    floorColor: 0x6b4a2f,
    floorRoughness: 0.62,
    floorSpecular: 0.22,
    environment: 'room',
    environmentIntensity: 0.9,
    exposure: 1.4,
    lights: [
      { color: 0xfff1dc, intensity: 2.4, at: [1.2, 2.4, 1.6] },
      { color: 0xffd9a8, intensity: 0.9, at: [-1.6, 1.2, -1.8] },
    ],
    hemi: 0.4,
    camera: { theta: 0.28, phi: 1.3, fitScale: 1.2 },
  },
  range: {
    top: '#31404a',
    bottom: '#161b1e',
    floorY: -1.35,
    floorColor: 0x2b2f2c,
    floorRoughness: 0.95,
    floorSpecular: 0.22,
    environment: 'room',
    environmentIntensity: 0.85,
    exposure: 1.4,
    lights: [
      { color: 0xf2f6ff, intensity: 2.0, at: [-1.5, 3.2, 2.2] },
      { color: 0xbfd4ff, intensity: 0.8, at: [-1.6, 1.2, -1.8] },
    ],
    hemi: 0.55,
    camera: { theta: -1.15, phi: 1.36, fitScale: 1.55 },
  },
};

/**
 * The studio floor's reflection: the mirrored gun only (the pass clears to transparent),
 * blurred by a mip bias that stands in for the floor's roughness, weighted by Fresnel and
 * fading with height above the floor, so the floor reads as polished rather than as chrome.
 */
const FLOOR_MIRROR = {
  name: 'ArmoryFloorMirror',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    contact: { value: null },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    uniform vec3 contact;
    varying vec4 vUv;
    varying vec3 vWorld;
    varying float vBelow;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
      // How far below the gun's contact point this fragment sits on screen: the higher a
      // part stands above the floor, the lower its reflection lands.
      vec4 at = projectionMatrix * viewMatrix * vec4(contact, 1.0);
      vBelow = gl_Position.y / gl_Position.w - at.y / at.w;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */`
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    varying vec4 vUv;
    varying vec3 vWorld;
    varying float vBelow;
    #include <common>
    #include <logdepthbuf_pars_fragment>
    void main() {
      #include <logdepthbuf_fragment>
      vec4 base = texture2D(tDiffuse, vUv.xy / vUv.w, 2.0);
      float grazing = 1.0 - max(normalize(cameraPosition - vWorld).y, 0.0);
      float fade = exp(-max(vBelow, 0.0) * 3.2);
      gl_FragColor = vec4(base.rgb * color, base.a * (0.06 + 0.6 * pow(grazing, 4.0)) * fade);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export function gradientTexture(top: string, bottom: string): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context not available for the scene background');
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 4, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function blobShadowTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context not available for the contact shadow');
  const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(0,0,0,0.55)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Build one scene preset in code. The gun itself stays at the origin; every preset is
 * built around it, so switching scenes never moves or rebuilds the model.
 */
export interface SceneBuildOptions {
  quality: Quality;
  shadows: boolean;
  gunBox: THREE.Box3 | null;
  /** Bench only: where each cradle holds the gun, measured from the mounted model. */
  supports?: readonly { x: number; top: number }[];
}

export function buildScene(id: SceneId, options: SceneBuildOptions): SceneInstance {
  const config = CONFIGS[id];
  const group = new THREE.Group();
  group.name = `scene-${id}`;
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(value: T): T => { owned.push(value); return value; };

  const background = own(gradientTexture(config.top, config.bottom));
  // The hero render stands the rifle on its backdrop, so the studio floor is the model's
  // own lowest point; the bench keeps its fixed top and cradles.
  const floorY = id === 'studio' && options.gunBox ? options.gunBox.min.y : config.floorY;

  const lights = config.lights;
  const key = lights
    ? new THREE.DirectionalLight(lights[0].color, lights[0].intensity)
    : new THREE.DirectionalLight(0xffffff, 0.06);
  if (lights) key.position.set(...lights[0].at);
  // The surround carries the studio softboxes, so this nearly invisible light exists only
  // to cast the contact shadow from the key softbox's direction.
  else key.position.copy(studioPanels()[0].position);
  key.target.position.copy(AIM);
  group.add(key, key.target);
  for (const spec of lights?.slice(1) ?? []) {
    const light = new THREE.DirectionalLight(spec.color, spec.intensity);
    light.position.set(...spec.at);
    light.target.position.copy(AIM);
    group.add(light, light.target);
  }
  if (config.hemi) group.add(new THREE.HemisphereLight(0xffffff, 0x202428, config.hemi));

  if (options.shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 8;
    key.shadow.camera.left = -1.6;
    key.shadow.camera.right = 1.6;
    key.shadow.camera.top = 1.2;
    key.shadow.camera.bottom = -1.2;
    key.shadow.bias = -0.0006;
    // A softbox casts a soft edge; the studio's stand-in light is widened to match.
    key.shadow.radius = lights ? 4 : 6;
    own(key.shadow);
  }

  if (id === 'range') {
    const floor = new THREE.Mesh(
      own(new THREE.PlaneGeometry(40, 14)),
      own(new THREE.MeshStandardMaterial({ color: config.floorColor, roughness: config.floorRoughness, metalness: 0 })),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(8, config.floorY, 0);
    floor.receiveShadow = true;
    group.add(floor);
    const wallMaterial = own(new THREE.MeshStandardMaterial({ color: 0x3a3f3c, roughness: 0.95, metalness: 0 }));
    const wall = new THREE.Mesh(own(new THREE.BoxGeometry(0.4, 4, 14)), wallMaterial);
    wall.position.set(19, config.floorY + 2, 0);
    group.add(wall);
    for (const side of [-1, 1]) {
      const berm = new THREE.Mesh(own(new THREE.BoxGeometry(40, 1.4, 0.8)), wallMaterial);
      berm.position.set(8, config.floorY + 0.7, side * 6.2);
      group.add(berm);
    }
  } else {
    const floor = new THREE.Mesh(
      own(new THREE.CircleGeometry(id === 'bench' ? 1.6 : 5, 64)),
      own(new THREE.MeshPhysicalMaterial({
        color: config.floorColor,
        roughness: config.floorRoughness,
        metalness: 0,
        specularIntensity: config.floorSpecular,
      })),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(id === 'bench' ? 0.2 : 0, floorY, 0);
    floor.receiveShadow = Boolean(lights);
    group.add(floor);
    if (!lights && options.shadows) {
      // The floor itself is lit by the surround; the shadow arrives as a separate
      // shadow-only sheet, so the key's stand-in light can stay almost dark.
      const shadow = new THREE.Mesh(
        own(new THREE.CircleGeometry(id === 'bench' ? 1.6 : 5, 64)),
        own(new THREE.ShadowMaterial({ opacity: 0.62 })),
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(id === 'bench' ? 0.2 : 0, floorY + 0.002, 0);
      shadow.receiveShadow = true;
      group.add(shadow);
    }
    if (id === 'studio' && options.quality === 'high') {
      const mirror = own(new Reflector(floor.geometry, {
        color: 0xffffff, textureWidth: 1024, textureHeight: 1024, multisample: 0, shader: FLOOR_MIRROR,
      }));
      const material = mirror.material as THREE.ShaderMaterial;
      const target = mirror.getRenderTarget();
      target.texture.generateMipmaps = true;
      target.texture.minFilter = THREE.LinearMipmapLinearFilter;
      material.uniforms.contact.value = new THREE.Vector3((options.gunBox?.min.x ?? 0) * 0.5 + (options.gunBox?.max.x ?? 0) * 0.5, floorY, 0);
      material.transparent = true;
      material.depthWrite = false;
      mirror.renderOrder = 1;
      mirror.rotation.x = -Math.PI / 2;
      // Above the shadow sheet, which writes depth and would otherwise hide the mirror.
      mirror.position.set(0, floorY + 0.003, 0);
      // The mirror pass draws the gun alone: no backdrop, and a transparent clear.
      const render = mirror.onBeforeRender;
      mirror.onBeforeRender = (renderer, scene, camera, geometry, group, material) => {
        const background = scene.background;
        const alpha = renderer.getClearAlpha();
        scene.background = null;
        renderer.setClearAlpha(0);
        render.call(mirror, renderer, scene, camera, geometry, group, material);
        scene.background = background;
        renderer.setClearAlpha(alpha);
      };
      group.add(mirror);
    }

    if (id === 'bench') {
      // Two cradles under the stock and the fore-end, each at the gun's own underside
      // height at that station, so the rifle visibly rests on something without the
      // magazine or the trigger guard sinking into a post.
      const standMaterial = own(new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.55, metalness: 0.4 }));
      const supports = options.supports?.length ? options.supports : [{ x: 0, top: -0.08 }, { x: 0.4, top: -0.08 }];
      for (const support of supports) {
        const postHeight = Math.max(0.02, support.top - 0.016 - floorY);
        const post = new THREE.Mesh(own(new THREE.BoxGeometry(0.045, postHeight, 0.09)), standMaterial);
        post.position.set(support.x, floorY + postHeight / 2, 0);
        post.castShadow = true;
        group.add(post);
        const cradle = new THREE.Mesh(own(new THREE.BoxGeometry(0.075, 0.018, 0.16)), standMaterial);
        cradle.position.set(support.x, support.top - 0.007, 0);
        cradle.castShadow = true;
        group.add(cradle);
      }
    }

    if (!options.shadows) {
      const shadow = new THREE.Mesh(
        own(new THREE.PlaneGeometry(1, 1)),
        own(new THREE.MeshBasicMaterial({
          map: own(blobShadowTexture()), transparent: true, depthWrite: false, toneMapped: false,
        })),
      );
      shadow.rotation.x = -Math.PI / 2;
      const box = options.gunBox;
      const length = box ? box.max.x - box.min.x : 1;
      const centre = box ? (box.max.x + box.min.x) / 2 : 0.2;
      shadow.scale.set(length * 1.15, 0.42, 1);
      shadow.position.set(centre, floorY + 0.004, 0);
      group.add(shadow);
    }
  }

  const focus = options.gunBox
    ? new THREE.Vector3((options.gunBox.min.x + options.gunBox.max.x) / 2, (options.gunBox.min.y + options.gunBox.max.y) / 2, 0)
    : new THREE.Vector3(0.2, -0.05, 0);

  return {
    id,
    group,
    environment: config.environment,
    floorY,
    camera: { ...config.camera, focus },
    background,
    environmentIntensity: config.environmentIntensity,
    exposure: config.exposure,
    dispose() {
      for (const value of owned) value.dispose();
      group.removeFromParent();
    },
  };
}
