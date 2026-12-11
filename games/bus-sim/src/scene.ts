import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ChunkStream, chunkDistance, wantedChunkKeys, type ChunkDescriptor, type ChunkDetail, type ChunkWanted } from './chunks';
import { loadChunkTimed, type AssetResolver, type BusManifest, type BusRoadNames, type BusRoute, type ChunkData, type TimedChunk } from './data';
import { BundleStream } from './bundles';
import type { DrivingData } from './driving';
import { sampleRoute, type BusSnapshot } from './simulation';
import { REAR_LAMP_Z_M, applyWheelPose, buildK8Bus, measureK8Bus, wheelSpinRadians, type K8BusModel, type K8Livery, type K8ModelAudit } from './bus-model';
import { applyShellToModel, loadShellGlb, shellColourAudit, shellModelAudit, type ShellColourAudit, type ShellRig } from './shell-glb';
import { buildChunkDetailLayer, buildChunkDetails, buildChunkExtrasForData, getMarkingWidthScale, mergeStopGroups, meshFromBuffers, setMarkingWidthScale, setSurfaceLook, stopFromData, surfaceNoiseTexture, surfaceParams } from './road-details';
import { ChunkGeometryWorker } from './geometry-worker';
import { releaseIdentity } from './release-identity';
import { labelStatsSnapshot } from './labels';
import { buildLandmarks, buildSignalWorld, updateSignalLights, type SignalWorld } from './global-details';
import { disposeLabelTextures } from './labels';
import { QUALITY, isQuality, pickQualityByRenderer, type QualityLevel } from './quality';
import { applyGroundLayer, GROUND_LAYER, ROAD_BASE_Y, surfaceContract } from './surfaces';
import { COVERAGE_COLORS, categoryOfPixel, isCoverageFailure, isCoverageOccluded, missingRuns, sceneObjectCategory, surfaceMeshCategory, type CoverageSample, type SurfaceCategory } from './road-coverage';
import { buildGuidanceRibbon, GUIDANCE_Y, type GuidanceRibbon } from './guidance';
import { busBerthOutline } from './berth';
import { isAuditMode } from './audit-mode';
import { markAllChunks, markDrivable, markFirstRoadFrame, recordFetch, recordFrameGap, recordMeshBuild, registerLoadingProbe, setChunkCounts, setTierCounts, stopLoadingAudit, loadingAudit, type LoadingProbe } from './loading';
import { recordBuildDetail, recordRenderFrame, startTaskAudit, taskAudit } from './long-tasks';
import { fitOrthographicFrame, planOrthographicView, type OrthographicView } from './model-views';
import { aimSmoothing, chaseSmoothing } from './camera';
import { buildTerminalGroup, isTerminalRoute, terminalLayout, terminalObjectCounts, terminalPlatformPaintAudit, terminalReadability, TERMINAL_SPEC, type TerminalLayout } from './terminal';
import { applyLights, lampBrightness, resolveLights, type LightState } from './lights';
import { roadLabelPlan } from './road-labels';
import { BuildingNameIndex } from './building-labels';
import { crossLabelPlan } from './cross-labels';
import { DetailLayerController } from './lod';
import { HAZE_COLOR, fogFor, isLook, lightingFor, shadowFor, shadowTexelM, skyStopsFor, sunDirectionFor, sunOffsetFor, sunUvFor, surfaceNoiseFor, type Look } from './atmosphere';

/** 0.6.4: base chunks are batched per 4×4 chunk block (2 km) so a follow camera can cull. */
const BASE_BLOCK_CHUNKS = 4;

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

/** LED/side-sign short form: drop the generic terminus suffix from a frozen Amap stop name. */
function shortStopName(name: string) {
  return name.replace(/(?:公交首末站|地铁公交接驳站|地铁站|总站|站)$/u, '') || name;
}

const TEXTURE_SLOTS = [
  'map', 'lightMap', 'aoMap', 'alphaMap', 'bumpMap', 'normalMap', 'displacementMap', 'emissiveMap',
  'roughnessMap', 'metalnessMap', 'specularMap', 'envMap', 'clearcoatMap', 'clearcoatNormalMap',
  'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap', 'iridescenceMap', 'iridescenceThicknessMap',
  'transmissionMap', 'thicknessMap', 'anisotropyMap',
] as const;

function detectDefaultQuality(): QualityLevel {
  // 只认「用户手动选过」的存档；旧版本自动写进去的值不再当真，
  // 否则独显机器会被一次历史选择永久按低画质跑。
  try {
    const stored = localStorage.getItem('ds-bus-quality');
    if (localStorage.getItem('ds-bus-quality-user') === '1' && isQuality(stored)) return stored;
  } catch {
  }
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    const extension = gl?.getExtension('WEBGL_debug_renderer_info');
    const renderer = extension && gl ? String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)) : '';
    return pickQualityByRenderer(renderer);
  } catch {
  }
  return 'high';
}

function disposeMaterial(material: THREE.Material) {
  if (material.userData?.shared) return;
  const record = material as unknown as Record<string, unknown>;
  for (const slot of TEXTURE_SLOTS) {
    const value = record[slot];
    if (value instanceof THREE.Texture && !value.userData?.shared) value.dispose();
  }
  material.dispose();
}

/** Dispose a subtree without touching the shared Sprite geometry or cached/shared label textures. */
function disposeObject(root: THREE.Object3D) {
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!(object as THREE.Sprite).isSprite && mesh.geometry) mesh.geometry.dispose();
    if (!mesh.material) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) disposeMaterial(material);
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

/**
 * 0.9.x P0: how far the environment's sky is pulled toward its own luminance. The studio
 * room it replaces filled the scene with neutral light, and a full-colour sky at the same
 * energy turned every shaded surface blue (measured on the street frame: grass 158,182,141 →
 * 142,186,163, asphalt 131,137,135 → 99,127,143). 0.7 brings the fill back to near neutral
 * (white sphere 0.293, 0.320, 0.308) while the reflections still read as sky.
 */
const SKY_ENV_WHITE_BALANCE = 0.7;

