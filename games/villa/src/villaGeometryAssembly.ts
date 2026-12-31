import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three';

/** Local stock is authored once, before upload. A point and its normal always
 * travel as a pair. Leave parametric shapes, packed streams and any active
 * animation to the regular Three operations. */
function triplets(a:THREE.BufferAttribute|THREE.InterleavedBufferAttribute|undefined) {
  return a instanceof THREE.BufferAttribute && a.itemSize === 3 && !a.normalized &&
    (a.constructor === THREE.BufferAttribute || a.constructor === THREE.Float32BufferAttribute) &&
    a.array instanceof Float32Array ? a.array : undefined;
}

/** Read the positions once for both bounds. The sphere uses the centre of
 * the box and the distance to the farthest vertex, including unused rows. */
export function measureStock(g:THREE.BufferGeometry, box=true, sphere=true) {
  const xyz=triplets(g.getAttribute('position'));
  if (!xyz?.length || g.morphAttributes.position) {
    if(box)g.computeBoundingBox();
    if(sphere)g.computeBoundingSphere();
    return;
  }
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(let i=0;i<xyz.length;i+=3) {
    const x=xyz[i],y=xyz[i+1],z=xyz[i+2];
    x0=Math.min(x0,x);y0=Math.min(y0,y);z0=Math.min(z0,z);
    x1=Math.max(x1,x);y1=Math.max(y1,y);z1=Math.max(z1,z);
  }
  if(box) {
    const bounds=g.boundingBox ??= new THREE.Box3();
    bounds.min.set(x0,y0,z0);bounds.max.set(x1,y1,z1);
  }
  if(sphere) {
    const bound=g.boundingSphere ??= new THREE.Sphere();
    const c=bound.center.set((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5);
    let radius2=0;
    for(let i=0;i<xyz.length;i+=3){
      const x=c.x-xyz[i],y=c.y-xyz[i+1],z=c.z-xyz[i+2];
      radius2=Math.max(radius2,x*x+y*y+z*z);
    }
    bound.radius=Math.sqrt(radius2);
  }
}

/** Move a cut into the room in place. Preserve Float32 rounding, both update
 * counters and the inverse transpose even for non-uniform scales. */
export function placeStock(g:THREE.BufferGeometry, frame:THREE.Matrix4) {
  const position=g.getAttribute('position'), normal=g.getAttribute('normal');
  const xyz=triplets(position), n=triplets(normal);
  const e=frame.elements;
  if(!xyz || !n || xyz.length!==n.length || 'parameters' in g || g.hasAttribute('tangent') ||
      Object.getPrototypeOf(g)!==THREE.BufferGeometry.prototype || Object.keys(g.morphAttributes).length ||
      e[3]!==0 || e[7]!==0 || e[11]!==0 || e[15]!==1 || xyz.buffer===n.buffer) {
    return g.applyMatrix4(frame);
  }
  const m=new THREE.Matrix3().getNormalMatrix(frame).elements;
  for(let i=0;i<xyz.length;i+=3){
    const x=xyz[i],y=xyz[i+1],z=xyz[i+2];
    xyz[i]=e[0]*x+e[4]*y+e[8]*z+e[12];
    xyz[i+1]=e[1]*x+e[5]*y+e[9]*z+e[13];
    xyz[i+2]=e[2]*x+e[6]*y+e[10]*z+e[14];
    const a=n[i],b=n[i+1],c=n[i+2];
    const u=m[0]*a+m[3]*b+m[6]*c,v=m[1]*a+m[4]*b+m[7]*c,w=m[2]*a+m[5]*b+m[8]*c;
    const scale=1/(Math.sqrt(u*u+v*v+w*w)||1);
    n[i]=u*scale;n[i+1]=v*scale;n[i+2]=w*scale;
  }
  position.needsUpdate=true;
  normal.needsUpdate=true;
  if(g.boundingBox || g.boundingSphere)measureStock(g,!!g.boundingBox,!!g.boundingSphere);
  return g;
}

// The cutters below emit ordinary separate Float32 streams. Preserve the
// order of the index stream: upholstery charts address individual corners.
function plain(a:THREE.BufferAttribute|THREE.InterleavedBufferAttribute):a is THREE.BufferAttribute {
  return a instanceof THREE.BufferAttribute && a.array instanceof Float32Array &&
    (a.constructor===THREE.Float32BufferAttribute || a.constructor===THREE.BufferAttribute) &&
    (a.itemSize===2||a.itemSize===3) && !a.normalized && a.gpuType===THREE.FloatType;
}

export function cutFaces(g:THREE.BufferGeometry) {
  if(!g.index)return g;
  if(Object.keys(g.morphAttributes).length || g.morphTargetsRelative || !Object.values(g.attributes).every(plain)) {
    return g.toNonIndexed();
  }
  const index=g.index.array, result=new THREE.BufferGeometry();
  for(const name in g.attributes) {
    const a=g.attributes[name], source=a.array;
    const target=new Float32Array(index.length*a.itemSize);
    if(a.itemSize===3) {
      for(let i=0,o=0;i<index.length;i++,o+=3){
        const k=3*index[i];
        target[o]=source[k];target[o+1]=source[k+1];target[o+2]=source[k+2];
      }
    } else {
      for(let i=0,o=0;i<index.length;i++,o+=2){
        const k=2*index[i];
        target[o]=source[k];target[o+1]=source[k+1];
      }
    }
    result.setAttribute(name,new THREE.BufferAttribute(target,a.itemSize));
  }
  for(const {start,count,materialIndex} of g.groups)result.addGroup(start,count,materialIndex);
  return result;
}

/** One batch per finish, with no material groups. Place each run of indices
 * directly in its final typed buffer. 65535 is reserved for restart. */
export function joinStock(pieces:THREE.BufferGeometry[]) {
  const fallback=()=>mergeGeometries(pieces,false);
  if(!pieces[0]?.index)return fallback();
  const first=pieces[0].attributes, keys=Object.keys(first);
  let vertices=0, corners=0;
  for(const g of pieces){
    const ix=g.index;
    if(!ix || ix.normalized || ix.itemSize!==1 ||
        !(ix.array instanceof Uint16Array || ix.array instanceof Uint32Array) ||
        !g.attributes.position || g.morphTargetsRelative || Object.keys(g.morphAttributes).length ||
        Object.keys(g.attributes).length!==keys.length)return fallback();
    for(const k of keys){
      const a=g.attributes[k];
      if(!plain(a)||a.itemSize!==first[k].itemSize||a.count!==g.attributes.position.count)return fallback();
    }
    vertices+=g.attributes.position.count;corners+=ix.count;
  }
  const batch=new THREE.BufferGeometry();
  const index=vertices>65535?new THREE.Uint32BufferAttribute(corners,1):new THREE.Uint16BufferAttribute(corners,1);
  let base=0, offset=0, top=0;
  for(const piece of pieces){
    const run=piece.index!.array;
    for(let i=0;i<run.length;i++){
      const x=base+run[i];
      top=Math.max(top,x);index.array[offset++]=x;
    }
    base+=piece.attributes.position.count;
  }
  if(top>=vertices)return fallback();
  batch.setIndex(vertices>65535&&top<65535?new THREE.Uint16BufferAttribute(index.array,1):index);
  for(const k of keys){
    const width=first[k].itemSize, target=new Float32Array(vertices*width);
    let at=0;
    for(const piece of pieces){
      const src=piece.attributes[k].array;
      target.set(src,at);at+=src.length;
    }
    batch.setAttribute(k,new THREE.BufferAttribute(target,width));
  }
  return batch;
}

/** Float32 accumulation, one face at a time, in the original order. The
 * per-face rounding is important along the fine folded edges of the linen. */
export function smoothStock(g:THREE.BufferGeometry) {
  const pos=g.getAttribute('position'),xyz=triplets(pos), previous=g.getAttribute('normal');
  const ix=g.index;
  if(!xyz || !ix || ix.itemSize!==1 || ix.normalized || ix.count%3 ||
      !(ix.array instanceof Uint32Array || ix.array instanceof Uint16Array) ||
      (previous && (!triplets(previous)||previous.count!==pos.count||previous.array.buffer===xyz.buffer))) {
    g.computeVertexNormals();return;
  }
  const ids=ix.array;
  const out=previous ?? new THREE.BufferAttribute(new Float32Array(xyz.length),3);
  const n=out.array;
  if(!previous)g.setAttribute('normal',out);
  else n.fill(0);
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i]*3,b=ids[i+1]*3,c=ids[i+2]*3;
    const x=xyz[c]-xyz[b],y=xyz[c+1]-xyz[b+1],z=xyz[c+2]-xyz[b+2];
    const u=xyz[a]-xyz[b],v=xyz[a+1]-xyz[b+1],w=xyz[a+2]-xyz[b+2];
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
    n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz;
    n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz;
    n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz;
  }
  for(let i=0;i<n.length;i+=3){
    const x=n[i],y=n[i+1],z=n[i+2],k=1/(Math.sqrt(x*x+y*y+z*z)||1);
    n[i]=x*k;n[i+1]=y*k;n[i+2]=z*k;
  }
  out.needsUpdate=true;
}
