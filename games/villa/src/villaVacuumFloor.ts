import type * as THREE from 'three';
import { VACUUM_DOCK } from './villaVacuumDock.js';
export { VACUUM_DOCK, vacuumRampY } from './villaVacuumDock.js';
import { VILLA_ELEVATOR } from './villaElevator.js';
import { VILLA_EAST_WALL as E, VILLA_GARAGE_EXTENT as G, VILLA_NORTH_WALL as N, VILLA_SOUTH_WALL as S, VILLA_WEST_WALL as W } from './villaEstateLayout.js';
import { VILLA_PET_REST_BOXES, VILLA_PET_REST_SPOTS } from './villaPetRoutine.js';
import { STAIR_HOLE, VILLA_WALL_COLLIDERS, type VillaCollider } from './villaWorld.js';

export type VacuumPoint = { x: number; z: number };
type Rect = Pick<VillaCollider, 'minX'|'maxX'|'minZ'|'maxZ'>;
// From the actual rim, optic controls and rotating three-tip stock. The side brush is
// eccentric: reserve its *swept* tip even while the round chassis turns on the spot.
export const VACUUM_BODY = { radius: .181, height: .0855, brushX: .145, brushZ: -.09,
  tipRadius: Math.hypot(.145, .09) + Math.hypot(.015, .064), wheelRadius: .031 } as const;
const R = VACUUM_BODY.tipRadius + .002; // 2 mm positioning tolerance, NOT the player's body/door margin.
export const VACUUM_CLEARANCE = R;
const rect = (x0:number,x1:number,z0:number,z1:number): Rect => ({ minX:x0,maxX:x1,minZ:z0,maxZ:z1 });
const clamp = (v:number,lo:number,hi:number) => Math.max(lo,Math.min(hi,v));
const overlaps = (b:Rect,x0:number,x1:number,z0:number,z1:number) => b.maxX>=x0 && b.minX<=x1 && b.maxZ>=z0 && b.minZ<=z1;

/** Exact capsule vs closed AABB, including a point, axis-parallel travel and diagonal corner grazes.
 * A square inflation alone overestimates the robot at jambs and chair feet. */
export function vacuumTouchesBox(ax:number,az:number,bx:number,bz:number,box:Rect,r:number):boolean {
  const {minX:x0,maxX:x1,minZ:z0,maxZ:z1}=box;
  if(Math.max(ax,bx)<x0-r || Math.min(ax,bx)>x1+r || Math.max(az,bz)<z0-r || Math.min(az,bz)>z1+r)return false;
  if(ax===bx || az===bz){
    const dx=Math.max(x0-Math.max(ax,bx),Math.min(ax,bx)-x1,0), dz=Math.max(z0-Math.max(az,bz),Math.min(az,bz)-z1,0);
    return dx*dx+dz*dz<=r*r;
  }
  const dx=bx-ax,dz=bz-az,n=dx*dx+dz*dz, rr=r*r;
  const tx0=(x0-ax)/dx,tx1=(x1-ax)/dx,tz0=(z0-az)/dz,tz1=(z1-az)/dz;
  if(Math.max(0,Math.min(tx0,tx1),Math.min(tz0,tz1))<=Math.min(1,Math.max(tx0,tx1),Math.max(tz0,tz1)))return true;
  const end=(x:number,z:number)=>Math.max(x0-x,x-x1,0)**2+Math.max(z0-z,z-z1,0)**2<=rr;
  if(end(ax,az)||end(bx,bz))return true;
  for(let i=0;i<4;i++){
    const x=(i&1?x1:x0)-ax,z=(i&2?z1:z0)-az,t=clamp((dx*x+dz*z)/n,0,1);
    if((x-t*dx)**2+(z-t*dz)**2<=rr)return true;
  }
  return false;
}
export function vacuumTouchesDisc(ax:number,az:number,bx:number,bz:number,x:number,z:number,r:number):boolean {
  const dx=bx-ax,dz=bz-az,n=dx*dx+dz*dz,t=n?clamp(((x-ax)*dx+(z-az)*dz)/n,0,1):0;
  return (x-ax-dx*t)**2+(z-az-dz*t)**2<=r*r;
}

