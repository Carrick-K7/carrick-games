import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChunkStream, type ChunkDescriptor } from './chunks';
import { loadChunk, type AssetResolver, type BusManifest, type BusRoute, type ChunkData } from './data';
import type { DrivingData } from './driving';
import { sampleRoute, type BusSnapshot } from './simulation';
import { buildK8Bus, type K8BusModel } from './bus-model';
import { buildChunkDetails } from './road-details';
import { buildLandmarks, buildSignalWorld, updateSignalLights, type SignalWorld } from './global-details';
import { QUALITY, isQuality, type QualityLevel } from './quality';

export type ViewMode = 'follow' | 'street' | 'overview';
export interface PerformanceSnapshot {
  frames: number;
  averageFps: number;
  onePercentLowFps: number;
  maxFrameMs: number;
  heapUsedMB: number | null;
  drawCalls: number;
  triangles: number;
}
function detectDefaultQuality(): QualityLevel {
  try {
    const stored = localStorage.getItem('ds-bus-quality');
    if (isQuality(stored)) return stored;
  } catch {
  }
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    const extension = gl?.getExtension('WEBGL_debug_renderer_info');
    const renderer = extension && gl ? String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)) : '';
    if (/swiftshader|llvmpipe|software/i.test(renderer)) return 'low';
  } catch {
  }
  return 'high';
}
function disposeObject(root: THREE.Object3D) {
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      const map = (material as THREE.MeshBasicMaterial).map;
      if (map && !map.userData?.shared) map.dispose();
      material.dispose();
    }
  });
}
function setShadow(root: THREE.Object3D, enabled: boolean) {
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = enabled;
    mesh.receiveShadow = enabled;
  });
}

function skyTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 2; canvas.height = 256;
  const context = canvas.getContext('2d')!;
  const gradient = context.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#6ea9c7'); gradient.addColorStop(0.55, '#b8d2db'); gradient.addColorStop(1, '#e1e9e5');
  context.fillStyle = gradient; context.fillRect(0, 0, 2, 256);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

export class BusScene {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(58, 1, 0.2, 5000);
  private bus: K8BusModel;
  private stream!: ChunkStream<THREE.Group>;
  private readonly resizeObserver: ResizeObserver | null;
  private readonly display: HTMLCanvasElement;
  private readonly displayContext: CanvasRenderingContext2D;
  private readonly ownsDisplay: boolean;
  private view: ViewMode = 'follow';
  private quality: QualityLevel;
  private readonly routeBounds = new THREE.Box3();
  private readonly overviewPosition = new THREE.Vector3();
  private readonly overviewTarget = new THREE.Vector3();
  private overviewExtent = 0;
  private readonly frames = new Float32Array(36000);
  private frameCount = 0;
  private frameIndex = 0;
  private readonly sun: THREE.DirectionalLight;
  private readonly sunTarget = new THREE.Object3D();
  private readonly busShadow: THREE.Mesh;
  private readonly ground: THREE.Mesh;
  private landmarksGroup: THREE.Group | null = null;
  private signalWorld: SignalWorld | null = null;
  private environmentTexture: THREE.Texture | null = null;
  private readonly landmarkIds: Set<string>;
  private skylineGroup: THREE.Group | null = null;
  private readonly assetUrl?: AssetResolver;
  private readonly stopHeadings = new Map<string, number>();

