import * as THREE from 'three';
import { VILLA_EXECUTIVE_APRON, villaExecutivePavementContains } from './villaExecutiveApron.js';
import { VILLA_EXECUTIVE_JET_GEAR } from './villaExecutiveJetModelDatums.js';
import type { VillaFlightState } from './villaFlight.js';

/** Cheap wheel/cabin contact for the SOFTWARE renderer, where no sun shadow map
 * is drawn. Never paint the pad permanently: it must be bare when the jet leaves. */
export function createVillaJetGroundContact(parent:THREE.Object3D){
  const positions:number[]=[],rgba:number[]=[],indices:number[]=[];
  const patch=(x:number,z:number,rx:number,rz:number,strength:number)=>{
    const offset=positions.length/3,steps=20;
    const vertex=(x:number,z:number,a:number)=>{positions.push(x,0,z);rgba.push(1,1,1,a);};
    vertex(x,z,strength);
    for(const [ring,alpha] of [[.38,.86],[.72,.37],[1,0]])for(let i=0;i<steps;i++){
      const a=i/steps*Math.PI*2;vertex(x+rx*ring*Math.cos(a),z+rz*ring*Math.sin(a),strength*alpha);}
    for(let i=0;i<steps;i++){
      const f=offset+1+i,n=offset+1+(i+1)%steps;indices.push(offset,n,f);
      for(let j=0;j<2;j++){const a=f+j*steps,b=n+j*steps;indices.push(a,b,b+steps,a,b+steps,a+steps);}}
  };
  patch(0,-.12,2.25,7.45,.25);patch(0,.83,7.2,1.76,.16);
  for(const g of VILLA_EXECUTIVE_JET_GEAR)patch(g.x,g.z,g.r*1.75,g.r*2.3,.63);
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgba,4));geo.setIndex(indices);geo.computeBoundingSphere();
  const mat=new THREE.MeshBasicMaterial({color:0x353832,vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const mesh=new THREE.Mesh(geo,mat);mesh.name='skylark-ground-contact';mesh.visible=false;parent.add(mesh);
  return {update(s:VillaFlightState,visible:boolean){
    const clearance=Math.max(0,s.y-VILLA_EXECUTIVE_APRON.pavementY),fade=Math.max(0,1-clearance/5);
    mesh.visible=visible&&fade>0&&villaExecutivePavementContains(s.x,s.z);
    if(!mesh.visible)return;
    mesh.position.set(s.x,VILLA_EXECUTIVE_APRON.pavementY+.002,s.z);mesh.rotation.y=-s.heading;
    mesh.scale.setScalar(1+clearance*.045);mat.opacity=fade*fade;
  },dispose(){mesh.removeFromParent();geo.dispose();mat.dispose();}};
}
