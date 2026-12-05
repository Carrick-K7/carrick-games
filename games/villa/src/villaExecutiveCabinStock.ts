import * as THREE from 'three';
import { roundedLoop, ovalLoop, type P2, type P3 } from './villaVehicleSections.js';

export type { P2, P3 };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export const palette = {
  ivory: 0xece1cc, mould: 0xd8c9ae, parchment: 0xd7c4a6, chalk: 0xf0e3c9,
  oatmeal: 0xd6bd9e, hide: 0xbd9d7e, seam: 0xaa8d73, thread: 0xe2cfaf,
  ink: 0x222e32, seal: 0x333d3c, slate: 0x596569, basalt: 0x424b4d,
  walnut: 0x71503d, burl: 0x8e6650, root: 0x503c32, edge: 0xb78d67,
  champagne: 0xc6a779, silver: 0xb5bfc0, wool: 0x958c7e, border: 0x64635d,
  shade: 0x484942, pool: 0xffdeb0, pear: 0xe8d7b4,
} as const;

/** Indexed metre-scale shop stock. All dies, seats, stitches and reveals write
 * directly to the final material batch; no intermediate Mesh per fitting. */
export class CabinBatch {
  private readonly pos: number[] = [];
  private readonly rgb: number[] = [];
  private readonly ix: number[] = [];
  private readonly colors = new Map<number, THREE.Color>();
  private readonly parts: { name: string; start: number; count: number }[] = [];
  private pose = { x: 0, y: 0, z: 0, cos: 1, sin: 0 };
  at(x: number, y: number, z: number, yaw: number, draw: () => void) {
    const old = this.pose, c = Math.cos(yaw), s = Math.sin(yaw);
    this.pose = { x: old.x + x * old.cos + z * old.sin, y: old.y + y, z: old.z + z * old.cos - x * old.sin,
      cos: old.cos * c - old.sin * s, sin: old.sin * c + old.cos * s };
    draw(); this.pose = old;
  }
  part(name: string, draw: () => void) {
    const start = this.ix.length; draw();
    if (this.ix.length > start) this.parts.push({name, start, count: this.ix.length - start});
  }
  private vert([x,y,z]: P3, col: number, light = 1) {
    const p = this.pose, id = this.pos.length / 3;
    this.pos.push(p.x + p.cos * x + p.sin * z, p.y + y, p.z - p.sin * x + p.cos * z);
    let c = this.colors.get(col); if (!c) { c = new THREE.Color(col); this.colors.set(col, c); }
    this.rgb.push(c.r * light, c.g * light, c.b * light); return id;
  }
  private reverse(a: P3, b: P3, d: P3, out: P3) {
    const x = b[0]-a[0], y = b[1]-a[1], z = b[2]-a[2], u = d[0]-a[0], v = d[1]-a[1], w = d[2]-a[2];
    return (y*w-z*v)*out[0] + (z*u-x*w)*out[1] + (x*v-y*u)*out[2] < 0;
  }
  /** Convex face; separate vertices retain the real crease at the lip. */
  face(loop: P3[], col: number, out: P3, light = 1) {
    const start = this.pos.length / 3;
    // Fan about the centroid, not a rounded corner with nearly collinear samples.
    const center: P3 = [0,0,0]; for (const p of loop) for (let k=0;k<3;k++) center[k] += p[k]/loop.length;
    this.vert(center,col,light); for (const p of loop) this.vert(p,col,light);
    const rev = this.reverse(center,loop[0],loop[1],out);
    for (let i=0;i<loop.length;i++) { const a=start+1+i,b=start+1+(i+1)%loop.length; this.ix.push(start,rev?b:a,rev?a:b); }
  }
  quad(a: P3, b: P3, c: P3, d: P3, col: number, out: P3) {
    const start = this.vert(a,col); this.vert(b,col); this.vert(c,col); this.vert(d,col);
    if (this.reverse(a,b,c,out)) this.ix.push(start,start+2,start+1,start,start+3,start+2);
    else this.ix.push(start,start+1,start+2,start,start+2,start+3);
  }
  /** Smooth open patch with explicit winding (the two sides of the cabin mirror). */
  patch(cols: number, rows: number, point: (u:number,v:number)=>P3, col: number, out: P3,
    shade?: (u:number,v:number)=>number) {
    const start = this.pos.length/3, rev = this.reverse(point(.4,.4),point(.41,.4),point(.4,.41),out);
    for (let j=0;j<=rows;j++) for(let i=0;i<=cols;i++) {
      const u=i/cols,v=j/rows; this.vert(point(u,v),col,shade?.(u,v));
      if(i<cols && j<rows) {
        const a=start+j*(cols+1)+i,b=a+1,c=b+cols,d=c+1;
        if(rev)this.ix.push(a,c,b,b,c,d); else this.ix.push(a,b,c,b,d,c);
      }
    }
  }
  /** March ordered closed dies along dir. Open annuli turn into the workpiece;
   * caps are present only when requested, never over a glazing opening. */
  loft(rings: P3[][], col: number, dir: P3, base=true, top=true, tones?: readonly number[]) {
    const start=this.pos.length/3, n=rings[0].length;
    // A flat side of a die may start with three collinear points. Use its
    // signed projected area, not one (possibly zero-area) corner triangle.
    let area=0;
    for(let i=0;i<n;i++){const a=rings[0][i],b=rings[0][(i+1)%n];
      area+=(a[1]-b[1])*(a[2]+b[2])*dir[0]+(a[2]-b[2])*(a[0]+b[0])*dir[1]+(a[0]-b[0])*(a[1]+b[1])*dir[2];}
    const rev=area<0;
    for(let row=0;row<rings.length;row++) {
      for(const p of rings[row]) this.vert(p,col,tones?.[row]);
      if(!row)continue;
      for(let i=0;i<n;i++) {
        const a=start+(row-1)*n+i,b=start+(row-1)*n+(i+1)%n,c=a+n,d=b+n;
        if(rev)this.ix.push(a,c,b,b,c,d); else this.ix.push(a,b,c,b,d,c);
      }
    }
    if(base)this.face(rings[0],col,[-dir[0],-dir[1],-dir[2]],tones?.[0]);
    if(top)this.face(rings[rings.length-1],col,dir,tones?.[rings.length-1]);
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,col:number) {
    const p=(i:number,j:number,k:number):P3=>[x+i*w/2,y+j*h/2,z+k*d/2];
    for(const s of [-1,1]){
      this.quad(p(s,-1,-1),p(s,-1,1),p(s,1,1),p(s,1,-1),col,[s,0,0]);
      this.quad(p(-1,s,-1),p(1,s,-1),p(1,s,1),p(-1,s,1),col,[0,s,0]);
      this.quad(p(-1,-1,s),p(1,-1,s),p(1,1,s),p(-1,1,s),col,[0,0,s]);
    }
  }
  tube(points: P3[], radius: number, col: number, sides=7) {
    const axis=new THREE.Vector3(), ref=new THREE.Vector3(), b=new THREE.Vector3();
    const rings = points.map((p,i) => {
      const before=points[Math.max(0,i-1)], after=points[Math.min(points.length-1,i+1)];
      axis.set(after[0]-before[0],after[1]-before[1],after[2]-before[2]).normalize();
      if(i===0) Math.abs(axis.y)<.85?ref.set(0,1,0):ref.set(1,0,0);
      ref.addScaledVector(axis,-ref.dot(axis)).normalize(); b.crossVectors(axis,ref);
      return Array.from({length:sides},(_,j):P3=>{const c=radius*Math.cos(j*TAU/sides),s=radius*Math.sin(j*TAU/sides);
        return [p[0]+ref.x*c+b.x*s,p[1]+ref.y*c+b.y*s,p[2]+ref.z*c+b.z*s];});
    });
    // Each circuit is CCW around its LOCAL axis, even where the pipe turns back.
    const p=points[0], q=points[1];
    this.loft(rings,col,[q[0]-p[0],q[1]-p[1],q[2]-p[2]],false,false);
    this.face(rings[0],col,[p[0]-q[0],p[1]-q[1],p[2]-q[2]]);
    this.face(rings[rings.length-1],col,[axis.x,axis.y,axis.z]);
  }
  /** Reuse the stitched seat dies without rebuilding their loops for every
   * chair. The only lasting result is the indexed final batch. */
  stamp(model: CabinBatch) {
    const base=this.pos.length/3,p=this.pose;
    for(let i=0;i<model.pos.length;i+=3){const x=model.pos[i],z=model.pos[i+2];
      this.pos.push(p.x+p.cos*x+p.sin*z,p.y+model.pos[i+1],p.z-p.sin*x+p.cos*z);
      this.rgb.push(model.rgb[i],model.rgb[i+1],model.rgb[i+2]);}
    for(const i of model.ix)this.ix.push(base+i);
  }
  build(material: THREE.Material, name: string) {
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.rgb,3)); g.setIndex(this.ix); g.computeVertexNormals();
    g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.cabinSections=this.parts;
    const m=new THREE.Mesh(g,material); m.name=name; return m;
  }
}
export interface CabinShop { soft: CabinBatch; satin: CabinBatch; light: CabinBatch }
/** All furniture stations use y relative to the top of the level carpet. */
export function mount(shop: CabinShop, name: string, x:number,y:number,z:number,yaw:number,make:()=>void) {
  const [a,b,c]=[shop.soft,shop.satin,shop.light];
  a.part(name,()=>b.part(name,()=>c.part(name,()=>a.at(x,y,z,yaw,()=>b.at(x,y,z,yaw,()=>c.at(x,y,z,yaw,make))))));
}
export function plan(x:number,y:number,z:number,w:number,d:number,r:number):P3[] {
  return roundedLoop(w,d,r,3).map(([a,b])=>[x+a,y,z+b]);
}
export function trimPlate(b:CabinBatch,x:number,y:number,z:number,w:number,h:number,d:number,r:number,col:number) {
  const rings=[[-h/2,.96],[-h*.29,1],[h*.29,1],[h/2,.96]].map(([v,k])=>plan(x,y+v,z,w*k,d*k,r));
  b.loft(rings,col,[0,1,0],true,true,[.78,1,1,1]);
}
export function ellipseInPlan(x:number,y:number,z:number,w:number,d:number,steps=20,exp=1):P3[] {
  return ovalLoop(w/2,d/2,steps,exp).map(([u,v])=>[x+u,y,z+v]);
}
