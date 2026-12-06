import * as THREE from 'three';

/**
 * 0.4.2 B11: the K8 light state machine.
 *
 * The 0.4.1 bus only had static emissive lamp boxes: the turn signals and tail
 * lamps were lit all the time and nothing reacted to driving. This module turns
 * the same geometry into three real states, with the numbers pinned so the
 * render path, diagnostics and tests all agree:
 *
 * - position lamps: always on, dim (the tail lamp's resting state);
 * - brake lamp: bright when the brake pedal is applied, back to position level
 *   when released;
 * - turn signals: the front and rear amber lamp on the pressed side blinks at
 *   1.5 Hz with a 50% duty cycle, and stays dark when no direction is held.
 *
 * 1.5 Hz / 50% is the usual bus flasher cadence (推定, same family as the
 * 24 V flasher relays used on city buses); tolerance is ±0.3 Hz in the spec.
 */
export const TURN_SIGNAL_HZ = 1.5;
export const TURN_SIGNAL_DUTY = 0.5;

export const LIGHT_INTENSITY = {
  turnOn: 1.25,
  turnOff: 0.28,
  brakeOn: 1.6,
  /** The tail lamp doubles as the position light, so "off" is still visible but dim. */
  brakeOff: 0.42,
  position: 0.55,
} as const;

export const LIGHT_EMISSIVE = {
  turnOn: 0xffb020,
  turnOff: 0x3a2408,
  brakeOn: 0xd8140a,
  brakeOff: 0x3a0a07,
  position: 0x4a4322,
} as const;

export interface LightState {
  /** Raw manual steering request (A/D), before the blink phase. */
  turnLeftInput: boolean;
  turnRightInput: boolean;
  /** Visible lamp state right now, after the blink phase is applied. */
  left: boolean;
  right: boolean;
  brake: boolean;
  position: boolean;
  /** True during the on half of the 1.5 Hz flasher cycle. */
  phaseOn: boolean;
  intensity: { turn: number; turnOff: number; brake: number; brakeOff: number; position: number };
}

export interface LightSnapshot {
  manualInput: { left: boolean; right: boolean; brake: boolean };
  brake: number;
  mode: 'auto' | 'manual';
}

export function resolveLights(snapshot: LightSnapshot, clockSeconds: number): LightState {
  const cycle = clockSeconds * TURN_SIGNAL_HZ;
  const phaseOn = ((cycle % 1) + 1) % 1 < TURN_SIGNAL_DUTY;
  const turnLeftInput = snapshot.manualInput.left;
  const turnRightInput = snapshot.manualInput.right;
  return {
    turnLeftInput,
    turnRightInput,
    left: turnLeftInput && phaseOn,
    right: turnRightInput && phaseOn,
    brake: snapshot.brake > 0.05,
    position: true,
    phaseOn,
    intensity: {
      turn: LIGHT_INTENSITY.turnOn,
      turnOff: LIGHT_INTENSITY.turnOff,
      brake: LIGHT_INTENSITY.brakeOn,
      brakeOff: LIGHT_INTENSITY.brakeOff,
      position: LIGHT_INTENSITY.position,
    },
  };
}

/** Base paint of each lamp type; matches the K8 body palette. */
export const LAMP_BASE = { turn: 0xe8a33d, brake: 0xb32e24, position: 0xf8f2d6 } as const;

export interface LampPalette {
  turnOn: THREE.Color; turnOff: THREE.Color;
  brakeOn: THREE.Color; brakeOff: THREE.Color;
  position: THREE.Color;
}

/**
 * 0.6.2: the eight lamps are one InstancedMesh, so their state is per-instance colour
 * (base paint plus the emissive value with its intensity baked in) instead of eight
 * per-lamp materials. The composite approximates the old `color + emissive * intensity`
 * result; the lighting itself is carried by the base colour.
 */
