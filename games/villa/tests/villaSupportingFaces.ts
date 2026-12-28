import type { BufferGeometry } from 'three';

/** Clip downward triangles against the actual upward silhouettes on XZ.
 * The gap is affine over each projected intersection, so its minimum
 * lies at a vertex of that polygon, including edge/edge intersections. */
type Point = [number,number,number];
type Bearing = { dy:number; x:number; y:number; z:number };
type Triangle = {
  pts:Point[]; area:number;
  x0:number; x1:number; z0:number; z1:number;
};
type Stock = Map<number, Triangle[]>;

const cross=(a:Point,b:Point,p:Point)=>(b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
function faces(g:BufferGeometry, upward:boolean) {
  const out:Triangle[]=[],pos=g.getAttribute('position');
  for(let i=0;i<(g.index??pos).count;i+=3){
    const pts=[i,i+1,i+2].map((j):Point=>{
      const a=g.index?.getX(j)??j;return [pos.getX(a),pos.getY(a),pos.getZ(a)];
    });
    if(!upward)pts.reverse();
    const area=cross(pts[0],pts[1],pts[2]);
    if(area>=-1e-13)continue;
    const x=pts.map(p=>p[0]),z=pts.map(p=>p[2]);
    out.push({pts,area,x0:Math.min(...x),x1:Math.max(...x),z0:Math.min(...z),z1:Math.max(...z)});
  }
  return out;
}
function height(t:Triangle,p:Point){
  const [a,b,c]=t.pts;
  return (a[1]*cross(b,c,p)+b[1]*cross(c,a,p)+c[1]*cross(a,b,p))/t.area;
}

const stripe=(x:number)=>Math.floor(x*64);
export function cache(g:BufferGeometry) {
  const bands:Stock=new Map();
  for(const t of faces(g,true))for(let x=stripe(t.x0);x<=stripe(t.x1);x++){
    let band=bands.get(x);
    if(!band)bands.set(x,band=[]);
    band.push(t);
  }
  return bands;
}
export function support(stock:Stock, above:BufferGeometry, boundary:number, invert?:0|1) {
  const empty:Bearing={dy:-Infinity,x:NaN,y:NaN,z:NaN};
  const high=[empty,empty];
  for(const u of faces(above,false))for(let x=stripe(u.x0);x<=stripe(u.x1);x++){
    for(const b of stock.get(x)??[]){
      if(b.x1<u.x0||b.x0>u.x1||b.z1<u.z0||b.z0>u.z1||x>stripe(Math.max(b.x0,u.x0)))continue;
      let cut=u.pts;
      for(let j=0;j<3&&cut.length;j++){
        const a=b.pts[j],c=b.pts[(j+1)%3],next:Point[]=[];
        let p=cut.at(-1),d=cross(a,c,p);
        for(const q of cut){
          const e=cross(a,c,q);
          if((d>0)!==(e>0)){
            const w=d/(d-e);
            next.push([p[0]+w*(q[0]-p[0]),0,p[2]+w*(q[2]-p[2])]);
          }
          if(e<=0)next.push(q);
          d=e;p=q;
        }
        cut=next;
      }
      for(const p of cut){
        const h=height(b,p), gap=h-height(u,p);
        const side=invert??+(p[0]>=boundary);
        if(gap>high[side].dy)high[side]={dy:gap,x:p[0],z:p[2],y:h};
      }
    }
  }
  return high;
}
