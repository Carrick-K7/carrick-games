import * as THREE from 'three';

/**
 * Two sockets at 220 mm centres, with a single rolled fillet around each
 * branch of the bridge. Local +z points into the half landing from a flight,
 * local +x points into the divider. We do not continue the wood around
 * the hairpin under the new casting, even inside the curved shoulder.
 */
export function stairReturn(dir:number) {
  const p:number[]=[],ns:number[]=[],uv:number[]=[],idx:number[]=[];
  const r=.0295, arm=.024, blend=.016, cross=.072;
  const steps=32,back=42;
  const v=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3();
  function connect(l:number[],h:number[]){
    for(let i=1;i<l.length;i++){
      const j=l[i-1]!,k=l[i]!,m=h[i-1]!,n=h[i]!;
      a.fromArray(p,3*k).sub(v.fromArray(p,3*j));
      b.fromArray(p,3*m).sub(v);
      // Curves on opposite halves run in opposite directions.
      if(a.cross(b).dot(v.fromArray(ns,3*j))>0)idx.push(j,k,m,m,k,n);
      else idx.push(j,m,k,m,n,k);
    }
  }
  for(const side of [1,-1]){
    const slope=-dir*side*.30;
    function point(x:number,y:number,z:number,nx:number,ny:number,nz:number,u:number,t:number){
      // A quadratic 36 mm easement brings the inclined bore level before
      // the start of the fillet. Apply its inverse transpose to the normal.
      const e=.018, s=THREE.MathUtils.clamp((e-z)/(2*e),0,1);
      const h=slope*(z<-e?z:-e*s*s);
      p.push(side*(x-.11),y+h,z*dir);
      v.set(nx*side,ny,(nz-ny*slope*s)*dir).normalize();
      ns.push(v.x,v.y,v.z);
      uv.push(u/1.6,t/.256);
      return p.length/3-1;
    }
    // Locus of the centre of a rolling 16 mm sphere tangent to both
    // cylinders. Use its two exact contacts also for the straight sweeps.
    function shoulder(phi:number){
      const sin=Math.sin(phi),cos=Math.cos(phi),y=(arm+blend)*sin;
      const z=cross+(arm+blend)*cos,x=Math.sqrt((r+blend)**2-y*y);
      const theta=Math.atan2(y,x),dx=Math.cos(theta),dy=Math.sin(theta);
      const row:number[]=[];
      for(let j=0;j<=12;j++){
        const f=j/12;
        const normal=new THREE.Vector3(dx*(1-f),dy*(1-f)+sin*f,cos*f).normalize();
        const {x:i,y:k,z:l}=normal;
        row.push(point(x-i*blend,y-k*blend,z-l*blend,i,k,l,-blend*(1-f),phi*arm));
      }
      row.push(point(.11,arm*sin,cross+arm*cos,0,sin,cos,.11-x,phi*arm));
      return {row,z,theta};
    }
    const collars=[[.048,r],[.049,.0291],[.050,.0291],[.051,r],[.052,.0302],
      [.053,.0306],[.055,.0306],[.0558,.0303],[.0564,.0297],[.0566,.0291]] as const;
    const run=(theta:number,start:number,end:number)=>{
      const cos=Math.cos(theta),sin=Math.sin(theta);
      const ring=(rad:number,z:number,dr:number,dz:number)=>
        point(rad*cos,rad*sin,z,dr*cos,dr*sin,dz,z,r*theta);
      const q=[ring(r,start,1,0)];
      if(end<0)for(let k=4;k>=-4;k--)q.push(ring(r,k*.0045,1,0));
      for(let j=0;j<collars.length;j++){
        const [d,rad]=collars[j]!,lo=collars[Math.max(0,j-1)]!,hi=collars[Math.min(collars.length-1,j+1)]!;
        q.push(ring(rad,(end<0?0:cross+.024)+end*d,hi[0]-lo[0],end*(lo[1]-hi[1])));
      }
      // The annular end closes behind the oak, not across the bridge.
      const z=(end<0?0:cross+.024)+end*.0566;
      q.push(ring(.02895,z,0,end),ring(.011,z,0,end));
      return q;
    };
    // Cylinder surface between the hole and each turned end.
    for(const end of [-1,1]){
      let last:number[]|undefined,neck:number[]|undefined;
      const cut=(theta:number,z:number)=>{
        const q=run(theta,z,end);
        if(last)connect(last,q);
        last=q;
      };
      for(let j=0;j<=steps;j++){
        const phi=(end<0?Math.PI:0)+end*(j/steps-.5)*Math.PI;
        const {row,theta,z}=shoulder(phi);
        if(neck)connect(neck,row);
        neck=row;
        cut(theta,z);
      }
      const alpha=Math.asin((arm+blend)/(r+blend));
      for(let j=1;j<=back;j++)cut(alpha+(Math.PI-alpha)*2*j/back,cross);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(ns,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);
  return g;
}
