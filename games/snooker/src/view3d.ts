import { BallReflections } from './optics';
import { shaftPosition, shaftRadius } from './stroke';
import * as THREE from 'three';
import { W, H, R, BAULK, DR, POCKETS, Vec, SnookerGame, powerGuide, clamp } from './engine';
import type { ViewState, TableSize, TableRenderer } from './view2d';
import { buildTable, buildCue, buildVenues, updateVenue, studioEnvironment } from './table-scene';
import { Software3D } from './software3d';
import { buildMatchLighting, setMatchVenue } from './match-lighting';
import { SmartCamera, cameraPosition } from './smart-camera';

function contactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d')!;
  const gradient = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#001507e6');
  gradient.addColorStop(0.45, '#00150785');
  gradient.addColorStop(1, '#00150700');
  c.fillStyle = gradient;
  c.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
  });
}

export class View3D implements TableRenderer {
  canvas: HTMLCanvasElement;
  private gl: THREE.WebGLRenderer | null = null;
  private software: Software3D | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, 0.015, 50);
  private size!: TableSize;
  private ballMeshes = new Map<number, THREE.Mesh>();
  private ballShadows = new Map<number, THREE.Mesh>();
  private cue: THREE.Group;
  private guideGroup = new THREE.Group();
  private ring: THREE.Mesh;
  private handZone: THREE.Mesh;
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R);
  private yaw = 0;
  private elevation = 0.79;
  private zoom = 1;
  private baseDistance = 4;
  private guideKey = '';
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private venues: ReturnType<typeof buildVenues>;
  private lights: ReturnType<typeof buildMatchLighting>;
  private dirty = true;
  private lastRevision = -1;
  private lastVenue = '';
  private reflections = new BallReflections();
  private rest = new THREE.Group();
  private restHandle: THREE.Mesh;
  private overviewActive = false;
  private sphere = new THREE.SphereGeometry(R, 32, 24);
  private disc = new THREE.PlaneGeometry(R * 3, R * 3);
  private shadowMat = contactShadow();
  private ballMaterials = new Map<number, THREE.MeshPhysicalMaterial>();
  private smart = new SmartCamera();
  private smartView = false;
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  constructor(private readonly target: CanvasRenderingContext2D) {
    const canvas = document.createElement('canvas');
    let context: WebGL2RenderingContext | null = null;
    try {
      context = canvas.getContext('webgl2', {
        antialias: true,
        alpha: false,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: true,
      });
    } catch {
      /* Software projection keeps the 3D table available. */
    }
    if (context) {
      this.gl = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: false });
      this.canvas = canvas;
      this.canvas.dataset.renderer = 'webgl-3d';
      this.gl.setClearColor(0x252c29);
      this.gl.shadowMap.enabled = true;
      this.gl.shadowMap.autoUpdate = false;
      this.gl.shadowMap.type = THREE.PCFShadowMap;
      this.gl.toneMapping = THREE.ACESFilmicToneMapping;
      this.gl.toneMappingExposure = 1.0;
      this.envTarget = studioEnvironment(this.gl);
      this.scene.environment = this.envTarget.texture;
    } else {
      this.software = new Software3D();
      this.canvas = this.software.canvas;
    }
    this.lights = buildMatchLighting(this.scene, !!this.gl);
    buildTable(this.scene, this.gl ? Math.min(8, this.gl.capabilities.getMaxAnisotropy()) : 4);
    this.venues = buildVenues(this.scene);
    this.cue = buildCue();
    this.guideGroup.userData.dynamic = true;
    this.scene.add(this.cue, this.guideGroup);
    this.rest.name = 'mechanical-rest';
    this.rest.userData.dynamic = true;
    const brass = new THREE.MeshStandardMaterial({ color: 0xd4ab6a, metalness: 0.55, roughness: 0.3 });
    for (const sign of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0031, 0.051, 12), brass);
      arm.rotation.x = sign * 0.75;
      arm.castShadow = true;
      this.rest.add(arm);
    }
    this.restHandle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.012, 1, 14),
      new THREE.MeshStandardMaterial({ color: 0xa38158, roughness: 0.55 }),
    );
    this.restHandle.castShadow = true;
    this.restHandle.userData.dynamic = true;
    this.scene.add(this.rest, this.restHandle);
    const circle = new THREE.RingGeometry(R + 0.007, R + 0.0087, 48);
    circle.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(
      circle,
      new THREE.MeshBasicMaterial({ color: 0xd9d7b4, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }),
    );
    this.ring.userData.dynamic = true;
    this.scene.add(this.ring);
    const ds = new THREE.Shape();
    ds.moveTo(BAULK - W / 2, -DR);
    ds.absarc(BAULK - W / 2, 0, DR, -Math.PI / 2, -Math.PI * 1.5, true);
    ds.closePath();
    const dg = new THREE.ShapeGeometry(ds);
    dg.rotateX(-Math.PI / 2);
    this.handZone = new THREE.Mesh(
      dg,
      new THREE.MeshBasicMaterial({
        color: 0xc7d5a4,
        opacity: 0.1,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.handZone.position.y = 0.002;
    this.handZone.userData.dynamic = true;
    this.scene.add(this.handZone);
    // The nets are 192 independent polylines in the authored mesh. WebGL can
    // draw them all in one call while the CPU rasterizer keeps the polylines.
    if (this.gl) {
      const nets = this.scene.children.filter(
        (o): o is THREE.Line => o instanceof THREE.Line && o.name === 'pocket-net',
      );
      const segments: number[] = [];
      for (const net of nets) {
        const p = net.geometry.getAttribute('position');
        for (let i = 1; i < p.count; i++) {
          segments.push(p.getX(i - 1), p.getY(i - 1), p.getZ(i - 1), p.getX(i), p.getY(i), p.getZ(i));
        }
        this.scene.remove(net);
        net.geometry.dispose();
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(segments, 3));
      this.scene.add(new THREE.LineSegments(geometry, nets[0].material));
    }
  }
  private addBall(id: number, value: number) {
    const mat = this.ballMaterials.get(value) ?? this.reflections.material(value);
    this.ballMaterials.set(value, mat);
    const ball = new THREE.Mesh(this.sphere, mat);
    ball.userData.dynamic = true;
    ball.userData.kind = 'ball';
    ball.castShadow = true;
    ball.receiveShadow = true;
    this.scene.add(ball);
    this.ballMeshes.set(id, ball);
    const shadow = new THREE.Mesh(this.disc, this.shadowMat);
    shadow.userData.dynamic = true;
    shadow.userData.skipSoftware = true;
    shadow.rotation.x = -Math.PI / 2;
    this.scene.add(shadow);
    this.ballShadows.set(id, shadow);
    return ball;
  }
  private tracks: THREE.Line<THREE.BufferGeometry, THREE.LineDashedMaterial>[] = [];
  private markers = new Map<string, THREE.Mesh>();

  private updateGuides(game: SnookerGame, s: ViewState) {
    const key = [s.angle, s.guideLength, s.power, s.spin.x, s.spin.y, s.lift, s.position, game.world.pace].join('|');
    if (key === this.guideKey) return;
    this.guideKey = key;
    const guide = powerGuide(game.balls, s.angle, s.power, s.spin, s.guideLength, s.lift, game.world.pace);
    for (const child of this.guideGroup.children) child.visible = false;
    // Re-aiming changes endpoints every frame. Reuse GPU buffers and shaders.
    guide.segments.forEach(({ a, b, kind }, i) => {
      let line = this.tracks[i];
      if (!line) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
        geometry.setAttribute('lineDistance', new THREE.Float32BufferAttribute([0, 0], 1));
        line = new THREE.Line(
          geometry,
          new THREE.LineDashedMaterial({
            transparent: true,
            gapSize: 0.02,
            depthWrite: false,
          }),
        );
        line.frustumCulled = false;
        this.tracks.push(line);
        this.guideGroup.add(line);
      }
      line.visible = true;
      const position = line.geometry.getAttribute('position');
      position.setXYZ(0, a.x - W / 2, R, a.y - H / 2);
      position.setXYZ(1, b.x - W / 2, R, b.y - H / 2);
      position.needsUpdate = true;
      const length = line.geometry.getAttribute('lineDistance');
      length.setX(1, Math.hypot(a.x - b.x, a.y - b.y));
      length.needsUpdate = true;
      line.material.color.setHex(kind === 'object' ? 0xe1e9bc : kind === 'tangent' ? 0xbbdbde : 0xf0f5dc);
      line.material.opacity = kind === 'tangent' ? 0.5 : 0.82;
      line.material.dashSize = kind === 'cue' ? 0.032 : 0.016;
    });
    if (guide.ghost) this.mark('ghost', guide.ghost);
    if (guide.outcome) this.mark(guide.outcome.kind === 'pot' ? 'pot' : 'stop', guide.outcome.point);
  }

  private mark(kind: 'ghost' | 'pot' | 'stop', p: Vec) {
    let marker = this.markers.get(kind);
    if (!marker) {
      const geometry =
        kind === 'pot' ? new THREE.CircleGeometry(0.007, 24) : new THREE.RingGeometry(R - 0.001, R + 0.0008, 48);
      geometry.rotateX(-Math.PI / 2);
      marker = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({
          color: kind === 'pot' ? 0xd9e6ad : 0xeff5dc,
          transparent: true,
          opacity: kind === 'stop' ? 0.45 : 0.8,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      this.markers.set(kind, marker);
      this.guideGroup.add(marker);
    }
    marker.visible = true;
    marker.position.set(p.x - W / 2, R, p.y - H / 2);
  }

  render(game: SnookerGame, state: ViewState) {
    // Software projection rasterizes the venue once per view. Keep a fixed
    // overview while balls roll instead of rebuilding it on every camera step.
    const smartView = state.cameraMode === 'smart' && !state.placing && !(this.software && game.status !== 'ready');
    if (smartView !== this.smartView) {
      this.smartView = smartView;
      if (smartView) {
        const direction = this.camera.getWorldDirection(new THREE.Vector3());
        const target = this.camera.position
          .clone()
          .addScaledVector(direction, Math.max(0.6, this.camera.position.y / Math.max(0.1, -direction.y)));
        const dx = this.camera.position.x - target.x,
          dz = this.camera.position.z - target.z,
          dy = this.camera.position.y - R;
        this.smart.seed({
          x: target.x,
          z: target.z,
          lookX: target.x,
          lookZ: target.z,
          yaw: Math.atan2(dx, dz),
          elevation: Math.atan2(dy, Math.hypot(dx, dz)),
          distance: Math.hypot(dx, dy, dz),
        });
      }
      this.updateCamera();
    }
    if (
      smartView &&
      this.smart.update({
        game,
        angle: state.angle,
        shaftElevation: state.pose.elevation,
        aspect: this.camera.aspect,
        venue: state.venue,
        now: state.now,
        locked: state.cameraLocked,
        reducedMotion: state.instantCamera || !!this.software || this.reducedMotion.matches,
        placing: state.placing,
      })
    )
      this.updateCamera();
    if (!this.dirty && this.lastRevision === state.revision) return false;
    this.lastRevision = state.revision;
    this.dirty = false;
    if (this.lastVenue !== state.venue) {
      setMatchVenue(this.lights, state.venue);
      this.lastVenue = state.venue;
    }
    if (this.gl) this.gl.shadowMap.needsUpdate = true;
    updateVenue(this.venues, this.camera, game, state.venue);
    this.scene.userData.venue = state.venue;
    this.scene.userData.scoreRevision = [...game.scores, game.break, game.turn, game.frame].join('/');
    this.gl?.setClearColor(state.venue === 'masters' ? 0x10202d : 0x343033);
    const ids = new Set(game.balls.map((b) => b.id));
    for (const [id, mesh] of this.ballMeshes)
      if (!ids.has(id)) {
        mesh.visible = false;
        this.ballShadows.get(id)!.visible = false;
      }
    for (const b of game.balls) {
      const m = this.ballMeshes.get(b.id) ?? this.addBall(b.id, b.value),
        shadow = this.ballShadows.get(b.id)!;
      let y = R + b.z,
        size = 1,
        x = b.x,
        z = b.y;
      const t = (game.world.time - b.sunkAt) / 0.25;
      m.visible = b.active || b.pocket >= 0;
      shadow.visible = b.active && b.z >= 0;
      shadow.scale.setScalar(1 + Math.min(0.55, b.z * 4));
      m.userData.collected = !b.active;
      if (!b.active && b.pocket >= 0) {
        const p = POCKETS[b.pocket],
          k = clamp(t, 0, 1),
          travel = clamp((t - 1) / 2.2, 0, 1);
        const caught = game.balls
          .filter((o) => !o.active && o.pocket === b.pocket)
          .sort((a, b) => a.sunkAt - b.sunkAt || a.id - b.id)
          .findIndex((o) => o.id === b.id);
        const slot = Math.max(0, caught),
          along = 0.815 - (slot % 15) * 0.055,
          direction = p.x > W / 2 ? -1 : 1,
          side = p.y > H / 2 ? 1 : -1;
        x = b.x + (p.x - b.x) * k + direction * along * travel;
        z = b.y + (p.y - b.y) * k + side * 0.05 * travel;
        y = R + b.z - k * (0.35 + 0.65 * k) * (0.27 + b.z) - travel * 0.065 + Math.floor(slot / 15) * R * 2;
        size = 1;
      }
      m.position.set(x - W / 2, y, z - H / 2);
      m.scale.setScalar(size);
      shadow.position.set(b.x - W / 2, 0.0018, b.y - H / 2);
      m.quaternion.set(b.qx, b.qy, b.qz, b.qw);
    }
    this.reflections.update(this.ballMeshes, this.camera);
    this.cue.visible = (state.aim || state.follow) && !state.placing && game.cue.active;
    this.guideGroup.visible = state.aim && this.cue.visible;
    this.rest.visible = this.restHandle.visible = this.cue.visible && state.pose.rest;
    if (this.cue.visible) {
      const pose = state.pose,
        p = shaftPosition(pose, state.travel);
      this.cue.position.set(p.x - W / 2, p.height, p.y - H / 2);
      this.cue.rotation.set(0, -state.angle, -pose.elevation, 'YXZ');
      this.cue.getObjectByName('cue-extension')!.visible = pose.extension;
      if (this.rest.visible) {
        const c = Math.cos(pose.elevation),
          s = Math.sin(pose.elevation);
        const along = pose.bridge / c - pose.contact + (pose.high * s) / c;
        const head = shaftPosition(pose, along - 0.005);
        const top = head.height - shaftRadius(along) - 0.004;
        this.rest.position.set(head.x - W / 2, top, head.y - H / 2);
        this.rest.rotation.y = -state.angle;
        this.rest.scale.y = Math.max(0.25, top / 0.01865);
        const end = new THREE.Vector3(
          this.rest.position.x - 1.51 * (pose.dx + pose.dy * pose.skew),
          Math.max(0.084, top + 0.055),
          this.rest.position.z - 1.51 * (pose.dy - pose.dx * pose.skew),
        );
        const delta = end.clone().sub(this.rest.position);
        this.restHandle.position.lerpVectors(this.rest.position, end, 0.5);
        this.restHandle.scale.y = delta.length();
        this.restHandle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
      }
      if (this.guideGroup.visible) this.updateGuides(game, state);
    }
    const selected = game.balls.find((b) => b.id === state.selected);
    this.ring.visible = !!selected && selected.active;
    if (selected) this.ring.position.set(selected.x - W / 2, 0.004, selected.y - H / 2);
    this.handZone.visible = state.placing && game.hand;
    if (this.gl) this.gl.render(this.scene, this.camera);
    else this.software?.render(this.scene, this.camera);
    this.target.drawImage(this.canvas, 0, 0, this.size.width, this.size.height);
    return true;
  }
  resize(size: TableSize) {
    const { width: w, height: h, dpr } = size;
    if (!this.size || this.size.width < this.size.height !== w < h) {
      this.yaw = this.overviewActive ? (w < h ? -1.525 : -0.64) : w < h ? -Math.PI / 2 : 0;
      this.elevation = this.overviewActive ? 0.284 : w < h ? 1.12 : 0.79;
    }
    this.size = size;
    const scale = Math.min(dpr, 2, Math.sqrt(3_000_000 / (w * h)));
    this.gl?.setSize(Math.max(1, Math.floor(w * scale)), Math.max(1, Math.floor(h * scale)), false);
    this.software?.resize(w, h, dpr);
    // In portrait, widen the lens inside the room. Pulling the camera
    // through a wall to fit the cloth would expose the back of the set.
    this.camera.fov = this.overviewActive && w < h ? (2 * Math.atan((0.59 * h) / w) * 180) / Math.PI : 35;
    this.camera.setViewOffset(w, h, (size.right - size.left) / 2, (size.bottom - size.top) / 2, w, h);
    // Fit the actual playing area between the HUDs in a bounded search.
    const corners: THREE.Vector3[] = [];
    for (const x of [-W / 2 - 0.19, W / 2 + 0.19]) {
      for (const z of [-H / 2 - 0.19, H / 2 + 0.19]) corners.push(new THREE.Vector3(x, 0.04, z));
    }
    let low = 2,
      high = 28;
    const p = new THREE.Vector3();
    for (let i = 0; i < 12; i++) {
      this.baseDistance = (low + high) / 2;
      this.updateCamera(true);
      const fits = corners.every((corner) => {
        p.copy(corner).project(this.camera);
        const x = ((p.x + 1) * w) / 2,
          y = ((1 - p.y) * h) / 2;
        return x >= size.left && x <= w - size.right && y >= size.top && y <= h - size.bottom && p.z < 1;
      });
      if (fits) high = this.baseDistance;
      else low = this.baseDistance;
    }
    this.baseDistance = high;
    this.updateCamera();
  }
  private updateCamera(fitting = false) {
    this.dirty = true;
    if (this.smartView && !fitting) {
      this.camera.position.copy(cameraPosition(this.smart.pose));
      this.camera.lookAt(this.smart.pose.lookX, R, this.smart.pose.lookZ);
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld();
      return;
    }
    const d =
      this.overviewActive && !fitting
        ? Math.max(this.size.width < this.size.height ? 4.28 : 5.25, this.baseDistance * 1.06) / this.zoom
        : this.baseDistance / (fitting ? 1 : this.zoom);
    this.camera.position.set(
      Math.sin(this.yaw) * Math.cos(this.elevation) * d,
      Math.sin(this.elevation) * d,
      Math.cos(this.yaw) * Math.cos(this.elevation) * d,
    );
    this.camera.lookAt(0, 0.04, 0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }
  point(x: number, y: number): Vec | null {
    this.ray.setFromCamera(
      new THREE.Vector2((x / this.size.width) * 2 - 1, 1 - (y / this.size.height) * 2),
      this.camera,
    );
    const p = this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
    return p ? { x: p.x + W / 2, y: p.z + H / 2 } : null;
  }
  project(p: Vec): Vec {
    const v = new THREE.Vector3(p.x - W / 2, R, p.y - H / 2).project(this.camera);
    return { x: ((v.x + 1) * this.size.width) / 2, y: ((1 - v.y) * this.size.height) / 2 };
  }
  freezeCamera() {
    if (this.smartView && this.smart.prepareAim()) this.updateCamera();
  }
  resumeCamera() {
    if (this.overviewActive) this.resetCamera();
    this.smart.resume();
  }
  orbit(dx: number, dy: number) {
    if (this.smartView) this.smart.orbit(dx, dy);
    else {
      this.yaw -= dx * 0.006;
      this.elevation = clamp(this.elevation + dy * 0.005, 0.25, 1.52);
    }
    this.updateCamera();
  }
  zoomBy(delta: number) {
    if (this.smartView) this.smart.zoomBy(delta);
    else this.zoom = clamp(this.zoom * Math.exp(-delta * 0.001), 0.35, 2.4);
    this.updateCamera();
  }
  overview() {
    this.smartView = false;
    this.overviewActive = true;
    this.zoom = 1;
    this.yaw = this.size.width < this.size.height ? -1.525 : -0.64;
    this.elevation = 0.284;
    this.resize(this.size);
  }
  resetCamera() {
    this.overviewActive = false;
    this.smart.resume();
    this.yaw = this.size.width < this.size.height ? -Math.PI / 2 : 0;
    this.elevation = this.size.width < this.size.height ? 1.12 : 0.79;
    this.zoom = 1;
    this.resize(this.size);
  }
  dispose() {
    const geometries = new Set<THREE.BufferGeometry>(),
      materials = new Set<THREE.Material>(),
      textures = new Set<THREE.Texture>();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
        if (o instanceof THREE.InstancedMesh) o.dispose();
        geometries.add(o.geometry);
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          materials.add(m);
          for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v);
        }
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    this.envTarget?.dispose();
    this.lights.key.shadow.dispose();
    this.gl?.dispose();
    this.gl?.forceContextLoss();
    this.software?.dispose();
  }
}
