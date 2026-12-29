import * as THREE from 'three';

interface Plane {
  key:string;
  attribute:THREE.BufferAttribute;
  version:number;
  array:THREE.TypedArray;
  step:number;
  normalised:boolean;
}
interface Page {
  source:THREE.BufferGeometry;
  index:THREE.BufferAttribute;
  version:number;
  count:number;
  planes:Plane[];
  geometry:THREE.BufferGeometry;
}

/** A visible range can address 1% of a long run of fitted wood, yet share
 * every vertex and all seven charts with the full run. Keep a compact copy
 * on the software driver until that selection changes. Never weld, reorder
 * triangles or interpret vertex data in a different colour or number space. */
export class VillaRangePage {
  private page?:Page;
  private promoted=false;

  select(g:THREE.BufferGeometry){
    if(this.promoted)return g;
    const p=this.page,idx=g.getIndex(),n=g.drawRange.count;
    if(!idx||g.drawRange.start!==0||!Number.isSafeInteger(n)||n<3||n>idx.count||n%3||
      idx.itemSize!==1||idx.normalized||!(idx.array instanceof Uint16Array||idx.array instanceof Uint32Array)||
      g.indirect||g.groups.length||Object.keys(g.morphAttributes).length)return g;
    if(p){
      if(p.source===g&&p.index===idx&&p.version===idx.version&&p.count===n&&
        Object.keys(g.attributes).length===p.planes.length&&p.planes.every(({key,attribute:a,version,array,step,normalised})=>
          g.getAttribute(key)===a&&a.version===version&&a.array===array&&a.itemSize===step&&a.normalized===normalised&&
          a.usage===THREE.StaticDrawUsage&&a.gpuType===THREE.FloatType&&!a.updateRanges.length&&
          a.onUploadCallback===THREE.BufferAttribute.prototype.onUploadCallback)){
        // Draw ordering and frustum tests must still use the source sphere.
        p.geometry.boundingBox=g.boundingBox;
        p.geometry.boundingSphere=g.boundingSphere;
        return p.geometry;
      }
      return this.promote(g);
    }
    const vertices=g.getAttribute('position')?.count;
    // Small articles already occupy very little space. Reserve the copy
    // for large architectural assemblies where whole rooms are out of view.
    if(!vertices||vertices<4096||n>=idx.count*.84)return this.promote(g);
    const planes:Plane[]=[];
    for(const [key,a] of Object.entries(g.attributes)){
      if(!(a instanceof THREE.BufferAttribute)||a.count!==vertices||a.usage!==THREE.StaticDrawUsage||
        a.itemSize<1||a.itemSize>4||!Number.isInteger(a.itemSize)||a.gpuType!==THREE.FloatType||a.updateRanges.length||
        a.onUploadCallback!==THREE.BufferAttribute.prototype.onUploadCallback||
        !(a.array.buffer instanceof ArrayBuffer)||a.array.length!==a.count*a.itemSize||
        !((a.array instanceof Float32Array&&(a.constructor===THREE.BufferAttribute||a.constructor===THREE.Float32BufferAttribute))||
          (a.array instanceof Uint8Array&&(a.constructor===THREE.BufferAttribute||a.constructor===THREE.Uint8BufferAttribute))))
        return this.promote(g);
      planes.push({key,attribute:a,version:a.version,array:a.array,step:a.itemSize,normalised:a.normalized});
    }
    const dense=new Uint32Array(vertices),old=new Uint32Array(Math.min(vertices,n));
    let length=0;
    for(let i=0;i<n;i++){
      const id=idx.array[i];
      if(id>=vertices||id===(idx.array.BYTES_PER_ELEMENT===2?65535:4294967295))return this.promote(g);
      if(!dense[id]){old[length++]=id;dense[id]=length;}
    }
    if(length>=vertices*.84)return this.promote(g);
    const index=length<=65535?new Uint16Array(n):new Uint32Array(n);
    for(let i=0;i<n;i++)index[i]=dense[idx.array[i]]-1;
    const dst=new THREE.BufferGeometry();
    dst.name='villa/resident-ranges';
    for(const {key,attribute:a,array,step} of planes){
      // Copy raw words. Signed zero, subnormals and normalised colour codes
      // must arrive untouched, including on nonzero byte offsets.
      const bytes=array.BYTES_PER_ELEMENT;
      const src=bytes===4?new Uint32Array(array.buffer,array.byteOffset,array.length):new Uint8Array(array.buffer,array.byteOffset,array.length);
      const to=bytes===4?new Uint32Array(length*step):new Uint8Array(length*step);
      for(let i=0,k=0;i<length;i++){
        const from=old[i]*step;
        for(let j=0;j<step;j++)to[k++]=src[from+j];
      }
      const next=new THREE.BufferAttribute(bytes===4?new Float32Array(to.buffer):new Uint8Array(to.buffer),step,a.normalized);
      next.name=a.name;dst.setAttribute(key,next);
    }
    dst.setIndex(new THREE.BufferAttribute(index,1));
    dst.boundingBox=g.boundingBox;dst.boundingSphere=g.boundingSphere;
    this.page={source:g,index:idx,version:idx.version,count:n,planes,geometry:dst};
    return dst;
  }

  /** Transfer ownership to the ordinary moving range on the first changed
   * selection. That path already streams just the changed index run, without
   * re-uploading geometry on every turn or allocating per-camera copies. */
  promote(g:THREE.BufferGeometry){
    this.dispose();
    this.promoted=true;
    return g;
  }
  dispose(){
    this.page?.geometry.dispose();
    this.page=undefined;
  }
}
