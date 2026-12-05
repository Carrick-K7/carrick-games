import { VILLA_GARAGE_EXTENT as G, VILLA_NORTH_WALL as N, VILLA_SOUTH_WALL as S, VILLA_WEST_WALL as W } from './villaEstateLayout.js';
import { VILLA_ROOMS, VILLA_SKIRTING_SPANS } from './villaWorld.js';
import { VACUUM_CLEARANCE, VACUUM_DOCK as D, VillaVacuumFloor, type VacuumPoint } from './villaVacuumFloor.js';

const rooms=VILLA_ROOMS.filter(r=>r.floor===0);
export function vacuumRoom(x:number,z:number):string {
  return rooms.find(r=>x>=r.minX&&x<=r.maxX&&z>=r.minZ&&z<=r.maxZ)?.id??'gallery';
}
// Start beside the snooker table; from there the machine must really cross the
// gaming threshold, cinema doorway and joinery between the three western rooms.
// Each visit picks adjacent overlapping tracks. Rotate the band, not the world
// position or clock: nine quiet cleaning tours fill the entire reachable floor.
const roomsInOrder:[string,number][]=[['snooker',-7.9],['gaming',4.9],['east-lounge',1.2],['garage',-.62],['cinema',-11.4],['gym',-12.6],['utility',-12.8],['tea-room',-12.9],['kitchen',-4.8],['living',3.9],['gallery',1.9]];
export const VACUUM_LANE=.32, VACUUM_BANDS=9;
const pitch=VACUUM_LANE,x0=W.inner+.16,z0=N.inner+.16,nx=Math.ceil((G.maxX-x0)/pitch),nz=Math.ceil((S.inner-z0)/pitch),size=nx*nz;
const directions=[1,nx,-1,-nx],back=[4,8,1,2];
export interface VacuumLane { from:VacuumPoint; to:VacuumPoint; room:string; edge?:boolean }
export type VacuumPass=(ax:number,az:number,bx:number,bz:number)=>boolean;

/** Fixed reachability is constructed once, independently of rendering. A node is
 * in the component only if its whole circular sweep over a connecting edge also
 * fits; no diagonal corner cutting, fake window portals or miniature walker. */
