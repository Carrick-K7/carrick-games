import { joinStock, measureStock } from './villaGeometryAssembly.js';
import * as THREE from 'three';

type Geometry = THREE.BufferGeometry;
type BufferRelease = { type: 'dispose'; villaBuffers?: Set<Geometry> };

/** A restored renderer attaches a new set of disposal listeners. Notify the
 * old ones before restoration, including both distance variants, without
 * breaking their lifetime link, deleting CPU attributes or clearing morph data. */
export function releaseVillaBuffers(root: THREE.Object3D) {
  const geometry = new Set<Geometry>();
  root.traverse(object => {
    if (object instanceof THREE.InstancedMesh) object.dispatchEvent({type:'dispose'});
    if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points)
      geometry.add(object.geometry);
  });
  // A distant profile can enqueue its fine partner, possibly shared by more
  // than one mesh. Set iteration visits these additions exactly once.
  const event: BufferRelease = {type:'dispose',villaBuffers:geometry};
  for (const shape of geometry) shape.dispatchEvent(event);
}

// Several rooms can instance the same distant and fine die. The first
// release of their shared stock retires its matching profile once.
const retirement=new WeakMap<Geometry,WeakSet<Geometry>>();
type Variant = { deviation?:number; mesh: THREE.Mesh; distant: Geometry; near: Geometry; sites?:readonly THREE.Box3[] };

/** Build the visible version of a small group of fixed details twice. Both
 * go through the same material charts and transforms. For the near draw the
 * actual replacement is merged with unaffected pieces of the batch, so the
 * display never draws a second copy of the object, even in a depth pass. */
export class VillaCloseStock {
  private phase: 'fixed'|'distant'|'near' = 'fixed';
  private readonly distant = new WeakSet<Geometry>();
  private readonly fine = new Map<THREE.Material,Geometry[]>();
  private readonly variants: Variant[] = [];
  private readonly applied: Variant[] = [];
  private readonly bounded: {mesh:THREE.Mesh; parts:readonly THREE.Box3[]; distance:number}[] = [];
  private readonly hidden: THREE.Mesh[] = [];
  private readonly clip = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly eye = new THREE.Vector3();
  private readonly box = new THREE.Box3();
  private readonly centre = new THREE.Vector3(-8.6,1.1,4.7);

  constructor(private readonly sites?:readonly THREE.Box3[],private readonly deviation?:number){}

  /** Register an independently milled batch before indexing the scene. */
  include(other:VillaCloseStock){
    if(this===other||this.applied.length||other.applied.length)throw Error('Active stock');
    other.finish();
    for (const item of other.bounded) this.enclose(item.mesh,item.parts,item.distance);
    for(const item of other.variants){
      if(this.variants.some(v=>v.mesh===item.mesh))throw Error('Duplicate stock');
      this.variants.push(item);
    }
  }

  model(distant:()=>void, near:()=>void) {
    if(this.phase!=='fixed')throw Error('Nested local detail');
    try{
      this.phase='distant'; distant();
      this.phase='near'; near();
    } finally {this.phase='fixed';}
  }

  /** False for the representative shapes used by the fixed offline surveys.
   * Only the visible refinement is kept apart during fabrication. */
  collect(material:THREE.Material, piece:Geometry) {
    if(this.phase==='distant')this.distant.add(piece);
    if(this.phase!=='near')return false;
    const parts=this.fine.get(material);
    if(parts)parts.push(piece); else this.fine.set(material,[piece]);
    return true;
  }

  bind(mesh:THREE.Mesh, material:THREE.Material, pieces:Geometry[]) {
    const parts=this.fine.get(material);
    const changed=pieces.some(g=>this.distant.has(g));
    if(!parts&&!changed)return;
    if(!parts||!changed)throw Error('Mismatched finish in the near and distant assemblies');
    const near=joinStock([...pieces.filter(g=>!this.distant.has(g)),...parts]);
    this.fine.delete(material);
    for(const part of parts)part.dispose();
    if(!near)throw Error('Mismatched local stock attributes');
    this.variant(mesh,near);
  }

