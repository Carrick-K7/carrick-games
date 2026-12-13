import * as THREE from 'three';

/**
 * The section cut: one clipping plane in gun space plus the hatched back faces the cut
 * exposes. Every other finish comes from the textures baked in the model project, so this
 * is the only shader code the game still owns.
 */

interface Hatch {
  color: [number, number, number];
  period: number;
  direction: number;
}

/** Section colours, stripe periods and directions: the SECTION table of the section script. */
const HATCH: Record<string, Hatch> = {
  AK_Steel_Parkerized: { color: [0.34, 0.4, 0.5], period: 0.004, direction: 1 },
  AK_Steel_Worn: { color: [0.46, 0.47, 0.5], period: 0.004, direction: -1 },
  AK_Steel_Magazine: { color: [0.46, 0.47, 0.5], period: 0.004, direction: -1 },
  AK_Steel_Bright: { color: [0.62, 0.65, 0.7], period: 0.004, direction: 1 },
  AK_Wood_Stock: { color: [0.7, 0.5, 0.32], period: 0.006, direction: -1 },
  AK_Wood_Handguard: { color: [0.78, 0.6, 0.4], period: 0.006, direction: -1 },
  AK_Wood_Grip: { color: [0.7, 0.5, 0.32], period: 0.006, direction: -1 },
  AK_Brass: { color: [0.86, 0.66, 0.26], period: 0.0025, direction: 1 },
  AK_Copper: { color: [0.82, 0.44, 0.28], period: 0.0025, direction: 1 },
  AK_Dark: { color: [0.18, 0.18, 0.2], period: 0.003, direction: 1 },
  AK_HandguardGap: { color: [0.18, 0.18, 0.2], period: 0.003, direction: 1 },
  MN_Steel_Blued: { color: [0.34, 0.4, 0.5], period: 0.004, direction: 1 },
  MN_Steel_Worn: { color: [0.46, 0.47, 0.5], period: 0.004, direction: -1 },
  MN_Steel_Bright: { color: [0.62, 0.65, 0.7], period: 0.004, direction: 1 },
  MN_Wood_Stock: { color: [0.7, 0.5, 0.32], period: 0.006, direction: -1 },
  MN_Wood_Handguard: { color: [0.78, 0.6, 0.4], period: 0.006, direction: -1 },
  MN_Brass: { color: [0.86, 0.66, 0.26], period: 0.0025, direction: 1 },
  MN_Copper: { color: [0.82, 0.44, 0.28], period: 0.0025, direction: 1 },
  MN_ClipSteel: { color: [0.3, 0.36, 0.42], period: 0.003, direction: 1 },
  MN_Dark: { color: [0.18, 0.18, 0.2], period: 0.003, direction: 1 },
  MN_Steel_Pin: { color: [0.86, 0.76, 0.56], period: 0, direction: 1 },
  MN_Spring: { color: [0.62, 0.62, 0.7], period: 0, direction: 1 },
};
const HATCH_DEFAULT: Hatch = { color: [0.5, 0.5, 0.5], period: 0.004, direction: 1 };

const VERTEX_PARS = 'varying vec3 vArmoryGun;\nuniform mat4 armoryGunMatrix;';
const VERTEX_MAIN = 'vArmoryGun = (armoryGunMatrix * modelMatrix * vec4(position, 1.0)).xyz;';
const FRAGMENT_PARS = [
  'varying vec3 vArmoryGun;',
  'uniform float armorySection;',
  'uniform vec3 armoryHatchColor;',
  'uniform float armoryHatchPeriod;',
  'uniform float armoryHatchDir;',
].join('\n');
const FRAGMENT_HATCH = `if (armorySection > 0.5 && !gl_FrontFacing) {
  vec3 armoryHatch = armoryHatchColor;
  if (armoryHatchPeriod > 0.0) {
    float armoryHatchT = vArmoryGun.x + vArmoryGun.y * armoryHatchDir;
    armoryHatch *= mix(1.0, 0.7, step(0.5, fract(armoryHatchT / armoryHatchPeriod)));
  }
  outgoingLight = armoryHatch;
}`;

export class SectionCut {
  /** Gun-space plane: everything with z > cut is removed (the shooter's right half). */
  readonly plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  readonly on = { value: 0 };
  readonly gunMatrix = { value: new THREE.Matrix4() };

  /** Give one material the cut plane and the hatched back faces. */
  apply(material: THREE.Material): void {
    const standard = material as THREE.MeshStandardMaterial;
    if (!standard.isMeshStandardMaterial) return;
    const hatch = HATCH[standard.name] ?? HATCH_DEFAULT;
    const uniforms = {
      armorySection: this.on,
      armoryGunMatrix: this.gunMatrix,
      armoryHatchColor: { value: new THREE.Color().setRGB(hatch.color[0], hatch.color[1], hatch.color[2]) },
      armoryHatchPeriod: { value: hatch.period },
      armoryHatchDir: { value: hatch.direction },
    };
    // The plane stays attached while the section is off, so toggling never recompiles.
    standard.clippingPlanes = [this.plane];
    standard.clipShadows = true;
    standard.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_MAIN}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
        .replace('#include <opaque_fragment>', `${FRAGMENT_HATCH}\n#include <opaque_fragment>`);
    };
    standard.needsUpdate = true;
  }
}
