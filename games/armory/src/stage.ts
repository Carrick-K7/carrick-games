import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FirearmAction, type ActionSnapshot, type FirearmMeasure, type FirearmRig, type SelectorMode } from './firearm.js';
import { buildGunInstance, type GunInstance, type GunModel } from './models.js';
import { SectionCut } from './section.js';
import { Effects } from './effects.js';
import { RangeTarget } from './range.js';
import { AIM, buildScene, gradientTexture, studioPanels, type Quality, type SceneInstance } from './scenes.js';
import type { GunEntry, LabelSpec, SceneId } from './manifest.js';

/**
 * The 3D bench: renderer, orbit camera, scene presets, the mounted gun and its action.
 *
 * The gun always sits at the origin and every preset is built around it, so switching
 * scenes never moves or rebuilds the model. The renderer owns its own WebGL canvas and
 * the frame is blitted into the shared `#gameCanvas` 2D context, exactly like the other
 * 3D games in this repository.
 */

const FOV = 35;
const SIGHT_FOV = 26;
const NEAR = 0.02;
const FAR = 90;
const RECOIL_TIME = 0.38;
const RECOIL_RISE = 0.1;
const RANGE_DISTANCE_M = 10;
const PHI_MIN = 0.3;
const PHI_MAX = 1.52;
/** The section is read square-on, like the reference drawing. */
const SECTION_PHI = 1.5707;
const SECTION_PHI_MAX = 1.66;
/** The section is a paper drawing, balanced at the exposure the bench presets use. */
const PAPER_EXPOSURE = 1.4;
/** Cut depth that removes nothing, used while the section is off. */
const SECTION_OFF = 1000;
/** The section view leaves the data card's column free and fits the gun to what is left. */
const SECTION_CARD_WIDTH = 446;
const SECTION_SHIFT_MIN_WIDTH = 900;
/** Below that width the card is a top band instead, and the gun is drawn under it. */
const SECTION_VIEW_DROP = 0.22;
const SECTION_BAND_HEIGHT = 0.36;
const DISTANCE_MIN = 0.4;
const DISTANCE_MAX = 9;
const SUPPORT_FRACTIONS = [0.22, 0.78];
const SUPPORT_HALF_WIDTH = 0.02;
const Z_AXIS = new THREE.Vector3(0, 0, 1);

export interface StageOptions {
  quality: Quality;
}

export interface RangeSnapshot {
  shots: number;
  hits: number;
  marks: number;
  lastRing: number;
  distanceM: number;
}

export interface VisibleStats {
  lengthM: number;
  heightM: number;
  widthM: number;
  triangles: number;
  parts: number;
  materials: number;
}

/** One section callout, in fractions of the viewport (0..1, y down). */
export interface StageLabel {
  zh: string;
  en: string;
  side: 'top' | 'bottom';
  x: number;
  y: number;
  visible: boolean;
}

export interface StageSnapshot {
  ready: boolean;
  gunId: string | null;
  sceneId: SceneId;
  quality: Quality;
  sight: boolean;
  hasSelector: boolean;
  hasSight: boolean;
  action: ActionSnapshot | null;
  measure: FirearmMeasure | null;
  stats: VisibleStats | null;
  camera: { theta: number; phi: number; distance: number };
  range: RangeSnapshot;
  recoil: number;
  effects: { flash: number; smoke: number; cases: number; liveCases: number };
  drawCalls: number;
  triangles: number;
  mergedMeshes: number;
  unmergedMeshes: number;
  section: { enabled: boolean; cut: number; min: number; max: number };
  labels: StageLabel[];
  /** Vertical extent of the mounted gun on screen, for the callout rows. */
  bounds: { top: number; bottom: number } | null;
}

/** Probe whether WebGL is software-rendered before creating the real context. */
export function detectSoftwareGL(): boolean {
  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  try {
    const probe = document.createElement('canvas');
    gl = probe.getContext('webgl2') ?? probe.getContext('webgl');
    if (!gl) return false;
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const name = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : '';
    return /swiftshader|llvmpipe|software|subzero/i.test(name);
  } catch {
    return false;
  } finally {
    try {
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // best-effort probe cleanup
    }
  }
}