  /** A single instanced solid can change its section without touching
   * the instance transforms, including a pressed key's current travel. */
  variant(mesh:THREE.Mesh,near:THREE.BufferGeometry){
    if(mesh.geometry===near||this.variants.some(v=>v.mesh===mesh))throw Error('Duplicate profile');
    measureStock(near);
    near.userData.villaRigidBatch=true;
    const distant=mesh.geometry;
    const attached=retirement.get(distant)??new WeakSet<Geometry>();
    if(!attached.has(near)){
      attached.add(near);
      retirement.set(distant,attached);
      const release=(event:BufferRelease)=>{
        if (event.villaBuffers) { event.villaBuffers.add(near); return; }
        distant.removeEventListener('dispose',release);
        attached.delete(near);
        near.dispose();
      };
      distant.addEventListener('dispose',release);
    }
    this.variants.push({mesh,distant,near,sites:this.sites,deviation:this.deviation});
  }

  finish(){
    if(this.fine.size)throw Error('Unmatched near materials');
  }

  /** A sphere enclosing two long, thin fringes reaches across floors
   * and well beyond the ends of the rug. Keep the measured boxes for
   * each side separately. Pass a distance only for a material whose
   * fragment contribution is exactly zero beyond that radius. */
  enclose(mesh:THREE.Mesh,parts:readonly THREE.Box3[],distance=Infinity) {
    if(!parts.length || this.bounded.some(s=>s.mesh===mesh)) throw Error('Invalid stock bounds');
    this.bounded.push({mesh,parts,distance});
  }

  /** Both eyes use their own focal distance. Tilt-shift view offsets never
   * change the field point. Small prop outlines differ by less than a pixel
   * at the boundary. Always restore stock for surveys, disposal and picking. */
  draw(camera:THREE.PerspectiveCamera, render:()=>void, height=2160) {
    const first=this.hidden.length;
    try {
      if(this.bounded.length) {
        camera.updateWorldMatrix(true,false);
        this.eye.setFromMatrixPosition(camera.matrixWorld);
        this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),
          camera.coordinateSystem);
        for(const {mesh,parts,distance} of this.bounded) {
          if(!mesh.visible || mesh.castShadow || mesh.children.length || !mesh.frustumCulled)continue;
          mesh.updateWorldMatrix(true,false);
          let intersects=false;
          for(const local of parts) {
            this.box.copy(local).applyMatrix4(mesh.matrixWorld);
            if(this.frustum.intersectsBox(this.box) &&
               (distance===Infinity||this.box.distanceToPoint(this.eye)<=distance)) {
              intersects=true;
              break;
            }
          }
          if(!intersects){this.hidden.push(mesh);mesh.visible=false;}
        }
      }
      this.withFine(render,camera,height);
    } finally {
      while(this.hidden.length>first)this.hidden.pop()!.visible=true;
    }
  }

  withFine(render:(items:readonly Variant[])=>void,camera?:THREE.PerspectiveCamera,height=2160) {
    if(this.applied.length){render(this.applied);return;}
    try {
      const limit=camera?Math.max(19,15*camera.getFocalLength()/19):Infinity;
      // Vertical projection includes zoom and the actual viewpoint's
      // offset. A tiny part may simplify outside its sub-pixel outline.
      const pixels=camera?Math.max(1,height)*.5*camera.projectionMatrix.elements[5]:Infinity;
      for(const variant of this.variants) {
        if(camera){
          const sites=variant.sites;
          const boundary=variant.deviation===undefined?limit:variant.deviation*pixels;
          if(sites?!sites.some(s=>s.distanceToPoint(camera.position)<=boundary):
            camera.position.distanceTo(this.centre)>limit)continue;
        }
        if(variant.mesh.geometry!==variant.distant)continue;
        this.applied.push(variant);
        variant.mesh.geometry=variant.near;
      }
      render(this.applied);
    } finally {
      for(const variant of this.applied)variant.mesh.geometry=variant.distant;
      this.applied.length=0;
    }
  }
}
