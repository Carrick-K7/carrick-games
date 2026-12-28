import { vessel } from './villaFittingGeometry.js';
import * as THREE from 'three';
import { type Section,millSection } from './villaArchitecturalStock.js';
import type { VillaModelBuilder } from './villaModel.js';
import { VillaCloseStock } from './villaCloseStock.js';

export const stairStock=()=>new VillaCloseStock([
  new THREE.Box3(new THREE.Vector3(-.882,0,-13.112),new THREE.Vector3(3.264,8.35,.58)),
]);

// Retain the 12 mm key and tangent points of the oiled rail. The upper
// shoulder is milled in three sweeps. Interpolate only the convex arc, never
// across the two flat surfaces inside the key.
export function dressGrip(stock:Section):Section{
  const side=stock.slice(4);
  const arc:(readonly[number,number])[]=[...stock.slice(0,4),side[0]!];
  for(let i=0;i<side.length-1;i++){
    const curve=['x','y'].map((_,j)=>{
      const prev=side[Math.max(0,i-1)]![j]!,a=side[i]![j]!,b=side[i+1]![j]!,end=side[Math.min(i+2,side.length-1)]![j]!;
      const m=(b-prev)/2,n=(end-a)/2;
      return (u:number)=>a+(m+((3*(b-a)-2*m-n)+(2*(a-b)+m+n)*u)*u)*u;
    });
    for(let j=1;j<=4;j++)arc.push([curve[0]!(j/4),curve[1]!(j/4)]);
  }
  return arc;
}

// The aggregate stays 0.6 mm under the oak. Three relieved lanes catch
// grazing light. Each long edge is a real break in the bedding material.
export function gripAggregate(a:number,w:number):Section{
  const edges=[a+.012,a+.008,a+.004];
  return [[a,-.003],[a+w,-.003],[a+w,-.00195],[a+w-.0005,-.00104],[a+w-.001,-.0006],
    ...edges.flatMap(z=>[[z+.00084,-.0006],[z+.00052,-.00091],[z+.00031,-.00143],
      [z-.00031,-.00143],[z-.00052,-.00091],[z-.00084,-.0006]] as const),
    [a+.001,-.0006],[a+.0005,-.00104],[a,-.00195]];
}

const postProfile:Section=[[-.018,-.014],[-.017,-.016],[-.014,-.017],[-.006,-.017],
  [-.005,-.015],[.005,-.015],[.006,-.017],[.014,-.017],[.017,-.016],[.018,-.014],[.018,.011],
  [.016,.014],[.012,.017],[.010,.018],[.006,.018],[.005,.016],[-.005,.016],[-.006,.018],[-.011,.018],
  [-.015,.015],[-.018,.011]];

function sweep(points:Section,length:number,brushed=false){
  const g=millSection('y',length,points);
  const uv=g.getAttribute('uv');
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*2.5/1.6,uv.getY(i)*2.5/(brushed?.3:.256));
  return g;
}

export function rakePost(b:VillaModelBuilder,mat:THREE.Material,x:number,y:number,z:number,gradient:number) {
  const upright=sweep(postProfile,.978);
  const vertices=upright.getAttribute('position');
  const top=1.025-.0935*Math.hypot(1,gradient);
  for(let i=0;i<vertices.count;i++)if(vertices.getY(i)>0){
    vertices.setY(i,top-.449+gradient*vertices.getZ(i));
  }
  upright.computeVertexNormals();
  b.geometry(upright,mat,[x,y+.449,z]);
  // The ferrule follows the inclined cheek. It is not a horizontal plate
  // passing through a raking surface.
  const ring=sweep([[-.021,-.016],[-.017,-.020],[.017,-.020],[.021,-.016],
    [.021,.015],[.016,.021],[-.016,.021],[-.021,.015]],.019,true);
  const p=ring.getAttribute('position');
  for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+gradient*p.getZ(i));
  ring.computeVertexNormals();
  b.geometry(ring,mat,[x,y+.0083,z]);
}

export function castSaddle(b:VillaModelBuilder,mat:THREE.Material,x:number,y:number,z:number,side:number,angle:number){
  const s:Section=[[-.016,-.091],[-.014,-.094],[.013,-.094],[.015,-.092],[.016,-.081],[.018,-.077],
    [.021,-.0745],[.026,-.072],[.033,-.069],[.037,-.064],[.040,-.058],[.040,-.011],
    [.030,-.011],[.030,-.046],[.029,-.050],[.026,-.054],[.021,-.056],[.002,-.060],[-.014,-.067],[-.016,-.070]];
  const g=millSection('z',.061,s.map(([u,v])=>[-side*u,v]));
  const uv=g.getAttribute('uv');
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*2.5/.28,uv.getY(i)*2.5/.256);
  b.geometry(g,mat,[x,y,z],[angle,0,0]);
  // Turned rivet heads are coaxial with the gooseneck; the conical
  // countersink leaves the polished rim proud by only 1.7 mm.
  for(const face of [-1,1]){
    const head=vessel([[.0056,-.0006],[.0056,.00025],[.0049,.0013],[.0042,.0017],
      [.0024,.00155],[.0019,.00125],[.0016,.0004],[0,.0004]],32);
    const p=head.getAttribute('position'),st=new Float32Array(2*p.count);
    for(let i=0;i<p.count;i++)st.set([p.getX(i)/.16,p.getZ(i)/.256],i*2);
    head.setAttribute('uv',new THREE.BufferAttribute(st,2));
    head.rotateX(face*Math.PI/2);
    head.translate(-side*.009,-.080,face*.0305);
    head.rotateX(angle);
    b.geometry(head,mat,[x,y,z]);
  }
}
