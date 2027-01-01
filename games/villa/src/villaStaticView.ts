import { VillaProfileViewport } from './villaProfileViewport.js';
import { VillaRangePage } from './villaRangePage.js';
import { finishKeepsBounds, finishUsesTuples } from './villaSurfaceBounds.js';
import * as THREE from 'three';
import { fittedSlabCover } from './villaSlabCover.js';
import type { VillaCloseStock } from './villaCloseStock.js';
import { VillaVisibleRanges } from './villaVisibleRanges.js';
import { VillaWallVisibility } from './villaWallVisibility.js';

type Slot = {page?:VillaRangePage; mesh:THREE.Mesh; source:THREE.BufferGeometry; ranges:VillaVisibleRanges|null;
  material:THREE.Material|null; hook:THREE.Material['onBeforeCompile']|null; positions:THREE.BufferAttribute|null; version:number};

/** Secondary box test for rigid material batches. A bounding sphere around a long, shallow
 * house spans well beyond its walls; on the bridge the sphere can intersect the visitor's
 * frustum while the entire batch is behind the camera. When a known directional sun shadow
 * map updates, casters inside EITHER the camera frustum OR the sun shadow frustum remain
 * submitted so hardware driving retains range/box culling instead of drawing the whole world. */
export class VillaStaticView {
  private cold = true;
  private readonly behindSlab: ReturnType<typeof fittedSlabCover>;
  private readonly candidates: Slot[] = [];
  private readonly viewport = new THREE.Vector4();
  private readonly hidden: THREE.Mesh[] = [];
  private readonly replaced: Array<{mesh:THREE.Mesh; source:THREE.BufferGeometry}> = [];
  private readonly cameraMatrix = new THREE.Matrix4();
  private readonly shadowMatrix = new THREE.Matrix4();
  private readonly localClip = new THREE.Matrix4();
  private readonly localShadowClip = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly shadowFrustum = new THREE.Frustum();
  private readonly shadowTargetPos = new THREE.Vector3();
  private readonly walls: VillaWallVisibility | null;
  private readonly profiles: VillaProfileViewport | null;
  private readonly identity = new THREE.Matrix4();
  private readonly worldBounds = new THREE.Box3();
  private targetMatrix: THREE.Matrix4 | null = null;
  private readonly wallHides = (local: THREE.Box3) => this.walls!.hidden(this.targetMatrix ? this.worldBounds.copy(local).applyMatrix4(this.targetMatrix) : local);
  constructor(root: THREE.Object3D, softwareWallCulling = false, private readonly sunLight: THREE.DirectionalLight | null = null, detail?: VillaCloseStock) {
    this.behindSlab = fittedSlabCover(root);
    this.walls = softwareWallCulling ? new VillaWallVisibility(root) : null;
    this.profiles = softwareWallCulling ? new VillaProfileViewport() : null;
    const register = (object:THREE.Object3D) => {
      if (!(object instanceof THREE.Mesh) || !object.frustumCulled || object instanceof THREE.InstancedMesh || object instanceof THREE.SkinnedMesh || object.morphTargetInfluences) return;
      const mats = Array.isArray(object.material) ? object.material : [object.material];
      // A custom shader or displacement map may move vertices beyond authored CPU bounds.
      if (mats.some(m => m instanceof THREE.ShaderMaterial || m.displacementMap ||
        (softwareWallCulling ? !finishKeepsBounds(m) : m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile))) return;
      const g = object.geometry;
      if (!g.userData.villaRigidBatch || (g.index?.count ?? g.getAttribute('position').count) < 900) return;
      const material = !Array.isArray(object.material) ? object.material : null, p=g.getAttribute('position');
      if (material) this.profiles?.add(object, material);
      const positions=p instanceof THREE.BufferAttribute && p.usage===THREE.StaticDrawUsage ? p : null;
      const ranges=VillaVisibleRanges.forMesh(object,softwareWallCulling);
      const page=softwareWallCulling&&ranges&&material&&finishUsesTuples(material)&&
        object.constructor===THREE.Mesh&&object.children.length===0&&
        object.onBeforeRender===THREE.Object3D.prototype.onBeforeRender&&object.onAfterRender===THREE.Object3D.prototype.onAfterRender&&
        material.onBeforeRender===THREE.Material.prototype.onBeforeRender ? new VillaRangePage() : undefined;
      g.computeBoundingBox(); this.candidates.push({mesh:object,source:g,ranges,page,
        material,hook:material?.onBeforeCompile ?? null,positions,version:positions?.version ?? -1});
    };
    root.traverse(register);
    // A different cut of the same material needs its own bounds and ranges.
    // Only one source can match mesh.geometry in a camera pass.
    detail?.withFine(parts=>parts.forEach(({mesh})=>register(mesh)));
  }
  /** Called once, just after the Estate's position-preserving light, finish and fitted
   * mirror hooks were installed. Never infer future shader safety from a name or cache key. */
  sealEstateFinishes() {
    for (const item of this.candidates) if (item.material && item.mesh.material === item.material) item.hook = item.material.onBeforeCompile;
  }
  /** The reduced meshes are not part of the scene graph between draws. */
  releaseBuffers() {
    for (const { page, ranges } of this.candidates) {
      page?.dispose();
      ranges?.dispose();
    }
    this.profiles?.invalidateContext();
  }
  /** Every WebGL context owns its own linked programs, including after loss. */
  invalidatePrograms() { this.cold = true; }

