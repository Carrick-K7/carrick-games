import { VILLA_ESTATE_BOUNDS as estate } from './villaEstateLayout.js';
import { VILLA_BROOK_HOME as home, VILLA_BROOK_STATIONS as spine, brookBedSection, brookEase, brookMix as lerp, brookRim, type BrookStation } from './villaBrookSurvey.js';

export type BrookVertex={x:number;y:number;z:number};
export type BrookRow=BrookVertex[];
/** Sample the actual diagonals from a pair of north-to-south transects. All
 * terrain builders use a→south→east, south→south-east→east winding. */
export function brookTriangleY(a:BrookRow,b:BrookRow,t:number,z:number){
  if(z<lerp(a[0]!.z,b[0]!.z,t)-1e-8||z>lerp(a[a.length-1]!.z,b[b.length-1]!.z,t)+1e-8)return -Infinity;
  for(let j=1;j<a.length;j++){
    const p=a[j-1]!,q=a[j]!,r=b[j-1]!,s=b[j]!;
    if(z>lerp(q.z,s.z,t)+1e-8)continue;
    const seamZ=lerp(q.z,r.z,t),seamY=lerp(q.y,r.y,t);
    return z<=seamZ?seamY+(z-seamZ)*(q.y-p.y)/(q.z-p.z):seamY+(z-seamZ)*(s.y-r.y)/(s.z-r.z);
  }
  return -Infinity;
}
const cx=(estate.minX+estate.maxX)/2,cz=(estate.minZ+estate.maxZ)/2;
export const VILLA_BROOK_TURF={minX:cx-340,maxX:cx+340,minZ:cz-340,maxZ:cz+340,y:-1.14};
const turf=VILLA_BROOK_TURF;
const oldSection=(s:BrookStation,side:-1|1)=>{
  const rim=brookRim(s,side), inland=Math.max(spine[home.start]!.x-s.x,s.x-spine[home.end]!.x,0);
  // Feather the old grass shoulder sideways as well as down the property edge:
  // an abrupt -1.14 m flat plane formerly showed underneath the stream toes.
  const rise=(1-brookEase(inland/24))*( -.027-turf.y);
  const ds=[0,1.2,4.7,9.4,15],hs=[1,1,.76,.28,0];
  const rows=ds.map((d,i)=>({x:s.x,z:rim+side*d,y:turf.y+rise*hs[i]!}));
  rows.push({x:s.x,z:side<0?turf.minZ:turf.maxZ,y:turf.y});return side<0?rows.reverse():rows;
};
function cutSection(a:BrookRow,b:BrookRow,x:number){const t=(x-a[0]!.x)/(b[0]!.x-a[0]!.x);return a.map((p,i)=>({x,z:lerp(p.z,b[i]!.z,t),y:lerp(p.y,b[i]!.y,t)}));}
function turfSections(side:-1|1){
  const out:BrookRow[]=[];
  for(let i=1;i<spine.length;i++){
    const a=spine[i-1]!,b=spine[i]!;if(a.x>=turf.maxX||b.x<=turf.minX)continue;
    if(!out.length){const p=oldSection(a,side);out.push(a.x===turf.minX?p:cutSection(p,oldSection(b,side),turf.minX));}
    const q=oldSection(b,side);out.push(b.x<=turf.maxX?q:cutSection(oldSection(a,side),q,turf.maxX));
  }
  return out;
}
export const VILLA_BROOK_TURF_ROWS=[turfSections(-1),turfSections(1)] as const;
/** The old turf has a real hole, not a fragment discard/green plane in the
 * channel. includeOpening is only the *toe datum* of the estate's fence bank. */
export function villaBrookTurfHeight(x:number,z:number,includeOpening=false){
  if(x<turf.minX||x>turf.maxX||z<turf.minZ||z>turf.maxZ)return -Infinity;
  const [north,south]=VILLA_BROOK_TURF_ROWS;let lo=0,hi=north.length-2;
  while(lo<hi){const m=(lo+hi)>>>1;if(x>north[m+1]![0]!.x)lo=m+1;else hi=m;}
  const a=north[lo]!,b=north[lo+1]!,t=(x-a[0]!.x)/(b[0]!.x-a[0]!.x),edge=lerp(a[a.length-1]!.z,b[b.length-1]!.z,t);
  if(z<=edge)return brookTriangleY(a,b,t,z);
  const p=south[lo]!,q=south[lo+1]!;
  if(z>=lerp(p[0]!.z,q[0]!.z,t))return brookTriangleY(p,q,t,z);
  return includeOpening?lerp(a[a.length-1]!.y,b[b.length-1]!.y,t):-Infinity;
}
export interface BrookLandSection { bed:BrookRow; north:BrookRow; south:BrookRow }
/** A section continues over its backswamp and grassed valley side, not just a
 * strip of blue on an old hill. Grade depends on the receiving grounded mesh.
 * Last triangles terminate UNDER it; bound() proves this for the whole seam,
 * including crossings of old pasture triangle edges between our stations. */
export function surveyBrookLand(ground:(x:number,z:number)=>number, bound:(x0:number,x1:number,z0:number,z1:number)=>number){
  const sections=spine.map((s,i):BrookLandSection|null=>{
    if(i>home.start&&i<home.end)return null;
    const bed=brookBedSection(s),distance=Math.max(spine[home.start]!.x-s.x,s.x-spine[home.end]!.x,0),blend=brookEase(distance/29);
    function flank(side:-1|1){
      const rim=bed[side<0?0:bed.length-1]!,rows=[rim];
      const stretch=1/s.tx,bar=side*s.bar;
      const span=(28+15*(1+bar)+8*Math.sin(.013*s.x+side)+Math.min(29,distance*.024))*stretch;
      for(const [j,f] of [.024,.105,.32,.67,1].entries()){
        const d=lerp([1.2,4.7,9.4,15,19][j]!,span*f,blend),z=rim.z+side*d,native=ground(s.x,z);
        const lip=rim.y+.055+.09*(1-bar);
        // A low alluvial bench is laid down by floods. It cannot climb and
        // repaint an existing hillside: rising native pasture emerges intact.
        // A narrow levee gives way to a shallower, uneven backswamp, then
        // runs gently BELOW grass where the interfluve is lower than the bank.
        const levee=.26*Math.sin(Math.PI*Math.min(1,f*2))*(.66+.34*Math.cos(.023*s.x+side));
        const bench=lip+levee+.26*(1-Math.exp(-d/18));
        const y=lerp(bench,Math.min(bench-.24,native-.28),brookEase((f-.18)/.82));
        // The neighbouring original silt has a tiny ragged toe on its turf.
        // At its last x the shoulder matches that grass, not a 1.14m drop.
        rows.push({x:s.x,z,y:blend===1?y:lerp(villaBrookTurfHeight(s.x,z,true),y,blend)});
      }
      return side<0?rows.reverse():rows;
    }
    return {bed,north:flank(-1),south:flank(1)};
  });
  for(let i=1;i<spine.length;i++){
    const a=sections[i-1],b=sections[i];if(!a||!b)continue;
    for(const side of ['north','south'] as const){const p=side==='north'?a.north[0]!:a.south[a.south.length-1]!,q=side==='north'?b.north[0]!:b.south[b.south.length-1]!;
      const lower=bound(p.x,q.x,Math.min(p.z,q.z),Math.max(p.z,q.z))-.065;
      p.y=Math.min(p.y,lower);q.y=Math.min(q.y,lower);
    }
  }
  return sections;
}
