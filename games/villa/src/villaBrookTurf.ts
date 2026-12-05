import * as THREE from 'three';
import { VILLA_BROOK_TURF as box, VILLA_BROOK_TURF_ROWS } from './villaBrookLandscape.js';

/** Original 680 m turf footprint, orientation and 2.5 m grass photograph, but
 * the channel is CUT all the way across it. Never rotate/translate this mesh:
 * the two banks here are already in the same world metres as the other land. */
export function createVillaBrookTurfGeometry(){
  const pos:number[]=[],uv:number[]=[],ids:number[]=[];
  for(const half of VILLA_BROOK_TURF_ROWS){
    const first=pos.length/3,n=half[0]!.length;
    for(const [i,row] of half.entries())for(const [j,p] of row.entries()){
      pos.push(p.x,p.y,p.z);uv.push((p.x-box.minX)/2.5,(box.maxZ-p.z)/2.5);
      if(i&&j){const a=first+(i-1)*n+j-1,b=a+n;ids.push(a,a+1,b,a+1,b+1,b);}
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(ids);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;
}
