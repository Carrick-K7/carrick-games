import * as THREE from 'three';
import { VillaModelBuilder } from './villaModel.js';
import { sectionLoft, type P3 } from './villaVehicleSections.js';

type Pigment = number | ((x:number,y:number,z:number)=>number);
/** Static scenery batches, with material changes described by the vertex finish
 * at landscape scale. One opaque palette for pavement, structures and aircraft;
 * no billboard, atlas or second camera. Transforms are baked exactly once. */
export class AirportStock {
  readonly builder: VillaModelBuilder;
  private readonly swatch = new THREE.Color();
  constructor(parent:THREE.Object3D, name:string, private readonly paint:THREE.Material) { this.builder=new VillaModelBuilder(parent,name); }
  at(x:number,y:number,z:number,bearing:number,build:()=>void) { this.builder.at(x,y,z,bearing,build); }
  put(g:THREE.BufferGeometry,pigment:Pigment,position:P3=[0,0,0],rotation:P3=[0,0,0]) {
    const p=g.getAttribute('position'), colors=new Float32Array(p.count*3); if(typeof pigment==='number')this.swatch.setHex(pigment);
    for(let i=0;i<p.count;i++) {if(typeof pigment==='function')this.swatch.setHex(pigment(p.getX(i),p.getY(i),p.getZ(i)));this.swatch.toArray(colors,i*3);}
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));this.builder.geometry(g,this.paint,position,rotation);
  }
  loft(rings:P3[][],color:Pigment,direction:P3,base=true,top=true){this.put(sectionLoft(rings,base,top,direction),color);}
  box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,rotation:P3=[0,0,0]) {this.put(new THREE.BoxGeometry(w,h,d),color,[x,y,z],rotation);}
  rod(a:P3,b:P3,r:number,color:number,sides=8,r2=r){const v=new THREE.Vector3(...a),w=new THREE.Vector3(...b),dir=w.sub(v);const g=new THREE.CylinderGeometry(r2,r,dir.length(),sides);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir.clone().normalize()));this.put(g,color,v.addScaledVector(dir,.5).toArray());}
  fan(centre:P3,outline:P3[],colour:number,out:P3) {
    const pos=[...centre,...outline.flat()],indices:number[]=[],a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(...centre),normal=new THREE.Vector3(...out);
    for(let i=0;i<outline.length;i++){const j=(i+1)%outline.length;indices.push(...(a.set(...outline[i]).sub(c).cross(b.set(...outline[j]).sub(c)).dot(normal)>0?[0,i+1,j+1]:[0,j+1,i+1]));}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(indices);g.computeVertexNormals();this.put(g,colour);
  }
  /** A single-sided formed face. Orient each triangle towards the supplied
   * normal even when the passenger-side part is mirrored across the cabin. */
  sheet(cols:number,rows:number,sample:(u:number,v:number)=>P3,color:Pigment,out:P3) {
    const p:number[]=[],ix:number[]=[],preferred=new THREE.Vector3(...out),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++)p.push(...sample(i/cols,j/rows));
    const face=(i:number,j:number,k:number)=>{a.fromArray(p,3*i);b.fromArray(p,3*j).sub(a);c.fromArray(p,3*k).sub(a);b.cross(c);if(b.lengthSq()<1e-16)return;if(b.dot(preferred)>=0)ix.push(i,j,k);else ix.push(i,k,j);};
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const v=j*(cols+1)+i;face(v,v+1,v+cols+1);face(v+1,v+cols+2,v+cols+1);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();this.put(g,color);
  }
  finish(){const group=this.builder.finish();group.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=false;o.receiveShadow=false;}});return group;}
}