  /** Submit the visible set together before first-use uniform queries can
   * serialize shader links. Use the actual colour target (including the
   * linear HDR buffer), lights and camera. Three still owns diagnostics
   * and the first real draw. Never borrow the security or shadow view. */
  private warmEye(renderer: THREE.WebGLRenderer, root: THREE.Scene, camera: THREE.PerspectiveCamera, primaryColour: boolean) {
    if (!this.cold || !renderer.compile || root.overrideMaterial) return;
    if (this.walls) {
      if (renderer.shadowMap.enabled || renderer.getRenderTarget?.() !== null) return;
    } else if (!primaryColour || !renderer.extensions?.has('KHR_parallel_shader_compile') ||
        renderer.localClippingEnabled || renderer.clippingPlanes?.length || renderer.xr?.isPresenting) return;
    if (root.matrixWorldAutoUpdate) root.updateMatrixWorld();
    const eye = this.frustum.setFromProjectionMatrix(this.cameraMatrix, camera.coordinateSystem);
    const visible = new THREE.Group();
    visible.traverse = visit => root.traverseVisible(object => {
      if (!(object instanceof THREE.Mesh) || !object.layers.test(camera.layers)) return;
      if (!Array.isArray(object.material) && !object.material.visible) return;
      if (!object.frustumCulled || eye.intersectsObject(object)) visit(object);
    });
    renderer.compile(visible, camera, root);
    this.cold = false;
  }

