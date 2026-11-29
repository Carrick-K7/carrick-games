import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ChunkStream, type ChunkDescriptor } from './chunks';
import { loadChunk, type AssetResolver, type BusManifest, type BusRoute, type ChunkData } from './data';
import { sampleRoute, type BusSnapshot } from './simulation';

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

function textSprite(stop: { name: string; sequence: number }) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 160;
  const context = canvas.getContext('2d')!;
  context.fillStyle = 'rgba(10,35,48,.92)'; context.fillRect(0, 0, 512, 160);
  context.fillStyle = '#5eead4'; context.font = '600 30px sans-serif'; context.fillText(`M288 · ${stop.sequence}`, 24, 45);
  context.fillStyle = '#fff'; context.font = '500 38px sans-serif';
  const name = stop.name.length > 12 ? `${stop.name.slice(0, 12)}…` : stop.name;
  context.fillText(name, 24, 112);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  sprite.scale.set(8, 2.5, 1); return sprite;
}

function roadGeometry(segment: ChunkData['roads'][number]) {
  const dx = segment.b.x - segment.a.x, dy = segment.b.y - segment.a.y, length = Math.hypot(dx, dy);
  if (length < 0.01) return null;
  const nx = -dy / length * segment.width / 2, ny = dx / length * segment.width / 2;
  const positions = new Float32Array([
    segment.a.x + nx, 0, -(segment.a.y + ny),
    segment.a.x - nx, 0, -(segment.a.y - ny),
    segment.b.x + nx, 0, -(segment.b.y + ny),
    segment.b.x - nx, 0, -(segment.b.y - ny),
  ]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]); geometry.computeVertexNormals();
  return geometry;
}

function buildBus() {
  const bus = new THREE.Group(); bus.name = 'M288 bus';
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.5, 8.4), new THREE.MeshLambertMaterial({ color: 0x0d9488 }));
  body.position.y = 1.65; bus.add(body);
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.55, 8.45), new THREE.MeshLambertMaterial({ color: 0xf4f7f5 }));
  lower.position.y = 0.8; bus.add(lower);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.9, 5.8), new THREE.MeshLambertMaterial({ color: 0x183b4b }));
  glass.position.set(0, 2.05, 0.35); bus.add(glass);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.3, 0.2), new THREE.MeshLambertMaterial({ color: 0x14232b }));
  bumper.position.set(0, 0.7, 4.3); bus.add(bumper);
  const wheelGeometry = new THREE.CylinderGeometry(0.43, 0.43, 0.25, 12);
  const wheelMaterial = new THREE.MeshLambertMaterial({ color: 0x101418 });
  for (const x of [-1.34, 1.34]) for (const z of [-2.6, 2.6]) {
    const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial); wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.48, z); bus.add(wheel);
  }
  return bus;
}

export class BusScene {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(58, 1, 0.2, 1800);
  private readonly bus = buildBus();
  private readonly stream: ChunkStream<THREE.Group>;
  private readonly resizeObserver: ResizeObserver | null;
  private readonly display: HTMLCanvasElement;
  private readonly displayContext: CanvasRenderingContext2D;
  private readonly ownsDisplay: boolean;
  private view: ViewMode = 'follow';
  private readonly routeBounds = new THREE.Box3();
  private readonly overviewPosition = new THREE.Vector3();
  private readonly overviewTarget = new THREE.Vector3();
  private overviewExtent = 0;
  private readonly frames = new Float32Array(36000);
  private frameCount = 0;
  private frameIndex = 0;