// Tight .04 m conservative fabrication cells; navigation does NOT jump between these.
// Only cells that actual low triangles meet are marked. Coalesce row runs, then discard
// the staging raster. Per-frame sweeps touch only the nearby 2 m spatial buckets.
const P=.04, x0=W.inner-.4, z0=N.inner-.4, w=Math.ceil((G.maxX+.4-x0)/P), h=Math.ceil((S.inner+.4-z0)/P);
const bw=Math.ceil(w*P/2),bh=Math.ceil(h*P/2);
const binX=(x:number)=>clamp(Math.floor((x-x0)/2),0,bw-1),binZ=(z:number)=>clamp(Math.floor((z-z0)/2),0,bh-1);
const inHouse=rect(W.inner,E.inner,N.inner,S.inner);
const nearDock=rect(VACUUM_DOCK.x-.23,VACUUM_DOCK.x+.23,VACUUM_DOCK.baseZ-VACUUM_DOCK.toeEnd-.001,VACUUM_DOCK.baseZ+.20);
interface Mat extends Rect { y:number }
export class VillaVacuumFloor {
  private raster:Uint8Array|null=new Uint8Array(w*h);
  private bins:Rect[][]=Array.from({length:bw*bh},()=>[]);
  private mats:Mat[]=[];
  private sheets=new WeakSet<THREE.BufferGeometry>();
  private readonly verts=new Float64Array(36);
  private readonly clipped=new Float64Array(36);
  readonly stats={sectionTriangles:0, stockRects:0};

