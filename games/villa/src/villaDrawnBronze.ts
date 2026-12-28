import * as THREE from 'three';
import { VILLA_BRONZE } from './villaBronzeData.js';
import { bindVillaRelief } from './villaFinishAtlas.js';
import { finishTexture, sample01 } from './villaWeatheredFinish.js';
import { deliverVillaPlates, villaPlate } from './villaPlates.js';
import { millSection, type Section } from './villaArchitecturalStock.js';

const name='openings/satin-bronze';

export function satinBronze(){
  const w=128,h=128,colour=new Uint8Array(w*h*4),relief=new Uint8Array(w*h*4);
  for(let i=0;i<w*h;i++){
    const v=Math.round((sample01(i>>7,38)-.5)*13+(sample01(i,164)-.5)*4);
    colour.set([118+v,96+v,77+v,255],4*i);
    relief.set([128,128,99-v,255],4*i);
  }
  const m=new THREE.MeshPhysicalMaterial({
    color:0xd1d0ca,metalness:.80,roughness:.39,
    map:finishTexture(name+'/satin',w,h,colour),
    normalMap:finishTexture(name+'/brush',w,h,relief,false),
    // A rotary brush dragged down the length of the material scatters
    // across the striations. In millSection the length is U, not V.
    anisotropy:.46,anisotropyRotation:Math.PI*.5,vertexColors:true,
  });
  m.name=name;
  m.userData.villaMilledShadow=true;
  m.normalMap!.userData.villaRelief='bronze';
  m.userData.villaInteriorRelief=1;
  bindVillaRelief(m);
  return m;
}

export function loadBronze(m:THREE.MeshPhysicalMaterial,resolve:(path:string)=>string,redraw:()=>void, receivers:readonly THREE.MeshStandardMaterial[]=[]) {
  const grainMap=m.map,reliefMap=m.normalMap;
  return deliverVillaPlates(VILLA_BRONZE,resolve,({grain,relief})=>{
    if(m.map!==grainMap||m.normalMap!==reliefMap)return false;
    m.map=villaPlate(grain,name+'/satin',false);
    m.normalMap=villaPlate(relief,name+'/brush',true);
    m.normalMap.userData.villaRelief='bronze';
    // Stainless uses the same measured tool marks as bronze, with
    // its own metal colour. Never recode the slope chart as sRGB.
    for(const receiver of receivers)if(receiver.normalMap===reliefMap)receiver.normalMap=m.normalMap;
    grainMap?.dispose();reliefMap?.dispose();
    return true;
  },redraw);
}

export function drawnSection(axis:'x'|'y'|'z',length:number,shape:Section,
  piece:number,gain=1,ends:'closed'|'socketed'='closed'){
  const g=millSection(axis,length,shape,ends),uv=g.getAttribute('uv'),n=g.getAttribute('normal');
  const colours=new Float32Array(uv.count*3);
  const u=sample01(piece,9),v=sample01(163,piece),k=gain*(.97+.059*sample01(piece,94));
  for(let i=0;i<uv.count;i++){
    const end=Math.abs(axis==='x'?n.getX(i):axis==='y'?n.getY(i):n.getZ(i))>.92;
    const d=k*(end?.79:1);
    uv.setXY(i,u+2.5*uv.getX(i)/1.6,v+2.5*uv.getY(i)/.256);
    colours.set([d,d,d],i*3);
  }
  g.setAttribute('color',new THREE.BufferAttribute(colours,3));return g;
}
