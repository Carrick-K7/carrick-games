import * as THREE from 'three';

/** The G700 has rigid, single-joint parts. Keep the whole triangle
 * envelope even if an edge joins two different joints. The aircraft may
 * be rotated, in flight or opening its door as another eye looks at it. */
export class VillaGearBounds {
  private readonly local: THREE.Box3[] = [];
  private readonly clip = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly extent = new THREE.Box3();
  private readonly posed = new THREE.Box3();

  constructor(readonly parts: THREE.SkinnedMesh) {
    const { geometry, skeleton, bindMatrix } = parts;
    const p = geometry.getAttribute('position');
    const ids = geometry.getAttribute('skinIndex'), w = geometry.getAttribute('skinWeight');
    if (!p || !ids || !w || ids.count !== p.count || w.count !== p.count || parts.morphTargetInfluences) return;
    const inverse = skeleton.boneInverses.map(m => m.clone().multiply(bindMatrix));
    const bounds = inverse.map(() => new THREE.Box3()), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const b = ids.getX(i);
      // If the model ever gains soft skinning revert to the ordinary
      // renderer until those new envelopes have been surveyed.
      if (!inverse[b] || w.getX(i) !== 1 || w.getY(i) || w.getZ(i) || w.getW(i)) return;
      bounds[b].expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(inverse[b]));
    }
    this.local = bounds;
  }

  envelope() {
    const { parts, local, extent, posed } = this;
    const bones = parts.skeleton.bones;
    if (!local.length || bones.length !== local.length || parts.bindMode !== THREE.AttachedBindMode) return null;
    parts.updateWorldMatrix(true, true);
    extent.makeEmpty();
    for (let i = 0; i < bones.length; i++) {
      if (!local[i].isEmpty()) extent.union(posed.copy(local[i]).applyMatrix4(bones[i].matrixWorld));
    }
    // Include normal float matrix error even at the far end of the runway.
    return extent.expandByScalar(.02);
  }

  draw(camera: THREE.PerspectiveCamera, render: () => void) {
    const { parts, clip, frustum } = this;
    if (!parts.visible || !parts.parent?.visible || parts.castShadow || !parts.frustumCulled ||
        !parts.layers.test(camera.layers)) return render();
    camera.updateWorldMatrix(true, false);
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem);
    const box = this.envelope();
    if (!box || frustum.intersectsBox(box)) return render();
    parts.visible = false;
    try { render(); }
    finally { parts.visible = true; }
  }
}

/** Link distinctive distant materials in the actual first colour
 * pass, with the right light counts, target and camera. No proxy renders,
 * reparenting, renderer internals or promises that outlive the context. */
export class VillaHorizonPrograms {
  private linked = new WeakSet<THREE.Mesh>();
  private gravelVersion = -1;
  private galleryStock: readonly THREE.Mesh[] = [];
  private wool?: THREE.MeshStandardMaterial;
  private uploaded = new WeakSet<THREE.Texture>();

  gallery(vanity: THREE.Mesh, wool: THREE.MeshStandardMaterial, details: readonly THREE.Mesh[] = []) {
    this.galleryStock = [vanity, ...details];
    this.wool = wool;
  }

  // Loop pile is delivered as a matched pair after construction. Avoid
  // either provisional DataTexture and let the context own the uploads.
  private stage(renderer: THREE.WebGLRenderer, texture: THREE.Texture | null) {
    if (texture && !(texture instanceof THREE.DataTexture) && texture.version && !this.uploaded.has(texture)) {
      renderer.initTexture(texture);
      this.uploaded.add(texture);
    }
  }

  invalidate() {
    this.linked = new WeakSet();
    this.gravelVersion = -1;
    this.uploaded = new WeakSet();
  }
  prepare(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera,
          gravel: THREE.Texture, pond: THREE.Mesh, mechanisms?: THREE.SkinnedMesh) {
    if (scene.overrideMaterial) return;
    // Don't upload the provisional canvas. Decoding bumps its version.
    if (gravel.version > 1 && this.gravelVersion !== gravel.version) {
      renderer.initTexture(gravel);
      this.gravelVersion = gravel.version;
    }
    if (this.wool) {
      this.stage(renderer, this.wool.map);
      this.stage(renderer, this.wool.normalMap);
    }
    if (this.linked.has(pond) && (!mechanisms || this.linked.has(mechanisms)) &&
        this.galleryStock.every(m => this.linked.has(m))) return;
    if (!renderer.extensions.has('KHR_parallel_shader_compile')) return;
    for (const mesh of [pond, mechanisms, ...this.galleryStock]) {
      if (!mesh || this.linked.has(mesh) || !mesh.layers.test(camera.layers)) continue;
      renderer.compile(mesh, camera, scene);
      this.linked.add(mesh);
    }
  }
}