  constructor(){
    // The union is L-shaped, not the bounding rectangle of two buildings. Keep even
    // the *open* garden/front/garage-bay thresholds off limits. The single connecting
    // east doorway stays open; its timber jambs and actual solid sill are independent.
    this.add(rect(x0-1,W.inner,z0-1,S.inner+1)); this.add(rect(W.inner,E.inner,z0-1,N.inner));
    this.add(rect(W.inner,E.inner,S.inner,S.inner+1));this.add(rect(E.inner,G.maxX+1,z0-1,G.minZ));
    this.add(rect(E.inner,G.maxX+1,G.maxZ,S.inner+1));this.add(rect(G.maxX,G.maxX+1,G.minZ,G.maxZ));
    this.add(STAIR_HOLE);this.add(VILLA_ELEVATOR);
    for(const c of VILLA_WALL_COLLIDERS) if(c.minY<.10 && c.maxY>.005){
      // 16 mm skirting on plaster (and the outer masonry splash course).
      const trim=c.maxY>1 && (Math.abs(c.maxZ-c.minZ-.22)<1e-5||Math.abs(c.maxX-c.minX-.22)<1e-5)?.025:0;
      this.add(rect(c.minX-trim,c.maxX+trim,c.minZ-trim,c.maxZ+trim));
    }
    this.add(nearDock); // Exclude rollers/ramp from free cleaning. Final inching is along the measured dock axis.
    for(const [id,c] of Object.entries(VILLA_PET_REST_BOXES))if(VILLA_PET_REST_SPOTS[id as keyof typeof VILLA_PET_REST_SPOTS].area!=='garden')this.add(c);
    const quilt=VILLA_PET_REST_SPOTS['living-mat'];this.add(rect(quilt.x-.46,quilt.x+.46,quilt.z-.48,quilt.z+.48)); // bed, not a washable floor rug
  }
  private add(b:Rect){
    if(!overlaps(b,x0,x0+w*P,z0,z0+h*P))return;
    for(let iz=binZ(b.minZ);iz<=binZ(b.maxZ);iz++)for(let ix=binX(b.minX);ix<=binX(b.maxX);ix++)this.bins[iz*bw+ix].push(b);
  }
  addFixture(c:VillaCollider){if(c.maxY>.001 && c.minY<VACUUM_BODY.height+.034)this.add(c);}
  height(x:number,z:number):number {
    // 15 mm garage paving on the other side of the 12 mm rebated through-sill.
    let y=x>=G.minX-.18 && z>=G.minZ && z<=G.maxZ?.015*clamp((x-G.minX+.14)/.22,0,1):0;
    for(const m of this.mats){
      const edge=Math.min(x-m.minX,m.maxX-x,z-m.minZ,m.maxZ-z);
      if(edge>-.03)y=Math.max(y,m.y*clamp((edge+.03)/.075,0,1));
    }return y;
  }
  /** Record separate flatwoven sheets first, before taking sections of the stock on them. */
  registerRugs(parts:readonly THREE.BufferGeometry[]){
    for(const g of parts){
      const a=g.getAttribute('position'); if(!a.count || a.getY(0)>.08)continue;
      let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,top=-Infinity;
      for(let i=0;i<a.count && top<=.044;i++){const x=a.getX(i),z=a.getZ(i);top=Math.max(top,a.getY(i));minX=Math.min(x,minX);maxX=Math.max(x,maxX);minZ=Math.min(z,minZ);maxZ=Math.max(z,maxZ);}
      if(top>.044 || top<=0 || maxX-minX<1 || maxZ-minZ<1 || !overlaps(inHouse,minX,maxX,minZ,maxZ))continue;
      this.mats.push({minX,maxX,minZ,maxZ,y:top});this.sheets.add(g);
    }
  }
  /** Sweep against selected world-space components only. Test a part's low ordinate
   * before touching triangle topology; upstairs, joinery tops, shelves, books, etc.
   * normally reject on this inexpensive one-dimensional test. No render target, bake,
   * RAF scene traversal or data tied to a camera. */
  stock(g:THREE.BufferGeometry, mat?:THREE.Matrix4){
    if(!this.raster||this.sheets.has(g))return;
    const a=g.getAttribute('position');if(!a)return;
    const m=mat?.elements;
    const yy=(i:number)=>m?m[1]*a.getX(i)+m[5]*a.getY(i)+m[9]*a.getZ(i)+m[13]:a.getY(i);
    let low=false;
    for(let i=0;i<a.count;i++)if(yy(i)<.127){low=true;break;}
    if(!low)return;
    const ix=g.index,v=this.verts,c=this.clipped;
    for(let n=0, count=ix?.count??a.count;n+2<count;n+=3){
      const i=ix?ix.getX(n):n,j=ix?ix.getX(n+1):n+1,k=ix?ix.getX(n+2):n+2;
      const ya=yy(i),yb=yy(j),yc=yy(k),bot=Math.min(ya,yb,yc),top=Math.max(ya,yb,yc);
      if(bot>.127 || top<.001)continue;
      for(let u=0;u<3;u++){
        const t=u===0?i:u===1?j:k,x=a.getX(t),y=a.getY(t),z=a.getZ(t);
        v[3*u]=m?m[0]*x+m[4]*y+m[8]*z+m[12]:x;v[3*u+1]=u===0?ya:u===1?yb:yc;v[3*u+2]=m?m[2]*x+m[6]*y+m[10]*z+m[14]:z;
      }
      const xl=Math.min(v[0],v[3],v[6]),xh=Math.max(v[0],v[3],v[6]),zl=Math.min(v[2],v[5],v[8]),zh=Math.max(v[2],v[5],v[8]);
      if(!overlaps(inHouse,xl,xh,zl,zh)&&!overlaps(G,xl,xh,zl,zh))continue;
      if(xl>=nearDock.minX&&xh<=nearDock.maxX&&zl>=nearDock.minZ&&zh<=nearDock.maxZ)continue;
      let bearing=xh>=G.minX?.015:0;
      for(const rug of this.mats)if(overlaps(rug,xl-R,xh+R,zl-R,zh+R))bearing=Math.max(bearing,rug.y);
      const ceiling=bearing+VACUUM_BODY.height+.001;
      if(bot>ceiling)continue;
      // Floor-level sections, including faces that pass right through the entire
      // height without a single vertex in the band. Clip against both horizontal planes.
      let len=clipY(v,3,c,ceiling,false);if(!len)continue;
      len=clipY(c,len,v,.001,true);if(!len)continue;
      this.stamp(v,len);this.stats.sectionTriangles++;
    }
  }
  fixedRoot(root:THREE.Object3D){
    root.updateWorldMatrix(true,true);
    root.traverse(obj=>{const mesh=obj as THREE.Mesh;if(mesh.isMesh && !(mesh as THREE.InstancedMesh).isInstancedMesh)this.stock(mesh.geometry,mesh.matrixWorld);});
  }
  private stamp(v:Float64Array,n:number){
    let lo=Infinity,hi=-Infinity;
    for(let i=0;i<n;i++){lo=Math.min(lo,v[i*3+2]);hi=Math.max(hi,v[i*3+2]);}
    for(let row=clamp(Math.floor((lo-z0)/P),0,h-1),last=clamp(Math.floor((hi-z0)/P),0,h-1);row<=last;row++){
      const bottom=z0+row*P,top=bottom+P; let left=Infinity,right=-Infinity;
      for(let i=0;i<n;i++){
        const j=(i+1)%n,ax=v[3*i],az=v[3*i+2],bx=v[3*j],bz=v[3*j+2];
        if(az>=bottom-1e-8 && az<=top+1e-8){left=Math.min(left,ax);right=Math.max(right,ax);}
        if((az<bottom&&bz>bottom)||(bz<bottom&&az>bottom)){const x=ax+(bx-ax)*(bottom-az)/(bz-az);left=Math.min(left,x);right=Math.max(right,x);}
        if((az<top&&bz>top)||(bz<top&&az>top)){const x=ax+(bx-ax)*(top-az)/(bz-az);left=Math.min(left,x);right=Math.max(right,x);}
      }
      if(left>right)continue;
      this.raster!.fill(1,row*w+clamp(Math.floor((left-x0)/P),0,w-1),row*w+clamp(Math.floor((right-x0)/P),0,w-1)+1);
    }
  }
  seal(){
    const data=this.raster;if(!data)return;
    let prev=new Map<number,Rect>();
    for(let z=0;z<h;z++){
      const next=new Map<number,Rect>();
      for(let x=0;x<w;){if(!data[z*w+x]){x++;continue;}
        const start=x;while(x<w&&data[z*w+x])x++;
        const key=start*w+x,b=prev.get(key)??rect(x0+start*P,x0+x*P,z0+z*P,0);b.maxZ=z0+(z+1)*P;next.set(key,b);
      }
      for(const [key,b] of prev)if(!next.has(key)){this.add(b);this.stats.stockRects++;}prev=next;
    }
    for(const b of prev.values()){this.add(b);this.stats.stockRects++;}this.raster=null;
  }
  clear(ax:number,az:number,bx:number,bz:number,r=R):boolean {
    if(!Number.isFinite(ax+az+bx+bz) || Math.min(ax,bx)-r<W.inner || Math.max(ax,bx)+r>G.maxX || Math.min(az,bz)-r<N.inner || Math.max(az,bz)+r>S.inner)return false;
    const x1=binX(Math.max(ax,bx)+r),z1=binZ(Math.max(az,bz)+r),xstart=binX(Math.min(ax,bx)-r);
    for(let z=binZ(Math.min(az,bz)-r);z<=z1;z++)for(let x=xstart;x<=x1;x++){
      const boxes=this.bins[z*bw+x];for(const b of boxes)if(vacuumTouchesBox(ax,az,bx,bz,b,r))return false;
    }return true;
  }
}
function clipY(src:Float64Array,n:number,out:Float64Array,y:number,above:boolean){
  let count=0;
  for(let i=0;i<n;i++){
    const a=i*3,b=((i+1)%n)*3,ya=src[a+1],yb=src[b+1],ina=above?ya>=y:ya<=y,inb=above?yb>=y:yb<=y;
    if(ina){out[count++]=src[a];out[count++]=ya;out[count++]=src[a+2];}
    if(ina!==inb){const f=(y-ya)/(yb-ya);out[count++]=src[a]+f*(src[b]-src[a]);out[count++]=y;out[count++]=src[a+2]+f*(src[b+2]-src[a+2]);}
  }return count/3;
}