  constructor(private readonly container: HTMLElement, private readonly route: BusRoute, manifest: BusManifest, onError: (error: Error) => void, options: { assetUrl?: AssetResolver; canvas?: HTMLCanvasElement } = {}) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.ownsDisplay = !options.canvas;
    this.display = options.canvas ?? document.createElement('canvas');
    const context = this.display.getContext('2d');
    if (!context) throw new Error('Bus display needs a 2D context');
    this.displayContext = context;
    if (this.ownsDisplay) {
      this.display.setAttribute('aria-label', 'M288 去程三维场景；完整站序见画面外的站点列表');
      this.display.setAttribute('role', 'img');
      this.display.className = 'bus-canvas'; container.append(this.display);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    }
    this.scene.background = new THREE.Color(0xb9d5df); this.scene.fog = new THREE.Fog(0xb9d5df, 350, 1450);
    this.scene.add(new THREE.HemisphereLight(0xe8f4ff, 0x55705a, 2.1));
    const sun = new THREE.DirectionalLight(0xfff3d8, 2.4); sun.position.set(-400, 700, 300); this.scene.add(sun);
    this.scene.add(this.bus);
    this.createGround(); this.createRouteLine();
    this.stream = new ChunkStream<THREE.Group>(manifest.chunks, async (chunk, signal) => this.buildChunk(await loadChunk(chunk, signal, options.assetUrl)), group => this.unloadChunk(group), () => {}, onError);
    this.resizeObserver = this.ownsDisplay ? new ResizeObserver(() => this.resize()) : null;
    if (this.resizeObserver) this.resizeObserver.observe(container);
    this.resize();
    this.setView('overview'); this.setView('follow');
  }

  private createGround() {
    for (const point of this.route.points) this.routeBounds.expandByPoint(new THREE.Vector3(point.x, -1, -point.y));
    const size = this.routeBounds.getSize(new THREE.Vector3()), center = this.routeBounds.getCenter(new THREE.Vector3());
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(size.x + 1400, size.z + 1400), new THREE.MeshLambertMaterial({ color: 0x7f9f78 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(center.x, -0.08, center.z); this.scene.add(ground);
    this.overviewTarget.copy(center).setY(0);
    const extent = Math.max(size.x, size.z);
    this.overviewExtent = extent;
    this.overviewPosition.set(center.x + extent * 0.2, extent * 1.05, center.z + extent * 0.72);
  }

  private createRouteLine() {
    const points = this.route.points.map(point => new THREE.Vector3(point.x, 0.13, -point.y));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0xfbbf24 }));
    line.name = 'Snapped M288 lane path'; this.scene.add(line);
  }

  private buildChunk(data: ChunkData) {
    const group = new THREE.Group(); group.name = `500m chunk ${data.key}`;
    const byClass = new Map<string, THREE.BufferGeometry[]>();
    for (const road of data.roads) {
      const geometry = roadGeometry(road); if (!geometry) continue;
      if (!byClass.has(road.highway)) byClass.set(road.highway, []);
      byClass.get(road.highway)!.push(geometry);
    }
    for (const [highway, geometries] of byClass) {
      const merged = mergeGeometries(geometries, false); geometries.forEach(geometry => geometry.dispose());
      if (!merged) continue;
      const primary = ['motorway', 'trunk', 'primary'].includes(highway);
      group.add(new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ color: primary ? 0x46545b : 0x59645f })));
    }
    const buildings: THREE.BufferGeometry[] = [];
    for (const building of data.buildings) {
      try {
        const shape = new THREE.Shape();
        building.polygon.forEach((point, index) => index ? shape.lineTo(point.x, point.y) : shape.moveTo(point.x, point.y));
        const geometry = new THREE.ExtrudeGeometry(shape, { depth: building.height, bevelEnabled: false, curveSegments: 1 });
        geometry.rotateX(-Math.PI / 2); buildings.push(geometry);
      } catch (error) { console.warn(`Simplified invalid building ${building.id}`, error); }
    }
    if (buildings.length) {
      const merged = mergeGeometries(buildings, false); buildings.forEach(geometry => geometry.dispose());
      if (merged) group.add(new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ color: 0xc8b9a4 })));
    }
    if (data.stops.length) {
      const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), new THREE.MeshLambertMaterial({ color: 0x263b44 }), data.stops.length);
      const signs = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.75, 0.1), new THREE.MeshLambertMaterial({ color: 0x0f766e }), data.stops.length);
      const matrix = new THREE.Matrix4();
      data.stops.forEach((stop, index) => {
        matrix.makeTranslation(stop.x, 1.2, -stop.y); posts.setMatrixAt(index, matrix);
        matrix.makeTranslation(stop.x, 2.55, -stop.y); signs.setMatrixAt(index, matrix);
        const sprite = textSprite(stop); sprite.position.set(stop.x, 4.3, -stop.y); group.add(sprite);
      });
      group.add(posts, signs);
    }
    this.scene.add(group); return group;
  }

  private unloadChunk(group: THREE.Group) {
    this.scene.remove(group);
    group.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const material of materials) {
        const sprite = material as THREE.SpriteMaterial;
        if (sprite.map) sprite.map.dispose();
        material.dispose();
      }
    });
  }

  setView(view: ViewMode) {
    this.view = view;
    this.camera.far = view === 'overview' ? Math.max(1800, this.overviewExtent * 3) : 1800;
    this.camera.updateProjectionMatrix();
    this.scene.fog = view === 'overview' ? null : new THREE.Fog(0xb9d5df, 350, 1450);
  }

  render(snapshot: BusSnapshot, dt: number, rawFrameSeconds = dt) {
    const { x, y, heading } = snapshot;
    this.bus.position.set(x, 0.05, -y);
    this.bus.rotation.y = Math.atan2(Math.cos(heading), -Math.sin(heading));
    this.stream.update({ x, y });
    const target = new THREE.Vector3(x, 1.8, -y);
    if (this.view === 'overview') {
      this.camera.position.copy(this.overviewPosition); this.camera.lookAt(this.overviewTarget);
    } else if (this.view === 'street') {
      const stop = snapshot.nextStop || snapshot.currentStop, stopHeading = sampleRoute(this.route.points, stop.routeDistance).heading;
      this.camera.position.set(stop.x + Math.cos(stopHeading + Math.PI / 2) * 18, 8, -stop.y - Math.sin(stopHeading + Math.PI / 2) * 18);
      this.camera.lookAt(target);
    } else {
      const behind = new THREE.Vector3(x - Math.cos(heading) * 24, 13, -y + Math.sin(heading) * 24);
      const smoothing = 1 - Math.exp(-Math.max(0.001, dt) * 5);
      if (this.camera.position.distanceTo(behind) > 80) this.camera.position.copy(behind);
      else this.camera.position.lerp(behind, smoothing);
      const ahead = new THREE.Vector3(x + Math.cos(heading) * 14, 2, -y - Math.sin(heading) * 14);
      this.camera.lookAt(ahead);
    }
    if (!this.ownsDisplay && (this.renderer.domElement.width !== this.display.width || this.renderer.domElement.height !== this.display.height)) this.resize();
    this.renderer.render(this.scene, this.camera);
    this.displayContext.clearRect(0, 0, this.display.width, this.display.height);
    this.displayContext.drawImage(this.renderer.domElement, 0, 0, this.display.width, this.display.height);
    if (rawFrameSeconds > 0 && rawFrameSeconds < 10) { this.frames[this.frameIndex] = rawFrameSeconds * 1000; this.frameIndex = (this.frameIndex + 1) % this.frames.length; this.frameCount = Math.min(this.frames.length, this.frameCount + 1); }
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
      graphics: { renderer: extension ? String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)) : null },
    };
  }

  private resize() {
    if (this.ownsDisplay) {
      const width = Math.max(1, this.container.clientWidth), height = Math.max(1, this.container.clientHeight);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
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
    this.bus.traverse(object => { const mesh = object as THREE.Mesh; mesh.geometry?.dispose(); });
    this.renderer.dispose(); if (this.ownsDisplay) this.display.remove();
  }
}