/** `#rrggbb` mixed `amount` toward its own luminance (0 = unchanged, 1 = grey). */
function desaturateHex(hex: string, amount: number) {
  const value = parseInt(hex.slice(1), 16);
  const r = (value >> 16) & 255, g = (value >> 8) & 255, b = value & 255;
  const grey = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const mix = (channel: number) => Math.round(channel + (grey - channel) * amount);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

function skyTexture(look: Look, whiteBalance = 0) {
  const rich = look === 'rich';
  // 0.6.0: rich 用 512×256，横向够宽才能烘太阳侧光晕；flat 保持 0.5.5 的 4×512。
  const width = rich ? 512 : 4, height = rich ? 256 : 512;
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d')!;
  const gradient = context.createLinearGradient(0, 0, 0, height);
  for (const [stop, color] of skyStopsFor(look)) gradient.addColorStop(stop, whiteBalance > 0 ? desaturateHex(color, whiteBalance) : color);
  context.fillStyle = gradient; context.fillRect(0, 0, width, height);
  if (rich) {
    // 太阳侧光晕烘进贴图：不新增 mesh、不加 draw call。u 方向画三次，接缝处不断。
    const { u, v } = sunUvFor(look);
    const radius = height * 0.42, cy = (1 - v) * height;
    context.globalCompositeOperation = 'lighter';
    for (const offset of [-width, 0, width]) {
      const cx = u * width + offset;
      const glow = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
      glow.addColorStop(0, 'rgba(255,244,214,0.85)');
      glow.addColorStop(0.18, 'rgba(255,236,196,0.38)');
      glow.addColorStop(0.55, 'rgba(255,228,190,0.10)');
      glow.addColorStop(1, 'rgba(255,228,190,0)');
      context.fillStyle = glow; context.fillRect(0, 0, width, height);
    }
    context.globalCompositeOperation = 'source-over';
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  if (rich) texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

export class BusScene {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(58, 1, 0.2, 5000);
  private bus: K8BusModel;
  /** Livery is fixed per line; every quality rebuild must reuse it instead of the M288 default. */
  private readonly livery: K8Livery;
  private stream!: ChunkStream<THREE.Group>;
  /** 0.5.4: resident base chunk groups, keyed like the stream. */
  private readonly chunkGroups = new Map<string, THREE.Group>();
  /**
   * 0.6.2: base chunk meshes are merged per material across the resident chunks. A 500 m
   * chunk contributes its geometry once; the merged mesh is rebuilt when the resident set
   * changes (chunk loads are tens of seconds apart while driving and a base layer is small).
   * The chunk groups stay in the scene as anchors for the near detail layer.
   */
  private readonly baseBatches = new Map<string, {
    material: THREE.Material;
    mesh: THREE.Mesh;
    /** Pavement blocks and furniture classes bake each piece's colour into vertex colours. */
    vertexColors: boolean;
    /** Building batches keep their window-band UVs; pavement batches drop them. */
    keepUv: boolean;
    /** Building walls and roofs: a chunk's pieces are skipped while its near layer is attached. */
    building: boolean;
    geometries: Map<string, Array<{ geometry: THREE.BufferGeometry; color: THREE.Color }>>;
    owned: THREE.BufferGeometry | null;
  }>();
  private readonly baseBatchMaterials = new Map<string, THREE.Material>();
  private readonly dirtyBaseBatches = new Set<string>();
  /** 0.9.x P0: last seen set of chunks with an attached near layer (see rebuildBaseBatches). */
  private lastNearSignature = '';
  /** 0.5.4: `layered` (default) keeps the base resident and adds near detail as a child
   *  layer; `legacy` restores the 0.5.3 single-build tier for A/B (`?lod=legacy`). */
  private readonly lodMode: 'layered' | 'legacy';
  /** 0.6.0 质感观感：`rich` 默认，`flat` 逐项恢复 0.5.5（`?look=flat`）。 */
  private readonly look: Look;
  /** QA only (`?shadows=0`): same look with the shadow pass off, to isolate shadow pixels. */
  private readonly shadowOverride: boolean | null;
  private readonly hemi: THREE.HemisphereLight;
  private readonly sunOffset: THREE.Vector3;
  private readonly sunDirection: THREE.Vector3;
  private readonly details: DetailLayerController<THREE.Group> = new DetailLayerController<THREE.Group>({
    build: key => this.buildDetailLayerFor(key),
    attach: (key, layer) => {
      const base = this.chunkGroups.get(key);
      if (base) base.add(layer); else disposeObject(layer);
    },
    detach: (key, layer) => {
      this.lodStats.layerDrops += 1;
      this.chunkGroups.get(key)?.remove(layer);
      disposeObject(layer);
    },
  }, key => this.chunkGroups.has(key), 2);
  /** 0.5.4 machine criteria: base builds vs additive layer builds/drops. */
  private readonly lodStats = { baseBuilds: 0, layerBuilds: 0, layerDrops: 0 };
  /** Last base-wanted distances (QA: lets a test find the enter/exit boundary). */
  private detailDistances: Array<{ key: string; distance: number }> = [];
  private readonly resizeObserver: ResizeObserver | null;
  private readonly display: HTMLCanvasElement;
  private readonly displayContext: CanvasRenderingContext2D;
  private readonly ownsDisplay: boolean;
  private view: ViewMode = 'follow';
  private quality: QualityLevel;
  private readonly shellRequested: boolean;
  private shellRig: ShellRig | null = null;
  private shellLoading = false;
  private shellError: string | null = null;
  /** 0.11.2: the shell keeps the procedural bus on failure, so the host is told instead of the game. */
  private readonly onShellError: ((message: string) => void) | null;
  /** 0.7.4 local audit: GLB starts and wall time so the release can report the real cost. */
  private shellRequests = 0;
  private shellLoadMs: number | null = null;
  private readonly routeBounds = new THREE.Box3();
  private readonly overviewTarget = new THREE.Vector3();
  private overviewExtent = 0;
  private readonly frames = new Float32Array(36000);
  private frameCount = 0;
  private frameIndex = 0;
  private readonly sun: THREE.DirectionalLight;
  private readonly sunTarget = new THREE.Object3D();
  private readonly busShadow: THREE.Mesh;
  private terminalApron: THREE.Group | null = null;
  private terminalLayoutData: TerminalLayout | null = null;
  private terminalGroup: THREE.Group | null = null;
  private terminalClearRect: { minX: number; maxX: number; minY: number; maxY: number } | null = null;
  /** 0.4.20: buildings this close to the terminal stop get window bands (W66-3). */
  private terminalFacadeNear: { x: number; y: number; radiusM: number } | null = null;
  /** 0.7.2: service ways within 200 m of the terminal anchor get kerb + pavement + edge lines. */
  private terminalServiceZone: { x: number; y: number; radiusM?: number } | null = null;
  private routeRibbon: THREE.Mesh | null = null;
  private readonly shadowTexture: THREE.Texture;
  private readonly ground: THREE.Mesh;
  private groundGeometry!: THREE.PlaneGeometry;
  private readonly routeLine: THREE.Line;
  private readonly sky: THREE.Mesh;
  private readonly skyTexture: THREE.CanvasTexture;
  private readonly cameraTarget = new THREE.Vector3(0, 2, 0);
  private lastOdometer = 0;
  private horizon: THREE.Group | null = null;
  private landmarksGroup: THREE.Group | null = null;
  private signalWorld: SignalWorld | null = null;
  private environmentTexture: THREE.Texture | null = null;
  private readonly landmarkIds: Set<string>;
  private readonly roadNames?: BusRoadNames;
  /** 0.4.25: named OSM buildings from the loaded chunks, grouped by way id. */
  private readonly buildingNames = new BuildingNameIndex();
  private readonly assetUrl?: AssetResolver;
  private readonly loadingLabel?: string;
  private readonly stopHeadings = new Map<string, number>();
  private auditing = false;
  private disposed = false;
  private readonly routeMileage: number[] = [];
  private readonly routeTotal: number;
  private readonly orbit = { yaw: 0, pitch: 0, zoom: 1 };
  /** 0.8.1 player settings: guide ribbon, pointer drag and drag sensitivity. */
  private guidanceEnabled = true;
  private dragLookEnabled = true;
  private orbitSensitivity = 1;
  private readonly baseCamera = new THREE.Vector3();
  private pointer: { id: number; x: number; y: number } | null = null;
  private guidanceRibbon: THREE.Mesh | null = null;
  private guidanceRing: THREE.Mesh | null = null;
  private guidanceBerth: ReturnType<typeof busBerthOutline> | null = null;
  private guidanceRibbonMeta: GuidanceRibbon | null = null;
  private loadingMasked = false;
  private loadingIdentity = false;
  private loadingRevealedAt: number | null = null;
  private loadingMask: HTMLElement | null = null;
  private loadingProbeTarget: THREE.WebGLRenderTarget | null = null;
  private readonly loadingProbeCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  private readonly probePixels = new Uint8Array(9 * 4);
  private lastProbeCategory: string | null = null;
  /** M2: the identity probe and the reveal PNG are QA-only (`?audit=1`). */
  private readonly auditMode = typeof window !== 'undefined' && isAuditMode(window.location.search);
  private loadingProbeReads = 0;
  private lastBusPosition: { x: number; y: number } | null = null;
  private lastDistance = 0;
  private lastSnapshot: BusSnapshot | null = null;
  private lightState: LightState | null = null;
  private lastCameraDeltaSeconds = 0;
  private lastTierSignature = '';
  private lastCountSignature = '';
  private firstFrameDataUrl: string | null = null;
  private readonly chunkData = new Map<string, ChunkData>();
  private readonly chunkDataPending = new Map<string, Promise<ChunkData>>();
  /** 0.5.0 M2: present only for packs that declare bundles; null keeps the per-chunk path. */
  private readonly bundles: BundleStream | null = null;
  /** 0.5.1: build chunk geometry in a Worker (`?build=worker`); null keeps it inline. */
  private readonly geometryWorker: ChunkGeometryWorker | null = null;
  /**
   * First-drive bytes stay on the per-chunk path on purpose: a 2 km bundle is 16 chunks
   * and waiting for it would make the first drive slower on a slow link, which is the
   * opposite of this change. Once play is possible, the background preload switches to
   * bundles and the request count collapses (268 -> ~32).
   */
  private bundlePhase = false;
  private allChunksStarted = false;
  private allChunksDone = false;
  private readonly legacyLoading: boolean;
  private readonly pointerDownHandler = (event: PointerEvent) => this.onPointerDown(event);
  private readonly pointerMoveHandler = (event: PointerEvent) => this.onPointerMove(event);
  private readonly pointerUpHandler = (event: PointerEvent) => this.onPointerUp(event);
  private readonly wheelHandler = (event: WheelEvent) => this.onWheel(event);

  constructor(private readonly container: HTMLElement, private readonly route: BusRoute, private readonly manifest: BusManifest, private readonly driving: DrivingData, onError: (error: Error) => void, options: { assetUrl?: AssetResolver; canvas?: HTMLCanvasElement; quality?: QualityLevel; loading?: 'tiered' | 'legacy'; roadNames?: BusRoadNames; packs?: 'bundles' | 'legacy'; parse?: 'worker' | 'main'; build?: 'main' | 'worker'; lod?: 'layered' | 'legacy'; look?: Look; shadows?: boolean; shell?: boolean; loadingLabel?: string; onShellError?: (message: string) => void } = {}) {
    this.loadingLabel = options.loadingLabel;
    this.quality = options.quality ?? detectDefaultQuality();
    this.shellRequested = options.shell !== false;   // 0.9.x Phase 2-7：默认挂 GLB 壳（仍限 high/ultra）
    this.onShellError = options.onShellError ?? null;
    startTaskAudit();
    this.legacyLoading = options.loading === 'legacy';
    this.lodMode = options.lod === 'legacy' ? 'legacy' : 'layered';
    this.look = isLook(options.look) ? options.look : 'rich';
    this.shadowOverride = options.shadows === false ? false : null;
    this.sunOffset = new THREE.Vector3(...sunOffsetFor(this.look));
    this.sunDirection = new THREE.Vector3(...sunDirectionFor(this.look));
    setSurfaceLook(this.look);
    this.assetUrl = options.assetUrl;
    this.roadNames = options.roadNames;
    // 0.5.0 M2: bundles are a transport layer over the same 500 m chunks. `?packs=legacy`
    // (or a pack without `bundles`) keeps the exact pre-M2 request path available.
    this.bundles = options.packs !== 'legacy' && Array.isArray(manifest.bundles) && manifest.bundles.length > 0
      ? new BundleStream(manifest.bundles, { parse: options.parse === 'worker' ? 'worker' : 'main' })
      : null;
    this.geometryWorker = options.build === 'worker' ? new ChunkGeometryWorker() : null;
    this.landmarkIds = new Set(driving.landmarks.map(item => item.id));
    let mileage = 0; this.routeMileage.push(0);
    for (let index = 1; index < route.points.length; index++) {
      mileage += Math.hypot(route.points[index].x - route.points[index - 1].x, route.points[index].y - route.points[index - 1].y);
      this.routeMileage.push(mileage);
    }
    this.routeTotal = mileage;
    for (const stop of route.stops) this.stopHeadings.set(stop.id, this.tangentAt(stop.routeDistance));
    this.renderer = new THREE.WebGLRenderer({ antialias: QUALITY[this.quality].antialias, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = QUALITY[this.quality].toneMappingExposure;
    this.renderer.shadowMap.enabled = QUALITY[this.quality].shadows;
    this.renderer.shadowMap.type = QUALITY[this.quality].shadowFilter === 'soft' ? THREE.VSMShadowMap : THREE.PCFSoftShadowMap;
    this.ownsDisplay = !options.canvas;
    this.display = options.canvas ?? document.createElement('canvas');
    const context = this.display.getContext('2d');
    if (!context) throw new Error('Bus display needs a 2D context');
    this.displayContext = context;
    if (this.ownsDisplay) {
      this.display.setAttribute('aria-label', `${this.manifest.title} 三维场景；完整站序见画面外的站点列表`);
      this.display.setAttribute('role', 'img');
      this.display.className = 'bus-canvas'; container.append(this.display);
    }
    // Free look is opt-in: the camera keeps its normal framing until the player
    // drags or wheels, and every view button resets the orbit.
    this.display.style.touchAction = 'none';
    this.display.addEventListener('pointerdown', this.pointerDownHandler);
    this.display.addEventListener('pointermove', this.pointerMoveHandler);
    this.display.addEventListener('pointerup', this.pointerUpHandler);
    this.display.addEventListener('pointercancel', this.pointerUpHandler);
    this.display.addEventListener('wheel', this.wheelHandler, { passive: false });
    const sky = this.createSky();
    this.sky = sky.mesh; this.skyTexture = sky.texture;
    this.scene.add(this.sky);
    const lighting = lightingFor(this.quality, this.look);
    this.hemi = new THREE.HemisphereLight(lighting.skyColor, lighting.groundColor, lighting.hemiIntensity);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(lighting.sunColor, lighting.sunIntensity);
    this.sun.position.copy(this.sunOffset);
    this.sun.target = this.sunTarget; this.scene.add(this.sun, this.sunTarget);
    this.ground = this.createGround();
    this.scene.add(this.ground);
    this.routeLine = this.createRouteLine();
    this.terminalLayoutData = isTerminalRoute(route) ? terminalLayout(route) : null;
    if (this.terminalLayoutData) {
      const layout = this.terminalLayoutData;
      const tangent = { x: Math.cos(layout.heading), y: Math.sin(layout.heading) };
      const right = { x: Math.sin(layout.heading), y: -Math.cos(layout.heading) };
      const corner = (along: number, lateral: number) => ({
        x: layout.anchor.x + tangent.x * along + right.x * lateral,
        y: layout.anchor.y + tangent.y * along + right.y * lateral,
      });
      const corners = [corner(layout.footprint.alongFromM, layout.footprint.lateralFromM), corner(layout.footprint.alongToM, layout.footprint.lateralFromM), corner(layout.footprint.alongFromM, layout.footprint.lateralToM), corner(layout.footprint.alongToM, layout.footprint.lateralToM)];
      this.terminalClearRect = {
        minX: Math.min(...corners.map(point => point.x)), maxX: Math.max(...corners.map(point => point.x)),
        minY: Math.min(...corners.map(point => point.y)), maxY: Math.max(...corners.map(point => point.y)),
      };
      this.terminalFacadeNear = { x: layout.frozenStop.x, y: layout.frozenStop.y, radiusM: 220 };
      this.terminalServiceZone = { x: layout.anchor.x, y: layout.anchor.y, radiusM: 200 };
    }
    this.createTerminalApron();
    this.createRouteRibbon();
    this.createGuidance();
    const shadow = this.createBlobShadow();
    this.busShadow = shadow.mesh; this.shadowTexture = shadow.texture;
    const lastStop = this.route.stops[this.route.stops.length - 1];
    // M288 keeps its reviewed default livery; other lines pass their own. The same object is
    // reused by setQuality(), otherwise a quality switch silently rebrands the bus as M288.
    this.livery = this.route.id === 'm288' ? {} : {
      lineName: this.route.name,
      destination: shortStopName(lastStop.name),
      sideFrom: shortStopName(this.route.stops[0].name),
      sideTo: shortStopName(lastStop.name),
      // 车牌不随线路变：buildK8Bus 用固定的虚构号段 K8_PLATE（粤B·58207D）。
    };
    this.bus = buildK8Bus(this.quality, this.livery); this.scene.add(this.bus.root); setShadow(this.bus.root, this.shadowsOn);
    this.ensureShell();
    // 0.4.5: the 皇庭广场 架空层 terminal replaces the generic start apron on that line.
    if (this.terminalLayoutData) {
      this.terminalGroup = buildTerminalGroup(this.terminalLayoutData, this.quality);
      this.scene.add(this.terminalGroup);
      setShadow(this.terminalGroup, this.shadowsOn);
    }
    this.rebuildWorld();
    this.stream = this.makeStream(onError);
    // Fetch the 0-200 m ring while the rest of the scene is still being built; the first
    // render then only has to build its mesh instead of waiting for a cold request.
    const start = this.startPosition();
    for (const chunk of this.manifest.chunks) {
      if (chunkDistance(chunk, start) <= 200) void this.chunkDataFor(chunk);
    }
    this.resizeObserver = this.ownsDisplay ? new ResizeObserver(() => this.resize()) : null;
    if (this.resizeObserver) this.resizeObserver.observe(container);
    this.resize();
    this.applyQualitySettings();
    this.setView('overview'); this.setView('follow');
    this.beginLoadingGate();
  }

  private groundMaterial(level: QualityLevel) {
    // The ground is a pure background layer: it never writes or tests depth, so the
    // huge plane can never compete with the carriageway at any camera angle or depth
    // precision. Height alone is not the guarantee; see surfaces.ts.
    const material = QUALITY[level].level === 'low' || QUALITY[level].level === 'medium'
      ? new THREE.MeshLambertMaterial({ color: 0x6f9067 })
      : new THREE.MeshStandardMaterial({ color: 0x6f9067, roughness: 0.97, metalness: 0 });
    const noise = surfaceNoiseFor(level, this.look) ? surfaceNoiseTexture() : null;
    if (noise && this.groundGeometry) {
      // 地面是整张平面（UV 0..1），按 40 m 一个周期平铺，比沥青的 9 m 粗，远看不花。
      const tile = noise.clone();
      tile.repeat.set(this.groundGeometry.parameters.width / 40, this.groundGeometry.parameters.height / 40);
      tile.needsUpdate = true;
      material.map = tile;
    }
    return material;
  }

  private createSky() {
    const texture = skyTexture(this.look);
    const material = new THREE.MeshBasicMaterial({
      map: texture, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 18), material);
    mesh.name = 'sky dome'; mesh.renderOrder = -100; mesh.frustumCulled = false;
    return { mesh, texture };
  }

  /** Ground always reaches beyond the fog, so its edge can never cut a hard horizon line. */
  private createGround() {
    for (const point of this.route.points) this.routeBounds.expandByPoint(new THREE.Vector3(point.x, -1, -point.y));
    const size = this.routeBounds.getSize(new THREE.Vector3()), center = this.routeBounds.getCenter(new THREE.Vector3());
    this.overviewTarget.copy(center).setY(0);
    const extent = Math.max(size.x, size.z);
    this.overviewExtent = extent;
    const margin = Math.max(2800, extent * 1.8);
    this.groundGeometry = new THREE.PlaneGeometry(size.x + margin * 2, size.z + margin * 2);
    const ground = new THREE.Mesh(this.groundGeometry, this.groundMaterial(this.quality));
    ground.name = 'ground plane';
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(center.x, GROUND_LAYER.y, center.z);
    ground.receiveShadow = true;
    ground.userData.qualityLevel = this.quality;
    applyGroundLayer(ground, ground.material as THREE.Material);
    return ground;
  }

  private createTerminalApron() {
    if (this.terminalApron) { this.scene.remove(this.terminalApron); disposeObject(this.terminalApron); }
    const group = new THREE.Group(); group.name = 'terminal aprons';
    const material = new THREE.MeshLambertMaterial({ color: 0x3d484d });
    // A terminal line builds its own structure at the start, so only the far apron stays.
    const ends: Array<readonly [BusRoute['points'][number], number]> = [[this.route.points[this.route.points.length - 1], sampleRoute(this.route.points, this.route.points.length - 1).heading]];
    if (!this.terminalLayoutData) ends.unshift([this.route.points[0], sampleRoute(this.route.points, 0).heading]);
    for (const [point, heading] of ends) {
      const apron = new THREE.Mesh(new THREE.PlaneGeometry(24, 52), material);
      apron.rotation.x = -Math.PI / 2; apron.rotation.z = -Math.atan2(Math.cos(heading), -Math.sin(heading));
      apron.position.set(point.x, -0.01, -point.y); group.add(apron);
    }
    this.terminalApron = group; this.scene.add(group);
  }

  private createRouteRibbon() {
    if (this.routeRibbon) { this.scene.remove(this.routeRibbon); disposeObject(this.routeRibbon); }
    const points = this.route.points, positions: number[] = [], indices: number[] = [];
    // This is the fallback lane surface under the OSM carriageways. It only shows
    // where OSM has no road (the documented Amap U-turn connector), so it is one
    // lane wide and sits below every OSM surface instead of fighting with it.
    const halfWidth = 2.0;
    for (let index = 0; index < points.length; index++) {
      const before = points[Math.max(0, index - 1)], after = points[Math.min(points.length - 1, index + 1)];
      const dx = after.x - before.x, dy = after.y - before.y, length = Math.hypot(dx, dy) || 1;
      const nx = -dy / length * halfWidth, ny = dx / length * halfWidth;
      positions.push(points[index].x + nx, -0.012, -(points[index].y + ny), points[index].x - nx, -0.012, -(points[index].y - ny));
      if (index < points.length - 1) {
        const base = index * 2;
        indices.push(base, base + 2, base + 1, base + 2, base + 3, base + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    const material = new THREE.MeshLambertMaterial({ color: 0x3d484d, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
    this.routeRibbon = new THREE.Mesh(geometry, material); this.routeRibbon.name = 'M288 fallback lane ribbon'; this.scene.add(this.routeRibbon);
  }

  private createRouteLine() {
    const points = this.route.points.map(point => new THREE.Vector3(point.x, 0.06, -point.y));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0xe4b94c, transparent: true, opacity: 0.5, depthWrite: false }));
    line.name = 'Snapped M288 lane path'; line.visible = false; this.scene.add(line);
    return line;
  }

  private routePointAt(distance: number) {
    const clamped = Math.max(0, Math.min(this.routeTotal, distance));
    let low = 1, high = this.routeMileage.length - 1;
    while (low < high) { const mid = (low + high) >> 1; if (this.routeMileage[mid] < clamped) low = mid + 1; else high = mid; }
    const index = low, before = this.routeMileage[index - 1], span = this.routeMileage[index] - before || 1;
    const a = this.route.points[index - 1], b = this.route.points[index], t = (clamped - before) / span;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  /** Continuous tangent at a distance: centre difference over ±2 m, never a segment bearing. */
  private tangentAt(distance: number) {
    const a = this.routePointAt(distance - 2), b = this.routePointAt(distance + 2);
    return Math.atan2(b.y - a.y, b.x - a.x);
  }

  private orbitActive() { return this.orbit.yaw !== 0 || this.orbit.pitch !== 0 || Math.abs(this.orbit.zoom - 1) > 1e-3; }

  setOrbit(yaw = 0, pitch = 0, zoom = 1) {
    this.orbit.yaw = Math.max(-Math.PI, Math.min(Math.PI, yaw));
    this.orbit.pitch = Math.max(-0.35, Math.min(1.2, pitch));
    this.orbit.zoom = Math.max(0.35, Math.min(4, zoom));
  }
  getOrbit() { return { ...this.orbit }; }
  setGuidanceVisible(visible: boolean) { this.guidanceEnabled = visible; }
  setDragLook(enabled: boolean) { this.dragLookEnabled = enabled; }
  setOrbitSensitivity(value: number) { this.orbitSensitivity = Math.max(0.4, Math.min(2.5, Number.isFinite(value) ? value : 1)); }

  private onPointerDown(event: PointerEvent) {
    if (!this.dragLookEnabled) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    try { this.display.setPointerCapture(event.pointerId); } catch {}
    event.preventDefault();
  }
  private onPointerMove(event: PointerEvent) {
    if (!this.pointer || this.pointer.id !== event.pointerId) return;
    const dx = event.clientX - this.pointer.x, dy = event.clientY - this.pointer.y;
    this.pointer.x = event.clientX; this.pointer.y = event.clientY;
    this.setOrbit(this.orbit.yaw - dx * 0.006 * this.orbitSensitivity, this.orbit.pitch + dy * 0.004 * this.orbitSensitivity, this.orbit.zoom);
    event.preventDefault();
  }
  private onPointerUp(event: PointerEvent) {
    if (!this.pointer || this.pointer.id !== event.pointerId) return;
    this.pointer = null;
    try { this.display.releasePointerCapture(event.pointerId); } catch {}
  }
  private onWheel(event: WheelEvent) {
    event.preventDefault();
    this.setOrbit(this.orbit.yaw, this.orbit.pitch, this.orbit.zoom * Math.exp(event.deltaY * 0.0012));
  }

  private aimCamera(bus: THREE.Vector3, fallbackTarget: THREE.Vector3) {
    if (!this.orbitActive()) { this.camera.lookAt(fallbackTarget); return; }
    const pivot = bus.clone().setY(1.6);
    const offset = this.camera.position.clone().sub(pivot);
    const baseRadius = offset.length() || 1;
    const radius = Math.max(2, Math.min(2400, baseRadius * this.orbit.zoom));
    const baseYaw = Math.atan2(offset.x, offset.z);
    const basePitch = Math.asin(Math.max(-0.99, Math.min(0.99, offset.y / baseRadius)));
    const yaw = baseYaw + this.orbit.yaw;
    const pitch = Math.max(-0.25, Math.min(1.35, basePitch + this.orbit.pitch));
    this.camera.position.set(
      pivot.x + Math.sin(yaw) * Math.cos(pitch) * radius,
      pivot.y + Math.sin(pitch) * radius,
      pivot.z + Math.cos(yaw) * Math.cos(pitch) * radius,
    );
    this.camera.lookAt(pivot);
  }

  private createGuidance() {
    // One static surface for the whole route: each segment is a full-width quad and
    // corners are closed by joining patches, so there is no seam anywhere between the
    // first and last stop. 0.3.3 rebuilt a 78 m dashed window every frame, which is why
    // the line looked broken at junctions and U-turns.
    const meta = buildGuidanceRibbon(this.route.points);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(meta.positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(meta.indices, 1));
    geometry.setDrawRange(0, meta.indices.length);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const ribbon = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color: 0x3ce6c4, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
    }));
    ribbon.name = 'route guidance'; ribbon.frustumCulled = false;
    // 0.4.22: 停靠位从 5.7 m 圆环换成 11.5 × 3.0 m 空心车形框（车长 10.49 m + 每端 0.5 m）。
    const berth = busBerthOutline();
    const berthGeometry = new THREE.BufferGeometry();
    berthGeometry.setAttribute('position', new THREE.Float32BufferAttribute(berth.positions, 3));
    berthGeometry.setIndex(berth.indices);
    berthGeometry.computeVertexNormals();
    berthGeometry.computeBoundingSphere();
    const ring = new THREE.Mesh(berthGeometry, new THREE.MeshBasicMaterial({
      color: 0xf6c85b, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
    }));
    ring.name = 'next stop marker'; ring.visible = false;
    this.guidanceBerth = berth;
    this.scene.add(ribbon, ring);
    this.guidanceRibbon = ribbon; this.guidanceRing = ring; this.guidanceRibbonMeta = meta;
  }

  private updateGuidance(snapshot: BusSnapshot) {
    const ribbon = this.guidanceRibbon, ring = this.guidanceRing;
    if (!ribbon || !ring) return;
    const manual = snapshot.mode === 'manual';
    (ribbon.material as THREE.MeshBasicMaterial).opacity = manual ? 0.72 : 0.24;
    (ring.material as THREE.MeshBasicMaterial).opacity = manual ? 0.8 : 0.3;
    ribbon.visible = this.guidanceEnabled && !snapshot.finished;
    const next = snapshot.nextStop;
    if (next) {
      const point = this.routePointAt(next.routeDistance);
      const heading = this.tangentAt(next.routeDistance);
      ring.position.set(point.x, 0.04, -point.y);
      ring.rotation.y = Math.atan2(Math.cos(heading), -Math.sin(heading));
      ring.visible = this.guidanceEnabled;
    } else ring.visible = false;
  }

  guidanceAudit() {
    const ribbon = this.guidanceRibbon;
    const ring = this.guidanceRing;
    const meta = this.guidanceRibbonMeta;
    return {
      ribbon: ribbon ? (() => {
        const box = new THREE.Box3().setFromObject(ribbon);
        return { visible: ribbon.visible, drawRange: ribbon.geometry.drawRange, opacity: (ribbon.material as THREE.MeshBasicMaterial).opacity, renderOrder: ribbon.renderOrder, box: { min: box.min.toArray(), max: box.max.toArray() } };
      })() : null,
      points: meta?.points ?? 0,
      segments: meta?.segments ?? 0,
      joins: meta?.joins ?? 0,
      lengthMeters: meta ? Number(meta.lengthMeters.toFixed(1)) : 0,
      triangles: meta?.triangles ?? 0,
      halfWidthM: meta?.halfWidth ?? 0,
      y: meta?.y ?? GUIDANCE_Y,
      ring: ring ? { visible: ring.visible, position: ring.position.toArray(), opacity: (ring.material as THREE.MeshBasicMaterial).opacity } : null,
      berth: this.guidanceBerth ? { lengthM: this.guidanceBerth.lengthM, widthM: this.guidanceBerth.widthM, strokeM: this.guidanceBerth.strokeM } : null,
      orbit: { ...this.orbit }, routeTotal: this.routeTotal,
    };
  }

  /** QA hook: prove the wheel meshes actually rotate from distance, not a texture trick. */
  wheelState() {
    const front = this.bus.wheels[0], rear = this.bus.wheels[this.bus.wheels.length - 1];
    const radius = Number(front?.userData.radius) || Number.NaN;
    return {
      wheels: this.bus.wheels.length,
      radiusM: Number.isFinite(radius) ? Number(radius.toFixed(4)) : null,
      frontSpinRadians: Number((front?.rotation.x ?? 0).toFixed(6)),
      rearSpinRadians: Number((rear?.rotation.x ?? 0).toFixed(6)),
      frontSteerRadians: Number((front?.rotation.y ?? 0).toFixed(6)),
      rearSteerRadians: Number((rear?.rotation.y ?? 0).toFixed(6)),
      expectedSpinRadians: Number.isFinite(radius) ? Number(wheelSpinRadians(this.lastOdometer, radius).toFixed(6)) : null,
      odometerMeters: Number(this.lastOdometer.toFixed(4)),
    };
  }

  /**
   * 0.4.10 stop-body audit: every loaded stop must have a grounded platform, a
   * canopy on posts, a sign and a bench. Only chunks currently streamed in are
   * visited; the pure stop-body spec test covers every stop of all six lines.
   */
  stopAudit() {
    this.scene.updateMatrixWorld(true);
    const records: {
      sequence: number; name: string; line: string; terminal: boolean;
      parts: Record<string, number>;
      platformBottomY: number | null; platformTopY: number | null;
      posts: number; postsGrounded: number;
    }[] = [];
    // 0.5.5: stop parts are merged by material, so the counts and platform/post metrics
    // come from `userData.audit`, computed from the same part buffers the renderer uses.
    this.scene.traverse(object => {
      const data = object.userData as {
        stopSequence?: unknown; stopName?: unknown; line?: unknown; terminal?: unknown;
        audit?: { parts: Record<string, number>; platformBottomY: number | null; platformTopY: number | null; posts: number; postsGrounded: number };
      } | undefined;
      if (!object.name.startsWith('bus stop ') || !data || typeof data.stopSequence !== 'number' || !data.audit) return;
      records.push({
        sequence: data.stopSequence as number,
        name: typeof data.stopName === 'string' ? data.stopName : '',
        line: typeof data.line === 'string' ? data.line : '',
        terminal: data.terminal === true,
        parts: { ...data.audit.parts },
        platformBottomY: data.audit.platformBottomY,
        platformTopY: data.audit.platformTopY,
        posts: data.audit.posts,
        postsGrounded: data.audit.postsGrounded,
      });
    });
    records.sort((a, b) => a.sequence - b.sequence);
    return {
      roadY: Number(ROAD_BASE_Y.toFixed(4)),
      stopCount: records.length,
      stops: records,
    };
  }

  surfaceAudit() {
    this.scene.updateMatrixWorld(true);
    const wanted = new Set(['road surface', 'lane markings', 'centre line', 'M288 fallback lane ribbon']);
    const boxes = new Map<string, { min: number; max: number }>();
    this.scene.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry || !wanted.has(mesh.name)) return;
      const box = new THREE.Box3().setFromObject(mesh);
      if (!Number.isFinite(box.min.y)) return;
      const current = boxes.get(mesh.name);
      boxes.set(mesh.name, { min: Math.min(current?.min ?? Infinity, box.min.y), max: Math.max(current?.max ?? -Infinity, box.max.y) });
    });
    const roads = boxes.get('road surface');
    const paint = ['lane markings', 'centre line'].map(name => boxes.get(name)).filter((box): box is { min: number; max: number } => Boolean(box));
    const paintMin = paint.length ? Math.min(...paint.map(box => box.min)) : null;
    const groundMaterial = this.ground.material as THREE.MeshLambertMaterial;
    return {
      boxes: Object.fromEntries([...boxes].map(([name, box]) => [name, { min: Number(box.min.toFixed(4)), max: Number(box.max.toFixed(4)) }])),
      paintMinY: paintMin === null ? null : Number(paintMin.toFixed(4)),
      roadMaxY: roads ? Number(roads.max.toFixed(4)) : null,
      paintAboveRoad: paintMin !== null && roads ? paintMin > roads.max + 0.002 : null,
      ground: {
        name: this.ground.name, y: Number(this.ground.position.y.toFixed(4)), renderOrder: this.ground.renderOrder,
        depthTest: groundMaterial.depthTest, depthWrite: groundMaterial.depthWrite, polygonOffset: groundMaterial.polygonOffset,
      },
      groundBackground: this.ground.renderOrder < 0 && groundMaterial.depthTest === false && groundMaterial.depthWrite === false && groundMaterial.polygonOffset === false,
      contract: surfaceContract(),
    };
  }

  private async waitForChunks(timeoutMs: number) {
    const deadline = performance.now() + timeoutMs;
    while (this.stream.pendingCount > 0 || this.stream.queuedCount > 0) {
      if (performance.now() > deadline) return false;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    return true;
  }

  /** Identity materials for the coverage audit, cached per category and depth policy. */
  private coverageIdMaterials = new Map<string, THREE.MeshBasicMaterial>();

  /**
   * The identity material keeps the source material's depth policy and polygon offset so
   * the audit render resolves surfaces exactly like the shipped render does; only the
   * colour changes. This is what lets the same audit reproduce a depth regression.
   */
  private coverageIdMaterial(category: SurfaceCategory, source: THREE.Material, overrides: { depthWrite?: boolean } = {}) {
    const depthWrite = overrides.depthWrite ?? source.depthWrite;
    const key = [category, source.depthTest, depthWrite, source.side, source.polygonOffset, source.polygonOffsetFactor, source.polygonOffsetUnits].join('|');
    let material = this.coverageIdMaterials.get(key);
    if (!material) {
      const [red, green, blue] = COVERAGE_COLORS[category as Exclude<SurfaceCategory, 'unknown'>] ?? COVERAGE_COLORS.other;
      material = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(red / 255, green / 255, blue / 255), toneMapped: false, fog: false });
      material.depthTest = source.depthTest;
      material.depthWrite = depthWrite;
      material.side = source.side;
      material.polygonOffset = source.polygonOffset;
      material.polygonOffsetFactor = source.polygonOffsetFactor;
      material.polygonOffsetUnits = source.polygonOffsetUnits;
      material.userData.shared = true;
      this.coverageIdMaterials.set(key, material);
    }
    return material;
  }

  /** Swap surface meshes to identity colours and hide blended geometry for the audit render. */
  private paintCoverage(root: THREE.Object3D, options: { includeGuidance?: boolean } = {}) {
    root.traverse(object => {
      const mesh = object as THREE.Mesh;
      if ((object as THREE.Sprite).isSprite || !mesh.isMesh || !mesh.material) {
        if (object.visible && (object as THREE.Sprite).isSprite) { object.userData.coverageVisible = true; object.visible = false; }
        return;
      }
      const guidance = options.includeGuidance === true && object === this.guidanceRibbon;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (!guidance && materials.some(material => material.transparent) && mesh.visible) { mesh.userData.coverageVisible = true; mesh.visible = false; }
      // Every opaque object gets an identity colour, so a failing sample names whatever is
      // on top of the lane instead of returning an unreadable blended pixel.
      if (!mesh.userData.coverageOriginal) mesh.userData.coverageOriginal = mesh.material;
      // The guidance ribbon must win the depth test at the lane centre: the shipped material
      // is transparent with depthWrite off, so the audit material writes depth while keeping
      // the same polygon offset, and the pixel proves the line is on top of the carriageway.
      const category = guidance ? 'guidance' : sceneObjectCategory(object);
      mesh.material = this.coverageIdMaterial(category, Array.isArray(mesh.material) ? mesh.material[0] : mesh.material, guidance ? { depthWrite: true } : {});
    });
  }

  /** Hide props that legitimately sit above a ground line (roofs, signs, shelters). */
  private hideGuidanceBlockers() {
    this.scene.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || object === this.guidanceRibbon || !object.visible) return;
      const category = sceneObjectCategory(object);
      if (category === 'building' || category === 'furniture' || category === 'signal' || category === 'landmark' || category === 'other') {
        object.userData.coverageVisible = true;
        object.visible = false;
      }
    });
  }

  private restoreCoverage(root: THREE.Object3D) {
    root.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (mesh.userData?.coverageVisible) { object.visible = true; delete mesh.userData.coverageVisible; }
      if (mesh.userData?.coverageOriginal) { mesh.material = mesh.userData.coverageOriginal; delete mesh.userData.coverageOriginal; }
    });
  }

  /**
   * Machine check for the 0.3.0 regression: walk the whole route every `spacing` metres,
   * put the shipped follow camera behind the bus at that distance, and read the pixel the
   * depth-tested render shows at the lane centre (identity-coloured surfaces). A sample
   * fails when no road/paint mesh exists there or the render shows ground/background.
   *
   * `mode: 'guidance'` reuses the same camera and depth policy but keeps the guide ribbon in
   * the render as an opaque identity surface: the pixel at the lane centre then proves the
   * guide line is actually drawn above the carriageway at that position.
   */
  /** Audits paint their own identity scene, so they must not run on top of the loading gate. */
  private async waitForReveal(timeoutMs: number) {
    if (!this.loadingMasked) return true;
    const deadline = performance.now() + timeoutMs;
    while (this.loadingMasked && performance.now() < deadline) await new Promise(resolve => setTimeout(resolve, 50));
    return !this.loadingMasked;
  }

  async roadCoverageAudit(options: { spacing?: number; size?: number; timeoutMs?: number; distances?: number[]; hideGround?: boolean; mode?: 'road' | 'guidance' } = {}) {
    const mode = options.mode ?? 'road';
    if (!(await this.waitForReveal(20000))) this.revealLoading();
    const spacing = Math.max(10, Math.min(500, Math.round(options.spacing ?? 50)));
    // The guide strip is only 0.52 m wide; 48 px can put the sampled pixel beside it at
    // grazing angles, so guidance mode uses a larger identity target by default.
    const size = Math.max(8, Math.min(128, Math.round(options.size ?? (mode === 'guidance' ? 128 : 48))));
    const chunkTimeout = Math.max(1000, Math.min(30000, options.timeoutMs ?? 20000));
    const distances: number[] = options.distances?.length
      ? options.distances.map(distance => Math.max(0, Math.min(this.routeTotal, distance)))
      : (() => {
        const list: number[] = [];
        for (let distance = spacing / 2; distance <= this.routeTotal; distance += spacing) list.push(Number(distance.toFixed(1)));
        // The exact end point lies on the strip's closing edge; a pixel-centre readback
        // there samples the neighbouring triangle and reads a false miss (0.4.2 M584
        // reverse). 0.5 m back is still the same final quad, so the gate keeps its meaning.
        const last = Math.max(0, this.routeTotal - 0.5);
        if (!list.length || list[list.length - 1] < last - spacing / 2) list.push(Number(last.toFixed(1)));
        return list;
      })();

    const previousTarget = this.renderer.getRenderTarget();
    const previousClear = this.renderer.getClearColor(new THREE.Color());
    const previousAlpha = this.renderer.getClearAlpha();
    const previousAuditing = this.auditing;
    const previousBus = this.bus.root.visible, previousShadow = this.busShadow.visible;
    const previousRibbon = this.guidanceRibbon?.visible ?? false, previousRing = this.guidanceRing?.visible ?? false;
    const previousRouteLine = this.routeLine.visible;
    this.auditing = true;
    this.bus.root.visible = false; this.busShadow.visible = false;
    if (this.guidanceRibbon) this.guidanceRibbon.visible = mode === 'guidance';
    if (this.guidanceRing) this.guidanceRing.visible = false;
    this.routeLine.visible = false;
    this.paintCoverage(this.scene, { includeGuidance: mode === 'guidance' });
    if (mode === 'guidance') this.hideGuidanceBlockers();
    const groundVisible = this.ground.visible;
    if (options.hideGround) this.ground.visible = false;
    const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, stencilBuffer: false });
    const camera = new THREE.PerspectiveCamera(this.camera.fov, 1, this.camera.near, Math.max(1000, QUALITY[this.quality].viewDistance));
    // Guidance samples are read from a 2 m top-down orthographic window instead of the
    // grazing follow camera: the strip is 0.52 m wide, and at 48-128 px a follow-camera
    // pixel can land beside it even when the line is perfectly continuous.
    const guidanceCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
    const pixels = new Uint8Array(9 * 4);
    const raycaster = new THREE.Raycaster();
    raycaster.camera = camera; // sprites need a camera for their raycast
    const down = new THREE.Vector3(0, -1, 0);
    const samples: CoverageSample[] = [];
    try {
      for (const distance of distances) {
        const point = this.routePointAt(distance), heading = this.tangentAt(distance);
        const travel = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
        const right = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
        const bus = new THREE.Vector3(point.x, 0, -point.y);
        let activeCamera: THREE.Camera = camera;
        if (mode === 'guidance') {
          guidanceCamera.position.set(point.x, 120, -point.y);
          guidanceCamera.up.set(travel.x, 0, travel.z);
          guidanceCamera.lookAt(point.x, 0, -point.y);
          guidanceCamera.updateMatrixWorld();
          activeCamera = guidanceCamera;
        } else {
          camera.position.copy(bus).addScaledVector(travel, -15).addScaledVector(right, 1.9).setY(6.0);
          camera.lookAt(bus.clone().addScaledVector(travel, 30).addScaledVector(right, -0.3).setY(1.7));
          camera.updateMatrixWorld();
        }
        { const requests = this.chunkRequests({ x: point.x, y: point.y }); this.stream.update(requests.wanted, requests.retain); }
        await this.waitForChunks(chunkTimeout);
        // Chunks stream in while the audit walks a 30 km line; a chunk built mid-audit is
        // identity-painted, so its buildings must be hidden again or they read as a guide
        // line "break" (0.4.0 M198 measured 1,556 such samples).
        if (mode === 'guidance') this.hideGuidanceBlockers();
        const projected = new THREE.Vector3(point.x, mode === 'guidance' ? GUIDANCE_Y : 0.02, -point.y).project(activeCamera);
        const onScreen = projected.z >= -1 && projected.z <= 1 && Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1;
        let category: SurfaceCategory = 'unknown';
        let rgba: number[] = [];
        if (onScreen) {
          const px = Math.min(size - 1, Math.max(0, Math.floor((projected.x * 0.5 + 0.5) * size)));
          const py = Math.min(size - 1, Math.max(0, Math.floor((projected.y * 0.5 + 0.5) * size)));
          // Guidance stays a single pixel: a 3x3 read would let the carriageway beside a
          // missing 0.52 m line pass. Road mode reads a 3x3 block because a 48 px
          // offscreen render can put a sub-pixel rasterisation seam (a shared mesh edge)
          // exactly on the sampled pixel; 0.4.0 M584 hit 2 such seams in 2,866 samples
          // while the raycast still found the road mesh at the exact point. A real
          // occlusion (0.3.0 buried the whole carriageway) still turns all 9 pixels
          // non-road and fails.
          const read = mode === 'guidance' ? 1 : 3;
          const ox = Math.min(size - read, Math.max(0, px - (read - 1) / 2));
          const oy = Math.min(size - read, Math.max(0, py - (read - 1) / 2));
          this.renderer.setRenderTarget(target);
          this.renderer.setClearColor(0x0000ff, 1);
          this.renderer.clear(true, true, false);
          this.renderer.render(this.scene, activeCamera);
          this.renderer.readRenderTargetPixels(target, ox, oy, read, read, pixels.subarray(0, read * read * 4));
          this.renderer.setRenderTarget(null);
          const centerOffset = (read === 1 ? 0 : 4) * 4;
          const center = categoryOfPixel(pixels[centerOffset], pixels[centerOffset + 1], pixels[centerOffset + 2], pixels[centerOffset + 3]);
          category = center;
          rgba = [pixels[centerOffset], pixels[centerOffset + 1], pixels[centerOffset + 2], pixels[centerOffset + 3]];
          if (mode !== 'guidance' && center !== 'road' && center !== 'paint') {
            for (let index = 0; index < read * read; index++) {
              const candidate = categoryOfPixel(pixels[index * 4], pixels[index * 4 + 1], pixels[index * 4 + 2], pixels[index * 4 + 3]);
              if (candidate === 'road' || candidate === 'paint') {
                category = candidate;
                rgba = [pixels[index * 4], pixels[index * 4 + 1], pixels[index * 4 + 2], pixels[index * 4 + 3]];
                break;
              }
            }
          }
        }
        const hit = mode === 'guidance'
          ? (() => {
            raycaster.set(new THREE.Vector3(point.x, 30, -point.y), down);
            return raycaster.intersectObject(this.guidanceRibbon!, false)[0];
          })()
          : [0, 0.7, -0.7].map(offset => {
            raycaster.set(new THREE.Vector3(point.x + right.x * offset, 30, -point.y + right.z * offset), down);
            return raycaster.intersectObjects(this.scene.children, true).find(candidate => {
              // 0.6.2: merged base batches carry their surface category instead of the
              // per-surface mesh name, so the ray must read the tagged category too.
              const category = surfaceMeshCategory(candidate.object.name) ?? (candidate.object.userData?.coverageCategory as SurfaceCategory | undefined);
              // Ignore elevated carriageways above the sampled lane: they are not the surface
              // the bus drives on, and a bridge overhead must not make a missing road look present.
              return (category === 'road' || category === 'paint') && candidate.point.y > -0.05 && candidate.point.y < 0.5;
            });
          }).find(Boolean);
        samples.push({ distance, mesh: hit ? hit.object.name : null, meshPresent: Boolean(hit), category, onScreen, rgba, loadedChunks: this.stream.loadedKeys.length });
      }
    } finally {
      target.dispose();
      this.restoreCoverage(this.scene);
      for (const material of this.coverageIdMaterials.values()) material.dispose();
      this.coverageIdMaterials.clear();
      this.bus.root.visible = previousBus; this.busShadow.visible = previousShadow;
      if (this.guidanceRibbon) this.guidanceRibbon.visible = previousRibbon;
      if (this.guidanceRing) this.guidanceRing.visible = previousRing;
      this.routeLine.visible = previousRouteLine;
      this.ground.visible = groundVisible;
      this.renderer.setRenderTarget(previousTarget);
      this.renderer.setClearColor(previousClear, previousAlpha);
      this.auditing = previousAuditing;
    }
    const guidanceMissing = (sample: CoverageSample) => !sample.onScreen || sample.category !== 'guidance';
    const failures = mode === 'guidance' ? samples.filter(guidanceMissing) : samples.filter(isCoverageFailure);
    const occluded = mode === 'guidance' ? [] : samples.filter(isCoverageOccluded);
    return {
      mode, spacing, size, total: Number(this.routeTotal.toFixed(1)), checked: samples.length,
      failures, runs: mode === 'guidance' ? missingRuns(samples, spacing, guidanceMissing) : missingRuns(samples, spacing), occluded, samples,
      ground: { ...this.surfaceAudit().ground }, contract: surfaceContract(),
    };
  }

  /**
   * 0.3.4 acceptance: every 10 m of the whole route must render the guide line at the lane
   * centre. Same camera and depth-tested render as the carriageway audit; the ribbon is an
   * opaque identity surface and any other category is reported as the blocker.
   */
  async guidanceCoverageAudit(options: { spacing?: number; size?: number; timeoutMs?: number; distances?: number[] } = {}) {
    const result = await this.roadCoverageAudit({ ...options, mode: 'guidance' });
    const { samples, ...summary } = result;
    return { ...summary, sampleCount: samples.length };
  }

  /**
   * Corridor-wide identity-render coverage pass for the map audit.
   *
   * One 500x500 px, 1 px/m orthographic tile per 500 m chunk: the chunk's actual
   * `buildChunkDetails` group is painted with the same identity materials as the
   * 0.3.0/0.3.5 probes, a depth-inert identity ground sits underneath, and every
   * requested point reads a 3x3 pixel window. `detail: 'medium'` keeps the pavement
   * layers (road, junction base, markings, sidewalk, kerb) and skips buildings,
   * stops and street furniture, so this pass answers "is a carriageway surface on
   * top"; building occlusion is measured separately from the OSM footprints by the
   * audit core.
   */
  async mapCoverageAudit(points: Array<{ x: number; y: number }>, options: { detail?: 'medium' | 'full'; tileSize?: number } = {}) {
    if (!(await this.waitForReveal(20000))) this.revealLoading();
    const detail = options.detail ?? 'medium';
    const tileSize = Math.max(256, Math.min(1000, Math.round(options.tileSize ?? 500)));
    const started = performance.now();
    const previousTarget = this.renderer.getRenderTarget();
    const previousClear = this.renderer.getClearColor(new THREE.Color());
    const previousAlpha = this.renderer.getClearAlpha();
    const previousAuditing = this.auditing;
    this.auditing = true;
    const target = new THREE.WebGLRenderTarget(tileSize, tileSize, { depthBuffer: true, stencilBuffer: false });
    const camera = new THREE.OrthographicCamera(-tileSize / 2, tileSize / 2, tileSize / 2, -tileSize / 2, 0.1, 600);
    const pixels = new Uint8Array(tileSize * tileSize * 4);
    const auditScene = new THREE.Scene();
    const bounds = points.reduce((box, point) => ({
      minX: Math.min(box.minX, point.x), maxX: Math.max(box.maxX, point.x),
      minY: Math.min(box.minY, point.y), maxY: Math.max(box.maxY, point.y),
    }), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
    const groundWidth = Math.max(500, bounds.maxX - bounds.minX + 200), groundDepth = Math.max(500, bounds.maxY - bounds.minY + 200);
    const groundGeometry = new THREE.PlaneGeometry(groundWidth, groundDepth);
    const groundMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(...COVERAGE_COLORS.ground) });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((bounds.minX + bounds.maxX) / 2, GROUND_LAYER.y, -(bounds.minY + bounds.maxY) / 2);
    ground.renderOrder = GROUND_LAYER.renderOrder;
    groundMaterial.depthTest = false; groundMaterial.depthWrite = false;
    auditScene.add(ground);

    const categories: SurfaceCategory[] = new Array(points.length).fill('unknown');
    const tiles: Array<{ key: string; points: number; buildMs: number; renderMs: number; triangles: number }> = [];
    const failedTiles: Array<{ key: string; error: string }> = [];
    const byKey = new Map<string, number[]>();
    points.forEach((point, index) => {
      const key = `${Math.floor(point.x / this.manifest.chunkSize)},${Math.floor(point.y / this.manifest.chunkSize)}`;
      const list = byKey.get(key);
      if (list) list.push(index); else byKey.set(key, [index]);
    });
    const chunkByKey = new Map(this.manifest.chunks.map(chunk => [chunk.key, chunk]));
    let missingChunks = 0, renders = 0, triangles = 0;
    const readCategory = (x: number, y: number): SurfaceCategory => {
      const px = Math.min(tileSize - 1, Math.max(0, Math.floor(x)));
      const py = Math.min(tileSize - 1, Math.max(0, Math.floor(y)));
      const centerOffset = (py * tileSize + px) * 4;
      const center = categoryOfPixel(pixels[centerOffset], pixels[centerOffset + 1], pixels[centerOffset + 2], pixels[centerOffset + 3]);
      // A raster seam can put a neighbouring triangle on the sampled pixel; keep the
      // 3x3 tolerance only when the centre is a background/ground/unknown pixel.
      if (center === 'road' || center === 'paint' || center === 'building' || center === 'sidewalk') return center;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x2 = Math.min(tileSize - 1, Math.max(0, px + dx)), y2 = Math.min(tileSize - 1, Math.max(0, py + dy));
          const offset = (y2 * tileSize + x2) * 4;
          const candidate = categoryOfPixel(pixels[offset], pixels[offset + 1], pixels[offset + 2], pixels[offset + 3]);
          if (candidate === 'road' || candidate === 'paint') return candidate;
          if (candidate === 'sidewalk' && center !== 'ground') return candidate;
        }
      }
      return center;
    };

    try {
      for (const [key, indices] of byKey) {
        const chunk = chunkByKey.get(key);
        if (!chunk) { missingChunks += indices.length; continue; }
        const buildStarted = performance.now();
        let group: THREE.Group | null = null;
        try {
          const data = await this.chunkDataFor(chunk);
          group = buildChunkDetails({ ...data, stops: [] }, this.quality, this.landmarkIds, this.stopHeadings, detail, this.route.name, undefined, this.terminalClearRect, this.terminalFacadeNear, this.terminalServiceZone);
          auditScene.add(group);
          this.paintCoverage(group);
          const [gx, gy] = key.split(',').map(Number);
          const centerX = gx * this.manifest.chunkSize + this.manifest.chunkSize / 2;
          const centerY = gy * this.manifest.chunkSize + this.manifest.chunkSize / 2;
          camera.position.set(centerX, 200, -centerY);
          camera.up.set(0, 0, -1);
          camera.lookAt(centerX, 0, -centerY);
          camera.updateMatrixWorld();
          const renderStarted = performance.now();
          this.renderer.setRenderTarget(target);
          this.renderer.setClearColor(0x0000ff, 1);
          this.renderer.clear(true, true, false);
          this.renderer.render(auditScene, camera);
          this.renderer.readRenderTargetPixels(target, 0, 0, tileSize, tileSize, pixels);
          this.renderer.setRenderTarget(null);
          renders++;
          triangles += this.renderer.info.render.triangles;
          const buildMs = performance.now() - buildStarted;
          const renderMs = performance.now() - renderStarted;
          for (const index of indices) {
            categories[index] = readCategory(points[index].x - gx * this.manifest.chunkSize, points[index].y - gy * this.manifest.chunkSize);
          }
          tiles.push({ key, points: indices.length, buildMs: Math.round(buildMs), renderMs: Math.round(renderMs), triangles: this.renderer.info.render.triangles });
        } finally {
          if (group) { auditScene.remove(group); this.restoreCoverage(group); disposeObject(group); }
          for (const material of this.coverageIdMaterials.values()) material.dispose();
          this.coverageIdMaterials.clear();
        }
      }
    } finally {
      target.dispose();
      groundGeometry.dispose();
      groundMaterial.dispose();
      this.renderer.setRenderTarget(previousTarget);
      this.renderer.setClearColor(previousClear, previousAlpha);
      this.auditing = previousAuditing;
    }
    return {
      categories, tiles, failedTiles, missingChunks, renders, triangles,
      quality: this.quality, detail,
      elapsedMs: Math.round(performance.now() - started),
    };
  }

  /**
   * Human-readable orthographic frame centred on an arbitrary world coordinate.
   * Builds the chunk under the point plus its eight neighbours with normal materials
   * and burns a 5 m grid, a scale bar and the coordinate into the display canvas.
   * Audit-only: it never touches the live scene or the stream.
   */
  async auditSnapshot(options: { x: number; y: number; widthMeters?: number; title?: string }) {
    const widthMeters = Math.max(20, Math.min(400, options.widthMeters ?? 120));
    const display = this.display, context = this.displayContext;
    const width = display.width, height = display.height;
    if (width < 2 || height < 2) throw new Error('Audit snapshot needs a sized display canvas');
    if (this.loadingMasked && !(await this.waitForReveal(20_000))) this.revealLoading();
    const started = performance.now();
    const aspect = width / height;
    const heightMeters = widthMeters / aspect;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xb9cdd0);
    // Share the shipped room environment so PBR materials read like the real frame
    // instead of flat-lit dark asphalt in the evidence picture.
    scene.environment = this.scene.environment;
    const groundGeometry = new THREE.PlaneGeometry(widthMeters * 3, heightMeters * 3);
    const groundMaterial = this.groundMaterial(this.quality);
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(options.x, GROUND_LAYER.y, -options.y);
    applyGroundLayer(ground, groundMaterial as THREE.Material);
    scene.add(ground);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x7d8d82, 3.4));
    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const sun = new THREE.DirectionalLight(0xffffff, 3.0);
    sun.position.set(options.x - 90, 180, -options.y + 70);
    scene.add(sun);
    const chunkByKey = new Map(this.manifest.chunks.map(chunk => [chunk.key, chunk]));
    const chunkSize = this.manifest.chunkSize;
    const gx = Math.floor(options.x / chunkSize), gy = Math.floor(options.y / chunkSize);
    const groups: THREE.Group[] = [];
    const footprints: Array<Array<{ x: number; y: number }>> = [];
    let built = 0;
    // Landmark buildings are excluded from the per-chunk building mesh and built from
    // `driving.landmarks` instead; without this group a landmark station block would be
    // invisible in the audit frame even though the shipped scene draws it.
    const landmarkGroup = buildLandmarks(this.driving.landmarks, this.quality, this.landmarkHeadings());
    scene.add(landmarkGroup);
    try {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const chunk = chunkByKey.get(`${gx + dx},${gy + dy}`);
          if (!chunk) continue;
          const data = await this.chunkDataFor(chunk);
          for (const building of data.buildings) footprints.push(building.polygon);
          const group = buildChunkDetails({ ...data, stops: [] }, this.quality, this.landmarkIds, this.stopHeadings, 'full', this.route.name, undefined, this.terminalClearRect, this.terminalFacadeNear, this.terminalServiceZone);
          setShadow(group, false);
          scene.add(group);
          groups.push(group);
          built++;
        }
      }
      const camera = new THREE.OrthographicCamera(-widthMeters / 2, widthMeters / 2, heightMeters / 2, -heightMeters / 2, 0.1, 800);
      camera.position.set(options.x, 300, -options.y);
      camera.up.set(0, 0, -1);
      camera.lookAt(options.x, 0, -options.y);
      camera.updateMatrixWorld();
      const previousAuditing = this.auditing;
      this.auditing = true;
      // Render into an offscreen target and copy the pixels bottom-up into the 2D
      // display: reading the live canvas here would race the running RAF loop.
      const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true, stencilBuffer: false });
      const pixels = new Uint8Array(width * height * 4);
      try {
        this.renderer.setRenderTarget(target);
        this.renderer.clear(true, true, false);
        this.renderer.render(scene, camera);
        this.renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
        this.renderer.setRenderTarget(null);
        const image = context.createImageData(width, height);
        for (let row = 0; row < height; row++) {
          const source = (height - 1 - row) * width * 4;
          image.data.set(pixels.subarray(source, source + width * 4), row * width * 4);
        }
        context.putImageData(image, 0, 0);
      } finally {
        target.dispose();
        this.renderer.setRenderTarget(null);
        this.auditing = previousAuditing;
      }
    } finally {
      for (const group of groups) { scene.remove(group); disposeObject(group); }
      scene.remove(landmarkGroup); disposeObject(landmarkGroup);
      groundGeometry.dispose();
      disposeMaterial(groundMaterial as THREE.Material);
    }
    // 5 m grid + 20 m scale bar + title/coordinate, matching the top-down proof frames.
    const pixelsPerMetre = width / widthMeters;
    context.strokeStyle = 'rgba(255,255,255,0.30)';
    context.lineWidth = Math.max(1, width / 1120);
    const step = 5 * pixelsPerMetre;
    for (let x = width / 2 % step; x <= width; x += step) { context.beginPath(); context.moveTo(x, 0); context.lineTo(x, height); context.stroke(); }
    for (let y = height / 2 % step; y <= height; y += step) { context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke(); }
    const barLength = 20 * pixelsPerMetre, barX = width - barLength - 28, barY = height - 28;
    context.strokeStyle = 'rgba(255,255,255,0.95)'; context.lineWidth = 4;
    context.beginPath(); context.moveTo(barX, barY); context.lineTo(barX + barLength, barY); context.stroke();
    context.beginPath(); context.moveTo(barX, barY - 7); context.lineTo(barX, barY + 7); context.moveTo(barX + barLength, barY - 7); context.lineTo(barX + barLength, barY + 7); context.stroke();
    const font = Math.max(13, Math.round(width / 64));
    context.font = `600 ${font}px sans-serif`; context.fillStyle = 'rgba(255,255,255,0.95)';
    context.textAlign = 'right'; context.fillText('20 m', barX + barLength, barY - 12);
    context.textAlign = 'left'; context.font = `600 ${font + 2}px sans-serif`;
    context.fillText(options.title ?? `审计实拍 · x=${options.x.toFixed(1)} y=${options.y.toFixed(1)}`, 18, font + 14);
    // Building footprints as a thin red outline: the identity of a dark roof over a
    // carriageway is otherwise hard to read in a top-down frame.
    const projectX = (x: number) => (x - options.x) / widthMeters * width + width / 2;
    const projectY = (y: number) => height / 2 - (y - options.y) / heightMeters * height;
    const contains = (polygon: Array<{ x: number; y: number }>, x: number, y: number) => {
      let hit = false;
      for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
        const a = polygon[index], b = polygon[previous];
        if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
      }
      return hit;
    };
    for (const polygon of footprints) {
      if (polygon.length < 3) continue;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const point of polygon) { minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x); minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y); }
      if (maxX < options.x - widthMeters / 2 || minX > options.x + widthMeters / 2 || maxY < options.y - heightMeters / 2 || minY > options.y + heightMeters / 2) continue;
      const highlight = contains(polygon, options.x, options.y);
      // Only the footprint under the audit point gets an outline; drawing every
      // building in the window would bury the one polygon that explains the frame.
      if (!highlight) continue;
      context.strokeStyle = 'rgba(255,48,48,0.98)';
      context.lineWidth = 3;
      context.beginPath();
      polygon.forEach((point, index) => {
        const px = projectX(point.x), py = projectY(point.y);
        if (index) context.lineTo(px, py); else context.moveTo(px, py);
      });
      context.closePath();
      context.stroke();
    }
    // Crosshair on the audited coordinate.
    context.strokeStyle = 'rgba(255,80,80,0.95)'; context.lineWidth = 2;
    context.beginPath(); context.arc(width / 2, height / 2, 14, 0, Math.PI * 2); context.stroke();
    context.beginPath(); context.moveTo(width / 2 - 22, height / 2); context.lineTo(width / 2 + 22, height / 2); context.moveTo(width / 2, height / 2 - 22); context.lineTo(width / 2, height / 2 + 22); context.stroke();
    return {
      dataUrl: display.toDataURL('image/png'), x: options.x, y: options.y,
      widthMeters, heightMeters: Number(heightMeters.toFixed(2)), pixelsPerMetre: Number(pixelsPerMetre.toFixed(2)),
      gridStepM: 5, scaleBarMeters: 20, chunks: built, elapsedMs: Math.round(performance.now() - started),
    };
  }

  /** Orthographic top-down proof frame with a 1 m grid and a 10 m scale bar burnt in. */
  topDownSnapshot(options: { distance?: number; widthMeters?: number; title?: string } = {}) {
    const distance = Math.max(0, Math.min(this.routeTotal, options.distance ?? 0));
    const widthMeters = Math.max(6, Math.min(120, options.widthMeters ?? 24));
    const point = this.routePointAt(distance), heading = this.tangentAt(distance);
    const canvas = this.renderer.domElement;
    const display = this.display;
    const context = this.displayContext;
    const pixelsPerMetre = display.width / widthMeters;
    const heightMeters = display.height / pixelsPerMetre;
    const camera = new THREE.OrthographicCamera(-widthMeters / 2, widthMeters / 2, heightMeters / 2, -heightMeters / 2, 0.1, 400);
    camera.position.set(point.x, 120, -point.y);
    camera.up.set(Math.cos(heading), 0, -Math.sin(heading));
    camera.lookAt(point.x, 0, -point.y);
    const previousAuditing = this.auditing;
    this.auditing = true;
    try {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, camera);
      context.clearRect(0, 0, display.width, display.height);
      context.drawImage(canvas, 0, 0, display.width, display.height);
    } finally { this.auditing = previousAuditing; }
    const width = display.width, height = display.height;
    context.strokeStyle = 'rgba(255, 255, 255, 0.28)'; context.lineWidth = Math.max(1, width / 1120);
    for (let metre = 0; metre <= Math.max(widthMeters, heightMeters); metre++) {
      const step = metre * pixelsPerMetre;
      for (const x of [width / 2 + step, width / 2 - step]) if (x >= 0 && x <= width) { context.beginPath(); context.moveTo(x, 0); context.lineTo(x, height); context.stroke(); }
      for (const y of [height / 2 + step, height / 2 - step]) if (y >= 0 && y <= height) { context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke(); }
    }
    const barLength = 10 * pixelsPerMetre;
    const barX = width - barLength - 28, barY = height - 26;
    context.strokeStyle = 'rgba(255, 255, 255, 0.95)'; context.lineWidth = 4;
    context.beginPath(); context.moveTo(barX, barY); context.lineTo(barX + barLength, barY); context.stroke();
    context.beginPath(); context.moveTo(barX, barY - 7); context.lineTo(barX, barY + 7); context.moveTo(barX + barLength, barY - 7); context.lineTo(barX + barLength, barY + 7); context.stroke();
    const font = Math.max(13, Math.round(width / 64));
    context.font = `600 ${font}px sans-serif`; context.fillStyle = 'rgba(255, 255, 255, 0.95)';
    context.textAlign = 'right'; context.fillText('10 m', barX + barLength, barY - 12);
    context.textAlign = 'left'; context.font = `600 ${font + 2}px sans-serif`;
    context.fillText(options.title ?? `正交俯视 · 1 m 网格 · 里程 ${Math.round(distance)} m`, 18, font + 14);
    return {
      dataUrl: display.toDataURL('image/png'), distance: Number(distance.toFixed(1)),
      widthMeters, heightMeters: Number(heightMeters.toFixed(2)), pixelsPerMetre: Number(pixelsPerMetre.toFixed(2)), gridStepM: 1,
    };
  }

  /** QA hook: measured K8 envelope, axles, wheel, doors, window band, windshield and fascia radii. */
  modelAudit(): K8ModelAudit & { quality: QualityLevel; placement: { position: number[]; rotationY: number } } {
    const base = measureK8Bus(this.bus);
    return {
      ...(this.bus.shell ? shellModelAudit(this.bus, base) : base),
      quality: this.quality,
      placement: { position: this.bus.root.position.toArray(), rotationY: this.bus.root.rotation.y },
    };
  }

  /** 0.9.x Phase 2-7: the GLB shell is the default skin (`?shell=off` opts out), still only high/ultra. */
  private shellActive(): boolean {
    return this.shellRequested && (this.quality === 'high' || this.quality === 'ultra');
  }

  private shellUrl(): string {
    const path = 'shell/k8-shell.glb';
    if (this.assetUrl) return this.assetUrl(path);
    return new URL(path, new URL(import.meta.env.BASE_URL, window.location.origin)).toString();
  }

  private ensureShell(): void {
    if (!this.shellActive() || this.shellRig || this.shellLoading) return;
    this.shellLoading = true;
    this.shellRequests += 1;
    const startedAt = performance.now();
    void loadShellGlb(this.shellUrl(), this.quality).then(rig => {
      this.shellRig = rig;
      if (!this.disposed && this.shellActive()) {
        applyShellToModel(this.bus, rig);
        setShadow(this.bus.root, this.shadowsOn);   // 烘焙出来的壳网格是新的，阴影标记要跟着补上
      }
    }).catch(error => {
      this.shellError = error instanceof Error ? error.message : String(error);
      console.warn('K8 GLB shell', error);
      // 0.9.x Phase 2-7：程序化车本身就是完整的（门位与壳一致），加载失败就保持它不动，
      // 只把错误记进审计钩子。0.11.2：同时告诉宿主，让玩家知道车身为什么换了。
      if (!this.disposed) this.onShellError?.(this.shellError);
    }).finally(() => {
      this.shellLoadMs = Math.round(performance.now() - startedAt);
      this.shellLoading = false;
    });
  }

  /** 0.7.0 QA: drive the shell door hinges directly (the frame loop calls the same path). */
  setShellDoors(front: number, middle: number): void {
    this.bus?.setDoors(front, middle);
  }

  /** 0.7.4 QA: shell loader state for the audit hook and tests (localhost only). */
  shellState(): { requested: boolean; active: boolean; ready: boolean; error: string | null; requests: number; loadMs: number | null; nodes?: string[]; widthWithMirrorsM?: number; doorAngles?: { front: number[]; middle: number[] } } {
    const leaves = (door: THREE.Group | undefined) => ((door?.userData.leaves as THREE.Group[] | undefined) ?? []).map(leaf => Number(leaf.rotation.y.toFixed(4)));
    return {
      requested: this.shellRequested,
      active: this.shellActive(),
      ready: Boolean(this.bus?.shell),
      error: this.shellError,
      requests: this.shellRequests,
      loadMs: this.shellLoadMs,
      nodes: this.bus?.shell?.audit.bodyNodes,
      widthWithMirrorsM: this.bus?.shell?.audit.widthWithMirrorsM,
      doorAngles: this.bus?.shell ? { front: leaves(this.bus.shell.doors.front), middle: leaves(this.bus.shell.doors.middle) } : undefined,
    };
  }

  /** 0.11.1 QA: structural check on the baked shell vertex colours (see shellColourAudit). */
  shellColourAudit(): ShellColourAudit | null {
    return this.bus?.shell ? shellColourAudit(this.bus.shell) : null;
  }

  /**
   * Vehicle-only orthographic proof frame. The whole world is hidden for the render so the
   * silhouette is unambiguous; a 1 m grid, dimension lines and a scale bar are burnt into
   * the 2D display canvas. Returns the PNG data URL plus the same measurements as modelAudit().
   */
  /** 0.4.5 evidence: stand outside the open front door and look into the lit cabin. */
  interiorView() {
    const display = this.display, context = this.displayContext;
    const width = display.width, height = display.height;
    if (width < 2 || height < 2) throw new Error('Interior view needs a sized display canvas');
    const previousTarget = this.renderer.getRenderTarget();
    const previousClear = this.renderer.getClearColor(new THREE.Color());
    const previousAlpha = this.renderer.getClearAlpha();
    const doorRotations = Object.values(this.bus.doors).flatMap(door => (door.userData.leaves as THREE.Group[] | undefined ?? []).map(leaf => leaf.rotation.clone()));
    this.bus.root.updateMatrixWorld(true);
    const cabinLight = new THREE.PointLight(0xfff1da, 9, 11, 1.6);
    cabinLight.position.copy(this.bus.root.localToWorld(new THREE.Vector3(0, 2.35, 1.2)));
    this.scene.add(cabinLight);
    try {
      this.bus.setDoors(1, 1);
      const camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 900);
      camera.position.copy(this.bus.root.localToWorld(new THREE.Vector3(-3.15, 1.75, 4.9)));
      camera.up.set(0, 1, 0);
      camera.lookAt(this.bus.root.localToWorld(new THREE.Vector3(0.9, 1.05, 2.3)));
      camera.updateMatrixWorld();
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, camera);
      context.clearRect(0, 0, width, height);
      context.drawImage(this.renderer.domElement, 0, 0, width, height);
      return { dataUrl: display.toDataURL('image/png'), width, height };
    } finally {
      this.scene.remove(cabinLight);
      cabinLight.dispose();
      this.renderer.setRenderTarget(previousTarget);
      this.renderer.setClearColor(previousClear, previousAlpha);
      let doorIndex = 0;
      for (const door of Object.values(this.bus.doors)) for (const leaf of (door.userData.leaves as THREE.Group[] | undefined ?? [])) leaf.rotation.copy(doorRotations[doorIndex++]);
    }
  }

  /**
   * 0.4.5 evidence frames for the terminal: a cutaway top view (roof slab hidden, so the
   * 7 bays / 16 parking spaces / east platform are visible) and a street-entry view from
   * the road looking under the 4.3 m slab.
   */
  terminalSnapshot(view: 'top' | 'entry') {
    const group = this.terminalGroup, layout = this.terminalLayoutData;
    if (!group || !layout) throw new Error('Terminal snapshot needs the terminal line');
    const display = this.display, context = this.displayContext;
    const width = display.width, height = display.height;
    if (width < 2 || height < 2) throw new Error('Terminal snapshot needs a sized display canvas');
    if (this.loadingMasked) throw new Error('Terminal snapshot needs the loading gate lifted first');
    const roofParts: Array<{ object: THREE.Object3D; visible: boolean }> = [];
    const cutawayParts = new Set(['场站顶棚', '场站顶棚底面', '屋顶设备', '场站女儿墙', '场站檐口', '场站檐口暗缝']);
    group.traverse(object => { if (cutawayParts.has(object.name)) roofParts.push({ object, visible: object.visible }); });
    const previousTarget = this.renderer.getRenderTarget();
    const previousClear = this.renderer.getClearColor(new THREE.Color());
    const previousAlpha = this.renderer.getClearAlpha();
    const previousFog = this.scene.fog;
    try {
      if (view === 'top') for (const part of roofParts) part.object.visible = false;
      const tangent = { x: Math.cos(layout.heading), y: Math.sin(layout.heading) };
      const right = { x: Math.sin(layout.heading), y: -Math.cos(layout.heading) };
      const at = (along: number, lateral: number) => ({
        x: layout.anchor.x + tangent.x * along + right.x * lateral,
        y: layout.anchor.y + tangent.y * along + right.y * lateral,
      });
      const alongCenter = (layout.footprint.alongFromM + layout.footprint.alongToM) / 2;
      const lateralCenter = (layout.footprint.lateralFromM + layout.footprint.lateralToM) / 2;
      const center = at(alongCenter, lateralCenter);
      let camera: THREE.Camera;
      let ppm = 0;
      if (view === 'top') {
        const halfWidth = 78;
        const halfHeight = halfWidth / (width / height);
        const ortho = new THREE.OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, 0.1, 900);
        ortho.position.set(center.x, 260, -center.y);
        ortho.up.set(0, 0, -1);
        ortho.lookAt(center.x, 0, -center.y);
        ortho.updateMatrixWorld();
        camera = ortho;
        ppm = width / (halfWidth * 2);
        this.scene.fog = null;
      } else {
        const eye = at(-34, -5.2);
        const target = at(0, layout.platform.lateralM - 2);
        const perspective = new THREE.PerspectiveCamera(62, width / height, 0.1, 1200);
        perspective.position.set(eye.x, 1.7, -eye.y);
        perspective.up.set(0, 1, 0);
        perspective.lookAt(target.x, 2.4, -target.y);
        perspective.updateMatrixWorld();
        camera = perspective;
      }
      this.renderer.setRenderTarget(null);
      this.renderer.setClearColor(0x9fc3dd, 1);
      this.renderer.clear(true, true, false);
      this.renderer.render(this.scene, camera);
      context.clearRect(0, 0, width, height);
      context.drawImage(this.renderer.domElement, 0, 0, width, height);
      if (view === 'top') {
        // Burn the three acceptance facts into the evidence frame.
        const toScreen = (along: number, lateral: number) => {
          const point = at(along, lateral);
          return { x: width / 2 + (point.x - center.x) * ppm, y: height / 2 + (-point.y + center.y) * ppm };
        };
        const label = (text: string, along: number, lateral: number) => {
          const spot = toScreen(along, lateral);
          context.font = '600 20px sans-serif';
          const textWidth = context.measureText(text).width;
          context.fillStyle = 'rgba(16, 24, 32, 0.82)';
          context.fillRect(spot.x - textWidth / 2 - 8, spot.y - 15, textWidth + 16, 30);
          context.fillStyle = '#f2f6f7';
          context.textAlign = 'center';
          context.fillText(text, spot.x, spot.y + 7);
        };
        context.fillStyle = 'rgba(16, 24, 32, 0.82)';
        context.fillRect(16, 14, 470, 34);
        context.fillStyle = '#f2f6f7';
        context.textAlign = 'left';
        context.font = '600 20px sans-serif';
        context.fillText('皇庭广场架空层场站 · 剖视俯视（顶板隐藏）', 26, 38);
        label('东侧站台', 0, layout.platform.lateralM);
        label('7 个纵列发车位', -18, layout.bays[0].lateralM);
        label('16 个停车位', -24, layout.parking[0].lateralM);
      }
      return { view, dataUrl: display.toDataURL('image/png'), width, height };
    } finally {
      for (const part of roofParts) part.object.visible = part.visible;
      this.scene.fog = previousFog;
      this.renderer.setRenderTarget(previousTarget);
      this.renderer.setClearColor(previousClear, previousAlpha);
    }
  }

  /**
   * 0.7.2 service-apron gate: the terminal chunk must carry the three named batches built
   * from the 6 m service width. Geometry offsets are fixed by the unit gate; this proves
   * the batches survive the Worker path and the LOD layering.
   */
  terminalServiceAudit() {
    const zone = this.terminalServiceZone;
    if (!zone) return { enabled: false as const, zone: null, meshes: [] as Array<{ name: string; triangles: number }>, totalTriangles: 0 };
    const meshes: Array<{ name: string; triangles: number }> = [];
    this.scene.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || !mesh.name.startsWith('terminal service ')) return;
      const geometry = mesh.geometry as THREE.BufferGeometry;
      const index = geometry.getIndex();
      const position = geometry.getAttribute('position');
      meshes.push({ name: mesh.name, triangles: Math.round((index?.count ?? position?.count ?? 0) / 3) });
    });
    meshes.sort((a, b) => a.name.localeCompare(b.name));
    return { enabled: true as const, zone, meshes, totalTriangles: meshes.reduce((sum, mesh) => sum + mesh.triangles, 0) };
  }

  /**
   * 0.4.18 facade gate: from the shipped follow camera (15 m behind, 6 m high) and from
   * the 1.7 m road-side street view, sample the right half of the frame and count which
   * structure class each ray hits first. 柱 / 檐口 / 栏杆 must all be identifiable in both
   * views, and no wall may fill the sampled view (`wallShare`).
   */
  terminalFacadeAudit() {
    const layout = this.terminalLayoutData;
    const group = this.terminalGroup;
    const counts = group ? terminalObjectCounts(group) : {};
    const walls = Object.keys(counts).filter(name => name.includes('墙'));
    if (!layout || !group || !this.lastSnapshot) {
      return { enabled: false, counts, walls, views: null };
    }
    const snapshot = this.lastSnapshot;
    const travel = new THREE.Vector3(Math.cos(snapshot.heading), 0, -Math.sin(snapshot.heading));
    const right = new THREE.Vector3(Math.sin(snapshot.heading), 0, Math.cos(snapshot.heading));
    const bus = new THREE.Vector3(snapshot.x, 0, -snapshot.y);
    const tangent = { x: Math.cos(layout.heading), y: Math.sin(layout.heading) };
    const normalRight = { x: Math.sin(layout.heading), y: -Math.cos(layout.heading) };
    const at = (along: number, lateral: number) => ({
      x: layout.anchor.x + tangent.x * along + normalRight.x * lateral,
      y: layout.anchor.y + tangent.y * along + normalRight.y * lateral,
    });
    const entryEye = at(-34, -5.2), entryTarget = at(0, layout.platform.lateralM - 2);
    const cameras: Record<string, { eye: THREE.Vector3; target: THREE.Vector3 }> = {
      follow: {
        eye: bus.clone().addScaledVector(travel, -15).addScaledVector(right, 1.9).setY(6.0),
        target: bus.clone().addScaledVector(travel, 30).addScaledVector(right, -0.3).setY(1.7),
      },
      street: {
        eye: new THREE.Vector3(entryEye.x, 1.7, -entryEye.y),
        target: new THREE.Vector3(entryTarget.x, 2.4, -entryTarget.y),
      },
    };
    const aspect = Math.max(1, this.display.width) / Math.max(1, this.display.height);
    const raycaster = new THREE.Raycaster();
    const views: Record<string, { columns: number; eaves: number; railings: number; signs: number; wallShare: number; rays: number; nearestStructureM: number | null; samples: Record<string, number> }> = {};
    for (const [name, cameraPlan] of Object.entries(cameras)) {
      const camera = new THREE.PerspectiveCamera(58, aspect, 0.1, 1200);
      camera.position.copy(cameraPlan.eye);
      camera.up.set(0, 1, 0);
      camera.lookAt(cameraPlan.target);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      const view = { columns: 0, eaves: 0, railings: 0, signs: 0, wallShare: 0, rays: 0, nearestStructureM: null as number | null, samples: {} as Record<string, number> };
      let wallRays = 0;
      for (let ix = 0; ix <= 24; ix++) {
        for (let iy = 0; iy <= 14; iy++) {
          // Right half of the frame, slightly inset so the HUD/edge pixels never count.
          const ndc = new THREE.Vector2(0.02 + (ix / 24) * 0.94, -0.78 + (iy / 14) * 1.56);
          raycaster.setFromCamera(ndc, camera);
          const hit = raycaster.intersectObject(group, true)[0];
          view.rays++;
          if (!hit) continue;
          const hitName = hit.object.name || '(unnamed)';
          view.samples[hitName] = (view.samples[hitName] ?? 0) + 1;
          const structure = hitName.startsWith('场站立柱') || hitName.startsWith('场站檐口') || hitName.startsWith('场站栏杆') || hitName.startsWith('场站站名');
          if (structure && (view.nearestStructureM === null || hit.distance < view.nearestStructureM)) view.nearestStructureM = Number(hit.distance.toFixed(1));
          if (hitName.startsWith('场站立柱')) view.columns++;
          else if (hitName.startsWith('场站檐口')) view.eaves++;
          else if (hitName.startsWith('场站栏杆')) view.railings++;
          else if (hitName.startsWith('场站站名')) view.signs++;
          if (hitName.includes('墙')) wallRays++;
        }
      }
      view.wallShare = Number((wallRays / view.rays).toFixed(3));
      views[name] = view;
    }
    return { enabled: true, counts, walls, views };
  }

  /**
   * 0.4.5 terminal gate: the 皇庭广场 架空层 structure must exist on the M198 inbound
   * line (roof, 7 departure bays, 16 parking spaces, east platform) and the boarding
   * point must sit inside the platform / off the live lane.
   */
  terminalAudit() {
    const layout = this.terminalLayoutData;
    const group = this.terminalGroup;
    if (!layout || !group) {
      return { enabled: false, roof: 0, departureBays: 0, parkingSpaces: 0, eastPlatforms: 0, columns: 0, spec: TERMINAL_SPEC };
    }
    const counts = terminalObjectCounts(group);
    return {
      enabled: true,
      stopName: layout.stopName,
      roof: counts['场站顶棚'] ?? 0,
      departureBays: counts['发车位标线'] ?? 0,
      parkingSpaces: counts['停车位'] ?? 0,
      eastPlatforms: counts['东侧站台'] ?? 0,
      columns: counts['场站立柱'] ?? 0,
      beams: counts['顶棚梁'] ?? 0,
      skylights: counts['场站天窗'] ?? 0,
      terminalSigns: counts['场站站名'] ?? 0,
      roofSegments: layout.roofPlan.segments.length,
      readability: terminalReadability(layout),
      platformPaint: terminalPlatformPaintAudit(layout, group),
      footprintAreaM2: Number(layout.footprint.areaM2.toFixed(2)),
      specAreaM2: TERMINAL_SPEC.areaM2,
      specClearHeightM: TERMINAL_SPEC.clearHeightM,
      boardingInsidePlatform: layout.boarding.insidePlatform,
      boardingLaneDistanceM: Number(layout.boarding.laneDistanceM.toFixed(3)),
      stopLaneHalfWidthM: Number(((this.route.stops[0].laneWidth ?? 3.5) / 2).toFixed(3)),
      frozenStopInsideFootprint: layout.frozenStop.lateralM > layout.footprint.lateralFromM && layout.frozenStop.lateralM < layout.footprint.lateralToM,
      platformContainsFrozenStop: layout.platformContainsFrozenStop,
      spec: TERMINAL_SPEC,
    };
  }

  /**
   * 0.4.20 W66-3 gate: every chunk building inside the terminal's near radius must carry
   * at least one named window band (`近景窗带`). Distant blocks are deliberately excluded.
   */
  facadeAudit() {
    let nearBuildings = 0, banded = 0, bands = 0;
    // 0.5.4: the window bands live in the near-detail layer, a child of the base chunk,
    // so the audit must walk the whole scene tree instead of only its direct children.
    this.scene.traverse(child => {
      const facade = child.userData?.facade as { nearBuildings?: number; banded?: number; bands?: number } | undefined;
      if (!facade) return;
      nearBuildings += facade.nearBuildings ?? 0;
      banded += facade.banded ?? 0;
      bands += facade.bands ?? 0;
    });
    return {
      enabled: Boolean(this.terminalFacadeNear),
      radiusM: this.terminalFacadeNear?.radiusM ?? 0,
      nearBuildings, banded, bands,
      allBanded: nearBuildings > 0 && banded === nearBuildings,
    };
  }

  /**
   * 0.4.5 interior gate: render the cabin in isolation from the door side. The body
   * shell, doors and world are hidden, so every non-background pixel inside the
   * projected body rectangle is interior geometry. Also counts the named parts.
   */
  interiorAudit() {
    const counts: Record<string, number> = {};
    // 0.6.2: the cabin meshes are merged by material; the part inventory recorded at build
    // time (before the merge) is what the audit counts, the isolated render still uses the
    // merged meshes (they stay tagged `interior`).
    const recorded = this.bus.root.userData.interiorParts as Record<string, number> | undefined;
    if (recorded) for (const [name, count] of Object.entries(recorded)) counts[name] = count;
    else this.bus.root.traverse(object => {
      if (!object.name) return;
      counts[object.name] = (counts[object.name] ?? 0) + 1;
    });
    const display = this.display, context = this.displayContext;
    const width = display.width, height = display.height;
    if (width < 2 || height < 2) throw new Error('Interior audit needs a sized display canvas');
    if (this.loadingMasked) throw new Error('Interior audit needs the loading gate lifted first');
    const plan = planOrthographicView('side', { face: 'door' });
    const aspect = width / height;
    const { viewWidthMeters, viewHeightMeters } = fitOrthographicFrame(plan, aspect);
    const pixelsPerMetre = width / viewWidthMeters;
    const previousAuditing = this.auditing;
    const previousTarget = this.renderer.getRenderTarget();
    const previousClear = this.renderer.getClearColor(new THREE.Color());
    const previousAlpha = this.renderer.getClearAlpha();
    const previousFog = this.scene.fog;
    const previousSun = this.sun.position.clone();
    const previousSunTarget = this.sunTarget.position.clone();
    const previousRootPosition = this.bus.root.position.clone();
    const previousRootRotation = this.bus.root.rotation.clone();
    const previousBodyPosition = this.bus.body.position.clone();
    const previousBodyRotation = this.bus.body.rotation.clone();
    const doorRotations = Object.values(this.bus.doors).flatMap(door => (door.userData.leaves as THREE.Group[] | undefined ?? []).map(leaf => leaf.rotation.clone()));
    const hiddenWorld: Array<{ object: THREE.Object3D; visible: boolean }> = [];
    const hiddenParts: Array<{ object: THREE.Object3D; visible: boolean }> = [];
    let rendererResized = false;
    this.auditing = true;
    try {
      for (const child of this.scene.children) {
        if (child === this.bus.root || (child as THREE.Light).isLight) continue;
        hiddenWorld.push({ object: child, visible: child.visible });
        child.visible = false;
      }
      this.scene.fog = null;
      this.bus.root.visible = true;
      this.bus.root.position.set(0, 0, 0);
      this.bus.root.rotation.set(0, 0, 0);
      this.bus.body.position.set(0, 0, 0);
      this.bus.body.rotation.set(0, 0, 0);
      this.bus.setDoors(1, 1);
      this.sun.position.set(-260, 300, 120);
      this.sunTarget.position.set(0, 0, 0);
      this.sunTarget.updateMatrixWorld();
      this.bus.root.traverse(object => {
        if (!(object as THREE.Mesh).isMesh) return;
        hiddenParts.push({ object, visible: object.visible });
        object.visible = object.userData.interior === true;
      });
      this.bus.root.updateMatrixWorld(true);
      const camera = new THREE.OrthographicCamera(-viewWidthMeters / 2, viewWidthMeters / 2, viewHeightMeters / 2, -viewHeightMeters / 2, 0.1, 100);
      camera.position.fromArray(plan.camera.position);
      camera.up.fromArray(plan.camera.up);
      camera.lookAt(...plan.camera.lookAt);
      camera.updateMatrixWorld();
      if (this.renderer.domElement.width !== width || this.renderer.domElement.height !== height) {
        this.renderer.setSize(width, height, false);
        rendererResized = true;
      }
      this.renderer.setRenderTarget(null);
      this.renderer.setClearColor(0x00ff00, 1);
      this.renderer.clear(true, true, false);
      this.renderer.render(this.scene, camera);
      context.clearRect(0, 0, width, height);
      context.drawImage(this.renderer.domElement, 0, 0, width, height);
      const pixels = context.getImageData(0, 0, width, height).data;
      const centerX = width / 2, centerY = height / 2;
      const groundY = centerY + 1.6 * pixelsPerMetre;
      const halfLengthPx = 10.49 / 2 * pixelsPerMetre;
      const x0 = Math.max(0, Math.floor(centerX - halfLengthPx)), x1 = Math.min(width - 1, Math.ceil(centerX + halfLengthPx));
      const y0 = Math.max(0, Math.floor(groundY - 3.2 * pixelsPerMetre)), y1 = Math.min(height - 1, Math.ceil(groundY));
      let interiorPixels = 0, bodyPixels = 0;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          bodyPixels++;
          const index = (y * width + x) * 4;
          const isBackground = pixels[index] < 8 && pixels[index + 1] > 247 && pixels[index + 2] < 8;
          if (!isBackground) interiorPixels++;
        }
      }
      return {
        counts,
        seats: counts['座椅'] ?? 0,
        verticalPoles: counts['扶手立杆'] ?? 0,
        horizontalBars: counts['扶手横杆'] ?? 0,
        floor: counts['地板'] ?? 0,
        windowLiners: counts['侧窗内壁'] ?? 0,
        frontSigns: counts['前部线路牌'] ?? 0,
        cardReaders: counts['刷卡机'] ?? 0,
        ratio: bodyPixels > 0 ? Number((interiorPixels / bodyPixels).toFixed(4)) : 0,
        interiorPixels,
        bodyPixels,
        dataUrl: display.toDataURL('image/png'),
      };
    } finally {
      for (const item of hiddenParts) item.object.visible = item.visible;
      for (const item of hiddenWorld) item.object.visible = item.visible;
      this.scene.fog = previousFog;
      this.renderer.setRenderTarget(previousTarget);
      this.renderer.setClearColor(previousClear, previousAlpha);
      if (rendererResized) this.renderer.setSize(width, height, false);
      this.bus.root.position.copy(previousRootPosition);
      this.bus.root.rotation.copy(previousRootRotation);
      this.bus.body.position.copy(previousBodyPosition);
      this.bus.body.rotation.copy(previousBodyRotation);
      let doorIndex = 0;
      for (const door of Object.values(this.bus.doors)) for (const leaf of (door.userData.leaves as THREE.Group[] | undefined ?? [])) leaf.rotation.copy(doorRotations[doorIndex++]);
      this.sun.position.copy(previousSun);
      this.sunTarget.position.copy(previousSunTarget);
      this.sunTarget.updateMatrixWorld();
      this.auditing = previousAuditing;
    }
  }

  orthographicSnapshot(
    view: OrthographicView,
    options: { widthMeters?: number; heightMeters?: number; title?: string; doorsOpen?: boolean; face?: 'door' | 'far' } = {},
  ) {
    const display = this.display, context = this.displayContext;
    const width = display.width, height = display.height;
    if (width < 2 || height < 2) throw new Error('Orthographic snapshot needs a sized display canvas');
    // While the 0.3.5 gate is up the whole scene is painted with identity colours, so a
    // proof frame taken now would be a flat fake. Fail loudly instead of shipping it.
    if (this.loadingMasked) throw new Error('Orthographic snapshot needs the loading gate lifted first');
    const plan = planOrthographicView(view, { widthMeters: options.widthMeters, heightMeters: options.heightMeters, face: options.face });
    const aspect = width / height;
    const { viewWidthMeters, viewHeightMeters } = fitOrthographicFrame(plan, aspect);
    const pixelsPerMetre = width / viewWidthMeters;
    // 1 = the model's 72° swing; the door leaves are the only moving part.
    const doorsOpen = options.doorsOpen === true;

    const previousAuditing = this.auditing;
    const previousTarget = this.renderer.getRenderTarget();
    const previousClear = this.renderer.getClearColor(new THREE.Color());
    const previousAlpha = this.renderer.getClearAlpha();
    const previousFog = this.scene.fog;
    const previousSun = this.sun.position.clone();
    const previousSunTarget = this.sunTarget.position.clone();
    const previousRootPosition = this.bus.root.position.clone();
    const previousRootRotation = this.bus.root.rotation.clone();
    const previousBodyPosition = this.bus.body.position.clone();
    const previousBodyRotation = this.bus.body.rotation.clone();
    const previousBusVisible = this.bus.root.visible;
    const doorRotations = Object.values(this.bus.doors).flatMap(door => (door.userData.leaves as THREE.Group[] | undefined ?? []).map(leaf => leaf.rotation.clone()));
    const hidden: Array<{ object: THREE.Object3D; visible: boolean }> = [];
    let rendererResized = false;
    this.auditing = true;
    try {
      for (const child of this.scene.children) {
        if (child === this.bus.root || (child as THREE.Light).isLight) continue;
        hidden.push({ object: child, visible: child.visible });
        child.visible = false;
      }
      this.scene.fog = null;
      this.bus.root.visible = true;
      this.bus.root.position.set(0, 0, 0);
      this.bus.root.rotation.set(0, view === 'top' ? Math.PI / 2 : 0, 0);
      this.bus.body.position.set(0, 0, 0);
      this.bus.body.rotation.set(0, 0, 0);
      this.bus.setDoors(doorsOpen ? 1 : 0, doorsOpen ? 1 : 0);
      // The side frames light the body side they look at: -X is the door side (right
      // of the bus) since 0.4.2, +X is the far side. Top/front keep the shipped key
      // light and therefore identical pixels.
      const sunPosition: readonly [number, number, number] = view === 'side'
        ? (options.face === 'far' ? [260, 300, 120] : [-260, 300, 120])
        : [-210, 300, 160];
      this.sun.position.set(...sunPosition);
      this.sunTarget.position.set(0, 0, 0);
      this.sunTarget.updateMatrixWorld();
      this.bus.root.updateMatrixWorld(true);

      const camera = new THREE.OrthographicCamera(-viewWidthMeters / 2, viewWidthMeters / 2, viewHeightMeters / 2, -viewHeightMeters / 2, 0.1, 100);
      camera.position.fromArray(plan.camera.position);
      camera.up.fromArray(plan.camera.up);
      camera.lookAt(...plan.camera.lookAt);
      camera.updateMatrixWorld();
      if (this.renderer.domElement.width !== width || this.renderer.domElement.height !== height) {
        this.renderer.setSize(width, height, false);
        rendererResized = true;
      }
      this.renderer.setRenderTarget(null);
      this.renderer.setClearColor(0x101820, 1);
      this.renderer.clear(true, true, false);
      this.renderer.render(this.scene, camera);
      context.clearRect(0, 0, width, height);
      context.drawImage(this.renderer.domElement, 0, 0, width, height);

      const audit = measureK8Bus(this.bus);
      const centerX = width / 2, centerY = height / 2;
      const groundY = centerY + 1.6 * pixelsPerMetre;
      const halfLengthPx = audit.dimensions.lengthM / 2 * pixelsPerMetre;
      const halfWidthPx = audit.dimensions.widthM / 2 * pixelsPerMetre;
      const titleFont = Math.max(15, Math.round(width / 52));
      const labelFont = Math.max(12, Math.round(width / 78));
      context.save();
      context.lineWidth = Math.max(1, width / 1400);
      // 1 m grid: verticals on the centreline, horizontals on the ground line (front/side) or centre (top).
      const gridOriginY = plan.gridOrigin === 'ground' ? groundY : centerY;
      for (let metre = -40; metre <= 40; metre++) {
        const gridX = centerX + metre * pixelsPerMetre;
        if (gridX >= 0 && gridX <= width) {
          context.strokeStyle = metre === 0 ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.14)';
          context.beginPath(); context.moveTo(gridX, 0); context.lineTo(gridX, height); context.stroke();
        }
        const gridY = gridOriginY - metre * pixelsPerMetre;
        if (gridY >= 0 && gridY <= height) {
          context.strokeStyle = metre === 0 ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.14)';
          context.beginPath(); context.moveTo(0, gridY); context.lineTo(width, gridY); context.stroke();
        }
      }
      // Dimension lines: length/width for the top view, height/width for the front view,
      // height/overhangs/wheelbase for the side view.
      context.strokeStyle = 'rgba(255,214,102,0.95)'; context.fillStyle = 'rgba(255,214,102,0.95)';
      context.lineWidth = 2; context.font = `600 ${labelFont}px sans-serif`;
      const dimensionLine = (x1: number, y1: number, x2: number, y2: number, label: string, labelX: number, labelY: number) => {
        context.beginPath(); context.moveTo(x1, y1); context.lineTo(x2, y2); context.stroke();
        for (const [x, y] of [[x1, y1], [x2, y2]]) {
          context.beginPath(); context.moveTo(x - 5, y - 5); context.lineTo(x, y); context.lineTo(x + 5, y - 5); context.stroke();
        }
        context.textAlign = 'center'; context.textBaseline = 'middle';
        context.fillText(label, labelX, labelY);
      };
      // Side-view labels sit over bus paint and windows, so they get a dark plate.
      const plateLabel = (text: string, x: number, y: number, align: CanvasTextAlign = 'center', rotate = 0) => {
        const metrics = context.measureText(text);
        const plateWidth = metrics.width + 10, plateHeight = labelFont + 6;
        context.save();
        context.translate(x, y); context.rotate(rotate);
        context.fillStyle = 'rgba(8, 14, 20, 0.84)';
        context.fillRect(align === 'left' ? 0 : align === 'right' ? -plateWidth : -plateWidth / 2, -plateHeight / 2, plateWidth, plateHeight);
        context.fillStyle = 'rgba(255,214,102,0.98)';
        context.textAlign = align; context.textBaseline = 'middle';
        context.fillText(text, 0, 0);
        context.restore();
        context.fillStyle = 'rgba(255,214,102,0.95)'; context.textAlign = 'center'; context.textBaseline = 'middle';
      };
      if (view === 'top') {
        const y = centerY - halfWidthPx - 26;
        dimensionLine(centerX - halfLengthPx, y, centerX + halfLengthPx, y, `长 ${audit.dimensions.lengthM.toFixed(2)} m`, centerX, y - labelFont);
        const x = centerX + halfLengthPx + 26;
        dimensionLine(x, centerY - halfWidthPx, x, centerY + halfWidthPx, `宽 ${audit.dimensions.widthM.toFixed(2)} m`, x - 46, centerY);
      } else if (view === 'front') {
        const x = centerX - halfWidthPx - 26;
        dimensionLine(x, groundY, x, groundY - audit.dimensions.heightM * pixelsPerMetre, `高 ${audit.dimensions.heightM.toFixed(2)} m`, x - 12, groundY - audit.dimensions.heightM * pixelsPerMetre / 2);
        const y = groundY + 26;
        dimensionLine(centerX - halfWidthPx, y, centerX + halfWidthPx, y, `宽 ${audit.dimensions.widthM.toFixed(2)} m`, centerX, y - labelFont * 0.8);
      } else {
        // plan.screenRightZ fixes which body axis points right on screen: the door
        // side (-X camera) puts +Z on the right, the far side puts -Z on the right.
        const zToScreen = (z: number) => centerX + plan.screenRightZ * z * pixelsPerMetre;
        const frontBumperX = zToScreen(audit.dimensions.lengthM / 2);
        const rearBumperX = zToScreen(-audit.dimensions.lengthM / 2);
        const frontAxleX = zToScreen(audit.axles.frontAxleZ), rearAxleX = zToScreen(audit.axles.rearAxleZ);
        const bodyTopY = groundY - audit.dimensions.heightM * pixelsPerMetre;
        // Overall height in the outer margin, clear of the silhouette.
        const heightX = Math.max(12, Math.min(frontBumperX, rearBumperX) - 24);
        dimensionLine(heightX, groundY, heightX, bodyTopY, '', heightX, groundY);
        plateLabel(`高 ${audit.dimensions.heightM.toFixed(2)} m`, heightX + 8, bodyTopY - labelFont * 0.9, 'left');
        // Overhang / wheelbase row directly under the ground line.
        const axleRowY = groundY + labelFont * 3.4;
        dimensionLine(frontBumperX, axleRowY, frontAxleX, axleRowY, '', frontBumperX, axleRowY);
        plateLabel(`前悬 ${audit.axles.frontOverhangM.toFixed(2)} m`, (frontBumperX + frontAxleX) / 2, axleRowY - labelFont * 1.2);
        dimensionLine(frontAxleX, axleRowY, rearAxleX, axleRowY, '', frontAxleX, axleRowY);
        plateLabel(`轴距 ${audit.axles.wheelbaseM.toFixed(2)} m`, (frontAxleX + rearAxleX) / 2, axleRowY - labelFont * 1.2);
        dimensionLine(rearAxleX, axleRowY, rearBumperX, axleRowY, '', rearAxleX, axleRowY);
        plateLabel(`后悬 ${audit.axles.rearOverhangM.toFixed(2)} m`, (rearAxleX + rearBumperX) / 2, axleRowY - labelFont * 1.2);
        // Overall length row below the overhangs.
        const lengthRowY = axleRowY + labelFont * 3.0;
        dimensionLine(frontBumperX, lengthRowY, rearBumperX, lengthRowY, '', frontBumperX, lengthRowY);
        plateLabel(`长 ${audit.dimensions.lengthM.toFixed(2)} m`, centerX, lengthRowY + labelFont * 1.4);
        if (doorsOpen) {
          // Second frame: the leaves are visibly swung inward, so the openings can be
          // measured against the grid — width on top, height at the rear edge,
          // threshold at the front edge. All values come from measureK8Bus().
          for (const [name, door] of [['前门', audit.doors.front], ['中门', audit.doors.middle]] as const) {
            const openingLeftX = zToScreen(door.centerZM + door.widthM / 2);
            const openingRightX = zToScreen(door.centerZM - door.widthM / 2);
            const openingTopY = groundY - (door.thresholdM + door.heightM) * pixelsPerMetre;
            const thresholdY = groundY - door.thresholdM * pixelsPerMetre;
            dimensionLine(openingLeftX, openingTopY - 12, openingRightX, openingTopY - 12, '', openingLeftX, openingTopY);
            plateLabel(`${name}净宽 ${door.widthM.toFixed(2)} m`, (openingLeftX + openingRightX) / 2, openingTopY - 12 - labelFont * 1.1);
            dimensionLine(openingRightX, thresholdY, openingRightX, openingTopY, '', openingRightX, openingTopY);
            plateLabel(`${name}门高 ${door.heightM.toFixed(2)} m`, openingRightX - 9, (thresholdY + openingTopY) / 2, 'center', -Math.PI / 2);
            dimensionLine(openingLeftX, groundY, openingLeftX, thresholdY, '', openingLeftX, groundY);
            plateLabel(`门槛 ${(door.thresholdM * 1000).toFixed(0)} mm`, openingLeftX + 8, (groundY + thresholdY) / 2, 'left');
          }
        }
      }
      // Scale bar and title.
      const scaleBarMeters = plan.scaleBarMeters;
      const barLength = scaleBarMeters * pixelsPerMetre, barX = width - barLength - 26, barY = height - 28;
      context.strokeStyle = 'rgba(255,255,255,0.95)'; context.fillStyle = 'rgba(255,255,255,0.95)'; context.lineWidth = 4;
      context.beginPath(); context.moveTo(barX, barY); context.lineTo(barX + barLength, barY); context.stroke();
      for (const x of [barX, barX + barLength]) { context.beginPath(); context.moveTo(x, barY - 7); context.lineTo(x, barY + 7); context.stroke(); }
      context.font = `600 ${labelFont}px sans-serif`; context.textAlign = 'right'; context.textBaseline = 'alphabetic';
      context.fillText(`${scaleBarMeters} m`, barX + barLength, barY - 12);
      context.textAlign = 'left'; context.font = `600 ${titleFont}px sans-serif`;
      const defaultTitle = view === 'front'
        ? `${plan.defaultTitle} · 前挡倾角 ${audit.windshield.rakeDeg.toFixed(0)}°`
        : plan.defaultTitle;
      context.fillText(options.title ?? defaultTitle, 18, titleFont + 14);
      context.font = `500 ${labelFont}px sans-serif`; context.fillStyle = 'rgba(255,255,255,0.72)';
      const doorNote = doorsOpen ? ` · 门开 ${audit.doors.front.swingDeg}°` : '';
      context.fillText(`${audit.dimensions.lengthM.toFixed(2)} × ${audit.dimensions.widthM.toFixed(2)} × ${audit.dimensions.heightM.toFixed(2)} m · 轮径 ${audit.wheel.diameterM.toFixed(2)} m · 比例尺 ${(pixelsPerMetre).toFixed(1)} px/m${doorNote}`, 18, titleFont + 14 + labelFont + 6);
      context.restore();
      return {
        view, doorsOpen, dataUrl: display.toDataURL('image/png'),
        widthMeters: Number(viewWidthMeters.toFixed(2)), heightMeters: Number(viewHeightMeters.toFixed(2)),
        pixelsPerMetre: Number(pixelsPerMetre.toFixed(2)), gridStepM: 1, scaleBarMeters,
        audit,
      };
    } finally {
      for (const { object, visible } of hidden) object.visible = visible;
      this.scene.fog = previousFog;
      this.sun.position.copy(previousSun);
      this.sunTarget.position.copy(previousSunTarget);
      this.sunTarget.updateMatrixWorld();
      this.bus.root.position.copy(previousRootPosition);
      this.bus.root.rotation.copy(previousRootRotation);
      this.bus.root.visible = previousBusVisible;
      this.bus.body.position.copy(previousBodyPosition);
      this.bus.body.rotation.copy(previousBodyRotation);
      let index = 0;
      for (const door of Object.values(this.bus.doors)) for (const leaf of (door.userData.leaves as THREE.Group[] | undefined ?? [])) leaf.rotation.copy(doorRotations[index++]);
      this.bus.root.updateMatrixWorld(true);
      this.renderer.setRenderTarget(previousTarget);
      this.renderer.setClearColor(previousClear, previousAlpha);
      if (rendererResized) this.resize();
      this.auditing = previousAuditing;
    }
  }

  private createBlobShadow() {
    const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
    const context = canvas.getContext('2d')!;
    const gradient = context.createRadialGradient(64, 64, 8, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(0,0,0,.5)'); gradient.addColorStop(0.62, 'rgba(0,0,0,.25)'); gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient; context.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(canvas);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 11.6), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.02; this.scene.add(mesh);
    return { mesh, texture };
  }

  private makeStream(onError: (error: Error) => void) {
    return new ChunkStream<THREE.Group>(
      this.manifest.chunks,
      async (chunk: ChunkDescriptor, _signal: AbortSignal, detail: ChunkDetail) => this.buildChunk(await this.chunkDataFor(chunk), detail),
      group => this.unloadChunk(group), () => {}, (error, attempts) => {
        // 0.5.1: a single dropped request is retried by the stream; do not turn it into a
        // player-facing error until it has failed repeatedly.
        if (attempts < 3) return;
        console.error('bus chunk failed', error);
        onError(error);
      }, 3,
    );
  }

  /**
   * One fetch entry for both transports. Bundle packs resolve the chunk from its 2 km
   * bundle (the first consumer of that bundle pays and reports the download/parse), and
   * anything without a bundle keeps the original per-chunk request.
   */
  private loadChunkData(chunk: ChunkDescriptor): Promise<TimedChunk> {
    if (this.bundlePhase && this.bundles && chunk.bundle) {
      return this.bundles.chunk(chunk.bundle, chunk.key, undefined, this.assetUrl).then(result => ({
        data: result.data, networkMs: result.networkMs, parseMs: result.parseMs, bytes: result.bytes, first: result.first,
      }));
    }
    return loadChunkTimed(chunk, new AbortController().signal, this.assetUrl);
  }

  /** Shared fetch cache: mesh building and the all-chunks preload never fetch twice. */
  private chunkDataFor(chunk: ChunkDescriptor): Promise<ChunkData> {
    const cached = this.chunkData.get(chunk.key);
    if (cached) return Promise.resolve(cached);
    const pending = this.chunkDataPending.get(chunk.key);
    if (pending) return pending;
    const promise = this.loadChunkData(chunk).then(result => {
      // A bundle is one request: only its first consumer reports the download. Single
      // chunk files (legacy packs, and the first-drive phase) report every chunk.
      if (result.first !== false) recordFetch(result.networkMs, result.parseMs, result.bytes);
      if (this.disposed) return result.data;
      this.chunkData.set(chunk.key, result.data);
      this.buildingNames.addChunk(result.data.key, result.data.buildings);
      this.chunkDataPending.delete(chunk.key);
      setChunkCounts(this.manifest.chunks.length, this.chunkData.size, this.stream?.loadedCount ?? 0);
      return result.data;
    }).catch(error => {
      this.chunkDataPending.delete(chunk.key);
      throw error;
    });
    this.chunkDataPending.set(chunk.key, promise);
    return promise;
  }

  private async buildChunk(data: ChunkData, detail: ChunkDetail) {
    const skipStops = this.terminalLayoutData ? new Set([this.route.stops[0].id]) : undefined;
    // Stops belong to the active line, not to the shared spatial chunk store: the
    // longgang chunk pool only ever carried M288's stops, so M198/M584 had no kerbside
    // platform at all. Build each chunk's stops from the loaded route instead.
    const routeStops = this.route.stops.filter(stop => `${Math.floor(stop.x / this.manifest.chunkSize)},${Math.floor(stop.y / this.manifest.chunkSize)}` === data.key);
    const chunkData: ChunkData = { ...data, stops: routeStops };
    let group: THREE.Group | null = null;
    if (this.geometryWorker) {
      const built = await this.geometryWorker.build({
        data: chunkData, quality: this.quality, landmarkIds: [...this.landmarkIds],
        layer: detail === 'full' ? 'full' : 'base',
        clearRect: this.terminalClearRect, stopHeadings: [...this.stopHeadings],
        terminalServiceZone: this.terminalServiceZone,
        lineName: this.route.name, skipStops: skipStops ? [...skipStops] : [],
      });
      // A Worker miss falls back to the inline path below; a chunk must never go missing.
      if (built) {
        if (detail === 'full') {
          const stopGroups = built.stops.map(stop => stopFromData(stop, this.quality));
          group = this.assembleChunk(chunkData, detail, built.meshes, stopGroups);
        } else {
          // 0.5.4: a base chunk is road layers only; buildings/stops arrive as a layer.
          group = this.assembleChunk(chunkData, 'medium', built.meshes, []);
        }
      }
    }
    if (!group) group = this.buildChunkInline(chunkData, detail);
    group.name = `500m chunk ${data.key}`;
    group.userData.detail = detail;
    group.userData.chunkKey = data.key;
    this.lodStats.baseBuilds += 1;
    if (detail === 'medium') this.absorbBaseChunk(group, data.key);
    setShadow(group, this.shadowsOn);
    if (this.auditing || this.loadingIdentity) this.paintCoverage(group);
    this.scene.add(group);
    this.chunkGroups.set(data.key, group);
    return group;
  }

  /** Inline build: the 0.4.x path, kept as the fallback and the A/B control. */
  private buildChunkInline(chunkData: ChunkData, detail: ChunkDetail) {
    const started = performance.now();
    const skipStops = this.terminalLayoutData ? new Set([this.route.stops[0].id]) : undefined;
    const group = buildChunkDetails(chunkData, this.quality, this.landmarkIds, this.stopHeadings, detail, this.route.name, skipStops, this.terminalClearRect, this.terminalFacadeNear, this.terminalServiceZone);
    recordMeshBuild(performance.now() - started);
    return group;
  }

  /**
   * 0.5.4: build the near detail layer for one resident base chunk. Buildings and stop
   * bodies come from the Worker (`layer: 'detail'`); window bands and furniture are the
   * texture-bearing extras on the main thread. A Worker miss falls back to the inline
   * builder, so a missing layer never takes the carriageway down with it.
   */
  private async buildDetailLayerFor(key: string): Promise<THREE.Group | null> {
    if (this.disposed) return null;
    const chunk = this.manifest.chunks.find(item => item.key === key);
    if (!chunk) return null;
    const data = await this.chunkDataFor(chunk);
    if (this.disposed) return null;
    const routeStops = this.route.stops.filter(stop => `${Math.floor(stop.x / this.manifest.chunkSize)},${Math.floor(stop.y / this.manifest.chunkSize)}` === data.key);
    const chunkData: ChunkData = { ...data, stops: routeStops };
    const skipStops = this.terminalLayoutData ? new Set([this.route.stops[0].id]) : new Set<string>();
    let layer: THREE.Group | null = null;
    if (this.geometryWorker) {
      const built = await this.geometryWorker.build({
        data: chunkData, quality: this.quality, landmarkIds: [...this.landmarkIds], layer: 'detail',
        clearRect: this.terminalClearRect, stopHeadings: [...this.stopHeadings],
        terminalServiceZone: this.terminalServiceZone,
        lineName: this.route.name, skipStops: [...skipStops],
      });
      if (built) {
        const stopGroups = built.stops.map(stop => stopFromData(stop, this.quality));
        layer = this.assembleChunk(chunkData, 'full', built.meshes, stopGroups, true);
      }
    }
    if (!layer) {
      layer = buildChunkDetailLayer(chunkData, this.quality, this.landmarkIds, this.stopHeadings, this.route.name, skipStops, this.terminalClearRect, this.terminalFacadeNear);
    }
    if (this.disposed) { disposeObject(layer); return null; }
    this.lodStats.layerBuilds += 1;
    layer.name = `near detail ${key}`;
    layer.userData.detail = 'full';
    setShadow(layer, this.shadowsOn);
    if (this.auditing || this.loadingIdentity) this.paintCoverage(layer);
    return layer;
  }

  /**
   * Worker build: wrap transferred buffers (no copy, normals already computed) and add
   * the texture-bearing extras. Only the wrap costs main-thread time.
   */
  private assembleChunk(chunkData: ChunkData, detail: ChunkDetail, meshes: Parameters<typeof meshFromBuffers>[0][], stopGroups: THREE.Group[], mergeStops = false) {
    const started = performance.now();
    const group = new THREE.Group();
    const wrapStarted = performance.now();
    for (const mesh of meshes) group.add(meshFromBuffers(mesh, this.quality));
    if (mergeStops && stopGroups.length) group.add(mergeStopGroups(stopGroups, this.quality));
    else for (const stopGroup of stopGroups) group.add(stopGroup);
    const wrapMs = performance.now() - wrapStarted;
    let extrasMs = 0;
    if (detail === 'full') {
      const extrasStarted = performance.now();
      const extras = buildChunkExtrasForData(chunkData, this.quality, this.landmarkIds, mergeStops ? [] : stopGroups, this.terminalClearRect, this.terminalFacadeNear);
      group.userData.facade = extras.userData.facade;
      while (extras.children.length) group.add(extras.children[0]);
      extrasMs = performance.now() - extrasStarted;
    }
    recordBuildDetail(wrapMs, extrasMs);
    recordMeshBuild(performance.now() - started);
    return group;
  }


  /**
   * 0.3.5 loading gate. The canvas stays behind an opaque mask until the identity
   * render (the same owner-colour technique as the coverage audit) sees a carriageway
   * under the bus. While masked, the whole scene is painted with identity colours and
   * the probe reads a 4x4 top-down window; that makes "bare ground" mechanically
   * readable without touching the shipped frame once the mask lifts.
   */
  private beginLoadingGate() {
    if (this.legacyLoading) {
      // 0.3.4 behaviour, kept for before/after measurement on the same build.
      this.loadingMasked = false;
      registerLoadingProbe(() => this.loadingProbe());
      return;
    }
    this.loadingMasked = true;
    this.loadingIdentity = true;
    this.paintCoverage(this.scene, { includeGuidance: false });
    const mask = document.createElement('div');
    mask.className = 'bus-loading-mask';
    mask.setAttribute('data-bus', 'loading-mask');
    const loadingLine = this.loadingLabel
      ? `<span class="bus-loading-line">${this.loadingLabel.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!))}</span>`
      : '';
    mask.innerHTML = `<div class="bus-loading-card"><strong>正在加载沿途街区…</strong><span>线路与街景正在就位</span>${loadingLine}</div>`;
    this.container.append(mask);
    this.loadingMask = mask;
    registerLoadingProbe(() => this.loadingProbe());
  }

  /** Answer the 100 ms loading sampler and end the masked state exactly once. */
  private loadingProbe(): LoadingProbe {
    const position = this.lastBusPosition ?? this.startPosition();
    if (!this.loadingMasked) {
      const owner = this.ownerAt(position);
      if (this.legacyLoading && (owner === 'road' || owner === 'paint') && this.loadingRevealedAt === null) {
        // Before-measurement path: 0.3.4 had no gate, so "drivable" is the first sample
        // that already shows road. Only the metric is recorded; nothing is gated.
        this.loadingRevealedAt = performance.now();
        markFirstRoadFrame();
        markDrivable();
      }
      return { masked: false, category: owner, distanceMeters: this.lastDistance };
    }
    // Nothing can show a carriageway under the bus before its chunk mesh exists; skip the
    // identity render until then so the probe never competes with the first build.
    if (!this.nearChunkReady()) return { masked: true, category: null, distanceMeters: this.lastDistance };
    // Player path: the mask lifts when the chunk under the bus is meshed at full detail.
    // No identity render, no synchronous readRenderTargetPixels.
    if (!this.auditMode) {
      this.revealLoading();
      return { masked: false, category: null, distanceMeters: this.lastDistance };
    }
    const category = this.identityCategoryAt(position);
    this.lastProbeCategory = category;
    if ((category === 'road' || category === 'paint') && this.nearChunkReady()) {
      this.revealLoading();
      return { masked: false, category, distanceMeters: this.lastDistance };
    }
    return { masked: true, category, distanceMeters: this.lastDistance };
  }

  private startPosition() {
    const stop = this.route.stops[0];
    return this.routePointAt(stop?.routeDistance ?? 0);
  }

  /**
   * Identity render owner under the bus. A 2 m top-down window at 8x8 is read as a 3x3
   * block around the centre: that covers roughly the 1 m radius from the spec, and the
   * worst pixel decides, so a single ground pixel keeps the mask up.
   */
  private identityCategoryAt(position: { x: number; y: number }): string {
    if (!this.loadingProbeTarget) this.loadingProbeTarget = new THREE.WebGLRenderTarget(8, 8, { depthBuffer: true, stencilBuffer: false });
    const camera = this.loadingProbeCamera;
    camera.position.set(position.x, 120, -position.y);
    camera.up.set(1, 0, 0);
    camera.lookAt(position.x, 0, -position.y);
    camera.updateMatrixWorld();
    const previousBus = this.bus.root.visible, previousShadow = this.busShadow.visible;
    const previousGuidance = this.guidanceRibbon?.visible ?? false;
    const previousRing = this.guidanceRing?.visible ?? false;
    const previousRouteRibbon = this.routeRibbon?.visible ?? false;
    const previousRouteLine = this.routeLine.visible;
    this.bus.root.visible = false; this.busShadow.visible = false;
    if (this.guidanceRibbon) this.guidanceRibbon.visible = false;
    if (this.guidanceRing) this.guidanceRing.visible = false;
    if (this.routeRibbon) this.routeRibbon.visible = false;
    this.routeLine.visible = false;
    this.sky.visible = false;
    const previousTarget = this.renderer.getRenderTarget();
    try {
      this.renderer.setRenderTarget(this.loadingProbeTarget);
      this.renderer.setClearColor(0x0000ff, 1);
      this.renderer.clear(true, true, false);
      this.renderer.render(this.scene, camera);
      this.loadingProbeReads += 1;
      this.renderer.readRenderTargetPixels(this.loadingProbeTarget, 3, 3, 3, 3, this.probePixels);
      let worst = 'road';
      for (let index = 0; index < 9; index++) {
        const category = categoryOfPixel(this.probePixels[index * 4], this.probePixels[index * 4 + 1], this.probePixels[index * 4 + 2], this.probePixels[index * 4 + 3]);
        if (category === 'road' || category === 'paint') continue;
        worst = category;
        break;
      }
      return worst;
    } finally {
      this.renderer.setRenderTarget(previousTarget);
      this.bus.root.visible = previousBus; this.busShadow.visible = previousShadow;
      if (this.guidanceRibbon) this.guidanceRibbon.visible = previousGuidance;
      if (this.guidanceRing) this.guidanceRing.visible = previousRing;
      if (this.routeRibbon) this.routeRibbon.visible = previousRouteRibbon;
      this.routeLine.visible = previousRouteLine;
      this.sky.visible = true;
    }
  }

  /** Owner by name for the unmasked (legacy) before-measurement path. */
  private ownerAt(position: { x: number; y: number }): string {
    const ray = new THREE.Raycaster(new THREE.Vector3(position.x, 30, -position.y), new THREE.Vector3(0, -1, 0));
    ray.camera = this.camera; // sprites need a camera for their raycast
    const hits = ray.intersectObjects(this.scene.children, true);
    for (const hit of hits) {
      const name = hit.object.name;
      // The fallback lane ribbon and the guide band exist before any chunk does, so they
      // must not count as the first real carriageway frame in the before-measurement path.
      if (name === 'M288 fallback lane ribbon' || name === 'terminal apron' || name === 'terminal aprons' || name === 'route guidance' || name === 'next stop marker') continue;
      const direct = surfaceMeshCategory(name);
      if (direct) return direct;
    }
    return 'unknown';
  }

  /** 0.5.4 QA: whether the default path is the layered one and how often each layer built. */
  private lodReport() {
    return {
      mode: this.lodMode,
      baseGroups: this.chunkGroups.size,
      desired: this.details.desiredKeys.size,
      desiredKeys: [...this.details.desiredKeys],
      active: this.details.activeKeys.length,
      activeKeys: this.details.activeKeys,
      queued: this.details.queuedCount,
      building: this.details.buildingKeys.length,
      baseBuilds: this.lodStats.baseBuilds,
      layerBuilds: this.lodStats.layerBuilds,
      layerDrops: this.lodStats.layerDrops,
      distances: this.detailDistances,
    };
  }

  /** The chunk under the bus must be meshed before the mask lifts. In layered mode the
   *  bus chunk's near detail must be attached too, so the reveal frame looks like 0.5.3
   *  instead of showing a road ring while the buildings are still building. */
  private nearChunkReady(): boolean {
    const position = this.lastBusPosition ?? this.startPosition();
    const key = `${Math.floor(position.x / 500)},${Math.floor(position.y / 500)}`;
    if (this.stream?.loadedDetail(key) === null) return false;
    if (this.lodMode === 'layered' && !this.legacyLoading) return this.details.activeKeys.includes(key);
    return true;
  }

  private revealLoading() {
    if (!this.loadingMasked) return;
    this.loadingMasked = false;
    this.loadingIdentity = false;
    this.restoreCoverage(this.scene);
    for (const material of this.coverageIdMaterials.values()) material.dispose();
    this.coverageIdMaterials.clear();
    // Paint one correct frame before the mask disappears: restoring identity materials
    // and hiding the overlay in the same tick would otherwise flash identity colours.
    // dt=1 snaps the chase camera and look target before the first visible frame;
    // with dt=0 the smoothing keeps the pre-start look target and the bus can be off frame.
    if (this.lastSnapshot) this.render(this.lastSnapshot, 1, 0);
    // QA-only: encoding a full-resolution PNG on the reveal tick blocks the main thread.
    this.firstFrameDataUrl = this.auditMode ? this.display.toDataURL('image/png') : null;
    if (this.loadingMask) {
      this.loadingMask.classList.add('is-hidden');
      this.loadingMask.setAttribute('hidden', '');
    }
    this.loadingRevealedAt = performance.now();
    markFirstRoadFrame();
    markDrivable();
    // From here on the player is driving, so the background fill uses bundles.
    this.bundlePhase = true;
    this.startChunkPreload();
  }

  /** Fetch + parse every chunk in the background once the first road frame is up. */
  private startChunkPreload() {
    if (this.allChunksStarted || this.legacyLoading) return;
    this.allChunksStarted = true;
    // Nearest first: after the phase switch the start bundle is the one the stream
    // needs next, so it must not queue behind distant manifest order.
    const origin = this.lastBusPosition ?? this.startPosition();
    const chunks = [...this.manifest.chunks].sort((a, b) => chunkDistance(a, origin) - chunkDistance(b, origin));
    let cursor = 0;
    const worker = async () => {
      while (cursor < chunks.length) {
        const chunk = chunks[cursor++];
        try { await this.chunkDataFor(chunk); } catch { /* recorded by the stream when its own build fails */ }
        if (this.chunkData.size >= chunks.length && !this.allChunksDone) {
          this.allChunksDone = true;
          markAllChunks();
        }
      }
    };
    for (let index = 0; index < 16; index++) void worker();
  }

  /**
   * Wanted base chunks: <=800 m (200 m while the loading gate is up), beyond deferred.
   * 0.5.4 layered mode streams the carriageway base only; the near detail layer is an
   * additive child decided by the hysteresis controller. `?lod=legacy` restores the
   * 0.5.3 tiered single build so the old behaviour stays measurable.
   */
  private chunkRequests(position: { x: number; y: number }) {
    const wanted: ChunkWanted[] = [];
    const retain = new Set<string>();
    if (this.legacyLoading) {
      const keys = new Set(wantedChunkKeys(this.manifest.chunks, position));
      for (const chunk of this.manifest.chunks) {
        if (!keys.has(chunk.key)) continue;
        wanted.push({ key: chunk.key, detail: 'full', distance: chunkDistance(chunk, position) });
        retain.add(chunk.key);
      }
      return { wanted, retain };
    }
    // While the loading gate is up, only the 0-200 m ring is allowed to build: the near
    // chunk must not compete with wider work for the first road frame.
    const radius = this.loadingMasked ? 200 : 800;
    for (const chunk of this.manifest.chunks) {
      const distance = chunkDistance(chunk, position);
      if (distance <= radius) {
        const detail: ChunkDetail = this.lodMode === 'legacy' ? (distance <= 200 ? 'full' : 'medium') : 'medium';
        wanted.push({ key: chunk.key, detail, distance });
      }
      if (distance <= (this.loadingMasked ? 300 : 1000)) retain.add(chunk.key);
    }
    return { wanted, retain };
  }

  private reportTiers(requests: { wanted: ChunkWanted[] }) {
    const tiers = this.tierCounts(requests);
    const signature = `${tiers.full}/${tiers.medium}/${tiers.none}`;
    if (signature === this.lastTierSignature) return;
    this.lastTierSignature = signature;
    setTierCounts(tiers);
  }

  /** Reported tiers: `full` = near detail wanted, `medium` = base only. */
  private tierCounts(requests: { wanted: ChunkWanted[] }) {
    const full = this.legacyLoading || this.lodMode === 'legacy'
      ? requests.wanted.filter(item => item.detail === 'full').length
      : requests.wanted.filter(item => this.details.desiredKeys.has(item.key)).length;
    return { full, medium: requests.wanted.length - full, none: this.manifest.chunks.length - requests.wanted.length };
  }

  private unloadChunk(group: THREE.Group) {
    const key = group.userData.chunkKey as string | undefined;
    if (key) { this.details.drop(key); this.chunkGroups.delete(key); this.dropBaseChunk(key); }
    this.scene.remove(group);
    if (this.auditing) this.restoreCoverage(group);
    disposeObject(group);
  }

  /**
   * Take a base chunk's meshes out of the chunk group and let one merged draw unit per
   * material carry them. Geometry ownership moves to the batch; the chunk group stays as
   * the anchor the near detail layer attaches to.
   */
  /**
   * 0.6.4: base chunk meshes are batched by spatial block (2 km) and surface category, so a
   * follow-camera frame no longer rasterises every resident chunk. Furniture classes
   * (buildings, merged stop parts) are merged per class across the resident set. Batches are
   * rebuilt once per frame after chunk changes; chunk groups stay as the detail-layer anchor.
   */
  private absorbBaseChunk(group: THREE.Group, key: string) {
    const [gx, gy] = key.split(',').map(Number);
    const block = `${Math.floor(gx / BASE_BLOCK_CHUNKS)},${Math.floor(gy / BASE_BLOCK_CHUNKS)}`;
    const lambert = QUALITY[this.quality].materialTier === 'lambert';
    for (const child of [...group.children]) {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry || Array.isArray(mesh.material)) continue;
      // 0.7.2: keep the three terminal service batches named (they are only a handful of
      // triangles near the terminal). Folding them into a shared paved batch would erase
      // the names the browser gate reads, and the batch path has no per-way identity.
      if (mesh.name.startsWith('terminal service ')) continue;
      const material = mesh.material as THREE.Material;
      if (!material) continue;
      const named = mesh.name || '';
      const category = surfaceMeshCategory(named);
      let id: string;
      let batchMaterial = material;
      let vertexColors = false;
      let keepUv = false;
      let building = false;
      if (lambert && (category === 'road' || category === 'paint' || category === 'sidewalk')) {
        id = `paved|${block}|${category}`;
        batchMaterial = this.baseBatchMaterial(`paved|${category}`);
        vertexColors = true;
      } else if (named.startsWith('buildings ')) {
        id = 'furniture|buildings';
        batchMaterial = this.baseBatchMaterial('furniture|buildings', material);
        vertexColors = true;
        keepUv = Boolean((material as THREE.MeshBasicMaterial).map);
        building = true;
      } else if (named.startsWith('merged stop part ')) {
        id = 'furniture|stops';
        batchMaterial = this.baseBatchMaterial('furniture|stops');
        vertexColors = true;
      } else {
        id = `mat|${material.uuid}`;
        building = named.startsWith('building roofs');
      }
      let batch = this.baseBatches.get(id);
      if (!batch) {
        const batchMesh = new THREE.Mesh(new THREE.BufferGeometry(), batchMaterial);
        const label = vertexColors ? (id.startsWith('paved|') ? `500m chunk batch ${id.split('|')[2]}` : `500m chunk batch ${id.split('|')[1]}`) : `500m chunk batch ${named || 'surface'}`;
        batchMesh.name = label;
        batchMesh.userData.coverageCategory = vertexColors
          ? (id.startsWith('paved|') ? category : (id === 'furniture|buildings' ? 'building' : 'furniture'))
          : (category ?? 'other');
        batchMesh.matrixAutoUpdate = false;
        setShadow(batchMesh, this.shadowsOn);
        if (this.auditing || this.loadingIdentity) this.paintCoverage(batchMesh);
        this.scene.add(batchMesh);
        batch = { material: batchMaterial, mesh: batchMesh, vertexColors, keepUv, building, geometries: new Map(), owned: null };
        this.baseBatches.set(id, batch);
      }
      const list = batch.geometries.get(key) ?? [];
      const color = (material as THREE.MeshStandardMaterial).color ?? new THREE.Color(0xffffff);
      list.push({ geometry: mesh.geometry, color: color.clone() });
      batch.geometries.set(key, list);
      mesh.removeFromParent();
      this.dirtyBaseBatches.add(id);
    }
  }

  /** Class materials for the batched pavement / furniture meshes (one draw per class+block). */
  private baseBatchMaterial(key: string, template?: THREE.Material): THREE.Material {
    const cacheKey = `${key}|${this.quality}|${this.look}`;
    const cached = this.baseBatchMaterials.get(cacheKey);
    if (cached) return cached;
    const settings = QUALITY[this.quality];
    let created: THREE.Material;
    if (template) {
      // Building batches keep the window-band map (and its UVs); the colour is per vertex.
      const clone = template.clone() as THREE.MeshStandardMaterial;
      clone.vertexColors = true;
      clone.color.setHex(0xffffff);
      clone.userData.shared = true;
      this.baseBatchMaterials.set(cacheKey, clone);
      return clone;
    }
    if (settings.materialTier === 'lambert') created = new THREE.MeshLambertMaterial({ vertexColors: true });
    else created = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02, envMapIntensity: settings.environmentIntensity });
    if (key === 'paved|paint') { created.polygonOffset = true; created.polygonOffsetFactor = -4; created.polygonOffsetUnits = -4; }
    created.userData.shared = true;
    this.baseBatchMaterials.set(cacheKey, created);
    return created;
  }

  /** Drop one chunk's contribution; the batch mesh disappears once nothing is left. */
  private dropBaseChunk(key: string) {
    for (const [id, batch] of this.baseBatches) {
      const list = batch.geometries.get(key);
      if (!list) continue;
      batch.geometries.delete(key);
      for (const piece of list) piece.geometry.dispose();
      this.dirtyBaseBatches.add(id);
    }
  }

  /** Rebuild dirty base batches once per frame. */
  private rebuildBaseBatches() {
    // 0.9.x P0: a chunk with an attached near layer draws its buildings from that layer, so the
    // base building batches drop that chunk's pieces while it is attached and take them back
    // when it detaches. Everything else in the base chunk keeps drawing unchanged.
    const nearKeys = this.details.activeKeys;
    const nearSignature = nearKeys.join('|');
    if (nearSignature !== this.lastNearSignature) {
      this.lastNearSignature = nearSignature;
      for (const [id, batch] of this.baseBatches) if (batch.building) this.dirtyBaseBatches.add(id);
    }
    if (!this.dirtyBaseBatches.size) return;
    const near = new Set(nearKeys);
    for (const id of [...this.dirtyBaseBatches]) {
      this.dirtyBaseBatches.delete(id);
      const batch = this.baseBatches.get(id);
      if (!batch) continue;
      if (batch.owned) { batch.owned.dispose(); batch.owned = null; }
      const pieces = [...batch.geometries.entries()].filter(([key]) => !(batch.building && near.has(key))).flatMap(([, list]) => list);
      if (pieces.length === 0) {
        // A building batch whose every resident chunk is covered by a near layer stays alive
        // (hidden) so the pieces come back when those layers detach.
        if (batch.geometries.size === 0) {
          this.scene.remove(batch.mesh);
          batch.mesh.geometry.dispose();
          this.baseBatches.delete(id);
        } else {
          batch.mesh.visible = false;
        }
        continue;
      }
      batch.mesh.visible = true;
      if (pieces.length === 1) { batch.mesh.geometry = pieces[0].geometry; continue; }
      const prepared: THREE.BufferGeometry[] = [];
      for (const piece of pieces) {
        const geometry = piece.geometry.clone();
        const flat = geometry.index ? geometry.toNonIndexed() : geometry;
        if (flat !== geometry) geometry.dispose();
        for (const attribute of Object.keys(flat.attributes)) {
          if (attribute === 'position' || attribute === 'normal') continue;
          if (batch.keepUv && attribute === 'uv' && flat.getAttribute('uv')) continue;
          flat.deleteAttribute(attribute);
        }
        if (batch.vertexColors) {
          const count = flat.getAttribute('position').count;
          const colours = new Float32Array(count * 3);
          for (let index = 0; index < count; index++) {
            colours[index * 3] = piece.color.r; colours[index * 3 + 1] = piece.color.g; colours[index * 3 + 2] = piece.color.b;
          }
          flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
        }
        prepared.push(flat);
      }
      const merged = mergeGeometries(prepared, false);
      for (const geometry of prepared) geometry.dispose();
      if (!merged) { batch.mesh.geometry = pieces[0].geometry; continue; } // never take the road down
      merged.computeBoundingSphere();
      batch.owned = merged;
      batch.mesh.geometry = merged;
    }
  }

  private clearBaseBatches() {
    for (const batch of this.baseBatches.values()) {
      this.scene.remove(batch.mesh);
      batch.owned?.dispose();
      for (const list of batch.geometries.values()) for (const piece of list) piece.geometry.dispose();
      batch.mesh.geometry.dispose();
    }
    this.baseBatches.clear();
    this.dirtyBaseBatches.clear();
    this.baseBatchMaterials.clear();
  }

  private landmarkHeadings() {
    const headings = new Map<string, number>();
    const points = this.route.points;
    const cumulative: number[] = [0];
    for (let index = 0; index < points.length; index++) {
      if (index) cumulative.push(cumulative[index - 1] + Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y));
    }
    for (const landmark of this.driving.landmarks) {
      let best = Infinity, bestIndex = 0;
      for (let index = 0; index < points.length; index += 2) {
        const distance = (points[index].x - landmark.x) ** 2 + (points[index].y - landmark.y) ** 2;
        if (distance < best) { best = distance; bestIndex = index; }
      }
      headings.set(landmark.id, sampleRoute(points, cumulative[bestIndex]).heading);
    }
    return headings;
  }

  /**
   * Screen anchors for the named OSM landmarks around the bus. Coordinates are
   * normalised 0..1 inside the display canvas so the DOM label layer never has to
   * know the backing-store scale. Only landmarks within `maxAheadM` of the current
   * mileage and in front of the camera are returned; empty OSM names are skipped.
   */
  landmarkLabels(snapshot: BusSnapshot, maxAheadM = 320, maxBehindM = 40) {
    const labels: { id: string; name: string; nameZh: string | null; u: number; v: number; distanceM: number }[] = [];
    for (const landmark of this.driving.landmarks) {
      const name = (landmark.nameZh || landmark.name || '').trim();
      if (!name) continue;
      const along = landmark.mileage - snapshot.distance;
      if (along < -maxBehindM || along > maxAheadM) continue;
      const world = new THREE.Vector3(landmark.x, Math.max(6, landmark.height * 0.85), -landmark.y);
      const projected = world.clone().project(this.camera);
      if (projected.z >= 1 || Math.abs(projected.x) > 0.98 || projected.y < -0.98 || projected.y > 0.98) continue;
      labels.push({
        id: landmark.id, name, nameZh: landmark.nameZh,
        u: (projected.x + 1) / 2, v: (1 - projected.y) / 2,
        distanceM: Math.round(world.distanceTo(this.camera.position)),
      });
    }
    return labels.sort((a, b) => a.distanceM - b.distanceM).slice(0, 3);
  }

  /**
   * Screen anchors for the named, main-class OSM roads ahead of the bus. Selection
   * (named only, primary/secondary/tertiary, one per way, distance fade) lives in
   * `road-labels.ts`; this method only projects the planned anchor into screen space.
   * The HUD layer shares one label budget with `landmarkLabels`.
   */
  roadLabels(snapshot: BusSnapshot) {
    const labels: { id: string; wayId: string; name: string; rank: number; u: number; v: number; distanceM: number; opacity: number }[] = [];
    for (const item of roadLabelPlan(this.roadNames, snapshot.distance)) {
      const pose = sampleRoute(this.route.points, item.anchorM);
      const world = new THREE.Vector3(pose.x, 3, -pose.y);
      const projected = world.clone().project(this.camera);
      if (projected.z >= 1 || Math.abs(projected.x) > 0.98 || projected.y < -0.98 || projected.y > 0.98) continue;
      labels.push({
        id: `road:${item.wayId}`, wayId: item.wayId, name: item.name, rank: item.rank,
        u: (projected.x + 1) / 2, v: (1 - projected.y) / 2,
        distanceM: Math.round(world.distanceTo(this.camera.position)),
        opacity: item.opacity,
      });
    }
    return labels;
  }

  /**
   * 0.4.25: named buildings from the loaded chunk data. The name is the OSM `name`
   * copied by build-packs; an unnamed building is never labelled. Carved pieces are
   * grouped by way id (see building-labels.ts), so one building gets one label. This
   * method only filters/projects; the shared label plan owns the 4-building cap,
   * distance/area ordering and the screen-overlap pass.
   */
  buildingLabels(snapshot: BusSnapshot, maxDistanceM = 360) {
    const labels: { id: string; name: string; areaM2: number; u: number; v: number; distanceM: number; opacity: number }[] = [];
    for (const building of this.buildingNames.near(snapshot.x, snapshot.y, maxDistanceM)) {
      // Keep a roof label of a very tall tower inside the upper frame; a 200 m building
      // projected at its full height would be culled and the tower would go unnamed.
      const height = Math.max(6, Math.min(60, building.height * 0.85));
      const world = new THREE.Vector3(building.x, height, -building.y);
      const projected = world.clone().project(this.camera);
      if (projected.z >= 1 || Math.abs(projected.x) > 0.98 || projected.y < -0.98 || projected.y > 0.98) continue;
      labels.push({
        id: building.id, name: building.name, areaM2: building.areaM2,
        u: (projected.x + 1) / 2, v: (1 - projected.y) / 2,
        distanceM: Math.round(world.distanceTo(this.camera.position)),
        opacity: Math.max(0.35, Math.min(1, (maxDistanceM - building.distanceM) / 120)),
      });
    }
    return labels;
  }

  /**
   * 0.4.25: the named cross road the bus is approaching. The pack already stores the
   * label anchor 6–8 m outside the junction corner on the side where the cross road
   * continues; `crossLabelPlan` keeps only the 80 m approach window and at most one
   * crossing. This method projects the anchor into screen space.
   */
  crossLabels(snapshot: BusSnapshot) {
    const labels: {
      id: string; wayId: string; name: string; rank: number; atM: number; alongM: number;
      u: number; v: number; distanceM: number; opacity: number;
    }[] = [];
    for (const item of crossLabelPlan(this.roadNames?.crossings ?? [], snapshot.distance)) {
      const world = new THREE.Vector3(item.anchor.x, 3, -item.anchor.y);
      const projected = world.clone().project(this.camera);
      if (projected.z >= 1 || Math.abs(projected.x) > 0.98 || projected.y < -0.98 || projected.y > 0.98) continue;
      labels.push({
        id: `cross:${item.wayId}:${item.atM}`, wayId: item.wayId, name: item.name, rank: item.rank,
        atM: item.atM, alongM: item.alongM,
        u: (projected.x + 1) / 2, v: (1 - projected.y) / 2,
        distanceM: Math.round(world.distanceTo(this.camera.position)),
        opacity: item.opacity,
      });
    }
    return labels;
  }

  private rebuildWorld() {
    if (this.landmarksGroup) { this.scene.remove(this.landmarksGroup); disposeObject(this.landmarksGroup); this.landmarksGroup = null; }
    if (this.signalWorld) { this.scene.remove(this.signalWorld.group); disposeObject(this.signalWorld.group); this.signalWorld = null; }
    this.landmarksGroup = buildLandmarks(this.driving.landmarks, this.quality, this.landmarkHeadings());
    this.signalWorld = buildSignalWorld(this.driving.signals, this.quality);
    setShadow(this.landmarksGroup, this.shadowsOn);
    setShadow(this.signalWorld.group, this.shadowsOn);
    this.scene.add(this.landmarksGroup, this.signalWorld.group);
  }

  private rebuildHorizon() {
    if (this.horizon) { this.scene.remove(this.horizon); disposeObject(this.horizon); this.horizon = null; }
    const settings = QUALITY[this.quality];
    const count = this.quality === 'ultra' ? 84 : this.quality === 'high' ? 64 : 40;
    const radius = settings.skylineDistance;
    const geometries: THREE.BufferGeometry[] = [];
    for (let index = 0; index < count; index++) {
      const angle = index / count * Math.PI * 2 + (index % 3) * 0.02;
      const height = 42 + (index * 37) % 118;
      const width = 46 + (index * 53) % 74;
      const depth = width * (0.55 + (index % 5) * 0.08);
      const box = new THREE.BoxGeometry(width, height, depth);
      box.translate(Math.cos(angle) * radius, height / 2 - 1.5, Math.sin(angle) * radius);
      geometries.push(box);
    }
    const merged = mergeGeometries(geometries, false);
    geometries.forEach(geometry => geometry.dispose());
    if (!merged) return;
    const material = new THREE.MeshBasicMaterial({
      color: 0xaebfc2, transparent: true, opacity: this.quality === 'low' ? 0.32 : 0.48, depthWrite: false, fog: true,
    });
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = 'distant skyline'; mesh.renderOrder = -5; mesh.frustumCulled = false;
    this.horizon = new THREE.Group(); this.horizon.add(mesh); this.scene.add(this.horizon);
  }

  private applyFog() {
    const fog = fogFor(this.quality, this.look, this.view === 'overview', this.overviewExtent);
    this.scene.fog = fog.exp2 ? new THREE.FogExp2(fog.color, fog.density) : new THREE.Fog(fog.color, fog.near, fog.far);
  }

  private shadowSettings() {
    const settings = shadowFor(this.quality, this.look);
    return this.shadowOverride === false ? { ...settings, enabled: false } : settings;
  }
  private get shadowsOn() { return this.shadowSettings().enabled; }

  /**
   * 0.6.0：阴影视锥跟随车辆并按纹素对齐。光源方向固定，所以把目标点投到光空间的
   * right/up 轴上取整到纹素，影子边缘在开车时不会抖。
   */
  private placeSun(x: number, y: number) {
    const shadow = this.shadowSettings();
    if (!shadow.enabled) {
      this.sunTarget.position.set(x, 0, -y);
      this.sun.position.copy(this.sunTarget.position).add(this.sunOffset);
      return;
    }
    const texel = shadowTexelM(shadow);
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this.sunDirection).normalize();
    const up = new THREE.Vector3().crossVectors(this.sunDirection, right).normalize();
    const point = new THREE.Vector3(x, 0, -y);
    const r = Math.round(point.dot(right) / texel) * texel;
    const u = Math.round(point.dot(up) / texel) * texel;
    const d = point.dot(this.sunDirection);
    this.sunTarget.position.set(0, 0, 0).addScaledVector(right, r).addScaledVector(up, u).addScaledVector(this.sunDirection, d);
    this.sun.position.copy(this.sunTarget.position).add(this.sunOffset);
  }

  /** 0.6.0 质感报告：这一帧实际用的光照 / 阴影 / 雾参数（默认生效性与回退的断言依据）。 */
  private lightingReport() {
    const lighting = lightingFor(this.quality, this.look);
    const shadow = this.shadowSettings();
    const fog = fogFor(this.quality, this.look, this.view === 'overview', this.overviewExtent);
    return {
      look: this.look,
      sunIntensity: lighting.sunIntensity,
      hemiIntensity: lighting.hemiIntensity,
      sunElevationDeg: Math.round(Math.asin(this.sunDirection.y) * 180 / Math.PI * 10) / 10,
      fog: { exp2: fog.exp2, density: fog.density, near: fog.near, far: fog.far, color: fog.color },
      shadows: { enabled: shadow.enabled, mapSize: shadow.mapSize, radius: shadow.radius },
      surfaceNoise: surfaceNoiseFor(this.quality, this.look),
      // 0.6.1: sample values from the surface table, so `?look=flat` can assert the rollback.
      surfaces: { metal: surfaceParams('metal', this.quality), shelter: surfaceParams('shelter', this.quality), glass: surfaceParams('glass', this.quality) },
    };
  }

  private resetShadowMap() {
    const map = this.sun.shadow.map;
    if (map) { map.dispose(); this.sun.shadow.map = null; }
  }

  /**
   * 0.9.x P0: the PBR environment is the game's own sky instead of the three.js studio room,
   * whose box lights showed up as bright rectangles in the bus glass and paint. The dome is
   * painted from the same sky stops as the visible sky, so the sun glow sits where the sun
   * light is, and the lower hemisphere takes the hemisphere light's ground colour, so the
   * underside of the bus reflects ground instead of the bright horizon haze. It is its own
   * white-balanced canvas: the visible sky keeps its full colour.
   */
  private buildSkyEnvironment(): THREE.Texture {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const scene = new THREE.Scene();
    const sky = skyTexture(this.look, SKY_ENV_WHITE_BALANCE);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(40, 32, 18),
      new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false }),
    );
    dome.renderOrder = -100;
    const ground = new THREE.Mesh(
      new THREE.SphereGeometry(39, 24, 9, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: lightingFor(this.quality, this.look).groundColor, side: THREE.BackSide, fog: false }),
    );
    scene.add(dome, ground);
    const texture = pmrem.fromScene(scene, 0.04).texture;
    pmrem.dispose();
    dome.geometry.dispose(); (dome.material as THREE.Material).dispose();
    ground.geometry.dispose(); (ground.material as THREE.Material).dispose();
    sky.dispose();
    return texture;
  }

  private applyQualitySettings() {
    const settings = QUALITY[this.quality];
    const shadow = this.shadowSettings();
    this.renderer.shadowMap.enabled = shadow.enabled;
    this.renderer.toneMappingExposure = settings.toneMappingExposure;
    this.renderer.shadowMap.type = shadow.soft ? THREE.VSMShadowMap : THREE.PCFSoftShadowMap;
    this.sun.castShadow = shadow.enabled;
    if (shadow.enabled) {
      this.sun.shadow.mapSize.set(shadow.mapSize, shadow.mapSize);
      this.resetShadowMap();
      const camera = this.sun.shadow.camera;
      camera.left = -shadow.radius; camera.right = shadow.radius; camera.top = shadow.radius; camera.bottom = -shadow.radius;
      camera.near = 20; camera.far = 900;
      camera.updateProjectionMatrix();
      this.sun.shadow.bias = shadow.bias;
      this.sun.shadow.normalBias = shadow.normalBias;
    }
    this.busShadow.visible = !shadow.enabled;
    const previous = this.environmentTexture;
    this.scene.environment = null; this.environmentTexture = null;
    previous?.dispose();
    if (settings.environment) {
      this.environmentTexture = this.buildSkyEnvironment();
      this.scene.environment = this.environmentTexture;
      this.scene.environmentIntensity = settings.environmentIntensity;
    }
    if (this.ground.userData.qualityLevel !== this.quality) {
      const previousMaterial = this.ground.material;
      const replacement = this.groundMaterial(this.quality);
      this.ground.material = replacement;
      this.ground.userData.qualityLevel = this.quality;
      applyGroundLayer(this.ground, replacement);
      if (!Array.isArray(previousMaterial)) disposeMaterial(previousMaterial);
    }
    this.rebuildHorizon();
    this.setView(this.view);
    this.applyFog();
    if (this.ownsDisplay) this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatio));
    setShadow(this.bus.root, shadow.enabled);
    if (this.landmarksGroup) setShadow(this.landmarksGroup, shadow.enabled);
    if (this.signalWorld) setShadow(this.signalWorld.group, shadow.enabled);
    this.resize();
  }

  setQuality(level: QualityLevel) {
    if (level === this.quality) return;
    this.quality = level;
    try { localStorage.setItem('ds-bus-quality', level); localStorage.setItem('ds-bus-quality-user', '1'); } catch {}
    this.clearBaseBatches();
    this.stream.dispose();
    if (this.bus.shell) this.bus.shell.root.removeFromParent();
    this.scene.remove(this.bus.root); disposeObject(this.bus.root);
    this.bus = buildK8Bus(level, this.livery); this.scene.add(this.bus.root);
    setShadow(this.bus.root, this.shadowsOn);
    if (this.shellRig && this.shellActive()) {
      applyShellToModel(this.bus, this.shellRig);
      setShadow(this.bus.root, this.shadowsOn);
    } else this.ensureShell();
    this.rebuildWorld();
    this.applyQualitySettings();
    this.stream = this.makeStream(error => console.warn('chunk load', error));
    this.resize();
  }
  getQuality() { return this.quality; }
  setMarkingWidthScale(scale: number) {
    setMarkingWidthScale(scale);
    this.stream.dispose();
    this.stream = this.makeStream(error => console.warn('chunk reload', error));
    this.resize();
  }
  getMarkingWidthScale() { return getMarkingWidthScale(); }

  setView(view: ViewMode) {
    this.view = view;
    this.setOrbit(0, 0, 1);
    this.camera.far = view === 'overview' ? Math.max(5000, this.overviewExtent * 4) : QUALITY[this.quality].viewDistance;
    this.camera.updateProjectionMatrix();
    this.applyFog();
    this.routeLine.visible = view === 'overview';
    if (this.horizon) this.horizon.visible = view !== 'overview';
  }

  render(snapshot: BusSnapshot, dt: number, rawFrameSeconds = dt) {
    this.rebuildBaseBatches();
    if (this.auditing) return;
    const frameStart = performance.now();
    this.lastCameraDeltaSeconds = dt;
    const { x, y, heading } = snapshot;
    this.lastSnapshot = snapshot;
    this.lastBusPosition = { x, y };
    this.lastDistance = snapshot.distance;
    if (this.loadingMasked) recordFrameGap(rawFrameSeconds * 1000);
    const travel = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
    const right = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const bus = new THREE.Vector3(x, 0, -y);
    this.placeSun(x, y);
    this.sunTarget.updateMatrixWorld();
    this.lastOdometer = snapshot.odometerMeters;
    this.bus.root.position.set(x, 0.05, -y);
    this.bus.root.rotation.y = Math.atan2(Math.cos(heading), -Math.sin(heading));
    this.busShadow.position.set(x, 0.02, -y); this.busShadow.rotation.z = -this.bus.root.rotation.y;
    this.bus.body.rotation.x = -snapshot.pitch;
    this.bus.body.rotation.z = snapshot.roll;
    this.bus.body.position.y = snapshot.heave;
    this.bus.setDoors(snapshot.doors.front, snapshot.doors.middle);
    applyWheelPose(this.bus.wheels, { odometerMeters: snapshot.odometerMeters, steerAngleRad: snapshot.steerAngle });
    this.bus.syncWheelInstances();
    this.lightState = resolveLights(snapshot, snapshot.clockSeconds);
    applyLights(this.bus.lights, this.lightState);
    const requests = this.chunkRequests({ x, y });
    this.stream.update(requests.wanted, requests.retain);
    // 0.5.4: add/drop the near detail layer without touching the base chunk.
    this.detailDistances = requests.wanted.map(item => ({ key: item.key, distance: Math.round(item.distance * 10) / 10 }));
    if (!this.legacyLoading && this.lodMode === 'layered') this.details.sync(requests.wanted);
    this.reportTiers(requests);
    const countSignature = `${this.chunkData.size}/${this.stream.loadedCount}`;
    if (countSignature !== this.lastCountSignature) {
      this.lastCountSignature = countSignature;
      setChunkCounts(this.manifest.chunks.length, this.chunkData.size, this.stream.loadedCount);
    }
    if (this.signalWorld) updateSignalLights(this.signalWorld, this.driving, snapshot.clockSeconds);
    if (this.view === 'overview') {
      this.overviewTarget.copy(bus);
      this.baseCamera.set(x + 420, 780, -y + 520);
      this.cameraTarget.copy(this.overviewTarget);
    } else if (this.view === 'street') {
      const position = bus.clone().addScaledVector(travel, 7).addScaledVector(right, 9.5).setY(4.2);
      this.baseCamera.copy(position);
      this.cameraTarget.copy(bus).addScaledVector(travel, 2).setY(2.0);
    } else {
      // Low chase camera behind and slightly to the bus's right: the road reads close and the
      // K8 front/middle doors stay visible along the body instead of a top-down diorama.
      const behind = bus.clone().addScaledVector(travel, -15).addScaledVector(right, 1.9).setY(6.0);
      const smoothing = chaseSmoothing(dt);
      // Keep the orbit pivot on a stable base camera. Feeding the already-orbited
      // camera back into the chase smoothing makes free look spiral toward the roof.
      if (this.orbitActive() || this.baseCamera.distanceTo(behind) > 90) this.baseCamera.copy(behind);
      else this.baseCamera.lerp(behind, smoothing);
      const target = bus.clone().addScaledVector(travel, 30).addScaledVector(right, -0.3).setY(1.7);
      this.cameraTarget.lerp(target, aimSmoothing(dt));
    }
    this.camera.position.copy(this.baseCamera);
    this.aimCamera(bus, this.cameraTarget);
    this.updateGuidance(snapshot);
    this.sky.position.copy(this.camera.position);
    this.sky.scale.setScalar(this.camera.far * 0.9);
    if (this.horizon) {
      this.horizon.position.set(this.camera.position.x, -2, this.camera.position.z);
      this.horizon.visible = this.view !== 'overview';
    }
    if (!this.ownsDisplay && (this.renderer.domElement.width !== this.display.width || this.renderer.domElement.height !== this.display.height)) this.resize();
    const prepareEnd = performance.now();
    // 0.5.1 attribution: draw includes geometry/shader upload and software rasterisation.
    this.renderer.render(this.scene, this.camera);
    const drawEnd = performance.now();
    this.displayContext.clearRect(0, 0, this.display.width, this.display.height);
    this.displayContext.drawImage(this.renderer.domElement, 0, 0, this.display.width, this.display.height);
    recordRenderFrame({
      start: frameStart, prepare: prepareEnd - frameStart, draw: drawEnd - prepareEnd, present: performance.now() - drawEnd,
      geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures,
      drawCalls: this.renderer.info.render.calls,
    });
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
  /** 0.4.2 B11: cheap accessor for the lamp state applied on the last frame. */
  lightsSnapshot() { return this.lightState; }

  /**
   * 0.8.4: live feel readout for the `?bench=1` screenshots. Pure reads of the last
   * simulated frame and the lamp state already applied to the instance colours.
   */
  feelLive() {
    const snapshot = this.lastSnapshot;
    if (!snapshot) return null;
    const brightness = lampBrightness();
    const brake = this.lightState?.brake ?? false;
    return {
      speedKmh: Math.round(snapshot.speedKmh * 10) / 10,
      pitchDeg: Math.round(snapshot.pitch * 1800 / Math.PI) / 10,
      rollDeg: Math.round(snapshot.roll * 1800 / Math.PI) / 10,
      heaveM: Math.round(snapshot.heave * 10000) / 10000,
      longitudinalAccelMps2: Math.round(snapshot.longitudinalAccel * 100) / 100,
      lateralAccelMps2: Math.round(snapshot.lateralAccel * 100) / 100,
      tailLamp: {
        position: this.lightState?.position ?? true,
        brake,
        mode: brake ? ('brake' as const) : ('day' as const),
        pedal: Math.round((snapshot.brake ?? 0) * 100) / 100,
        brightness,
      },
    };
  }

  /**
   * 0.8.4 tail-lamp screenshot gate: project both rear lamp boxes into client pixels
   * so the browser test can crop exactly the lamp faces and compare their luminance.
   */
  tailLampAudit() {
    const mesh = this.bus.lights.mesh;
    if (!mesh || !this.lastSnapshot) return null;
    // The visible element is the 2D display canvas; the WebGL canvas is offscreen.
    const rect = this.display.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    mesh.updateMatrixWorld(true);
    const project = (localX: number, localY: number) => {
      const world = mesh.localToWorld(new THREE.Vector3(localX, localY, REAR_LAMP_Z_M));
      const ndc = world.clone().project(this.camera);
      return {
        x: rect.left + (ndc.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-ndc.y * 0.5 + 0.5) * rect.height,
      };
    };
    const box = (centerX: number) => {
      const halfWidth = 0.135, halfHeight = 0.2;
      const corners = [
        project(centerX - halfWidth, 0.98 - halfHeight),
        project(centerX + halfWidth, 0.98 - halfHeight),
        project(centerX - halfWidth, 0.98 + halfHeight),
        project(centerX + halfWidth, 0.98 + halfHeight),
      ];
      const left = Math.min(...corners.map(point => point.x));
      const right = Math.max(...corners.map(point => point.x));
      const top = Math.min(...corners.map(point => point.y));
      const bottom = Math.max(...corners.map(point => point.y));
      return {
        x: Math.round(left), y: Math.round(top),
        width: Math.max(1, Math.round(right - left)), height: Math.max(1, Math.round(bottom - top)),
      };
    };
    // Local +X is the left-hand side of the bus (see bus-model.ts lamp keys).
    return {
      brake: this.lightState?.brake ?? false,
      position: this.lightState?.position ?? true,
      left: box(0.94),
      right: box(-0.94),
      canvas: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
    };
  }

  /** 0.8.4: imported on demand by `?bench=1`; see feel-probe.ts for the four gates. */
  async feelProbe() {
    const { runFeelProbe } = await import('./feel-probe.js');
    return runFeelProbe();
  }

  /**
   * 0.4.2 B3: where the passenger doors actually are relative to the bus heading.
   * Positive lateral metres means the right-hand side (kerb side in China); this
   * is sampled from the real middle-door hinge world position, not from a constant.
   */
  doorWorldSide() {
    if (!this.lastSnapshot) return null;
    const hinge = (this.bus.doors.middle.userData.leaves as THREE.Group[] | undefined ?? [])[0];
    if (!hinge) return null;
    this.bus.root.updateMatrixWorld(true);
    const world = hinge.getWorldPosition(new THREE.Vector3());
    const right = new THREE.Vector3(Math.sin(this.lastSnapshot.heading), 0, Math.cos(this.lastSnapshot.heading));
    const lateralMeters = (world.x - this.bus.root.position.x) * right.x + (world.z - this.bus.root.position.z) * right.z;
    return { side: lateralMeters > 0 ? 'right' : 'left', lateralMeters: Math.round(lateralMeters * 1000) / 1000 };
  }

  diagnostics() {
    const gl = this.renderer.getContext(), extension = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      loadedChunks: this.stream.loadedKeys, pendingChunks: this.stream.pendingCount, queuedChunks: this.stream.queuedCount, view: this.view,
      quality: this.quality, landmarks: this.driving.landmarks.length, signals: this.driving.signals.length,
      graphics: {
        renderer: extension ? String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)) : null,
        shadows: this.renderer.shadowMap.enabled, shadowMapSize: QUALITY[this.quality].shadowSize,
        shadowMapAllocated: Boolean(this.sun.shadow.map), sunCastShadow: this.sun.castShadow, environment: this.scene.environment !== null,
        toneMapping: this.renderer.toneMapping, fog: this.scene.fog instanceof THREE.Fog ? [this.scene.fog.near, this.scene.fog.far] : null,
      },
      signalBasis: this.driving.signalTiming.source,
      busLivery: this.bus.root.userData.livery ?? null,
      busMeshes: this.busMeshAudit(),
      landmarkNames: this.driving.landmarks.map(landmark => landmark.name),
      landmarkList: this.driving.landmarks.map(landmark => ({ id: landmark.id, name: landmark.name, nameZh: landmark.nameZh, mileage: landmark.mileage })),
      terminal: this.terminalAudit(),
      camera: this.cameraDiagnostics(),
      loading: this.loadingAudit(),
    };
  }

  /**
   * 0.6.2 QA: attribute one forced frame's draw calls to top-level scene buckets, so the
   * draw-call report can say what the remaining cost belongs to. Read-only: it renders one
   * extra frame into the renderer canvas and leaves the loop untouched.
   */
  drawAttribution() {
    const counts2: Record<string, { draws: number; meshes: number; triangles: number; names?: string[] }> = {};
    const previous: Array<[THREE.Mesh, THREE.Mesh['onBeforeRender']]> = [];
    const bucketOf = (object: THREE.Object3D) => {
      let top: THREE.Object3D = object;
      while (top.parent && top.parent !== this.scene) top = top.parent;
      const name = top.name || '(unnamed)';
      if (name.startsWith('BYD K8')) return 'bus';
      if (name.startsWith('500m chunk')) return 'baseChunk';
      if (name.startsWith('near detail')) return 'detailLayer';
      if (name.startsWith('bus stop') || name === 'merged stops') return 'stops';
      if (name === 'traffic signals and crossings') return 'signals';
      if (name === 'OSM named landmarks') return 'landmarks';
      if (name.startsWith('terminal') || name.includes('场站') || name.includes('apron')) return 'terminal';
      return 'other';
    };
    this.scene.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const bucket = bucketOf(mesh);
      const geometry = mesh.geometry as THREE.BufferGeometry | undefined;
      const triangles = geometry ? Math.round((geometry.index ? geometry.index.count : geometry.getAttribute('position')?.count ?? 0) / 3) : 0;
      const entry = counts2[bucket] ?? (counts2[bucket] = { draws: 0, meshes: 0, triangles: 0 });
      entry.meshes += 1; entry.triangles += triangles;
      if (bucket === 'baseChunk') (entry.names ??= []).push(`${mesh.name}#${(mesh.material as THREE.Material).uuid.slice(0, 4)}`);
      const handler = () => { entry.draws += 1; };
      previous.push([mesh, mesh.onBeforeRender]);
      mesh.onBeforeRender = handler;
    });
    const autoReset = this.renderer.info.autoReset;
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
    const calls = this.renderer.info.render.calls, triangles = this.renderer.info.render.triangles;
    this.renderer.info.autoReset = autoReset;
    for (const [mesh, handler] of previous) mesh.onBeforeRender = handler;
    return { drawCalls: calls, triangles, buckets: counts2 };
  }

  /** 0.6.1: how the bus is split into draw units, before/after the static merge. */
  private busMeshAudit() {
    const recorded = (this.bus.root.userData.interiorParts ?? {}) as Record<string, number>;
    const interiorParts = Object.values(recorded).reduce((sum, count) => sum + count, 0);
    const counts = { total: 0, interior: 0, interiorParts, exterior: 0, doorLeaf: 0, textured: 0, transparent: 0, auditTagged: 0, merged: 0 };
    const doorAncestor = (object: THREE.Object3D | null) => {
      let walk = object;
      while (walk) { if (walk.name === 'front door' || walk.name === 'middle door') return true; walk = walk.parent; }
      return false;
    };
    this.bus.root.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      counts.total++;
      if (object.userData.interior === true) counts.interior++; else counts.exterior++;
      if (doorAncestor(object.parent)) counts.doorLeaf++;
      const material = mesh.material as THREE.Material;
      if (material && (material as THREE.MeshBasicMaterial).map) counts.textured++;
      if (material && material.transparent) counts.transparent++;
      if (object.userData.fascia || object.userData.wheelArch || object.userData.windowPillar || object.userData.windowBand || object.userData.windshield) counts.auditTagged++;
      if (object.userData.merged === true) counts.merged++;
    });
    return counts;
  }

  /**
   * Chase-camera telemetry for the frame-rate gate. `frameDeltaSeconds` is the dt
   * this frame actually fed to the smoothing; `distanceToBusMeters` is the
   * horizontal gap between the camera and the bus, i.e. what a player sees when
   * the camera falls behind on a slow renderer.
   */
  private cameraDiagnostics() {
    const bus = this.lastBusPosition ?? { x: 0, y: 0 };
    const dx = this.camera.position.x - bus.x;
    const dz = this.camera.position.z + bus.y;
    return {
      view: this.view,
      frameDeltaSeconds: this.lastCameraDeltaSeconds,
      distanceToBusMeters: Math.hypot(dx, dz),
      position: [this.camera.position.x, this.camera.position.y, this.camera.position.z] as [number, number, number],
    };
  }

  /** QA-only: what the current scene is doing when a line switch looks stuck. */
  debugState() {
    return {
      auditing: this.auditing, loadingMasked: this.loadingMasked, loadingIdentity: this.loadingIdentity,
      chunks: this.manifest.chunks.length, data: this.chunkData.size, pending: this.chunkDataPending.size,
      streamLoaded: this.stream?.loadedCount ?? 0, streamPending: this.stream?.pendingCount ?? 0,
      streamQueued: this.stream?.queuedCount ?? 0,
      lastDistance: this.lastDistance, hasSnapshot: Boolean(this.lastSnapshot), revealed: this.loadingRevealedAt !== null,
      lastProbeCategory: this.lastProbeCategory, nearReady: this.nearChunkReady(), startPosition: this.startPosition(),
      lod: this.lodReport(),
      title: this.manifest.title,
    };
  }

  /** 0.5.5: steady-state renderer cost for the Draw Call gate, same readout before/after. */
  private renderStats() {
    const info = this.renderer.info;
    // Draw-unit inventory by owner: culling makes the live call count vary, so the
    // structural count is what a batching change can move. InstancedMesh counts as 1.
    const inventory: Record<string, number> = {};
    const otherNames: Record<string, number> = {};
    const bucketOf = (object: THREE.Object3D) => {
      let walk: THREE.Object3D | null = object;
      while (walk) {
        const name = walk.name;
        if (name.startsWith('500m chunk')) return 'baseChunk';
        if (name.startsWith('near detail')) return 'detailLayer';
        if (name === 'traffic signals and crossings') return 'signals';
        if (name === 'OSM named landmarks') return 'landmarks';
        if (name.startsWith('bus stop') || name === 'merged stops') return 'stops';
        if (name.startsWith('terminal') || name.includes('场站') || name.includes('apron')) return 'terminal';
        if (name.startsWith('BYD K8')) return 'bus';
        walk = walk.parent;
      }
      return 'other';
    };
    this.scene.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const bucket = bucketOf(object);
      inventory[bucket] = (inventory[bucket] ?? 0) + 1;
      if (bucket === 'other') {
        let top: THREE.Object3D = object;
        while (top.parent && top.parent !== this.scene) top = top.parent;
        otherNames[top.name || '(unnamed)'] = (otherNames[top.name || '(unnamed)'] ?? 0) + 1;
      }
    });
    return {
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? null,
      inventory,
      otherNames,
    };
  }

  /** QA hook: cold-start samples, three timing metrics and the tier/breakdown report. */
  loadingAudit() {
    return {
      masked: this.loadingMasked,
      revealedAt: this.loadingRevealedAt,
      auditMode: this.auditMode,
      probeReads: this.loadingProbeReads,
      firstFrameDataUrl: this.firstFrameDataUrl,
      dataLoaded: this.chunkData.size,
      dataTotal: this.manifest.chunks.length,
      meshed: this.stream.loadedCount,
      tiers: this.tierCounts(this.chunkRequests(this.lastBusPosition ?? this.startPosition())),
      /** 0.5.0 M2 transport report: bundle requests, Worker vs main-thread parses. */
      bundles: this.bundles?.stats() ?? null,
      /** 0.5.1 main-thread budget: long tasks, LoAF blocking, per-chunk build time. */
      mainThread: taskAudit(),
      /** 0.5.1 Worker build report (null on the inline path). */
      geometry: this.geometryWorker?.snapshot() ?? null,
      /** 0.5.4: layered LOD counters (base vs additive near layer). */
      lod: this.lodReport(),
      /** 0.5.5: steady-state draw calls / triangles for the Draw Call gate. */
      render: this.renderStats(),
      quality: this.quality,
      /** 0.6.0: lighting / shadow / fog actually in use this frame. */
      lighting: this.lightingReport(),
      /** 0.5.5: signal instancing inventory (nine draw units for any line). */
      signals: this.signalWorld ? {
        count: this.signalWorld.signals.length,
        instancedMeshes: this.signalWorld.group.children.filter(child => (child as THREE.InstancedMesh).isInstancedMesh).length,
        lampCounts: [this.signalWorld.red?.count ?? 0, this.signalWorld.amber?.count ?? 0, this.signalWorld.green?.count ?? 0],
      } : null,
      metrics: loadingAudit(),
    };
  }

  /**
   * 0.5.1 measurement entry (`?bench=1`). Read-only: it reports what the page already
   * collected. The environment block exists so a number can never be mistaken for another
   * machine's number (SwiftShader vs a real GPU differ by an order of magnitude).
   */
  /** Whether the player can drive yet (the panel polls this; it copies nothing). */
  drivableAt() { return loadingAudit().metrics.drivableAt; }

  benchReport() {
    const gl = this.renderer.getContext();
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const connection = (navigator as Navigator & { connection?: { effectiveType?: string; downlink?: number; rtt?: number } }).connection;
    const identity = releaseIdentity(import.meta.url);
    return {
      schemaVersion: 1,
      kind: 'carrick-bus-sim-bench',
      /** Must equal the catalog entry: a report with another revision is void. */
      version: identity.version,
      revision: identity.revision,
      collectedAt: new Date().toISOString(),
      environment: {
        userAgent: navigator.userAgent,
        platform: navigator.platform ?? '',
        devicePixelRatio: window.devicePixelRatio,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        webglRenderer: debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : '',
        webglVendor: debug ? String(gl.getParameter(debug.UNMASKED_VENDOR_WEBGL)) : '',
        quality: this.quality,
        network: connection
          ? { effectiveType: connection.effectiveType ?? null, downlinkMbps: connection.downlink ?? null, rttMs: connection.rtt ?? null }
          : null,
        hardwareConcurrency: navigator.hardwareConcurrency ?? null,
      },
      loading: loadingAudit().metrics,
      mainThread: taskAudit(),
      transport: { bundles: this.bundles?.stats() ?? null, geometry: this.geometryWorker?.snapshot() ?? null },
      labels: labelStatsSnapshot(),
      lod: this.lodReport(),
      lighting: this.lightingReport(),
      render: this.renderStats(),
      /** 0.8.4: live body pose and tail-lamp state for the feel screenshots. */
      feelLive: this.feelLive(),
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
    this.disposed = true;
    this.resizeObserver?.disconnect(); this.details.dispose(); this.stream.dispose();
    this.bundles?.dispose();
    this.geometryWorker?.dispose();
    this.chunkGroups.clear();
    this.clearBaseBatches();
    this.display.removeEventListener('pointerdown', this.pointerDownHandler);
    this.display.removeEventListener('pointermove', this.pointerMoveHandler);
    this.display.removeEventListener('pointerup', this.pointerUpHandler);
    this.display.removeEventListener('pointercancel', this.pointerUpHandler);
    this.display.removeEventListener('wheel', this.wheelHandler);
    this.environmentTexture?.dispose(); this.environmentTexture = null; this.scene.environment = null;
    if (this.routeRibbon) { this.scene.remove(this.routeRibbon); disposeObject(this.routeRibbon); this.routeRibbon = null; }
    if (this.terminalApron) { this.scene.remove(this.terminalApron); disposeObject(this.terminalApron); this.terminalApron = null; }
    if (this.terminalGroup) { this.scene.remove(this.terminalGroup); disposeObject(this.terminalGroup); this.terminalGroup = null; }
    if (this.guidanceRibbon) { this.scene.remove(this.guidanceRibbon); disposeObject(this.guidanceRibbon); this.guidanceRibbon = null; }
    if (this.guidanceRing) { this.scene.remove(this.guidanceRing); disposeObject(this.guidanceRing); this.guidanceRing = null; }
    disposeObject(this.bus.root);
    this.busShadow.geometry.dispose(); disposeMaterial(this.busShadow.material as THREE.Material);
    this.shadowTexture.dispose();
    stopLoadingAudit();
    this.loadingMask?.remove(); this.loadingMask = null;
    this.loadingProbeTarget?.dispose(); this.loadingProbeTarget = null;
    this.routeLine.geometry.dispose(); disposeMaterial(this.routeLine.material as THREE.Material);
    this.groundGeometry.dispose(); disposeMaterial(this.ground.material as THREE.Material);
    if (this.landmarksGroup) disposeObject(this.landmarksGroup);
    if (this.signalWorld) disposeObject(this.signalWorld.group);
    if (this.horizon) disposeObject(this.horizon);
    this.sky.geometry.dispose(); disposeMaterial(this.sky.material as THREE.Material); this.skyTexture.dispose();
    disposeLabelTextures();
    this.renderer.dispose(); if (this.ownsDisplay) this.display.remove();
  }
}
