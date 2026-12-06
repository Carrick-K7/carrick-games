import * as THREE from 'three';
import type { EjectPort } from './firearm.js';

/**
 * Muzzle flash, smoke and spent cases.
 *
 * The flash and smoke are code-generated sprites (no asset), the cases reuse the model's
 * own spent-case mesh. Case flight uses the gravity the action scripts used (a half-speed
 * value chosen so the flight reads at 24 fps); it is game scale, not ballistics.
 */

const FLASH_TIME = 0.07;
const SMOKE_TIME = 1.3;
const CASE_TIME = 3.2;
const CASE_POOL = 10;
const SMOKE_POOL = 6;

function radialTexture(inner: string, outer: string): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context not available for the effect sprite');
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(1, outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Ejected cases keep the baked brass of the spent case but fly outside the section plane,
 * so they must not be cut or hatched with the rifle.
 */
function plainCaseMaterial(source: THREE.Material): THREE.Material {
  const material = source.clone();
  material.clippingPlanes = [];
  material.onBeforeCompile = () => undefined;
  return material;
}

interface CaseState {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  gravity: number;
  life: number;
}

export class Effects {
  private readonly group = new THREE.Group();
  private readonly flash: THREE.Sprite;
  private readonly flashLight: THREE.PointLight;
  private readonly smoke: { sprite: THREE.Sprite; life: number; velocity: THREE.Vector3 }[] = [];
  private readonly cases: CaseState[] = [];
  private readonly flashTexture: THREE.Texture;
  private readonly smokeTexture: THREE.Texture;
  private flashLife = 0;
  private smokeEnabled = true;
  private caseTemplate: { geometry: THREE.BufferGeometry; material: THREE.Material } | null = null;
  private caseMaterial: THREE.Material | null = null;

  constructor(scene: THREE.Scene, options: { smoke: boolean }) {
    this.smokeEnabled = options.smoke;
    this.group.name = 'effects';
    this.flashTexture = radialTexture('rgba(255,244,214,1)', 'rgba(255,140,40,0)');
    this.smokeTexture = radialTexture('rgba(210,214,220,0.5)', 'rgba(210,214,220,0)');

    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.flashTexture,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }));
    this.flash.visible = false;
    this.group.add(this.flash);
    this.flashLight = new THREE.PointLight(0xffb060, 0, 5, 2);
    this.group.add(this.flashLight);

    for (let i = 0; i < SMOKE_POOL; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.smokeTexture, transparent: true, depthWrite: false, opacity: 0,
      }));
      sprite.visible = false;
      this.group.add(sprite);
      this.smoke.push({ sprite, life: 0, velocity: new THREE.Vector3() });
    }
    scene.add(this.group);
  }

  /**
   * The model's own spent case; cases are clones of it and never dispose the template.
   * Pooled meshes are re-pointed at the new template, so a gun switch can never leave a
   * spent case of the previous rifle in flight.
   */
  setCaseTemplate(template: { geometry: THREE.BufferGeometry; material: THREE.Material } | null): void {
    this.clearCases();
    this.caseMaterial?.dispose();
    this.caseMaterial = template ? plainCaseMaterial(template.material) : null;
    this.caseTemplate = template;
    if (!template || !this.caseMaterial) return;
    for (const state of this.cases) {
      state.mesh.geometry = template.geometry;
      state.mesh.material = this.caseMaterial;
    }
  }

  fire(muzzle: THREE.Vector3, forward: THREE.Vector3, scale = 1): void {
    this.flashLife = FLASH_TIME;
    this.flash.position.copy(muzzle).addScaledVector(forward, 0.05 * scale);
    this.flash.scale.setScalar(0.42 * scale);
    this.flash.visible = true;
    this.flashLight.position.copy(this.flash.position);
    this.flashLight.intensity = 9 * scale;
    if (!this.smokeEnabled) return;
    const slot = this.smoke.find(item => item.life <= 0) ?? this.smoke[0];
    slot.life = SMOKE_TIME;
    slot.sprite.visible = true;
    slot.sprite.position.copy(muzzle).addScaledVector(forward, 0.08);
    slot.sprite.scale.setScalar(0.16);
    slot.velocity.copy(forward).multiplyScalar(0.35).add(new THREE.Vector3(0, 0.22, 0));
  }

  eject(port: EjectPort, world: THREE.Matrix4): void {
    const template = this.caseTemplate;
    const material = this.caseMaterial;
    if (!template || !material) return;
    let state = this.cases.find(item => item.life <= 0);
    if (!state) {
      if (this.cases.length >= CASE_POOL) {
        state = this.cases.reduce((oldest, item) => (item.life < oldest.life ? item : oldest));
      } else {
        const mesh = new THREE.Mesh(template.geometry, material);
        mesh.castShadow = false;
        this.group.add(mesh);
        state = { mesh, velocity: new THREE.Vector3(), spin: new THREE.Vector3(), gravity: 0, life: 0 };
        this.cases.push(state);
      }
    }
    const rotation = new THREE.Matrix4().extractRotation(world);
    state.mesh.position.copy(port.position).applyMatrix4(world);
    state.mesh.quaternion.setFromRotationMatrix(rotation);
    state.velocity.copy(port.velocity).applyMatrix4(rotation);
    state.spin.copy(port.spin).applyMatrix4(rotation);
    state.gravity = port.gravity;
    state.life = CASE_TIME;
    state.mesh.visible = true;
  }

  update(dt: number, floorY: number): void {
    if (this.flashLife > 0) {
      this.flashLife = Math.max(0, this.flashLife - dt);
      const u = this.flashLife / FLASH_TIME;
      (this.flash.material as THREE.SpriteMaterial).opacity = u;
      this.flashLight.intensity = 9 * u;
      if (this.flashLife === 0) {
        this.flash.visible = false;
        this.flashLight.intensity = 0;
      }
    }
    for (const item of this.smoke) {
      if (item.life <= 0) continue;
      item.life = Math.max(0, item.life - dt);
      const u = 1 - item.life / SMOKE_TIME;
      item.sprite.position.addScaledVector(item.velocity, dt);
      item.velocity.multiplyScalar(Math.max(0, 1 - dt * 1.6));
      item.sprite.scale.setScalar(0.16 + u * 0.5);
      (item.sprite.material as THREE.SpriteMaterial).opacity = 0.42 * (1 - u);
      if (item.life === 0) item.sprite.visible = false;
    }
    for (const state of this.cases) {
      if (state.life <= 0) continue;
      state.life = Math.max(0, state.life - dt);
      state.velocity.y -= state.gravity * dt;
      state.mesh.position.addScaledVector(state.velocity, dt);
      state.mesh.rotation.x += state.spin.x * dt;
      state.mesh.rotation.y += state.spin.y * dt;
      state.mesh.rotation.z += state.spin.z * dt;
      if (state.mesh.position.y < floorY + 0.006) {
        state.mesh.position.y = floorY + 0.006;
        state.velocity.y = Math.abs(state.velocity.y) * 0.32;
        state.velocity.x *= 0.55;
        state.velocity.z *= 0.55;
        state.spin.multiplyScalar(0.4);
      }
      if (state.life === 0) state.mesh.visible = false;
    }
  }

  clearCases(): void {
    for (const state of this.cases) {
      state.life = 0;
      state.mesh.visible = false;
    }
  }

  counts(): { flash: number; smoke: number; cases: number; liveCases: number } {
    return {
      flash: this.flashLife > 0 ? 1 : 0,
      smoke: this.smoke.filter(item => item.life > 0).length,
      cases: this.cases.length,
      liveCases: this.cases.filter(item => item.life > 0).length,
    };
  }

  dispose(): void {
    this.group.removeFromParent();
    this.flashTexture.dispose();
    this.smokeTexture.dispose();
    (this.flash.material as THREE.Material).dispose();
    for (const item of this.smoke) (item.sprite.material as THREE.Material).dispose();
    this.caseMaterial?.dispose();
    this.caseMaterial = null;
    this.cases.length = 0;
  }
}
