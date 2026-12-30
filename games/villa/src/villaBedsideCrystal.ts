import * as THREE from 'three';
import { turn } from './villaFurnitureForms.js';
import type { VillaCloseStock } from './villaCloseStock.js';
import type { Side } from './villaBowerProfile.js';
import { bedside } from './villaBedside.js';

/** Fluted water beaker. The polished upper part and the inside of the
 * bowl use different radii. Stop all cuts below the drinking edge. */
export function flutedGlass(fine:boolean){
  const count=fine?192:96;
  const g=turn([[0,.0024],[.021,.0024],[.026,.0019],[.028,.0003],[.029,0],
    [.033,0],[.0345,.0005],[.0358,.0019],[.0364,.0048],[.0366,.008],
    [.0368,.011],[.037,.013],[.0373,.020],[.0375,.033],[.0379,.049],
    [.0384,.063],[.03865,.069],[.0388,.073],[.039,.084],[.0393,.094],
    [.0394,.0961],[.03925,.09675],[.03887,.0971],[.03842,.09722],
    [.03789,.09705],[.0376,.09672],[.03748,.0962],[.03741,.094],
    [.03682,.074],[.03613,.046],[.0355,.029],[.0347,.018],[.034,.0155],
    [.0325,.0134],[.029,.0122],[.024,.012],[0,.012]],count);
  const p=g.getAttribute('position'),col:number[]=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i),a=Math.atan2(z,x);
    const fluting=1-Math.pow(.5+.5*Math.cos(16*a+.28*y),1.75);
    const wall=Math.hypot(x,z)>.036+.017*y&&y>=.008;
    const flute=wall?fluting*THREE.MathUtils.smoothstep(y,.008,.020)*(1-THREE.MathUtils.smoothstep(y,.061,.073)):0;
    const base=y<.015?1:0,rim=y>.0956?1:0;
    const shift=.00105*flute;
    p.setXYZ(i,x-shift*Math.cos(a),y,z-shift*Math.sin(a));
    col.push(.868-.218*flute-.26*base,.952-.155*flute-.12*base,.94-.11*flute-.083*base,
      .129+.16*flute+.255*base+.425*rim);
  }
  g.computeVertexNormals();
  const normals=g.getAttribute('normal'),n=new THREE.Vector3(),u=n.clone();
  for(let i=1;i<p.count-1;i+=count+1){
    n.fromBufferAttribute(normals,i).add(u.fromBufferAttribute(normals,i+count)).normalize();
    for(const j of [i,i+count])normals.setXYZ(j,n.x,n.y,n.z);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,4));
  return g;
}

export function bedsideCrystal(root:THREE.Object3D,frame:THREE.Matrix4,room:Side,
    toggle:VillaCloseStock,finish:THREE.Material){
  const sign=room==='guest'?-1:1,{x,z}=bedside(room,sign);
  function place(fine:boolean){
    const g=flutedGlass(fine).translate(x-sign*.219,.6037,z-.188).applyMatrix4(frame);
    g.computeBoundingBox();g.computeBoundingSphere();
    return g;
  }
  const beaker=new THREE.Mesh(place(false),finish);
  beaker.name='bedside/glass-'+room;beaker.receiveShadow=true;
  root.add(beaker);toggle.variant(beaker,place(true));
}