export function resolveQuality(): Quality {
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const override = params?.get('quality');
  if (override === 'high' || override === 'low') return override;
  return detectSoftwareGL() ? 'low' : 'high';
}

interface Measured {
  box: THREE.Box3;
  parts: number;
  triangles: number;
  materials: number;
}

/** Box, part and triangle counts of the parts that are actually visible. */
function measureVisible(root: THREE.Object3D): Measured {
  const box = new THREE.Box3();
  const materials = new Set<string>();
  let parts = 0;
  let triangles = 0;
  root.updateWorldMatrix(true, true);
  const walk = (node: THREE.Object3D) => {
    if (!node.visible) return;
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) {
      const geometry = mesh.geometry as THREE.BufferGeometry;
      const position = geometry.getAttribute('position');
      if (position) {
        parts++;
        triangles += (geometry.index ? geometry.index.count : position.count) / 3;
        box.union(new THREE.Box3().setFromObject(mesh));
        const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (material?.name) materials.add(material.name);
      }
    }
    for (const child of node.children) walk(child);
  };
  walk(root);
  return { box, parts, triangles, materials: materials.size };
}

/** Lowest visible point of the gun within `halfWidth` of each station. */
function supportHeights(root: THREE.Object3D, stations: readonly number[], halfWidth: number): number[] {
  const lowest = stations.map(() => Number.POSITIVE_INFINITY);
  root.updateWorldMatrix(true, true);
  const point = new THREE.Vector3();
  const walk = (node: THREE.Object3D) => {
    if (!node.visible) return;
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) {
      const position = (mesh.geometry as THREE.BufferGeometry).getAttribute('position');
      if (position) {
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
          for (let k = 0; k < stations.length; k++) {
            if (Math.abs(point.x - stations[k]) <= halfWidth && point.y < lowest[k]) lowest[k] = point.y;
          }
        }
      }
    }
    for (const child of node.children) walk(child);
  };
  walk(root);
  return lowest.map(value => (Number.isFinite(value) ? value : 0));
}

export class ArmoryStage {
  readonly quality: Quality;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly gunGroup = new THREE.Group();
  private readonly range = new RangeTarget();
  private readonly effects: Effects;
  private readonly cut = new SectionCut();
  private environment: THREE.WebGLRenderTarget | null = null;
  private paperEnvironment: THREE.WebGLRenderTarget | null = null;
  private studioEnvironment: THREE.WebGLRenderTarget | null = null;
  private paperBackground: THREE.Texture | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;
  private sceneInstance: SceneInstance | null = null;
  private sceneId: SceneId = 'studio';
  private instance: GunInstance | null = null;
  private rig: FirearmRig | null = null;
  private action: FirearmAction | null = null;
  private stats: VisibleStats | null = null;
  private gunBox: THREE.Box3 | null = null;
  private supports: { x: number; top: number }[] = [];
  private sight = false;
  private theta = 0;
  private phi = 1;
  private fit = 1.3;
  private fitScale = 1;
  private zoomFactor = 1;
  private readonly focus = new THREE.Vector3(0.2, -0.05, 0);
  private defaults = { theta: 0, phi: 1 };
  private recoilTime = RECOIL_TIME;
  private lastRing = 0;
  private width = 0;
  private height = 0;
  private section = false;
  private sectionCut = 0;
  private sectionMin = -0.05;
  private sectionMax = 0.05;
  private labelSpecs: readonly LabelSpec[] = [];
  private labels: StageLabel[] = [];
  private bounds: { top: number; bottom: number } | null = null;
  private savedCamera: { theta: number; phi: number; zoom: number } | null = null;

