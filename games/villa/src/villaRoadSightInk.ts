import * as THREE from 'three';
import { villaPowerScale } from './villaCollectionInstruments.js';
import type { P2, P3 } from './villaVehicleSections.js';
import type { villaRoadGear } from './villaRoadSight.js';

type Gear = ReturnType<typeof villaRoadGear>;
/** Actual filled letters, not a seven-segment 0 masquerading as D. Positive drawing X is the reader's right
 * (vehicle -X). The cutout counters, angled R leg and straight P stem remain distinct without any colour cue. */
export function villaRoadGearInk(face:(x:number,y:number)=>P3,size:number) {
  const bowl:P2[]=[[-.27,.69],[.10,.69],[.27,.60],[.32,.46],[.29,.27],[.14,.14],[-.27,.14]];
  const outside:P2[]=[[-.60,-1],[-.60,1],[.10,1],[.40,.91],[.60,.70],[.66,.47],[.60,.18],[.46,-.02]];
  const paths:Record<Gear,[P2[],P2[]]>={
    D:[[[-.60,-1],[-.60,1],[-.02,1],[.33,.90],[.56,.63],[.66,.28],[.66,-.32],[.54,-.68],[.29,-.93],[-.02,-1]],
       [[-.27,-.68],[-.03,-.68],[.20,-.58],[.32,-.32],[.32,.26],[.22,.52],[.04,.68],[-.27,.68]]],
    P:[[...outside,[.19,-.16],[-.27,-.16],[-.27,-1]],bowl],
    R:[[...outside,[.24,-.14],[.75,-1],[.35,-1],[-.13,-.17],[-.27,-.17],[-.27,-1]],bowl],
  };
  const ranges={} as Record<Gear,[number,number]>,pos:number[]=[],rgb:number[]=[],tint=new THREE.Color(0xffde9e);
  for(const key of ['D','R','P'] as const){
    const [a,b]=paths[key],all=[...a,...b],vec=(p:P2)=>new THREE.Vector2(...p),start=pos.length/3;
    const tris=THREE.ShapeUtils.triangulateShape(a.map(vec),[b.map(vec)]);
    for(const tri of tris)for(const i of tri){pos.push(...face(-all[i][0]*size,all[i][1]*size));rgb.push(tint.r,tint.g,tint.b);}
    ranges[key]=[start,pos.length/3-start];
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));geo.computeVertexNormals();
  geo.setIndex(Array.from({length:pos.length/3},(_,i)=>i));geo.setDrawRange(...ranges.D);
  let previous:Gear='D';return {geometry:geo,set(gear:Gear){if(gear===previous)return false;previous=gear;geo.setDrawRange(...ranges[gear]);return true;}};
}

/** Bond the lettering, black mask and selected segments to the real driver-facing planes in ONE call, including
 * the separate trip window on the truck. No canvas textures, billboarding, extra pass or depth override. The
 * ink never moves. The power scale updates only its own colours. The index selector changes
 * only on a whole km/h, range or trip change. */
export function villaRoadInkSheet(parent:THREE.Object3D, parts:Record<string,THREE.BufferGeometry>) {
  const g=new THREE.BufferGeometry(),pos:number[]=[],rgb:number[]=[];
  const power=villaPowerScale(parent.name);
  if(power)parts={...parts,power};
  const sources=Object.entries(parts).map(([key,part])=>{
    const offset=pos.length/3;pos.push(...part.getAttribute('position').array);rgb.push(...part.getAttribute('color').array);
    // Retain just the selector and its mutable draw range, not a second copy of the lettering in a hidden mesh.
    const selector={key,offset,indices:part.index,range:part.drawRange,capacity:part.index?.count??part.getAttribute('position').count};
    part.deleteAttribute('position');part.deleteAttribute('normal');part.deleteAttribute('color');part.dispose();return selector;
  });
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));g.computeVertexNormals();
  if(power)(g.getAttribute('color') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
  const ix=new THREE.BufferAttribute(new Uint16Array(pos.length/3),1).setUsage(THREE.DynamicDrawUsage);g.setIndex(ix);
  const material=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  const mesh=new THREE.Mesh(g,material);mesh.name='bonded-driver-readouts';parent.add(mesh);
  const ranges:Record<string,{start:number;count:number}>={};for(const s of sources)ranges[s.key]={start:0,count:0};mesh.userData.roadReadouts=ranges;
  const write=(s:typeof sources[number],start:number)=>{let n=start;const limit=Math.min(s.range.start+s.range.count,s.capacity);
    for(let i=s.range.start;i<limit;i++)ix.array[n++]=s.offset+(s.indices?s.indices.getX(i):i);
    ranges[s.key].start=start;ranges[s.key].count=n-start;return n;
  };
  const stable=(s:typeof sources[number])=>s.key==='paper'||s.key==='power';
  const fixed=sources.filter(stable).reduce((n,s)=>write(s,n),0),changing=sources.filter(s=>!stable(s));
  const sync=()=>{let n=fixed;for(const s of changing)n=write(s,n);
    g.setDrawRange(0,n);ix.clearUpdateRanges();ix.addUpdateRange(fixed,n-fixed);ix.needsUpdate=true;};
  sync();return sync;
}
