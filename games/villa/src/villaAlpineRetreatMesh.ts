import * as THREE from 'three';
import { RiparianMesh } from './villaRiparianGround.js';

type Point = readonly [number,number,number];
type TubeStation = readonly [x:number,y:number,z:number, radius:number, breadth?:number];
type BodyStation = readonly [x:number,y:number, rise:number, beam:number];
const tau=2*Math.PI;

/** Indexed, pigmented organic skins; no geometry/material/mesh per tree limb,
 * toe or belly marking. All authoring arrays die after the batch is finished. */
export class AlpineSkin extends RiparianMesh {
  pt(p:Point,color:THREE.Color,shade=1) {return this.vertex(p[0],p[1],p[2],color,shade);}
  shell(prev:number[],next:number[]) {
    if(prev.length===1) {for(let j=0;j<next.length;j++)this.tri(prev[0]!,next[(j+1)%next.length]!,next[j]!);return;}
    if(next.length===1) {for(let j=0;j<prev.length;j++)this.tri(prev[j]!,prev[(j+1)%prev.length]!,next[0]!);return;}
    for(let j=0;j<prev.length;j++){const k=(j+1)%prev.length;this.tri(prev[j]!,prev[k]!,next[j]!);this.tri(prev[k]!,next[k]!,next[j]!);}
  }
  /** Metre-scale articulated tube. After-station widening makes a brush tail,
   * tapered radial fluting makes a pine limb; the tangent planes follow bends. */
  tube(stations:readonly TubeStation[],sides:number,pigment:THREE.Color,flute=0, colorAt?:(k:number,angle:number)=>THREE.Color) {
    const u=new THREE.Vector3(),v=new THREE.Vector3(),axis=new THREE.Vector3(),ref=new THREE.Vector3();
    const first=stations[0]!,last=stations[stations.length-1]!;
    ref.set(0,0,1); if(Math.abs(last[2]-first[2])>.84*Math.hypot(last[0]-first[0],last[1]-first[1],last[2]-first[2]))ref.set(1,0,0);
    let prev=[this.vertex(first[0],first[1],first[2],pigment)];
    for(let k=0;k<stations.length;k++){
      const s=stations[k]!,a=stations[Math.max(0,k-1)]!,b=stations[Math.min(stations.length-1,k+1)]!;
      axis.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();u.crossVectors(ref,axis).normalize();v.crossVectors(axis,u);
      const next:number[]=[];
      if(s[3]===0)next.push(this.vertex(s[0],s[1],s[2],colorAt?.(k,0)??pigment));
      else for(let j=0;j<sides;j++){
        const angle=tau*j/sides;const f=1+flute*(Math.cos(3*angle+.13*k)+.4*Math.cos(5*angle-.1*k));
        const across=Math.cos(angle)*s[3]*f,depth=Math.sin(angle)*(s[4]??s[3])*f;
        next.push(this.vertex(s[0]+u.x*across+v.x*depth,s[1]+u.y*across+v.y*depth,s[2]+u.z*across+v.z*depth,
          colorAt?.(k,angle)??pigment,.94+.06*Math.cos(2*angle)));
      }
      if(k||s[3]>0)this.shell(prev,next); prev=next;
    }
    if(prev.length>1)this.shell(prev,[this.vertex(last[0],last[1],last[2],pigment)]);
  }
  /** Nose toward +X, angle zero at spine, positive angles towards +Z. */
  body(stations:readonly BodyStation[],sides:number,colorAt:(x:number,up:number,side:number)=>THREE.Color,cz=0){
    let prev:number[]=[];
    for(const [x,y,r,s] of stations){
      const row:number[]=[];
      for(let j=0;j<(r>0?sides:1);j++){
        const a=tau*j/sides, up=Math.cos(a),side=Math.sin(a);row.push(this.vertex(x,y+r*up,cz+s*side,colorAt(x,up,side)));
      }
      if(prev.length)this.shell(prev,row);prev=row;
    }
  }
  oval(x:number,y:number,z:number,rx:number,ry:number,rz:number,color:THREE.Color,sides=10){
    const rows: BodyStation[]=[];
    for(let j=0;j<=6;j++){const a=j*Math.PI/6,s=j===0||j===6?0:Math.sin(a);rows.push([x-rx*Math.cos(a),y,s*ry,s*rz]);}
    this.body(rows,sides,()=>color,z);
  }
  /** A fin or pinna with two real faces sharing its rim and a raised rib. */
  lobe(rim:readonly Point[],mid:Point,thickness:Point,color:THREE.Color){
    const ring=rim.map(p=>this.pt(p,color,.89));
    const a=this.vertex(mid[0]+thickness[0],mid[1]+thickness[1],mid[2]+thickness[2],color,1.12);
    const b=this.vertex(mid[0]-thickness[0],mid[1]-thickness[1],mid[2]-thickness[2],color,.86);
    for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;this.tri(a,ring[i]!,ring[j]!);this.tri(b,ring[j]!,ring[i]!);}
  }
  finish(){const g=this.geometry();g.computeBoundingBox();g.computeBoundingSphere();return g;}
}
