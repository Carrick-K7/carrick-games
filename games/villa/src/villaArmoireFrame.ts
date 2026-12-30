import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { armoireCuts } from './villaArmoireCuts.js';
import { millSection } from './villaArchitecturalStock.js';
import { FittingSkin } from './villaFittingGeometry.js';
import type { FittedCaseBuilder } from './villaCabinetDressings.js';

type Point=readonly [number,number];
type Rail=0|1|2|3;

export const doorSection=(fine:boolean):Point[]=>armoireCuts.stile.profile
  .filter(p=>fine||p[2]).map(([u,z])=>[u*.001,z*.001]);

export function shoeGuide(fine:boolean){
  const profile=armoireCuts.guide.profile.slice(0,-1).filter(p=>fine||p[2]);
  const die=millSection('x',.124,profile.map(([z,y])=>[z*.001,y*.001]));
  // Preserve the cap normals and longitudinal UV breaks. A planar
  // guide side only needs four distinct positions across its two faces.
  const g=mergeVertices(die,1e-6);
  die.dispose();return g;
}

// Carry stock to both 45-degree mitres, with half a rounded corner at
// either end. Adjacent pieces have identical positions at the cut and
// independent grain. The long faces use analytic, not area-weighted,
// normals so short rails and full-height stiles reflect the same light.
function edge(rail:Rail,half:number,inset:number,steps:number){
  const a=rail*Math.PI/2,ex=Math.cos(a),ey=Math.sin(a);
  const w=half-inset,h=1.17-inset;
  const length=rail%2?w:h,depth=rail%2?h:w;
  const r=Math.max(.00068,.012-inset);
  const points=[] as {x:number;y:number;nx:number;ny:number}[];
  for(const end of [-1,1]){
    for(let j=0;j<=steps;j++){
      const theta=Math.PI*.25*(end>0?j/steps:j/steps-1);
      const c=Math.cos(theta),s=Math.sin(theta);
      const x=depth-r+r*c,y=(length-r)*end+r*s;
      points.push({x:ex*x-ey*y,y:ey*x+ex*y,nx:ex*c-ey*s,ny:ey*c+ex*s});
    }
  }
  return points;
}

export function doorRail(width:number,rail:Rail,fine:boolean){
  const cut=doorSection(fine),steps=fine?9:3;
  const xyz:number[]=[],normal:number[]=[],faces:number[]=[];
  let last=-1;
  const tangent=(i:number)=>{
    const a=cut[(cut.length-1+i-1)%(cut.length-1)],b=cut[i],c=cut[(i+1)%(cut.length-1)];
    const u=new THREE.Vector2(b[1]-a[1],b[0]-a[0]).normalize();
    const v=new THREE.Vector2(c[1]-b[1],c[0]-b[0]).normalize();
    return u.add(v).normalize();
  };
  for(const [i,[inset,z]]of cut.entries()){
    const up=tangent(i);
    const first=xyz.length/3;
    for(const {x,y,nx,ny} of edge(rail,width/2,inset,steps)){
      const k=xyz.length/3;
      xyz.push(x,y,z);normal.push(nx*up.x,ny*up.x,up.y);
      if(i&&k!==first){
        const p=last+k-first;
        faces.push(p-1,p,k,p-1,k,k-1);
      }
    }
    last=first;
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
  g.setIndex(faces);
  return g;
}

// The 0.68 mm corner returns are subpixel across the room. Preserve
// the tenon thickness, all three face planes and the working clearance.
export function panelAtRoomScale(width:number){
  const skin=new FittingSkin();
  let prev=[skin.point(0,0,-.013)];
  for(const [u,z] of [[.060,-.013],[.052,-.0097],[.0441,-.0097],
    [.0441,.0097],[.052,.0097],[.060,.013]]){
    const x=width/2-u,y=1.17-u;
    const ring=[skin.point(x,y,z),skin.point(-x,y,z),skin.point(-x,-y,z),skin.point(x,-y,z)];
    skin.join(ring,prev);prev=ring;
  }
  skin.join([skin.point(0,0,.013)],prev);
  const g=skin.geometry();g.userData.veneerLayup=true;
  return g;
}

/** An actual floating field, 0.6 mm axial room in its rabbet. Raised
 * centres finish at +/-13 mm for the handle and reverse buttons. */
export function raisedLeaf(width:number,fine:boolean){
  const stock=new FittingSkin();
  const ring=(u:number,z:number)=>{
    const row:number[]=[];
    for(const rail of [0,1,2,3] as const){
      const side=edge(rail,width*.5,u*.001,fine?6:2);
      for(const {x,y}of side.slice(1))row.push(stock.point(x,y,z*.001));
    }
    return row;
  };
  const right=[[44.1,9.6],[44.5,10],[50,10],[51.2,9.76],[52,9.66],
    [53.1,9.76],[57,12.32],[58.8,12.87],[59.8,13],[61,13]];
  let previous=[stock.point(0,0,-.013)];
  for(const sign of [-1,1]){
    for(const [u,z]of sign<0?[...right].reverse():right){
      const row=ring(u,sign*z);
      stock.join(row,previous);previous=row;
    }
  }
  stock.join([stock.point(0,0,.013)],previous);
  const g=stock.geometry();g.userData.veneerLayup=true;
  return g;
}

export function frontAssembly(b:FittedCaseBuilder,width:number,oak:THREE.Material,fine:boolean){
  for(const rail of [0,1,2,3] as const)b.geometry(doorRail(width,rail,fine),oak);
  b.geometry(raisedLeaf(width,fine),oak);
}

/** Socket fillets, a machined seat and two round returns. Radius and
 * projection at the hand are shared with both original ray contracts. */
export function pullSections(){
  const rows=[
    [0,12.6,26,0,.32],[0,13.1,26,0,.51],[0,17.8,24.33,0,.86],
    [0,19.1,23.95,0,1.16],[0,19.5,23.5,0,1.22],[0,19.5,22.72,0,1.15],
    [0,19.3,22.15,0,.95],[0,18.3,21.5,0,.75],[0,17.8,20.6,0,.62],
    [0,17.76,17.54,0,.57],[0,17.71,16.58,0,.36],[0,17.67,15.98,0,.42],
    [0,18,15.42,0,1.02],[0,18.8,14.8,0,1.04],[0,20.2,14.4,0,.83],
    [0,21.47,13.5,0,.85],[0,22.3,12.7,0,.96],[0,23,11.54,0,1.1],
    [0,24.7,11,0,1.03],[0,28,11,0,.95],[0,71,11,0,.86]
  ];
  for(let j=0;j<=18;j++){
    const t=j/18,bend=t*Math.PI*.5;
    rows.push([29*(1-Math.cos(bend)),76+29*Math.sin(bend),
      11+3*t*t*(3-2*t),bend,.86+.23*Math.sin(bend*1.58)]);
  }
  return rows;
}