export class VillaVacuumRoute {
  private readonly links=new Uint8Array(size);
  private readonly component=new Uint8Array(size);
  private readonly parents=new Int32Array(size);
  private readonly seen=new Uint32Array(size);
  private readonly cost=new Float32Array(size);
  private stamp=0;
  readonly nodesByRoom=new Map<string,number>();
  searches=0;
  constructor(readonly floor:VillaVacuumFloor){
    floor.seal();
    for(let i=0;i<size;i++){
      const x=this.x(i),z=this.z(i);if(!floor.clear(x,z,x,z))continue;
      this.component[i]=1;
      if(i%nx && this.component[i-1] && floor.clear(x-pitch,z,x,z)){this.links[i]|=4;this.links[i-1]|=1;}
      if(i>=nx && this.component[i-nx] && floor.clear(x,z-pitch,x,z)){this.links[i]|=8;this.links[i-nx]|=2;}
    }
    const origin=this.near(D.x,D.stageZ,()=>true);
    if(origin<0)throw new Error('Vacuum dock approach has no supported floor');
    const queue=[origin];this.component[origin]=2;
    for(let s=0;s<queue.length;s++){
      const a=queue[s],room=vacuumRoom(this.x(a),this.z(a));this.nodesByRoom.set(room,(this.nodesByRoom.get(room)??0)+1);
      for(let dir=0;dir<4;dir++){const b=a+directions[dir];if((this.links[a]&(1<<dir))&&this.component[b]===1){this.component[b]=2;queue.push(b);}}
    }
    for(let i=0;i<size;i++)if(this.component[i]!==2){this.links[i]=0;this.component[i]=0;}
  }
  private x(i:number){return x0+(i%nx)*pitch;}
  private z(i:number){return z0+Math.floor(i/nx)*pitch;}
  private point(i:number):VacuumPoint{return {x:this.x(i),z:this.z(i)};}
  private near(x:number,z:number,dynamic:VacuumPass){
    const cx=Math.round((x-x0)/pitch),cz=Math.round((z-z0)/pitch);
    let best=-1,dist=Infinity;
    for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
      const ix=cx+dx,iz=cz+dz;if(ix<0||iz<0||ix>=nx||iz>=nz)continue;
      const i=iz*nx+ix,bx=this.x(i),bz=this.z(i),dd=(bx-x)**2+(bz-z)**2;
      if(dd>=dist || !this.component[i] || !this.floor.clear(x,z,bx,bz) || !dynamic(x,z,bx,bz))continue;
      dist=dd;best=i;
    }return best;
  }
  private toe(point:VacuumPoint,sign:number,room:string,fixtures:VacuumPass){
    // Between the last grid mark and the actual furniture/wall edge there can
    // be nearly a full swath. Drive up to it instead of a grid-shaped void.
    let lo=0,hi=pitch;
    for(let k=0;k<7;k++){
      const mid=(hi+lo)/2,x=point.x+sign*mid,z=point.z;
      if(vacuumRoom(x,z)===room && this.floor.clear(point.x,z,x,z)&&fixtures(point.x,z,x,z))lo=mid;else hi=mid;
    }return {x:point.x+sign*lo,z:point.z};
  }
  private border(room:string,near:VacuumPoint,dynamic:VacuumPass):VacuumLane|null {
    let best:VacuumLane|null=null,dist=Infinity;
    for(const span of VILLA_SKIRTING_SPANS){
      if(span.base!==0 || span.to-span.from<2.5)continue;
      const alongX=span.axis==='x',reach=Math.min(3.2,span.to-span.from-.8);
      for(let at=span.from+.4;at+reach<=span.to-.39;at+=reach){
        for(const side of [-1,1]){
          const fixed=span.fixed+side*(.11+.025+VACUUM_CLEARANCE+.004);
          const a=alongX?{x:at,z:fixed}:{x:fixed,z:at},b=alongX?{x:at+reach,z:fixed}:{x:fixed,z:at+reach};
          // In the direction of travel the original offset side brush faces
          // the actual skirting, not the middle of the room.
          const [from,to]=(alongX?side>0:side<0)?[a,b]:[b,a];
          if(vacuumRoom(from.x,from.z)!==room || vacuumRoom(to.x,to.z)!==room)continue;
          const d=Math.hypot(near.x-from.x,near.z-from.z);if(d>=dist)continue;
          if(!this.floor.clear(a.x,a.z,b.x,b.z)||!dynamic(a.x,a.z,b.x,b.z)||this.near(from.x,from.z,dynamic)<0)continue;
          best={from,to,room,edge:true};dist=d;
        }
      }
    }return best;
  }
  /** Adjacent lanes form real mopping swaths. Split each row at stock AND the
   * current parked fleet/placed chair instead of trying to drive through them. */
  lanes(tour:number,fixtures:VacuumPass):VacuumLane[]{
    const out:VacuumLane[]=[];
    let prev:VacuumPoint={x:D.x,z:D.stageZ};
    for(const [room,focus] of roomsInOrder){
      const band=Math.round((focus-z0)/pitch)+2*(tour%VACUUM_BANDS);
      let east=true;
      const rows:number[]=[];
      for(let iz=0;iz<nz;iz++)if(((iz-band)%(2*VACUUM_BANDS)+2*VACUUM_BANDS)%(2*VACUUM_BANDS)<2)rows.push(iz);
      // Reach the local focus first; always keep the two adjacent passes in a pair.
      rows.sort((a,b)=>Math.abs(Math.floor((a-band)/2))-Math.abs(Math.floor((b-band)/2))||a-b);
      for(const iz of rows){
        const row:VacuumLane[]=[];let start=-1,end=-1;
        const close=()=>{if(start!==-1)row.push({from:this.toe(this.point(start),-1,room,fixtures),to:this.toe(this.point(end),1,room,fixtures),room});start=-1;};
        for(let ix=0;ix<nx;ix++){
          const i=iz*nx+ix,x=this.x(i),z=this.z(i);
          if(!this.component[i] || vacuumRoom(x,z)!==room || !fixtures(x,z,x,z)){close();continue;}
          if(start!==-1 && (!(this.links[i]&4)||!fixtures(this.x(i-1),z,x,z)))close();
          if(start===-1)start=i;end=i;
        }
        close();if(!row.length)continue;
        const a=row[0].from,b=row[row.length-1].to;
        const da=Math.hypot(a.x-prev.x,a.z-prev.z),db=Math.hypot(b.x-prev.x,b.z-prev.z);
        if(Math.abs(da-db)>.2)east=da<=db;
        if(!east){row.reverse();for(const r of row)[r.from,r.to]=[r.to,r.from];}
        out.push(...row);prev=row[row.length-1].to;east=!east;
      }
      const edging=this.border(room,prev,fixtures);if(edging){out.push(edging);prev=edging.to;}
    }
    return out;
  }
  /** Only on a transfer or a throttled obstruction. Try the visible chord first;
   * if blocked, A* on the cached component. Compress only radius-proven chords. */
  path(from:VacuumPoint,to:VacuumPoint,dynamic:VacuumPass):VacuumPoint[]|null {
    const clear=(a:VacuumPoint,b:VacuumPoint)=>this.floor.clear(a.x,a.z,b.x,b.z)&&dynamic(a.x,a.z,b.x,b.z);
    if(clear(from,to))return [to];
    if(!dynamic(to.x,to.z,to.x,to.z))return null;
    const start=this.near(from.x,from.z,dynamic),goal=this.near(to.x,to.z,dynamic);if(start<0||goal<0)return null;
    this.searches++; const stamp=++this.stamp;
    const heap:number[]=[],prior:number[]=[],score=(i:number,g:number)=>g+Math.abs(i%nx-goal%nx)+Math.abs(Math.floor(i/nx)-Math.floor(goal/nx));
    const push=(i:number,f:number)=>{
      let k=heap.length;while(k){const p=(k-1)>>1;if(prior[p]<=f)break;heap[k]=heap[p];prior[k]=prior[p];k=p;}heap[k]=i;prior[k]=f;
    };
    push(start,score(start,0));this.cost[start]=0;this.seen[start]=stamp;this.parents[start]=-1;
    while(heap.length){
      const at=heap[0],last=heap.pop()!,lf=prior.pop()!;
      if(heap.length){let k=0;for(;;){let c=2*k+1;if(c>=heap.length)break;if(c+1<heap.length&&prior[c+1]<prior[c])c++;if(prior[c]>=lf)break;heap[k]=heap[c];prior[k]=prior[c];k=c;}heap[k]=last;prior[k]=lf;}
      if(at===goal){
        const raw=[to];for(let i=goal;i!==-1;i=this.parents[i])raw.push(this.point(i));raw.reverse();
        const result:VacuumPoint[]=[];let p=from;
        for(let i=0;i<raw.length;){let j=i;while(j+1<raw.length&&clear(p,raw[j+1]))j++;p=raw[j];result.push(p);i=j+1;}return result;
      }
      const ax=this.x(at),az=this.z(at),g=this.cost[at]+1;
      for(let d=0;d<4;d++){
        if(!(this.links[at]&(1<<d)))continue;
        const next=at+directions[d];if(!(this.links[next]&back[d]) || (this.seen[next]===stamp&&this.cost[next]<=g))continue;
        if(!dynamic(ax,az,this.x(next),this.z(next)))continue;
        this.cost[next]=g;this.seen[next]=stamp;this.parents[next]=at;push(next,score(next,g));
      }
    }return null;
  }
}
