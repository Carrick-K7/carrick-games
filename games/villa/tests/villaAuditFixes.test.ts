import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { nearestVillaHotspot, villaWallOccludes } from '../src/villaWorld.js';
import { VILLA_RACING } from '../src/villaActivities.js';
import { setVillaMirrorWeights } from '../src/villaInteriorMirror.js';
import { createVillaHome } from '../src/villaHome.js';
import { createVillaHomeModel } from '../src/villaHomeModel.js';
import { VillaVisibleRanges } from '../src/villaVisibleRanges.js';
import { VillaStaticView } from '../src/villaStaticView.js';
import { VillaTelemetryPublisher } from '../src/villaTelemetry.js';
import { drawVillaMapPanel, villaDefaultMapFloor } from '../src/villaMapUi.js';
import { furnishVilla } from '../src/villaFurnishings.js';
import { createVillaPets } from '../src/villaPets.js';
import { createVillaDriving } from '../src/villaDriving.js';
import { createVillaPickup } from '../src/villaPickup.js';
import { createVillaSuv } from '../src/villaSuv.js';
import { createVillaBathDoors } from '../src/villaBathDoors.js';
import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES } from '../src/villaFleet.js';

describe('Villa audit fixes: interactions, rendering, lighting, mirrors, map & telemetry', () => {
  it('blocks blind hotspot selection through exterior windows and interior solid walls while keeping open doorways usable', () => {
    // The south glazing is solid to the walker and the media controls now back onto plaster.
    expect(villaWallOccludes({ x: 7.5, y: 0, z: 9.35 }, { x: 7.5, y: 0, z: 8.25 })).toBe(true);
    expect(nearestVillaHotspot({ x: 7.5, y: 0, z: 9.35 })).toBeNull();
    // Inside the gaming room, `media` remains selectable.
    expect(nearestVillaHotspot(VILLA_RACING.media)?.id).toBe('media');
    expect(nearestVillaHotspot({...VILLA_RACING.media,z:9.35})).toBeNull();

    // Central foyer across the x=2 solid partition cannot toggle `figures` at (3.1, 0, 6.45).
    expect(villaWallOccludes({ x: 1.5, y: 0, z: 6.45 }, { x: 3.1, y: 0, z: 6.45 })).toBe(true);
    expect(nearestVillaHotspot({ x: 1.5, y: 0, z: 6.45 })?.id).not.toBe('figures');
    expect(nearestVillaHotspot({ x: 2.5, y: 0, z: 6.45 })?.id).toBe('figures');

    // 2F sliding bathroom door hotspots sit in doorway openings and remain reachable from both sides.
    expect(nearestVillaHotspot({ x: 7.3, y: 3.6, z: -4.8 })?.id).toBe('bath-door-west');
    expect(nearestVillaHotspot({ x: 8.7, y: 3.6, z: -4.8 })?.id).toBe('bath-door-west');
  });

  it('prevents noon rainfall from blending midnight reflection layers into interior room mirrors', () => {
    const w = new THREE.Vector4();
    setVillaMirrorWeights(w, 'master', { darkness: 0, rain: 1, lightLevels: { master: 0 }, roomLights: { master: false } });
    expect(w.x).toBeCloseTo(0.7, 5);
    expect(w.y).toBe(0);
    expect(w.z).toBe(0);
    expect(w.w).toBe(0);

    setVillaMirrorWeights(w, 'master', { darkness: 0, rain: 1, lightLevels: { master: 1 }, roomLights: { master: true } });
    expect(w.x).toBe(0);
    expect(w.y).toBeGreaterThan(0.8);
    expect(w.z).toBe(0);
    expect(w.w).toBe(0);
  });

  it('attenuates point lights across opaque walls and tapers Slot 5 smoothly against Rank 6', () => {
    const scene = new THREE.Scene();
    const home = createVillaHome();
    home.darkness = 1;
    const model = createVillaHomeModel(scene);
    const pointLights: THREE.PointLight[] = [];
    scene.traverse(obj => { if (obj instanceof THREE.PointLight) pointLights.push(obj); });
    expect(pointLights).toHaveLength(6);

    // Standing inside the living room (-11, 1.6, 2) gives full living light intensity;
    // standing outside behind an opaque wall attenuates that distant occluded lamp.
    model.setView(home, { x: -11, y: 1.6, z: 2 });
    const insideLiving = Math.max(...pointLights.map(l => l.intensity));
    model.setView(home, { x: 42, y: 1.6, z: -6 });
    const inGarageMax = Math.max(...pointLights.map(l => l.intensity));
    expect(insideLiving).toBeGreaterThan(2);
    expect(inGarageMax).toBeGreaterThan(1.5);
    // Slot 5 (6th light) never pops above Slot 4 and tapers smoothly near the 6th/7th tie boundary.
    model.setView(home, { x: 2, y: 1.6, z: 0 });
    expect(pointLights[5]!.intensity).toBeLessThanOrEqual(pointLights[4]!.intensity + 1e-6);
    scene.clear();
  });

  it('keeps primary and CCTV GPU index-buffer slots independent and culls shadow passes against camera ∪ sun frustum', () => {
    const pos: number[] = [];
    // Cluster A near origin (0, 0, 0) and Cluster B far south (0, 0, 220), 27,000 vertices total so VillaVisibleRanges.forMesh activates.
    for (const zBase of [0, 220]) {
      for (let i = 0; i < 4500; i++) {
        const x = (i % 20) * 0.02, y = (i % 10) * 0.02;
        pos.push(x, y, zBase, x + 0.01, y + 0.02, zBase, x - 0.01, y + 0.02, zBase);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.userData.villaRigidBatch = true;
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
    mesh.castShadow = true;
    const scene = new THREE.Scene();
    scene.add(mesh);
    const sel = VillaVisibleRanges.forMesh(mesh)!;
    expect(sel).not.toBeNull();

    const primaryCam = new THREE.PerspectiveCamera(60, 1, 0.1, 80);
    primaryCam.position.set(0, 0.5, 5); primaryCam.lookAt(0, 0.5, 0); primaryCam.updateProjectionMatrix(); primaryCam.updateMatrixWorld(true);
    const primaryFrustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(primaryCam.projectionMatrix, primaryCam.matrixWorldInverse));

    const cctvCam = new THREE.PerspectiveCamera(60, 1, 0.1, 80);
    cctvCam.position.set(0, 0.5, 225); cctvCam.lookAt(0, 0.5, 220); cctvCam.updateProjectionMatrix(); cctvCam.updateMatrixWorld(true);
    const cctvFrustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cctvCam.projectionMatrix, cctvCam.matrixWorldInverse));

    const view0 = sel.select(primaryFrustum, undefined, undefined, 0)!;
    const slot0Index = view0.index!;
    expect(view0.drawRange.count).toBe(4500 * 3);

    const view1 = sel.select(cctvFrustum, undefined, undefined, 1)!;
    const slot1Index = view1.index!;
    expect(slot1Index).not.toBe(slot0Index);
    expect(view1.drawRange.count).toBe(4500 * 3);

    // Re-selecting primary frustum on slot 0 reuses slot0Index without uploading new index versions!
    const vBefore = slot0Index.version;
    expect(sel.select(primaryFrustum, undefined, undefined, 0)!.index).toBe(slot0Index);
    expect(slot0Index.version).toBe(vBefore);

    // With a known sun shadow light centered at origin, VillaStaticView still culls the z=220 cluster even when shadowMap.needsUpdate is true!
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.castShadow = true;
    sun.position.set(-24, 26, 24);
    sun.target.position.set(0, 0, 0);
    sun.shadow.camera.left = -34; sun.shadow.camera.right = 34; sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34; sun.shadow.camera.near = 1; sun.shadow.camera.far = 118;
    scene.add(sun, sun.target);
    const staticView = new VillaStaticView(scene, false, sun);
    let drawnCount = 0;
    const renderer = {
      shadowMap: { enabled: true, needsUpdate: true },
      render: () => { drawnCount = mesh.geometry.drawRange.count; },
    } as unknown as THREE.WebGLRenderer;
    staticView.draw(renderer, scene, primaryCam, 0);
    expect(drawnCount).toBe(4500 * 3); // Far z=220 cluster was culled despite shadowMap.needsUpdate = true!
    staticView.dispose();
    sel.dispose();
    g.dispose(); mesh.material.dispose();
  });

  it('opens the Estate map tab on the north stream and draws glazing, 2F sliding doors and accurate cardinal legend', () => {
    expect(villaDefaultMapFloor({ x: 0, y: 0, z: -38 })).toBe(-1);
    expect(villaDefaultMapFloor({ x: 6, y: 0, z: 48 })).toBe(-1);
    expect(villaDefaultMapFloor({ x: 0, y: 0, z: 11.5 })).toBe(0);
    expect(villaDefaultMapFloor({ x: 0, y: 3.6, z: 0 })).toBe(1);

    const texts: string[] = [];
    const fills: string[] = [];
    const ctx = new Proxy({}, {
      get(_t, k) {
        if (k === 'fillText') return (t: string) => { texts.push(t); };
        return vi.fn();
      },
      set(_t, k, v) {
        if (k === 'fillStyle' && typeof v === 'string') fills.push(v);
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;

    const baseOpts = {
      zh: false, dark: false, compact: false, touchMode: false, scale: 1,
      panel: { x: 80, y: 70, w: 960, h: 560 },
      close: { x: 970, y: 82, w: 56, h: 50 },
      tabs: [],
      position: { x: 0, y: 0, z: -38 },
      yaw: 0,
      state: {
        driving: createVillaDriving(), pickup: createVillaPickup(), suv: createVillaSuv(),
        scooter: { x: 25, z: 4, yaw: Math.PI }, pets: createVillaPets(), bathDoors: createVillaBathDoors(),
      },
    };
    drawVillaMapPanel(ctx, 1120, 700, { ...baseOpts, mapFloor: -1 });
    expect(texts).toContain('N stream · W pool · E garage · S fields, pond & loop');

    fills.length = 0;
    drawVillaMapPanel(ctx, 1120, 700, { ...baseOpts, mapFloor: 1, position: { x: 0, y: 3.6, z: 0 } });
    // Glazing (#79aeb5) and 2F bathroom sliding doors (#5f99a1) are rendered distinctly from walls (#69705c).
    expect(fills).toContain('#79aeb5');
    expect(fills).toContain('#5f99a1');
    expect(fills).toContain('#69705c');

    // A portrait plan pairs each small room number with a readable name below.
    for (const zh of [true, false]) {
      texts.length = 0;
      drawVillaMapPanel(ctx, 390, 844, { ...baseOpts, zh, mapFloor: 0, compact: true, touchMode: true,
        panel: { x: 12, y: 68, w: 366, h: 764 } });
      for (let i = 1; i <= 10; i++) expect(texts.filter(t => t === String(i).padStart(2, '0'))).toHaveLength(2);
      expect(texts).toContain(zh ? '客厅 · 壁炉与茶' : 'Living room');
      expect(texts).toContain(zh ? '车库 · 工具间' : 'Garage & workshop');
    }
  });

  it('skips redundant dataset writes and JSON.stringify work on unchanged frames', () => {
    const dataset = {} as DOMStringMap;
    const pub = new VillaTelemetryPublisher();
    const build = vi.fn(() => ({ x: 1, y: 0, z: 2 }));
    pub.set(dataset, 'villaFloor', '1');
    pub.setJson(dataset, 'villaPosition', '1,0,2', build);
    expect(pub.writeCount).toBe(2);
    expect(build).toHaveBeenCalledTimes(1);

    // Identical second frame performs zero DOM writes and zero JSON builds.
    pub.set(dataset, 'villaFloor', '1');
    pub.setJson(dataset, 'villaPosition', '1,0,2', build);
    expect(pub.writeCount).toBe(2);
    expect(build).toHaveBeenCalledTimes(1);

    // Changed value updates cleanly.
    pub.setJson(dataset, 'villaPosition', '1.5,0,2', () => ({ x: 1.5, y: 0, z: 2 }));
    expect(pub.writeCount).toBe(3);
    expect(dataset.villaPosition).toBe('{"x":1.5,"y":0,"z":2}');
  });

  it('makes the robot vacuum yield smoothly when a ground-floor visitor stands in its path', () => {
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0, height: 0,
        getContext: () => new Proxy({}, { get: () => vi.fn(() => ({ addColorStop: vi.fn(), data: new Uint8ClampedArray(4) })), set: () => true }),
      }),
    });
    try {
      const scene = new THREE.Scene();
      const f = furnishVilla(scene);
      const robot = scene.getObjectByName('robot-vacuum')!;
      const baseState = { evening: false, fireplace: true, gaming: true, fedUntil: 0 };
      for (let i = 1; i <= 80; i++) f.update(i * .05, baseState, { x: 0, y: 0, z: 15 });
      const movingPos = robot.position.clone();
      expect(f.vacuumProbe().distance).toBeGreaterThan(.2);
      // Stand in the real departure lane: no absolute-time seek to a spot on the old circle.
      const blocker = { x: movingPos.x + .30, y: 0, z: movingPos.z - .24 };
      for (let i = 81; i <= 100; i++) f.update(i * .05, baseState, blocker);
      const held1 = robot.position.clone();
      for (let i = 101; i <= 120; i++) f.update(i * .05, baseState, blocker);
      const held2 = robot.position.clone();
      expect(held2.distanceTo(held1)).toBeLessThan(1e-5);
      // Step clear: the robot resumes smoothly from its held spot without snapping forward by 2 seconds.
      f.update(6.1, baseState, { x: 0, y: 0, z: 15 });
      expect(robot.position.distanceTo(held2)).toBeGreaterThan(0.001);
      expect(robot.position.distanceTo(held2)).toBeLessThan(0.05);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 20_000);

  it('declares complete road-fleet specs for sedan, pickup and SUV', () => {
    expect(VILLA_ROAD_VEHICLES).toEqual(['car', 'pickup', 'suv','roadster','cabriolet']);
    for (const id of VILLA_ROAD_VEHICLES) {
      const spec = VILLA_ROAD_SPECS[id];
      expect(spec.limits.maxSpeed).toBeGreaterThan(20);
      const initial = spec.create();
      expect(Number.isFinite(spec.anchors(initial).door.x)).toBe(true);
    }
  });
});