  /** Always restore flags, including on a failed security read/render. For updated sun maps
   * off-camera casters inside the known sun shadow frustum stay submitted; if no sun light
   * was bound (isolated unit fixtures), fall back conservatively to full submission. */
  draw(renderer: THREE.WebGLRenderer, root: THREE.Scene, camera: THREE.PerspectiveCamera, slot: 0 | 1 = 0, primaryColour = false) {
    const shadows = renderer.shadowMap;
    const shadowUpdating = Boolean(shadows.enabled && (shadows.autoUpdate || shadows.needsUpdate));
    if (shadowUpdating && !this.sunLight?.castShadow) { renderer.render(root,camera); return; }
    if (shadowUpdating && this.sunLight) {
      this.sunLight.updateWorldMatrix(true, false);
      this.sunLight.target.updateWorldMatrix(true, false);
      const sc = this.sunLight.shadow.camera;
      sc.position.setFromMatrixPosition(this.sunLight.matrixWorld);
      sc.lookAt(this.shadowTargetPos.setFromMatrixPosition(this.sunLight.target.matrixWorld));
      sc.updateProjectionMatrix();
      sc.updateMatrixWorld(true);
      this.shadowMatrix.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse);
    }
    camera.updateWorldMatrix(true,false); this.cameraMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    // Occlusion depends on ordinary opaque depth; shadow cameras, diagnostic overrides
    // and client clipping can see/remove a wall which the visitor's eye cannot.
    const useWalls = this.walls && !shadows.enabled && !shadowUpdating && !root.overrideMaterial && renderer.getRenderTarget?.()?.depthBuffer !== false && !renderer.localClippingEnabled &&
      !renderer.clippingPlanes?.length && !renderer.xr?.isPresenting && renderer.getCurrentViewport &&
      this.walls.prepare(camera,renderer.getCurrentViewport(this.viewport).z,this.viewport.w);
    // A primary colour pass can skip the entire cabinet, including moving
    // doors. Keep shadow refreshes, security views and clipped passes intact.
    const covered = this.behindSlab && slot === 0 && !shadowUpdating && !root.overrideMaterial &&
      !renderer.localClippingEnabled && !renderer.clippingPlanes?.length && !renderer.xr?.isPresenting &&
      renderer.getRenderTarget?.()?.depthBuffer !== false ? this.behindSlab(camera) : undefined;
    try {
      if (covered) covered.visible = false;
      for (const item of this.candidates) {
        const {mesh,source,ranges}=item;
        if (!mesh.visible || mesh.geometry !== source) continue;
        // A changed material or new vertex hook no longer carries the
        // registered bounds guarantee. Let Three submit the original mesh.
        if (item.material && (mesh.material !== item.material || item.material.onBeforeCompile !== item.hook ||
          ('displacementMap' in item.material && item.material.displacementMap))) continue;
        mesh.updateWorldMatrix(true,false);
        this.localClip.multiplyMatrices(this.cameraMatrix,mesh.matrixWorld);
        this.frustum.setFromProjectionMatrix(this.localClip,camera.coordinateSystem);
        const casterShadow = shadowUpdating && mesh.castShadow;
        if (casterShadow) {
          this.localShadowClip.multiplyMatrices(this.shadowMatrix, mesh.matrixWorld);
          this.shadowFrustum.setFromProjectionMatrix(this.localShadowClip, camera.coordinateSystem);
        }
        const material = mesh.material;
        const test = !casterShadow && useWalls && mesh.children.length === 0 && material === item.material && !Array.isArray(material) &&
          material.onBeforeCompile === item.hook && !('displacementMap' in material && material.displacementMap) && !mesh.morphTargetInfluences &&
          mesh.onBeforeRender===THREE.Object3D.prototype.onBeforeRender && material.onBeforeRender===THREE.Material.prototype.onBeforeRender &&
          item.positions?.version===item.version && source.getAttribute('position')===item.positions && material.depthTest && !material.polygonOffset && !material.stencilWrite &&
          (material.depthFunc === THREE.LessEqualDepth || material.depthFunc === THREE.LessDepth) ? this.wallHides : undefined;
        this.targetMatrix = test && !mesh.matrixWorld.equals(this.identity) ? mesh.matrixWorld : null;
        const box = source.boundingBox!;
        const visibleInView = (this.frustum.intersectsBox(box) && !test?.(box)) || (casterShadow && this.shadowFrustum.intersectsBox(box));
        let geometry = visibleInView ? (ranges ? ranges.select(this.frustum, test, casterShadow ? this.shadowFrustum : null, slot) : source) : null;
        if(geometry&&item.page&&slot===0&&!shadows.enabled&&!root.overrideMaterial&&
          !Array.isArray(material)&&!('wireframe' in material&&material.wireframe)&&material.onBeforeRender===THREE.Material.prototype.onBeforeRender&&
          mesh.onBeforeRender===THREE.Object3D.prototype.onBeforeRender&&mesh.onAfterRender===THREE.Object3D.prototype.onAfterRender){
          geometry=geometry===source?item.page.promote(geometry):item.page.select(geometry);
        }
        if (!geometry) { this.hidden.push(mesh); mesh.visible=false; }
        else if(geometry!==source) {this.replaced.push(item);mesh.geometry=geometry;}
      }
      if (slot === 0 && this.cold) this.warmEye(renderer, root, camera, primaryColour);
      if (this.profiles && slot === 0) this.profiles.draw(renderer,root,camera);
      else renderer.render(root,camera);
    } finally {
      if (covered) covered.visible = true;
      for (const item of this.replaced) item.mesh.geometry=item.source;
      for (const mesh of this.hidden) mesh.visible=true;
      this.replaced.length=this.hidden.length=0;
    }
  }
  dispose() {
    this.releaseBuffers();
    this.profiles?.dispose();
    this.candidates.length = 0;
  }
}
