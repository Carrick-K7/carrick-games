import * as THREE from 'three';
import { AlpineMesh, between, mix, multiply, pigment, smooth, type P3 } from './villaAlpineMesh.js';
import { addVillaAlpineLake } from './villaAlpineLake.js';
import { villaAlpineSurface } from './villaAlpineSurface.js';
import { addVillaAlpineRoad } from './villaAlpineRoad.js';
import type { VillaCollider } from './villaWorld.js';

type Side = 'west' | 'north' | 'east' | 'south';
type Bench = readonly [number,number,number,number]; // along, inward toe, crest setback, crest elevation
// The low strandflat, north till bank, east outwash and southern limestone steps have different
// axes and gaps. On the apron side **even the lowest toe** is behind x=170 until well south of it.
const benches: Record<Side,Bench[]> = {
  west: [[-113,115,134,.6],[-66,117,140,6],[-34,117,127,13],[-10,118,133,8.4],[16,122,134,3.6],
    [43,119,127,9.8],[66,114,124,13.4],[85,109,123,9.1],[111,82,106,4.8],[148,76,96,10.4],[183,93,104,5.7],[208,113,127,.4]],
  north: [[-134,85,97,.3],[-108,72,88,6.7],[-73,70,82,14],[-41,66,76,7.6],[-15,65,81,3.9],
    [9,65,73,8.8],[37,72,84,12.5],[56,79,91,8.1],[80,86,105,3.9],[124,92,110,9.3],[171,96,113,.5]],
  east: [[-118,182,193,.5],[-79,178,188,5.1],[-56,172,183,8.3],[-28,172,180,6.1],
    [5,171.5,184,12.8],[28,174,180,7.2],[56,172,183,9.9],[81,174,187,4.5],
    [102,175,187,5.6],[121,155,173,10.4],[153,123,149,11.2],[192,123,142,6.5],[219,137,155,.6]],
  south: [[-144,211,223,.4],[-102,197,212,4.7],[-62,191,206,14],[-41,201,212,8.6],[-23,190,204,4.1],
    [4,186,199,10.4],[29,185,201,8.2],[51,192,207,3.3],[84,203,216,7.4],[116,210,221,12.4],[161,217,233,5.3],[194,221,239,.4]],
};
const pasture = pigment(0x91a279), earth = pigment(0x9e9b7e), exposed = pigment(0xa9a393), shale = pigment(0x7a847f);
const contours = [0,.21,.45,.70,1,1.27,1.56];
function addBench(m: AlpineMesh, side: Side) {
  const points = benches[side], phase = {west:1.2,north:3.7,east:8.5,south:5.6}[side];
  let prev: number[] = [];
  for (let i=1;i<points.length;i++) {
    const a=points[i-1],b=points[i],n=Math.ceil((b[0]-a[0])/6.2);
    for (let j=(i===1?0:1);j<=n;j++) {
      const t=j/n,s=mix(a[0],b[0],t),toe=mix(a[1],b[1],t),crest=mix(a[2],b[2],t),h=mix(a[3],b[3],t);
      const fold=Math.sin(.12*s+.82*Math.cos(.081*s+phase)), rib=Math.cos(.22*s+phase);
      const row=contours.map(f=>{
        const w=Math.min(1,f), envelope=Math.sin(w*Math.PI), crown=f<=1 ? .66*w+.34*smooth(.36,1,w) : 1-(f-1)/.56;
        const v=mix(toe,crest,f)+envelope*(1.7*fold-.91*rib), y=mix(-1.54,h,crown)+envelope*(1.59*fold-.94*rib);
        const s1=s+envelope*(2.66*rib+1.54*fold), p: P3=side==='west'?[-v,y,s1]:side==='east'?[v,y,s1]:[s1,y,side==='north'?-v:v];
        const sward=between(pasture,earth,.40+.35*fold), face=between(shale,exposed,.50+.34*rib);
        return m.point(p,multiply(between(sward,face,smooth(.26,.91,w)*smooth(-.38,.52,fold+.4*rib)*.76),.98+.05*rib));
      });
      if (prev.length) m.join(prev,row,!!(j%2)); prev=row;
    }
  }
}

export const VILLA_ALPINE_FOOTHILLS_BUDGET = { maxMeshes: 4, maxTriangles: 16000 } as const;
export function createVillaPeripheralLandscape(parent: THREE.Object3D): { root: THREE.Group; colliders: VillaCollider[] } {
  const root = new THREE.Group(); root.name = 'villa-alpine-foothills'; parent.add(root);
  const work = { west:new AlpineMesh(), south:new AlpineMesh(), north:new AlpineMesh(), east:new AlpineMesh() };
  const material = villaAlpineSurface('alpine/valley-floor',.83);
  for (const side of Object.keys(work) as Side[]) addBench(work[side],side);
  addVillaAlpineLake(work.west); addVillaAlpineRoad(work.west,work.south);
  for (const side of Object.keys(work) as Side[]) work[side].mount(root,`alpine/${side}`,material);
  root.userData = { sceneryOnly:true, outsideWalkableFence:true, renderBudget:VILLA_ALPINE_FOOTHILLS_BUDGET };
  return { root, colliders:[] };
}
