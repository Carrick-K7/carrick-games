import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { VillaCloseStock } from './villaCloseStock.js';
import type { FurnitureKit } from './villaFurnitureForms.js';
import { sharePantryGlaze } from './villaPantryFinish.js';
import { salonTeaSetting } from './villaSalonCeramics.js';

const pairings=[
  [.36,.91,1.03,1.15],[-.19,1.14,1.01,.91],[.47,.91,1.06,.93],
  [-.54,.86,.92,1.12],[-.72,1.17,.98,.92],
];

/** Place settings outside the salon have their own distance to the eye.
 * Reuse the fired profile and palette without switching every upstairs cup
 * to the close cut for a visitor at the foot of the stairs. */
export function chinaServices(root:THREE.Object3D,stock:VillaCloseStock,k:FurnitureKit){
  let order=0;
  return (frame:THREE.Matrix4,x:number,y:number,z:number)=>{
    const [angle,r,green,b]=pairings[order++];
    const placement=frame.clone().multiply(new THREE.Matrix4().makeTranslation(x,y,z))
      .multiply(new THREE.Matrix4().makeRotationY(angle));
    let glaze:THREE.Material|undefined;
    function fire(fine:boolean){
      const parts:THREE.BufferGeometry[]=[];
      const clay=sharePantryGlaze(k,(piece,m,x,y,z)=>{
        if(glaze&&glaze!==m)throw Error('Two glaze atlases on the same cup');
        glaze=m;
        const batch=piece.index?piece.toNonIndexed():piece;
        if(piece!==batch)piece.dispose();
        const count=batch.getAttribute('position').count;
        if(!batch.hasAttribute('color'))batch.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(count*3).fill(1),3));
        const tint=batch.getAttribute('color');
        if(parts.length===1||parts.length===2)
          for(let j=0;j<count;j++)tint.setXYZ(j,tint.getX(j)*r,tint.getY(j)*green,tint.getZ(j)*b);
        parts.push(batch.translate(x,y,z).applyMatrix4(placement));
      });
      salonTeaSetting(clay,0,0,0,fine);
      const g=mergeGeometries(parts,false);
      for(const part of parts)part.dispose();
      g.computeBoundingBox();g.computeBoundingSphere();
      g.userData.villaRigidBatch=true;
      return g;
    }
    const room=fire(false),fine=fire(true);
    if(!glaze)throw Error('Missing tableware');
    const mesh=new THREE.Mesh(room,glaze);
    mesh.name='salon/upper-service';
    mesh.castShadow=mesh.receiveShadow=true;
    const options=new VillaCloseStock([fine.boundingBox!],.0044);
    options.variant(mesh,fine);
    stock.include(options);
    root.add(mesh);
  };
}
