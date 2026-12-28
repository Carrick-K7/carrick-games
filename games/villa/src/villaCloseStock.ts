import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Geometry = THREE.BufferGeometry;
type Variant = { mesh: THREE.Mesh; distant: Geometry; near: Geometry; sites?:readonly THREE.Box3[] };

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
  private readonly centre = new THREE.Vector3(-8.6,1.1,4.7);

  constructor(private readonly sites?:readonly THREE.Box3[]){}

  /** Register an independently milled batch before indexing the scene. */
  include(other:VillaCloseStock){
    if(this===other||this.applied.length||other.applied.length)throw Error('Active stock');
    other.finish();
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
    const near=mergeGeometries([...pieces.filter(g=>!this.distant.has(g)),...parts],false);
    this.fine.delete(material);
    for(const part of parts)part.dispose();
    if(!near)throw Error('Mismatched local stock attributes');
    this.variant(mesh,near);
  }

  /** A single instanced solid can change its section without touching
   * the instance transforms, including a pressed key's current travel. */
  variant(mesh:THREE.Mesh,near:THREE.BufferGeometry){
    if(mesh.geometry===near||this.variants.some(v=>v.mesh===mesh))throw Error('Duplicate profile');
    near.computeBoundingBox();
    near.computeBoundingSphere();
    near.userData.villaRigidBatch=true;
    const distant=mesh.geometry;
    const release=()=>{
      distant.removeEventListener('dispose',release);
      near.dispose();
    };
    distant.addEventListener('dispose',release);
    this.variants.push({mesh,distant,near,sites:this.sites});
  }

  finish(){
    if(this.fine.size)throw Error('Unmatched near materials');
  }

  /** Both eyes use their own focal distance. Tilt-shift view offsets never
   * change the field point. Small prop outlines differ by less than a pixel
   * at the boundary. Always restore stock for surveys, disposal and picking. */
  draw(camera:THREE.PerspectiveCamera, render:()=>void) {
    this.withFine(render,camera);
  }

  withFine(render:(items:readonly Variant[])=>void,camera?:THREE.PerspectiveCamera) {
    if(this.applied.length){render(this.applied);return;}
    try {
      const limit=camera?Math.max(19,15*camera.getFocalLength()/19):Infinity;
      for(const variant of this.variants) {
        if(camera){
          const sites=variant.sites;
          if(sites?!sites.some(s=>s.distanceToPoint(camera.position)<=limit):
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