  constructor(options: StageOptions) {
    this.quality = options.quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: options.quality === 'high', powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // The section cut is a material clipping plane, which only takes effect when local
    // clipping is switched on for the renderer.
    this.renderer.localClippingEnabled = true;
    // The frame can hold more than one pass (the studio floor's mirror), so the counters
    // are reset per frame instead of per render call.
    this.renderer.info.autoReset = false;
    // A lost context blanks the WebGL canvas while the 2D canvas keeps the last frame.
    // three brings the context back; the prefiltered environments are render targets, so
    // they are baked again when it returns.
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.pmrem?.dispose();
      this.environment?.dispose();
      this.paperEnvironment?.dispose();
      this.studioEnvironment?.dispose();
      this.buildEnvironment();
      this.buildPaperEnvironment();
      this.buildStudioEnvironment();
      this.applyPresentation();
    });
    // The reference renders use AgX; every preset carries the exposure it was balanced
    // for, because this renderer has the transform but no looks.
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.shadowMap.enabled = options.quality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, NEAR, FAR);
    this.scene.add(this.gunGroup);
    this.effects = new Effects(this.scene, { smoke: options.quality === 'high' });
    this.scene.add(this.range.group);
    this.range.group.visible = false;
    this.buildEnvironment();
    this.buildPaperEnvironment();
    this.buildStudioEnvironment();
    this.rebuildScene();
  }

  /** True once a gun is mounted and its action exists. */
  get ready(): boolean {
    return Boolean(this.rig && this.action);
  }

  setSize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.applyViewOffset();
    this.camera.updateProjectionMatrix();
    this.fit = this.fittedDistance();
  }

  /** Orbit distance currently in use: the fitted distance times the user's zoom. */
  private get distance(): number {
    return Math.max(DISTANCE_MIN, Math.min(DISTANCE_MAX, this.fit * this.zoomFactor));
  }

  /**
   * Distance at which the whole mounted gun fits the viewport at the current orbit angles.
   * The gun is long and thin, so the bounding sphere would waste most of the frame; every
   * box corner is projected into the camera basis instead and the worst case wins.
   */
  private fittedDistance(): number {
    const box = this.gunBox;
    if (!box || box.isEmpty() || !this.width || !this.height) return 1.3;
    const sinPhi = Math.sin(this.phi);
    const forward = new THREE.Vector3(-sinPhi * Math.sin(this.theta), -Math.cos(this.phi), -sinPhi * Math.cos(this.theta));
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward).normalize();
    const sideBySide = this.width >= SECTION_SHIFT_MIN_WIDTH;
    const usableWidth = this.section && sideBySide ? this.width - SECTION_CARD_WIDTH : this.width;
    const usableHeight = this.section && !sideBySide ? this.height * SECTION_BAND_HEIGHT : this.height;
    const tan = Math.tan((FOV * Math.PI) / 360);
    const tanV = tan * (usableHeight / this.height);
    const tanH = tan * (usableWidth / this.height);
    const corner = new THREE.Vector3();
    let need = 0;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(this.focus);
      const depth = corner.dot(forward);
      need = Math.max(need, Math.abs(corner.dot(right)) / tanH - depth, Math.abs(corner.dot(up)) / tanV - depth);
    }
    return Math.max(DISTANCE_MIN, Math.min(DISTANCE_MAX, need * this.fitScale));
  }

  mount(entry: GunEntry, model: GunModel): void {
    this.unmount();
    // Measure the model in its rest pose even when a previous gun was mid-recoil.
    this.recoilTime = RECOIL_TIME;
    this.applyRecoil();
    const instance = buildGunInstance(model, entry.keep, entry.hidden, entry.probes, this.cut);
    const rig = entry.createRig(instance);
    this.instance = instance;
    this.rig = rig;
    this.gunGroup.add(instance.root);
    instance.root.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) mesh.castShadow = true;
    });
    const measured = measureVisible(instance.root);
    this.gunBox = measured.box.clone();
    this.labelSpecs = entry.labels;
    this.sectionCut = 0;
    this.sectionMin = measured.box.min.z;
    this.sectionMax = measured.box.max.z;
    const size = measured.box.getSize(new THREE.Vector3());
    this.stats = {
      lengthM: size.x,
      heightM: size.y,
      widthM: size.z,
      triangles: measured.triangles,
      parts: measured.parts,
      materials: measured.materials,
    };
    const stations = SUPPORT_FRACTIONS.map(fraction => measured.box.min.x + size.x * fraction);
    const tops = supportHeights(instance.root, stations, SUPPORT_HALF_WIDTH);
    this.supports = stations.map((x, index) => ({ x, top: tops[index] + 0.002 }));
    this.action = new FirearmAction(rig, entry.magazine, {
      fire: () => this.onFire(),
      eject: () => this.onEject(),
    });
    this.effects.setCaseTemplate(rig.spentCase());
    this.recoilTime = RECOIL_TIME;
    this.sight = false;
    this.rebuildScene();
  }

  setScene(id: SceneId): void {
    if (id === this.sceneId) return;
    this.sceneId = id;
    this.effects.clearCases();
    this.rebuildScene();
  }

  triggerDown(): void {
    this.action?.triggerDown();
  }

  triggerUp(): void {
    this.action?.triggerUp();
  }

  cycle(): boolean {
    return this.action?.cycleBolt() ?? false;
  }

  reload(): boolean {
    return this.action?.reload() ?? false;
  }

  cycleSelector(): void {
    if (!this.action) return;
    const order: SelectorMode[] = ['safe', 'semi', 'auto'];
    this.action.setSelector(order[(order.indexOf(this.action.selector) + 1) % order.length]);
  }

  /** Cut the shooter's right half away and show the callouts. */
  setSection(enabled: boolean): void {
    if (enabled === this.section) return;
    this.section = enabled;
    this.sight = false;
    if (enabled) {
      this.savedCamera = { theta: this.theta, phi: this.phi, zoom: this.zoomFactor };
      this.theta = 0;
      this.phi = SECTION_PHI;
      this.zoomFactor = 1;
    } else if (this.savedCamera) {
      this.theta = this.savedCamera.theta;
      this.phi = this.savedCamera.phi;
      this.zoomFactor = this.savedCamera.zoom;
      this.savedCamera = null;
    }
    this.applyViewOffset();
    this.applyPresentation();
    this.fit = this.fittedDistance();
  }

  /** Gun-space z of the cut plane: everything on the shooter's right of it is removed. */
  setSectionCut(cut: number): void {
    if (!Number.isFinite(cut)) return;
    this.sectionCut = Math.max(this.sectionMin, Math.min(this.sectionMax, cut));
  }

  toggleSight(): boolean {
    if (this.section || !this.rig?.sightEye()) return false;
    this.sight = !this.sight;
    return this.sight;
  }

  resetCamera(): void {
    this.sight = false;
    this.theta = this.section ? 0 : this.defaults.theta;
    this.phi = this.section ? SECTION_PHI : this.defaults.phi;
    this.zoomFactor = 1;
    this.fit = this.fittedDistance();
  }

  orbit(deltaTheta: number, deltaPhi: number): void {
    if (this.sight) return;
    this.theta += deltaTheta;
    this.phi = Math.max(PHI_MIN, Math.min(this.section ? SECTION_PHI_MAX : PHI_MAX, this.phi + deltaPhi));
  }

  zoom(factor: number): void {
    if (this.sight || !Number.isFinite(factor) || factor <= 0) return;
    this.zoomFactor = Math.max(DISTANCE_MIN, Math.min(DISTANCE_MAX, this.distance * factor)) / this.fit;
  }

  update(dt: number): void {
    this.action?.update(dt);
    if (this.recoilTime < RECOIL_TIME) this.recoilTime = Math.min(RECOIL_TIME, this.recoilTime + dt);
    this.applyRecoil();
    this.effects.update(dt, this.sceneInstance?.floorY ?? -0.45);
  }

  render(ctx: CanvasRenderingContext2D): void {
    this.applyCamera();
    this.applySection();
    this.updateLabels();
    this.renderer.info.reset();
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
    const target = ctx.canvas;
    if (!target.width || !target.height) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.renderer.domElement, 0, 0, target.width, target.height);
    ctx.restore();
  }

  snapshot(): StageSnapshot {
    return {
      ready: this.ready,
      gunId: this.rig?.id ?? null,
      sceneId: this.sceneId,
      quality: this.quality,
      sight: this.sight,
      hasSelector: this.rig?.hasSelector ?? false,
      hasSight: Boolean(this.rig?.sightEye()),
      action: this.action?.snapshot() ?? null,
      measure: this.rig?.measure() ?? null,
      stats: this.stats,
      camera: { theta: this.theta, phi: this.phi, distance: this.distance },
      range: {
        shots: this.range.shots,
        hits: this.range.hits,
        marks: this.range.markCount,
        lastRing: this.lastRing,
        distanceM: RANGE_DISTANCE_M,
      },
      recoil: this.recoilTime < RECOIL_TIME ? 1 - this.recoilTime / RECOIL_TIME : 0,
      effects: this.effects.counts(),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      mergedMeshes: this.instance?.mergedMeshes ?? 0,
      unmergedMeshes: this.instance?.unmergedMeshes ?? 0,
      section: { enabled: this.section, cut: this.sectionCut, min: this.sectionMin, max: this.sectionMax },
      labels: this.labels,
      bounds: this.bounds,
    };
  }

  dispose(): void {
    this.unmount();
    this.sceneInstance?.dispose();
    this.sceneInstance = null;
    this.scene.background = null;
    this.effects.dispose();
    this.range.dispose();
    this.environment?.dispose();
    this.environment = null;
    this.paperEnvironment?.dispose();
    this.paperEnvironment = null;
    this.studioEnvironment?.dispose();
    this.studioEnvironment = null;
    this.paperBackground?.dispose();
    this.paperBackground = null;
    this.pmrem?.dispose();
    this.pmrem = null;
    this.renderer.dispose();
  }

  private unmount(): void {
    this.action = null;
    this.rig = null;
    this.effects.setCaseTemplate(null);
    this.instance?.dispose();
    this.instance = null;
    this.stats = null;
    this.gunBox = null;
    this.supports = [];
    this.range.reset();
    this.lastRing = 0;
  }

  private buildEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04);
    this.pmrem = pmrem;
    this.scene.environment = this.environment.texture;
    room.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach(item => item.dispose());
      else material.dispose();
    });
  }

  /**
   * The section is a technical drawing: an even, bright surround on paper instead of the
   * studio set, so the cut face and the callouts read the way the reference render does.
   */
  private buildPaperEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new THREE.Scene();
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(10, 32, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.22, 0.23, 0.25), side: THREE.BackSide }),
    );
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 9),
      new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(1.15, 1.17, 1.2), side: THREE.DoubleSide }),
    );
    ceiling.position.set(0, 6, 0);
    ceiling.rotation.x = Math.PI / 2;
    room.add(shell, ceiling);
    this.paperEnvironment = pmrem.fromScene(room, 0.04);
    pmrem.dispose();
    for (const mesh of [shell, ceiling]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.paperBackground = gradientTexture('#f3f4f5', '#e4e6e9');
  }

  /**
   * The studio preset is lit by the model project's own softbox rig: the four panels of
   * `ak47_hero4k.py` stand in a dim surround (the project's world colour, 0.120 / 0.125 /
   * 0.135) and are baked into one prefiltered environment, so steel and lacquer reflect
   * the same panels the reference render shows and the backdrop stays dark.
   */
  private buildStudioEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new THREE.Scene();
    const meshes: THREE.Mesh[] = [];
    const add = (mesh: THREE.Mesh) => {
      room.add(mesh);
      meshes.push(mesh);
    };
    add(new THREE.Mesh(
      new THREE.SphereGeometry(10, 32, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.12, 0.125, 0.135), side: THREE.BackSide }),
    ));
    for (const panel of studioPanels()) {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(panel.size[0], panel.size[1]),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color().setRGB(panel.color[0], panel.color[1], panel.color[2]).multiplyScalar(panel.radiance),
          side: THREE.DoubleSide,
        }),
      );
      mesh.position.copy(panel.position);
      mesh.lookAt(AIM);
      add(mesh);
    }
    this.studioEnvironment = pmrem.fromScene(room, 0.02);
    pmrem.dispose();
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  }

  private applyViewOffset(): void {
    if (!this.section) {
      if (this.camera.view) this.camera.clearViewOffset();
    } else if (this.width >= SECTION_SHIFT_MIN_WIDTH) {
      this.camera.setViewOffset(this.width, this.height, -Math.round((SECTION_CARD_WIDTH - 36) / 2), 0, this.width, this.height);
    } else {
      this.camera.setViewOffset(this.width, this.height, 0, -Math.round(this.height * SECTION_VIEW_DROP), this.width, this.height);
    }
  }

  private applyPresentation(): void {
    const built = this.sceneInstance;
    if (!built) return;
    built.group.visible = !this.section;
    this.scene.background = this.section ? this.paperBackground : built.background;
    const surround = this.section
      ? this.paperEnvironment
      : built.environment === 'studio' ? this.studioEnvironment : this.environment;
    this.scene.environment = surround?.texture ?? null;
    this.scene.environmentIntensity = this.section ? 1 : built.environmentIntensity;
    this.renderer.toneMappingExposure = this.section ? PAPER_EXPOSURE : built.exposure;
  }

  /** Gun-space plane of the cut, pushed into world space so it rides with the recoil. */
  private applySection(): void {
    this.gunGroup.updateWorldMatrix(true, false);
    this.cut.gunMatrix.value.copy(this.gunGroup.matrixWorld).invert();
    const plane = this.cut.plane;
    plane.normal.set(0, 0, -1);
    plane.constant = this.section ? this.sectionCut : SECTION_OFF;
    plane.applyMatrix4(this.gunGroup.matrixWorld);
    this.cut.on.value = this.section ? 1 : 0;
  }

  /** Resolve one callout to a gun-space point on the cut plane. */
  private anchorPoint(spec: LabelSpec, out: THREE.Vector3): boolean {
    const instance = this.instance;
    if (!instance) return false;
    const anchor = spec.anchor;
    const gunInverse = this.cut.gunMatrix.value;
    if (!('node' in anchor)) {
      out.set(anchor.x, anchor.y, 0);
      return true;
    }
    const local = instance.localBoxes[anchor.node];
    const node = local ? instance.root.getObjectByName(anchor.node) : null;
    if (local && node) {
      // A kept node: the anchor rides with the part as it moves.
      out.set(
        local.min.x + (local.max.x - local.min.x) * anchor.u,
        local.min.y + (local.max.y - local.min.y) * anchor.v,
        0,
      );
      node.updateWorldMatrix(true, false);
      out.applyMatrix4(node.matrixWorld).applyMatrix4(gunInverse);
      return true;
    }
    const source = instance.sourceBoxes[anchor.node];
    if (source) {
      out.set(
        source.min.x + (source.max.x - source.min.x) * anchor.u,
        source.min.y + (source.max.y - source.min.y) * anchor.v,
        0,
      );
      return true;
    }
    // A part the rig built itself (springs, firing pin): measure it where it is now.
    const live = instance.root.getObjectByName(anchor.node);
    if (!live) return false;
    live.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(live);
    if (box.isEmpty()) return false;
    out.set(
      box.min.x + (box.max.x - box.min.x) * anchor.u,
      box.min.y + (box.max.y - box.min.y) * anchor.v,
      0,
    ).applyMatrix4(gunInverse);
    return true;
  }

  private updateLabels(): void {
    const box = this.gunBox;
    if (!this.section || !this.instance || !box) {
      if (this.labels.length) this.labels = [];
      if (this.bounds) this.bounds = null;
      return;
    }
    this.camera.updateMatrixWorld();
    const cut = this.sectionCut;
    const world = this.gunGroup.matrixWorld;
    const point = new THREE.Vector3();
    const labels: StageLabel[] = [];
    for (const spec of this.labelSpecs) {
      if (!this.anchorPoint(spec, point)) continue;
      point.z = cut;
      point.applyMatrix4(world).project(this.camera);
      labels.push({
        zh: spec.zh,
        en: spec.en,
        side: spec.side,
        x: (point.x + 1) / 2,
        y: (1 - point.y) / 2,
        visible: point.z > -1 && point.z < 1,
      });
    }
    this.labels = labels;
    let top = 1;
    let bottom = 0;
    for (let i = 0; i < 8; i++) {
      point.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
        .applyMatrix4(world).project(this.camera);
      const y = (1 - point.y) / 2;
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    this.bounds = { top, bottom };
  }

  private rebuildScene(): void {
    this.sceneInstance?.dispose();
    const built = buildScene(this.sceneId, {
      quality: this.quality,
      shadows: this.quality === 'high',
      gunBox: this.gunBox,
      supports: this.supports,
    });
    this.sceneInstance = built;
    this.scene.add(built.group);
    this.scene.background = built.background;
    this.scene.environmentIntensity = built.environmentIntensity;
    this.focus.copy(built.camera.focus);
    this.defaults = { theta: built.camera.theta, phi: built.camera.phi };
    this.fitScale = built.camera.fitScale;
    this.theta = this.defaults.theta;
    this.phi = this.defaults.phi;
    this.zoomFactor = 1;
    this.applyPresentation();
    this.applyViewOffset();
    this.fit = this.fittedDistance();
    const inRange = this.sceneId === 'range';
    this.range.group.visible = inRange;
    if (inRange && this.rig) this.range.place(this.rig.muzzle(), RANGE_DISTANCE_M, built.floorY);
  }

  private onFire(): void {
    if (!this.rig) return;
    this.recoilTime = 0;
    this.gunGroup.updateWorldMatrix(true, false);
    const world = this.gunGroup.matrixWorld;
    const muzzle = this.rig.muzzle().applyMatrix4(world);
    const forward = new THREE.Vector3(1, 0, 0).transformDirection(world);
    this.effects.fire(muzzle, forward);
    if (this.sceneId === 'range') {
      const result = this.range.shoot(muzzle, forward);
      this.lastRing = result ? result.ring : 0;
    }
  }

  private onEject(): void {
    if (!this.rig) return;
    this.gunGroup.updateWorldMatrix(true, false);
    this.effects.eject(this.rig.ejectPort(), this.gunGroup.matrixWorld);
  }

  /**
   * Kick about the shoulder point: rotate by the muzzle-rise angle, then translate the
   * pivot back by the rearward travel. Both numbers come from the model's root extras.
   */
  private applyRecoil(): void {
    const spec = this.rig?.recoil();
    const u = this.recoilTime / RECOIL_TIME;
    if (!spec || u >= 1) {
      this.gunGroup.position.set(0, 0, 0);
      this.gunGroup.quaternion.identity();
      return;
    }
    const k = u < RECOIL_RISE ? u / RECOIL_RISE : Math.pow(1 - (u - RECOIL_RISE) / (1 - RECOIL_RISE), 2);
    const quaternion = new THREE.Quaternion().setFromAxisAngle(Z_AXIS, -spec.ry * k);
    const rotated = spec.pivot.clone().applyQuaternion(quaternion);
    this.gunGroup.quaternion.copy(quaternion);
    this.gunGroup.position.set(
      spec.pivot.x + spec.dx * k - rotated.x,
      spec.pivot.y - rotated.y,
      spec.pivot.z - rotated.z,
    );
  }

  private applyCamera(): void {
    const eye = this.sight ? this.rig?.sightEye() ?? null : null;
    const fov = eye ? SIGHT_FOV : FOV;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    if (eye) {
      this.gunGroup.updateWorldMatrix(true, false);
      const world = this.gunGroup.matrixWorld;
      this.camera.position.copy(eye.position).applyMatrix4(world);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(eye.target.clone().applyMatrix4(world));
      return;
    }
    const sinPhi = Math.sin(this.phi);
    this.camera.position.set(
      this.focus.x + this.distance * sinPhi * Math.sin(this.theta),
      this.focus.y + this.distance * Math.cos(this.phi),
      this.focus.z + this.distance * sinPhi * Math.cos(this.theta),
    );
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.focus);
  }
}
