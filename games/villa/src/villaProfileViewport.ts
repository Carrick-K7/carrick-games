import * as THREE from 'three';

type Band = { scale: THREE.IUniform<number>; receiver?: THREE.Material['onBeforeCompile'] };
const wide = new WeakMap<THREE.Material, Band>();

/** Authored continuous profiles. Material names, colours and mesh bounds are
 * insufficient to decide that a visitor's camera needs this treatment. */
export function markLongProfiles(...materials: THREE.Material[]) {
  for (const m of materials) if (!wide.has(m)) wide.set(m, { scale: { value: 1 } });
}

export function profileBand(m: THREE.Material) { return wide.get(m); }

/** SwiftShader can place a clipped subpixel strip in front of an opaque wall.
 * Move the side clip planes away from the image only for the affected draws.
 * For N=5, viewport origin -2w + 5w * (x/5 + 1)/2 = w * (x + 1)/2.
 * No extra pixels, changed projection, depth bias, MSAA change or second pass.
 * The original frustum and fitted ranges are selected before installing hooks. */
export class VillaProfileViewport {
  private readonly pieces = new Map<THREE.Mesh, THREE.Material>();
  private readonly armed: THREE.Mesh[] = [];
  private readonly rect = new THREE.Vector4();
  private limit?: Int32Array;
  private context?: ReturnType<THREE.WebGLRenderer['getContext']>;
  private current: Band | undefined;
  private camera: THREE.Camera | undefined;
  private renderer: THREE.WebGLRenderer | undefined;

  add(mesh: THREE.Mesh, material: THREE.Material) {
    if (wide.has(material)) this.pieces.set(mesh, material);
  }

  invalidateContext() {
    this.limit = undefined;
    this.context = undefined;
  }

  dispose() {
    this.pieces.clear();
    this.invalidateContext();
  }

  private readonly enter: THREE.Mesh['onBeforeRender'] = (r, _scene, camera, _geometry, material) => {
    const band = wide.get(material);
    if (!band || band.receiver !== material.onBeforeCompile || this.camera !== camera ||
        this.renderer !== r || r.getRenderTarget() !== null) return;
    this.current = band;
    const {z:w, w:h} = this.rect;
    band.scale.value = 5;
    r.setViewport(-2*w, -2*h, 5*w, 5*h);
  };

  private readonly leave = () => {
    if (!this.current) return;
    this.current.scale.value = 1;
    this.current = undefined;
    this.renderer!.setViewport(this.rect);
  };

  draw(r: THREE.WebGLRenderer, root: THREE.Scene, camera: THREE.PerspectiveCamera) {
    if (!this.pieces.size || this.renderer || r.getRenderTarget?.() !== null || r.getPixelRatio() !== 1 ||
        r.xr?.isPresenting || r.getScissorTest() || r.localClippingEnabled || r.clippingPlanes?.length ||
        root.overrideMaterial || r.shadowMap.enabled) return r.render(root, camera);
    const gl = r.getContext();
    const {x, y, z:w, w:h} = r.getCurrentViewport(this.rect);
    if (this.context !== gl || !this.limit) {
      this.context = gl;
      this.limit = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    }
    if (!this.limit || w < 1 || h < 1 || x || y || w !== gl.drawingBufferWidth || h !== gl.drawingBufferHeight ||
        w * 5 > this.limit[0]! || h * 5 > this.limit[1]!) return r.render(root, camera);

    const defaults = THREE.Object3D.prototype;
    this.renderer = r;
    this.camera = camera;
    try {
      for (const [mesh, material] of this.pieces) {
        if (!mesh.visible || mesh.material !== material || mesh.onBeforeRender !== defaults.onBeforeRender ||
            mesh.onAfterRender !== defaults.onAfterRender || wide.get(material)?.receiver !== material.onBeforeCompile) continue;
        this.armed.push(mesh);
        mesh.onBeforeRender = this.enter;
        mesh.onAfterRender = this.leave;
      }
      r.render(root, camera);
    } finally {
      for (const mesh of this.armed) {
        mesh.onBeforeRender = defaults.onBeforeRender;
        mesh.onAfterRender = defaults.onAfterRender;
      }
      this.armed.length = 0;
      this.leave();
      this.renderer = undefined;
      this.camera = undefined;
    }
  }
}