export function lampPalette(): LampPalette {
  const mix = (base: number, emissive: number, intensity: number) => new THREE.Color(base)
    .multiplyScalar(0.72)
    .add(new THREE.Color(emissive).multiplyScalar(intensity));
  return {
    turnOn: mix(LAMP_BASE.turn, LIGHT_EMISSIVE.turnOn, LIGHT_INTENSITY.turnOn),
    turnOff: mix(LAMP_BASE.turn, LIGHT_EMISSIVE.turnOff, LIGHT_INTENSITY.turnOff),
    brakeOn: mix(LAMP_BASE.brake, LIGHT_EMISSIVE.brakeOn, LIGHT_INTENSITY.brakeOn),
    brakeOff: mix(LAMP_BASE.brake, LIGHT_EMISSIVE.brakeOff, LIGHT_INTENSITY.brakeOff),
    position: mix(LAMP_BASE.position, LIGHT_EMISSIVE.position, LIGHT_INTENSITY.position),
  };
}
/**
 * 0.9.x Phase 2-5：灯组光晕。每盏灯前面一张始终朝向镜头的加色面片，颜色跟随灯态：
 * 刹车灯 / 转向灯点亮时出现光晕，示廓灯只有很淡的一圈，熄灭时是纯黑（加色混合等于不画）。
 * 灯面与视线夹角接近 90° 时光晕淡出，所以从正侧面看不会在车头车尾外面多出一团光。
 */
export const LAMP_HALO = {
  /** 光晕边长 = 灯具最长边 × sizePerLamp + sizeBaseM（米）。 */
  sizePerLamp: 1.6,
  sizeBaseM: 0.16,
  /** 朝镜头方向抬起的光晕面片，避免被灯具所在的车身面挡掉（米）。 */
  biasM: 0.06,
  strength: { turnOn: 1, brakeOn: 1, position: 0.06, off: 0 },
} as const;

export interface LampHaloPalette { turnOn: THREE.Color; brakeOn: THREE.Color; position: THREE.Color; off: THREE.Color }

let haloPaletteCache: LampHaloPalette | null = null;
/** Halo colours are linear working-space values scaled by strength; additive blending adds them on top of the frame. */
export function lampHaloPalette(): LampHaloPalette {
  if (!haloPaletteCache) {
    const make = (hex: number, strength: number) => new THREE.Color(hex).multiplyScalar(strength);
    haloPaletteCache = {
      turnOn: make(0xffa51e, LAMP_HALO.strength.turnOn),
      brakeOn: make(0xff1a0a, LAMP_HALO.strength.brakeOn),
      position: make(0xfff1cf, LAMP_HALO.strength.position),
      off: make(0x000000, LAMP_HALO.strength.off),
    };
  }
  return haloPaletteCache;
}

const HALO_VERTEX_SHADER = `
uniform float haloBias;
varying vec2 vUv;
varying vec3 vHalo;
void main() {
  vUv = uv;
  vHalo = instanceColor;
  vec4 mvCenter = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 facing = normalize(mat3(modelViewMatrix) * vec3(0.0, 0.0, instanceMatrix[3].z >= 0.0 ? 1.0 : -1.0));
  vHalo *= smoothstep(0.05, 0.45, dot(facing, normalize(-mvCenter.xyz)));
  vec2 haloSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  mvCenter.xy += position.xy * haloSize;
  mvCenter.z += haloBias;
  gl_Position = projectionMatrix * mvCenter;
}`;

const HALO_FRAGMENT_SHADER = `
varying vec2 vUv;
varying vec3 vHalo;
void main() {
  float falloff = max(0.0, 1.0 - length(vUv - vec2(0.5)) * 2.0);
  gl_FragColor = vec4(vHalo, falloff * falloff);
  #include <colorspace_fragment>
}`;

function lampHaloMaterial(): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    uniforms: { haloBias: { value: LAMP_HALO.biasM } },
    vertexShader: HALO_VERTEX_SHADER,
    fragmentShader: HALO_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  material.userData.shared = false;
  return material;
}

/** One instanced billboard per lamp; the instance matrices carry only the lamp centre and the halo size. */
export function createLampHalo(lampMesh: THREE.InstancedMesh): THREE.InstancedMesh {
  const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), lampHaloMaterial(), lampMesh.count);
  halo.name = 'K8 lamp halo';
  halo.userData.lamp = true;
  halo.userData.halo = true;
  halo.userData.auditExclude = true;
  const lamp = new THREE.Matrix4(), matrix = new THREE.Matrix4();
  const position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3(), size = new THREE.Vector3();
  const off = lampHaloPalette().off;
  for (let index = 0; index < lampMesh.count; index++) {
    lampMesh.getMatrixAt(index, lamp);
    lamp.decompose(position, quaternion, scale);
    const edge = Math.max(scale.x, scale.y) * LAMP_HALO.sizePerLamp + LAMP_HALO.sizeBaseM;
    matrix.compose(position, quaternion, size.set(edge, edge, 1));
    halo.setMatrixAt(index, matrix);
    halo.setColorAt(index, off);
  }
  halo.instanceMatrix.needsUpdate = true;
  if (halo.instanceColor) halo.instanceColor.needsUpdate = true;
  return halo;
}

