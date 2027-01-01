import { BATH_FIRES, type BathFire } from './villaBathFires.js';
import * as THREE from 'three';
import { VILLA_CELADON } from './villaCeladonData.js';
import { bindVillaRelief } from './villaFinishAtlas.js';
import { finishTexture, sample01 } from './villaWeatheredFinish.js';
import { deliverVillaPlates, villaPlate } from './villaPlates.js';

const name='inside/celadon-glaze';
const top='celadon/iron',bump='celadon/slip';

/** Muted iron glaze. Colour and tangent slopes are always a matching pair,
 * including on the first paint and after an interrupted bitmap decode. */
export function celadonTile(ware=false){
  const n=64,dye=new Uint8Array(n*n*4),clay=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++){
    const v=Math.round(4*sample01(i,11)-2);
    dye.set([185+2*v,209+v,194+v,255],i*4);clay.set([128,128,72+v,255],i*4);
  }
  const m=ware
    ? new THREE.MeshPhysicalMaterial({name:'bath/fired-porcelain',roughness:.249,ior:1.514,clearcoat:.48,clearcoatRoughness:.162})
    : new THREE.MeshStandardMaterial({name,roughness:.283});
  m.vertexColors=true;
  m.map=finishTexture(top,n,n,dye);
  m.normalMap=finishTexture(bump,n,n,clay,false);
  m.userData.villaInteriorRelief=ware?.31:1;
  m.normalMap!.userData.villaRelief='glaze';
  bindVillaRelief(m);
  return m;
}

export function loadCeladon(m:THREE.MeshStandardMaterial,resolve:(path:string)=>string,redraw:()=>void,ware?:THREE.MeshStandardMaterial){
  const a=m.map,b=m.normalMap,c=ware?.map,d=ware?.normalMap;
  return deliverVillaPlates(VILLA_CELADON,resolve,({grain,relief})=>{
    if(m.map!==a||m.normalMap!==b||ware?.map!==c||ware?.normalMap!==d)return false;
    m.map=villaPlate(grain,top,false);
    m.normalMap=villaPlate(relief,bump,true);
    m.normalMap.userData.villaRelief='glaze';
    // One decode per room set. Duplicating the two 2K plates for the
    // sanitary ware would also leave a gap during a partial replacement.
    if(ware){ware.map=m.map;ware.normalMap=m.normalMap;c?.dispose();d?.dispose();}
    a?.dispose();b?.dispose();
    return true;
  },redraw);
}

// The section starts just behind the joint. Each ring is offset in BOTH
// depth and plan, including the near-vertical foot. Keep the texture chart
// invertible even on a single sample inside the round corners.
// Inset (mm), fraction of depth, tilt from face (deg), accumulated glaze.
const shoulder=[
  [0,0,87,.45],[.19,.31,83,.69],[.52,.53,74,.96],[.97,.704,64,1],
  [1.53,.825,51,.96],[2.17,.915,37,.72],[2.96,.973,20,.44],
  [3.77,.995,6,.19],[4.53,1,0,0],
] as const;
const corners=Array.from({length:24},(_,i)=>{
  const corner=Math.floor(i/6),angle=(corner+(i%6)/5)*Math.PI/2;
  return [corner===0||corner===3?1:-1,corner<2?1:-1,Math.cos(angle),Math.sin(angle)] as const;
});

/** Individual fired shoulders with a 3.4 mm open joint. Every piece takes
 * a different crop of the pour. Equal kiln runs have a shared gauge but
 * different heights, iron tint, and roundover at their corners. */
export function wetWallPanel(w:number,h:number,run=0,room?:BathFire){
  const tint=room?BATH_FIRES[room].wall:[1,1,1];
  const nx=Math.round(w/.24),ny=Math.round(h/.39),pw=w/nx,ph=h/ny,N=corners.length;
  const count=nx*ny,Nv=count*(N*shoulder.length+1),Nt=count*N*(shoulder.length*2-1);
  const xyz=new Float32Array(3*Nv),normal=new Float32Array(xyz.length),uv=new Float32Array(Nv*2),rgb=new Float32Array(xyz.length);
  const indices=Nv<65535?new Uint16Array(Nt*3):new Uint32Array(Nt*3);
  let v=0,j=0;
  for(let row=0;row<ny;row++)for(let col=0;col<nx;col++){
    const k=row*nx+col+run*1009;
    const x=-w/2+(col+.5)*pw,y=(row+.5)*ph,depth=.0073+.0012*sample01(k,155);
    const r=.0054+.0007*sample01(k,74),a=pw/2-.0017-r,b=ph/2-.0017-r;
    const value=.894+.106*sample01(k,34),tea=.974+.052*sample01(k,16);
    const u0=sample01(k,71),v0=sample01(k,38),face=k%2===0?1:-1;
    function vertex(dx:number,dy:number,z:number,nx:number,ny:number,nz:number,pool:number){
      xyz[3*v]=x+dx;xyz[3*v+1]=y+dy;xyz[3*v+2]=z;
      normal[3*v]=nx;normal[3*v+1]=ny;normal[3*v+2]=nz;
      uv[v*2]=u0+face*dx/.768;uv[v*2+1]=v0+face*dy/.768;
      rgb[3*v]=value*tint[0]*tea*(1-.285*pool);
      rgb[3*v+1]=value*tint[1]*(1-.105*pool);
      rgb[3*v+2]=value*tint[2]/tea*(1-.116*pool);v++;
    }
    for(const [inset,f,t,pool] of shoulder){
      const start=v,theta=t*Math.PI/180,s=Math.sin(theta),c=Math.cos(theta);
      const radius=r-.001*inset;
      for(const [sx,sy,dx,dy] of corners){
        vertex(a*sx+dx*radius,b*sy+dy*radius,-.0005+f*(depth+.0005),dx*s,dy*s,c,pool);
      }
      if(f===0)continue;
      for(let i=0;i<N;i++){
        const x=start+i,y=start+(i+1)%N;
        indices[j++]=x-N;indices[j++]=y-N;indices[j++]=y;
        indices[j++]=x-N;indices[j++]=y;indices[j++]=x;
      }
    }
    const centre=v;
    vertex(0,0,depth,0,0,1,0);
    for(let i=0;i<N;i++){
      indices[j++]=centre-N+i;indices[j++]=centre-N+(i+1)%N;indices[j++]=centre;
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(xyz,3));
  g.setAttribute('normal',new THREE.BufferAttribute(normal,3));
  g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  g.setIndex(new THREE.BufferAttribute(indices,1));
  g.userData.villaRigidBatch=true;
  return g;
}
