import * as THREE from 'three';

type P = [number, number, number];
const minus = (a: P, b: P): P => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const cross = (a: P, b: P): P => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = (p: P): P => { const n = Math.hypot(...p) || 1; return [p[0]/n,p[1]/n,p[2]/n]; };
const point = (o: P, u: P, v: P, x: number, y: number): P => [o[0]+x*u[0]+y*v[0], o[1]+x*u[1]+y*v[1], o[2]+x*u[2]+y*v[2]];

/** Append straight to one indexed surface per finish. No throwaway BoxGeometry per board or string. */
export class BadmintonStock {
  private readonly p: number[] = []; private readonly n: number[] = []; private readonly c: number[] = [];
  private readonly uv: number[] = []; private readonly ids: number[] = []; private readonly tones = new Map<number,THREE.Color>();
  private vertex(p: P, n: P, ink: number, u: number, v: number) {
    let col=this.tones.get(ink); if (!col) { col=new THREE.Color(ink); this.tones.set(ink,col); }
    const i=this.p.length/3; this.p.push(...p); this.n.push(...n); this.c.push(col.r,col.g,col.b); this.uv.push(u,v); return i;
  }
  tri(a: P,b: P,c: P,ink: number) {
    const n=unit(cross(minus(b,a),minus(c,a))), base=this.vertex(a,n,ink,0,0); this.vertex(b,n,ink,1,0); this.vertex(c,n,ink,0,1); this.ids.push(base,base+1,base+2);
  }
  quad(a: P,b: P,c: P,d: P,ink: number,u=1,v=1,offset=0) {
    const n=unit(cross(minus(b,a),minus(d,a))), i=this.vertex(a,n,ink,offset,offset);
    this.vertex(b,n,ink,u+offset,offset); this.vertex(c,n,ink,u+offset,v+offset); this.vertex(d,n,ink,offset,v+offset); this.ids.push(i,i+1,i+2,i,i+2,i+3);
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,ink:number) {
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,n=z-d/2,s=z+d/2;
    this.quad([l,t,s],[r,t,s],[r,t,n],[l,t,n],ink,w/2.3,d/.31);
    this.quad([l,b,n],[r,b,n],[r,b,s],[l,b,s],ink,w/2.3,d/.31);
    this.quad([l,b,s],[r,b,s],[r,t,s],[l,t,s],ink,w/2.3,h/.31);
    this.quad([r,b,n],[l,b,n],[l,t,n],[r,t,n],ink,w/2.3,h/.31);
    this.quad([r,b,s],[r,b,n],[r,t,n],[r,t,s],ink,d/2.3,h/.31);
    this.quad([l,b,n],[l,b,s],[l,t,s],[l,t,n],ink,d/2.3,h/.31);
  }
  /** Cross-section stays upright across spans; cross-grain around the perimeter, long-grain down the cut member. */
  member(a:P,b:P,width:number,height:number,ink:number,ease=.009) {
    const d=unit(minus(b,a)), u=unit(cross(Math.abs(d[1])>.99 ? [0,0,1] : [0,1,0],d)), v=cross(d,u);
    const w=width/2,h=height/2,r=Math.min(ease,w*.42,h*.42), len=Math.hypot(...minus(b,a));
    const section=r>0 ? [[-w,-h+r],[-w+r,-h],[w-r,-h],[w,-h+r],[w,h-r],[w-r,h],[-w+r,h],[-w,h-r]] : [[-w,-h],[w,-h],[w,h],[-w,h]];
    const aa=section.map(([x,y])=>point(a,u,v,x,y)), bb=section.map(([x,y])=>point(b,u,v,x,y)), seed=a[0]*.35+a[2]*.12;
    for(let j=0;j<section.length;j++) {
      const k=(j+1)%section.length; this.quad(bb[j]!,aa[j]!,aa[k]!,bb[k]!,ink,len/2.3,Math.hypot(...minus(aa[k]!,aa[j]!))/.31,seed);
      this.tri(a,aa[k]!,aa[j]!,ink); this.tri(b,bb[j]!,bb[k]!,ink);
    }
  }
  rod(a:P,b:P,ra:number,rb:number,ink:number,sides=8) {
    const axis=unit(minus(b,a)), u=unit(cross(Math.abs(axis[1])>.9 ? [0,0,1] : [0,1,0],axis)), v=cross(axis,u);
    const h=Math.hypot(...minus(b,a)), start=this.p.length/3;
    for(let j=0;j<=sides;j++) {
      const phi=2*Math.PI*j/sides, c=Math.cos(phi),s=Math.sin(phi), radial=point([0,0,0],u,v,c,s);
      const normal=unit(point(radial,axis,[0,0,0],(ra-rb)/(h||1),0));
      this.vertex(point(a,u,v,c*ra,s*ra),normal,ink,0,j/sides); this.vertex(point(b,u,v,c*rb,s*rb),normal,ink,h,j/sides);
      if(j) { const l=start+2*j-2; this.ids.push(l,l+2,l+3,l,l+3,l+1); }
    }
    if (ra>0 || rb>0) for (const [o,r,sign] of [[a,ra,-1],[b,rb,1]] as const) {
      if (r<=0) continue;
      const n:P=[axis[0]*sign,axis[1]*sign,axis[2]*sign], i=this.vertex(o,n,ink,.5,.5);
      for(let j=0;j<=sides;j++) { const phi=sign*2*Math.PI*j/sides,c=Math.cos(phi),s=Math.sin(phi); this.vertex(point(o,u,v,r*c,r*s),n,ink,.5+.5*c,.5+.5*s); if(j) this.ids.push(i,i+j,i+j+1); }
    }
  }
  stamp(g:THREE.BufferGeometry, x:number,y:number,z:number,yaw=0,scale=1) {
    const p=g.getAttribute('position'),n=g.getAttribute('normal'),c=g.getAttribute('color'),uv=g.getAttribute('uv'),i0=this.p.length/3,co=Math.cos(yaw),sn=Math.sin(yaw);
    for (let i=0;i<p.count;i++) {
      const a=p.getX(i),b=p.getZ(i),nx=n.getX(i),nz=n.getZ(i);
      this.p.push(x+scale*(co*a+sn*b),y+p.getY(i)*scale,z+scale*(co*b-sn*a)); this.n.push(co*nx+sn*nz,n.getY(i),co*nz-sn*nx);
      this.c.push(c.getX(i),c.getY(i),c.getZ(i)); this.uv.push(uv.getX(i),uv.getY(i));
    }
    for(const i of g.index!.array) this.ids.push(i0+i);
  }
  geometry() {
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3)); g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2)); g.setIndex(this.ids);
    g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}

/** Small tileable maple study along U. The same 8 KiB chart is used on the solid frames and board cut ends. */
export function badmintonWoodGrain() {
  const w=64,h=32,bytes=new Uint8Array(w*h*4), turn=2*Math.PI;
  for(let z=0;z<h;z++) for(let x=0;x<w;x++) {
    const u=turn*x/w, v=turn*z/h, waver=v*5+.49*Math.sin(u+v*2)+.18*Math.cos(2*u-v);
    const late=Math.max(0,Math.cos(waver))**8, ray=Math.max(0,Math.sin(4*u+Math.sin(v)*2))**12;
    const shade=248-13*late-4*ray+3*Math.sin(11*v+Math.sin(3*u)), i=(z*w+x)*4;
    bytes[i]=shade+2; bytes[i+1]=shade; bytes[i+2]=shade-2; bytes[i+3]=255;
  }
  const map=new THREE.DataTexture(bytes,w,h); map.name='badminton/maple-long-grain'; map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping; map.magFilter=THREE.LinearFilter; map.minFilter=THREE.LinearMipmapLinearFilter; map.generateMipmaps=true; map.needsUpdate=true; return map;
}