/**
 * 0.8.4 tail-lamp acceptance. The lamp is an unlit instanced colour, so its rendered
 * brightness is decided by `lampPalette()`; this exposes that number in the same sRGB
 * terms a screenshot measures instead of asking a reviewer to judge "looks brighter".
 */
export interface LampBrightness {
  /** Relative luminance (Rec. 709, sRGB 0..255) of the tail lamp in its day/off state. */
  tailDay: number;
  /** Relative luminance when the brake pedal is applied. */
  tailBrake: number;
  /** (tailBrake - tailDay) / tailDay; the 0.8.4 gate requires >= 0.30. */
  brakeGain: number;
  /** Front position/head lamp, kept so the "daytime lamps on" state is visible in JSON. */
  position: number;
}

function colorLuminance(color: THREE.Color): number {
  const hex = color.getHexString();
  const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function lampBrightness(): LampBrightness {
  const palette = lampPalette();
  const tailDay = colorLuminance(palette.brakeOff);
  const tailBrake = colorLuminance(palette.brakeOn);
  return {
    tailDay,
    tailBrake,
    brakeGain: (tailBrake - tailDay) / Math.max(1e-6, tailDay),
    position: colorLuminance(palette.position),
  };
}

/** One instanced lamp mesh plus the instance indices of each light. */
export interface K8Lamps {
  mesh: THREE.InstancedMesh;
  /** Phase 2-5 additive halo billboards; absent on hand-built lamp sets. */
  halo?: THREE.InstancedMesh | null;
  slots: {
    frontTurn: { left: number; right: number };
    rearTurn: { left: number; right: number };
    brake: { left: number; right: number };
    position: { left: number; right: number };
  };
  palette: LampPalette;
}

/** Push a resolved state onto the lamp instances; safe to call every frame. */
export function applyLights(lamps: K8Lamps, state: LightState) {
  const { mesh, slots, palette } = lamps;
  // The 0.3.5 loading gate borrows every material; a not-yet-initialised instance
  // colour would throw from the per-frame path, so bail out instead.
  if (!mesh?.instanceColor) return;
  const turn = (side: 'left' | 'right', on: boolean) => {
    const color = on ? palette.turnOn : palette.turnOff;
    mesh.setColorAt(slots.frontTurn[side], color);
    mesh.setColorAt(slots.rearTurn[side], color);
  };
  turn('left', state.left);
  turn('right', state.right);
  const brake = state.brake ? palette.brakeOn : palette.brakeOff;
  mesh.setColorAt(slots.brake.left, brake);
  mesh.setColorAt(slots.brake.right, brake);
  mesh.setColorAt(slots.position.left, palette.position);
  mesh.setColorAt(slots.position.right, palette.position);
  mesh.instanceColor.needsUpdate = true;
  // Phase 2-5：光晕跟着同一份灯态走——点亮才有，熄灭是纯黑。
  const halo = lamps.halo;
  if (halo?.instanceColor) {
    const colours = lampHaloPalette();
    const turnHalo = (side: 'left' | 'right', on: boolean) => {
      halo.setColorAt(slots.frontTurn[side], on ? colours.turnOn : colours.off);
      halo.setColorAt(slots.rearTurn[side], on ? colours.turnOn : colours.off);
    };
    turnHalo('left', state.left);
    turnHalo('right', state.right);
    const brakeHalo = state.brake ? colours.brakeOn : colours.off;
    halo.setColorAt(slots.brake.left, brakeHalo);
    halo.setColorAt(slots.brake.right, brakeHalo);
    halo.setColorAt(slots.position.left, colours.position);
    halo.setColorAt(slots.position.right, colours.position);
    halo.instanceColor.needsUpdate = true;
  }
}
