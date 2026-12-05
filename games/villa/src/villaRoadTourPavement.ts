import { VILLA_AIRPORT_MOUTH } from './villaAirportApproachMouth.js';
import { villaAirportApproachContains } from './villaAirportApproachLayout.js';
import { VILLA_SCENIC_ROAD, type VillaDrivingPose } from './villaDriving.js';
import { VILLA_ESTATE_ROAD_PATHS, VILLA_GARAGE_DRIVE, villaRoadCrossSection } from './villaDrivingCourse.js';
import { VILLA_GARAGE_EXTENT, villaTerrainAnchor } from './villaEstateLayout.js';
import type { VillaRoadSpec } from './villaFleet.js';
import type { RoadPoint } from './villaRoadTourPath.js';

// The manual car may drive on the estate lawn. The navigator may not use that
// permission to attach across grass between two close-looking road ribbons.
// Use the rendered cross-sections (including BUTT ends) rather than capsules.
type Quad = RoadPoint[];
let grid: Map<number,Quad[]> | undefined;
const tile=(x:number,z:number)=>Math.floor(x/8)+1024*Math.floor(z/8);
function pavement() {
  const index=new Map<number,Quad[]>();
  const add=(q:Quad)=>{
    const xs=q.map(p=>p.x),zs=q.map(p=>p.z);
    for(let x=Math.floor(Math.min(...xs)/8);x<=Math.floor(Math.max(...xs)/8);x++)
      for(let z=Math.floor(Math.min(...zs)/8);z<=Math.floor(Math.max(...zs)/8);z++) {
        const k=x+1024*z, list=index.get(k);if(list)list.push(q);else index.set(k,[q]);
      }
  };
  for(const path of VILLA_ESTATE_ROAD_PATHS) {
    const width=path===VILLA_GARAGE_DRIVE?VILLA_SCENIC_ROAD.drivewayWidth:VILLA_SCENIC_ROAD.width;
    let [a,b]=villaRoadCrossSection(path,0,width);
    for(let i=1;i<path.length;i++) {const [c,d]=villaRoadCrossSection(path,i,width);add([a,b,d,c]);a=c;b=d;}
  }
  const mouth=VILLA_AIRPORT_MOUTH;
  for(let i=1;i<mouth.length;i++) {
    const a=mouth[i-1]!,b=mouth[i]!;
    // The first row follows the curved seal of the old road.
    for(let j=-6;j<6;j++)add([a.point(a.half*j/6),a.point(a.half*(j+1)/6),b.point(b.half*(j+1)/6),b.point(b.half*j/6)]);
  }
  return index;
}
function contains(q:Quad,p:RoadPoint) {
  let pos=false,neg=false;
  for(let i=0,j=q.length-1;i<q.length;j=i++) {
    const a=q[j]!,b=q[i]!,d=(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
    pos ||= d>1e-7;neg ||= d< -1e-7;if(neg&&pos)return false;
  }
  return true;
}
export function villaRoadTourPaved(p:RoadPoint):boolean {
  const {x,z}=p,g=VILLA_GARAGE_EXTENT;
  if(x>=g.minX&&x<=g.maxX&&z>=g.minZ&&z<=g.maxZ)return true;
  // Actual 21.2 m x 3 m bay cross-apron in createVillaDrivingCourse.
  if(x>=39.6-10.6 && x<=39.6+10.6 && z>=2 && z<=5)return true;
  if(villaAirportApproachContains(x,z))return true;
  return (grid??=pavement()).get(tile(x,z))?.some(q=>contains(q,p))??false;
}
export function villaRoadTourChassisFits(pose:VillaDrivingPose,l:VillaRoadSpec['limits']):boolean {
  if(!villaRoadTourPaved(pose))return false;
  for(const x of [-l.halfWidth,0,l.halfWidth])for(const z of [-l.halfLength,0,l.halfLength]) {
    if((x||z)&&!villaRoadTourPaved(villaTerrainAnchor(pose,x,z)))return false;
  }
  return true;
}