  constructor(private readonly container: HTMLElement, private readonly route: BusRoute, private readonly manifest: BusManifest, private readonly driving: DrivingData, onError: (error: Error) => void, options: { assetUrl?: AssetResolver; canvas?: HTMLCanvasElement; quality?: QualityLevel } = {}) {
    this.quality = options.quality ?? detectDefaultQuality();
    this.assetUrl = options.assetUrl;
    this.landmarkIds = new Set(driving.landmarks.map(item => item.id));
    for (const stop of route.stops) this.stopHeadings.set(stop.id, sampleRoute(route.points, stop.routeDistance).heading);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = QUALITY[this.quality].shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.ownsDisplay = !options.canvas;
    this.display = options.canvas ?? document.createElement('canvas');
    const context = this.display.getContext('2d');
    if (!context) throw new Error('Bus display needs a 2D context');
    this.displayContext = context;
    if (this.ownsDisplay) {
      this.display.setAttribute('aria-label', 'M288 去程三维场景；完整站序见画面外的站点列表');
      this.display.setAttribute('role', 'img');
      this.display.className = 'bus-canvas'; container.append(this.display);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY[this.quality].pixelRatio));
    }
    this.scene.background = skyTexture();
    this.scene.fog = new THREE.Fog(0xd2e0e0, QUALITY[this.quality].fogNear, QUALITY[this.quality].fogFar);
    this.scene.add(new THREE.HemisphereLight(0xe8f4ff, 0x55705a, 2.1));
    this.sun = new THREE.DirectionalLight(0xfff3d8, 2.4);
    this.sun.position.set(-240, 320, 180);
    this.sun.target = this.sunTarget; this.scene.add(this.sun, this.sunTarget);
    this.ground = this.createGround();
    this.createSkyline();
    this.createRouteLine();
    this.bus = buildK8Bus(this.quality); this.scene.add(this.bus.root); setShadow(this.bus.root, QUALITY[this.quality].shadows);
    const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = 128; shadowCanvas.height = 128;
    const shadowContext = shadowCanvas.getContext('2d')!; const gradient = shadowContext.createRadialGradient(64, 64, 8, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(0,0,0,.55)'); gradient.addColorStop(0.62, 'rgba(0,0,0,.28)'); gradient.addColorStop(1, 'rgba(0,0,0,0)');
    shadowContext.fillStyle = gradient; shadowContext.fillRect(0, 0, 128, 128);
    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    this.busShadow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 11.6), new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }));
    this.busShadow.rotation.x = -Math.PI / 2; this.busShadow.position.y = 0.025; this.scene.add(this.busShadow);
    this.rebuildWorld();
    this.stream = this.makeStream(onError);
    this.resizeObserver = this.ownsDisplay ? new ResizeObserver(() => this.resize()) : null;
    if (this.resizeObserver) this.resizeObserver.observe(container);
    this.resize();
    this.applyQualitySettings();
    this.setView('overview'); this.setView('follow');
  }

  private createGround() {
    for (const point of this.route.points) this.routeBounds.expandByPoint(new THREE.Vector3(point.x, -1, -point.y));
    const size = this.routeBounds.getSize(new THREE.Vector3()), center = this.routeBounds.getCenter(new THREE.Vector3());
    const material = this.quality === 'high' || this.quality === 'ultra'
      ? new THREE.MeshStandardMaterial({ color: 0x6f9067, roughness: 0.98, metalness: 0 })
      : new THREE.MeshLambertMaterial({ color: 0x6f9067 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(size.x + 4200, size.z + 4200), material);
    ground.rotation.x = -Math.PI / 2; ground.position.set(center.x, -0.1, center.z); ground.receiveShadow = true; this.scene.add(ground);
    this.overviewTarget.copy(center).setY(0);
    const extent = Math.max(size.x, size.z);
    this.overviewExtent = extent;
    this.overviewPosition.set(center.x + extent * 0.18, extent * 0.62, center.z + extent * 0.48);
    return ground;
  }
  private createSkyline() {
    if (this.skylineGroup) { this.scene.remove(this.skylineGroup); disposeObject(this.skylineGroup); }
    const center = this.routeBounds.getCenter(new THREE.Vector3());
    const extent = Math.max(this.routeBounds.getSize(new THREE.Vector3()).x, this.routeBounds.getSize(new THREE.Vector3()).z);
    const group = new THREE.Group(); group.name = 'distant city silhouette';
    const material = this.quality === 'high' || this.quality === 'ultra'
      ? new THREE.MeshStandardMaterial({ color: 0xa9bbc0, roughness: 1, transparent: true, opacity: 0.72 })
      : new THREE.MeshLambertMaterial({ color: 0xa9bbc0, transparent: true, opacity: 0.7 });
    for (let index = 0; index < 72; index++) {
      const angle = index / 72 * Math.PI * 2;
      const radius = extent * (0.82 + (index % 7) * 0.025);
      const height = 24 + (index * 37 % 72);
      const width = 30 + (index * 53 % 55);
      const block = new THREE.Mesh(new THREE.BoxGeometry(width, height, width * 0.7), material);
      block.position.set(center.x + Math.cos(angle) * radius, height / 2 - 0.2, center.z + Math.sin(angle) * radius);
      group.add(block);
    }
    this.skylineGroup = group; this.scene.add(group);
  }
  private createRouteLine() {
    const points = this.route.points.map(point => new THREE.Vector3(point.x, 0.13, -point.y));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0xe4b94c, transparent: true, opacity: 0.55 }));
    line.name = 'Snapped M288 lane path'; this.scene.add(line);
  }
  private makeStream(onError: (error: Error) => void) {
    return new ChunkStream<THREE.Group>(this.manifest.chunks, async (chunk: ChunkDescriptor, signal: AbortSignal) => this.buildChunk(await loadChunk(chunk, signal, this.assetUrl)), group => this.unloadChunk(group), () => {}, error => { console.error('bus chunk failed', error); onError(error); });
  }
  private buildChunk(data: ChunkData) {
    const group = buildChunkDetails(data, this.quality, this.landmarkIds, this.stopHeadings);
    group.name = `500m chunk ${data.key}`;
    setShadow(group, QUALITY[this.quality].shadows);
    this.scene.add(group); return group;
  }
  private unloadChunk(group: THREE.Group) {
    this.scene.remove(group); disposeObject(group);
  }
  private rebuildWorld() {
    if (this.landmarksGroup) { this.scene.remove(this.landmarksGroup); disposeObject(this.landmarksGroup); this.landmarksGroup = null; }
    if (this.signalWorld) { this.scene.remove(this.signalWorld.group); disposeObject(this.signalWorld.group); this.signalWorld = null; }
    this.landmarksGroup = buildLandmarks(this.driving.landmarks, this.quality);
    this.signalWorld = buildSignalWorld(this.driving.signals, this.quality);
    setShadow(this.landmarksGroup, QUALITY[this.quality].shadows);
    setShadow(this.signalWorld.group, QUALITY[this.quality].shadows);
    this.scene.add(this.landmarksGroup, this.signalWorld.group);
  }
  private applyQualitySettings() {
    const settings = QUALITY[this.quality];
    this.renderer.shadowMap.enabled = settings.shadows;
    this.sun.castShadow = settings.shadows;
    if (settings.shadows) {
      this.sun.shadow.mapSize.set(settings.shadowSize, settings.shadowSize);
      this.sun.shadow.camera.left = -260; this.sun.shadow.camera.right = 260;
      this.sun.shadow.camera.top = 260; this.sun.shadow.camera.bottom = -260;
      this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 1000;
      this.sun.shadow.bias = -0.0004;
    }
    this.environmentTexture?.dispose(); this.environmentTexture = null; this.scene.environment = null;
    if (settings.environment) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const room = new RoomEnvironment();
      this.environmentTexture = pmrem.fromScene(room, 0.04).texture;
      this.scene.environment = this.environmentTexture;
      pmrem.dispose(); room.dispose();
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatio));
    this.scene.fog = this.view === 'overview' ? null : new THREE.Fog(0xd2e0e0, settings.fogNear, settings.fogFar);
    setShadow(this.bus.root, settings.shadows);
    this.ground.material = settings.level === 'low' || settings.level === 'medium'
      ? new THREE.MeshLambertMaterial({ color: 0x6f9067 })
      : new THREE.MeshStandardMaterial({ color: 0x6f9067, roughness: 0.98 });
    this.resize();
  }
  setQuality(level: QualityLevel) {
    if (level === this.quality) return;
    this.quality = level;
    try { localStorage.setItem('ds-bus-quality', level); } catch {}
    this.stream.dispose();
    this.scene.remove(this.bus.root); disposeObject(this.bus.root);
    this.bus = buildK8Bus(level); this.scene.add(this.bus.root);
    setShadow(this.bus.root, QUALITY[level].shadows);
    this.rebuildWorld();
    this.createSkyline();
    this.applyQualitySettings();
    this.stream = this.makeStream(error => console.warn('chunk load', error));
    this.resize();
  }
  getQuality() { return this.quality; }
  setView(view: ViewMode) {
    this.view = view;
    this.camera.far = view === 'overview' ? Math.max(5000, this.overviewExtent * 4) : (this.quality === 'ultra' ? 3200 : 2200);
    this.camera.updateProjectionMatrix();
    this.scene.fog = view === 'overview' ? null : new THREE.Fog(0xd2e0e0, QUALITY[this.quality].fogNear, QUALITY[this.quality].fogFar);
  }
  render(snapshot: BusSnapshot, dt: number, rawFrameSeconds = dt) {
    const { x, y, heading } = snapshot;
    this.sunTarget.position.set(x, 0, -y);
    this.sun.position.set(x - 240, 320, -y + 180);
    this.sunTarget.updateMatrixWorld();
    this.bus.root.position.set(x, 0.05, -y);
    this.bus.root.rotation.y = Math.atan2(Math.cos(heading), -Math.sin(heading));
    this.busShadow.position.set(x, 0.025, -y); this.busShadow.rotation.z = -this.bus.root.rotation.y;
    this.bus.body.rotation.x = -snapshot.pitch;
    this.bus.body.rotation.z = snapshot.roll;
    this.bus.body.position.y = snapshot.heave;
    this.bus.setDoors(snapshot.doors.front, snapshot.doors.middle);
    this.stream.update({ x, y });
    if (this.signalWorld) updateSignalLights(this.signalWorld, this.driving, snapshot.clockSeconds);
    const target = new THREE.Vector3(x, 1.9, -y);
    if (this.view === 'overview') {
      this.overviewTarget.set(x, 0, -y);
      this.overviewPosition.set(x + 520, 920, -y + 620);
      this.camera.position.copy(this.overviewPosition); this.camera.lookAt(this.overviewTarget);
    } else if (this.view === 'street') {
      const side = heading + Math.PI / 2;
      this.camera.position.set(x + Math.cos(heading) * 6 + Math.cos(side) * 18, 6.8, -y - Math.sin(heading) * 6 - Math.sin(side) * 18);
      this.camera.lookAt(target);
    } else {
      // Low, close chase camera: the bus and the road stay readable instead of a top-down diorama.
      const behind = new THREE.Vector3(x - Math.cos(heading) * 18, 7.0, -y + Math.sin(heading) * 18);
      const smoothing = 1 - Math.exp(-Math.max(0.001, dt) * 6);
      if (this.camera.position.distanceTo(behind) > 80) this.camera.position.copy(behind);
      else this.camera.position.lerp(behind, smoothing);
      const ahead = new THREE.Vector3(x + Math.cos(heading) * 28, 2.3, -y - Math.sin(heading) * 28);
      this.camera.lookAt(ahead);
    }
    if (!this.ownsDisplay && (this.renderer.domElement.width !== this.display.width || this.renderer.domElement.height !== this.display.height)) this.resize();
    this.renderer.render(this.scene, this.camera);
    this.displayContext.clearRect(0, 0, this.display.width, this.display.height);
    this.displayContext.drawImage(this.renderer.domElement, 0, 0, this.display.width, this.display.height);
    if (rawFrameSeconds > 0 && rawFrameSeconds < 10) {
      this.frames[this.frameIndex] = rawFrameSeconds * 1000; this.frameIndex = (this.frameIndex + 1) % this.frames.length; this.frameCount = Math.min(this.frames.length, this.frameCount + 1);
    }
  }
  resetPerformance() { this.frameCount = 0; this.frameIndex = 0; }
  performanceSnapshot(): PerformanceSnapshot {
    const values = Array.from(this.frames.slice(0, this.frameCount)).sort((a, b) => a - b);
    const total = values.reduce((sum, value) => sum + value, 0);
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    return {
      frames: values.length,
      averageFps: total ? 1000 * values.length / total : 0,
      onePercentLowFps: values.length ? 1000 / values[Math.min(values.length - 1, Math.floor(values.length * 0.99))] : 0,
      maxFrameMs: values[values.length - 1] || 0,
      heapUsedMB: memory ? memory.usedJSHeapSize / 1048576 : null,
      drawCalls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles,
    };
  }
  diagnostics() {
    const gl = this.renderer.getContext(), extension = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      loadedChunks: this.stream.loadedKeys, pendingChunks: this.stream.pendingCount, queuedChunks: this.stream.queuedCount, view: this.view,
      quality: this.quality, landmarks: this.driving.landmarks.length, signals: this.driving.signals.length,
      graphics: { renderer: extension ? String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)) : null },
    };
  }
  private resize() {
    if (this.ownsDisplay) {
      const width = Math.max(1, this.container.clientWidth), height = Math.max(1, this.container.clientHeight);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY[this.quality].pixelRatio));
      this.renderer.setSize(width, height, false);
      if (this.display.width !== this.renderer.domElement.width || this.display.height !== this.renderer.domElement.height) {
        this.display.width = this.renderer.domElement.width; this.display.height = this.renderer.domElement.height;
      }
    } else if (this.renderer.domElement.width !== this.display.width || this.renderer.domElement.height !== this.display.height) {
      this.renderer.setSize(this.display.width, this.display.height, false);
    }
    this.camera.aspect = this.renderer.domElement.width / Math.max(1, this.renderer.domElement.height); this.camera.updateProjectionMatrix();
  }
  dispose() {
    this.resizeObserver?.disconnect(); this.stream.dispose();
    this.environmentTexture?.dispose(); this.environmentTexture = null;
    disposeObject(this.bus.root); (this.busShadow.material as THREE.MeshBasicMaterial).map?.dispose(); this.busShadow.geometry.dispose(); (this.busShadow.material as THREE.Material).dispose();
    if (this.landmarksGroup) disposeObject(this.landmarksGroup);
    if (this.signalWorld) disposeObject(this.signalWorld.group);
    if (this.skylineGroup) disposeObject(this.skylineGroup);
    this.renderer.dispose(); if (this.ownsDisplay) this.display.remove();
  }
}
